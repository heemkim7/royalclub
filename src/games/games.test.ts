import assert from 'node:assert/strict';
import test from 'node:test';
import {
  chooseGostopFloorCard,
  decideGostopBotMove,
  evaluateGostopScore,
  forfeitGostopSeat,
  GOSTOP_BOMB_PASS_CARD_ID,
  playGostopCard,
  startGostopHand,
  submitGostopDecision,
} from './gostop.ts';
import type { GostopCaptured, GostopSeat, GostopState } from './gostop.ts';
import { createHwatuDeck, createSeotdaDeck } from './hwatuDeck.ts';
import {
  applySeotdaAction,
  decideSeotdaBotAction,
  evaluateSeotdaPair,
  forfeitSeotdaSeat,
  pickBestSeotdaPairFrom3,
  resolveSeotdaComparison,
  startSeotdaHand,
  submitSeotdaPick2,
} from './seotda.ts';
import type { SeotdaSeat, SeotdaState } from './seotda.ts';
import {
  applySevenPokerAction,
  autoPickSevenChoice,
  decideSevenBotAction,
  findOpenBossSeat,
  forfeitSevenPokerSeat,
  startSevenPokerHand,
  submitSevenPokerChoice,
} from './sevenPoker.ts';
import type { SevenPokerSeat, SevenPokerState } from './sevenPoker.ts';
import {
  callLiarsChallenge,
  callLiarsSpotOn,
  countMatchingDiceInPool,
  decideLiarsBotMove,
  forfeitLiarsSeat,
  isValidLiarsBid,
  placeLiarsBid,
  startLiarsMatch,
  startNextLiarsRound,
} from './liarsDice.ts';
import type { LiarsDiceSeat, LiarsDiceState } from './liarsDice.ts';
import {
  decideYachtBotAction,
  evaluateYachtCategory,
  forfeitYachtSeat,
  rollYachtDice,
  selectYachtCategory,
  startYachtMatch,
  toggleYachtHold,
} from './yachtDice.ts';
import type { YachtSeat, YachtState } from './yachtDice.ts';
import {
  decidePresidentBotMove,
  forfeitPresidentSeat,
  passPresidentTurn,
  playPresidentCards,
  startPresidentRound,
  validatePresidentSelection,
} from './president.ts';
import {
  createLexioDeck,
  decideLexioBotMove,
  evaluateLexioCombo,
  forfeitLexioSeat,
  getLexioMaxNumberForPlayers,
  passLexioTurn,
  playLexioTiles,
  startLexioRound,
  validateLexioSelection,
} from './lexio.ts';
import type { LexioSeat, LexioState, LexioTile } from './lexio.ts';
import type { PresidentSeat, PresidentState } from './president.ts';
import { makeLiarsSeat, makePresidentSeat, makeYachtSeat } from './serverAdapters.ts';

function makeSevenState(playerCount = 5, chips = 10000): SevenPokerState {
  const seats: (SevenPokerSeat | null)[] = Array.from({ length: 5 }, (_, idx) =>
    idx < playerCount
      ? {
          seatIndex: idx,
          playerId: `p${idx}`,
          name: `플레이어${idx}`,
          chips,
          isBot: true,
          connected: true,
          cards: [],
          choiceDone: false,
          folded: false,
          allIn: false,
          betThisRound: 0,
          totalBetThisHand: 0,
          needsToAct: false,
          actedEpoch: 0,
          lastAction: null,
          lastActionAmount: 0,
        }
      : null
  );
  return {
    roomId: 'TEST7',
    hostId: 'p0',
    roomName: '7포커 테스트',
    maxSeats: 5,
    ante: 100,
    startingChips: chips,
    turnTimeoutSec: 0,
    handNumber: 0,
    phase: 'WAITING',
    paused: false,
    deck: [],
    seats,
    bossIndex: -1,
    currentTurnIndex: -1,
    turnDeadline: null,
    currentBet: 0,
    minRaiseIncrement: 100,
    fullRaiseEpoch: 0,
    pots: [],
    winners: [],
    wonByFold: false,
    actionSeq: 0,
    lastActionEvent: null,
    handLogs: [],
  };
}

function makeSeotdaState(variant: 'seotda_2' | 'seotda_3', playerCount = 5, chips = 10000): SeotdaState {
  const seats: (SeotdaSeat | null)[] = Array.from({ length: 6 }, (_, idx) =>
    idx < playerCount
      ? {
          seatIndex: idx,
          playerId: `s${idx}`,
          name: `섯다${idx}`,
          chips,
          isBot: true,
          connected: true,
          cards: [],
          chosenIndices: null,
          folded: false,
          allIn: false,
          betThisRound: 0,
          totalBetThisHand: 0,
          needsToAct: false,
          actedEpoch: 0,
          lastAction: null,
          lastActionAmount: 0,
        }
      : null
  );
  return {
    variant,
    roomId: 'TESTS',
    hostId: 's0',
    roomName: '섯다 테스트',
    maxSeats: variant === 'seotda_3' ? 5 : 6,
    ante: 100,
    startingChips: chips,
    turnTimeoutSec: 0,
    handNumber: 0,
    phase: 'WAITING',
    paused: false,
    deck: [],
    seats: seats.slice(0, variant === 'seotda_3' ? 5 : 6),
    dealerIndex: -1,
    currentTurnIndex: -1,
    turnDeadline: null,
    currentBet: 0,
    minRaiseIncrement: 100,
    fullRaiseEpoch: 0,
    pots: [],
    winners: [],
    wonByFold: false,
    isRematch: false,
    rematchReasonKo: null,
    actionSeq: 0,
    lastActionEvent: null,
    handLogs: [],
  };
}

function makeGostopState(playerCount: 2 | 3, chips = 10000): GostopState {
  const seats: (GostopSeat | null)[] = Array.from({ length: playerCount }, (_, idx) => ({
    seatIndex: idx,
    playerId: `g${idx}`,
    name: `고스톱${idx}`,
    chips,
    isBot: true,
    connected: true,
    inRound: false,
    hand: [],
    captured: { gwang: [], animal: [], ribbon: [], pi: [] },
    goCount: 0,
    lastGoScore: 0,
    shakeCount: 0,
    bbukCount: 0,
    score: evaluateGostopScore({ gwang: [], animal: [], ribbon: [], pi: [] }),
  }));
  return {
    roomId: 'TESTG',
    hostId: 'g0',
    roomName: '고스톱 테스트',
    maxSeats: playerCount,
    pointValue: 100,
    startingChips: chips,
    handNumber: 0,
    phase: 'WAITING',
    paused: false,
    deck: [],
    floor: [],
    seats,
    turnSeatIndex: -1,
    pending: null,
    lastEventBanner: null,
    roundResult: null,
    actionSeq: 0,
    lastSoundEvent: null,
    handLogs: [],
  };
}

test('Hwatu & Seotda decks have unique valid cards', () => {
  const hwatu = createHwatuDeck();
  assert.equal(hwatu.length, 48);
  assert.equal(new Set(hwatu.map((c) => c.id)).size, 48);

  const seotda = createSeotdaDeck();
  assert.equal(seotda.length, 20);
  assert.equal(new Set(seotda.map((c) => c.id)).size, 20);
});

