import type { HandLogEntry } from '../poker/types.ts';
import { createHwatuDeck, shuffleHwatu } from './hwatuDeck.ts';
import type { HwatuCard } from './hwatuDeck.ts';

export type GostopPhase =
  | 'WAITING'
  | 'PLAY_HAND'
  | 'CHOOSE_FLOOR_HAND'
  | 'CHOOSE_FLOOR_FLIP'
  | 'GO_STOP_DECISION'
  | 'ROUND_END';

export interface GostopCaptured {
  gwang: HwatuCard[];
  animal: HwatuCard[];
  ribbon: HwatuCard[];
  pi: HwatuCard[];
}

export interface GostopScoreBreakdown {
  gwangScore: number;
  animalScore: number;
  ribbonScore: number;
  piScore: number;
  baseScore: number;
  piCount: number;
  hasGodori: boolean;
  hasHongdan: boolean;
  hasCheongdan: boolean;
  hasChodan: boolean;
  sept9AsSsangpi: boolean;
}

export interface GostopRules {
  enableBomb: boolean;
  enableChongtong: boolean;
  enableGobak: boolean;
  enableNagariCarryover: boolean;
}

export const DEFAULT_GOSTOP_RULES: GostopRules = {
  enableBomb: false,
  enableChongtong: false,
  enableGobak: false,
  enableNagariCarryover: false,
};

export const GOSTOP_BOMB_PASS_CARD_ID = '__BOMB_PASS__';

export interface GostopSeat {
  seatIndex: number;
  playerId: string;
  name: string;
  chips: number;
  isBot: boolean;
  connected: boolean;
  inRound: boolean;
  hand: HwatuCard[];
  captured: GostopCaptured;
  goCount: number;
  lastGoScore: number;
  shakeCount: number; // 흔들기 / 폭탄 배수 횟수
  bombPassCount?: number;
  bbukCount: number;
  score: GostopScoreBreakdown;
}

export interface GostopPendingTurn {
  seatIndex: number;
  playedCard: HwatuCard;
  handCaptured: HwatuCard[];
  handMatchesCount: number;
  flippedCard: HwatuCard | null;
  floorChoices: HwatuCard[];
}

export interface GostopRoundResult {
  winnerId: string | null;
  winnerName: string;
  finalScore: number;
  multipliers: string[];
  payouts: Record<string, number>; // net chip delta
  reasonKo: string;
}

export type GostopTileSoundKind = 'match' | 'toss';

export interface GostopSoundEvent {
  seq: number;
  seatIndex: number;
  handSound: GostopTileSoundKind | null;
  flipSound: GostopTileSoundKind | null;
}

export interface GostopState {
  roomId: string;
  hostId: string;
  roomName: string;
  maxSeats: 2 | 3;
  pointValue: number; // chips per point (e.g. 100)
  startingChips: number;
  rules?: GostopRules;
  carryOverMultiplier?: number;
  handNumber: number;
  phase: GostopPhase;
  paused: boolean;
  deck: HwatuCard[];
  floor: HwatuCard[];
  seats: (GostopSeat | null)[];
  turnSeatIndex: number;
  pending: GostopPendingTurn | null;
  lastEventBanner: string | null;
  roundResult: GostopRoundResult | null;
  actionSeq: number;
  lastSoundEvent: GostopSoundEvent | null;
  handLogs: HandLogEntry[];
}

function emitGostopSound(
  state: GostopState,
  seatIndex: number,
  handSound: GostopTileSoundKind | null,
  flipSound: GostopTileSoundKind | null
): void {
  state.actionSeq += 1;
  state.lastSoundEvent = {
    seq: state.actionSeq,
    seatIndex,
    handSound,
    flipSound,
  };
}

function logGostop(state: GostopState, text: string, kind: HandLogEntry['kind'] = 'info'): void {
  state.handLogs.push({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    text,
    kind,
    timestamp: Date.now(),
  });
  if (state.handLogs.length > 60) state.handLogs.splice(0, state.handLogs.length - 60);
}

