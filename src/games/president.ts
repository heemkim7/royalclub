import type { Card, HandLogEntry, Rank, Suit } from '../poker/types.ts';

export type PresidentCard = Card & {
  id: string;
  isJoker?: boolean;
};

export type PresidentPhase = 'WAITING' | 'PLAYING' | 'ROUND_END';

export type PresidentTitle = '대통령' | '부통령' | '평민' | '빈민' | '꼴찌';

export interface PresidentPlayCombo {
  seatIndex: number;
  playerId: string;
  playerName: string;
  cards: PresidentCard[];
  count: number;
  power: number; // effective rank power
  labelKo: string;
  isRevolution: boolean;
}

export interface PresidentSeat {
  seatIndex: number;
  playerId: string;
  name: string;
  chips: number;
  isBot: boolean;
  connected: boolean;
  inRound: boolean;
  hand: PresidentCard[];
  passedThisTrick: boolean;
  finishOrder: number | null; // 1 = President
  title: PresidentTitle | null;
  prevTitle: PresidentTitle | null;
  chipDelta: number;
  lastActionText: string | null;
}

export interface PresidentState {
  roomId: string;
  hostId: string;
  roomName: string;
  maxSeats: number;
  ante: number;
  startingChips: number;
  turnTimeoutSec: number;
  handNumber: number;
  phase: PresidentPhase;
  paused: boolean;
  seats: (PresidentSeat | null)[];
  revolution: boolean;
  currentTrick: PresidentPlayCombo | null;
  lastPlayedSeatIndex: number;
  currentTurnIndex: number;
  turnDeadline: number | null;
  finishCount: number;
  lastEventBanner: string | null;
  actionSeq: number;
  lastSoundEvent: { seq: number; kind: 'deal' | 'play' | 'pass' | 'revolution' | 'clear' | 'win' } | null;
  handLogs: HandLogEntry[];
}

function defaultRand(max: number): number {
  return Math.floor(Math.random() * max);
}

function addLog(state: PresidentState, text: string, kind: HandLogEntry['kind'] = 'info'): void {
  state.handLogs.push({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    text,
    kind,
    timestamp: Date.now(),
  });
  if (state.handLogs.length > 50) {
    state.handLogs.splice(0, state.handLogs.length - 50);
  }
}

function emitSound(
  state: PresidentState,
  kind: 'deal' | 'play' | 'pass' | 'revolution' | 'clear' | 'win'
): void {
  state.actionSeq += 1;
  state.lastSoundEvent = { seq: state.actionSeq, kind };
}

export function getPresidentRankPower(rank: Rank, revolution: boolean, isJoker = false): number {
  if (isJoker) return 99;
  // Standard Daifugo/President order: 3(1) < 4(2) < ... < K(11) < A(12) < 2(13)
  const baseOrder = rank === 2 ? 13 : rank - 2; // 3->1 ... 14(A)->12, 2->13
  return revolution ? 14 - baseOrder : baseOrder;
}

export function formatPresidentRank(rank: Rank, isJoker = false): string {
  if (isJoker) return '조커';
  if (rank === 14) return 'A';
  if (rank === 13) return 'K';
  if (rank === 12) return 'Q';
  if (rank === 11) return 'J';
  return String(rank);
}

export function sortPresidentHand(hand: PresidentCard[], revolution: boolean): PresidentCard[] {
  return [...hand].sort((a, b) => {
    const pa = getPresidentRankPower(a.rank, revolution, a.isJoker);
    const pb = getPresidentRankPower(b.rank, revolution, b.isJoker);
    if (pa !== pb) return pa - pb;
    return a.suit.localeCompare(b.suit);
  });
}

export function createPresidentDeck(): PresidentCard[] {
  const suits: Suit[] = ['s', 'h', 'd', 'c'];
  const ranks: Rank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
  const deck: PresidentCard[] = [];
  for (const rank of ranks) {
    for (const suit of suits) {
      deck.push({ id: `${rank}-${suit}`, rank, suit });
    }
  }
  deck.push({ id: 'joker-1', rank: 14, suit: 's', isJoker: true });
  deck.push({ id: 'joker-2', rank: 14, suit: 'h', isJoker: true });
  return deck;
}