test('Seotda rankings, 암행어사, 땡잡이, 구사 rematch, and 3-card best pair', () => {
  const deck = createSeotdaDeck();
  const byId = (id: string) => deck.find((c) => c.id === id)!;

  assert.equal(evaluateSeotdaPair(byId('03-0'), byId('08-0')).nameKo, '38광땡');
  assert.equal(evaluateSeotdaPair(byId('01-0'), byId('08-0')).nameKo, '18광땡');
  assert.equal(evaluateSeotdaPair(byId('10-0'), byId('10-1')).nameKo, '장땡');
  assert.equal(evaluateSeotdaPair(byId('01-0'), byId('02-0')).nameKo, '알리');
  assert.equal(evaluateSeotdaPair(byId('04-0'), byId('06-0')).nameKo, '세륙');

  // 암행어사 beats 13/18광땡
  const amhaeng = resolveSeotdaComparison([
    { playerId: 'a', pair: [byId('01-0'), byId('08-0')] },
    { playerId: 'b', pair: [byId('04-0'), byId('07-0')] },
  ]);
  assert.equal(amhaeng.isRematch, false);
  assert.deepEqual(amhaeng.winnerIds, ['b']);

  // 땡잡이 beats 1~9땡
  const ddangKiller = resolveSeotdaComparison([
    { playerId: 'a', pair: [byId('08-0'), byId('08-1')] },
    { playerId: 'b', pair: [byId('03-0'), byId('07-1')] },
  ]);
  assert.equal(ddangKiller.isRematch, false);
  assert.deepEqual(ddangKiller.winnerIds, ['b']);

  // 일반 구사 rematch against < 알리
  const gusaRematch = resolveSeotdaComparison([
    { playerId: 'a', pair: [byId('04-1'), byId('09-1')] },
    { playerId: 'b', pair: [byId('02-0'), byId('07-0')] }, // 갑오
  ]);
  assert.equal(gusaRematch.isRematch, true);

  // 멍텅구리 구사 beats 장땡? No, loses to 장땡, rematches against 9땡
  const meongVs9Ddang = resolveSeotdaComparison([
    { playerId: 'a', pair: [byId('04-0'), byId('09-0')] },
    { playerId: 'b', pair: [byId('09-0'), byId('09-1')] },
  ]);
  assert.equal(meongVs9Ddang.isRematch, true);

  const meongVsJangDdang = resolveSeotdaComparison([
    { playerId: 'a', pair: [byId('04-0'), byId('09-0')] },
    { playerId: 'b', pair: [byId('10-0'), byId('10-1')] },
  ]);
  assert.equal(meongVsJangDdang.isRematch, false);
  assert.deepEqual(meongVsJangDdang.winnerIds, ['b']);

  // 3-card best pair selection
  const pick3 = pickBestSeotdaPairFrom3([byId('03-0'), byId('05-0'), byId('08-0')]);
  assert.equal(pick3.evalResult.nameKo, '38광땡');
  assert.deepEqual(pick3.indices, [0, 2]);
});

test('Seotda 2-card & 3-card 30-hand AI stress simulation conserves chips and never stalls', () => {
  for (const variant of ['seotda_2', 'seotda_3'] as const) {
    const state = makeSeotdaState(variant, 5, 10000);
    const totalChips = 50000;

    for (let hand = 0; hand < 35; hand++) {
      for (const s of state.seats) {
        if (s && s.chips <= 0) s.chips = 10000;
      }
      const expectedTotal = state.seats.reduce((acc, s) => acc + (s?.chips ?? 0), 0);
      const started = startSeotdaHand(state);
      assert.equal(started, true);

      let safety = 0;
      while (state.phase !== 'SHOWDOWN' || state.isRematch) {
        if (state.phase === 'SHOWDOWN' && state.isRematch) {
          startSeotdaHand(state, true);
          continue;
        }
        if (state.phase === 'PICK_2') {
          for (const s of state.seats) {
            if (s && !s.folded && !s.chosenIndices) {
              const res = submitSeotdaPick2(state, s.seatIndex, [0, 1]);
              assert.equal(res.ok, true);
            }
          }
          continue;
        }
        assert.ok(state.currentTurnIndex >= 0, `Invalid turn index in ${variant} phase ${state.phase}`);
        const dec = decideSeotdaBotAction(state, state.currentTurnIndex);
        const res = applySeotdaAction(state, state.currentTurnIndex, dec.action, dec.raiseTo);
        assert.equal(res.ok, true, res.error);
        safety++;
        assert.ok(safety < 250, `${variant} infinite loop detected`);
      }

      const endTotal = state.seats.reduce((acc, s) => acc + (s?.chips ?? 0), 0);
      assert.equal(endTotal, expectedTotal, `Chip conservation failed in ${variant}`);
      assert.ok(state.winners.length >= 1 || state.wonByFold);
    }
    assert.ok(totalChips > 0);
  }
});

test('Seven Poker choice, open boss, all-in runout, and 30-hand AI stress simulation', () => {
  const state = makeSevenState(5, 10000);

  for (let hand = 0; hand < 35; hand++) {
    for (const s of state.seats) {
      if (s && s.chips <= 0) s.chips = 10000;
    }
    const expectedTotal = state.seats.reduce((acc, s) => acc + (s?.chips ?? 0), 0);
    assert.equal(startSevenPokerHand(state), true);
    assert.equal(state.phase, 'CHOICE');

    for (const s of state.seats) {
      if (s && !s.folded) {
        assert.equal(s.cards.length, 4);
        const pick = autoPickSevenChoice(s);
        const r = submitSevenPokerChoice(state, s.seatIndex, pick.discardIndex, pick.openIndex);
        assert.equal(r.ok, true, r.error);
      }
    }

    assert.equal(state.phase, 'BET_3');
    assert.equal(state.bossIndex, findOpenBossSeat(state.seats));

    let safety = 0;
    while (state.phase !== 'SHOWDOWN') {
      assert.ok(state.currentTurnIndex >= 0, `Stuck in SevenPoker phase ${state.phase}`);
      const dec = decideSevenBotAction(state, state.currentTurnIndex);
      const res = applySevenPokerAction(state, state.currentTurnIndex, dec.action, dec.raiseTo);
      assert.equal(res.ok, true, res.error);
      safety++;
      assert.ok(safety < 300, 'SevenPoker infinite loop detected');
    }

    const endTotal = state.seats.reduce((acc, s) => acc + (s?.chips ?? 0), 0);
    assert.equal(endTotal, expectedTotal, 'SevenPoker chip conservation failed');
    assert.ok(state.winners.length >= 1);
  }
});

test('Seven Poker all-in on BET_3 automatically runs out to SHOWDOWN', () => {
  const state = makeSevenState(2, 500);
  startSevenPokerHand(state);
  submitSevenPokerChoice(state, 0, 0, 1);
  submitSevenPokerChoice(state, 1, 0, 1);
  assert.equal(state.phase, 'BET_3');

  const first = state.currentTurnIndex;
  const second = first === 0 ? 1 : 0;
  applySevenPokerAction(state, first, 'ALL_IN');
  applySevenPokerAction(state, second, 'CALL');
  assert.equal(state.phase, 'SHOWDOWN');
  assert.equal(state.seats[0]!.cards.length, 7);
  assert.equal(state.seats[1]!.cards.length, 7);
  assert.equal(state.seats[0]!.chips + state.seats[1]!.chips, 1000);
});

test('Go-Stop scoring rules: 3광/비광/5광, 고도리, 홍단/청단/초단, 국화9열 쌍피 optimization', () => {
  const deck = createHwatuDeck();
  const byId = (id: string) => deck.find((c) => c.id === id)!;

  // 3 Gwang without Bikwang = 3 pts
  const g3: GostopCaptured = {
    gwang: [byId('01-0'), byId('03-0'), byId('08-0')],
    animal: [],
    ribbon: [],
    pi: [],
  };
  assert.equal(evaluateGostopScore(g3).gwangScore, 3);

  // 3 Gwang with Bikwang = 2 pts
  const g3bi: GostopCaptured = {
    gwang: [byId('01-0'), byId('03-0'), byId('12-0')],
    animal: [],
    ribbon: [],
    pi: [],
  };
  assert.equal(evaluateGostopScore(g3bi).gwangScore, 2);

  // Godori + Hongdan + Cheongdan + Chodan
  const combos: GostopCaptured = {
    gwang: [],
    animal: [byId('02-0'), byId('04-0'), byId('08-1')],
    ribbon: [
      byId('01-1'),
      byId('02-1'),
      byId('03-1'), // 홍단 (3)
      byId('06-1'),
      byId('09-1'),
      byId('10-1'), // 청단 (3)
    ],
    pi: [],
  };
  const sc = evaluateGostopScore(combos);
  assert.equal(sc.hasGodori, true);
  assert.equal(sc.hasHongdan, true);
  assert.equal(sc.hasCheongdan, true);
  assert.equal(sc.animalScore, 5);
  assert.equal(sc.ribbonScore, 8); // 2 extra (6-4) + 3 + 3

  // Sep 9 chrysanthemum auto-used as ssangpi when it yields higher points
  const sep9: GostopCaptured = {
    gwang: [],
    animal: [byId('09-0')],
    ribbon: [],
    pi: Array.from({ length: 8 }, (_, idx) => ({
      id: `pi-${idx}`,
      month: 1,
      slot: 2,
      kind: 'pi' as const,
      titleKo: '피',
    })),
  };
  const sepEval = evaluateGostopScore(sep9);
  assert.equal(sepEval.sept9AsSsangpi, true);
  assert.equal(sepEval.piCount, 10);
  assert.equal(sepEval.piScore, 1);
});

