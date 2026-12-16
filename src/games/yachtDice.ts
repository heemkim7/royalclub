import type { HandLogEntry } from '../poker/types.ts';

export type YachtCategoryId =
  | 'ones'
  | 'twos'
  | 'threes'
  | 'fours'
  | 'fives'
  | 'sixes'
  | 'choice'
  | 'four_kind'
  | 'full_house'
  | 'small_straight'
  | 'large_straight'
  | 'yacht';

export const YACHT_CATEGORIES: {
  id: YachtCategoryId;
  labelKo: string;
  section: 'upper' | 'lower';
  hintKo: string;
}[] = [
  { id: 'ones', labelKo: '에이스 (1)', section: 'upper', hintKo: '1 눈 합계' },
  { id: 'twos', labelKo: '듀스 (2)', section: 'upper', hintKo: '2 눈 합계' },
  { id: 'threes', labelKo: '트레이 (3)', section: 'upper', hintKo: '3 눈 합계' },
  { id: 'fours', labelKo: '포 (4)', section: 'upper', hintKo: '4 눈 합계' },
  { id: 'fives', labelKo: '파이브 (5)', section: 'upper', hintKo: '5 눈 합계' },
  { id: 'sixes', labelKo: '식스 (6)', section: 'upper', hintKo: '6 눈 합계' },
  { id: 'choice', labelKo: '초이스', section: 'lower', hintKo: '모든 주사위 합' },
  { id: 'four_kind', labelKo: '포카드', section: 'lower', hintKo: '4개 이상 같을 때 합계' },
  { id: 'full_house', labelKo: '풀하우스', section: 'lower', hintKo: '3개+2개 같을 때 합계' },
  { id: 'small_straight', labelKo: '스몰 스트레이트', section: 'lower', hintKo: '연속 4개 (15점)' },
  { id: 'large_straight', labelKo: '라지 스트레이트', section: 'lower', hintKo: '연속 5개 (30점)' },
  { id: 'yacht', labelKo: '야추 (Yacht)', section: 'lower', hintKo: '5개 모두 같음 (50점)' },
];

export type YachtPhase = 'WAITING' | 'PLAYING' | 'GAME_OVER';

export interface YachtTotals {
  upperSum: number;
  upperBonus: number;
  lowerSum: number;
  totalScore: number;
  filledCount: number;
}

export interface YachtSeat {
  seatIndex: number;
  playerId: string;
  name: string;
  chips: number;
  isBot: boolean;
  connected: boolean;
  inMatch: boolean;
  scores: Partial<Record<YachtCategoryId, number>>;
  totals: YachtTotals;
  lastScoredCategory: YachtCategoryId | null;
  lastScoredPoints: number;
}

export interface YachtState {
  roomId: string;
  hostId: string;
  roomName: string;
  maxSeats: number;
  ante: number;
  startingChips: number;
  turnTimeoutSec: number;
  matchNumber: number;
  roundNumber: number; // 1..12
  phase: YachtPhase;
  paused: boolean;
  seats: (YachtSeat | null)[];
  pot: number;
  currentTurnIndex: number;
  turnDeadline: number | null;
  dice: number[];
  held: boolean[];
  rollsLeft: number; // 0..2 remaining after initial auto-roll
  rollsUsed: number; // 1..3
  winnerIds: string[];
  winnerNames: string[];
  actionSeq: number;
  lastSoundEvent: { seq: number; kind: 'roll' | 'hold' | 'score' | 'yacht' | 'win' } | null;
  handLogs: HandLogEntry[];
}

function defaultRand(max: number): number {
  return Math.floor(Math.random() * max);
}

function addLog(state: YachtState, text: string, kind: HandLogEntry['kind'] = 'info'): void {
  state.handLogs.push({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    text,
    kind,
    timestamp: Date.now(),
  });
  if (state.handLogs.length > 50) {
    state.handLogs.splice(0, state.handLogs.length - 50);
  }
}

function emitSound(state: YachtState, kind: 'roll' | 'hold' | 'score' | 'yacht' | 'win'): void {
  state.actionSeq += 1;
  state.lastSoundEvent = { seq: state.actionSeq, kind };
}

