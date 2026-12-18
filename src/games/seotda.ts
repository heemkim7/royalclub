import { calculateSidePots } from '../poker/pots.ts';
import type { ActionKind, BotPersona, HandLogEntry, PotSlice } from '../poker/types.ts';
import { createSeotdaDeck, shuffleHwatu } from './hwatuDeck.ts';
import type { HwatuCard } from './hwatuDeck.ts';

export type SeotdaVariant = 'seotda_2' | 'seotda_3';
export type SeotdaPhase = 'WAITING' | 'BET_1' | 'BET_2' | 'PICK_2' | 'SHOWDOWN';

export type SeotdaSpecial = 'AMHAENG' | 'DDANG_KILLER' | 'GUSA_94' | 'GUSA_MEONG';

export interface SeotdaEvaluation {
  score: number;
  nameKo: string;
  tier: 'GWANG' | 'DDANG' | 'JOKBO' | 'GGEUT';
  ddangMonth?: number;
  is13or18Gwang?: boolean;
  special?: SeotdaSpecial;
}

export interface SeotdaSeat {
  seatIndex: number;
  playerId: string;
  name: string;
  chips: number;
  isBot: boolean;
  botPersona?: BotPersona;
  connected: boolean;
  cards: HwatuCard[];
  chosenIndices: [number, number] | null; // For 3-card Seotda
  folded: boolean;
  allIn: boolean;
  betThisRound: number;
  totalBetThisHand: number;
  needsToAct: boolean;
  actedEpoch: number;
  lastAction: ActionKind | null;
  lastActionAmount: number;
}

export interface SeotdaWinResult {
  potIndex: number;
  amount: number;
  winnerIds: string[];
  handNameKo: string;
}

export interface SeotdaState {
  variant: SeotdaVariant;
  roomId: string;
  hostId: string;
  roomName: string;
  maxSeats: number;
  ante: number;
  startingChips: number;
  turnTimeoutSec: number;
  handNumber: number;
  phase: SeotdaPhase;
  paused: boolean;
  deck: HwatuCard[];
  seats: (SeotdaSeat | null)[];
  dealerIndex: number;
  currentTurnIndex: number;
  turnDeadline: number | null;
  currentBet: number;
  minRaiseIncrement: number;
  fullRaiseEpoch: number;
  pots: PotSlice[];
  winners: SeotdaWinResult[];
  wonByFold: boolean;
  isRematch: boolean;
  rematchReasonKo: string | null;
  actionSeq: number;
  lastActionEvent: {
    seq: number;
    seatIndex: number;
    playerId: string;
    action: ActionKind;
    amount: number;
  } | null;
  handLogs: HandLogEntry[];
}

function logSeotda(state: SeotdaState, text: string, kind: HandLogEntry['kind'] = 'info'): void {
  state.handLogs.push({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    text,
    kind,
    timestamp: Date.now(),
  });
  if (state.handLogs.length > 60) state.handLogs.splice(0, state.handLogs.length - 60);
}

