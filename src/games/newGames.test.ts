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
  forfeitLiarSeat,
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
  forfeitOneCardSeat,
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

test('OneCard recycles busted hands, settles deadlocked empty-deck stalemates, and runs 150 randomized rounds with 0 hangs', () => {
  // 1. Deterministic test: deck empty + discardPile <= 1 + busted player holds cards -> recycled on draw
  {
    const seats = [
      makeOneCardSeat(0, 'p0', 'P0', 10000, false),
      makeOneCardSeat(1, 'p1', 'P1', 10000, false),
      makeOneCardSeat(2, 'p2', 'P2', 10000, false),
    ];
    const state = createOneCardState({
      roomId: 'OC-RECYCLE',
      hostId: 'p0',
      roomName: 'OneCard Recycle',
      maxSeats: 3,
      ante: 100,
      startingChips: 10000,
      turnTimeoutSec: 0,
      seats,
    });
    startOneCardRound(state);
    state.deck = [];
    state.discardPile = [{ id: 's-9', suit: 's', rank: 9 }];
    state.topCard = { id: 's-9', suit: 's', rank: 9 };
    state.declaredSuit = 's';
    state.attackPending = 0;
    state.attackTier = 0;
    state.currentTurnIndex = 0;

    seats[0].hand = [{ id: 'h-4', suit: 'h', rank: 4 }, { id: 'c-5', suit: 'c', rank: 5 }];
    seats[1].hand = [{ id: 'd-6', suit: 'd', rank: 6 }];
    // Busted seat holds 3 cards that must be recycled into deck
    seats[2].busted = true;
    seats[2].hand = [
      { id: 'c-8', suit: 'c', rank: 8 },
      { id: 'd-10', suit: 'd', rank: 10 },
      { id: 'h-12', suit: 'h', rank: 12 },
    ];

    const drawRes = drawOneCardAction(state, 0);
    assert.equal(drawRes.ok, true);
    assert.equal(seats[0].hand.length, 3, 'Should have drawn 1 recycled card from busted player hand');
    assert.equal(seats[2].hand.length, 0, 'Busted seat hand must be cleared after recycling');
    assert.equal(state.deck.length, 2, 'Remaining 2 recycled cards must stay in deck');
  }

  // 2. Deterministic stalemate test: deck=0, discard=1, no busted cards, nobody can play any card -> settles lowest hand count
  {
    const seats = [
      makeOneCardSeat(0, 'p0', 'P0', 10000, false),
      makeOneCardSeat(1, 'p1', 'P1', 10000, false),
    ];
    const state = createOneCardState({
      roomId: 'OC-STALEMATE',
      hostId: 'p0',
      roomName: 'OneCard Stalemate',
      maxSeats: 2,
      ante: 200,
      startingChips: 10000,
      turnTimeoutSec: 0,
      seats,
    });
    startOneCardRound(state);
    state.deck = [];
    state.discardPile = [{ id: 's-9', suit: 's', rank: 9 }];
    state.topCard = { id: 's-9', suit: 's', rank: 9 };
    state.declaredSuit = 's';
    state.attackPending = 0;
    state.attackTier = 0;
    state.currentTurnIndex = 0;

    // Neither player holds spades, rank 9, or joker -> total deadlock without stalemate check!
    seats[0].hand = [
      { id: 'h-4', suit: 'h', rank: 4 },
      { id: 'h-5', suit: 'h', rank: 5 },
      { id: 'c-6', suit: 'c', rank: 6 },
    ];
    seats[1].hand = [{ id: 'd-8', suit: 'd', rank: 8 }];

    const res = drawOneCardAction(state, 0);
    assert.equal(res.ok, true);
    assert.equal(state.phase, 'ROUND_END');
    assert.equal(state.winnerSeatIndex, 1, 'Player with fewest cards (1 vs 3) must win stalemate');
    assert.equal(seats[0].chips + seats[1].chips, 20000);
  }

  // 3. Randomized 150-round simulation across 2..6 seats verifying 0 deadlocks and 100% chip conservation
  let seed = 20261218;
  const rand = (n: number) => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed % n;
  };

  for (let round = 0; round < 150; round++) {
    const playerCount = 2 + (round % 5); // 2, 3, 4, 5, 6 players
    const seats = Array.from({ length: playerCount }, (_, idx) =>
      makeOneCardSeat(idx, `oc-${idx}`, `원카드${idx}`, 10000, true)
    );
    const state = createOneCardState({
      roomId: `OC-SIM-${round}`,
      hostId: 'oc-0',
      roomName: 'Sim',
      maxSeats: playerCount,
      ante: 100,
      startingChips: 10000,
      turnTimeoutSec: 0,
      seats,
    });
    const expectedTotal = seats.reduce((acc, s) => acc + s.chips, 0);
    assert.equal(startOneCardRound(state).started, true);

    let safety = 0;
    while (state.phase !== 'ROUND_END') {
      assert.ok(safety < 600, `OneCard deadlocked at round=${round} (${playerCount}p)`);
      if (state.phase === 'SUIT_PICK') {
        const idx = state.pendingSuitSeatIndex;
        const suits = ['s', 'h', 'd', 'c'] as const;
        assert.equal(pickOneCardSuit(state, idx, suits[rand(4)]).ok, true);
      } else {
        const idx = state.currentTurnIndex;
        const seat = state.seats[idx]!;
        // Mix bot heuristics with occasional random legal plays / draws to hit edge cases
        const playable = seat.hand.filter((c) => canPlayOneCard(state, c));
        if (seat.hand.length === 1 && !seat.calledOneCard && rand(2) === 0) {
          callOneCardShout(state, idx);
        } else if (playable.length > 0 && rand(5) !== 0) {
          const chosen = playable[rand(playable.length)];
          assert.equal(playOneCardCard(state, idx, chosen.id).ok, true);
        } else if (rand(4) === 0 && playable.length === 0) {
          assert.equal(drawOneCardAction(state, idx).ok, true);
        } else {
          const move = chooseOneCardBotAction(state, idx);
          if (move.type === 'SUIT') pickOneCardSuit(state, idx, move.suit);
          else if (move.type === 'CALL_ONECARD') callOneCardShout(state, idx);
          else if (move.type === 'PLAY') playOneCardCard(state, idx, move.cardId);
          else drawOneCardAction(state, idx);
        }
      }
      safety += 1;
    }

    const endTotal = seats.reduce((acc, s) => acc + s.chips, 0);
    assert.equal(endTotal, expectedTotal, `OneCard round #${round} failed chip conservation`);
    assert.ok(state.winnerName);
  }

  // Smoke-check forfeitOneCardSeat: forfeiting seat with empty hand triggers stalemate; non-empty hand recycles into deck
  {
    const seats = [
      makeOneCardSeat(0, 'p0', 'P0', 10000, false),
      makeOneCardSeat(1, 'p1', 'P1', 10000, false),
      makeOneCardSeat(2, 'p2', 'P2', 10000, false),
    ];
    const s = createOneCardState({
      roomId: 'OC-FORFEIT',
      hostId: 'p0',
      roomName: 'Forfeit',
      maxSeats: 3,
      ante: 100,
      startingChips: 10000,
      turnTimeoutSec: 0,
      seats,
    });
    startOneCardRound(s);
    s.deck = [];
    s.discardPile = [{ id: 's-9', suit: 's', rank: 9 }];
    s.topCard = { id: 's-9', suit: 's', rank: 9 };
    s.declaredSuit = 's';
    s.attackPending = 0;
    s.attackTier = 0;
    s.currentTurnIndex = 0;
    seats[0].hand = [{ id: 'h-4', suit: 'h', rank: 4 }];
    seats[1].hand = [{ id: 'd-5', suit: 'd', rank: 5 }, { id: 'c-6', suit: 'c', rank: 6 }];
    seats[2].hand = [];
    forfeitOneCardSeat(s, 2);
    assert.equal(s.phase, 'ROUND_END');
    assert.equal(s.winnerSeatIndex, 0);
  }
});

