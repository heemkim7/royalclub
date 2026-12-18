import type { Card, HandLogEntry, Rank, Suit } from '../poker/types.ts';

const BJ_SUITS: Suit[] = ['s', 'h', 'd', 'c'];
const BJ_RANKS: Rank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];

function createStandardDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of BJ_SUITS) {
    for (const rank of BJ_RANKS) {
      deck.push({ suit, rank });
    }
  }
  return deck;
}

export type BlackjackPhase = 'WAITING' | 'BETTING' | 'PLAYING' | 'DEALER_TURN' | 'ROUND_END';

export type BlackjackOutcome = 'PENDING' | 'WIN' | 'BLACKJACK' | 'LOSE' | 'BUST' | 'PUSH';

export interface BlackjackHand {
  cards: Card[];
  bet: number;
  stood: boolean;
  busted: boolean;
  doubled: boolean;
  isBlackjack: boolean;
  outcome: BlackjackOutcome;
  payout: number;
}

export interface BlackjackSeat {
  seatIndex: number;
  playerId: string;
  name: string;
  chips: number;
  isBot: boolean;
  connected: boolean;
  inRound: boolean;
  betConfirmed: boolean;
  pendingBet: number;
  hands: BlackjackHand[];
  activeHandIndex: number;
  netDelta: number;
  lastActionText: string | null;
}

export interface BlackjackState {
  roomId: string;
  hostId: string;
  roomName: string;
  maxSeats: number;
  ante: number;
  startingChips: number;
  turnTimeoutSec: number;
  handNumber: number;
  phase: BlackjackPhase;
  paused: boolean;
  seats: (BlackjackSeat | null)[];
  deck: Card[];
  dealerCards: Card[];
  dealerHoleRevealed: boolean;
  currentTurnIndex: number;
  turnDeadline: number | null;
  lastEventBanner: string | null;
  actionSeq: number;
  lastSoundEvent: {
    seq: number;
    kind: 'bet' | 'deal' | 'hit' | 'stand' | 'double' | 'blackjack' | 'bust' | 'win' | 'lose' | 'push';
  } | null;
  handLogs: HandLogEntry[];
}

export interface BlackjackEval {
  total: number;
  isSoft: boolean;
  isBust: boolean;
  isBlackjack: boolean;
  labelKo: string;
}

function getCardBaseValue(rank: Rank): number {
  if (rank === 14) return 11;
  if (rank >= 10) return 10;
  return rank;
}

export function evaluateBlackjackHand(cards: Card[], allowNatural = true): BlackjackEval {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    if (c.rank === 14) aces += 1;
    total += getCardBaseValue(c.rank);
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  const isSoft = aces > 0 && total <= 21;
  const isBust = total > 21;
  const isBlackjack = allowNatural && cards.length === 2 && total === 21;

  let labelKo = `${total}`;
  if (isBlackjack) labelKo = '블랙잭 21!';
  else if (isBust) labelKo = `버스트 (${total})`;
  else if (isSoft) labelKo = `소프트 ${total}`;

  return { total, isSoft, isBust, isBlackjack, labelKo };
}

function buildMultiDeckShoe(decks = 4): Card[] {
  const shoe: Card[] = [];
  for (let i = 0; i < decks; i++) {
    shoe.push(...createStandardDeck());
  }
  for (let i = shoe.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shoe[i], shoe[j]] = [shoe[j], shoe[i]];
  }
  return shoe;
}

function drawShoeCard(state: BlackjackState): Card {
  if (state.deck.length < 15) {
    state.deck = buildMultiDeckShoe(4);
  }
  return state.deck.pop()!;
}

function emitSound(
  state: BlackjackState,
  kind: NonNullable<BlackjackState['lastSoundEvent']>['kind']
): void {
  state.actionSeq += 1;
  state.lastSoundEvent = { seq: state.actionSeq, kind };
}

function addLog(
  state: BlackjackState,
  message: string,
  kind: HandLogEntry['kind'] = 'action'
): void {
  state.handLogs.push({
    id: `${state.handNumber}-${state.actionSeq}-${state.handLogs.length}`,
    text: message,
    kind,
    timestamp: Date.now(),
  });
  if (state.handLogs.length > 40) state.handLogs.shift();
}