export function evaluateSeotdaPair(a: HwatuCard, b: HwatuCard): SeotdaEvaluation {
  const [c1, c2] = a.month <= b.month ? [a, b] : [b, a];
  const m1 = c1.month;
  const m2 = c2.month;

  // 1. 광땡
  if (c1.seotdaKind === 'gwang' && c2.seotdaKind === 'gwang') {
    if (m1 === 3 && m2 === 8) return { score: 1000, nameKo: '38광땡', tier: 'GWANG' };
    if (m1 === 1 && m2 === 8) return { score: 950, nameKo: '18광땡', tier: 'GWANG', is13or18Gwang: true };
    if (m1 === 1 && m2 === 3) return { score: 950, nameKo: '13광땡', tier: 'GWANG', is13or18Gwang: true };
  }

  // 2. 땡
  if (m1 === m2) {
    const label = m1 === 10 ? '장땡' : m1 === 1 ? '삥땡' : `${m1}땡`;
    return { score: 800 + m1, nameKo: label, tier: 'DDANG', ddangMonth: m1 };
  }

  // 3. 중간 족보
  if (m1 === 1 && m2 === 2) return { score: 706, nameKo: '알리', tier: 'JOKBO' };
  if (m1 === 1 && m2 === 4) return { score: 705, nameKo: '독사', tier: 'JOKBO' };
  if (m1 === 1 && m2 === 9) return { score: 704, nameKo: '구삥', tier: 'JOKBO' };
  if (m1 === 1 && m2 === 10) return { score: 703, nameKo: '장삥', tier: 'JOKBO' };
  if (m1 === 4 && m2 === 10) return { score: 702, nameKo: '장사', tier: 'JOKBO' };
  if (m1 === 4 && m2 === 6) return { score: 701, nameKo: '세륙', tier: 'JOKBO' };

  // 4. 특수 패 체크
  // 암행어사: 4열 + 7열
  if (c1.id === '04-0' && c2.id === '07-0') {
    return { score: 501, nameKo: '암행어사 (1끗)', tier: 'GGEUT', special: 'AMHAENG' };
  }
  // 땡잡이: 3광 + 7띠
  if (c1.id === '03-0' && c2.id === '07-1') {
    return { score: 500, nameKo: '땡잡이 (망통)', tier: 'GGEUT', special: 'DDANG_KILLER' };
  }
  // 멍텅구리 구사: 4열 + 9열
  if (c1.id === '04-0' && c2.id === '09-0') {
    return { score: 503, nameKo: '멍텅구리 구사', tier: 'GGEUT', special: 'GUSA_MEONG' };
  }
  // 일반 구사: 4 + 9
  if (m1 === 4 && m2 === 9) {
    return { score: 503, nameKo: '구사 (3끗)', tier: 'GGEUT', special: 'GUSA_94' };
  }

  // 5. 끗
  const ggeut = (m1 + m2) % 10;
  const label = ggeut === 9 ? '갑오 (9끗)' : ggeut === 0 ? '망통 (0끗)' : `${ggeut}끗`;
  return { score: 500 + ggeut, nameKo: label, tier: 'GGEUT' };
}

export function pickBestSeotdaPairFrom3(cards: HwatuCard[]): { indices: [number, number]; evalResult: SeotdaEvaluation } {
  const combos: [number, number][] = [
    [0, 1],
    [0, 2],
    [1, 2],
  ];
  let bestIdx: [number, number] = [0, 1];
  let bestEval = evaluateSeotdaPair(cards[0], cards[1]);
  for (let i = 1; i < combos.length; i++) {
    const [a, b] = combos[i];
    const ev = evaluateSeotdaPair(cards[a], cards[b]);
    if (ev.score > bestEval.score) {
      bestEval = ev;
      bestIdx = [a, b];
    }
  }
  return { indices: bestIdx, evalResult: bestEval };
}