export function evaluateGostopScore(captured: GostopCaptured): GostopScoreBreakdown {
  // 1. 광
  const gwangCount = captured.gwang.length;
  const hasBikwang = captured.gwang.some((c) => c.isBikwang);
  let gwangScore = 0;
  if (gwangCount === 5) gwangScore = 15;
  else if (gwangCount === 4) gwangScore = 4;
  else if (gwangCount === 3) gwangScore = hasBikwang ? 2 : 3;

  // 2. 띠
  const hasHongdan = captured.ribbon.filter((c) => c.ribbonType === 'hong').length === 3;
  const hasCheongdan = captured.ribbon.filter((c) => c.ribbonType === 'cheong').length === 3;
  const hasChodan = captured.ribbon.filter((c) => c.ribbonType === 'cho').length === 3;
  const ribbonScore =
    (captured.ribbon.length >= 5 ? captured.ribbon.length - 4 : 0) +
    (hasHongdan ? 3 : 0) +
    (hasCheongdan ? 3 : 0) +
    (hasChodan ? 3 : 0);

  // 3. 피 & 열끗 (check optimal usage of Sep 9 chrysanthemum `canBeSsangpi`)
  const hasSep9 = captured.animal.some((c) => c.canBeSsangpi);
  const rawPiCount = captured.pi.reduce((sum, c) => sum + (c.kind === 'ssangpi' ? 2 : 1), 0);
  const hasGodori = captured.animal.filter((c) => c.isGodori).length === 3;

  const calcAnimalAndPi = (useSep9AsPi: boolean) => {
    const aCount = captured.animal.length - (useSep9AsPi ? 1 : 0);
    const aScore = (aCount >= 5 ? aCount - 4 : 0) + (hasGodori ? 5 : 0);
    const pCount = rawPiCount + (useSep9AsPi ? 2 : 0);
    const pScore = pCount >= 10 ? pCount - 9 : 0;
    return { aScore, pScore, pCount };
  };

  const normal = calcAnimalAndPi(false);
  let chosen = normal;
  let sept9AsSsangpi = false;

  if (hasSep9) {
    const asPi = calcAnimalAndPi(true);
    if (asPi.aScore + asPi.pScore > normal.aScore + normal.pScore) {
      chosen = asPi;
      sept9AsSsangpi = true;
    }
  }

  const baseScore = gwangScore + chosen.aScore + ribbonScore + chosen.pScore;

  return {
    gwangScore,
    animalScore: chosen.aScore,
    ribbonScore,
    piScore: chosen.pScore,
    baseScore,
    piCount: chosen.pCount,
    hasGodori,
    hasHongdan,
    hasCheongdan,
    hasChodan,
    sept9AsSsangpi,
  };
}

function emptyCaptured(): GostopCaptured {
  return { gwang: [], animal: [], ribbon: [], pi: [] };
}

function addCardsToCaptured(seat: GostopSeat, cards: HwatuCard[]): void {
  for (const c of cards) {
    if (c.kind === 'gwang') seat.captured.gwang.push(c);
    else if (c.kind === 'animal') seat.captured.animal.push(c);
    else if (c.kind === 'ribbon') seat.captured.ribbon.push(c);
    else seat.captured.pi.push(c);
  }
  seat.score = evaluateGostopScore(seat.captured);
}

function stealPiFromOpponents(state: GostopState, winnerSeat: GostopSeat, count: number): void {
  for (const opp of state.seats) {
    if (!opp || !opp.inRound || opp.seatIndex === winnerSeat.seatIndex) continue;
    let remaining = count;
    while (remaining > 0 && opp.captured.pi.length > 0) {
      // Prefer stealing regular 1-pi first
      const singleIdx = opp.captured.pi.findIndex((c) => c.kind === 'pi');
      const idx = singleIdx !== -1 ? singleIdx : 0;
      const [stolen] = opp.captured.pi.splice(idx, 1);
      if (stolen.kind === 'ssangpi' && remaining === 1) {
        // Still transfer ssangpi cleanly
        winnerSeat.captured.pi.push(stolen);
        remaining = 0;
      } else {
        winnerSeat.captured.pi.push(stolen);
        remaining -= stolen.kind === 'ssangpi' ? 2 : 1;
      }
    }
    opp.score = evaluateGostopScore(opp.captured);
  }
  winnerSeat.score = evaluateGostopScore(winnerSeat.captured);
}