export function validatePresidentSelection(
  cards: PresidentCard[],
  currentTrick: PresidentPlayCombo | null,
  revolution: boolean
): { valid: boolean; power: number; labelKo: string; isRevolution: boolean; error?: string } {
  if (cards.length === 0 || cards.length > 4) {
    return { valid: false, power: 0, labelKo: '', isRevolution: false, error: '1~4장의 같은 숫자를 선택하세요.' };
  }

  const nonJokers = cards.filter((c) => !c.isJoker);
  if (nonJokers.length > 0) {
    const firstRank = nonJokers[0].rank;
    if (!nonJokers.every((c) => c.rank === firstRank)) {
      return { valid: false, power: 0, labelKo: '', isRevolution: false, error: '같은 숫자의 카드만 묶어서 낼 수 있습니다 (조커 포함 가능).' };
    }
  }

  if (currentTrick && cards.length !== currentTrick.count) {
    return {
      valid: false,
      power: 0,
      labelKo: '',
      isRevolution: false,
      error: `현재 장수(${currentTrick.count}장)에 맞춰 내야 합니다.`,
    };
  }

  const isPureJoker = nonJokers.length === 0;
  const repCard = nonJokers[0] ?? cards[0];
  const power = getPresidentRankPower(repCard.rank, revolution, isPureJoker);

  if (currentTrick && power <= currentTrick.power) {
    return {
      valid: false,
      power: 0,
      labelKo: '',
      isRevolution: false,
      error: '현재 바닥 패보다 더 높은 숫자여야 합니다.',
    };
  }

  const countWord =
    cards.length === 1 ? '싱글' : cards.length === 2 ? '페어' : cards.length === 3 ? '트리플' : '혁명 포카드';
  const rankLabel = isPureJoker ? '조커' : formatPresidentRank(repCard.rank, false);
  const labelKo = cards.length === 4 ? `🔥 ${rankLabel} 포카드 혁명!` : `${rankLabel} ${countWord}`;

  return {
    valid: true,
    power,
    labelKo,
    isRevolution: cards.length === 4,
  };
}

function titleForOrder(order: number, total: number): PresidentTitle {
  if (order === 1) return '대통령';
  if (order === total) return '꼴찌';
  if (total >= 4 && order === 2) return '부통령';
  if (total >= 4 && order === total - 1) return '빈민';
  return '평민';
}

function getActiveUnfinishedIndices(state: PresidentState): number[] {
  const res: number[] = [];
  for (let i = 0; i < state.seats.length; i++) {
    const s = state.seats[i];
    if (s && s.inRound && s.finishOrder === null) res.push(i);
  }
  return res;
}

function findNextTurn(state: PresidentState, fromIdx: number): number {
  const len = state.seats.length;
  for (let step = 1; step <= len; step++) {
    const idx = (fromIdx + step) % len;
    const s = state.seats[idx];
    if (s && s.inRound && s.finishOrder === null && !s.passedThisTrick) {
      return idx;
    }
  }
  return -1;
}