export function resolveSeotdaComparison(
  entries: { playerId: string; pair: [HwatuCard, HwatuCard] }[],
  allowRematch = true
): { isRematch: boolean; reasonKo?: string; winnerIds: string[]; winningNameKo: string; evalByPlayer: Record<string, SeotdaEvaluation> } {
  const evalByPlayer: Record<string, SeotdaEvaluation> = {};
  for (const e of entries) {
    evalByPlayer[e.playerId] = evaluateSeotdaPair(e.pair[0], e.pair[1]);
  }

  const evals = Object.values(evalByPlayer);
  const maxNormalScore = Math.max(...evals.map((v) => v.score));
  const has13or18Gwang = evals.some((v) => v.is13or18Gwang);
  const has1to9Ddang = evals.some((v) => v.tier === 'DDANG' && (v.ddangMonth ?? 10) <= 9);
  const has38Gwang = evals.some((v) => v.score === 1000);
  const hasJangDdang = evals.some((v) => v.score === 810);

  // 멍텅구리 구사 check (rematch if <= 9땡, i.e., no 장땡 or 광땡)
  if (allowRematch && evals.some((v) => v.special === 'GUSA_MEONG') && !has38Gwang && !has13or18Gwang && !hasJangDdang) {
    return {
      isRematch: true,
      reasonKo: '멍텅구리 구사! 재경기 진행',
      winnerIds: [],
      winningNameKo: '멍텅구리 구사 재경기',
      evalByPlayer,
    };
  }

  // 일반 구사 check (rematch if highest hand < 알리 (706))
  if (allowRematch && evals.some((v) => v.special === 'GUSA_94') && maxNormalScore < 706) {
    return {
      isRematch: true,
      reasonKo: '구사! 재경기 진행',
      winnerIds: [],
      winningNameKo: '구사 재경기',
      evalByPlayer,
    };
  }

  // Effective scores with 암행어사 and 땡잡이
  const effectiveScores: Record<string, { score: number; nameKo: string }> = {};
  for (const [pid, ev] of Object.entries(evalByPlayer)) {
    if (ev.special === 'AMHAENG' && has13or18Gwang) {
      effectiveScores[pid] = { score: 960, nameKo: '암행어사 출두!' };
    } else if (ev.special === 'DDANG_KILLER' && has1to9Ddang) {
      effectiveScores[pid] = { score: 820, nameKo: '땡잡이!' };
    } else {
      effectiveScores[pid] = { score: ev.score, nameKo: ev.nameKo };
    }
  }

  let topScore = -1;
  let winners: string[] = [];
  let winName = '';
  for (const [pid, sc] of Object.entries(effectiveScores)) {
    if (sc.score > topScore) {
      topScore = sc.score;
      winners = [pid];
      winName = sc.nameKo;
    } else if (sc.score === topScore) {
      winners.push(pid);
    }
  }

  return {
    isRematch: false,
    winnerIds: winners,
    winningNameKo: winName,
    evalByPlayer,
  };
}

function findNextSeotdaSeat(
  seats: (SeotdaSeat | null)[],
  fromIdx: number,
  pred: (s: SeotdaSeat) => boolean
): number {
  const len = seats.length;
  for (let o = 1; o <= len; o++) {
    const idx = (fromIdx + o + len) % len;
    const s = seats[idx];
    if (s && pred(s)) return idx;
  }
  return -1;
}

function rebuildSeotdaPots(state: SeotdaState): PotSlice[] {
  let total = 0;
  let hasAllIn = false;
  const active: string[] = [];
  const contribs: Record<string, number> = {};
  const folded = new Set<string>();
  for (const s of state.seats) {
    if (!s) continue;
    if (s.totalBetThisHand > 0) {
      contribs[s.playerId] = s.totalBetThisHand;
      total += s.totalBetThisHand;
    }
    if (s.folded) folded.add(s.playerId);
    else if (s.cards.length > 0) {
      active.push(s.playerId);
      if (s.allIn) hasAllIn = true;
    }
  }
  if (total === 0) return [];
  if (!hasAllIn) return [{ amount: total, eligiblePlayerIds: active }];
  return calculateSidePots(contribs, folded).pots;
}