test('Go-Stop 2-player Matgo & 3-player Go-Stop 25-round AI simulations complete cleanly', () => {
  for (const playerCount of [2, 3] as const) {
    const state = makeGostopState(playerCount, 20000);
    for (let round = 0; round < 25; round++) {
      for (const s of state.seats) {
        if (s && s.chips <= 0) s.chips = 20000;
      }
      const expectedTotal = state.seats.reduce((acc, s) => acc + (s?.chips ?? 0), 0);
      assert.equal(startGostopHand(state), true);

      let safety = 0;
      while (state.phase !== 'ROUND_END') {
        assert.ok(state.turnSeatIndex >= 0, 'Go-Stop turnSeatIndex invalid');
        decideGostopBotMove(state, state.turnSeatIndex);
        safety++;
        assert.ok(safety < 120, 'Go-Stop infinite loop detected');
      }

      const endTotal = state.seats.reduce((acc, s) => acc + (s?.chips ?? 0), 0);
      assert.equal(endTotal, expectedTotal, `Go-Stop ${playerCount}p chip conservation failed`);
      assert.ok(state.roundResult !== null);

      // Verify card conservation across hands + floor + deck + captured
      const totalCards =
        state.deck.length +
        state.floor.length +
        state.seats.reduce(
          (sum, s) =>
            sum +
            (s
              ? s.hand.length +
                s.captured.gwang.length +
                s.captured.animal.length +
                s.captured.ribbon.length +
                s.captured.pi.length
              : 0),
          0
        );
      assert.equal(totalCards, 48, 'All 48 Hwatu cards must be accounted for');
    }
  }
});

test('Go-Stop emits distinct match vs floor-toss sound events for hand plays and deck flips', () => {
  const deck = createHwatuDeck();
  const byId = (id: string) => deck.find((c) => c.id === id)!;

  // Case 1: Hand misses floor (toss), deck flip misses floor (toss)
  const gMiss = makeGostopState(2, 10000);
  gMiss.phase = 'PLAY_HAND';
  gMiss.turnSeatIndex = 0;
  gMiss.seats[0]!.inRound = true;
  gMiss.seats[1]!.inRound = true;
  gMiss.seats[0]!.hand = [byId('01-0'), byId('02-0')];
  gMiss.seats[1]!.hand = [byId('03-0'), byId('04-0')];
  gMiss.floor = [byId('05-0'), byId('06-0')];
  gMiss.deck = [byId('07-0')]; // deck.pop() draws 07-0 (misses floor)
  assert.equal(playGostopCard(gMiss, 0, '01-0').ok, true);
  assert.deepEqual(gMiss.lastSoundEvent, {
    seq: 1,
    seatIndex: 0,
    handSound: 'toss',
    flipSound: 'toss',
  });

  // Case 2: Hand misses floor (toss), deck flip matches played card -> 쪽! (flipSound = 'match')
  const gJjok = makeGostopState(2, 10000);
  gJjok.phase = 'PLAY_HAND';
  gJjok.turnSeatIndex = 0;
  gJjok.seats[0]!.inRound = true;
  gJjok.seats[1]!.inRound = true;
  gJjok.seats[0]!.hand = [byId('01-0'), byId('02-0')];
  gJjok.seats[1]!.hand = [byId('03-0'), byId('04-0')];
  gJjok.floor = [byId('05-0'), byId('06-0')];
  gJjok.deck = [byId('01-1')]; // matches 01-0 played onto floor!
  assert.equal(playGostopCard(gJjok, 0, '01-0').ok, true);
  assert.deepEqual(gJjok.lastSoundEvent, {
    seq: 1,
    seatIndex: 0,
    handSound: 'toss',
    flipSound: 'match',
  });

  // Case 3: Hand hits floor (match), deck flip misses floor (toss)
  const gHit = makeGostopState(2, 10000);
  gHit.phase = 'PLAY_HAND';
  gHit.turnSeatIndex = 0;
  gHit.seats[0]!.inRound = true;
  gHit.seats[1]!.inRound = true;
  gHit.seats[0]!.hand = [byId('05-1'), byId('02-0')];
  gHit.seats[1]!.hand = [byId('03-0'), byId('04-0')];
  gHit.floor = [byId('05-0'), byId('06-0')];
  gHit.deck = [byId('07-0')];
  assert.equal(playGostopCard(gHit, 0, '05-1').ok, true);
  assert.deepEqual(gHit.lastSoundEvent, {
    seq: 1,
    seatIndex: 0,
    handSound: 'match',
    flipSound: 'toss',
  });
});

test('Mid-hand forfeit helpers cleanly finish or advance turns across all games', () => {
  const seven = makeSevenState(3, 5000);
  startSevenPokerHand(seven);
  forfeitSevenPokerSeat(seven, 0);
  assert.equal(seven.seats[0]!.folded, true);
  submitSevenPokerChoice(seven, 1, 0, 1);
  submitSevenPokerChoice(seven, 2, 0, 1);
  assert.equal(seven.phase, 'BET_3');

  const seotda = makeSeotdaState('seotda_2', 3, 5000);
  startSeotdaHand(seotda);
  const turnIdx = seotda.currentTurnIndex;
  forfeitSeotdaSeat(seotda, turnIdx);
  assert.notEqual(seotda.currentTurnIndex, turnIdx);

  const gostop = makeGostopState(3, 10000);
  startGostopHand(gostop);
  const gTurn = gostop.turnSeatIndex;
  forfeitGostopSeat(gostop, gTurn);
  assert.notEqual(gostop.turnSeatIndex, gTurn);

  // Manual playGostopCard + chooseGostopFloorCard + submitGostopDecision smoke check
  const g2 = makeGostopState(2, 10000);
  startGostopHand(g2);
  const actor = g2.turnSeatIndex;
  const seat = g2.seats[actor]!;
  const res = playGostopCard(g2, actor, seat.hand[0].id);
  assert.equal(res.ok, true);
  if (g2.phase === 'CHOOSE_FLOOR_HAND' || g2.phase === 'CHOOSE_FLOOR_FLIP') {
    const ch = chooseGostopFloorCard(g2, actor, g2.pending!.floorChoices[0].id);
    assert.equal(ch.ok, true);
  }
  if (g2.phase === 'GO_STOP_DECISION') {
    const dec = submitGostopDecision(g2, actor, 'STOP');
    assert.equal(dec.ok, true);
  }
});

test('Seotda preserves lastActionEvent on closing BET_1 action even as BET_2 resets seat.lastAction', () => {
  const s = makeSeotdaState('seotda_2', 2, 5000);
  startSeotdaHand(s);
  const first = s.currentTurnIndex;
  assert.equal(applySeotdaAction(s, first, 'BET', 200).ok, true);
  const second = s.currentTurnIndex;
  assert.equal(applySeotdaAction(s, second, 'CALL').ok, true);
  assert.equal(s.phase, 'BET_2');
  assert.ok(s.lastActionEvent !== null);
  assert.equal(s.lastActionEvent.action, 'CALL');
  assert.equal(s.lastActionEvent.seatIndex, second);
});

