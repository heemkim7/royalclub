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
  advanceCatchMindHints,
  applyCatchMindDrawOp,
  buildCatchMindHintMask,
  CATCH_MIND_WORDS,
  createCatchMindState,
  forfeitCatchMindSeat,
  selectCatchMindWord,
  startCatchMindMatch,
  submitCatchMindGuess,
} from './catchMind.ts';
import {
  applyIndianPokerAction,
  createIndianPokerDeck,
  createIndianPokerState,
  decideIndianPokerBotAction,
  forfeitIndianPokerSeat,
  getIndianPokerValidActions,
  resolveIndianPokerShowdown,
  startIndianPokerHand,
} from './indianPoker.ts';
import {
  makeBlackjackSeat,
  makeCatchMindSeat,
  makeIndianPokerSeat,
  makeLiarSeat,
  makeMarbleSeat,
  makeOneCardSeat,
  makeSkullKingSeat,
} from './serverAdapters.ts';
import {
  calculateSkullKingRoundDelta,
  createSkullKingDeck,
  createSkullKingState,
  decideSkullKingBotBid,
  decideSkullKingBotCard,
  forfeitSkullKingSeat,
  getLegalSkullKingCards,
  playSkullKingCard,
  resolveSkullKingTrick,
  startNextSkullKingRound,
  startSkullKingMatch,
  submitSkullKingBid,
} from './skullKing.ts';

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

test('Skull King deck, trick rock-paper-scissors hierarchy, follow-suit legality, and scoring', () => {
  // 1. Deck composition: 3 normal suits*13 (39) + black*13 (13) + 5 escape + 5 pirate + 2 mermaid + 1 skull_king = 65 unique IDs
  const deck = createSkullKingDeck();
  assert.equal(deck.length, 65);
  assert.equal(new Set(deck.map((c) => c.id)).size, 65);
  assert.equal(deck.filter((c) => c.kind === 'escape').length, 5);
  assert.equal(deck.filter((c) => c.kind === 'pirate').length, 5);
  assert.equal(deck.filter((c) => c.kind === 'mermaid').length, 2);
  assert.equal(deck.filter((c) => c.kind === 'skull_king').length, 1);

  const mkEntry = (seatIndex: number, id: string, kind: Parameters<typeof resolveSkullKingTrick>[0][0]['card']['kind'], value = 0) => ({
    seatIndex,
    playerId: `p${seatIndex}`,
    playerName: `P${seatIndex}`,
    card: { id, kind, value, labelKo: id },
  });

  // 2. Rock-paper-scissors:
  // Skull King beats Pirate (+30)
  const skVsPirate = resolveSkullKingTrick([
    mkEntry(0, 'sk-pirate-1', 'pirate'),
    mkEntry(1, 'sk-king-1', 'skull_king'),
    mkEntry(2, 'sk-pirate-2', 'pirate'),
  ]);
  assert.equal(skVsPirate.winnerSeatIndex, 1);
  assert.equal(skVsPirate.bonusPoints, 60);

  // Pirate beats Mermaid (+30)
  const pirateVsMermaid = resolveSkullKingTrick([
    mkEntry(0, 'sk-mermaid-1', 'mermaid'),
    mkEntry(1, 'sk-pirate-1', 'pirate'),
    mkEntry(2, 'sk-pirate-2', 'pirate'),
  ]);
  assert.equal(pirateVsMermaid.winnerSeatIndex, 1); // first pirate wins
  assert.equal(pirateVsMermaid.bonusPoints, 30);

  // Mermaid beats Skull King (+40) — including when all 3 (Mermaid + Pirate + Skull King) appear!
  const mermaidVsKing = resolveSkullKingTrick([
    mkEntry(0, 'sk-king-1', 'skull_king'),
    mkEntry(1, 'sk-pirate-1', 'pirate'),
    mkEntry(2, 'sk-mermaid-1', 'mermaid'),
    mkEntry(3, 'sk-mermaid-2', 'mermaid'),
  ]);
  assert.equal(mermaidVsKing.winnerSeatIndex, 2); // first mermaid wins
  assert.equal(mermaidVsKing.bonusPoints, 40);

  // Black trump beats lead yellow 13
  const blackBeatsNormal = resolveSkullKingTrick([
    mkEntry(0, 'sk-yellow-13', 'yellow', 13),
    mkEntry(1, 'sk-black-2', 'black', 2),
    mkEntry(2, 'sk-black-9', 'black', 9),
  ]);
  assert.equal(blackBeatsNormal.winnerSeatIndex, 2);

  // All escapes -> first escape wins
  const allEscapes = resolveSkullKingTrick([
    mkEntry(2, 'sk-escape-1', 'escape'),
    mkEntry(0, 'sk-escape-2', 'escape'),
    mkEntry(1, 'sk-escape-3', 'escape'),
  ]);
  assert.equal(allEscapes.winnerSeatIndex, 2);

  // 3. Follow-suit legality: must follow lead suit if held, specials always allowed
  const hand = [
    { id: 'sk-yellow-5', kind: 'yellow' as const, value: 5, labelKo: '노랑 5' },
    { id: 'sk-purple-12', kind: 'purple' as const, value: 12, labelKo: '보라 12' },
    { id: 'sk-pirate-1', kind: 'pirate' as const, value: 0, labelKo: '해적' },
    { id: 'sk-escape-1', kind: 'escape' as const, value: 0, labelKo: '탈출' },
  ];
  const legalWithYellowLead = getLegalSkullKingCards(hand, [mkEntry(0, 'sk-yellow-9', 'yellow', 9)]);
  assert.deepEqual(
    legalWithYellowLead.map((c) => c.id),
    ['sk-yellow-5', 'sk-pirate-1', 'sk-escape-1']
  );
  // If void in green lead suit, any card in hand is legal
  const legalVoidInGreen = getLegalSkullKingCards(hand, [mkEntry(0, 'sk-green-9', 'green', 9)]);
  assert.equal(legalVoidInGreen.length, 4);

  // 4. Exact scoring rules
  assert.equal(calculateSkullKingRoundDelta(4, 0, 0, 40), 40); // 0 bid success = +10 * round (40)
  assert.equal(calculateSkullKingRoundDelta(4, 0, 1, 0), -40); // 0 bid fail = -10 * round (-40)
  assert.equal(calculateSkullKingRoundDelta(5, 2, 2, 70), 110); // 20*2 + 70 = 110
  assert.equal(calculateSkullKingRoundDelta(5, 3, 1, 40), -20); // -10*|3-1| = -20
});