export function startSeotdaHand(
  state: SeotdaState,
  carryOverPot = false,
  randomInt?: (max: number) => number
): boolean {
  const playable = state.seats.filter((s): s is SeotdaSeat => Boolean(s && (s.chips > 0 || (carryOverPot && !s.folded))));
  if (playable.length < 2) {
    state.phase = 'WAITING';
    state.currentTurnIndex = -1;
    return false;
  }

  if (!carryOverPot) {
    state.handNumber += 1;
  }
  state.phase = 'BET_1';
  state.winners = [];
  state.wonByFold = false;
  state.isRematch = false;
  state.rematchReasonKo = null;
  state.lastActionEvent = null;
  state.currentBet = 0;
  state.minRaiseIncrement = state.ante;
  state.fullRaiseEpoch = 0;
  state.deck = shuffleHwatu(createSeotdaDeck(), randomInt);

  const initialCount = state.variant === 'seotda_3' ? 2 : 1;

  for (const s of state.seats) {
    if (!s) continue;
    s.cards = [];
    s.chosenIndices = null;
    if (carryOverPot) {
      // Only non-folded rematch players continue, keeping their previous totalBetThisHand
      s.betThisRound = 0;
      s.needsToAct = !s.folded && !s.allIn;
      s.actedEpoch = 0;
      s.lastAction = null;
      s.lastActionAmount = 0;
    } else {
      s.folded = s.chips <= 0;
      s.allIn = false;
      s.betThisRound = 0;
      s.totalBetThisHand = 0;
      s.needsToAct = !s.folded;
      s.actedEpoch = 0;
      s.lastAction = null;
      s.lastActionAmount = 0;
      if (!s.folded) {
        const paid = Math.min(s.chips, state.ante);
        s.chips -= paid;
        s.totalBetThisHand = paid;
        if (s.chips === 0) {
          s.allIn = true;
          s.needsToAct = false;
        }
      }
    }

    if (!s.folded) {
      for (let i = 0; i < initialCount; i++) {
        s.cards.push(state.deck.pop()!);
      }
    }
  }

  if (!carryOverPot) {
    const activeIndices = state.seats.map((s, idx) => (s && !s.folded ? idx : -1)).filter((i) => i >= 0);
    if (state.dealerIndex < 0 || !state.seats[state.dealerIndex] || state.seats[state.dealerIndex]!.folded) {
      state.dealerIndex = activeIndices[0];
    } else {
      state.dealerIndex = findNextSeotdaSeat(state.seats, state.dealerIndex, (s) => !s.folded);
    }
  }

  state.pots = rebuildSeotdaPots(state);
  logSeotda(
    state,
    carryOverPot
      ? '재경기 패 분배!'
      : `핸드 #${state.handNumber} 시작 · 기본 판돈 ${state.ante.toLocaleString()}`,
    'street'
  );

  const first = findNextSeotdaSeat(state.seats, state.dealerIndex, (s) => !s.folded && !s.allIn && s.needsToAct);
  state.currentTurnIndex = first;
  if (first === -1) {
    advanceSeotdaPhase(state);
  } else {
    state.turnDeadline =
      state.turnTimeoutSec > 0 && !state.seats[first]?.isBot
        ? Date.now() + state.turnTimeoutSec * 1000
        : null;
  }
  return true;
}

export function getSeotdaValidActions(state: SeotdaState, seatIndex: number) {
  if ((state.phase !== 'BET_1' && state.phase !== 'BET_2') || state.currentTurnIndex !== seatIndex) return null;
  const seat = state.seats[seatIndex];
  if (!seat || seat.folded || seat.allIn) return null;

  const toCall = Math.max(0, state.currentBet - seat.betThisRound);
  const canCheck = toCall === 0;
  const canCall = toCall > 0;
  const callAmount = Math.min(seat.chips, toCall);
  const maxRaiseTo = seat.betThisRound + seat.chips;
  const hasActedEpoch = seat.actedEpoch === state.fullRaiseEpoch && seat.lastAction !== null;
  const canRaise = seat.chips > toCall && (!hasActedEpoch || state.currentBet === 0);
  const rawMin = state.currentBet === 0 ? state.ante : state.currentBet + state.minRaiseIncrement;
  const minRaiseTo = Math.min(maxRaiseTo, rawMin);

  return {
    canFold: true,
    canCheck,
    canCall,
    callAmount,
    canRaise,
    isBet: state.currentBet === 0,
    minRaiseTo,
    maxRaiseTo,
  };
}