export function startGostopHand(
  state: GostopState,
  randomInt?: (max: number) => number
): boolean {
  const activeSeats = state.seats.filter((s): s is GostopSeat => Boolean(s && s.chips > 0));
  if (activeSeats.length < 2) {
    state.phase = 'WAITING';
    state.turnSeatIndex = -1;
    return false;
  }

  state.handNumber += 1;
  state.phase = 'PLAY_HAND';
  state.pending = null;
  state.lastEventBanner = null;
  state.roundResult = null;
  state.lastSoundEvent = null;
  state.deck = shuffleHwatu(createHwatuDeck(), randomInt);

  const is2Player = activeSeats.length === 2;
  const handCount = is2Player ? 10 : 7;
  const floorCount = is2Player ? 8 : 6;

  if (typeof state.carryOverMultiplier !== 'number' || state.carryOverMultiplier < 1) {
    state.carryOverMultiplier = 1;
  }

  for (const s of state.seats) {
    if (!s) continue;
    s.inRound = s.chips > 0;
    s.hand = [];
    s.captured = emptyCaptured();
    s.goCount = 0;
    s.lastGoScore = 0;
    s.shakeCount = 0;
    s.bombPassCount = 0;
    s.bbukCount = 0;
    s.score = evaluateGostopScore(s.captured);
  }

  for (let i = 0; i < handCount; i++) {
    for (const s of activeSeats) {
      s.hand.push(state.deck.pop()!);
    }
  }

  state.floor = [];
  for (let i = 0; i < floorCount; i++) {
    state.floor.push(state.deck.pop()!);
  }

  // Sort hands by month for readability
  for (const s of activeSeats) {
    s.hand.sort((a, b) => a.month - b.month || a.slot - b.slot);
  }

  state.turnSeatIndex = activeSeats[state.handNumber % activeSeats.length].seatIndex;
  logGostop(state, `판 #${state.handNumber} 시작 (${is2Player ? '맞고 2인' : '고스톱 3인'})`, 'street');

  if (state.rules?.enableChongtong) {
    for (const s of activeSeats) {
      const counts = new Map<number, number>();
      for (const c of s.hand) counts.set(c.month, (counts.get(c.month) ?? 0) + 1);
      for (const [month, cnt] of counts.entries()) {
        if (cnt === 4) {
          finishGostopChongtong(state, s, month);
          return true;
        }
      }
    }
  }

  return true;
}

function finishGostopChongtong(state: GostopState, winner: GostopSeat, chongtongMonth: number): void {
  state.phase = 'ROUND_END';
  state.turnSeatIndex = -1;

  const active = state.seats.filter((s): s is GostopSeat => Boolean(s && s.inRound));
  const multLabels = ['총통 (10점)'];
  let globalMult = 1;
  const nagariMult = state.rules?.enableNagariCarryover ? Math.max(1, state.carryOverMultiplier ?? 1) : 1;
  if (nagariMult > 1) {
    globalMult *= nagariMult;
    multLabels.push(`나가리 이월 (×${nagariMult})`);
  }

  const payouts: Record<string, number> = {};
  let totalWon = 0;
  const baseTotal = 10;
  for (const opp of active) {
    if (opp.seatIndex === winner.seatIndex) continue;
    const rawPay = baseTotal * globalMult * state.pointValue;
    const actualPay = Math.min(opp.chips, rawPay);
    opp.chips -= actualPay;
    winner.chips += actualPay;
    payouts[opp.playerId] = -actualPay;
    totalWon += actualPay;
  }
  payouts[winner.playerId] = totalWon;
  state.carryOverMultiplier = 1;

  const finalScore = baseTotal * globalMult;
  state.roundResult = {
    winnerId: winner.playerId,
    winnerName: winner.name,
    finalScore,
    multipliers: multLabels,
    payouts,
    reasonKo: `${winner.name} 총통! (${chongtongMonth}월 4장 · ${finalScore}점, +${totalWon.toLocaleString()}칩)`,
  };
  state.lastEventBanner = `⚡ ${winner.name} 총통!`;
  logGostop(state, state.roundResult.reasonKo, 'win');
}

export function getGostopWinThreshold(state: GostopState): number {
  const activeCount = state.seats.filter((s) => Boolean(s && s.inRound)).length;
  return activeCount <= 2 ? 7 : 3;
}

