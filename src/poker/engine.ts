import { createDeck, evaluateBestHand, rankToLabel, shuffleDeck } from './evaluator.ts';
import { calculateSidePots, distributePots } from './pots.ts';
import type {
  ActionKind,
  BotPersona,
  Card,
  EvaluatedHand,
  HandLogEntry,
  InternalGameState,
  PotSlice,
  SeatData,
  Street,
  ValidActionsInfo,
} from './types.ts';

function createLog(text: string, kind: HandLogEntry['kind'] = 'info'): HandLogEntry {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    text,
    kind,
    timestamp: Date.now(),
  };
}

export function pushHandLog(state: InternalGameState, text: string, kind: HandLogEntry['kind'] = 'info'): void {
  state.handLogs.push(createLog(text, kind));
  if (state.handLogs.length > 80) {
    state.handLogs.splice(0, state.handLogs.length - 80);
  }
}

export function getOccupiedIndices(seats: (SeatData | null)[]): number[] {
  const res: number[] = [];
  for (let i = 0; i < seats.length; i++) {
    if (seats[i] !== null) res.push(i);
  }
  return res;
}

export function getPlayableIndices(seats: (SeatData | null)[]): number[] {
  const res: number[] = [];
  for (let i = 0; i < seats.length; i++) {
    const s = seats[i];
    if (s && !s.sittingOut && s.chips > 0) res.push(i);
  }
  return res;
}

export function findNextSeatIndex(
  seats: (SeatData | null)[],
  fromIndex: number,
  predicate: (seat: SeatData) => boolean
): number {
  const len = seats.length;
  for (let offset = 1; offset <= len; offset++) {
    const idx = (fromIndex + offset + len) % len;
    const seat = seats[idx];
    if (seat && predicate(seat)) return idx;
  }
  return -1;
}

function getClockwiseIdsFromLeftOfDealer(state: InternalGameState): string[] {
  const len = state.seats.length;
  const ids: string[] = [];
  const start = state.dealerIndex >= 0 ? state.dealerIndex : 0;
  for (let offset = 1; offset <= len; offset++) {
    const idx = (start + offset) % len;
    const seat = state.seats[idx];
    if (seat) ids.push(seat.playerId);
  }
  return ids;
}

function rebuildDisplayPots(state: InternalGameState): PotSlice[] {
  const contributions: Record<string, number> = {};
  const foldedIds = new Set<string>();
  let totalAmount = 0;
  let hasAllInCap = false;
  const activeNonFolded: SeatData[] = [];

  for (const seat of state.seats) {
    if (!seat) continue;
    if (seat.totalBetThisHand > 0) {
      contributions[seat.playerId] = seat.totalBetThisHand;
      totalAmount += seat.totalBetThisHand;
    }
    if (seat.folded) {
      foldedIds.add(seat.playerId);
    } else if (seat.holeCards.length > 0 || seat.totalBetThisHand > 0) {
      activeNonFolded.push(seat);
      if (seat.allIn) hasAllInCap = true;
    }
  }

  if (totalAmount === 0) return [];

  // Only split into side pots when at least one non-folded player is all-in
  if (!hasAllInCap) {
    return [
      {
        amount: totalAmount,
        eligiblePlayerIds: activeNonFolded.map((s) => s.playerId),
      },
    ];
  }

  const entries = Object.entries(contributions).filter(([, amt]) => amt > 0);
  const uniqueLevels = Array.from(new Set(entries.map(([, amt]) => amt))).sort((a, b) => a - b);
  const pots: PotSlice[] = [];
  let prev = 0;
  for (const level of uniqueLevels) {
    const delta = level - prev;
    prev = level;
    if (delta <= 0) continue;
    const contributors = entries.filter(([, amt]) => amt >= level).map(([id]) => id);
    const eligible = contributors.filter((id) => !foldedIds.has(id));
    const sliceAmount = delta * contributors.length;
    if (eligible.length === 0) {
      if (pots.length > 0) pots[pots.length - 1].amount += sliceAmount;
      continue;
    }
    const last = pots[pots.length - 1];
    const same =
      last &&
      last.eligiblePlayerIds.length === eligible.length &&
      last.eligiblePlayerIds.every((id, idx) => id === eligible[idx]);
    if (same) {
      last.amount += sliceAmount;
    } else {
      pots.push({ amount: sliceAmount, eligiblePlayerIds: eligible });
    }
  }
  return pots;
}