export function applySeotdaAction(
  state: SeotdaState,
  seatIndex: number,
  action: ActionKind,
  raiseToAmount?: number
): { ok: boolean; error?: string } {
  const valid = getSeotdaValidActions(state, seatIndex);
  if (!valid) return { ok: false, error: '현재 차례가 아닙니다.' };
  const seat = state.seats[seatIndex]!;

  if (action === 'FOLD') {
    seat.folded = true;
    seat.needsToAct = false;
    seat.actedEpoch = state.fullRaiseEpoch;
    seat.lastAction = 'FOLD';
    seat.lastActionAmount = 0;
    logSeotda(state, `${seat.name} 다이`, 'action');
  } else if (action === 'CHECK') {
    if (!valid.canCheck) return { ok: false, error: '체크할 수 없습니다.' };
    seat.needsToAct = false;
    seat.actedEpoch = state.fullRaiseEpoch;
    seat.lastAction = 'CHECK';
    seat.lastActionAmount = 0;
    logSeotda(state, `${seat.name} 체크`, 'action');
  } else if (action === 'CALL') {
    if (!valid.canCall) return applySeotdaAction(state, seatIndex, 'CHECK');
    const pay = valid.callAmount;
    seat.chips -= pay;
    seat.betThisRound += pay;
    seat.totalBetThisHand += pay;
    seat.needsToAct = false;
    seat.actedEpoch = state.fullRaiseEpoch;
    if (seat.chips === 0) {
      seat.allIn = true;
      seat.lastAction = 'ALL_IN';
      seat.lastActionAmount = seat.betThisRound;
      logSeotda(state, `${seat.name} 올인 (${seat.betThisRound.toLocaleString()})`, 'action');
    } else {
      seat.lastAction = 'CALL';
      seat.lastActionAmount = pay;
      logSeotda(state, `${seat.name} 콜 (${pay.toLocaleString()})`, 'action');
    }
  } else {
    if (action === 'ALL_IN' && !valid.canRaise) return applySeotdaAction(state, seatIndex, 'CALL');
    if (!valid.canRaise) return { ok: false, error: '베팅할 수 없습니다.' };
    let target = action === 'ALL_IN' ? valid.maxRaiseTo : Math.round(raiseToAmount ?? valid.minRaiseTo);
    target = Math.max(valid.minRaiseTo, Math.min(valid.maxRaiseTo, target));
    const added = target - seat.betThisRound;
    if (added <= 0) return { ok: false, error: '유효하지 않은 금액입니다.' };

    const prevBet = state.currentBet;
    const delta = target - prevBet;
    const isFull = prevBet === 0 ? target >= state.ante : delta >= state.minRaiseIncrement;

    seat.chips -= added;
    seat.betThisRound = target;
    seat.totalBetThisHand += added;
    seat.needsToAct = false;
    if (target > state.currentBet) state.currentBet = target;
    if (isFull) {
      state.minRaiseIncrement = prevBet === 0 ? target : delta;
      state.fullRaiseEpoch += 1;
    }
    seat.actedEpoch = state.fullRaiseEpoch;

    for (let i = 0; i < state.seats.length; i++) {
      if (i === seatIndex) continue;
      const o = state.seats[i];
      if (!o || o.folded || o.allIn) continue;
      if (isFull || o.betThisRound < state.currentBet) o.needsToAct = true;
    }

    if (seat.chips === 0) {
      seat.allIn = true;
      seat.lastAction = 'ALL_IN';
      seat.lastActionAmount = seat.betThisRound;
      logSeotda(state, `${seat.name} 올인 (${seat.betThisRound.toLocaleString()})`, 'action');
    } else if (prevBet === 0) {
      seat.lastAction = 'BET';
      seat.lastActionAmount = seat.betThisRound;
      logSeotda(state, `${seat.name} 벳 (${seat.betThisRound.toLocaleString()})`, 'action');
    } else {
      seat.lastAction = 'RAISE';
      seat.lastActionAmount = seat.betThisRound;
      logSeotda(state, `${seat.name} 레이즈 (${seat.betThisRound.toLocaleString()})`, 'action');
    }
  }

  if (seat.lastAction) {
    state.actionSeq = (state.actionSeq ?? 0) + 1;
    state.lastActionEvent = {
      seq: state.actionSeq,
      seatIndex,
      playerId: seat.playerId,
      action: seat.lastAction,
      amount: seat.lastActionAmount,
    };
  }

  state.pots = rebuildSeotdaPots(state);

  const nonFolded = state.seats.filter((s): s is SeotdaSeat => Boolean(s && !s.folded));
  if (nonFolded.length === 1) {
    finishSeotdaByFold(state, nonFolded[0]);
    return { ok: true };
  }

  const next = findNextSeotdaSeat(state.seats, seatIndex, (s) => !s.folded && !s.allIn && s.needsToAct);
  if (next !== -1) {
    state.currentTurnIndex = next;
    state.turnDeadline =
      state.turnTimeoutSec > 0 && !state.seats[next]?.isBot
        ? Date.now() + state.turnTimeoutSec * 1000
        : null;
    return { ok: true };
  }

  advanceSeotdaPhase(state);
  return { ok: true };
}

