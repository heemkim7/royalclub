import { calculateSidePots } from '../poker/pots.ts';
import type { ActionKind, HandLogEntry, PotSlice, PotWinResult } from '../poker/types.ts';

export type IndianPokerPhase = 'WAITING' | 'BETTING' | 'SHOWDOWN';

export interface IndianPokerCard {
  id: string;
  rank: number; // 1..10
  suit: 'red' | 'black';
}

export interface IndianPokerSeat {
  seatIndex: number;
  playerId: string;
  name: string;
  chips: number;
  isBot: boolean;
  connected: boolean;
  inHand: boolean;
  folded: boolean;
  allIn: boolean;
  card: IndianPokerCard | null;
  currentBet: number;
  totalBetThisHand: number;
  penaltyPaid: number;
  actedThisRound: boolean;
  lastActionEpoch: number;
  lastActionText: string | null;
  lastWonAmount: number;
}

export interface IndianPokerValidActions {
  canCheck: boolean;
  canCall: boolean;
  callAmount: number;
  canBet: boolean;
  minBet: number;
  canRaise: boolean;
  minRaiseTo: number;
  maxBetTo: number;
  canAllIn: boolean;
  canFold: boolean;
}

export interface IndianPokerState {
  roomId: string;
  hostId: string;
  roomName: string;
  maxSeats: number;
  ante: number;
  startingChips: number;
  turnTimeoutSec: number;
  handNumber: number;
  phase: IndianPokerPhase;
  paused: boolean;
  seats: (IndianPokerSeat | null)[];
  deck: IndianPokerCard[];
  dealerIndex: number;
  currentTurnIndex: number;
  turnDeadline: number | null;
  currentBet: number;
  minRaiseIncrement: number;
  fullRaiseEpoch: number;
  pots: PotSlice[];
  penaltyPot: number;
  potResults: PotWinResult[];
  winnerIds: string[];
  winnerNames: string[];
  wonByFold: boolean;
  actionSeq: number;
  lastEventBanner: string | null;
  lastSoundEvent: {
    seq: number;
    kind: 'deal' | 'bet' | 'raise' | 'check' | 'call' | 'fold' | 'penalty' | 'all_in' | 'win';
  } | null;
  handLogs: HandLogEntry[];
}

export function createIndianPokerDeck(): IndianPokerCard[] {
  const deck: IndianPokerCard[] = [];
  for (let rank = 1; rank <= 10; rank++) {
    deck.push({ id: `ip-${rank}-r`, rank, suit: 'red' });
    deck.push({ id: `ip-${rank}-b`, rank, suit: 'black' });
  }
  return deck;
}