export function evaluateYachtCategory(dice: number[], cat: YachtCategoryId): number {
  if (dice.length !== 5) return 0;
  const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
  let sum = 0;
  for (const d of dice) {
    counts[d] = (counts[d] ?? 0) + 1;
    sum += d;
  }

  switch (cat) {
    case 'ones':
      return counts[1] * 1;
    case 'twos':
      return counts[2] * 2;
    case 'threes':
      return counts[3] * 3;
    case 'fours':
      return counts[4] * 4;
    case 'fives':
      return counts[5] * 5;
    case 'sixes':
      return counts[6] * 6;
    case 'choice':
      return sum;
    case 'four_kind':
      return Object.values(counts).some((c) => c >= 4) ? sum : 0;
    case 'full_house': {
      const vals = Object.values(counts).filter((c) => c > 0);
      const isFH = (vals.length === 2 && vals.includes(3) && vals.includes(2)) || vals.includes(5);
      return isFH ? sum : 0;
    }
    case 'small_straight': {
      const has = (n: number) => counts[n] > 0;
      const ok =
        (has(1) && has(2) && has(3) && has(4)) ||
        (has(2) && has(3) && has(4) && has(5)) ||
        (has(3) && has(4) && has(5) && has(6));
      return ok ? 15 : 0;
    }
    case 'large_straight': {
      const has = (n: number) => counts[n] > 0;
      const ok =
        (has(1) && has(2) && has(3) && has(4) && has(5)) ||
        (has(2) && has(3) && has(4) && has(5) && has(6));
      return ok ? 30 : 0;
    }
    case 'yacht':
      return Object.values(counts).some((c) => c === 5) ? 50 : 0;
  }
}

export function computeYachtTotals(scores: Partial<Record<YachtCategoryId, number>>): YachtTotals {
  const upperKeys: YachtCategoryId[] = ['ones', 'twos', 'threes', 'fours', 'fives', 'sixes'];
  const lowerKeys: YachtCategoryId[] = [
    'choice',
    'four_kind',
    'full_house',
    'small_straight',
    'large_straight',
    'yacht',
  ];
  const upperSum = upperKeys.reduce((acc, k) => acc + (scores[k] ?? 0), 0);
  const upperBonus = upperSum >= 63 ? 35 : 0;
  const lowerSum = lowerKeys.reduce((acc, k) => acc + (scores[k] ?? 0), 0);
  const filledCount = YACHT_CATEGORIES.filter((c) => typeof scores[c.id] === 'number').length;
  return {
    upperSum,
    upperBonus,
    lowerSum,
    totalScore: upperSum + upperBonus + lowerSum,
    filledCount,
  };
}

function beginTurnRoll(state: YachtState, seatIndex: number, rand: (m: number) => number): void {
  state.currentTurnIndex = seatIndex;
  state.held = [false, false, false, false, false];
  state.dice = Array.from({ length: 5 }, () => rand(6) + 1);
  state.rollsUsed = 1;
  state.rollsLeft = 2;
  state.turnDeadline = state.turnTimeoutSec > 0 ? Date.now() + state.turnTimeoutSec * 1000 : null;
  emitSound(state, 'roll');
}

export function startYachtMatch(
  state: YachtState,
  rand: (maxExclusive: number) => number = defaultRand
): boolean {
  const playable = state.seats.filter((s): s is YachtSeat => Boolean(s && s.chips > 0));
  if (playable.length < 2) {
    state.phase = 'WAITING';
    return false;
  }

  state.matchNumber += 1;
  state.roundNumber = 1;
  state.pot = 0;
  state.winnerIds = [];
  state.winnerNames = [];

  for (const seat of state.seats) {
    if (!seat) continue;
    seat.scores = {};
    seat.totals = computeYachtTotals({});
    seat.lastScoredCategory = null;
    seat.lastScoredPoints = 0;
    if (seat.chips > 0) {
      const buyIn = Math.min(seat.chips, state.ante * 5);
      seat.chips -= buyIn;
      state.pot += buyIn;
      seat.inMatch = true;
    } else {
      seat.inMatch = false;
    }
  }

  const firstSeat = state.seats.findIndex((s) => Boolean(s && s.inMatch));
  state.phase = 'PLAYING';
  beginTurnRoll(state, firstSeat, rand);
  addLog(state, `야추 매치 #${state.matchNumber} 시작 · 총 상금 ${state.pot.toLocaleString()}`, 'street');
  return true;
}