export function startPresidentRound(
  state: PresidentState,
  rand: (maxExclusive: number) => number = defaultRand
): boolean {
  const playable = state.seats.filter((s): s is PresidentSeat => Boolean(s && s.chips > 0));
  if (playable.length < 2) {
    state.phase = 'WAITING';
    return false;
  }

  state.handNumber += 1;
  state.revolution = false;
  state.currentTrick = null;
  state.lastPlayedSeatIndex = -1;
  state.finishCount = 0;
  state.lastEventBanner = null;

  const deck = createPresidentDeck();
  for (let i = deck.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }

  const activeSeats: PresidentSeat[] = [];
  for (const s of state.seats) {
    if (!s) continue;
    s.hand = [];
    s.passedThisTrick = false;
    s.lastActionText = null;
    s.chipDelta = 0;
    s.prevTitle = s.title;
    s.title = null;
    s.finishOrder = null;
    if (s.chips > 0) {
      s.inRound = true;
      activeSeats.push(s);
    } else {
      s.inRound = false;
    }
  }

  // Deal entire deck evenly across active players
  for (let i = 0; i < deck.length; i++) {
    activeSeats[i % activeSeats.length].hand.push(deck[i]);
  }
  for (const s of activeSeats) {
    s.hand = sortPresidentHand(s.hand, false);
  }

  // Tax exchange from previous round if titles exist
  const taxNotes: string[] = [];
  const prevPres = activeSeats.find((s) => s.prevTitle === '대통령');
  const prevBeggar = activeSeats.find((s) => s.prevTitle === '꼴찌');
  if (prevPres && prevBeggar && prevPres.seatIndex !== prevBeggar.seatIndex && prevBeggar.hand.length >= 2 && prevPres.hand.length >= 2) {
    const taxGive = prevBeggar.hand.splice(-2, 2);
    const presReturn = prevPres.hand.splice(0, 2);
    prevPres.hand.push(...taxGive);
    prevBeggar.hand.push(...presReturn);
    prevPres.hand = sortPresidentHand(prevPres.hand, false);
    prevBeggar.hand = sortPresidentHand(prevBeggar.hand, false);
    taxNotes.push(`${prevBeggar.name} → ${prevPres.name} 최고 패 2장`);
  }
  if (activeSeats.length >= 4) {
    const prevVp = activeSeats.find((s) => s.prevTitle === '부통령');
    const prevPeon = activeSeats.find((s) => s.prevTitle === '빈민');
    if (prevVp && prevPeon && prevVp.seatIndex !== prevPeon.seatIndex && prevPeon.hand.length >= 1 && prevVp.hand.length >= 1) {
      const vpTaxGive = prevPeon.hand.splice(-1, 1);
      const vpReturn = prevVp.hand.splice(0, 1);
      prevVp.hand.push(...vpTaxGive);
      prevPeon.hand.push(...vpReturn);
      prevVp.hand = sortPresidentHand(prevVp.hand, false);
      prevPeon.hand = sortPresidentHand(prevPeon.hand, false);
      taxNotes.push(`${prevPeon.name} → ${prevVp.name} 최고 패 1장`);
    }
  }
  if (taxNotes.length > 0) {
    state.lastEventBanner = `세금 상납: ${taxNotes.join(' · ')} 조공!`;
    addLog(state, state.lastEventBanner, 'info');
  }

  // Starter: previous 꼴찌 starts if present, else player holding 3♣ (or first seat)
  let starter = activeSeats[0].seatIndex;
  if (prevBeggar) {
    starter = prevBeggar.seatIndex;
  } else {
    const club3Holder = activeSeats.find((s) => s.hand.some((c) => !c.isJoker && c.rank === 3 && c.suit === 'c'));
    if (club3Holder) starter = club3Holder.seatIndex;
  }

  state.phase = 'PLAYING';
  state.currentTurnIndex = starter;
  state.turnDeadline = state.turnTimeoutSec > 0 ? Date.now() + state.turnTimeoutSec * 1000 : null;
  emitSound(state, 'deal');
  addLog(state, `판 #${state.handNumber} 시작 (${activeSeats.length}인 · 선: ${state.seats[starter]?.name})`, 'street');
  return true;
}