export function playGostopCard(
  state: GostopState,
  seatIndex: number,
  cardId: string,
  callShake = false
): { ok: boolean; error?: string } {
  if (state.phase !== 'PLAY_HAND' || state.turnSeatIndex !== seatIndex) {
    return { ok: false, error: '현재 내 차례가 아닙니다.' };
  }
  const seat = state.seats[seatIndex];
  if (!seat) return { ok: false, error: '좌석을 찾을 수 없습니다.' };

  const cardIdx = seat.hand.findIndex((c) => c.id === cardId);
  if (cardIdx === -1) {
    if (cardId === GOSTOP_BOMB_PASS_CARD_ID && (seat.bombPassCount ?? 0) > 0) {
      seat.bombPassCount = Math.max(0, (seat.bombPassCount ?? 0) - 1);
      const dummyCard: HwatuCard = {
        id: GOSTOP_BOMB_PASS_CARD_ID,
        month: 0,
        slot: 0,
        kind: 'pi',
        titleKo: '폭탄패',
      };
      state.pending = {
        seatIndex,
        playedCard: dummyCard,
        handCaptured: [],
        handMatchesCount: 0,
        flippedCard: null,
        floorChoices: [],
      };
      logGostop(state, `${seat.name} 폭탄패 사용 (뒤집기만 진행)`, 'action');
      return performDeckFlip(state, 'toss');
    }
    return { ok: false, error: '해당 패를 가지고 있지 않습니다.' };
  }
  const playedCard = seat.hand[cardIdx];

  const sameMonthInHand = seat.hand.filter((c) => c.month === playedCard.month);
  const floorMatches = state.floor.filter((f) => f.month === playedCard.month);

  // Check 폭탄 (3 of same month in hand AND 1 matching card on floor, when enabled)
  if (state.rules?.enableBomb && sameMonthInHand.length === 3 && floorMatches.length === 1) {
    const matched = floorMatches[0];
    seat.hand = seat.hand.filter((c) => c.month !== playedCard.month);
    state.floor = state.floor.filter((f) => f.id !== matched.id);
    seat.shakeCount += 1;
    seat.bombPassCount = (seat.bombPassCount ?? 0) + 2;
    stealPiFromOpponents(state, seat, 1);
    state.lastEventBanner = `💣 ${seat.name} 폭탄! (+1피 · ×2)`;
    logGostop(state, `💣 ${seat.name} ${playedCard.month}월 폭탄! (+1피, ×2, 폭탄패 +2)`, 'action');
    state.pending = {
      seatIndex,
      playedCard,
      handCaptured: [...sameMonthInHand, matched],
      handMatchesCount: 1,
      flippedCard: null,
      floorChoices: [],
    };
    return performDeckFlip(state, 'match');
  }

  // Check 흔들기 (3 of same month in hand)
  if (callShake && sameMonthInHand.length === 3) {
    seat.shakeCount += 1;
    state.lastEventBanner = `${seat.name} 흔들기! (×2)`;
    logGostop(state, `${seat.name} 흔들기!`, 'action');
  }

  // Remove played card from hand
  seat.hand.splice(cardIdx, 1);

  if (floorMatches.length === 0) {
    // Place on floor
    state.floor.push(playedCard);
    state.pending = {
      seatIndex,
      playedCard,
      handCaptured: [],
      handMatchesCount: 0,
      flippedCard: null,
      floorChoices: [],
    };
    return performDeckFlip(state, 'toss');
  }

  if (floorMatches.length === 1) {
    const matched = floorMatches[0];
    state.floor = state.floor.filter((f) => f.id !== matched.id);
    state.pending = {
      seatIndex,
      playedCard,
      handCaptured: [playedCard, matched],
      handMatchesCount: 1,
      flippedCard: null,
      floorChoices: [],
    };
    return performDeckFlip(state, 'match');
  }

  if (floorMatches.length === 2) {
    // Player chooses which of the 2 floor cards to capture
    state.phase = 'CHOOSE_FLOOR_HAND';
    state.pending = {
      seatIndex,
      playedCard,
      handCaptured: [],
      handMatchesCount: 2,
      flippedCard: null,
      floorChoices: floorMatches,
    };
    emitGostopSound(state, seatIndex, 'match', null);
    return { ok: true };
  }

  // floorMatches.length >= 3 (뻑 먹기!)
  state.floor = state.floor.filter((f) => f.month !== playedCard.month);
  const allCaptured = [playedCard, ...floorMatches];
  state.lastEventBanner = `${seat.name} 뻑 먹기! (+1피)`;
  logGostop(state, `${seat.name} 바닥 3장 싹쓸이!`, 'action');
  stealPiFromOpponents(state, seat, 1);
  state.pending = {
    seatIndex,
    playedCard,
    handCaptured: allCaptured,
    handMatchesCount: 3,
    flippedCard: null,
    floorChoices: [],
  };
  return performDeckFlip(state, 'match');
}