test('Liar’s Dice rules, wild 1s, bidding, challenge reveal, and 15-match 5-bot AI simulation', () => {
  assert.equal(countMatchingDiceInPool([1, 2, 4, 4, 1, 6], 4), 4);
  assert.equal(countMatchingDiceInPool([1, 2, 4, 4, 1, 6], 1), 2);
  assert.equal(isValidLiarsBid(null, 3, 4, 25), true);
  assert.equal(
    isValidLiarsBid({ seatIndex: 0, playerId: 'p0', playerName: 'A', quantity: 3, face: 4 }, 3, 5, 25),
    true
  );
  assert.equal(
    isValidLiarsBid({ seatIndex: 0, playerId: 'p0', playerName: 'A', quantity: 3, face: 4 }, 3, 4, 25),
    false
  );
  assert.equal(
    isValidLiarsBid({ seatIndex: 0, playerId: 'p0', playerName: 'A', quantity: 3, face: 4 }, 4, 2, 25),
    true
  );

  const seats: (LiarsDiceSeat | null)[] = Array.from({ length: 5 }, (_, i) =>
    makeLiarsSeat(i, `l${i}`, `라이어${i}`, 10000, true)
  );
  const state: LiarsDiceState = {
    roomId: 'TESTL',
    hostId: 'l0',
    roomName: '거짓말 주사위 테스트',
    maxSeats: 5,
    ante: 200,
    startingChips: 10000,
    turnTimeoutSec: 0,
    matchNumber: 0,
    roundNumber: 0,
    phase: 'WAITING',
    paused: false,
    seats,
    pot: 0,
    starterIndex: 0,
    currentTurnIndex: -1,
    turnDeadline: null,
    currentBid: null,
    lastReveal: null,
    winnerSeatIndex: null,
    winnerPlayerId: null,
    winnerName: null,
    actionSeq: 0,
    lastSoundEvent: null,
    handLogs: [],
  };

  for (let m = 0; m < 15; m++) {
    for (const s of state.seats) {
      if (s && s.chips <= 0) s.chips = 10000;
    }
    const expectedTotal = state.seats.reduce((acc, s) => acc + (s?.chips ?? 0), 0);
    assert.equal(startLiarsMatch(state), true);

    let safety = 0;
    while (state.phase !== 'GAME_OVER') {
      if (state.phase === 'REVEAL') {
        assert.equal(startNextLiarsRound(state), true);
        continue;
      }
      assert.ok(state.currentTurnIndex >= 0);
      const move = decideLiarsBotMove(state, state.currentTurnIndex);
      if (move.type === 'bid') {
        const res = placeLiarsBid(state, state.currentTurnIndex, move.quantity, move.face);
        assert.equal(res.ok, true, res.error);
      } else {
        const res = callLiarsChallenge(state, state.currentTurnIndex);
        assert.equal(res.ok, true, res.error);
      }
      safety++;
      assert.ok(safety < 400, 'Liar’s Dice infinite loop detected');
    }

    const endTotal = state.seats.reduce((acc, s) => acc + (s?.chips ?? 0), 0);
    assert.equal(endTotal, expectedTotal, 'Liar’s Dice chip conservation failed');
    assert.ok(state.winnerPlayerId !== null);
  }

  // Test forfeit
  startLiarsMatch(state);
  const cur = state.currentTurnIndex;
  forfeitLiarsSeat(state, cur);
  assert.notEqual(state.currentTurnIndex, cur);
});

test('Yacht Dice scoring categories, upper bonus, and 10-match 5-bot 12-round simulation', () => {
  assert.equal(evaluateYachtCategory([6, 6, 6, 6, 6], 'yacht'), 50);
  assert.equal(evaluateYachtCategory([1, 2, 3, 4, 5], 'large_straight'), 30);
  assert.equal(evaluateYachtCategory([2, 3, 4, 5, 2], 'small_straight'), 15);
  assert.equal(evaluateYachtCategory([3, 3, 5, 5, 5], 'full_house'), 21);
  assert.equal(evaluateYachtCategory([4, 4, 4, 4, 2], 'four_kind'), 18);

  const seats: (YachtSeat | null)[] = Array.from({ length: 5 }, (_, i) =>
    makeYachtSeat(i, `y${i}`, `야추${i}`, 10000, true)
  );
  const state: YachtState = {
    roomId: 'TESTY',
    hostId: 'y0',
    roomName: '야추 테스트',
    maxSeats: 5,
    ante: 200,
    startingChips: 10000,
    turnTimeoutSec: 0,
    matchNumber: 0,
    roundNumber: 0,
    phase: 'WAITING',
    paused: false,
    seats,
    pot: 0,
    currentTurnIndex: -1,
    turnDeadline: null,
    dice: [],
    held: [false, false, false, false, false],
    rollsLeft: 0,
    rollsUsed: 0,
    winnerIds: [],
    winnerNames: [],
    actionSeq: 0,
    lastSoundEvent: null,
    handLogs: [],
  };

  for (let m = 0; m < 10; m++) {
    for (const s of state.seats) {
      if (s && s.chips <= 0) s.chips = 10000;
    }
    const expectedTotal = state.seats.reduce((acc, s) => acc + (s?.chips ?? 0), 0);
    assert.equal(startYachtMatch(state), true);

    // Smoke test toggleYachtHold
    assert.equal(toggleYachtHold(state, state.currentTurnIndex, 0).ok, true);
    assert.equal(toggleYachtHold(state, state.currentTurnIndex, 0).ok, true);

    let safety = 0;
    while (state.phase !== 'GAME_OVER') {
      assert.ok(state.currentTurnIndex >= 0);
      const dec = decideYachtBotAction(state, state.currentTurnIndex);
      if (dec.type === 'reroll') {
        state.held = dec.held;
        const r = rollYachtDice(state, state.currentTurnIndex);
        assert.equal(r.ok, true, r.error);
      } else {
        const r = selectYachtCategory(state, state.currentTurnIndex, dec.category);
        assert.equal(r.ok, true, r.error);
      }
      safety++;
      assert.ok(safety < 400, 'Yacht Dice infinite loop detected');
    }

    const endTotal = state.seats.reduce((acc, s) => acc + (s?.chips ?? 0), 0);
    assert.equal(endTotal, expectedTotal, 'Yacht Dice chip conservation failed');
    assert.ok(state.winnerIds.length >= 1);
    for (const s of state.seats) {
      assert.equal(s!.totals.filledCount, 12);
    }
  }

  startYachtMatch(state);
  const cur = state.currentTurnIndex;
  forfeitYachtSeat(state, cur);
  assert.notEqual(state.currentTurnIndex, cur);
});

test('Dalmuti/President 4-card Revolution, tax exchange, and 20-round 5-bot AI simulation', () => {
  const revCheck = validatePresidentSelection(
    [
      { id: '7-s', rank: 7, suit: 's' },
      { id: '7-h', rank: 7, suit: 'h' },
      { id: '7-d', rank: 7, suit: 'd' },
      { id: '7-c', rank: 7, suit: 'c' },
    ],
    null,
    false
  );
  assert.equal(revCheck.valid, true);
  assert.equal(revCheck.isRevolution, true);

  const seats: (PresidentSeat | null)[] = Array.from({ length: 5 }, (_, i) =>
    makePresidentSeat(i, `pr${i}`, `대통령${i}`, 10000, true)
  );
  const state: PresidentState = {
    roomId: 'TESTP',
    hostId: 'pr0',
    roomName: '대통령 테스트',
    maxSeats: 5,
    ante: 200,
    startingChips: 10000,
    turnTimeoutSec: 0,
    handNumber: 0,
    phase: 'WAITING',
    paused: false,
    seats,
    revolution: false,
    currentTrick: null,
    lastPlayedSeatIndex: -1,
    currentTurnIndex: -1,
    turnDeadline: null,
    finishCount: 0,
    lastEventBanner: null,
    actionSeq: 0,
    lastSoundEvent: null,
    handLogs: [],
  };

  for (let r = 0; r < 20; r++) {
    for (const s of state.seats) {
      if (s && s.chips <= 0) s.chips = 10000;
    }
    const expectedTotal = state.seats.reduce((acc, s) => acc + (s?.chips ?? 0), 0);
    assert.equal(startPresidentRound(state), true);

    let safety = 0;
    while (state.phase !== 'ROUND_END') {
      assert.ok(state.currentTurnIndex >= 0);
      const dec = decidePresidentBotMove(state, state.currentTurnIndex);
      if (dec.type === 'play') {
        const res = playPresidentCards(state, state.currentTurnIndex, dec.cardIds);
        assert.equal(res.ok, true, res.error);
      } else {
        const res = passPresidentTurn(state, state.currentTurnIndex);
        assert.equal(res.ok, true, res.error);
      }
      safety++;
      assert.ok(safety < 600, 'President infinite loop detected');
    }

    const endTotal = state.seats.reduce((acc, s) => acc + (s?.chips ?? 0), 0);
    assert.equal(endTotal, expectedTotal, 'President chip conservation failed');
    const titles = state.seats.map((s) => s!.title);
    assert.ok(titles.includes('대통령'));
    assert.ok(titles.includes('꼴찌'));
  }

  startPresidentRound(state);
  const cur = state.currentTurnIndex;
  forfeitPresidentSeat(state, cur);
  assert.notEqual(state.currentTurnIndex, cur);
});

