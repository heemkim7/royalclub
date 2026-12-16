import assert from 'node:assert/strict';
import test from 'node:test';
import {
  chooseGostopFloorCard,
  decideGostopBotMove,
  evaluateGostopScore,
  forfeitGostopSeat,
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