export function chooseGostopFloorCard(
  state: GostopState,
  seatIndex: number,
  floorCardId: string
): { ok: boolean; error?: string } {
  if (!state.pending || state.pending.seatIndex !== seatIndex) {
    return { ok: false, error: '선택할 수 있는 상태가 아닙니다.' };
  }
  const seat = state.seats[seatIndex]!;
  const chosen = state.pending.floorChoices.find((c) => c.id === floorCardId);
  if (!chosen) return { ok: false, error: '올바른 바닥 패를 선택하세요.' };

  if (state.phase === 'CHOOSE_FLOOR_HAND') {
    state.floor = state.floor.filter((f) => f.id !== chosen.id);
    state.pending.handCaptured = [state.pending.playedCard, chosen];
    state.pending.floorChoices = [];
    return performDeckFlip(state, null);
  }

  if (state.phase === 'CHOOSE_FLOOR_FLIP') {
    const flipped = state.pending.flippedCard!;
    state.floor = state.floor.filter((f) => f.id !== chosen.id);
    addCardsToCaptured(seat, [...state.pending.handCaptured, flipped, chosen]);
    state.pending = null;
    return finalizeTurnAfterCapture(state, seat);
  }

  return { ok: false, error: '잘못된 단계입니다.' };
}

function performDeckFlip(
  state: GostopState,
  pendingHandSound: GostopTileSoundKind | null
): { ok: boolean; error?: string } {
  const pending = state.pending!;
  const seat = state.seats[pending.seatIndex]!;
  const flipped = state.deck.pop();

  if (!flipped) {
    emitGostopSound(state, pending.seatIndex, pendingHandSound, null);
    if (pending.handCaptured.length > 0) {
      addCardsToCaptured(seat, pending.handCaptured);
    }
    state.pending = null;
    return finalizeTurnAfterCapture(state, seat);
  }

  pending.flippedCard = flipped;
  const matches = state.floor.filter((f) => f.month === flipped.month);

  // Special case 1: 뻑! (hand played card matched 1 floor card, AND flipped card is the SAME month)
  if (pending.handMatchesCount === 1 && flipped.month === pending.playedCard.month) {
    emitGostopSound(state, pending.seatIndex, pendingHandSound, 'match');
    // Return pending handCaptured back to floor + flipped card = 3 cards stacked!
    state.floor.push(...pending.handCaptured, flipped);
    seat.bbukCount += 1;
    state.lastEventBanner = `${seat.name} 뻑!`;
    logGostop(state, `${seat.name} 뻑!`, 'action');
    state.pending = null;
    return finalizeTurnAfterCapture(state, seat);
  }

  // Special case 2: 쪽! (hand card missed, AND flipped card matches played card on floor)
  if (pending.handMatchesCount === 0 && flipped.month === pending.playedCard.month) {
    emitGostopSound(state, pending.seatIndex, pendingHandSound, 'match');
    state.floor = state.floor.filter((f) => f.id !== pending.playedCard.id);
    addCardsToCaptured(seat, [pending.playedCard, flipped]);
    stealPiFromOpponents(state, seat, 1);
    state.lastEventBanner = `${seat.name} 쪽! (+1피)`;
    logGostop(state, `${seat.name} 쪽! (+1피)`, 'action');
    state.pending = null;
    return finalizeTurnAfterCapture(state, seat);
  }

  // Special case 3: 따닥! (hand matched 1 of 2 on floor, flipped matched the other)
  if (pending.handMatchesCount === 2 && flipped.month === pending.playedCard.month && matches.length === 1) {
    emitGostopSound(state, pending.seatIndex, pendingHandSound, 'match');
    state.floor = state.floor.filter((f) => f.id !== matches[0].id);
    addCardsToCaptured(seat, [...pending.handCaptured, flipped, matches[0]]);
    stealPiFromOpponents(state, seat, 1);
    state.lastEventBanner = `${seat.name} 따닥! (+1피)`;
    logGostop(state, `${seat.name} 따닥! (+1피)`, 'action');
    state.pending = null;
    return finalizeTurnAfterCapture(state, seat);
  }

  if (matches.length === 0) {
    emitGostopSound(state, pending.seatIndex, pendingHandSound, 'toss');
    state.floor.push(flipped);
    if (pending.handCaptured.length > 0) {
      addCardsToCaptured(seat, pending.handCaptured);
    }
    state.pending = null;
    return finalizeTurnAfterCapture(state, seat);
  }

  if (matches.length === 1) {
    emitGostopSound(state, pending.seatIndex, pendingHandSound, 'match');
    state.floor = state.floor.filter((f) => f.id !== matches[0].id);
    addCardsToCaptured(seat, [...pending.handCaptured, flipped, matches[0]]);
    state.pending = null;
    return finalizeTurnAfterCapture(state, seat);
  }

  if (matches.length === 2) {
    emitGostopSound(state, pending.seatIndex, pendingHandSound, 'match');
    state.phase = 'CHOOSE_FLOOR_FLIP';
    pending.floorChoices = matches;
    return { ok: true };
  }

  // matches.length >= 3 (deck flip clears 3-stack)
  emitGostopSound(state, pending.seatIndex, pendingHandSound, 'match');
  state.floor = state.floor.filter((f) => f.month !== flipped.month);
  addCardsToCaptured(seat, [...pending.handCaptured, flipped, ...matches]);
  stealPiFromOpponents(state, seat, 1);
  state.lastEventBanner = `${seat.name} 싹쓸이! (+1피)`;
  state.pending = null;
  return finalizeTurnAfterCapture(state, seat);
}