function finalizePresidentRound(state: PresidentState): void {
  const active = state.seats.filter((s): s is PresidentSeat => Boolean(s && s.inRound));
  const total = active.length;

  // Assign finishOrder to any remaining single player
  const remaining = active.filter((s) => s.finishOrder === null);
  for (const r of remaining) {
    state.finishCount += 1;
    r.finishOrder = state.finishCount;
    r.title = titleForOrder(r.finishOrder, total);
  }

  // Zero-sum chip settlement based on finish placement
  const multipliers =
    total === 2
      ? [1, -1]
      : total === 3
        ? [1, 0, -1]
        : total === 4
          ? [2, 1, -1, -2]
          : total === 5
            ? [2, 1, 0, -1, -2]
            : [3, 1, 0, 0, -1, -3];

  const ordered = [...active].sort((a, b) => (a.finishOrder ?? 99) - (b.finishOrder ?? 99));
  let poolCollected = 0;
  for (let i = ordered.length - 1; i >= 0; i--) {
    const mult = multipliers[i] ?? 0;
    if (mult < 0) {
      const pay = Math.min(ordered[i].chips, Math.abs(mult) * state.ante);
      ordered[i].chips -= pay;
      ordered[i].chipDelta = -pay;
      poolCollected += pay;
    }
  }
  const totalPos = ordered.reduce((acc, s, idx) => acc + Math.max(0, multipliers[idx] ?? 0), 0);
  let distributed = 0;
  ordered.forEach((s, idx) => {
    const mult = multipliers[idx] ?? 0;
    if (mult > 0 && totalPos > 0) {
      const reward = idx === 0 ? poolCollected - distributed : Math.floor((poolCollected * mult) / totalPos);
      const actual = Math.min(poolCollected - distributed, reward);
      s.chips += actual;
      s.chipDelta = actual;
      distributed += actual;
    }
  });
  if (ordered[0] && distributed < poolCollected) {
    const extra = poolCollected - distributed;
    ordered[0].chips += extra;
    ordered[0].chipDelta += extra;
  }

  state.phase = 'ROUND_END';
  state.currentTurnIndex = -1;
  state.turnDeadline = null;
  state.lastEventBanner = `👑 대통령 ${ordered[0]?.name}! (꼴찌: ${ordered[ordered.length - 1]?.name})`;
  emitSound(state, 'win');
  addLog(state, `판 #${state.handNumber} 종료 — ${state.lastEventBanner}`, 'win');
}

export function playPresidentCards(
  state: PresidentState,
  seatIndex: number,
  cardIds: string[]
): { ok: boolean; error?: string } {
  if (state.phase !== 'PLAYING' || state.currentTurnIndex !== seatIndex) {
    return { ok: false, error: '지금은 내 차례가 아닙니다.' };
  }
  const seat = state.seats[seatIndex];
  if (!seat || !seat.inRound || seat.finishOrder !== null) {
    return { ok: false, error: '이미 완료했거나 참여 중이 아닙니다.' };
  }

  const chosen: PresidentCard[] = [];
  const chosenSet = new Set<string>();
  for (const id of cardIds) {
    if (chosenSet.has(id)) continue;
    const found = seat.hand.find((c) => c.id === id);
    if (!found) return { ok: false, error: '보유하지 않은 카드가 포함되어 있습니다.' };
    chosen.push(found);
    chosenSet.add(id);
  }

  const check = validatePresidentSelection(chosen, state.currentTrick, state.revolution);
  if (!check.valid) {
    return { ok: false, error: check.error || '낼 수 없는 조합입니다.' };
  }

  seat.hand = seat.hand.filter((c) => !chosenSet.has(c.id));
  seat.passedThisTrick = false;
  seat.lastActionText = check.labelKo;

  let trickPower = check.power;
  if (check.isRevolution) {
    state.revolution = !state.revolution;
    trickPower = validatePresidentSelection(chosen, null, state.revolution).power;
    for (const s of state.seats) {
      if (s && s.inRound) s.hand = sortPresidentHand(s.hand, state.revolution);
    }
    state.lastEventBanner = `🔥 ${seat.name} 혁명 발동! 카드 서열이 ${state.revolution ? '역전' : '정상 복구'}되었습니다!`;
    emitSound(state, 'revolution');
  } else {
    emitSound(state, 'play');
  }

  state.currentTrick = {
    seatIndex,
    playerId: seat.playerId,
    playerName: seat.name,
    cards: chosen,
    count: chosen.length,
    power: trickPower,
    labelKo: check.labelKo,
    isRevolution: check.isRevolution,
  };
  state.lastPlayedSeatIndex = seatIndex;
  addLog(state, `${seat.name}: ${check.labelKo} 제출 (남은 ${seat.hand.length}장)`, 'action');

  if (seat.hand.length === 0) {
    const activeTotal = state.seats.filter((s) => Boolean(s && s.inRound)).length;
    state.finishCount += 1;
    seat.finishOrder = state.finishCount;
    seat.title = titleForOrder(seat.finishOrder, activeTotal);
    state.lastEventBanner = `🎉 ${seat.name} ${seat.title} 확정!`;
    addLog(state, `${seat.name} 손패 모두 소진 → ${seat.title}!`, 'win');
  }

  const unfinished = getActiveUnfinishedIndices(state);
  if (unfinished.length <= 1) {
    finalizePresidentRound(state);
    return { ok: true };
  }

  const next = findNextTurn(state, seatIndex);
  if (next === -1 || next === seatIndex) {
    // Everyone else passed or already finished — clear trick and lead fresh
    state.currentTrick = null;
    for (const s of state.seats) {
      if (s) s.passedThisTrick = false;
    }
    state.currentTurnIndex = seat.finishOrder === null ? seatIndex : findNextTurn(state, seatIndex);
    emitSound(state, 'clear');
  } else {
    state.currentTurnIndex = next;
  }
  state.turnDeadline = state.turnTimeoutSec > 0 ? Date.now() + state.turnTimeoutSec * 1000 : null;
  return { ok: true };
}

