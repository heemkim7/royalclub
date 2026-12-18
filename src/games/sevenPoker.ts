import { createDeck, evaluateBestHand, rankToLabel, shuffleDeck } from '../poker/evaluator.ts';
import { calculateSidePots, distributePots } from '../poker/pots.ts';
import type { ActionKind, BotPersona, Card, EvaluatedHand, HandLogEntry, PotSlice, PotWinResult } from '../poker/types.ts';

export type SevenPokerPhase =
  | 'WAITING'
  | 'CHOICE'
  | 'BET_3'
  | 'BET_4'
  | 'BET_5'
  | 'BET_6'
  | 'BET_7'
  | 'SHOWDOWN';

export interface SevenPokerCardEntry {
  card: Card;
  faceUp: boolean;
}

export interface SevenPokerSeat {
  seatIndex: number;
  playerId: string;
  name: string;
  chips: number;
  isBot: boolean;
  botPersona?: BotPersona;
  connected: boolean;
  cards: SevenPokerCardEntry[];
  choiceDone: boolean;
  folded: boolean;
  allIn: boolean;
  betThisRound: number;
  totalBetThisHand: number;
  needsToAct: boolean;
  actedEpoch: number;
  lastAction: ActionKind | null;
  lastActionAmount: number;
}

export interface SevenPokerState {
  roomId: string;
  hostId: string;
  roomName: string;
  maxSeats: number;
  ante: number;
  startingChips: number;
  turnTimeoutSec: number;
  handNumber: number;
  phase: SevenPokerPhase;
  paused: boolean;
  deck: Card[];
  seats: (SevenPokerSeat | null)[];
  bossIndex: number;
  currentTurnIndex: number;
  turnDeadline: number | null;
  currentBet: number;
  minRaiseIncrement: number;
  fullRaiseEpoch: number;
  pots: PotSlice[];
  winners: PotWinResult[];
  wonByFold: boolean;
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

function logEntry(state: SevenPokerState, text: string, kind: HandLogEntry['kind'] = 'info'): void {
  state.handLogs.push({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    text,
    kind,
    timestamp: Date.now(),
  });
  if (state.handLogs.length > 60) state.handLogs.splice(0, state.handLogs.length - 60);
}

function scoreOpenCards(cards: Card[]): number[] {
  if (cards.length === 0) return [0];
  if (cards.length >= 5) return evaluateBestHand(cards).score;
  // Rank open cards by [pair/trips/quads, high ranks]
  const counts = new Map<number, number>();
  for (const c of cards) counts.set(c.rank, (counts.get(c.rank) ?? 0) + 1);
  const groups = Array.from(counts.entries()).sort((a, b) => (b[1] !== a[1] ? b[1] - a[1] : b[0] - a[0]));
  const category =
    groups[0][1] === 4 ? 7 : groups[0][1] === 3 ? 3 : groups[0][1] === 2 && groups[1]?.[1] === 2 ? 2 : groups[0][1] === 2 ? 1 : 0;
  return [category, ...groups.map((g) => g[0])];
}

function compareScoreArrays(a: number[], b: number[]): number {
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const va = a[i] ?? 0;
    const vb = b[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export function findOpenBossSeat(seats: (SevenPokerSeat | null)[]): number {
  let bossIdx = -1;
  let bestScore: number[] = [-1];
  for (let i = 0; i < seats.length; i++) {
    const s = seats[i];
    if (!s || s.folded) continue;
    const open = s.cards.filter((e) => e.faceUp).map((e) => e.card);
    const sc = scoreOpenCards(open);
    if (bossIdx === -1 || compareScoreArrays(sc, bestScore) > 0) {
      bossIdx = i;
      bestScore = sc;
    }
  }
  return bossIdx;
}

function findNextSeat(
  seats: (SevenPokerSeat | null)[],
  fromIdx: number,
  pred: (s: SevenPokerSeat) => boolean
): number {
  const len = seats.length;
  for (let o = 1; o <= len; o++) {
    const idx = (fromIdx + o + len) % len;
    const s = seats[idx];
    if (s && pred(s)) return idx;
  }
  return -1;
}

function rebuildSevenPots(state: SevenPokerState): PotSlice[] {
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

export function startSevenPokerHand(
  state: SevenPokerState,
  randomInt?: (max: number) => number
): boolean {
  const playable = state.seats.filter((s): s is SevenPokerSeat => Boolean(s && s.chips > 0));
  if (playable.length < 2) {
    state.phase = 'WAITING';
    state.currentTurnIndex = -1;
    return false;
  }

  state.handNumber += 1;
  state.phase = 'CHOICE';
  state.winners = [];
  state.wonByFold = false;
  state.lastActionEvent = null;
  state.currentBet = 0;
  state.minRaiseIncrement = state.ante;
  state.fullRaiseEpoch = 0;
  state.currentTurnIndex = -1;
  state.bossIndex = -1;
  state.deck = shuffleDeck(createDeck(), randomInt);

  for (const s of state.seats) {
    if (!s) continue;
    s.cards = [];
    s.folded = s.chips <= 0;
    s.allIn = false;
    s.choiceDone = s.folded;
    s.betThisRound = 0;
    s.totalBetThisHand = 0;
    s.needsToAct = false;
    s.actedEpoch = 0;
    s.lastAction = null;
    s.lastActionAmount = 0;

    if (!s.folded) {
      const antePaid = Math.min(s.chips, state.ante);
      s.chips -= antePaid;
      s.totalBetThisHand = antePaid;
      if (s.chips === 0) s.allIn = true;
      for (let i = 0; i < 4; i++) {
        s.cards.push({ card: state.deck.pop()!, faceUp: false });
      }
    }
  }

  state.pots = rebuildSevenPots(state);
  logEntry(state, `핸드 #${state.handNumber} 시작 · 앤티 ${state.ante.toLocaleString()} (초이스 선택)`, 'street');
  return true;
}

export function submitSevenPokerChoice(
  state: SevenPokerState,
  seatIndex: number,
  discardIndex: number,
  openIndex: number
): { ok: boolean; error?: string } {
  if (state.phase !== 'CHOICE') return { ok: false, error: '초이스 단계가 아닙니다.' };
  const seat = state.seats[seatIndex];
  if (!seat || seat.folded || seat.choiceDone || seat.cards.length < 4) {
    return { ok: false, error: '선택할 수 없습니다.' };
  }
  if (
    !Number.isInteger(discardIndex) ||
    !Number.isInteger(openIndex) ||
    discardIndex < 0 ||
    discardIndex >= 4 ||
    openIndex < 0 ||
    openIndex >= 4 ||
    discardIndex === openIndex
  ) {
    return { ok: false, error: '0~3 범위의 정수로 버릴 카드와 공개할 카드를 서로 다르게 선택하세요.' };
  }

  const kept: SevenPokerCardEntry[] = [];
  for (let i = 0; i < 4; i++) {
    if (i === discardIndex) continue;
    kept.push({
      card: seat.cards[i].card,
      faceUp: i === openIndex,
    });
  }
  seat.cards = kept;
  seat.choiceDone = true;

  // Check if all non-folded players completed choice
  const pending = state.seats.some((s) => s && !s.folded && !s.choiceDone);
  if (!pending) {
    beginBettingStreet(state, 'BET_3');
  }
  return { ok: true };
}

export function autoPickSevenChoice(seat: SevenPokerSeat): { discardIndex: number; openIndex: number } {
  // Simple heuristic: keep highest pair or suited/high cards, open medium-high card
  const cards = seat.cards.map((e) => e.card);
  let bestScore = -1;
  let bestDiscard = 0;
  let bestOpen = 1;
  for (let d = 0; d < 4; d++) {
    const rem = cards.filter((_, idx) => idx !== d);
    const ranks = rem.map((c) => c.rank).sort((a, b) => b - a);
    const hasPair = ranks[0] === ranks[1] || ranks[1] === ranks[2];
    const suited = rem[0].suit === rem[1].suit && rem[1].suit === rem[2].suit;
    const score = (hasPair ? 100 : 0) + (suited ? 25 : 0) + ranks[0] * 2 + ranks[1];
    if (score > bestScore) {
      bestScore = score;
      bestDiscard = d;
      bestOpen = d === 0 ? 1 : 0;
    }
  }
  return { discardIndex: bestDiscard, openIndex: bestOpen };
}

function beginBettingStreet(state: SevenPokerState, phase: SevenPokerPhase): void {
  state.phase = phase;
  state.currentBet = 0;
  state.minRaiseIncrement = state.ante;
  state.fullRaiseEpoch = 0;

  for (const s of state.seats) {
    if (!s) continue;
    s.betThisRound = 0;
    s.needsToAct = !s.folded && !s.allIn;
    s.actedEpoch = 0;
    if (!s.folded && !s.allIn) {
      s.lastAction = null;
      s.lastActionAmount = 0;
    }
  }

  const able = state.seats.filter((s) => s && !s.folded && !s.allIn);
  if (able.length < 2) {
    state.currentTurnIndex = -1;
    state.turnDeadline = null;
    advanceSevenStreet(state);
    return;
  }

  const boss = findOpenBossSeat(state.seats);
  state.bossIndex = boss;
  if (boss >= 0 && state.seats[boss] && !state.seats[boss]!.allIn) {
    state.currentTurnIndex = boss;
  } else {
    state.currentTurnIndex = findNextSeat(state.seats, Math.max(0, boss), (s) => !s.folded && !s.allIn);
  }
  if (state.currentTurnIndex >= 0 && state.turnTimeoutSec > 0 && !state.seats[state.currentTurnIndex]?.isBot) {
    state.turnDeadline = Date.now() + state.turnTimeoutSec * 1000;
  } else {
    state.turnDeadline = null;
  }
}

export function getSevenValidActions(state: SevenPokerState, seatIndex: number) {
  if (
    state.phase === 'WAITING' ||
    state.phase === 'CHOICE' ||
    state.phase === 'SHOWDOWN' ||
    state.currentTurnIndex !== seatIndex
  ) {
    return null;
  }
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

export function applySevenPokerAction(
  state: SevenPokerState,
  seatIndex: number,
  action: ActionKind,
  raiseToAmount?: number
): { ok: boolean; error?: string } {
  const valid = getSevenValidActions(state, seatIndex);
  if (!valid) return { ok: false, error: '현재 차례가 아닙니다.' };
  const seat = state.seats[seatIndex]!;

  if (action === 'FOLD') {
    seat.folded = true;
    seat.needsToAct = false;
    seat.actedEpoch = state.fullRaiseEpoch;
    seat.lastAction = 'FOLD';
    seat.lastActionAmount = 0;
    logEntry(state, `${seat.name} 다이`, 'action');
  } else if (action === 'CHECK') {
    if (!valid.canCheck) return { ok: false, error: '체크할 수 없습니다.' };
    seat.needsToAct = false;
    seat.actedEpoch = state.fullRaiseEpoch;
    seat.lastAction = 'CHECK';
    seat.lastActionAmount = 0;
    logEntry(state, `${seat.name} 체크`, 'action');
  } else if (action === 'CALL') {
    if (!valid.canCall) return applySevenPokerAction(state, seatIndex, 'CHECK');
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
      logEntry(state, `${seat.name} 올인 (${seat.betThisRound.toLocaleString()})`, 'action');
    } else {
      seat.lastAction = 'CALL';
      seat.lastActionAmount = pay;
      logEntry(state, `${seat.name} 콜 (${pay.toLocaleString()})`, 'action');
    }
  } else {
    if (action === 'ALL_IN' && !valid.canRaise) return applySevenPokerAction(state, seatIndex, 'CALL');
    if (!valid.canRaise) return { ok: false, error: '베팅할 수 없습니다.' };
    let target = action === 'ALL_IN' ? valid.maxRaiseTo : Math.round(raiseToAmount ?? valid.minRaiseTo);
    target = Math.max(valid.minRaiseTo, Math.min(valid.maxRaiseTo, target));
    const added = target - seat.betThisRound;
    if (added <= 0) return { ok: false, error: '유효하지 않은 금액입니다.' };

    const prevBet = state.currentBet;
    const raiseDelta = target - prevBet;
    const isFull = prevBet === 0 ? target >= state.ante : raiseDelta >= state.minRaiseIncrement;

    seat.chips -= added;
    seat.betThisRound = target;
    seat.totalBetThisHand += added;
    seat.needsToAct = false;
    if (target > state.currentBet) state.currentBet = target;
    if (isFull) {
      state.minRaiseIncrement = prevBet === 0 ? target : raiseDelta;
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
      logEntry(state, `${seat.name} 올인 (${seat.betThisRound.toLocaleString()})`, 'action');
    } else if (prevBet === 0) {
      seat.lastAction = 'BET';
      seat.lastActionAmount = seat.betThisRound;
      logEntry(state, `${seat.name} 벳 (${seat.betThisRound.toLocaleString()})`, 'action');
    } else {
      seat.lastAction = 'RAISE';
      seat.lastActionAmount = seat.betThisRound;
      logEntry(state, `${seat.name} 레이즈 (${seat.betThisRound.toLocaleString()})`, 'action');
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

  state.pots = rebuildSevenPots(state);

  const nonFolded = state.seats.filter((s): s is SevenPokerSeat => Boolean(s && !s.folded));
  if (nonFolded.length === 1) {
    finishSevenByFold(state, nonFolded[0]);
    return { ok: true };
  }

  const next = findNextSeat(state.seats, seatIndex, (s) => !s.folded && !s.allIn && s.needsToAct);
  if (next !== -1) {
    state.currentTurnIndex = next;
    state.turnDeadline =
      state.turnTimeoutSec > 0 && !state.seats[next]?.isBot
        ? Date.now() + state.turnTimeoutSec * 1000
        : null;
    return { ok: true };
  }

  advanceSevenStreet(state);
  return { ok: true };
}

function finishSevenByFold(state: SevenPokerState, winner: SevenPokerSeat): void {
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
  state.winners = [
    {
      potIndex: 0,
      amount: totalWon,
      winnerIds: [winner.playerId],
      handNameKo: '기권승',
      handDetailKo: '상대 전원 다이',
      bestFive: [],
    },
  ];
  logEntry(state, `${winner.name} 승리 (+${totalWon.toLocaleString()} · 기권승)`, 'win');
}

export function advanceSevenStreet(state: SevenPokerState): void {
  const nextPhaseMap: Partial<Record<SevenPokerPhase, { next: SevenPokerPhase; faceUp: boolean; label: string }>> = {
    BET_3: { next: 'BET_4', faceUp: true, label: '4구 오픈' },
    BET_4: { next: 'BET_5', faceUp: true, label: '5구 오픈' },
    BET_5: { next: 'BET_6', faceUp: true, label: '6구 오픈' },
    BET_6: { next: 'BET_7', faceUp: false, label: '7구 히든' },
  };

  if (state.phase === 'BET_7') {
    resolveSevenShowdown(state);
    return;
  }

  const info = nextPhaseMap[state.phase];
  if (!info) return;

  for (const s of state.seats) {
    if (!s || s.folded) continue;
    const c = state.deck.pop();
    if (c) s.cards.push({ card: c, faceUp: info.faceUp });
  }
  logEntry(state, info.label, 'street');
  beginBettingStreet(state, info.next);
}

export function resolveSevenShowdown(state: SevenPokerState): void {
  state.phase = 'SHOWDOWN';
  state.currentTurnIndex = -1;
  state.turnDeadline = null;
  state.wonByFold = false;

  const contribs: Record<string, number> = {};
  const folded = new Set<string>();
  const hands: Record<string, EvaluatedHand> = {};

  for (const s of state.seats) {
    if (!s) continue;
    if (s.totalBetThisHand > 0) contribs[s.playerId] = s.totalBetThisHand;
    if (s.folded) folded.add(s.playerId);
    else if (s.cards.length >= 5) {
      hands[s.playerId] = evaluateBestHand(s.cards.map((e) => e.card));
    }
  }

  const { pots, refunds } = calculateSidePots(contribs, folded);
  for (const [pid, amt] of Object.entries(refunds)) {
    const s = state.seats.find((x) => x?.playerId === pid);
    if (s) s.chips += amt;
  }

  const order = state.seats.filter((s): s is SevenPokerSeat => Boolean(s)).map((s) => s.playerId);
  const { payouts, results } = distributePots(pots, hands, order);
  for (const [pid, amt] of Object.entries(payouts)) {
    const s = state.seats.find((x) => x?.playerId === pid);
    if (s) s.chips += amt;
  }
  state.pots = pots;
  state.winners = results;
  for (const r of results) {
    const names = r.winnerIds.map((id) => state.seats.find((s) => s?.playerId === id)?.name ?? id).join(', ');
    logEntry(state, `${names} 팟 획득 (+${r.amount.toLocaleString()} · ${r.handNameKo})`, 'win');
  }
}

export function decideSevenBotAction(state: SevenPokerState, seatIndex: number): { action: ActionKind; raiseTo?: number } {
  const valid = getSevenValidActions(state, seatIndex);
  if (!valid) return { action: 'CHECK' };
  const seat = state.seats[seatIndex]!;
  const cards = seat.cards.map((e) => e.card);
  const sc = cards.length >= 5 ? evaluateBestHand(cards).category : scoreOpenCards(cards)[0];
  const strength = Math.min(1, 0.25 + sc * 0.14 + (Math.random() - 0.5) * 0.14);
  const pot = state.pots.reduce((a, p) => a + p.amount, 0) || state.ante * 2;

  if (valid.canCheck) {
    if (valid.canRaise && strength > 0.65 && Math.random() < 0.55) {
      const half = Math.min(valid.maxRaiseTo, Math.max(valid.minRaiseTo, Math.round((pot * 0.5) / 10) * 10));
      return { action: valid.isBet ? 'BET' : 'RAISE', raiseTo: half };
    }
    return { action: 'CHECK' };
  }

  if (strength < 0.3 && valid.callAmount > state.ante * 2) return { action: 'FOLD' };
  if (valid.canRaise && strength > 0.78 && Math.random() < 0.4) {
    const raiseTo = Math.min(valid.maxRaiseTo, Math.max(valid.minRaiseTo, Math.round((state.currentBet + pot * 0.5) / 10) * 10));
    return { action: 'RAISE', raiseTo };
  }
  return { action: 'CALL' };
}

export function formatSevenCardLabel(card: Card): string {
  return `${rankToLabel(card.rank)}${card.suit}`;
}

export function forfeitSevenPokerSeat(state: SevenPokerState, seatIndex: number): void {
  const seat = state.seats[seatIndex];
  if (!seat) return;
  if (state.phase === 'WAITING' || state.phase === 'SHOWDOWN') return;

  seat.folded = true;
  seat.needsToAct = false;
  seat.choiceDone = true;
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

  const nonFolded = state.seats.filter((s): s is SevenPokerSeat => Boolean(s && !s.folded));
  if (nonFolded.length === 1) {
    finishSevenByFold(state, nonFolded[0]);
    return;
  }
  if (nonFolded.length === 0) {
    state.phase = 'WAITING';
    state.currentTurnIndex = -1;
    state.turnDeadline = null;
    return;
  }

  if (state.phase === 'CHOICE') {
    const pending = state.seats.some((s) => s && !s.folded && !s.choiceDone);
    if (!pending) {
      beginBettingStreet(state, 'BET_3');
    }
    return;
  }

  if (state.currentTurnIndex === seatIndex) {
    const next = findNextSeat(state.seats, seatIndex, (s) => !s.folded && !s.allIn && s.needsToAct);
    if (next !== -1) {
      state.currentTurnIndex = next;
      state.turnDeadline =
        state.turnTimeoutSec > 0 && !state.seats[next]?.isBot
          ? Date.now() + state.turnTimeoutSec * 1000
          : null;
    } else {
      advanceSevenStreet(state);
    }
  } else {
    const anyPending = state.seats.some((s) => s && !s.folded && !s.allIn && s.needsToAct);
    if (!anyPending) {
      advanceSevenStreet(state);
    }
  }
}