export function createBlackjackState(params: {
  roomId: string;
  hostId: string;
  roomName: string;
  maxSeats: number;
  ante: number;
  startingChips: number;
  turnTimeoutSec: number;
  seats: (BlackjackSeat | null)[];
}): BlackjackState {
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
    deck: buildMultiDeckShoe(4),
    dealerCards: [],
    dealerHoleRevealed: false,
    currentTurnIndex: -1,
    turnDeadline: null,
    lastEventBanner: null,
    actionSeq: 0,
    lastSoundEvent: null,
    handLogs: [],
  };
}

export function startBlackjackRound(state: BlackjackState): { started: boolean; reason?: string } {
  const activeSeats = state.seats.filter((s): s is BlackjackSeat => Boolean(s && s.chips > 0));
  if (activeSeats.length === 0) {
    return { started: false, reason: '칩이 있는 플레이어가 없습니다.' };
  }

  state.handNumber += 1;
  state.phase = 'BETTING';
  state.dealerCards = [];
  state.dealerHoleRevealed = false;
  state.currentTurnIndex = -1;
  state.lastEventBanner = `제 ${state.handNumber}라운드 베팅을 시작합니다!`;

  for (const seat of state.seats) {
    if (!seat) continue;
    seat.inRound = seat.chips > 0;
    seat.betConfirmed = false;
    seat.pendingBet = seat.inRound ? Math.min(seat.chips, Math.max(10, state.ante)) : 0;
    seat.hands = [];
    seat.activeHandIndex = 0;
    seat.netDelta = 0;
    seat.lastActionText = seat.inRound ? null : '칩 부족';
  }

  addLog(state, `=== 라운드 #${state.handNumber} 베팅 ===`);
  state.turnDeadline = Date.now() + state.turnTimeoutSec * 1000;
  return { started: true };
}

export function confirmBlackjackBet(
  state: BlackjackState,
  seatIndex: number,
  amount?: number
): { ok: boolean; reason?: string } {
  if (state.phase !== 'BETTING') return { ok: false, reason: '베팅 단계가 아닙니다.' };
  const seat = state.seats[seatIndex];
  if (!seat || !seat.inRound) return { ok: false, reason: '참여 중인 좌석이 아닙니다.' };
  if (seat.betConfirmed) return { ok: false, reason: '이미 베팅을 확정했습니다.' };

  const desired = amount !== undefined ? Math.floor(amount) : seat.pendingBet;
  const clamped = Math.max(Math.min(seat.chips, Math.max(10, state.ante)), Math.min(seat.chips, desired));
  if (clamped <= 0) return { ok: false, reason: '보유 칩이 부족합니다.' };

  seat.pendingBet = clamped;
  seat.chips -= clamped;
  seat.betConfirmed = true;
  seat.lastActionText = `베팅 ${clamped.toLocaleString()}`;
  emitSound(state, 'bet');

  const waitingForConfirm = state.seats.some((s) => s && s.inRound && !s.betConfirmed);
  if (!waitingForConfirm) {
    dealBlackjackInitialCards(state);
  }
  return { ok: true };
}

export function forceConfirmAllPendingBets(state: BlackjackState): void {
  if (state.phase !== 'BETTING') return;
  for (let i = 0; i < state.seats.length; i++) {
    const s = state.seats[i];
    if (s && s.inRound && !s.betConfirmed) {
      s.pendingBet = Math.min(s.chips, Math.max(10, s.pendingBet || state.ante));
      s.chips -= s.pendingBet;
      s.betConfirmed = true;
      s.lastActionText = `자동 베팅 ${s.pendingBet.toLocaleString()}`;
    }
  }
  dealBlackjackInitialCards(state);
}