test('Lexio official rules: deck scaling, suit/number power, special straights, cloud-3 opener, and 3/4/5p AI stress simulation', () => {
  // 1. Deck scaling
  assert.equal(getLexioMaxNumberForPlayers(3), 9);
  assert.equal(getLexioMaxNumberForPlayers(4), 13);
  assert.equal(getLexioMaxNumberForPlayers(5), 15);
  assert.equal(createLexioDeck(3).deck.length, 36);
  assert.equal(createLexioDeck(4).deck.length, 52);
  assert.equal(createLexioDeck(5).deck.length, 60);

  const t = (number: number, suit: LexioTile['suit'], idx = 0): LexioTile => ({
    id: `${suit}-${number}-${idx}`,
    number,
    suit,
  });

  // 2. Single suit tie-break: cloud < star < moon < sun
  const sCloud = evaluateLexioCombo([t(13, 'cloud')]);
  const sStar = evaluateLexioCombo([t(13, 'star')]);
  const sMoon = evaluateLexioCombo([t(13, 'moon')]);
  const sSun = evaluateLexioCombo([t(13, 'sun')]);
  assert.ok(sCloud.valid && sStar.valid && sMoon.valid && sSun.valid);
  assert.ok(sCloud.secondaryPower < sStar.secondaryPower);
  assert.ok(sStar.secondaryPower < sMoon.secondaryPower);
  assert.ok(sMoon.secondaryPower < sSun.secondaryPower);

  // 3. Number power: 3 < ... < 15 < 1 < 2
  assert.ok(evaluateLexioCombo([t(15, 'sun')]).primaryPower < evaluateLexioCombo([t(1, 'cloud')]).primaryPower);
  assert.ok(evaluateLexioCombo([t(1, 'sun')]).primaryPower < evaluateLexioCombo([t(2, 'cloud')]).primaryPower);

  // 4. Special straights: 1-2-3-4-5 > 2-3-4-5-6 > wrap-to-1 > normal ascending
  const st12345 = evaluateLexioCombo([t(1, 'cloud'), t(2, 'star'), t(3, 'moon'), t(4, 'sun'), t(5, 'cloud')]);
  const st23456 = evaluateLexioCombo([t(2, 'cloud'), t(3, 'star'), t(4, 'moon'), t(5, 'sun'), t(6, 'cloud')]);
  const stWrap1 = evaluateLexioCombo([t(10, 'cloud'), t(11, 'star'), t(12, 'moon'), t(13, 'sun'), t(1, 'cloud')], 13);
  const stNorm = evaluateLexioCombo([t(9, 'cloud'), t(10, 'star'), t(11, 'moon'), t(12, 'sun'), t(13, 'cloud')], 13);
  assert.ok(st12345.valid && st23456.valid && stWrap1.valid && stNorm.valid);
  assert.ok(st12345.primaryPower > st23456.primaryPower);
  assert.ok(st23456.primaryPower > stWrap1.primaryPower);
  assert.ok(stWrap1.primaryPower > stNorm.primaryPower);

  // 5. 5-card combo hierarchy
  const flush = evaluateLexioCombo([t(3, 'sun'), t(5, 'sun'), t(7, 'sun'), t(9, 'sun'), t(11, 'sun')], 13);
  const fullHouse = evaluateLexioCombo([t(8, 'cloud'), t(8, 'star'), t(8, 'moon'), t(4, 'cloud'), t(4, 'sun')], 13);
  const quads = evaluateLexioCombo([t(6, 'cloud'), t(6, 'star'), t(6, 'moon'), t(6, 'sun'), t(9, 'cloud')], 13);
  const stFlush = evaluateLexioCombo([t(5, 'cloud'), t(6, 'cloud'), t(7, 'cloud'), t(8, 'cloud'), t(9, 'cloud')], 13);
  assert.ok(st12345.categoryRank < flush.categoryRank);
  assert.ok(flush.categoryRank < fullHouse.categoryRank);
  assert.ok(fullHouse.categoryRank < quads.categoryRank);
  assert.ok(quads.categoryRank < stFlush.categoryRank);

  // 6. mustPlayCloud3 validation
  const badFirst = validateLexioSelection([t(5, 'sun')], null, 13, true);
  assert.equal(badFirst.valid, false);
  const okFirst = validateLexioSelection([t(3, 'cloud')], null, 13, true);
  assert.equal(okFirst.valid, true);

  // 7. Full AI simulation for 3, 4, and 5 players checking chip conservation
  for (const numPlayers of [3, 4, 5]) {
    const seats: (LexioSeat | null)[] = Array.from({ length: numPlayers }, (_, idx) => ({
      seatIndex: idx,
      playerId: `lp-${idx}`,
      name: `Lexio ${idx}`,
      chips: 10000,
      isBot: true,
      connected: true,
      inRound: false,
      hand: [],
      passedThisTrick: false,
      twosLeft: 0,
      chipDelta: 0,
      lastActionText: null,
    }));

    const state: LexioState = {
      roomId: `LX-${numPlayers}`,
      hostId: 'lp-0',
      roomName: 'Lexio Test',
      maxSeats: numPlayers,
      ante: 100,
      startingChips: 10000,
      turnTimeoutSec: 25,
      handNumber: 0,
      maxNumberInDeck: getLexioMaxNumberForPlayers(numPlayers),
      phase: 'WAITING',
      paused: false,
      seats,
      currentTrick: null,
      playedTiles: [],
      lastPlayedSeatIndex: -1,
      currentTurnIndex: -1,
      lastWinnerSeatIndex: -1,
      mustPlayCloud3: false,
      turnDeadline: null,
      lastEventBanner: null,
      actionSeq: 0,
      lastSoundEvent: null,
      handLogs: [],
    };

    for (let r = 0; r < 12; r++) {
      for (const s of state.seats) {
        if (s && s.chips <= 0) s.chips = 10000;
      }
      const expectedTotal = state.seats.reduce((acc, s) => acc + (s?.chips ?? 0), 0);
      assert.equal(startLexioRound(state), true);
      if (r === 0) {
        assert.equal(state.mustPlayCloud3, true);
        const opener = state.seats[state.currentTurnIndex]!;
        assert.ok(opener.hand.some((tile) => tile.suit === 'cloud' && tile.number === 3));
      }

      let safety = 0;
      while (state.phase !== 'ROUND_END') {
        assert.ok(state.currentTurnIndex >= 0);
        const dec = decideLexioBotMove(state, state.currentTurnIndex);
        if (dec.type === 'play') {
          const res = playLexioTiles(state, state.currentTurnIndex, dec.tileIds);
          assert.equal(res.ok, true, res.error);
        } else {
          const res = passLexioTurn(state, state.currentTurnIndex);
          assert.equal(res.ok, true, res.error);
        }
        safety++;
        assert.ok(safety < 600, `Lexio infinite loop detected (${numPlayers}p)`);
      }

      const endTotal = state.seats.reduce((acc, s) => acc + (s?.chips ?? 0), 0);
      assert.equal(endTotal, expectedTotal, `Lexio chip conservation failed (${numPlayers}p)`);
      assert.ok(state.playedTiles.length > 0, `Lexio playedTiles should record round plays (${numPlayers}p)`);
      assert.ok(state.seats.some((s) => s && s.inRound && s.hand.length === 0));
    }

    startLexioRound(state);
    const cur = state.currentTurnIndex;
    forfeitLexioSeat(state, cur);
    assert.notEqual(state.currentTurnIndex, cur);
  }
});