export function startNewHand(
  state: InternalGameState,
  randomInt?: (maxExclusive: number) => number
): boolean {
  const playable = getPlayableIndices(state.seats);
  if (playable.length < 2) {
    state.street = 'WAITING';
    state.currentTurnIndex = -1;
    state.turnDeadline = null;
    state.communityCards = [];
    state.pots = [];
    state.winners = [];
    return false;
  }

  state.handNumber += 1;
  state.street = 'PREFLOP';
  state.communityCards = [];
  state.winners = [];
  state.wonByFold = false;
  state.pots = [];
  state.currentBet = 0;
  state.minRaiseIncrement = state.settings.bigBlind;
  state.fullRaiseEpoch = 0;

  // Optional auto blind-up every 10 hands
  if (state.settings.autoBlindUp && state.handNumber > 1 && (state.handNumber - 1) % 10 === 0) {
    state.settings.smallBlind *= 2;
    state.settings.bigBlind *= 2;
    pushHandLog(
      state,
      `블라인드 상승! ${state.settings.smallBlind.toLocaleString()} / ${state.settings.bigBlind.toLocaleString()}`,
      'street'
    );
  }

  for (const seat of state.seats) {
    if (!seat) continue;
    seat.holeCards = [];
    seat.folded = seat.sittingOut || seat.chips <= 0;
    seat.allIn = false;
    seat.betThisRound = 0;
    seat.totalBetThisHand = 0;
    seat.needsToAct = !seat.folded;
    seat.actedEpoch = 0;
    seat.lastAction = null;
    seat.lastActionAmount = 0;
    seat.revealedAtEnd = false;
  }

  state.deck = shuffleDeck(createDeck(), randomInt);

  // Rotate dealer button
  if (state.dealerIndex < 0 || !state.seats[state.dealerIndex] || state.seats[state.dealerIndex]!.folded) {
    state.dealerIndex = playable[0];
  } else {
    state.dealerIndex = findNextSeatIndex(state.seats, state.dealerIndex, (s) => !s.folded);
  }

  const isHeadsUp = playable.length === 2;
  if (isHeadsUp) {
    state.sbIndex = state.dealerIndex;
    state.bbIndex = findNextSeatIndex(state.seats, state.dealerIndex, (s) => !s.folded);
  } else {
    state.sbIndex = findNextSeatIndex(state.seats, state.dealerIndex, (s) => !s.folded);
    state.bbIndex = findNextSeatIndex(state.seats, state.sbIndex, (s) => !s.folded);
  }

  // Deal 2 hole cards to each active player
  for (let round = 0; round < 2; round++) {
    let idx = state.sbIndex;
    for (let count = 0; count < playable.length; count++) {
      const seat = state.seats[idx]!;
      const card = state.deck.pop()!;
      seat.holeCards.push(card);
      idx = findNextSeatIndex(state.seats, idx, (s) => !s.folded);
    }
  }

  // Post blinds
  const sbSeat = state.seats[state.sbIndex]!;
  const sbAmt = Math.min(sbSeat.chips, state.settings.smallBlind);
  sbSeat.chips -= sbAmt;
  sbSeat.betThisRound = sbAmt;
  sbSeat.totalBetThisHand = sbAmt;
  if (sbSeat.chips === 0) {
    sbSeat.allIn = true;
    sbSeat.needsToAct = false;
  }

  const bbSeat = state.seats[state.bbIndex]!;
  const bbAmt = Math.min(bbSeat.chips, state.settings.bigBlind);
  bbSeat.chips -= bbAmt;
  bbSeat.betThisRound = bbAmt;
  bbSeat.totalBetThisHand = bbAmt;
  if (bbSeat.chips === 0) {
    bbSeat.allIn = true;
    bbSeat.needsToAct = false;
  }

  state.currentBet = Math.max(sbAmt, bbAmt);
  state.minRaiseIncrement = state.settings.bigBlind;
  state.pots = rebuildDisplayPots(state);

  pushHandLog(
    state,
    `핸드 #${state.handNumber} 시작 · 블라인드 ${state.settings.smallBlind.toLocaleString()}/${state.settings.bigBlind.toLocaleString()}`,
    'street'
  );

  // First actor preflop: left of BB (in heads-up, SB/Dealer acts first)
  const firstTurn = findNextSeatIndex(
    state.seats,
    state.bbIndex,
    (s) => !s.folded && !s.allIn && s.needsToAct
  );
  state.currentTurnIndex = firstTurn;

  if (firstTurn === -1) {
    // Everyone all-in from blinds
    runOutToShowdown(state);
  } else {
    refreshTurnDeadline(state);
  }

  return true;
}