function finishSeotdaByFold(state: SeotdaState, winner: SeotdaSeat): void {
  const contribs: Record<string, number> = {};
  const folded = new Set<string>();
  for (const s of state.seats) {
    if (!s) continue;
    if (s.totalBetThisHand > 0) contribs[s.playerId] = s.totalBetThisHand;
    if (s.folded) folded.add(s.playerId);
  }
  const { pots, refunds } = calculateSidePots(contribs, folded);
  for (const [pid, amt] of Object.entries(refunds)) {
    const s = state.seats.find((x) => x?.playerId === pid);
    if (s) s.chips += amt;
  }
  const totalWon = pots.reduce((a, p) => a + p.amount, 0);
  winner.chips += totalWon;
  state.phase = 'SHOWDOWN';
  state.currentTurnIndex = -1;
  state.turnDeadline = null;
  state.wonByFold = true;
  state.pots = pots;
  state.winners = [{ potIndex: 0, amount: totalWon, winnerIds: [winner.playerId], handNameKo: '기권승' }];
  logSeotda(state, `${winner.name} 승리 (+${totalWon.toLocaleString()} · 기권승)`, 'win');
}

export function advanceSeotdaPhase(state: SeotdaState): void {
  if (state.phase === 'BET_1') {
    // Deal final card (2nd for 2-card, 3rd for 3-card)
    for (const s of state.seats) {
      if (!s || s.folded) continue;
      const c = state.deck.pop();
      if (c) s.cards.push(c);
      s.betThisRound = 0;
      s.needsToAct = !s.allIn;
      s.actedEpoch = 0;
      if (!s.allIn) {
        s.lastAction = null;
        s.lastActionAmount = 0;
      }
    }
    state.phase = 'BET_2';
    state.currentBet = 0;
    state.minRaiseIncrement = state.ante;
    state.fullRaiseEpoch = 0;
    logSeotda(state, state.variant === 'seotda_3' ? '3번째 패 분배' : '2번째 패 분배', 'street');

    const able = state.seats.filter((s) => s && !s.folded && !s.allIn);
    if (able.length < 2) {
      advanceSeotdaPhase(state);
      return;
    }
    const first = findNextSeotdaSeat(state.seats, state.dealerIndex, (s) => !s.folded && !s.allIn);
    state.currentTurnIndex = first;
    state.turnDeadline =
      first >= 0 && state.turnTimeoutSec > 0 && !state.seats[first]?.isBot
        ? Date.now() + state.turnTimeoutSec * 1000
        : null;
    return;
  }

  if (state.phase === 'BET_2') {
    if (state.variant === 'seotda_3') {
      state.phase = 'PICK_2';
      state.currentTurnIndex = -1;
      state.turnDeadline = state.turnTimeoutSec > 0 ? Date.now() + 20000 : null;
      // Bots auto-pick immediately
      for (const s of state.seats) {
        if (s && !s.folded && s.isBot && s.cards.length === 3) {
          s.chosenIndices = pickBestSeotdaPairFrom3(s.cards).indices;
        }
      }
      const anyHumanPending = state.seats.some((s) => s && !s.folded && !s.isBot && !s.chosenIndices);
      if (!anyHumanPending) {
        resolveSeotdaShowdown(state);
      }
      return;
    }
    resolveSeotdaShowdown(state);
  }
}