function finalizeTurnAfterCapture(state: GostopState, seat: GostopSeat): { ok: boolean } {
  // Check if floor cleared (판쓸이!)
  if (state.floor.length === 0 && (seat.hand.length > 0 || (seat.bombPassCount ?? 0) > 0)) {
    stealPiFromOpponents(state, seat, 1);
    state.lastEventBanner = `${seat.name} 판쓸이! (+1피)`;
  }

  const threshold = getGostopWinThreshold(state);
  const currentScore = seat.score.baseScore;

  if (currentScore >= threshold && currentScore > seat.lastGoScore) {
    if (seat.hand.length === 0 && (seat.bombPassCount ?? 0) === 0) {
      // No cards left -> automatic Stop
      finishGostopWin(state, seat);
      return { ok: true };
    }
    state.phase = 'GO_STOP_DECISION';
    return { ok: true };
  }

  return advanceToNextGostopPlayer(state, seat.seatIndex);
}

export function submitGostopDecision(
  state: GostopState,
  seatIndex: number,
  decision: 'GO' | 'STOP'
): { ok: boolean; error?: string } {
  if (state.phase !== 'GO_STOP_DECISION' || state.turnSeatIndex !== seatIndex) {
    return { ok: false, error: '고/스톱 선택 단계가 아닙니다.' };
  }
  const seat = state.seats[seatIndex]!;
  if (decision === 'STOP') {
    finishGostopWin(state, seat);
    return { ok: true };
  }

  seat.goCount += 1;
  seat.lastGoScore = seat.score.baseScore;
  state.lastEventBanner = `${seat.name} ${seat.goCount}고!`;
  logGostop(state, `${seat.name} ${seat.goCount}고 선언 (${seat.score.baseScore}점)`, 'action');
  return advanceToNextGostopPlayer(state, seatIndex);
}

function advanceToNextGostopPlayer(state: GostopState, currentIdx: number): { ok: boolean } {
  const active = state.seats.filter((s): s is GostopSeat => Boolean(s && s.inRound));
  const anyHandLeft = active.some((s) => s.hand.length > 0 || (s.bombPassCount ?? 0) > 0);
  if (!anyHandLeft) {
    // 나가리 (Draw)
    state.phase = 'ROUND_END';
    state.turnSeatIndex = -1;
    const multipliers: string[] = [];
    let reasonKo = '나가리! 승자 없음';
    if (state.rules?.enableNagariCarryover) {
      const nextMult = Math.max(1, state.carryOverMultiplier ?? 1) * 2;
      state.carryOverMultiplier = nextMult;
      multipliers.push(`다음 판 ×${nextMult}`);
      reasonKo = `나가리! 다음 판 ${nextMult}배 이월`;
    }
    state.roundResult = {
      winnerId: null,
      winnerName: '무승부',
      finalScore: 0,
      multipliers,
      payouts: {},
      reasonKo,
    };
    logGostop(state, reasonKo, 'street');
    return { ok: true };
  }

  const len = state.seats.length;
  for (let o = 1; o <= len; o++) {
    const nextIdx = (currentIdx + o) % len;
    const nextSeat = state.seats[nextIdx];
    if (nextSeat && nextSeat.inRound && (nextSeat.hand.length > 0 || (nextSeat.bombPassCount ?? 0) > 0)) {
      state.phase = 'PLAY_HAND';
      state.turnSeatIndex = nextIdx;
      return { ok: true };
    }
  }
  return { ok: true };
}