export function refreshTurnDeadline(state: InternalGameState): void {
  if (state.currentTurnIndex < 0 || state.paused || state.settings.turnTimeoutSec <= 0) {
    state.turnDeadline = null;
    return;
  }
  const seat = state.seats[state.currentTurnIndex];
  if (!seat || seat.isBot) {
    state.turnDeadline = null;
    return;
  }
  state.turnDeadline = Date.now() + state.settings.turnTimeoutSec * 1000;
}

export function getValidActions(state: InternalGameState, seatIndex: number): ValidActionsInfo | null {
  if (state.street === 'WAITING' || state.street === 'SHOWDOWN') return null;
  if (state.currentTurnIndex !== seatIndex) return null;
  const seat = state.seats[seatIndex];
  if (!seat || seat.folded || seat.allIn) return null;

  const toCall = Math.max(0, state.currentBet - seat.betThisRound);
  const canCheck = toCall === 0;
  const canCall = toCall > 0;
  const callAmount = Math.min(seat.chips, toCall);
  const maxRaiseTo = seat.betThisRound + seat.chips;

  // Player can raise only if they have more chips than needed to call AND they haven't already acted in the current full-raise epoch (for incomplete all-in raises)
  const hasActedCurrentFullRaise = seat.actedEpoch === state.fullRaiseEpoch && seat.lastAction !== null;
  const canRaise =
    seat.chips > toCall &&
    (!hasActedCurrentFullRaise || state.currentBet === 0);

  const rawMinRaiseTo =
    state.currentBet === 0
      ? state.settings.bigBlind
      : state.currentBet + state.minRaiseIncrement;

  const minRaiseTo = Math.min(maxRaiseTo, rawMinRaiseTo);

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

export function applyPlayerAction(
  state: InternalGameState,
  seatIndex: number,
  action: ActionKind,
  raiseToAmount?: number
): { ok: boolean; error?: string; streetAdvanced?: Street } {
  const valid = getValidActions(state, seatIndex);
  if (!valid) {
    return { ok: false, error: '현재 행동할 수 있는 차례가 아닙니다.' };
  }
  const seat = state.seats[seatIndex]!;

  if (action === 'FOLD') {
    seat.folded = true;
    seat.needsToAct = false;
    seat.actedEpoch = state.fullRaiseEpoch;
    seat.lastAction = 'FOLD';
    seat.lastActionAmount = 0;
    pushHandLog(state, `${seat.name} 폴드`, 'action');
  } else if (action === 'CHECK') {
    if (!valid.canCheck) {
      return { ok: false, error: '체크할 수 없습니다.' };
    }
    seat.needsToAct = false;
    seat.actedEpoch = state.fullRaiseEpoch;
    seat.lastAction = 'CHECK';
    seat.lastActionAmount = 0;
    pushHandLog(state, `${seat.name} 체크`, 'action');
  } else if (action === 'CALL') {
    if (!valid.canCall) {
      // Fallback to check if someone clicked call with 0 to call
      if (valid.canCheck) {
        return applyPlayerAction(state, seatIndex, 'CHECK');
      }
      return { ok: false, error: '콜할 금액이 없습니다.' };
    }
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
      pushHandLog(state, `${seat.name} 올인 (${seat.betThisRound.toLocaleString()})`, 'action');
    } else {
      seat.lastAction = 'CALL';
      seat.lastActionAmount = pay;
      pushHandLog(state, `${seat.name} 콜 (${pay.toLocaleString()})`, 'action');
    }
  } else if (action === 'BET' || action === 'RAISE' || action === 'ALL_IN') {
    if (action === 'ALL_IN' && !valid.canRaise) {
      // All-in call when player has <= callAmount
      return applyPlayerAction(state, seatIndex, 'CALL');
    }
    if (!valid.canRaise) {
      return { ok: false, error: '레이즈할 수 없습니다.' };
    }

    let targetBet = action === 'ALL_IN' ? valid.maxRaiseTo : Math.round(raiseToAmount ?? valid.minRaiseTo);
    if (targetBet < valid.minRaiseTo) targetBet = valid.minRaiseTo;
    if (targetBet > valid.maxRaiseTo) targetBet = valid.maxRaiseTo;

    const added = targetBet - seat.betThisRound;
    if (added <= 0) {
      return { ok: false, error: '유효하지 않은 베팅 금액입니다.' };
    }

    const prevBet = state.currentBet;
    const raiseDelta = targetBet - prevBet;
    const isFullRaise = prevBet === 0 ? targetBet >= state.settings.bigBlind : raiseDelta >= state.minRaiseIncrement;

    seat.chips -= added;
    seat.betThisRound = targetBet;
    seat.totalBetThisHand += added;
    seat.needsToAct = false;

    if (targetBet > state.currentBet) {
      state.currentBet = targetBet;
    }

    if (isFullRaise) {
      state.minRaiseIncrement = prevBet === 0 ? targetBet : raiseDelta;
      state.fullRaiseEpoch += 1;
    }
    seat.actedEpoch = state.fullRaiseEpoch;

    // Reopen action for all other non-folded, non-all-in players
    for (let i = 0; i < state.seats.length; i++) {
      if (i === seatIndex) continue;
      const other = state.seats[i];
      if (!other || other.folded || other.allIn) continue;
      if (isFullRaise || other.betThisRound < state.currentBet) {
        other.needsToAct = true;
      }
    }

    if (seat.chips === 0) {
      seat.allIn = true;
      seat.lastAction = 'ALL_IN';
      seat.lastActionAmount = seat.betThisRound;
      pushHandLog(state, `${seat.name} 올인 (${seat.betThisRound.toLocaleString()})`, 'action');
    } else if (prevBet === 0) {
      seat.lastAction = 'BET';
      seat.lastActionAmount = seat.betThisRound;
      pushHandLog(state, `${seat.name} 벳 (${seat.betThisRound.toLocaleString()})`, 'action');
    } else {
      seat.lastAction = 'RAISE';
      seat.lastActionAmount = seat.betThisRound;
      pushHandLog(state, `${seat.name} 레이즈 (${seat.betThisRound.toLocaleString()})`, 'action');
    }
  }

  state.pots = rebuildDisplayPots(state);

  // Check if everyone else folded
  const nonFolded = state.seats.filter((s): s is SeatData => Boolean(s && !s.folded));
  if (nonFolded.length === 1) {
    finishHandByFold(state, nonFolded[0]);
    return { ok: true, streetAdvanced: 'SHOWDOWN' };
  }

  // Find next player needing to act
  const nextTurn = findNextSeatIndex(
    state.seats,
    seatIndex,
    (s) => !s.folded && !s.allIn && s.needsToAct
  );

  if (nextTurn !== -1) {
    state.currentTurnIndex = nextTurn;
    refreshTurnDeadline(state);
    return { ok: true };
  }

  // Betting round finished
  const nextStreet = advanceStreet(state);
  return { ok: true, streetAdvanced: nextStreet };
}