test('Part A.1: Seotda side-pot Gusa never evaporates chips + 120-hand uneven-stack randomized simulation conserves chips', () => {
  const deck = createSeotdaDeck();
  const byId = (id: string) => deck.find((c) => c.id === id)!;

  // Deterministic unit check: allowRematch = false resolves Gusa vs 갑오 normally (갑오 wins 9 vs 3)
  const sidePotNoRematch = resolveSeotdaComparison(
    [
      { playerId: 'p1', pair: [byId('04-1'), byId('09-1')] }, // 일반 구사 (끗 3)
      { playerId: 'p2', pair: [byId('02-0'), byId('07-0')] }, // 갑오 (9끗)
    ],
    false
  );
  assert.equal(sidePotNoRematch.isRematch, false);
  assert.deepEqual(sidePotNoRematch.winnerIds, ['p2']);

  // End-to-end 3-player Seotda showdown with main pot (pIdx=0) + side pot (pIdx=1) where side-pot has Gusa
  const state = makeSeotdaState('seotda_2', 3, 5000);
  state.seats[0]!.chips = 500;
  state.seats[1]!.chips = 5000;
  state.seats[2]!.chips = 5000;
  assert.equal(startSeotdaHand(state), true);
  // Override dealt cards deterministically:
  // Seat 0 (short stack 500): 38광땡 wins main pot
  // Seat 1 (5000): 4-9 일반 구사
  // Seat 2 (5000): 2-7 갑오
  state.seats[0]!.cards = [byId('03-0'), byId('08-0')];
  state.seats[1]!.cards = [byId('04-1'), byId('09-1')];
  state.seats[2]!.cards = [byId('02-0'), byId('07-0')];

  // Force all 3 players ALL_IN
  for (let step = 0; step < 20 && state.phase !== 'SHOWDOWN'; step++) {
    const idx = state.currentTurnIndex;
    assert.ok(idx >= 0);
    const res = applySeotdaAction(state, idx, step < 3 ? 'ALL_IN' : 'CALL');
    if (!res.ok) {
      assert.equal(applySeotdaAction(state, idx, 'CALL').ok, true);
    }
  }
  assert.equal(state.phase, 'SHOWDOWN');
  assert.equal(state.isRematch, false);
  assert.equal(state.winners.length, 2);
  assert.ok(state.winners[1].winnerIds.length > 0, 'Side pot winnerIds must never be empty');
  assert.equal(
    state.seats.reduce((sum, s) => sum + (s?.chips ?? 0), 0),
    10500,
    'Main + side pot chips must be 100% conserved'
  );

  // 120-hand randomized uneven-stack all-in/side-pot stress simulation
  let seed = 1337;
  const rand = (max: number) => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed % max;
  };
  for (let h = 0; h < 120; h++) {
    const sim = makeSeotdaState(h % 2 === 0 ? 'seotda_2' : 'seotda_3', 5, 1000);
    for (const s of sim.seats) {
      if (s) s.chips = 300 + rand(7000);
    }
    const startTotal = sim.seats.reduce((sum, s) => sum + (s?.chips ?? 0), 0);
    assert.equal(startSeotdaHand(sim, undefined, rand), true);

    let safety = 0;
    while (sim.phase !== 'SHOWDOWN' || sim.isRematch) {
      if (sim.phase === 'SHOWDOWN' && sim.isRematch) {
        startSeotdaHand(sim, true, rand);
        continue;
      }
      if (sim.phase === 'PICK_2') {
        for (const s of sim.seats) {
          if (s && !s.folded && !s.chosenIndices) {
            const pick: [number, number] = rand(2) === 0 ? [0, 1] : [1, 2];
            assert.equal(submitSeotdaPick2(sim, s.seatIndex, pick).ok, true);
          }
        }
        continue;
      }
      const turn = sim.currentTurnIndex;
      const roll = rand(10);
      let ok = false;
      if (roll < 3) ok = applySeotdaAction(sim, turn, 'ALL_IN').ok;
      if (!ok) {
        const dec = decideSeotdaBotAction(sim, turn);
        ok = applySeotdaAction(sim, turn, dec.action, dec.raiseTo).ok;
      }
      assert.equal(ok, true);
      safety++;
      assert.ok(safety < 250);
    }
    const endTotal = sim.seats.reduce((sum, s) => sum + (s?.chips ?? 0), 0);
    assert.equal(endTotal, startTotal, `Seotda hand #${h} leaked chips`);
  }
});

test('Part A.2: Seven Poker choice rejects NaN/out-of-range indices + 100-hand randomized uneven-stack simulation conserves chips', () => {
  const s = makeSevenState(3, 5000);
  assert.equal(startSevenPokerHand(s), true);
  assert.equal(s.phase, 'CHOICE');

  assert.equal(submitSevenPokerChoice(s, 0, Number.NaN, 1).ok, false);
  assert.equal(submitSevenPokerChoice(s, 0, 0, Number.NaN).ok, false);
  assert.equal(submitSevenPokerChoice(s, 0, -1, 1).ok, false);
  assert.equal(submitSevenPokerChoice(s, 0, 0, 4).ok, false);
  assert.equal(submitSevenPokerChoice(s, 0, 1.5, 2).ok, false);
  assert.equal(submitSevenPokerChoice(s, 0, 2, 2).ok, false);
  assert.equal(s.seats[0]!.cards.length, 4, 'Invalid choice must NOT modify cards');
  assert.equal(s.seats[0]!.choiceDone, false);

  // Valid choice works
  assert.equal(submitSevenPokerChoice(s, 0, 0, 1).ok, true);
  assert.equal(s.seats[0]!.cards.length, 3);
  assert.equal(s.seats[0]!.choiceDone, true);

  // 100-hand randomized uneven-stack Seven Poker simulation
  let seed = 424242;
  const rand = (max: number) => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed % max;
  };
  for (let h = 0; h < 100; h++) {
    const sim = makeSevenState(5, 1000);
    for (const seat of sim.seats) {
      if (seat) seat.chips = 350 + rand(8000);
    }
    const startTotal = sim.seats.reduce((acc, seat) => acc + (seat?.chips ?? 0), 0);
    assert.equal(startSevenPokerHand(sim, rand), true);

    for (const seat of sim.seats) {
      if (seat && !seat.folded) {
        const d = rand(4);
        const o = (d + 1 + rand(3)) % 4;
        assert.equal(submitSevenPokerChoice(sim, seat.seatIndex, d, o).ok, true);
      }
    }

    let safety = 0;
    while (sim.phase !== 'SHOWDOWN') {
      const turn = sim.currentTurnIndex;
      let ok = false;
      if (rand(8) === 0) ok = applySevenPokerAction(sim, turn, 'ALL_IN').ok;
      if (!ok) {
        const dec = decideSevenBotAction(sim, turn);
        ok = applySevenPokerAction(sim, turn, dec.action, dec.raiseTo).ok;
      }
      assert.equal(ok, true);
      safety++;
      assert.ok(safety < 300);
    }

    const endTotal = sim.seats.reduce((acc, seat) => acc + (seat?.chips ?? 0), 0);
    assert.equal(endTotal, startTotal, `SevenPoker hand #${h} leaked chips`);
  }
});

test('Part B.1: President revolution flips currentTrick.power to post-revolution order immediately', () => {
  const seats: (PresidentSeat | null)[] = [0, 1, 2].map((i) =>
    makePresidentSeat(i, `pr-${i}`, `P${i}`, 10000, false)
  );
  const state: PresidentState = {
    roomId: 'REV-TEST',
    hostId: 'pr-0',
    roomName: '혁명 테스트',
    maxSeats: 3,
    ante: 100,
    startingChips: 10000,
    turnTimeoutSec: 0,
    handNumber: 1,
    phase: 'PLAYING',
    paused: false,
    seats,
    revolution: false,
    currentTrick: null,
    lastPlayedSeatIndex: -1,
    currentTurnIndex: 0,
    turnDeadline: null,
    finishCount: 0,
    lastEventBanner: null,
    actionSeq: 0,
    lastSoundEvent: null,
    handLogs: [],
  };

  seats[0]!.inRound = true;
  seats[0]!.hand = [
    { id: '5-s', rank: 5, suit: 's' },
    { id: '5-h', rank: 5, suit: 'h' },
    { id: '5-d', rank: 5, suit: 'd' },
    { id: '5-c', rank: 5, suit: 'c' },
    { id: '9-s', rank: 9, suit: 's' },
  ];
  seats[1]!.inRound = true;
  seats[1]!.hand = [
    { id: '6-s', rank: 6, suit: 's' },
    { id: '6-h', rank: 6, suit: 'h' },
    { id: '6-d', rank: 6, suit: 'd' },
    { id: '6-c', rank: 6, suit: 'c' },
    { id: '4-s', rank: 4, suit: 's' },
    { id: '4-h', rank: 4, suit: 'h' },
    { id: '4-d', rank: 4, suit: 'd' },
    { id: '4-c', rank: 4, suit: 'c' },
  ];
  seats[2]!.inRound = true;
  seats[2]!.hand = [{ id: '10-s', rank: 10, suit: 's' }];

  // Seat 0 plays 5 four-of-a-kind -> revolution turns ON!
  const revPlay = playPresidentCards(state, 0, ['5-s', '5-h', '5-d', '5-c']);
  assert.equal(revPlay.ok, true, revPlay.error);
  assert.equal(state.revolution, true);
  assert.equal(state.currentTurnIndex, 1);

  // Under revolution (reversed order: 2 weakest < A < ... < 6 < 5 < 4 < 3 strongest),
  // 6 four-of-a-kind MUST BE REJECTED against 5 four-of-a-kind!
  const try6Quads = playPresidentCards(state, 1, ['6-s', '6-h', '6-d', '6-c']);
  assert.equal(try6Quads.ok, false);

  // 4 four-of-a-kind IS stronger than 5 four-of-a-kind under revolution -> ACCEPTED (and flips revolution back OFF)
  const try4Quads = playPresidentCards(state, 1, ['4-s', '4-h', '4-d', '4-c']);
  assert.equal(try4Quads.ok, true, try4Quads.error);
  assert.equal(state.revolution, false);
});