function finishGostopWin(state: GostopState, winner: GostopSeat): void {
  state.phase = 'ROUND_END';
  state.turnSeatIndex = -1;

  const active = state.seats.filter((s): s is GostopSeat => Boolean(s && s.inRound));
  const is2Player = active.length === 2;

  const goAdd = winner.goCount >= 1 ? winner.goCount : 0;
  let baseTotal = winner.score.baseScore + goAdd;

  const multLabels: string[] = [];
  let globalMult = 1;
  if (winner.goCount >= 3) {
    const gm = Math.pow(2, winner.goCount - 2);
    globalMult *= gm;
    multLabels.push(`${winner.goCount}고 (×${gm})`);
  } else if (winner.goCount > 0) {
    multLabels.push(`${winner.goCount}고 (+${winner.goCount}점)`);
  }

  if (winner.shakeCount > 0) {
    const sm = Math.pow(2, winner.shakeCount);
    globalMult *= sm;
    multLabels.push(`흔들기/폭탄 (×${sm})`);
  }

  const animalCount = winner.score.sept9AsSsangpi ? winner.captured.animal.length - 1 : winner.captured.animal.length;
  if (animalCount >= 7) {
    globalMult *= 2;
    multLabels.push('멍따 (×2)');
  }

  const nagariMult = state.rules?.enableNagariCarryover ? Math.max(1, state.carryOverMultiplier ?? 1) : 1;
  if (nagariMult > 1) {
    globalMult *= nagariMult;
    multLabels.push(`나가리 이월 (×${nagariMult})`);
  }

  const piThreshold = is2Player ? 7 : 5;
  const rawPayByPlayer = new Map<string, number>();

  for (const opp of active) {
    if (opp.seatIndex === winner.seatIndex) continue;
    let oppMult = globalMult;

    // 광박
    if (winner.score.gwangScore > 0 && opp.captured.gwang.length === 0) {
      oppMult *= 2;
      if (!multLabels.includes('광박 (×2)')) multLabels.push('광박 (×2)');
    }
    // 피박
    if (winner.score.piScore > 0 && opp.score.piCount < piThreshold) {
      oppMult *= 2;
      if (!multLabels.includes('피박 (×2)')) multLabels.push('피박 (×2)');
    }

    rawPayByPlayer.set(opp.playerId, baseTotal * oppMult * state.pointValue);
  }

  // 고박 (Gobak): opponent who called GO pays double (2p) or covers other opponents (3p 독박)
  const gobakOpps = state.rules?.enableGobak
    ? active.filter((o) => o.seatIndex !== winner.seatIndex && o.goCount > 0)
    : [];
  if (gobakOpps.length > 0) {
    if (is2Player) {
      const onlyOpp = gobakOpps[0];
      rawPayByPlayer.set(onlyOpp.playerId, (rawPayByPlayer.get(onlyOpp.playerId) ?? 0) * 2);
      if (!multLabels.includes('고박 (×2)')) multLabels.push('고박 (×2)');
    } else {
      const nonGobakOpps = active.filter((o) => o.seatIndex !== winner.seatIndex && o.goCount === 0);
      let coveredTotal = 0;
      for (const nonOpp of nonGobakOpps) {
        coveredTotal += rawPayByPlayer.get(nonOpp.playerId) ?? 0;
        rawPayByPlayer.set(nonOpp.playerId, 0);
      }
      const eachShare = Math.floor(coveredTotal / gobakOpps.length);
      let rem = coveredTotal % gobakOpps.length;
      for (const gOpp of gobakOpps) {
        const extra = rem > 0 ? 1 : 0;
        if (rem > 0) rem--;
        rawPayByPlayer.set(gOpp.playerId, (rawPayByPlayer.get(gOpp.playerId) ?? 0) + eachShare + extra);
      }
      if (!multLabels.includes('고박 (독박)')) multLabels.push('고박 (독박)');
    }
  }

  const payouts: Record<string, number> = {};
  let totalWon = 0;
  for (const opp of active) {
    if (opp.seatIndex === winner.seatIndex) continue;
    const rawPay = rawPayByPlayer.get(opp.playerId) ?? 0;
    const actualPay = Math.min(opp.chips, rawPay);
    opp.chips -= actualPay;
    winner.chips += actualPay;
    payouts[opp.playerId] = actualPay === 0 ? 0 : -actualPay;
    totalWon += actualPay;
  }
  payouts[winner.playerId] = totalWon;
  state.carryOverMultiplier = 1;

  const finalScore = baseTotal * globalMult;
  state.roundResult = {
    winnerId: winner.playerId,
    winnerName: winner.name,
    finalScore,
    multipliers: multLabels,
    payouts,
    reasonKo: `${winner.name} 스톱! ${finalScore}점 (+${totalWon.toLocaleString()}칩)`,
  };
  state.lastEventBanner = `${winner.name} 스톱!`;
  logGostop(state, state.roundResult.reasonKo, 'win');
}