export function toggleYachtHold(
  state: YachtState,
  seatIndex: number,
  dieIndex: number
): { ok: boolean; error?: string } {
  if (state.phase !== 'PLAYING' || state.currentTurnIndex !== seatIndex) {
    return { ok: false, error: '내 차례가 아닙니다.' };
  }
  if (dieIndex < 0 || dieIndex >= 5) {
    return { ok: false, error: '잘못된 주사위입니다.' };
  }
  if (state.rollsLeft <= 0) {
    return { ok: false, error: '남은 굴림이 없어 족보를 선택해야 합니다.' };
  }
  state.held[dieIndex] = !state.held[dieIndex];
  emitSound(state, 'hold');
  return { ok: true };
}

export function rollYachtDice(
  state: YachtState,
  seatIndex: number,
  rand: (maxExclusive: number) => number = defaultRand
): { ok: boolean; error?: string } {
  if (state.phase !== 'PLAYING' || state.currentTurnIndex !== seatIndex) {
    return { ok: false, error: '내 차례가 아닙니다.' };
  }
  if (state.rollsLeft <= 0) {
    return { ok: false, error: '더 이상 굴릴 수 없습니다. 점수판을 선택하세요.' };
  }
  for (let i = 0; i < 5; i++) {
    if (!state.held[i]) {
      state.dice[i] = rand(6) + 1;
    }
  }
  state.rollsUsed += 1;
  state.rollsLeft -= 1;
  state.turnDeadline = state.turnTimeoutSec > 0 ? Date.now() + state.turnTimeoutSec * 1000 : null;
  emitSound(state, 'roll');
  return { ok: true };
}

function advanceYachtTurn(state: YachtState, fromSeatIdx: number, rand: (m: number) => number): void {
  const activeSeats = state.seats.filter((s): s is YachtSeat => Boolean(s && s.inMatch));
  if (activeSeats.length === 0) {
    state.phase = 'WAITING';
    state.currentTurnIndex = -1;
    return;
  }

  const allDone = activeSeats.every((s) => s.totals.filledCount >= YACHT_CATEGORIES.length);
  if (allDone) {
    let bestScore = -1;
    for (const s of activeSeats) {
      if (s.totals.totalScore > bestScore) bestScore = s.totals.totalScore;
    }
    const winners = activeSeats.filter((s) => s.totals.totalScore === bestScore);
    const share = Math.floor(state.pot / Math.max(1, winners.length));
    let remainder = state.pot - share * winners.length;
    for (const w of winners) {
      w.chips += share + (remainder > 0 ? 1 : 0);
      if (remainder > 0) remainder -= 1;
    }
    state.winnerIds = winners.map((w) => w.playerId);
    state.winnerNames = winners.map((w) => w.name);
    state.phase = 'GAME_OVER';
    state.currentTurnIndex = -1;
    state.turnDeadline = null;
    emitSound(state, 'win');
    addLog(
      state,
      `🏆 야추 종료! ${state.winnerNames.join(', ')} 우승 (${bestScore}점 · 상금 ${state.pot.toLocaleString()})`,
      'win'
    );
    return;
  }

  const len = state.seats.length;
  for (let step = 1; step <= len; step++) {
    const idx = (fromSeatIdx + step) % len;
    const s = state.seats[idx];
    if (s && s.inMatch && s.totals.filledCount < YACHT_CATEGORIES.length) {
      const minFilled = Math.min(...activeSeats.map((a) => a.totals.filledCount));
      state.roundNumber = Math.min(12, minFilled + 1);
      beginTurnRoll(state, idx, rand);
      return;
    }
  }
}

export function selectYachtCategory(
  state: YachtState,
  seatIndex: number,
  category: YachtCategoryId,
  rand: (maxExclusive: number) => number = defaultRand
): { ok: boolean; error?: string } {
  if (state.phase !== 'PLAYING' || state.currentTurnIndex !== seatIndex) {
    return { ok: false, error: '내 차례가 아닙니다.' };
  }
  const seat = state.seats[seatIndex];
  if (!seat || !seat.inMatch) {
    return { ok: false, error: '참여 중인 플레이어가 아닙니다.' };
  }
  if (typeof seat.scores[category] === 'number') {
    return { ok: false, error: '이미 채워진 점수판 칸입니다.' };
  }

  const pts = evaluateYachtCategory(state.dice, category);
  seat.scores[category] = pts;
  seat.totals = computeYachtTotals(seat.scores);
  seat.lastScoredCategory = category;
  seat.lastScoredPoints = pts;

  const meta = YACHT_CATEGORIES.find((c) => c.id === category);
  emitSound(state, category === 'yacht' && pts === 50 ? 'yacht' : 'score');
  addLog(state, `${seat.name}: ${meta?.labelKo ?? category} → +${pts}점 (합계 ${seat.totals.totalScore}점)`, 'action');

  advanceYachtTurn(state, seatIndex, rand);
  return { ok: true };
}

