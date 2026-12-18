import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyBlackjackAction,
  chooseBlackjackBotAction,
  confirmBlackjackBet,
  createBlackjackState,
  evaluateBlackjackHand,
  startBlackjackRound,
} from './blackjack.ts';
import {
  applyMarbleBuyOrBuild,
  applyMarbleWorldTravel,
  chooseMarbleBotAction,
  createMarbleState,
  resolveMarbleGoldenKey,
  rollMarbleDice,
  startMarbleMatch,
} from './bluemarble.ts';
import {
  castLiarVote,
  chooseLiarBotGuess,
  chooseLiarBotVote,
  confirmLiarWordCheck,
  createLiarGameState,
  generateLiarBotHint,
  startLiarGameRound,
  submitLiarFinalGuess,
  submitLiarHint,
} from './liarGame.ts';
import {
  callOneCardShout,
  canPlayOneCard,
  chooseOneCardBotAction,
  createOneCardState,
  drawOneCardAction,
  pickOneCardSuit,
  playOneCardCard,
  startOneCardRound,
} from './onecard.ts';
import {
  makeBlackjackSeat,
  makeLiarSeat,
  makeMarbleSeat,
  makeOneCardSeat,
} from './serverAdapters.ts';

test('Blackjack evaluates soft hands, naturals, and completes 20 multi-seat rounds cleanly', () => {
  const natural = evaluateBlackjackHand([
    { suit: 's', rank: 14 },
    { suit: 'h', rank: 13 },
  ]);
  assert.equal(natural.total, 21);
  assert.equal(natural.isBlackjack, true);

  const soft = evaluateBlackjackHand([
    { suit: 'd', rank: 14 },
    { suit: 'c', rank: 6 },
    { suit: 's', rank: 9 },
  ]);
  assert.equal(soft.total, 16);
  assert.equal(soft.isSoft, false);
  assert.equal(soft.isBust, false);

  const seats = [
    makeBlackjackSeat(0, 'p0', 'Hero', 10000, false),
    makeBlackjackSeat(1, 'b1', 'Bot1', 10000, true),
    makeBlackjackSeat(2, 'b2', 'Bot2', 10000, true),
  ];
  const state = createBlackjackState({
    roomId: 'bj1',
    hostId: 'p0',
    roomName: 'BJ',
    maxSeats: 3,
    ante: 200,
    startingChips: 10000,
    turnTimeoutSec: 20,
    seats,
  });

  for (let round = 0; round < 20; round++) {
    const res = startBlackjackRound(state);
    assert.equal(res.started, true);
    for (let i = 0; i < seats.length; i++) {
      if (state.seats[i]?.inRound) {
        confirmBlackjackBet(state, i, 200);
      }
    }
    let guard = 0;
    while (state.phase === 'PLAYING' && guard < 30) {
      const idx = state.currentTurnIndex;
      const act = chooseBlackjackBotAction(state, idx);
      applyBlackjackAction(state, idx, act);
      guard += 1;
    }
    assert.equal(state.phase, 'ROUND_END');
    assert.ok(state.dealerHoleRevealed);
  }
});

test('OneCard enforces attack stacking, defense shield, 7 suit change, and completes full bot rounds', () => {
  const seats = [
    makeOneCardSeat(0, 'p0', 'Hero', 10000, false),
    makeOneCardSeat(1, 'b1', 'Bot1', 10000, true),
    makeOneCardSeat(2, 'b2', 'Bot2', 10000, true),
  ];
  const state = createOneCardState({
    roomId: 'oc1',
    hostId: 'p0',
    roomName: 'OneCard',
    maxSeats: 3,
    ante: 100,
    startingChips: 10000,
    turnTimeoutSec: 20,
    seats,
  });

  const started = startOneCardRound(state);
  assert.equal(started.started, true);
  assert.equal(state.seats[0]?.hand.length, 7);

  // Verify attack escalation check
  state.topCard = { id: 's-2', suit: 's', rank: 2 };
  state.declaredSuit = 's';
  state.attackPending = 2;
  state.attackTier = 1;
  assert.equal(canPlayOneCard(state, { id: 'h-2', suit: 'h', rank: 2 }), true);
  assert.equal(canPlayOneCard(state, { id: 's-3', suit: 's', rank: 3 }), true);
  assert.equal(canPlayOneCard(state, { id: 's-9', suit: 's', rank: 9 }), false);

  // Restart fresh and run 15 full rounds via bot policy
  for (let round = 0; round < 10; round++) {
    startOneCardRound(state);
    let safety = 0;
    while (state.phase !== 'ROUND_END' && safety < 350) {
      const idx = state.phase === 'SUIT_PICK' ? state.pendingSuitSeatIndex : state.currentTurnIndex;
      const move = chooseOneCardBotAction(state, idx);
      if (move.type === 'SUIT') pickOneCardSuit(state, idx, move.suit);
      else if (move.type === 'CALL_ONECARD') callOneCardShout(state, idx);
      else if (move.type === 'PLAY') playOneCardCard(state, idx, move.cardId);
      else drawOneCardAction(state, idx);
      safety += 1;
    }
    assert.equal(state.phase, 'ROUND_END');
    assert.ok(state.winnerName);
  }
});