export function decideGostopBotMove(state: GostopState, seatIndex: number): void {
  const seat = state.seats[seatIndex];
  if (!seat) return;

  if (state.phase === 'CHOOSE_FLOOR_HAND' || state.phase === 'CHOOSE_FLOOR_FLIP') {
    const choices = state.pending?.floorChoices ?? [];
    if (choices.length > 0) {
      const priority = (c: HwatuCard) =>
        c.kind === 'gwang' ? 5 : c.kind === 'animal' ? 4 : c.kind === 'ribbon' ? 3 : c.kind === 'ssangpi' ? 2 : 1;
      const best = [...choices].sort((a, b) => priority(b) - priority(a))[0];
      chooseGostopFloorCard(state, seatIndex, best.id);
    }
    return;
  }

  if (state.phase === 'GO_STOP_DECISION') {
    const oppThreat = state.seats.some((s) => s && s.seatIndex !== seatIndex && s.score.baseScore >= getGostopWinThreshold(state) - 2);
    const decision = seat.goCount < 1 && seat.hand.length >= 4 && !oppThreat ? 'GO' : 'STOP';
    submitGostopDecision(state, seatIndex, decision);
    return;
  }

  if (state.phase === 'PLAY_HAND') {
    if (seat.hand.length > 0) {
      // Prefer playing a card that matches floor
      const matching = seat.hand.find((c) => state.floor.some((f) => f.month === c.month));
      const chosen = matching ?? seat.hand[0];
      const sameCount = seat.hand.filter((c) => c.month === chosen.month).length;
      playGostopCard(state, seatIndex, chosen.id, sameCount === 3);
    } else if ((seat.bombPassCount ?? 0) > 0) {
      playGostopCard(state, seatIndex, GOSTOP_BOMB_PASS_CARD_ID);
    }
  }
}

export function forfeitGostopSeat(state: GostopState, seatIndex: number): void {
  const seat = state.seats[seatIndex];
  if (!seat || !seat.inRound) return;
  if (state.phase === 'WAITING' || state.phase === 'ROUND_END') return;

  seat.inRound = false;
  seat.hand = [];
  seat.bombPassCount = 0;
  if (state.pending?.seatIndex === seatIndex) {
    state.pending = null;
  }

  const remaining = state.seats.filter((s): s is GostopSeat => Boolean(s && s.inRound));
  if (remaining.length < 2) {
    state.phase = 'ROUND_END';
    state.turnSeatIndex = -1;
    state.roundResult = {
      winnerId: remaining[0]?.playerId ?? null,
      winnerName: remaining[0]?.name ?? '무승부',
      finalScore: 0,
      multipliers: [],
      payouts: {},
      reasonKo: remaining[0] ? `${seat.name} 퇴장으로 판 종료` : '판 종료',
    };
    return;
  }

  if (state.turnSeatIndex === seatIndex) {
    advanceToNextGostopPlayer(state, seatIndex);
  }
}