export function passPresidentTurn(
  state: PresidentState,
  seatIndex: number
): { ok: boolean; error?: string } {
  if (state.phase !== 'PLAYING' || state.currentTurnIndex !== seatIndex) {
    return { ok: false, error: '지금은 내 차례가 아닙니다.' };
  }
  if (!state.currentTrick) {
    return { ok: false, error: '선 플레이어는 패스할 수 없습니다.' };
  }
  const seat = state.seats[seatIndex];
  if (!seat || !seat.inRound) return { ok: false, error: '참여 중이 아닙니다.' };

  seat.passedThisTrick = true;
  seat.lastActionText = '패스';
  addLog(state, `${seat.name}: 패스`, 'action');

  const next = findNextTurn(state, seatIndex);
  if (next === -1 || next === state.lastPlayedSeatIndex) {
    // Trick cleared — return lead to last player who played (or next unfinished after them)
    const leaderSeat = state.seats[state.lastPlayedSeatIndex];
    state.currentTrick = null;
    for (const s of state.seats) {
      if (s) {
        s.passedThisTrick = false;
        if (s.finishOrder === null) s.lastActionText = null;
      }
    }
    const newLeader =
      leaderSeat && leaderSeat.inRound && leaderSeat.finishOrder === null
        ? leaderSeat.seatIndex
        : findNextTurn(state, state.lastPlayedSeatIndex);
    state.currentTurnIndex = newLeader;
    state.lastEventBanner = `${state.seats[newLeader]?.name ?? ''} 판 쓸기! 선 잡음`;
    emitSound(state, 'clear');
  } else {
    state.currentTurnIndex = next;
    emitSound(state, 'pass');
  }
  state.turnDeadline = state.turnTimeoutSec > 0 ? Date.now() + state.turnTimeoutSec * 1000 : null;
  return { ok: true };
}