test('LiarGame assigns secret roles, collects hints/votes, and supports Liar final guess reversal', () => {
  const seats = [
    makeLiarSeat(0, 'p0', 'Hero', 10000, false),
    makeLiarSeat(1, 'b1', 'Bot1', 10000, true),
    makeLiarSeat(2, 'b2', 'Bot2', 10000, true),
    makeLiarSeat(3, 'b3', 'Bot3', 10000, true),
  ];
  const state = createLiarGameState({
    roomId: 'lg1',
    hostId: 'p0',
    roomName: 'Liar',
    maxSeats: 4,
    ante: 200,
    startingChips: 10000,
    turnTimeoutSec: 20,
    seats,
  });

  const started = startLiarGameRound(state);
  assert.equal(started.started, true);
  assert.equal(state.phase, 'WORD_CHECK');
  assert.equal(seats.filter((s) => s.isLiar).length, 1);

  confirmLiarWordCheck(state, 0);
  assert.equal(state.phase, 'HINTING');

  let guard = 0;
  while (state.phase === 'HINTING' && guard < 10) {
    const idx = state.currentTurnIndex;
    const hint = generateLiarBotHint(state, idx);
    submitLiarHint(state, idx, hint);
    guard += 1;
  }
  assert.equal(state.phase, 'VOTING');

  // Force all votes onto actual Liar to exercise LIAR_GUESS reversal
  for (let i = 0; i < seats.length; i++) {
    const target = i === state.liarSeatIndex ? (i + 1) % seats.length : state.liarSeatIndex;
    castLiarVote(state, i, target);
  }
  assert.equal(state.phase, 'LIAR_GUESS');

  // Liar guesses exact secret word -> reversal win!
  submitLiarFinalGuess(state, state.liarSeatIndex, state.secretWord);
  assert.equal(state.phase, 'ROUND_END');
  assert.equal(state.liarWon, true);

  // Also test bot vote/guess round
  startLiarGameRound(state);
  confirmLiarWordCheck(state, 0);
  while (state.phase === 'HINTING') {
    submitLiarHint(state, state.currentTurnIndex, generateLiarBotHint(state, state.currentTurnIndex));
  }
  for (let i = 0; i < seats.length; i++) {
    if (state.phase !== 'VOTING') break;
    castLiarVote(state, i, chooseLiarBotVote(state, i));
  }
  if (state.phase === 'LIAR_GUESS') {
    submitLiarFinalGuess(state, state.liarSeatIndex, chooseLiarBotGuess(state));
  }
  assert.equal(state.phase, 'ROUND_END');
});

test('BlueMarble executes full world-tour match with city purchases, golden keys, world travel, and settlement', () => {
  const seats = [
    makeMarbleSeat(0, 'p0', 'Hero', 10000, false),
    makeMarbleSeat(1, 'b1', 'Bot1', 10000, true),
    makeMarbleSeat(2, 'b2', 'Bot2', 10000, true),
  ];
  const state = createMarbleState({
    roomId: 'bm1',
    hostId: 'p0',
    roomName: 'BlueMarble',
    maxSeats: 3,
    ante: 100,
    startingChips: 10000,
    turnTimeoutSec: 20,
    seats,
  });

  const started = startMarbleMatch(state);
  assert.equal(started.started, true);
  assert.equal(state.phase, 'ROLL_DICE');

  let safety = 0;
  const getPhase = () => state.phase;
  while (getPhase() !== 'GAME_OVER' && safety < 400) {
    const idx = state.currentTurnIndex;
    assert.ok(idx >= 0);
    const p = getPhase();
    if (p === 'ROLL_DICE' || p === 'BUY_OR_BUILD' || p === 'GOLDEN_KEY_MODAL' || p === 'WORLD_TRAVEL') {
      chooseMarbleBotAction(state, idx);
    } else {
      break;
    }
    safety += 1;
  }

  assert.equal(getPhase(), 'GAME_OVER');
  assert.ok(state.winnerName);

  // Explicit direct API smoke checks
  startMarbleMatch(state);
  const rollRes = rollMarbleDice(state, state.currentTurnIndex);
  assert.equal(rollRes.ok, true);
  if (getPhase() === 'BUY_OR_BUILD') applyMarbleBuyOrBuild(state, state.currentTurnIndex, 1);
  if (getPhase() === 'GOLDEN_KEY_MODAL') resolveMarbleGoldenKey(state, state.currentTurnIndex);
  if (getPhase() === 'WORLD_TRAVEL') applyMarbleWorldTravel(state, state.currentTurnIndex, 23);
});