/**
 * Cleanly folds/forfeits a player who stands up, leaves, or is removed mid-hand
 * regardless of whether it was currently their turn.
 */
export function forfeitSeatInActiveHand(state: InternalGameState, seatIndex: number): void {
  if (state.street === 'WAITING' || state.street === 'SHOWDOWN') return;
  const seat = state.seats[seatIndex];
  if (!seat || seat.folded) return;

  if (state.currentTurnIndex === seatIndex) {
    applyPlayerAction(state, seatIndex, 'FOLD');
    return;
  }

  seat.folded = true;
  seat.needsToAct = false;
  seat.lastAction = 'FOLD';
  seat.lastActionAmount = 0;
  pushHandLog(state, `${seat.name} 퇴장(폴드)`, 'action');
  state.pots = rebuildDisplayPots(state);

  const nonFolded = state.seats.filter((s): s is SeatData => Boolean(s && !s.folded));
  if (nonFolded.length === 1) {
    finishHandByFold(state, nonFolded[0]);
    return;
  }

  // If no remaining non-folded, non-all-in player needs to act, advance street
  const anyNeedsToAct = state.seats.some((s) => s && !s.folded && !s.allIn && s.needsToAct);
  if (!anyNeedsToAct && state.currentTurnIndex !== -1) {
    advanceStreet(state);
  }
}