export function shuffleIndianPokerDeck(
  deck: IndianPokerCard[],
  rand: (n: number) => number = (n) => Math.floor(Math.random() * n)
): IndianPokerCard[] {
  const copy = [...deck];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function logIndianPoker(state: IndianPokerState, text: string, kind: HandLogEntry['kind'] = 'info'): void {
  state.handLogs.push({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    text,
    kind,
    timestamp: Date.now(),
  });
  if (state.handLogs.length > 60) {
    state.handLogs.splice(0, state.handLogs.length - 60);
  }
}

export function getIndianPokerCardLabel(rank: number): string {
  return rank === 1 ? '1 (A)' : String(rank);
}

export function getIndianPokerTotalPot(state: IndianPokerState): number {
  let sum = state.penaltyPot;
  for (const s of state.seats) {
    if (s) sum += s.totalBetThisHand;
  }
  return sum;
}

function syncIndianPokerPots(state: IndianPokerState): void {
  const contributions: Record<string, number> = {};
  const foldedIds = new Set<string>();
  for (const s of state.seats) {
    if (!s || !s.inHand) continue;
    contributions[s.playerId] = s.totalBetThisHand;
    if (s.folded) foldedIds.add(s.playerId);
  }
  const { pots } = calculateSidePots(contributions, foldedIds);
  state.pots = pots;
}

function getClockwiseSeatOrderFromLeftOfDealer(state: IndianPokerState): string[] {
  const order: string[] = [];
  const len = state.seats.length;
  for (let offset = 1; offset <= len; offset++) {
    const idx = (state.dealerIndex + offset) % len;
    const s = state.seats[idx];
    if (s && s.inHand) order.push(s.playerId);
  }
  return order;
}

function findNextActiveIndex(state: IndianPokerState, fromIndex: number, includeSelf = false): number {
  const len = state.seats.length;
  const start = includeSelf ? 0 : 1;
  for (let offset = start; offset <= len; offset++) {
    const idx = (fromIndex + offset) % len;
    const s = state.seats[idx];
    if (s && s.inHand && !s.folded && !s.allIn && s.chips > 0) {
      return idx;
    }
  }
  return -1;
}

function findNextEligibleDealer(state: IndianPokerState): number {
  const len = state.seats.length;
  const from = state.dealerIndex >= 0 ? state.dealerIndex : -1;
  for (let offset = 1; offset <= len; offset++) {
    const idx = (from + offset + len) % len;
    const s = state.seats[idx];
    if (s && s.chips > 0) return idx;
  }
  return -1;
}

export function createIndianPokerState(params: {
  roomId: string;
  hostId: string;
  roomName: string;
  maxSeats: number;
  ante: number;
  startingChips: number;
  turnTimeoutSec: number;
  seats: (IndianPokerSeat | null)[];
}): IndianPokerState {
  return {
    roomId: params.roomId,
    hostId: params.hostId,
    roomName: params.roomName,
    maxSeats: params.maxSeats,
    ante: params.ante,
    startingChips: params.startingChips,
    turnTimeoutSec: params.turnTimeoutSec,
    handNumber: 0,
    phase: 'WAITING',
    paused: false,
    seats: params.seats,
    deck: [],
    dealerIndex: -1,
    currentTurnIndex: -1,
    turnDeadline: null,
    currentBet: 0,
    minRaiseIncrement: params.ante,
    fullRaiseEpoch: 0,
    pots: [],
    penaltyPot: 0,
    potResults: [],
    winnerIds: [],
    winnerNames: [],
    wonByFold: false,
    actionSeq: 0,
    lastEventBanner: null,
    lastSoundEvent: null,
    handLogs: [],
  };
}

export function startIndianPokerHand(
  state: IndianPokerState,
  rand: (n: number) => number = (n) => Math.floor(Math.random() * n)
): { started: boolean } {
  const activeSeats = state.seats.filter((s): s is IndianPokerSeat => Boolean(s && s.chips > 0));
  if (activeSeats.length < 2) {
    state.phase = 'WAITING';
    state.currentTurnIndex = -1;
    state.turnDeadline = null;
    return { started: false };
  }

  state.handNumber += 1;
  state.dealerIndex = findNextEligibleDealer(state);
  state.deck = shuffleIndianPokerDeck(createIndianPokerDeck(), rand);
  state.currentBet = 0;
  state.minRaiseIncrement = state.ante;
  state.fullRaiseEpoch = 0;
  state.pots = [];
  state.penaltyPot = 0;
  state.potResults = [];
  state.winnerIds = [];
  state.winnerNames = [];
  state.wonByFold = false;

  for (const s of state.seats) {
    if (!s) continue;
    s.card = null;
    s.folded = false;
    s.allIn = false;
    s.currentBet = 0;
    s.totalBetThisHand = 0;
    s.penaltyPaid = 0;
    s.actedThisRound = false;
    s.lastActionEpoch = -1;
    s.lastActionText = null;
    s.lastWonAmount = 0;

    if (s.chips > 0) {
      s.inHand = true;
      const antePaid = Math.min(s.chips, state.ante);
      s.chips -= antePaid;
      s.totalBetThisHand = antePaid;
      s.currentBet = antePaid;
      if (s.chips === 0) s.allIn = true;
      const dealt = state.deck.pop() ?? null;
      s.card = dealt;
    } else {
      s.inHand = false;
    }
  }

  // Everyone pays ante equally (or shorter all-in); set baseline currentBet to max ante paid
  let maxAnte = 0;
  for (const s of state.seats) {
    if (s && s.inHand && s.currentBet > maxAnte) maxAnte = s.currentBet;
  }
  state.currentBet = maxAnte;
  state.phase = 'BETTING';
  syncIndianPokerPots(state);

  const firstToAct = findNextActiveIndex(state, state.dealerIndex, false);
  if (firstToAct === -1) {
    // Everyone went all-in on the ante -> immediate showdown!
    resolveIndianPokerShowdown(state, false);
    return { started: true };
  }

  state.currentTurnIndex = firstToAct;
  state.turnDeadline = state.turnTimeoutSec > 0 ? Date.now() + state.turnTimeoutSec * 1000 : null;
  state.actionSeq += 1;
  state.lastSoundEvent = { seq: state.actionSeq, kind: 'deal' };
  state.lastEventBanner = `핸드 #${state.handNumber} 시작! 이마에 카드를 붙였습니다. (앤티 ${state.ante.toLocaleString()})`;
  logIndianPoker(state, `핸드 #${state.handNumber} 시작 (참가 ${activeSeats.length}명)`, 'info');
  return { started: true };
}

export function getIndianPokerValidActions(state: IndianPokerState, seatIndex: number): IndianPokerValidActions {
  const empty: IndianPokerValidActions = {
    canCheck: false,
    canCall: false,
    callAmount: 0,
    canBet: false,
    minBet: 0,
    canRaise: false,
    minRaiseTo: 0,
    maxBetTo: 0,
    canAllIn: false,
    canFold: false,
  };
  if (state.paused || state.phase !== 'BETTING' || state.currentTurnIndex !== seatIndex) return empty;
  const seat = state.seats[seatIndex];
  if (!seat || !seat.inHand || seat.folded || seat.allIn || seat.chips <= 0) return empty;

  const toCall = Math.max(0, state.currentBet - seat.currentBet);
  const maxBetTo = seat.currentBet + seat.chips;
  const hasPriorFullRaise = seat.lastActionEpoch === state.fullRaiseEpoch;

  const canCheck = toCall === 0;
  const canCall = toCall > 0 && seat.chips > toCall;
  const canAllIn = seat.chips > 0;
  const canFold = true;

  const minOpenBetTo = state.currentBet + Math.max(state.ante, state.minRaiseIncrement);
  const canRaiseByStack = maxBetTo >= minOpenBetTo && !hasPriorFullRaise;
  const canBet = toCall === 0 && canRaiseByStack && maxBetTo > state.currentBet;
  const canRaise = toCall > 0 && canRaiseByStack && maxBetTo > state.currentBet;

  return {
    canCheck,
    canCall,
    callAmount: Math.min(toCall, seat.chips),
    canBet,
    minBet: minOpenBetTo,
    canRaise,
    minRaiseTo: minOpenBetTo,
    maxBetTo,
    canAllIn,
    canFold,
  };
}

function awardAmountToSeatIds(
  state: IndianPokerState,
  seatOrderClockwise: string[],
  winnerIds: string[],
  amount: number,
  payouts: Record<string, number>
): string[] {
  const ordered = [...winnerIds].sort((a, b) => {
    const ia = seatOrderClockwise.indexOf(a);
    const ib = seatOrderClockwise.indexOf(b);
    return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
  });
  const base = Math.floor(amount / ordered.length);
  let rem = amount % ordered.length;
  for (const id of ordered) {
    const extra = rem > 0 ? 1 : 0;
    if (rem > 0) rem -= 1;
    payouts[id] = (payouts[id] ?? 0) + base + extra;
  }
  return ordered;
}

export function resolveIndianPokerShowdown(state: IndianPokerState, wonByFold: boolean): void {
  state.phase = 'SHOWDOWN';
  state.currentTurnIndex = -1;
  state.turnDeadline = null;
  state.wonByFold = wonByFold;

  const byId = new Map<string, IndianPokerSeat>();
  const contributions: Record<string, number> = {};
  const foldedIds = new Set<string>();
  for (const s of state.seats) {
    if (!s || !s.inHand) continue;
    byId.set(s.playerId, s);
    contributions[s.playerId] = s.totalBetThisHand;
    if (s.folded) foldedIds.add(s.playerId);
  }

  const order = getClockwiseSeatOrderFromLeftOfDealer(state);
  const { pots, refunds } = calculateSidePots(contributions, foldedIds);
  const payouts: Record<string, number> = {};
  const results: PotWinResult[] = [];

  // Return uncalled overbets
  for (const [id, amt] of Object.entries(refunds)) {
    const seat = byId.get(id);
    if (seat && amt > 0) {
      seat.chips += amt;
    }
  }

  const survivors = [...byId.values()].filter((s) => !s.folded);
  let penaltyRemaining = state.penaltyPot;
  state.penaltyPot = 0;

  if (pots.length === 0 && penaltyRemaining > 0 && survivors.length > 0) {
    // Edge case: everyone folded except 1 before any raise/side pot formed cleanly
    const ordered = awardAmountToSeatIds(
      state,
      order,
      survivors.map((s) => s.playerId),
      penaltyRemaining,
      payouts
    );
    results.push({
      potIndex: 0,
      amount: penaltyRemaining,
      winnerIds: ordered,
      handNameKo: wonByFold ? '기권 승' : '10 페널티',
      handDetailKo: '10 페널티 포함',
      bestFive: [],
    });
    penaltyRemaining = 0;
  } else {
    pots.forEach((pot, potIndex) => {
      const potAmount = pot.amount + (potIndex === 0 ? penaltyRemaining : 0);
      if (potIndex === 0) penaltyRemaining = 0;

      const eligibleSeats = pot.eligiblePlayerIds
        .map((id) => byId.get(id))
        .filter((s): s is IndianPokerSeat => Boolean(s && !s.folded));

      if (eligibleSeats.length === 0) {
        // Fallback safety so chips never vanish
        const fallback = survivors.length > 0 ? survivors : [...byId.values()];
        if (fallback.length > 0) {
          awardAmountToSeatIds(
            state,
            order,
            fallback.map((s) => s.playerId),
            potAmount,
            payouts
          );
        }
        return;
      }

      if (wonByFold || eligibleSeats.length === 1) {
        const ordered = awardAmountToSeatIds(
          state,
          order,
          eligibleSeats.map((s) => s.playerId),
          potAmount,
          payouts
        );
        const top = eligibleSeats[0];
        results.push({
          potIndex,
          amount: potAmount,
          winnerIds: ordered,
          handNameKo: wonByFold ? '기권 승' : `${top.card?.rank ?? '?'}`,
          handDetailKo: wonByFold ? '상대 전원 폴드' : '단독 생존',
          bestFive: [],
        });
        return;
      }

      let bestRank = -1;
      let winners: string[] = [];
      for (const s of eligibleSeats) {
        const r = s.card?.rank ?? 0;
        if (r > bestRank) {
          bestRank = r;
          winners = [s.playerId];
        } else if (r === bestRank) {
          winners.push(s.playerId);
        }
      }

      const ordered = awardAmountToSeatIds(state, order, winners, potAmount, payouts);
      results.push({
        potIndex,
        amount: potAmount,
        winnerIds: ordered,
        handNameKo: winners.length > 1 ? `무승부 (${bestRank})` : `${bestRank} 하이`,
        handDetailKo: winners.length > 1 ? '동률 팟 분배' : '최고 숫자 승리',
        bestFive: [],
      });
    });
  }

  // Final guard: never drop a single chip of penaltyRemaining
  if (penaltyRemaining > 0) {
    const fallback = survivors.length > 0 ? survivors : [...byId.values()];
    if (fallback.length > 0) {
      awardAmountToSeatIds(
        state,
        order,
        fallback.map((s) => s.playerId),
        penaltyRemaining,
        payouts
      );
    }
  }

  // Apply payouts to seats
  const overallWinnerIds = new Set<string>();
  for (const [id, amt] of Object.entries(payouts)) {
    const seat = byId.get(id);
    if (!seat || amt <= 0) continue;
    seat.chips += amt;
    seat.lastWonAmount = amt;
    overallWinnerIds.add(id);
  }

  state.pots = pots;
  state.potResults = results;
  state.winnerIds = results[0]?.winnerIds ?? [...overallWinnerIds];
  state.winnerNames = state.winnerIds
    .map((id) => byId.get(id)?.name)
    .filter((n): n is string => Boolean(n));

  const mainPotAmt = results[0]?.amount ?? 0;
  const winNames = state.winnerNames.join(', ');
  state.lastEventBanner = wonByFold
    ? `🏆 ${winNames} 기권 승! (+${mainPotAmt.toLocaleString()})`
    : state.winnerIds.length > 1
      ? `🤝 ${winNames} 무승부 분배 (${results[0]?.handNameKo ?? ''})`
      : `🏆 ${winNames} 승리! ${results[0]?.handNameKo ?? ''} (+${mainPotAmt.toLocaleString()})`;

  state.actionSeq += 1;
  state.lastSoundEvent = { seq: state.actionSeq, kind: 'win' };
  logIndianPoker(state, state.lastEventBanner, 'win');
}

function advanceIndianPokerTurn(state: IndianPokerState): void {
  const contenders = state.seats.filter((s): s is IndianPokerSeat => Boolean(s && s.inHand && !s.folded));
  if (contenders.length <= 1) {
    resolveIndianPokerShowdown(state, true);
    return;
  }

  const actionable = contenders.filter((s) => !s.allIn && s.chips > 0);
  const allMatched = actionable.every((s) => s.actedThisRound && s.currentBet === state.currentBet);

  if (actionable.length === 0 || allMatched) {
    resolveIndianPokerShowdown(state, false);
    return;
  }

  const nextIdx = findNextActiveIndex(state, state.currentTurnIndex, false);
  if (nextIdx === -1) {
    resolveIndianPokerShowdown(state, false);
    return;
  }
  state.currentTurnIndex = nextIdx;
  state.turnDeadline = state.turnTimeoutSec > 0 ? Date.now() + state.turnTimeoutSec * 1000 : null;
}

export function applyIndianPokerAction(
  state: IndianPokerState,
  seatIndex: number,
  action: ActionKind,
  amount?: number
): { ok: boolean; error?: string; penaltyTriggered?: boolean; penaltyAmount?: number } {
  if (state.paused) return { ok: false, error: '게임이 일시정지 중입니다.' };
  if (state.phase !== 'BETTING') return { ok: false, error: '현재 베팅 단계가 아닙니다.' };
  if (seatIndex !== state.currentTurnIndex) return { ok: false, error: '당신의 차례가 아닙니다.' };
  const seat = state.seats[seatIndex];
  if (!seat || !seat.inHand || seat.folded || seat.allIn) {
    return { ok: false, error: '행동할 수 없는 좌석입니다.' };
  }

  const valid = getIndianPokerValidActions(state, seatIndex);
  let penaltyTriggered = false;
  let penaltyAmount = 0;

  if (action === 'FOLD') {
    seat.folded = true;
    seat.actedThisRound = true;
    seat.lastActionEpoch = state.fullRaiseEpoch;

    if (seat.card?.rank === 10) {
      penaltyAmount = Math.min(seat.chips, state.ante * 5);
      seat.chips -= penaltyAmount;
      seat.penaltyPaid += penaltyAmount;
      state.penaltyPot += penaltyAmount;
      penaltyTriggered = true;
      seat.lastActionText = `폴드 · 10 페널티 -${penaltyAmount.toLocaleString()}`;
      state.lastEventBanner = `💥 ${seat.name}님 10 카드로 폴드! 페널티 ${penaltyAmount.toLocaleString()} 납부!`;
      state.actionSeq += 1;
      state.lastSoundEvent = { seq: state.actionSeq, kind: 'penalty' };
      logIndianPoker(state, `${seat.name}: 10 폴드 페널티 -${penaltyAmount.toLocaleString()}`, 'action');
    } else {
      seat.lastActionText = '폴드';
      state.actionSeq += 1;
      state.lastSoundEvent = { seq: state.actionSeq, kind: 'fold' };
      logIndianPoker(state, `${seat.name}: 폴드`, 'action');
    }
  } else if (action === 'CHECK') {
    if (!valid.canCheck) return { ok: false, error: '체크할 수 없습니다.' };
    seat.actedThisRound = true;
    seat.lastActionEpoch = state.fullRaiseEpoch;
    seat.lastActionText = '체크';
    state.actionSeq += 1;
    state.lastSoundEvent = { seq: state.actionSeq, kind: 'check' };
    logIndianPoker(state, `${seat.name}: 체크`, 'action');
  } else if (action === 'CALL') {
    if (!valid.canCall) return { ok: false, error: '콜할 수 없습니다.' };
    const pay = Math.min(seat.chips, state.currentBet - seat.currentBet);
    seat.chips -= pay;
    seat.currentBet += pay;
    seat.totalBetThisHand += pay;
    if (seat.chips === 0) seat.allIn = true;
    seat.actedThisRound = true;
    seat.lastActionEpoch = state.fullRaiseEpoch;
    seat.lastActionText = `콜 ${pay.toLocaleString()}`;
    state.actionSeq += 1;
    state.lastSoundEvent = { seq: state.actionSeq, kind: 'call' };
    logIndianPoker(state, `${seat.name}: 콜 (${pay.toLocaleString()})`, 'action');
  } else if (action === 'BET' || action === 'RAISE') {
    const canAct = action === 'BET' ? valid.canBet : valid.canRaise;
    if (!canAct) return { ok: false, error: `${action === 'BET' ? '베팅' : '레이즈'}할 수 없습니다.` };
    const minTo = action === 'BET' ? valid.minBet : valid.minRaiseTo;
    const targetTo = Number.isInteger(amount) ? (amount as number) : Math.floor(Number(amount));
    if (!Number.isFinite(targetTo) || targetTo < minTo || targetTo > valid.maxBetTo) {
      return { ok: false, error: `베팅 금액은 ${minTo.toLocaleString()}~${valid.maxBetTo.toLocaleString()} 사이여야 합니다.` };
    }
    const pay = targetTo - seat.currentBet;
    const inc = targetTo - state.currentBet;
    seat.chips -= pay;
    seat.currentBet = targetTo;
    seat.totalBetThisHand += pay;
    if (seat.chips === 0) seat.allIn = true;

    state.currentBet = targetTo;
    if (inc >= state.minRaiseIncrement) {
      state.minRaiseIncrement = inc;
      state.fullRaiseEpoch += 1;
      for (const other of state.seats) {
        if (other && other.inHand && !other.folded && !other.allIn && other.seatIndex !== seatIndex) {
          other.actedThisRound = false;
        }
      }
    }
    seat.actedThisRound = true;
    seat.lastActionEpoch = state.fullRaiseEpoch;
    seat.lastActionText = `${action === 'BET' ? '베팅' : '레이즈'} ${targetTo.toLocaleString()}`;
    state.actionSeq += 1;
    state.lastSoundEvent = { seq: state.actionSeq, kind: action === 'BET' ? 'bet' : 'raise' };
    logIndianPoker(state, `${seat.name}: ${seat.lastActionText}`, 'action');
  } else if (action === 'ALL_IN') {
    if (!valid.canAllIn) return { ok: false, error: '올인할 수 없습니다.' };
    const pay = seat.chips;
    const targetTo = seat.currentBet + pay;
    seat.chips = 0;
    seat.currentBet = targetTo;
    seat.totalBetThisHand += pay;
    seat.allIn = true;

    if (targetTo > state.currentBet) {
      const inc = targetTo - state.currentBet;
      state.currentBet = targetTo;
      if (inc >= state.minRaiseIncrement) {
        state.minRaiseIncrement = inc;
        state.fullRaiseEpoch += 1;
        for (const other of state.seats) {
          if (other && other.inHand && !other.folded && !other.allIn && other.seatIndex !== seatIndex) {
            other.actedThisRound = false;
          }
        }
      }
    }
    seat.actedThisRound = true;
    seat.lastActionEpoch = state.fullRaiseEpoch;
    seat.lastActionText = `올인 ${targetTo.toLocaleString()}`;
    state.actionSeq += 1;
    state.lastSoundEvent = { seq: state.actionSeq, kind: 'all_in' };
    logIndianPoker(state, `${seat.name}: 올인 (${pay.toLocaleString()})`, 'action');
  } else {
    return { ok: false, error: '지원하지 않는 액션입니다.' };
  }

  syncIndianPokerPots(state);
  advanceIndianPokerTurn(state);
  return { ok: true, penaltyTriggered, penaltyAmount };
}

export function forfeitIndianPokerSeat(state: IndianPokerState, seatIndex: number): void {
  const seat = state.seats[seatIndex];
  if (!seat || !seat.inHand || seat.folded) return;

  if (state.phase === 'BETTING') {
    seat.folded = true;
    seat.actedThisRound = true;
    if (seat.card?.rank === 10) {
      const penalty = Math.min(seat.chips, state.ante * 5);
      seat.chips -= penalty;
      seat.penaltyPaid += penalty;
      state.penaltyPot += penalty;
      seat.lastActionText = `이탈 · 10 페널티 -${penalty.toLocaleString()}`;
    } else {
      seat.lastActionText = '이탈 폴드';
    }
    syncIndianPokerPots(state);
    if (state.currentTurnIndex === seatIndex) {
      advanceIndianPokerTurn(state);
    } else {
      const survivors = state.seats.filter((s) => Boolean(s && s.inHand && !s.folded));
      if (survivors.length <= 1) {
        resolveIndianPokerShowdown(state, true);
      }
    }
  }
}

export function decideIndianPokerBotAction(
  state: IndianPokerState,
  seatIndex: number,
  rand: (n: number) => number = (n) => Math.floor(Math.random() * n)
): { action: ActionKind; amount?: number } {
  const valid = getIndianPokerValidActions(state, seatIndex);
  if (!valid.canFold && !valid.canCheck) return { action: 'CHECK' };

  const visibleOpponents = state.seats.filter(
    (s): s is IndianPokerSeat => Boolean(s && s.inHand && !s.folded && s.seatIndex !== seatIndex && s.card)
  );
  const maxOppRank = visibleOpponents.reduce((m, s) => Math.max(m, s.card?.rank ?? 0), 0);
  const avgOppRank =
    visibleOpponents.length > 0
      ? visibleOpponents.reduce((sum, s) => sum + (s.card?.rank ?? 5), 0) / visibleOpponents.length
      : 5;

  const roll = rand(100);
  const potSize = Math.max(state.ante, getIndianPokerTotalPot(state));
  const callRatio = valid.callAmount / potSize;

  // Against strong visible cards (9 or 10), bot usually folds to big bets or checks cautiously
  if (maxOppRank >= 9) {
    if (valid.canCheck) return { action: 'CHECK' };
    if (valid.callAmount <= state.ante * 2 && roll < 30 && valid.canCall) {
      return { action: 'CALL' };
    }
    // Small bluff chance
    if (roll < 8 && valid.canRaise) {
      return { action: 'RAISE', amount: Math.min(valid.maxBetTo, valid.minRaiseTo) };
    }
    return { action: 'FOLD' };
  }

  // Against weak visible cards (max <= 4), bot plays aggressively!
  if (maxOppRank <= 4) {
    if (valid.canRaise && roll < 58) {
      const target = Math.min(valid.maxBetTo, valid.minRaiseTo + (roll < 20 ? state.ante * 2 : 0));
      return { action: 'RAISE', amount: target };
    }
    if (valid.canBet && roll < 68) {
      const target = Math.min(valid.maxBetTo, valid.minBet + (roll < 25 ? state.ante * 2 : 0));
      return { action: 'BET', amount: target };
    }
    if (valid.canCall) return { action: 'CALL' };
    if (valid.canCheck) return { action: 'CHECK' };
    return { action: 'ALL_IN' };
  }

  // Middle visible cards (5..8)
  if (valid.canCheck) {
    if (valid.canBet && avgOppRank < 6 && roll < 28) {
      return { action: 'BET', amount: valid.minBet };
    }
    return { action: 'CHECK' };
  }

  if (callRatio > 0.7 && maxOppRank >= 7 && roll < 55) {
    return { action: 'FOLD' };
  }

  if (valid.canRaise && avgOppRank <= 5.5 && roll < 22) {
    return { action: 'RAISE', amount: valid.minRaiseTo };
  }

  if (valid.canCall) return { action: 'CALL' };
  if (roll < 35) return { action: 'FOLD' };
  return { action: 'ALL_IN' };
}
