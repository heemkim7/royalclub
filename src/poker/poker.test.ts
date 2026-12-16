import test from 'node:test';
import assert from 'node:assert/strict';
import { compareHands, evaluateBestHand, evaluate5CardHand } from './evaluator.ts';
import { calculateSidePots, distributePots } from './pots.ts';
import { applyPlayerAction, forfeitSeatInActiveHand, getValidActions, startNewHand } from './engine.ts';
import type { Card, InternalGameState, SeatData } from './types.ts';

function c(str: string): Card {
  const rankMap: Record<string, Card['rank']> = {
    '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9,
    'T': 10, 'J': 11, 'Q': 12, 'K': 13, 'A': 14,
  };
  const suitMap: Record<string, Card['suit']> = {
    s: 's', h: 'h', d: 'd', c: 'c',
  };
  return { rank: rankMap[str[0]], suit: suitMap[str[1]] };
}

function cards(list: string): Card[] {
  return list.split(' ').map(c);
}

function makeSeat(seatIndex: number, playerId: string, chips: number): SeatData {
  return {
    seatIndex,
    playerId,
    name: playerId,
    chips,
    isBot: false,
    connected: true,
    sittingOut: false,
    holeCards: [],
    folded: false,
    allIn: false,
    betThisRound: 0,
    totalBetThisHand: 0,
    needsToAct: false,
    actedEpoch: 0,
    lastAction: null,
    lastActionAmount: 0,
    revealedAtEnd: false,
  };
}

function makeState(seatsInput: (SeatData | null)[], sb = 50, bb = 100): InternalGameState {
  return {
    roomId: 'TEST01',
    hostId: 'p1',
    settings: {
      roomName: '테스트룸',
      maxSeats: 6,
      smallBlind: sb,
      bigBlind: bb,
      startingChips: 10000,
      turnTimeoutSec: 0,
      autoBlindUp: false,
    },
    handNumber: 0,
    street: 'WAITING',
    paused: false,
    deck: [],
    communityCards: [],
    seats: seatsInput,
    dealerIndex: -1,
    sbIndex: -1,
    bbIndex: -1,
    currentTurnIndex: -1,
    turnDeadline: null,
    currentBet: 0,
    minRaiseIncrement: bb,
    fullRaiseEpoch: 0,
    pots: [],
    winners: [],
    wonByFold: false,
    handLogs: [],
  };
}

test('Hand evaluator detects Royal Flush, Straight Flush, Wheel Straight, and Full House accurately', () => {
  const royal = evaluate5CardHand(cards('As Ks Qs Js Ts'));
  assert.equal(royal.category, 9);
  assert.equal(royal.nameKo, '로열 플러시');

  const sf = evaluate5CardHand(cards('9h 8h 7h 6h 5h'));
  assert.equal(sf.category, 8);

  const quads = evaluate5CardHand(cards('Ad Ah As Ac 2d'));
  assert.equal(quads.category, 7);

  const fh = evaluate5CardHand(cards('Kd Kh Ks Qs Qd'));
  assert.equal(fh.category, 6);

  const wheel = evaluate5CardHand(cards('As 2d 3c 4h 5s'));
  assert.equal(wheel.category, 4);
  assert.equal(wheel.score[1], 5); // 5-high straight

  const broadway = evaluate5CardHand(cards('Ad Kc Qh Js Td'));
  assert.equal(broadway.category, 4);
  assert.equal(compareHands(broadway, wheel), 1);
});

test('7-card evaluator picks best 5-card hand and resolves kicker tiebreakers', () => {
  // Board: Ah Kd 7c 7s 2d
  const handA = evaluateBestHand(cards('Ac Qs Ah Kd 7c 7s 2d')); // Two pair A,7 + K kicker
  const handB = evaluateBestHand(cards('Ad Jh Ah Kd 7c 7s 2d')); // Two pair A,7 + K kicker -> TIE!
  assert.equal(handA.category, 2);
  assert.equal(compareHands(handA, handB), 0);

  // Kicker matters when board doesn't counterfeit
  const handC = evaluateBestHand(cards('Ac Qs Ah 9d 7c 4s 2d')); // Pair of A, Q kicker
  const handD = evaluateBestHand(cards('Ad Js Ah 9d 7c 4s 2d')); // Pair of A, J kicker
  assert.equal(compareHands(handC, handD), 1);
});

test('Side pot calculation handles multi-way all-ins, folded dead money, and uncalled refunds', () => {
  // Alice all-in 1000, Bob all-in 400, Charlie all-in 200, Dave folded after 150
  const { pots, refunds } = calculateSidePots(
    { alice: 1000, bob: 400, charlie: 200, dave: 150 },
    new Set(['dave'])
  );

  // Dave's 150 + 150 from each of A/B/C = 600, plus 50*3 = 150 -> Main pot (0..200) = 150 + 200*3 = 750
  // Side pot 1 (200..400): Alice 200 + Bob 200 = 400
  // Uncalled (400..1000): Alice 600 refunded!
  assert.equal(refunds.alice, 600);
  assert.equal(pots.length, 2);
  assert.equal(pots[0].amount, 750);
  assert.deepEqual(pots[0].eligiblePlayerIds, ['alice', 'bob', 'charlie']);
  assert.equal(pots[1].amount, 400);
  assert.deepEqual(pots[1].eligiblePlayerIds, ['alice', 'bob']);

  // Distribute: Charlie has strongest hand, Bob second, Alice third
  const hands = {
    charlie: evaluate5CardHand(cards('As Ah Ad Kc Kd')),
    bob: evaluate5CardHand(cards('Qs Qh Qd 2c 3d')),
    alice: evaluate5CardHand(cards('Js Jh 9c 8d 2s')),
  };
  const { payouts } = distributePots(pots, hands, ['bob', 'charlie', 'alice']);
  assert.equal(payouts.charlie, 750);
  assert.equal(payouts.bob, 400);
  assert.equal(payouts.alice ?? 0, 0);
});