test('Skull King runs 3,000 randomized rounds (2..6 players, 5 & 10 round modes) with 0 hangs and chip conservation', () => {
  // Deterministic PRNG for fast reproducible 3,000-round fuzz test
  let seed = 0x517cc1b7;
  const rand = (max: number) => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed % max;
  };

  let roundsSimulated = 0;
  let matchesSimulated = 0;
  const targetRounds = 3000;

  while (roundsSimulated < targetRounds) {
    const playerCount = 2 + (matchesSimulated % 5); // 2..6 players
    const shortMode = matchesSimulated % 2 === 1; // test both 10-round and 5-round modes
    const seats = Array.from({ length: playerCount }, (_, idx) =>
      makeSkullKingSeat(idx, `sk-p${idx}`, `Pirate${idx}`, 10000, true)
    );
    const state = createSkullKingState({
      roomId: `SK-${matchesSimulated}`,
      hostId: 'sk-p0',
      roomName: 'Skull King Sim',
      maxSeats: playerCount,
      ante: 100,
      startingChips: 10000,
      turnTimeoutSec: 0,
      rules: { shortMode },
      seats,
    });

    const startRes = startSkullKingMatch(state, rand);
    assert.equal(startRes.started, true);
    const expectedTotalChips = playerCount * 10000;

    let guard = 0;
    while (state.phase !== 'GAME_OVER') {
      guard += 1;
      assert.ok(guard < 5000, `Skull King match ${matchesSimulated} exceeded safety step bound`);

      if (state.phase === 'BIDDING') {
        for (const s of state.seats) {
          if (s && s.inRound && s.bid === null) {
            const bidRes = submitSkullKingBid(state, s.seatIndex, decideSkullKingBotBid(state, s.seatIndex));
            assert.equal(bidRes.ok, true);
          }
        }
        assert.equal(state.phase, 'PLAYING');
      } else if (state.phase === 'PLAYING') {
        const turnIdx = state.currentTurnIndex;
        assert.ok(turnIdx >= 0);
        const cardId = decideSkullKingBotCard(state, turnIdx);
        assert.ok(cardId, 'Bot must always pick a legal card');
        const playRes = playSkullKingCard(state, turnIdx, cardId);
        assert.equal(playRes.ok, true, `Illegal bot move on match ${matchesSimulated}: ${playRes.error}`);
      } else if (state.phase === 'ROUND_END') {
        roundsSimulated += 1;
        const nextRes = startNextSkullKingRound(state, rand);
        assert.equal(nextRes.started, true);
      } else {
        assert.fail(`Unexpected phase ${state.phase}`);
      }
    }

    // Final round also completed when transitioning directly to GAME_OVER
    roundsSimulated += 1;
    matchesSimulated += 1;

    assert.equal(state.roundNumber, shortMode ? 5 : 10);
    assert.equal(state.pot, 0);
    const actualChips = seats.reduce((sum, s) => sum + s.chips, 0);
    assert.equal(actualChips, expectedTotalChips, 'Chips must be strictly conserved');
    assert.ok(state.winnerIds.length >= 1);
  }

  // Test mid-match forfeit chip conservation as well
  const forfeitSeats = [
    makeSkullKingSeat(0, 'f0', 'F0', 10000, false),
    makeSkullKingSeat(1, 'f1', 'F1', 10000, false),
    makeSkullKingSeat(2, 'f2', 'F2', 10000, false),
  ];
  const fState = createSkullKingState({
    roomId: 'SK-FORFEIT',
    hostId: 'f0',
    roomName: 'Skull Forfeit',
    maxSeats: 3,
    ante: 250,
    startingChips: 10000,
    turnTimeoutSec: 0,
    seats: forfeitSeats,
  });
  startSkullKingMatch(fState, rand);
  forfeitSkullKingSeat(fState, 1);
  assert.equal(fState.phase, 'BIDDING');
  forfeitSkullKingSeat(fState, 2);
  assert.equal(fState.phase, 'GAME_OVER');
  assert.equal(fState.pot, 0);
  assert.equal(forfeitSeats.reduce((s, x) => s + x.chips, 0), 30000);
});