function dealBlackjackInitialCards(state: BlackjackState): void {
  state.dealerCards = [drawShoeCard(state), drawShoeCard(state)];
  state.dealerHoleRevealed = false;
  emitSound(state, 'deal');

  for (const seat of state.seats) {
    if (!seat || !seat.inRound) continue;
    const cards = [drawShoeCard(state), drawShoeCard(state)];
    const evalRes = evaluateBlackjackHand(cards, true);
    seat.hands = [
      {
        cards,
        bet: seat.pendingBet,
        stood: evalRes.isBlackjack,
        busted: false,
        doubled: false,
        isBlackjack: evalRes.isBlackjack,
        outcome: 'PENDING',
        payout: 0,
      },
    ];
    seat.activeHandIndex = 0;
    seat.lastActionText = evalRes.isBlackjack ? '블랙잭!' : `${evalRes.total}점`;
  }

  const dealerEval = evaluateBlackjackHand(state.dealerCards, true);
  if (dealerEval.isBlackjack) {
    state.dealerHoleRevealed = true;
    state.lastEventBanner = '딜러 블랙잭! 즉시 정산합니다.';
    emitSound(state, 'blackjack');
    settleBlackjackRound(state);
    return;
  }

  const anyNaturalPlayer = state.seats.some((s) => s?.inRound && s.hands[0]?.isBlackjack);
  if (anyNaturalPlayer) {
    emitSound(state, 'blackjack');
  }

  state.phase = 'PLAYING';
  advanceToNextPlayableHand(state, 0);
}

function advanceToNextPlayableHand(state: BlackjackState, startSeatIdx: number): void {
  for (let i = startSeatIdx; i < state.seats.length; i++) {
    const seat = state.seats[i];
    if (!seat || !seat.inRound) continue;
    while (seat.activeHandIndex < seat.hands.length) {
      const hand = seat.hands[seat.activeHandIndex];
      const evalRes = evaluateBlackjackHand(hand.cards, seat.hands.length === 1);
      if (!hand.stood && !hand.busted && !hand.isBlackjack && evalRes.total < 21) {
        state.currentTurnIndex = i;
        state.turnDeadline = Date.now() + state.turnTimeoutSec * 1000;
        state.lastEventBanner = `${seat.name}님의 차례 (${evalRes.labelKo})`;
        return;
      }
      if (evalRes.total === 21 && !hand.stood && !hand.busted) {
        hand.stood = true;
      }
      seat.activeHandIndex += 1;
    }
  }

  // All seats finished -> Dealer's turn
  runDealerTurn(state);
}

function runDealerTurn(state: BlackjackState): void {
  state.phase = 'DEALER_TURN';
  state.currentTurnIndex = -1;
  state.dealerHoleRevealed = true;

  const anyNonBustedNonNatural = state.seats.some(
    (s) => s?.inRound && s.hands.some((h) => !h.busted && !h.isBlackjack)
  );

  if (anyNonBustedNonNatural) {
    while (evaluateBlackjackHand(state.dealerCards, false).total < 17) {
      state.dealerCards.push(drawShoeCard(state));
    }
  }

  settleBlackjackRound(state);
}