test('Odd chip in split pot goes to first player clockwise from dealer', () => {
  const pots = [{ amount: 101, eligiblePlayerIds: ['p1', 'p2'] }];
  const tieHand = evaluate5CardHand(cards('As Ks Qs Js 9d'));
  const { payouts } = distributePots(
    pots,
    { p1: tieHand, p2: tieHand },
    ['p2', 'p1'] // p2 is first left of dealer
  );
  assert.equal(payouts.p2, 51);
  assert.equal(payouts.p1, 50);
});

test('Heads-up blinds and preflop action order follow official Texas Holdem rules', () => {
  const state = makeState([makeSeat(0, 'p1', 5000), makeSeat(1, 'p2', 5000), null, null, null, null]);
  startNewHand(state);
  // First hand: dealerIndex=0 (p1), in heads-up dealer is SB and acts first preflop
  assert.equal(state.dealerIndex, 0);
  assert.equal(state.sbIndex, 0);
  assert.equal(state.bbIndex, 1);
  assert.equal(state.currentTurnIndex, 0);
  assert.equal(state.pots.length, 1);
  assert.equal(state.pots[0].amount, 150);

  // p1 calls BB (50 more)
  const res1 = applyPlayerAction(state, 0, 'CALL');
  assert.equal(res1.ok, true);
  assert.equal(state.currentTurnIndex, 1); // BB gets option!

  // p2 checks -> advances to FLOP, and post-flop BB (left of dealer) acts first
  const res2 = applyPlayerAction(state, 1, 'CHECK');
  assert.equal(res2.ok, true);
  assert.equal(state.street, 'FLOP');
  assert.equal(state.communityCards.length, 3);
  assert.equal(state.currentTurnIndex, 1);
});

test('Incomplete all-in raise does not reopen betting for player who already acted on full raise', () => {
  // 3 players: p1 (SB 50), p2 (BB 100), p3 (BTN, short stack 130)
  const state = makeState([
    makeSeat(0, 'p1', 5000),
    makeSeat(1, 'p2', 5000),
    makeSeat(2, 'p3', 130),
    null,
    null,
    null,
  ]);
  state.dealerIndex = 1; // Next dealer will be 2 (p3), so SB=0 (p1), BB=1 (p2), UTG/BTN=2 (p3)
  startNewHand(state);
  assert.equal(state.dealerIndex, 2);
  assert.equal(state.sbIndex, 0);
  assert.equal(state.bbIndex, 1);
  assert.equal(state.currentTurnIndex, 2); // p3 acts first preflop

  // p3 calls 100 (leaves 30), wait let's have p3 fold? No, let's test p1 raises to 300, p2 calls 300, p3 had 350 and goes all-in 350!
  const state2 = makeState([
    makeSeat(0, 'p1', 5000),
    makeSeat(1, 'p2', 5000),
    makeSeat(2, 'p3', 350),
    null,
    null,
    null,
  ]);
  state2.dealerIndex = 2; // next dealer = 0 (p1), SB=1 (p2), BB=2 (p3)
  startNewHand(state2);
  // First actor left of BB(2) = 0 (p1)
  assert.equal(state2.currentTurnIndex, 0);
  // p1 raises to 300 (increment = 200)
  applyPlayerAction(state2, 0, 'RAISE', 300);
  assert.equal(state2.currentTurnIndex, 1);
  // p2 calls 300
  applyPlayerAction(state2, 1, 'CALL');
  assert.equal(state2.currentTurnIndex, 2);
  // p3 goes all-in for 350 (only +50 over 300, which is < minRaiseIncrement 200!)
  applyPlayerAction(state2, 2, 'ALL_IN');
  // Now p1 needs to act to call the 50, but CANNOT re-raise!
  assert.equal(state2.currentTurnIndex, 0);
  const validP1 = getValidActions(state2, 0)!;
  assert.equal(validP1.canCall, true);
  assert.equal(validP1.callAmount, 50);
  assert.equal(validP1.canRaise, false);
});

test('Non-turn player leaving mid-hand forfeits cleanly and awards pot if only one remains', () => {
  const state = makeState([makeSeat(0, 'p1', 5000), makeSeat(1, 'p2', 5000), null, null, null, null]);
  startNewHand(state);
  // Turn is on seat 0 (p1); seat 1 (p2) leaves mid-hand
  assert.equal(state.currentTurnIndex, 0);
  forfeitSeatInActiveHand(state, 1);
  assert.equal(state.street, 'SHOWDOWN');
  assert.equal(state.wonByFold, true);
  assert.equal(state.winners[0].winnerIds[0], 'p1');
});