test('Part B.2 & B.4: Liar’s Dice missing bidder voiding, Spot-On (딱!), and half-rule for 1s', () => {
  const seats: (LiarsDiceSeat | null)[] = [0, 1, 2].map((i) =>
    makeLiarsSeat(i, `ld-${i}`, `주사위${i}`, 10000, false)
  );
  const state: LiarsDiceState = {
    roomId: 'LD-RULES',
    hostId: 'ld-0',
    roomName: '라이어 규칙',
    maxSeats: 3,
    ante: 100,
    startingChips: 10000,
    turnTimeoutSec: 0,
    rules: { allowSpotOn: true, halfRuleForOnes: true },
    matchNumber: 1,
    roundNumber: 1,
    phase: 'BIDDING',
    paused: false,
    seats,
    pot: 1500,
    starterIndex: 0,
    currentTurnIndex: 0,
    turnDeadline: null,
    currentBid: null,
    lastReveal: null,
    winnerSeatIndex: null,
    winnerPlayerId: null,
    winnerName: null,
    actionSeq: 0,
    lastSoundEvent: null,
    handLogs: [],
  };

  seats[0]!.inMatch = true;
  seats[0]!.dice = [1, 3, 5];
  seats[1]!.inMatch = true;
  seats[1]!.dice = [3, 4, 6];
  seats[2]!.inMatch = true;
  seats[2]!.dice = [2, 3, 6];

  // Part B.4a: Half rule for ★1
  assert.equal(placeLiarsBid(state, 0, 5, 3).ok, true); // 3눈 5개 (turn -> 1)
  assert.equal(isValidLiarsBid(state.currentBid, 2, 1, 9, true), false); // ceil(5/2)=3 needed
  assert.equal(isValidLiarsBid(state.currentBid, 3, 1, 9, true), true);
  assert.equal(placeLiarsBid(state, 1, 3, 1).ok, true); // ★1 3개 (turn -> 2)
  assert.equal(isValidLiarsBid(state.currentBid, 6, 2, 9, true), false); // 3*2+1=7 needed when leaving ★1
  assert.equal(isValidLiarsBid(state.currentBid, 7, 2, 9, true), true);

  // Part B.2: Bidder (seat 1) leaves and seat becomes null while currentTurnIndex = 2
  state.seats[1] = null;
  const challengeOrphan = callLiarsChallenge(state, 2);
  assert.equal(challengeOrphan.ok, true);
  assert.equal(state.currentBid, null);
  assert.equal(state.phase, 'BIDDING');
  assert.equal(state.currentTurnIndex, 2);

  // Part B.4b: Spot-On exact hit vs miss (actual 3s + ★1 = 4 across seats 0 & 2: [1,3,5] + [2,3,6] => 3 total: 1,3,3!)
  // Seats 0=[1,3,5], 2=[2,3,6], add seat 1 back with [3,4,6] -> total 3s (counting ★1) = 1 + 1 + 1 + 1 = 4!
  state.seats[1] = makeLiarsSeat(1, 'ld-1', '주사위1', 10000, false);
  state.seats[1]!.inMatch = true;
  state.seats[1]!.dice = [3, 4, 6];
  assert.equal(placeLiarsBid(state, 2, 4, 3).ok, true); // turn -> 0
  const spotHit = callLiarsSpotOn(state, 0);
  assert.equal(spotHit.ok, true, spotHit.error);
  assert.equal(state.lastReveal?.callType, 'spot_on');
  assert.equal(state.lastReveal?.spotOnSuccess, true);
  assert.equal(state.seats[0]!.dice.length, 3, 'Spot-On winner keeps all dice');
  assert.equal(state.seats[1]!.dice.length, 2, 'Other player 1 loses 1 die');
  assert.equal(state.seats[2]!.dice.length, 2, 'Other player 2 loses 1 die');

  // Spot-On miss removes 1 die from caller
  assert.equal(startNextLiarsRound(state), true);
  const totalDice = state.seats.reduce((a, s) => a + (s?.dice.length ?? 0), 0);
  const caller = state.currentTurnIndex;
  assert.equal(placeLiarsBid(state, caller, 1, 2).ok, true);
  const nextCaller = state.currentTurnIndex;
  // Set deterministic dice so count != 1
  state.seats[0]!.dice = [2, 2, 2];
  state.seats[1]!.dice = [2, 4];
  state.seats[2]!.dice = [5, 6];
  const beforeLen = state.seats[nextCaller]!.dice.length;
  const spotMiss = callLiarsSpotOn(state, nextCaller);
  assert.equal(spotMiss.ok, true, spotMiss.error);
  assert.equal(state.lastReveal?.spotOnSuccess, false);
  assert.equal(state.seats[nextCaller]!.dice.length, beforeLen - 1);
  assert.ok(totalDice > 0);
});