function settleBlackjackRound(state: BlackjackState): void {
  state.phase = 'ROUND_END';
  state.dealerHoleRevealed = true;
  state.currentTurnIndex = -1;
  state.turnDeadline = null;

  const dealerEval = evaluateBlackjackHand(state.dealerCards, true);
  let winnersCount = 0;

  for (const seat of state.seats) {
    if (!seat || !seat.inRound) continue;
    let totalReturned = 0;
    let totalWagered = 0;
    const labels: string[] = [];

    for (const hand of seat.hands) {
      totalWagered += hand.bet;
      const pEval = evaluateBlackjackHand(hand.cards, seat.hands.length === 1);

      if (hand.busted || pEval.isBust) {
        hand.outcome = 'BUST';
        hand.payout = 0;
        labels.push('버스트');
      } else if (hand.isBlackjack && !dealerEval.isBlackjack) {
        hand.outcome = 'BLACKJACK';
        hand.payout = Math.floor(hand.bet * 2.5);
        totalReturned += hand.payout;
        winnersCount += 1;
        labels.push('블랙잭 3:2!');
      } else if (dealerEval.isBlackjack && !hand.isBlackjack) {
        hand.outcome = 'LOSE';
        hand.payout = 0;
        labels.push('딜러 블랙잭 패');
      } else if (dealerEval.isBust || pEval.total > dealerEval.total) {
        hand.outcome = 'WIN';
        hand.payout = hand.bet * 2;
        totalReturned += hand.payout;
        winnersCount += 1;
        labels.push('승리');
      } else if (pEval.total === dealerEval.total) {
        hand.outcome = 'PUSH';
        hand.payout = hand.bet;
        totalReturned += hand.payout;
        labels.push('푸시(무승부)');
      } else {
        hand.outcome = 'LOSE';
        hand.payout = 0;
        labels.push('패배');
      }
    }

    seat.chips += totalReturned;
    seat.netDelta = totalReturned - totalWagered;
    seat.lastActionText = labels.join(' / ');
    addLog(
      state,
      `${seat.name}: ${labels.join('/')} (${seat.netDelta >= 0 ? '+' : ''}${seat.netDelta.toLocaleString()})`
    );
  }

  state.lastEventBanner = `딜러 ${dealerEval.labelKo} · 라운드 정산 완료!`;
  if (winnersCount > 0) {
    emitSound(state, 'win');
  } else {
    emitSound(state, 'push');
  }
}

export function canSplitBlackjackHand(seat: BlackjackSeat): boolean {
  if (seat.hands.length !== 1) return false;
  const hand = seat.hands[0];
  if (!hand || hand.cards.length !== 2) return false;
  if (seat.chips < hand.bet) return false;
  return getCardBaseValue(hand.cards[0].rank) === getCardBaseValue(hand.cards[1].rank);
}

export function canDoubleBlackjackHand(seat: BlackjackSeat): boolean {
  const hand = seat.hands[seat.activeHandIndex];
  if (!hand || hand.cards.length !== 2 || hand.stood || hand.busted) return false;
  return seat.chips >= hand.bet;
}

export function applyBlackjackAction(
  state: BlackjackState,
  seatIndex: number,
  action: 'HIT' | 'STAND' | 'DOUBLE' | 'SPLIT'
): { ok: boolean; reason?: string } {
  if (state.phase !== 'PLAYING') return { ok: false, reason: '플레이 단계가 아닙니다.' };
  if (state.currentTurnIndex !== seatIndex) return { ok: false, reason: '당신의 차례가 아닙니다.' };
  const seat = state.seats[seatIndex];
  if (!seat || !seat.inRound) return { ok: false, reason: '참여 중인 좌석이 아닙니다.' };
  const hand = seat.hands[seat.activeHandIndex];
  if (!hand) return { ok: false, reason: '유효한 핸드가 없습니다.' };

  if (action === 'HIT') {
    hand.cards.push(drawShoeCard(state));
    const evalRes = evaluateBlackjackHand(hand.cards, false);
    if (evalRes.isBust) {
      hand.busted = true;
      hand.stood = true;
      seat.lastActionText = `버스트 (${evalRes.total})`;
      emitSound(state, 'bust');
      addLog(state, `${seat.name} 히트 → 버스트 (${evalRes.total})`);
    } else if (evalRes.total === 21) {
      hand.stood = true;
      seat.lastActionText = '21 도달!';
      emitSound(state, 'hit');
      addLog(state, `${seat.name} 히트 → 21!`);
    } else {
      seat.lastActionText = `히트 (${evalRes.total})`;
      emitSound(state, 'hit');
      state.turnDeadline = Date.now() + state.turnTimeoutSec * 1000;
      return { ok: true };
    }
    advanceToNextPlayableHand(state, seatIndex);
    return { ok: true };
  }

  if (action === 'STAND') {
    hand.stood = true;
    const evalRes = evaluateBlackjackHand(hand.cards, seat.hands.length === 1);
    seat.lastActionText = `스탠드 (${evalRes.total})`;
    emitSound(state, 'stand');
    addLog(state, `${seat.name} 스탠드 (${evalRes.total})`);
    advanceToNextPlayableHand(state, seatIndex);
    return { ok: true };
  }

  if (action === 'DOUBLE') {
    if (!canDoubleBlackjackHand(seat)) {
      return { ok: false, reason: '더블 다운 조건을 충족하지 못했습니다.' };
    }
    seat.chips -= hand.bet;
    hand.bet *= 2;
    hand.doubled = true;
    hand.cards.push(drawShoeCard(state));
    hand.stood = true;
    const evalRes = evaluateBlackjackHand(hand.cards, false);
    if (evalRes.isBust) {
      hand.busted = true;
      seat.lastActionText = `더블 버스트 (${evalRes.total})`;
      emitSound(state, 'bust');
    } else {
      seat.lastActionText = `더블 다운 (${evalRes.total})`;
      emitSound(state, 'double');
    }
    addLog(state, `${seat.name} 더블 다운 → ${evalRes.labelKo}`);
    advanceToNextPlayableHand(state, seatIndex);
    return { ok: true };
  }

  if (action === 'SPLIT') {
    if (!canSplitBlackjackHand(seat)) {
      return { ok: false, reason: '스플릿 할 수 없는 패입니다.' };
    }
    const [c1, c2] = hand.cards;
    const wager = hand.bet;
    seat.chips -= wager;
    seat.hands = [
      {
        cards: [c1, drawShoeCard(state)],
        bet: wager,
        stood: false,
        busted: false,
        doubled: false,
        isBlackjack: false,
        outcome: 'PENDING',
        payout: 0,
      },
      {
        cards: [c2, drawShoeCard(state)],
        bet: wager,
        stood: false,
        busted: false,
        doubled: false,
        isBlackjack: false,
        outcome: 'PENDING',
        payout: 0,
      },
    ];
    seat.activeHandIndex = 0;
    seat.lastActionText = '스플릿!';
    emitSound(state, 'deal');
    addLog(state, `${seat.name} 스플릿 (2핸드 분할)`);
    advanceToNextPlayableHand(state, seatIndex);
    return { ok: true };
  }

  return { ok: false, reason: '알 수 없는 액션' };
}