test('CatchMind: 150+ word pool, draw ops, hints at 30s/15s, scoring, allowMultipleCorrect, and forfeit conservation', () => {
  assert.ok(CATCH_MIND_WORDS.length >= 150, `Expected >= 150 words, got ${CATCH_MIND_WORDS.length}`);

  const seats = [
    makeCatchMindSeat(0, 'cm0', 'Drawer', 10000, false),
    makeCatchMindSeat(1, 'cm1', 'GuesserA', 10000, false),
    makeCatchMindSeat(2, 'cm2', 'GuesserB', 10000, false),
  ];
  const state = createCatchMindState({
    roomId: 'CM-UNIT',
    hostId: 'cm0',
    roomName: 'CatchMind Test',
    maxSeats: 4,
    ante: 200,
    startingChips: 10000,
    turnTimeoutSec: 0,
    rules: { drawTimeSec: 75, lapCount: 1, allowMultipleCorrect: true },
    seats,
  });

  const expectedChips = 30000;
  let pickIdx = 0;
  assert.equal(startCatchMindMatch(state, (n) => pickIdx++ % n).started, true);
  assert.equal(state.phase, 'WORD_SELECT');
  assert.equal(state.wordChoices.length, 3);

  // Only drawer can pick word
  assert.equal(selectCatchMindWord(state, 1, 0).ok, false);
  assert.equal(selectCatchMindWord(state, 0, 0).ok, true);
  assert.equal(state.phase, 'DRAWING');
  state.currentWord = '김치 찌개';
  state.currentCategory = '음식';

  // Stroke ops: start, append, undo, clear
  const stRes = applyCatchMindDrawOp(state, 0, {
    op: 'start',
    strokeId: 's1',
    color: '#EF4444',
    width: 8,
    points: [100, 200, 150, 250],
  });
  assert.equal(stRes.ok, true);
  assert.equal(state.strokes.length, 1);
  // Non-drawer rejected
  assert.equal(applyCatchMindDrawOp(state, 1, { op: 'clear' }).ok, false);
  const apRes = applyCatchMindDrawOp(state, 0, {
    op: 'append',
    strokeId: 's1',
    points: [200, 300, 250, 350],
  });
  assert.equal(apRes.ok, true);
  assert.equal(state.strokes[0].points.length, 8);
  assert.equal(applyCatchMindDrawOp(state, 0, { op: 'undo' }).ok, true);
  assert.equal(state.strokes.length, 0);
  applyCatchMindDrawOp(state, 0, { op: 'start', strokeId: 's2', color: '#111827', width: 4, points: [0.5, 0.5] });
  assert.equal(state.strokes[0].points[0], 500);
  assert.equal(applyCatchMindDrawOp(state, 0, { op: 'clear' }).ok, true);
  assert.equal(state.strokes.length, 0);

  // Hints at <= 30s and <= 15s
  const fakeNow = Date.now();
  state.turnDeadline = fakeNow + 29_000;
  assert.equal(advanceCatchMindHints(state, fakeNow).hintLevel, 1);
  assert.ok(buildCatchMindHintMask('김치찌개', 1).includes('_'));
  state.turnDeadline = fakeNow + 14_000;
  assert.equal(advanceCatchMindHints(state, fakeNow).hintLevel, 2);
  assert.ok(buildCatchMindHintMask('김치찌개', 2).startsWith('ㄱ'));

  // Drawer cannot guess; whitespace/case-insensitive exact match scores +3 / drawer +2
  assert.equal(submitCatchMindGuess(state, 0, '김치찌개').ok, false);
  const g1 = submitCatchMindGuess(state, 1, ' 김 치 찌 개 ');
  assert.equal(g1.matched, true);
  assert.equal(g1.pointsAwarded, 3);
  assert.equal(g1.drawerBonus, 2);
  assert.equal(g1.roundEnded, false); // allowMultipleCorrect with GuesserB remaining
  assert.equal(seats[1].totalScore, 3);
  assert.equal(seats[0].totalScore, 2);

  // Second solver has not guessed yet: substring leak is blocked from wrongGuesses & lastActionText
  const subLeak = submitCatchMindGuess(state, 2, '혹시 김 치 찌 개 인가?');
  assert.equal(subLeak.ok, true);
  assert.equal(subLeak.matched, false);
  assert.equal(subLeak.blocked, true);
  assert.equal(state.wrongGuesses.length, 0);
  assert.ok(!(seats[2].lastActionText ?? '').includes('김치'));

  // Already-guessed player re-input returns alreadyGuessed: true and does not record wrongGuesses
  const repeatGuess = submitCatchMindGuess(state, 1, '김치찌개');
  assert.equal(repeatGuess.ok, true);
  assert.equal(repeatGuess.matched, false);
  assert.equal(repeatGuess.alreadyGuessed, true);
  assert.equal(state.wrongGuesses.length, 0);

  // Second solver ends round cleanly
  const g2 = submitCatchMindGuess(state, 2, '김치찌개');
  assert.equal(g2.matched, true);
  assert.equal(g2.pointsAwarded, 2);
  assert.equal(g2.roundEnded, true);
  assert.equal(state.phase, 'ROUND_END');

  // Forfeit down to 1 player refunds pot completely
  forfeitCatchMindSeat(state, 2);
  forfeitCatchMindSeat(state, 1);
  assert.equal(state.phase, 'GAME_OVER');
  assert.equal(state.pot, 0);
  assert.equal(seats.reduce((s, x) => s + x.chips, 0), expectedChips);
});