function finishHandByFold(state: InternalGameState, winner: SeatData): void {
  const contributions: Record<string, number> = {};
  const foldedIds = new Set<string>();
  for (const s of state.seats) {
    if (!s) continue;
    if (s.totalBetThisHand > 0) contributions[s.playerId] = s.totalBetThisHand;
    if (s.folded) foldedIds.add(s.playerId);
  }
  const { pots, refunds } = calculateSidePots(contributions, foldedIds);
  for (const [pid, amt] of Object.entries(refunds)) {
    const seat = state.seats.find((s) => s?.playerId === pid);
    if (seat) seat.chips += amt;
  }

  const totalWon = pots.reduce((acc, p) => acc + p.amount, 0);
  winner.chips += totalWon;

  state.street = 'SHOWDOWN';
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
      handDetailKo: '상대 전원 폴드',
      bestFive: [],
    },
  ];
  pushHandLog(state, `${winner.name} 승리 (+${totalWon.toLocaleString()} · 기권승)`, 'win');
}

export function advanceStreet(state: InternalGameState): Street {
  // Reset round bets
  for (const seat of state.seats) {
    if (!seat) continue;
    seat.betThisRound = 0;
    seat.needsToAct = !seat.folded && !seat.allIn;
    seat.actedEpoch = 0;
    if (!seat.folded && !seat.allIn) {
      seat.lastAction = null;
      seat.lastActionAmount = 0;
    }
  }
  state.currentBet = 0;
  state.minRaiseIncrement = state.settings.bigBlind;
  state.fullRaiseEpoch = 0;

  if (state.street === 'PREFLOP') {
    state.street = 'FLOP';
    state.communityCards.push(state.deck.pop()!, state.deck.pop()!, state.deck.pop()!);
    pushHandLog(
      state,
      `플랍: ${state.communityCards.map((c) => `${rankToLabel(c.rank)}${suitSymbol(c.suit)}`).join(' ')}`,
      'street'
    );
  } else if (state.street === 'FLOP') {
    state.street = 'TURN';
    const turnCard = state.deck.pop()!;
    state.communityCards.push(turnCard);
    pushHandLog(state, `턴: ${rankToLabel(turnCard.rank)}${suitSymbol(turnCard.suit)}`, 'street');
  } else if (state.street === 'TURN') {
    state.street = 'RIVER';
    const riverCard = state.deck.pop()!;
    state.communityCards.push(riverCard);
    pushHandLog(state, `리버: ${rankToLabel(riverCard.rank)}${suitSymbol(riverCard.suit)}`, 'street');
  } else if (state.street === 'RIVER') {
    resolveShowdown(state);
    return 'SHOWDOWN';
  }

  // Check if at least 2 players are NOT all-in and can bet
  const ableToBet = state.seats.filter((s) => s && !s.folded && !s.allIn);
  if (ableToBet.length < 2) {
    state.currentTurnIndex = -1;
    state.turnDeadline = null;
    return state.street;
  }

  const firstActor = findNextSeatIndex(
    state.seats,
    state.dealerIndex,
    (s) => !s.folded && !s.allIn && s.needsToAct
  );
  state.currentTurnIndex = firstActor;
  refreshTurnDeadline(state);
  return state.street;
}

export function runOutToShowdown(state: InternalGameState): void {
  while (state.street !== 'SHOWDOWN' && state.street !== 'WAITING') {
    advanceStreet(state);
  }
}