export function chooseBlackjackBotAction(
  state: BlackjackState,
  seatIndex: number
): 'HIT' | 'STAND' | 'DOUBLE' | 'SPLIT' {
  const seat = state.seats[seatIndex];
  if (!seat) return 'STAND';
  const hand = seat.hands[seat.activeHandIndex];
  if (!hand) return 'STAND';

  const dealerUp = state.dealerCards[0] ? getCardBaseValue(state.dealerCards[0].rank) : 10;
  const evalRes = evaluateBlackjackHand(hand.cards, seat.hands.length === 1);

  if (canSplitBlackjackHand(seat)) {
    const pairVal = getCardBaseValue(hand.cards[0].rank);
    if (pairVal === 11 || pairVal === 8) return 'SPLIT';
  }
  if (canDoubleBlackjackHand(seat)) {
    if (evalRes.total === 11 || (evalRes.total === 10 && dealerUp <= 9)) {
      return 'DOUBLE';
    }
  }
  if (evalRes.isSoft) {
    return evalRes.total >= 18 ? 'STAND' : 'HIT';
  }
  if (evalRes.total >= 17) return 'STAND';
  if (evalRes.total >= 13 && dealerUp <= 6) return 'STAND';
  if (evalRes.total === 12 && dealerUp >= 4 && dealerUp <= 6) return 'STAND';
  return 'HIT';
}

export function forfeitBlackjackSeat(state: BlackjackState, seatIndex: number): void {
  const seat = state.seats[seatIndex];
  if (!seat || !seat.inRound) return;
  seat.inRound = false;
  if (state.phase === 'BETTING') {
    const waiting = state.seats.some((s) => s && s.inRound && !s.betConfirmed);
    if (!waiting) {
      if (state.seats.some((s) => s && s.inRound)) dealBlackjackInitialCards(state);
      else state.phase = 'WAITING';
    }
    return;
  }
  if (state.phase === 'PLAYING' && state.currentTurnIndex === seatIndex) {
    for (const h of seat.hands) {
      h.stood = true;
    }
    advanceToNextPlayableHand(state, seatIndex);
  }
}