export function submitSeotdaPick2(
  state: SeotdaState,
  seatIndex: number,
  indices: [number, number]
): { ok: boolean; error?: string } {
  if (state.phase !== 'PICK_2') return { ok: false, error: '패 조합 선택 단계가 아닙니다.' };
  const seat = state.seats[seatIndex];
  if (!seat || seat.folded || seat.cards.length !== 3) return { ok: false, error: '선택할 수 없습니다.' };
  const [i1, i2] = indices;
  if (!Number.isInteger(i1) || !Number.isInteger(i2) || i1 < 0 || i1 > 2 || i2 < 0 || i2 > 2 || i1 === i2) {
    return { ok: false, error: '서로 다른 2장을 선택하세요.' };
  }
  seat.chosenIndices = [i1, i2];
  const anyPending = state.seats.some((s) => s && !s.folded && !s.chosenIndices);
  if (!anyPending) {
    resolveSeotdaShowdown(state);
  }
  return { ok: true };
}

export function resolveSeotdaShowdown(state: SeotdaState): void {
  state.phase = 'SHOWDOWN';
  state.currentTurnIndex = -1;
  state.turnDeadline = null;
  state.wonByFold = false;

  const contribs: Record<string, number> = {};
  const folded = new Set<string>();
  const activePairs: { playerId: string; pair: [HwatuCard, HwatuCard] }[] = [];

  for (const s of state.seats) {
    if (!s) continue;
    if (s.totalBetThisHand > 0) contribs[s.playerId] = s.totalBetThisHand;
    if (s.folded) {
      folded.add(s.playerId);
    } else if (s.cards.length >= 2) {
      if (state.variant === 'seotda_3' && s.cards.length === 3) {
        const chosen = s.chosenIndices ?? pickBestSeotdaPairFrom3(s.cards).indices;
        s.chosenIndices = chosen;
        activePairs.push({ playerId: s.playerId, pair: [s.cards[chosen[0]], s.cards[chosen[1]]] });
      } else {
        activePairs.push({ playerId: s.playerId, pair: [s.cards[0], s.cards[1]] });
      }
    }
  }

  const { pots, refunds } = calculateSidePots(contribs, folded);
  for (const [pid, amt] of Object.entries(refunds)) {
    const s = state.seats.find((x) => x?.playerId === pid);
    if (s) {
      s.chips += amt;
      s.totalBetThisHand = Math.max(0, s.totalBetThisHand - amt);
    }
  }

  // Evaluate each pot independently
  const results: SeotdaWinResult[] = [];
  for (let pIdx = 0; pIdx < pots.length; pIdx++) {
    const pot = pots[pIdx];
    const eligibleEntries = activePairs.filter((e) => pot.eligiblePlayerIds.includes(e.playerId));
    const outcome = resolveSeotdaComparison(eligibleEntries, pIdx === 0);
    if (outcome.isRematch && pIdx === 0) {
      state.isRematch = true;
      state.rematchReasonKo = outcome.reasonKo ?? '구사 재경기!';
      state.pots = pots;
      state.winners = [];
      logSeotda(state, state.rematchReasonKo, 'street');
      return;
    }
    const winners = outcome.winnerIds;
    const base = Math.floor(pot.amount / Math.max(1, winners.length));
    let rem = pot.amount % Math.max(1, winners.length);
    for (const wId of winners) {
      const extra = rem > 0 ? 1 : 0;
      if (rem > 0) rem--;
      const seat = state.seats.find((s) => s?.playerId === wId);
      if (seat) seat.chips += base + extra;
    }
    results.push({
      potIndex: pIdx,
      amount: pot.amount,
      winnerIds: winners,
      handNameKo: outcome.winningNameKo,
    });
  }

  state.pots = pots;
  state.winners = results;
  for (const r of results) {
    const names = r.winnerIds.map((id) => state.seats.find((s) => s?.playerId === id)?.name ?? id).join(', ');
    logSeotda(state, `${names} 승리 (+${r.amount.toLocaleString()} · ${r.handNameKo})`, 'win');
  }
}