export function resolveShowdown(state: InternalGameState): void {
  state.street = 'SHOWDOWN';
  state.currentTurnIndex = -1;
  state.turnDeadline = null;
  state.wonByFold = false;

  const contributions: Record<string, number> = {};
  const foldedIds = new Set<string>();
  const handsByPlayer: Record<string, EvaluatedHand> = {};

  for (const seat of state.seats) {
    if (!seat) continue;
    if (seat.totalBetThisHand > 0) {
      contributions[seat.playerId] = seat.totalBetThisHand;
    }
    if (seat.folded) {
      foldedIds.add(seat.playerId);
    } else if (seat.holeCards.length === 2 && state.communityCards.length === 5) {
      handsByPlayer[seat.playerId] = evaluateBestHand([...seat.holeCards, ...state.communityCards]);
    }
  }

  const { pots, refunds } = calculateSidePots(contributions, foldedIds);
  for (const [pid, amt] of Object.entries(refunds)) {
    const seat = state.seats.find((s) => s?.playerId === pid);
    if (seat) seat.chips += amt;
  }

  const clockwiseOrder = getClockwiseIdsFromLeftOfDealer(state);
  const { payouts, results } = distributePots(pots, handsByPlayer, clockwiseOrder);

  for (const [pid, amt] of Object.entries(payouts)) {
    const seat = state.seats.find((s) => s?.playerId === pid);
    if (seat) seat.chips += amt;
  }

  state.pots = pots;
  state.winners = results;

  for (const res of results) {
    const names = res.winnerIds
      .map((id) => state.seats.find((s) => s?.playerId === id)?.name ?? id)
      .join(', ');
    pushHandLog(
      state,
      `${names} 팟 획득 (+${res.amount.toLocaleString()} · ${res.handNameKo} ${res.handDetailKo})`,
      'win'
    );
  }
}

function suitSymbol(suit: Card['suit']): string {
  switch (suit) {
    case 's': return '♠';
    case 'h': return '♥';
    case 'd': return '♦';
    case 'c': return '♣';
  }
}

export function decideBotAction(
  state: InternalGameState,
  seatIndex: number
): { action: ActionKind; raiseTo?: number } {
  const valid = getValidActions(state, seatIndex);
  if (!valid) return { action: 'CHECK' };
  const seat = state.seats[seatIndex]!;
  const persona: BotPersona = seat.botPersona ?? 'BALANCED';

  // Compute simple hand strength 0..1
  let strength = 0.4;
  if (seat.holeCards.length === 2) {
    if (state.communityCards.length >= 3) {
      const evalHand = evaluateBestHand([...seat.holeCards, ...state.communityCards]);
      strength = Math.min(1, 0.25 + evalHand.category * 0.12);
    } else {
      const [c1, c2] = seat.holeCards;
      const high = Math.max(c1.rank, c2.rank);
      const low = Math.min(c1.rank, c2.rank);
      const pair = c1.rank === c2.rank;
      const suited = c1.suit === c2.suit;
      strength = 0.2 + (high / 14) * 0.25 + (low / 14) * 0.1 + (pair ? 0.3 : 0) + (suited ? 0.08 : 0);
    }
  }

  const aggressionBias =
    persona === 'SHARK' ? 0.14 : persona === 'TIGHT' ? -0.1 : persona === 'CALLING' ? -0.05 : 0;
  const effective = Math.max(0, Math.min(1, strength + aggressionBias + (Math.random() - 0.5) * 0.15));
  const potSize = state.pots.reduce((a, b) => a + b.amount, 0) || state.settings.bigBlind * 2;

  if (valid.canCheck) {
    if (valid.canRaise && effective > 0.68 && Math.random() < 0.65) {
      const target = Math.min(
        valid.maxRaiseTo,
        Math.max(valid.minRaiseTo, Math.round((potSize * 0.55) / 10) * 10)
      );
      return { action: valid.isBet ? 'BET' : 'RAISE', raiseTo: target };
    }
    return { action: 'CHECK' };
  }

  // Facing a bet
  const potOdds = valid.callAmount / Math.max(1, potSize + valid.callAmount);
  if (effective < potOdds * 0.85 && valid.callAmount > state.settings.bigBlind) {
    return { action: 'FOLD' };
  }
  if (persona === 'TIGHT' && effective < 0.42 && valid.callAmount > state.settings.bigBlind * 2) {
    return { action: 'FOLD' };
  }

  if (valid.canRaise && effective > 0.78 && Math.random() < 0.45) {
    const raiseTarget = Math.min(
      valid.maxRaiseTo,
      Math.max(valid.minRaiseTo, Math.round((state.currentBet * 2.5) / 10) * 10)
    );
    return { action: 'RAISE', raiseTo: raiseTarget };
  }

  if (effective > 0.32 || valid.callAmount <= state.settings.bigBlind) {
    return { action: 'CALL' };
  }

  return { action: 'FOLD' };
}