export function forfeitPresidentSeat(state: PresidentState, seatIndex: number): void {
  const seat = state.seats[seatIndex];
  if (!seat || !seat.inRound) return;
  seat.inRound = false;
  seat.hand = [];
  addLog(state, `${seat.name} 퇴장`, 'info');
  if (state.phase !== 'PLAYING') return;

  const unfinished = getActiveUnfinishedIndices(state);
  if (unfinished.length <= 1) {
    finalizePresidentRound(state);
    return;
  }
  if (state.currentTurnIndex === seatIndex) {
    const next = findNextTurn(state, seatIndex);
    if (next === -1) {
      state.currentTrick = null;
      for (const s of state.seats) if (s) s.passedThisTrick = false;
      state.currentTurnIndex = unfinished[0];
    } else {
      state.currentTurnIndex = next;
    }
    state.turnDeadline = state.turnTimeoutSec > 0 ? Date.now() + state.turnTimeoutSec * 1000 : null;
  }
}

export function findValidPresidentMoves(
  hand: PresidentCard[],
  currentTrick: PresidentPlayCombo | null,
  revolution: boolean
): PresidentCard[][] {
  const byRank = new Map<Rank, PresidentCard[]>();
  const jokers = hand.filter((c) => c.isJoker);
  for (const c of hand) {
    if (c.isJoker) continue;
    const arr = byRank.get(c.rank) ?? [];
    arr.push(c);
    byRank.set(c.rank, arr);
  }

  const moves: PresidentCard[][] = [];
  const sortedGroups = Array.from(byRank.entries()).sort(
    (a, b) => getPresidentRankPower(a[0], revolution, false) - getPresidentRankPower(b[0], revolution, false)
  );

  const targetCounts = currentTrick ? [currentTrick.count] : [4, 3, 2, 1];
  for (const cnt of targetCounts) {
    for (const [, group] of sortedGroups) {
      if (group.length >= cnt) {
        const combo = group.slice(0, cnt);
        if (validatePresidentSelection(combo, currentTrick, revolution).valid) {
          moves.push(combo);
        }
      } else if (group.length + jokers.length >= cnt && group.length >= 1) {
        const combo = [...group, ...jokers.slice(0, cnt - group.length)];
        if (validatePresidentSelection(combo, currentTrick, revolution).valid) {
          moves.push(combo);
        }
      }
    }
    if (jokers.length >= cnt) {
      const jCombo = jokers.slice(0, cnt);
      if (validatePresidentSelection(jCombo, currentTrick, revolution).valid) {
        moves.push(jCombo);
      }
    }
  }
  return moves;
}

export function decidePresidentBotMove(
  state: PresidentState,
  seatIndex: number
): { type: 'play'; cardIds: string[] } | { type: 'pass' } {
  const seat = state.seats[seatIndex]!;
  const moves = findValidPresidentMoves(seat.hand, state.currentTrick, state.revolution);
  if (moves.length === 0) return { type: 'pass' };

  if (!state.currentTrick) {
    // Prefer shedding multi-card combos (without burning jokers) of lowest power
    const nonJokerMoves = moves.filter((m) => m.every((c) => !c.isJoker));
    const pool = nonJokerMoves.length > 0 ? nonJokerMoves : moves;
    pool.sort((a, b) => {
      if (a.length !== b.length) return b.length - a.length;
      const pa = validatePresidentSelection(a, null, state.revolution).power;
      const pb = validatePresidentSelection(b, null, state.revolution).power;
      return pa - pb;
    });
    return { type: 'play', cardIds: pool[0].map((c) => c.id) };
  }

  // Pick weakest winning move, conserving jokers unless almost out of cards
  moves.sort((a, b) => {
    const aj = a.filter((c) => c.isJoker).length;
    const bj = b.filter((c) => c.isJoker).length;
    if (aj !== bj) return aj - bj;
    const pa = validatePresidentSelection(a, state.currentTrick, state.revolution).power;
    const pb = validatePresidentSelection(b, state.currentTrick, state.revolution).power;
    return pa - pb;
  });

  const best = moves[0];
  if (best.some((c) => c.isJoker) && seat.hand.length > 4 && Math.random() < 0.45) {
    return { type: 'pass' };
  }
  return { type: 'play', cardIds: best.map((c) => c.id) };
}