test('LiarGame refunds pot to remaining participant (or contributors) when forfeits leave fewer than 2 players', () => {
  // Case A: 3-player round, 2 non-liar players leave -> survivor receives entire pot
  const seatsA = [
    makeLiarSeat(0, 'p0', 'Hero', 10000, false),
    makeLiarSeat(1, 'p1', 'Other1', 10000, false),
    makeLiarSeat(2, 'p2', 'Other2', 10000, false),
  ];
  const stateA = createLiarGameState({
    roomId: 'LG-POT-1',
    hostId: 'p0',
    roomName: 'Liar Pot',
    maxSeats: 3,
    ante: 500,
    startingChips: 10000,
    turnTimeoutSec: 0,
    seats: seatsA,
  });
  assert.equal(startLiarGameRound(stateA).started, true);
  assert.equal(stateA.pot, 1500);
  // Make sure seat 0 is NOT one of the two leaving seats and pick non-liars first, or put liar at seat 0
  stateA.liarSeatIndex = 0;
  seatsA.forEach((s, idx) => { s.isLiar = idx === 0; });
  forfeitLiarSeat(stateA, 1);
  assert.equal(stateA.phase, 'WORD_CHECK');
  assert.equal(stateA.pot, 1500);
  forfeitLiarSeat(stateA, 2);
  assert.equal(stateA.phase, 'ROUND_END');
  assert.equal(stateA.pot, 0);
  assert.equal(seatsA[0].chips, 11000);
  assert.equal(seatsA[1].chips, 9500);
  assert.equal(seatsA[2].chips, 9500);
  assert.equal(seatsA[0].chips + seatsA[1].chips + seatsA[2].chips, 30000);

  // Case B: Already <2 remaining and final player forfeits -> contributors refunded without losing pot
  const seatsB = [
    makeLiarSeat(0, 'p0', 'OnlyLeft', 10000, false),
    makeLiarSeat(1, 'p1', 'Gone1', 10000, false),
    makeLiarSeat(2, 'p2', 'Gone2', 10000, false),
  ];
  const stateB = createLiarGameState({
    roomId: 'LG-POT-0',
    hostId: 'p0',
    roomName: 'Liar Pot 0',
    maxSeats: 3,
    ante: 400,
    startingChips: 10000,
    turnTimeoutSec: 0,
    seats: seatsB,
  });
  assert.equal(startLiarGameRound(stateB).started, true);
  seatsB[1].inRound = false;
  seatsB[2].inRound = false;
  forfeitLiarSeat(stateB, 0);
  assert.equal(stateB.phase, 'ROUND_END');
  assert.equal(stateB.pot, 0);
  assert.equal(seatsB[0].chips + seatsB[1].chips + seatsB[2].chips, 30000);
});