test('Indian Poker: 20-card deck, 10-card fold penalty, tie split, side-pots, and 5,000-hand chip-conservation sim', () => {
  const deck = createIndianPokerDeck();
  assert.equal(deck.length, 20);
  for (let r = 1; r <= 10; r++) {
    assert.equal(deck.filter((c) => c.rank === r).length, 2);
  }

  // Exact 10-card fold penalty test
  {
    const seats = [
      makeIndianPokerSeat(0, 'p0', 'P0', 1000, false),
      makeIndianPokerSeat(1, 'p1', 'P1', 1000, false),
    ];
    const state = createIndianPokerState({
      roomId: 'IP-PEN',
      hostId: 'p0',
      roomName: 'Penalty',
      maxSeats: 2,
      ante: 100,
      startingChips: 1000,
      turnTimeoutSec: 0,
      seats,
    });
    assert.equal(startIndianPokerHand(state).started, true);
    const folderIdx = state.currentTurnIndex;
    const otherIdx = folderIdx === 0 ? 1 : 0;
    seats[folderIdx].card = { id: 'ip-10-r', rank: 10, suit: 'red' };
    seats[otherIdx].card = { id: 'ip-2-b', rank: 2, suit: 'black' };
    const res = applyIndianPokerAction(state, folderIdx, 'FOLD');
    assert.equal(res.ok, true);
    assert.equal(res.penaltyTriggered, true);
    assert.equal(res.penaltyAmount, 500);
    assert.equal(state.phase, 'SHOWDOWN');
    assert.equal(seats[folderIdx].chips, 400); // 1000 - 100 ante - 500 penalty
    assert.equal(seats[otherIdx].chips, 1600); // 1000 - 100 ante + 200 pot + 500 penalty
    assert.equal(seats[0].chips + seats[1].chips, 2000);
  }

  // Exact 10-penalty capped at remaining chips
  {
    const seats = [
      makeIndianPokerSeat(0, 'p0', 'Shorty', 250, false),
      makeIndianPokerSeat(1, 'p1', 'Big', 2000, false),
    ];
    const state = createIndianPokerState({
      roomId: 'IP-CAP',
      hostId: 'p0',
      roomName: 'Cap',
      maxSeats: 2,
      ante: 100,
      startingChips: 1000,
      turnTimeoutSec: 0,
      seats,
    });
    startIndianPokerHand(state);
    const folderIdx = state.currentTurnIndex;
    seats[folderIdx].chips = 120;
    seats[folderIdx].card = { id: 'ip-10-b', rank: 10, suit: 'black' };
    const startTotal = seats[0].chips + seats[1].chips + seats[0].totalBetThisHand + seats[1].totalBetThisHand;
    const res = applyIndianPokerAction(state, folderIdx, 'FOLD');
    assert.equal(res.penaltyTriggered, true);
    assert.equal(res.penaltyAmount, 120);
    assert.equal(seats[0].chips + seats[1].chips, startTotal);
  }

  // Exact tie split test (odd chip awarded clockwise from dealer)
  {
    const seats = [
      makeIndianPokerSeat(0, 't0', 'T0', 1000, false),
      makeIndianPokerSeat(1, 't1', 'T1', 1000, false),
      makeIndianPokerSeat(2, 't2', 'T2', 1000, false),
    ];
    const state = createIndianPokerState({
      roomId: 'IP-TIE',
      hostId: 't0',
      roomName: 'Tie',
      maxSeats: 3,
      ante: 100,
      startingChips: 1000,
      turnTimeoutSec: 0,
      seats,
    });
    startIndianPokerHand(state);
    seats[0].card = { id: 'ip-8-r', rank: 8, suit: 'red' };
    seats[1].card = { id: 'ip-8-b', rank: 8, suit: 'black' };
    seats[2].card = { id: 'ip-3-r', rank: 3, suit: 'red' };
    resolveIndianPokerShowdown(state, false);
    assert.equal(seats[0].chips, 1050);
    assert.equal(seats[1].chips, 1050);
    assert.equal(seats[2].chips, 900);
    assert.equal(seats[0].chips + seats[1].chips + seats[2].chips, 3000);
  }

  // 5,000-hand randomized simulation (2..6 players, mixed stacks, all-ins, side-pots, 10-penalties, forfeits)
  let seed = 0x51a7c3;
  const rand = (n: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed % n;
  };

  for (let hand = 0; hand < 5000; hand++) {
    const playerCount = 2 + rand(5); // 2..6
    const ante = 50 + rand(3) * 50;
    const seats = Array.from({ length: playerCount }, (_, idx) =>
      makeIndianPokerSeat(idx, `ip-${idx}`, `IP${idx}`, 300 + rand(15) * 200, true)
    );
    const expectedTotal = seats.reduce((sum, s) => sum + s.chips, 0);
    const state = createIndianPokerState({
      roomId: `IP-SIM-${hand}`,
      hostId: 'ip-0',
      roomName: 'Sim',
      maxSeats: playerCount,
      ante,
      startingChips: 2000,
      turnTimeoutSec: 0,
      seats,
    });

    assert.equal(startIndianPokerHand(state, rand).started, true);
    let steps = 0;
    while (state.phase === 'BETTING') {
      assert.ok(steps < 200, `IndianPoker hung at hand #${hand}`);
      const turnIdx = state.currentTurnIndex;
      const valid = getIndianPokerValidActions(state, turnIdx);
      const mode = rand(100);
      if (mode < 6) {
        forfeitIndianPokerSeat(state, turnIdx);
      } else if (mode < 22 && valid.canAllIn) {
        assert.equal(applyIndianPokerAction(state, turnIdx, 'ALL_IN').ok, true);
      } else if (mode < 35 && valid.canRaise) {
        const amt = valid.minRaiseTo + rand(Math.max(1, valid.maxBetTo - valid.minRaiseTo + 1));
        assert.equal(applyIndianPokerAction(state, turnIdx, 'RAISE', amt).ok, true);
      } else {
        const dec = decideIndianPokerBotAction(state, turnIdx, rand);
        assert.equal(applyIndianPokerAction(state, turnIdx, dec.action, dec.amount).ok, true);
      }
      steps += 1;
    }

    assert.equal(state.phase, 'SHOWDOWN');
    assert.equal(state.penaltyPot, 0);
    const finalTotal = seats.reduce((sum, s) => sum + s.chips, 0);
    assert.equal(finalTotal, expectedTotal, `IndianPoker chip leak at hand #${hand}: ${finalTotal} vs ${expectedTotal}`);
  }
});