export function forfeitYachtSeat(
  state: YachtState,
  seatIndex: number,
  rand: (maxExclusive: number) => number = defaultRand
): void {
  const seat = state.seats[seatIndex];
  if (!seat || !seat.inMatch) return;
  seat.inMatch = false;
  addLog(state, `${seat.name} 퇴장`, 'info');
  if (state.phase !== 'PLAYING') return;

  const active = state.seats.filter((s): s is YachtSeat => Boolean(s && s.inMatch));
  if (active.length === 1) {
    const winner = active[0];
    winner.chips += state.pot;
    state.winnerIds = [winner.playerId];
    state.winnerNames = [winner.name];
    state.phase = 'GAME_OVER';
    state.currentTurnIndex = -1;
    state.turnDeadline = null;
    emitSound(state, 'win');
    addLog(state, `🏆 ${winner.name} 단독 승리! 상금 ${state.pot.toLocaleString()}`, 'win');
    return;
  }
  if (state.currentTurnIndex === seatIndex) {
    advanceYachtTurn(state, seatIndex, rand);
  }
}

export function decideYachtBotAction(
  state: YachtState,
  seatIndex: number
): { type: 'score'; category: YachtCategoryId } | { type: 'reroll'; held: boolean[] } {
  const seat = state.seats[seatIndex]!;
  const open = YACHT_CATEGORIES.filter((c) => typeof seat.scores[c.id] !== 'number');

  // If Yacht (50), Large Straight (30), or great Full House/4Kind achieved early, score right away
  const yachtOpen = open.some((c) => c.id === 'yacht');
  if (yachtOpen && evaluateYachtCategory(state.dice, 'yacht') === 50) {
    return { type: 'score', category: 'yacht' };
  }
  if (open.some((c) => c.id === 'large_straight') && evaluateYachtCategory(state.dice, 'large_straight') === 30) {
    return { type: 'score', category: 'large_straight' };
  }

  if (state.rollsLeft > 0) {
    // Check if we already have >= 24 points in Full House / 4-kind on roll 2
    if (
      state.rollsLeft === 1 &&
      open.some((c) => c.id === 'full_house') &&
      evaluateYachtCategory(state.dice, 'full_house') >= 22
    ) {
      return { type: 'score', category: 'full_house' };
    }

    // Hold most frequent face (or 4-straight run if aiming straight)
    const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
    for (const d of state.dice) counts[d]++;
    let targetFace = 6;
    let maxFreq = 0;
    for (let f = 6; f >= 1; f--) {
      if (counts[f] > maxFreq) {
        maxFreq = counts[f];
        targetFace = f;
      }
    }

    if (maxFreq >= 2) {
      return { type: 'reroll', held: state.dice.map((d) => d === targetFace) };
    }

    // Check straight chase (keep unique values 2..5)
    const straightOpen =
      open.some((c) => c.id === 'large_straight') || open.some((c) => c.id === 'small_straight');
    if (straightOpen) {
      const seen = new Set<number>();
      const held = state.dice.map((d) => {
        if (d >= 2 && d <= 5 && !seen.has(d)) {
          seen.add(d);
          return true;
        }
        return false;
      });
      if (held.filter(Boolean).length >= 3) {
        return { type: 'reroll', held };
      }
    }

    // Hold 5s or 6s
    return { type: 'reroll', held: state.dice.map((d) => d >= 5) };
  }

  // Final roll: pick best weighted open category
  let bestCat = open[0].id;
  let bestWeight = -999;
  for (const cat of open) {
    const pts = evaluateYachtCategory(state.dice, cat.id);
    let weight = pts;
    // Slight preference to save Yacht/Large straight for 0 only as last resort
    if (pts === 0 && (cat.id === 'yacht' || cat.id === 'four_kind' || cat.id === 'large_straight')) {
      weight = cat.id === 'yacht' ? -2 : -4;
    } else if (pts === 0 && cat.id === 'ones') {
      weight = -0.5;
    } else if (cat.section === 'upper' && pts >= Number(cat.id === 'ones' ? 3 : 9)) {
      weight += 4;
    }
    if (weight > bestWeight) {
      bestWeight = weight;
      bestCat = cat.id;
    }
  }
  return { type: 'score', category: bestCat };
}