export function decideSeotdaBotAction(state: SeotdaState, seatIndex: number): { action: ActionKind; raiseTo?: number } {
  const valid = getSeotdaValidActions(state, seatIndex);
  if (!valid) return { action: 'CHECK' };
  const seat = state.seats[seatIndex]!;
  let strength = 0.48;
  if (seat.cards.length >= 2) {
    const ev =
      seat.cards.length === 3
        ? pickBestSeotdaPairFrom3(seat.cards).evalResult
        : evaluateSeotdaPair(seat.cards[0], seat.cards[1]);
    strength = ev.score >= 800 ? 0.92 : ev.score >= 700 ? 0.78 : Math.min(0.7, 0.25 + (ev.score - 500) * 0.045);
  } else if (seat.cards.length === 1) {
    const m = seat.cards[0].month;
    strength = m === 3 || m === 8 || m === 1 || m === 10 ? 0.68 : 0.45;
  }

  const pot = state.pots.reduce((a, p) => a + p.amount, 0) || state.ante * 2;
  if (valid.canCheck) {
    if (valid.canRaise && strength > 0.65 && Math.random() < 0.55) {
      const half = Math.min(valid.maxRaiseTo, Math.max(valid.minRaiseTo, Math.round((pot * 0.5) / 10) * 10));
      return { action: valid.isBet ? 'BET' : 'RAISE', raiseTo: half };
    }
    return { action: 'CHECK' };
  }
  if (strength < 0.35 && valid.callAmount > state.ante * 3) return { action: 'FOLD' };
  if (valid.canRaise && strength > 0.78 && Math.random() < 0.45) {
    const half = Math.min(valid.maxRaiseTo, Math.max(valid.minRaiseTo, Math.round((state.currentBet + pot * 0.5) / 10) * 10));
    return { action: 'RAISE', raiseTo: half };
  }
  return { action: 'CALL' };
}

export function forfeitSeotdaSeat(state: SeotdaState, seatIndex: number): void {
  const seat = state.seats[seatIndex];
  if (!seat) return;
  if (state.phase === 'WAITING' || state.phase === 'SHOWDOWN') return;

  seat.folded = true;
  seat.needsToAct = false;
  seat.lastAction = 'FOLD';
  seat.lastActionAmount = 0;
  state.actionSeq = (state.actionSeq ?? 0) + 1;
  state.lastActionEvent = {
    seq: state.actionSeq,
    seatIndex,
    playerId: seat.playerId,
    action: 'FOLD',
    amount: 0,
  };

  const nonFolded = state.seats.filter((s): s is SeotdaSeat => Boolean(s && !s.folded));
  if (nonFolded.length === 1) {
    finishSeotdaByFold(state, nonFolded[0]);
    return;
  }
  if (nonFolded.length === 0) {
    state.phase = 'WAITING';
    state.currentTurnIndex = -1;
    state.turnDeadline = null;
    return;
  }

  if (state.phase === 'PICK_2') {
    const anyPending = state.seats.some((s) => s && !s.folded && !s.chosenIndices);
    if (!anyPending) {
      resolveSeotdaShowdown(state);
    }
    return;
  }

  if (state.currentTurnIndex === seatIndex) {
    const next = findNextSeotdaSeat(state.seats, seatIndex, (s) => !s.folded && !s.allIn && s.needsToAct);
    if (next !== -1) {
      state.currentTurnIndex = next;
      state.turnDeadline =
        state.turnTimeoutSec > 0 && !state.seats[next]?.isBot
          ? Date.now() + state.turnTimeoutSec * 1000
          : null;
    } else {
      advanceSeotdaPhase(state);
    }
  } else {
    const anyPending = state.seats.some((s) => s && !s.folded && !s.allIn && s.needsToAct);
    if (!anyPending) {
      advanceSeotdaPhase(state);
    }
  }
}