test('Part B.3: Go-Stop optional rules (폭탄, 총통, 고박, 나가리 2배 이월)', () => {
  const deck = createHwatuDeck();
  const byId = (id: string) => deck.find((c) => c.id === id)!;

  // 1. 총통 (Chongtong): 4 cards of same month in starting hand triggers immediate 10pt win
  const gsChong = makeGostopState(2, 20000);
  gsChong.rules = { enableBomb: false, enableChongtong: true, enableGobak: false, enableNagariCarryover: false };
  // Use deterministic custom RNG? Easier: verify startGostopHand triggers finishGostopChongtong if we test both,
  // or feed deterministic deck order via custom randomInt! Notice shuffleHwatu swaps elements using randomInt(i+1).
  // Actually if randomInt always returns 0, deck order is deterministic! Even simpler: let's search seed or inspect.
  //Wait: let's verify Chongtong by placing 4 cards of month 1 in the positions popped by seat 0!
  // With randomInt = () => 0, Fisher-Yates shifts index 0 to top cleanly, or let's loop random seeds to hit a Chongtong?
  // Wait: probability of Chongtong in 10 cards is ~1/200, super fast to find a fixed seed in <1ms!
  let chongSeed = 0;
  for (let s = 1; s < 5000; s++) {
    let seed = s;
    const probe = makeGostopState(2, 20000);
    probe.rules = { enableBomb: false, enableChongtong: true, enableGobak: false, enableNagariCarryover: false };
    startGostopHand(probe, (max) => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed % max;
    });
    if (probe.phase === 'ROUND_END' && probe.roundResult?.finalScore === 10) {
      chongSeed = s;
      assert.equal(probe.seats[0]!.chips + probe.seats[1]!.chips, 40000);
      assert.ok(probe.roundResult.reasonKo.includes('총통'));
      break;
    }
  }
  assert.ok(chongSeed > 0, 'Expected to trigger Chongtong with deterministic seed');

  // Same seed with enableChongtong: false must NOT trigger instant win
  {
    let seed = chongSeed;
    const offState = makeGostopState(2, 20000);
    offState.rules = { enableBomb: false, enableChongtong: false, enableGobak: false, enableNagariCarryover: false };
    startGostopHand(offState, (max) => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed % max;
    });
    assert.equal(offState.phase, 'PLAY_HAND');
  }

  // 2. 폭탄 (Bomb) + 폭탄패 뒤집기 + 48-card conservation
  const gsBomb = makeGostopState(2, 20000);
  gsBomb.rules = { enableBomb: true, enableChongtong: false, enableGobak: false, enableNagariCarryover: false };
  gsBomb.phase = 'PLAY_HAND';
  gsBomb.turnSeatIndex = 0;
  gsBomb.seats[0]!.inRound = true;
  gsBomb.seats[1]!.inRound = true;
  gsBomb.seats[0]!.hand = [byId('01-0'), byId('01-1'), byId('01-2')];
  gsBomb.seats[1]!.hand = [byId('02-0'), byId('03-0'), byId('04-0')];
  gsBomb.seats[1]!.captured.pi = [byId('05-2')];
  gsBomb.floor = [byId('01-3'), byId('06-0')];
  gsBomb.deck = [byId('07-0'), byId('08-0')];

  assert.equal(playGostopCard(gsBomb, 0, '01-0').ok, true);
  assert.equal(gsBomb.seats[0]!.hand.length, 0);
  assert.equal(gsBomb.seats[0]!.shakeCount, 1);
  assert.equal(gsBomb.seats[0]!.bombPassCount, 2);
  assert.equal(gsBomb.seats[0]!.captured.gwang.length, 1);
  assert.equal(gsBomb.seats[0]!.captured.pi.length, 3); // 01-2, 01-3 + stolen 05-2!
  // Seat 1 takes turn, then Seat 0 can use GOSTOP_BOMB_PASS_CARD_ID
  assert.equal(gsBomb.turnSeatIndex, 1);
  assert.equal(playGostopCard(gsBomb, 1, '02-0').ok, true);
  assert.equal(gsBomb.turnSeatIndex, 0);
  assert.equal(playGostopCard(gsBomb, 0, GOSTOP_BOMB_PASS_CARD_ID).ok, true);
  assert.equal(gsBomb.seats[0]!.bombPassCount, 1);

  // 3. 고박 (Gobak): 3-player 독박 & 2-player 2x
  const gsGobak3 = makeGostopState(3, 50000);
  gsGobak3.rules = { enableBomb: false, enableChongtong: false, enableGobak: true, enableNagariCarryover: false };
  gsGobak3.phase = 'PLAY_HAND';
  gsGobak3.turnSeatIndex = 0;
  for (const s of gsGobak3.seats) s!.inRound = true;
  gsGobak3.seats[0]!.hand = [byId('01-0')];
  gsGobak3.seats[0]!.captured = {
    gwang: [byId('01-1'), byId('03-0'), byId('08-0')], // 3점
    animal: [],
    ribbon: [],
    pi: [
      byId('02-2'), byId('02-3'), byId('04-2'), byId('04-3'),
      byId('05-2'), byId('05-3'), byId('06-2'), byId('06-3'),
    ],
  };
  gsGobak3.seats[0]!.score = evaluateGostopScore(gsGobak3.seats[0]!.captured);
  gsGobak3.seats[1]!.goCount = 1; // Seat 1 called GO -> must cover Seat 2!
  gsGobak3.seats[1]!.captured.pi = [byId('07-2'), byId('07-3'), byId('09-2'), byId('09-3'), byId('10-2')]; // 5 pi (no 피박)
  gsGobak3.seats[1]!.captured.gwang = [byId('11-0')]; // no 광박
  gsGobak3.seats[1]!.score = evaluateGostopScore(gsGobak3.seats[1]!.captured);
  gsGobak3.seats[2]!.goCount = 0;
  gsGobak3.seats[2]!.captured.pi = [byId('10-3'), byId('12-1'), byId('12-2'), byId('12-3'), byId('01-2')];
  gsGobak3.seats[2]!.captured.gwang = [byId('12-0')];
  gsGobak3.seats[2]!.score = evaluateGostopScore(gsGobak3.seats[2]!.captured);
  gsGobak3.floor = [byId('03-2')];
  gsGobak3.deck = [];
  // Play last card (misses floor) -> auto-STOP (no cards left)
  assert.equal(playGostopCard(gsGobak3, 0, '01-0').ok, true);
  assert.equal(gsGobak3.phase, 'ROUND_END');
  assert.ok(gsGobak3.roundResult!.multipliers.includes('고박 (독박)'));
  assert.equal(gsGobak3.roundResult!.payouts['g2'], 0, 'Non-GO loser pays 0 under 3p 고박');
  assert.equal(gsGobak3.roundResult!.payouts['g1'], -600, 'GO-calling loser covers both opponents');
  assert.equal(gsGobak3.seats.reduce((a, s) => a + s!.chips, 0), 150000);

  // 4. 나가리 2배 이월 (Nagari Carryover)
  const gsNagari = makeGostopState(2, 20000);
  gsNagari.rules = { enableBomb: false, enableChongtong: false, enableGobak: false, enableNagariCarryover: true };
  gsNagari.phase = 'PLAY_HAND';
  gsNagari.turnSeatIndex = 0;
  gsNagari.seats[0]!.inRound = true;
  gsNagari.seats[1]!.inRound = true;
  gsNagari.seats[0]!.hand = [byId('01-0')];
  gsNagari.seats[1]!.hand = [];
  gsNagari.floor = [byId('02-0')];
  gsNagari.deck = [];
  assert.equal(playGostopCard(gsNagari, 0, '01-0').ok, true);
  assert.equal(gsNagari.phase, 'ROUND_END');
  assert.equal(gsNagari.carryOverMultiplier, 2);
  assert.ok(gsNagari.roundResult!.reasonKo.includes('2배 이월'));

  // Next win applies carryOverMultiplier and resets it to 1
  gsNagari.phase = 'GO_STOP_DECISION';
  gsNagari.turnSeatIndex = 0;
  gsNagari.seats[0]!.captured = {
    gwang: [byId('01-0'), byId('03-0'), byId('08-0')],
    animal: [],
    ribbon: [byId('01-1'), byId('02-1'), byId('03-1'), byId('04-1')],
    pi: [],
  };
  gsNagari.seats[0]!.score = evaluateGostopScore(gsNagari.seats[0]!.captured);
  assert.equal(submitGostopDecision(gsNagari, 0, 'STOP').ok, true);
  assert.ok(gsNagari.roundResult!.multipliers.includes('나가리 이월 (×2)'));
  assert.equal(gsNagari.carryOverMultiplier, 1);
});

test('President 4+ players exchanges 2 cards (대통령↔꼴찌) AND 1 card (부통령↔빈민)', () => {
  const seats: (PresidentSeat | null)[] = [0, 1, 2, 3].map((i) =>
    makePresidentSeat(i, `tx-${i}`, `T${i}`, 10000, false)
  );
  // Set previous-round titles
  seats[0]!.title = '대통령';
  seats[1]!.title = '부통령';
  seats[2]!.title = '빈민';
  seats[3]!.title = '꼴찌';

  const state: PresidentState = {
    roomId: 'TAX-4P',
    hostId: 'tx-0',
    roomName: '세금 테스트',
    maxSeats: 4,
    ante: 100,
    startingChips: 10000,
    turnTimeoutSec: 0,
    handNumber: 1,
    phase: 'ROUND_END',
    paused: false,
    seats,
    revolution: false,
    currentTrick: null,
    lastPlayedSeatIndex: -1,
    currentTurnIndex: -1,
    turnDeadline: null,
    finishCount: 0,
    lastEventBanner: null,
    actionSeq: 0,
    lastSoundEvent: null,
    handLogs: [],
  };

  assert.equal(startPresidentRound(state), true);
  assert.ok(state.lastEventBanner?.includes('T3 → T0 최고 패 2장'));
  assert.ok(state.lastEventBanner?.includes('T2 → T1 최고 패 1장'));
  assert.equal(seats[0]!.hand.length + seats[1]!.hand.length + seats[2]!.hand.length + seats[3]!.hand.length, 54);
  assert.equal(state.currentTurnIndex, 3, 'Previous 꼴찌 must lead the next round');
});


