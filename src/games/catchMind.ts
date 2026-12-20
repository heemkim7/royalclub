import type { HandLogEntry } from '../poker/types.ts';

export type CatchMindPhase = 'WAITING' | 'WORD_SELECT' | 'DRAWING' | 'ROUND_END' | 'GAME_OVER';

export interface CatchMindWordEntry {
  word: string;
  category: '음식' | '동물' | '사물' | '직업' | '행동' | '장소·자연';
}

export interface CatchMindStroke {
  id: string;
  color: string;
  width: number;
  eraser?: boolean;
  /** Flat array [x0, y0, x1, y1, ...] normalized to integer 0..1000 */
  points: number[];
}

export interface CatchMindDrawOp {
  op: 'start' | 'append' | 'undo' | 'clear';
  strokeId?: string;
  color?: string;
  width?: number;
  eraser?: boolean;
  points?: number[];
}

export interface CatchMindRules {
  drawTimeSec: number; // 60..90
  lapCount: 1 | 2;
  allowMultipleCorrect: boolean;
}

export const DEFAULT_CATCH_MIND_RULES: CatchMindRules = {
  drawTimeSec: 75,
  lapCount: 1,
  allowMultipleCorrect: false,
};

export const CATCH_MIND_WORDS: CatchMindWordEntry[] = [
  // 음식 (32)
  { word: '김치찌개', category: '음식' },
  { word: '떡볶이', category: '음식' },
  { word: '삼겹살', category: '음식' },
  { word: '비빔밥', category: '음식' },
  { word: '불고기', category: '음식' },
  { word: '된장찌개', category: '음식' },
  { word: '잡채', category: '음식' },
  { word: '파전', category: '음식' },
  { word: '순두부', category: '음식' },
  { word: '칼국수', category: '음식' },
  { word: '냉면', category: '음식' },
  { word: '짜장면', category: '음식' },
  { word: '짬뽕', category: '음식' },
  { word: '탕수육', category: '음식' },
  { word: '초밥', category: '음식' },
  { word: '라멘', category: '음식' },
  { word: '돈까스', category: '음식' },
  { word: '피자', category: '음식' },
  { word: '햄버거', category: '음식' },
  { word: '스파게티', category: '음식' },
  { word: '치킨', category: '음식' },
  { word: '삼계탕', category: '음식' },
  { word: '김밥', category: '음식' },
  { word: '만두', category: '음식' },
  { word: '붕어빵', category: '음식' },
  { word: '호떡', category: '음식' },
  { word: '팥빙수', category: '음식' },
  { word: '아이스크림', category: '음식' },
  { word: '수박', category: '음식' },
  { word: '딸기', category: '음식' },
  { word: '바나나', category: '음식' },
  { word: '샌드위치', category: '음식' },

  // 동물 (32)
  { word: '강아지', category: '동물' },
  { word: '고양이', category: '동물' },
  { word: '호랑이', category: '동물' },
  { word: '사자', category: '동물' },
  { word: '코끼리', category: '동물' },
  { word: '기린', category: '동물' },
  { word: '펭귄', category: '동물' },
  { word: '판다', category: '동물' },
  { word: '토끼', category: '동물' },
  { word: '다람쥐', category: '동물' },
  { word: '고래', category: '동물' },
  { word: '상어', category: '동물' },
  { word: '돌고래', category: '동물' },
  { word: '문어', category: '동물' },
  { word: '오징어', category: '동물' },
  { word: '거북이', category: '동물' },
  { word: '악어', category: '동물' },
  { word: '개구리', category: '동물' },
  { word: '독수리', category: '동물' },
  { word: '부엉이', category: '동물' },
  { word: '앵무새', category: '동물' },
  { word: '병아리', category: '동물' },
  { word: '얼룩말', category: '동물' },
  { word: '하마', category: '동물' },
  { word: '코뿔소', category: '동물' },
  { word: '캥거루', category: '동물' },
  { word: '원숭이', category: '동물' },
  { word: '낙타', category: '동물' },
  { word: '고슴도치', category: '동물' },
  { word: '공작새', category: '동물' },
  { word: '나비', category: '동물' },
  { word: '꿀벌', category: '동물' },

  // 사물 (32)
  { word: '스마트폰', category: '사물' },
  { word: '노트북', category: '사물' },
  { word: '텔레비전', category: '사물' },
  { word: '냉장고', category: '사물' },
  { word: '세탁기', category: '사물' },
  { word: '선풍기', category: '사물' },
  { word: '에어컨', category: '사물' },
  { word: '청소기', category: '사물' },
  { word: '우산', category: '사물' },
  { word: '안경', category: '사물' },
  { word: '손목시계', category: '사물' },
  { word: '카메라', category: '사물' },
  { word: '자전거', category: '사물' },
  { word: '자동차', category: '사물' },
  { word: '비행기', category: '사물' },
  { word: '열기구', category: '사물' },
  { word: '잠수함', category: '사물' },
  { word: '기타', category: '사물' },
  { word: '피아노', category: '사물' },
  { word: '바이올린', category: '사물' },
  { word: '마이크', category: '사물' },
  { word: '가위', category: '사물' },
  { word: '망치', category: '사물' },
  { word: '사다리', category: '사물' },
  { word: '손전등', category: '사물' },
  { word: '열쇠', category: '사물' },
  { word: '여권', category: '사물' },
  { word: '신호등', category: '사물' },
  { word: '책가방', category: '사물' },
  { word: '칫솔', category: '사물' },
  { word: '주전자', category: '사물' },
  { word: '망원경', category: '사물' },

  // 직업 (30)
  { word: '의사', category: '직업' },
  { word: '간호사', category: '직업' },
  { word: '소방관', category: '직업' },
  { word: '경찰관', category: '직업' },
  { word: '요리사', category: '직업' },
  { word: '제빵사', category: '직업' },
  { word: '선생님', category: '직업' },
  { word: '변호사', category: '직업' },
  { word: '판사', category: '직업' },
  { word: '우주비행사', category: '직업' },
  { word: '조종사', category: '직업' },
  { word: '승무원', category: '직업' },
  { word: '화가', category: '직업' },
  { word: '가수', category: '직업' },
  { word: '마술사', category: '직업' },
  { word: '사진작가', category: '직업' },
  { word: '축구선수', category: '직업' },
  { word: '야구선수', category: '직업' },
  { word: '수영선수', category: '직업' },
  { word: '농부', category: '직업' },
  { word: '어부', category: '직업' },
  { word: '목수', category: '직업' },
  { word: '건축가', category: '직업' },
  { word: '과학자', category: '직업' },
  { word: '탐정', category: '직업' },
  { word: '기자', category: '직업' },
  { word: '아나운서', category: '직업' },
  { word: '미용사', category: '직업' },
  { word: '바리스타', category: '직업' },
  { word: '프로그래머', category: '직업' },

  // 행동 (30)
  { word: '달리기', category: '행동' },
  { word: '수영', category: '행동' },
  { word: '줄넘기', category: '행동' },
  { word: '양치질', category: '행동' },
  { word: '낮잠', category: '행동' },
  { word: '요리', category: '행동' },
  { word: '설거지', category: '행동' },
  { word: '청소', category: '행동' },
  { word: '낚시', category: '행동' },
  { word: '등산', category: '행동' },
  { word: '캠핑', category: '행동' },
  { word: '스키', category: '행동' },
  { word: '스케이트', category: '행동' },
  { word: '볼링', category: '행동' },
  { word: '배드민턴', category: '행동' },
  { word: '탁구', category: '행동' },
  { word: '사진찍기', category: '행동' },
  { word: '노래부르기', category: '행동' },
  { word: '춤추기', category: '행동' },
  { word: '박수', category: '행동' },
  { word: '하품', category: '행동' },
  { word: '재채기', category: '행동' },
  { word: '숨바꼭질', category: '행동' },
  { word: '줄다리기', category: '행동' },
  { word: '독서', category: '행동' },
  { word: '운전', category: '행동' },
  { word: '세수', category: '행동' },
  { word: '스트레칭', category: '행동' },
  { word: '악수', category: '행동' },
  { word: '윙크', category: '행동' },

  // 장소·자연 (30)
  { word: '무지개', category: '장소·자연' },
  { word: '해바라기', category: '장소·자연' },
  { word: '벚꽃', category: '장소·자연' },
  { word: '선인장', category: '장소·자연' },
  { word: '눈사람', category: '장소·자연' },
  { word: '화산', category: '장소·자연' },
  { word: '폭포', category: '장소·자연' },
  { word: '사막', category: '장소·자연' },
  { word: '무인도', category: '장소·자연' },
  { word: '바닷가', category: '장소·자연' },
  { word: '놀이터', category: '장소·자연' },
  { word: '놀이공원', category: '장소·자연' },
  { word: '관람차', category: '장소·자연' },
  { word: '동물원', category: '장소·자연' },
  { word: '도서관', category: '장소·자연' },
  { word: '영화관', category: '장소·자연' },
  { word: '편의점', category: '장소·자연' },
  { word: '지하철', category: '장소·자연' },
  { word: '공항', category: '장소·자연' },
  { word: '병원', category: '장소·자연' },
  { word: '소방서', category: '장소·자연' },
  { word: '우체국', category: '장소·자연' },
  { word: '등대', category: '장소·자연' },
  { word: '피라미드', category: '장소·자연' },
  { word: '이글루', category: '장소·자연' },
  { word: '성', category: '장소·자연' },
  { word: '다리', category: '장소·자연' },
  { word: '동굴', category: '장소·자연' },
  { word: '오로라', category: '장소·자연' },
  { word: '번개', category: '장소·자연' },
];

const HANGUL_CHOSEONG = [
  'ㄱ',
  'ㄲ',
  'ㄴ',
  'ㄷ',
  'ㄸ',
  'ㄹ',
  'ㅁ',
  'ㅂ',
  'ㅃ',
  'ㅅ',
  'ㅆ',
  'ㅇ',
  'ㅈ',
  'ㅉ',
  'ㅊ',
  'ㅋ',
  'ㅌ',
  'ㅍ',
  'ㅎ',
];

const ALLOWED_COLORS = new Set([
  '#111827',
  '#EF4444',
  '#F97316',
  '#EAB308',
  '#22C55E',
  '#3B82F6',
  '#8B5CF6',
  '#EC4899',
  '#92400E',
  '#FFFFFF',
]);

const MAX_STROKES_PER_ROUND = 280;
const MAX_POINTS_PER_STROKE = 1600;
const MAX_TOTAL_POINTS_PER_ROUND = 16000;

export interface CatchMindRoundWinnerInfo {
  seatIndex: number;
  playerId: string;
  name: string;
  points: number;
  order: number;
}

export interface CatchMindRoundSummary {
  roundNumber: number;
  drawerSeatIndex: number;
  drawerName: string;
  word: string;
  category: string;
  reason: 'solved' | 'timeout' | 'skip' | 'drawer_disconnected';
  winners: CatchMindRoundWinnerInfo[];
  drawerPoints: number;
}

export interface CatchMindSeat {
  seatIndex: number;
  playerId: string;
  name: string;
  chips: number;
  isBot: boolean;
  connected: boolean;
  inRound: boolean;
  totalScore: number;
  roundScoreDelta: number;
  guessedThisRound: boolean;
  lastActionText: string | null;
}

export interface CatchMindState {
  roomId: string;
  hostId: string;
  roomName: string;
  maxSeats: number;
  ante: number;
  startingChips: number;
  turnTimeoutSec: number;
  rules: CatchMindRules;
  matchNumber: number;
  roundNumber: number;
  maxRounds: number;
  phase: CatchMindPhase;
  paused: boolean;
  seats: (CatchMindSeat | null)[];
  pot: number;
  drawerSeatIndex: number;
  wordChoices: CatchMindWordEntry[];
  currentWord: string;
  currentCategory: string;
  hintLevel: 0 | 1 | 2;
  strokes: CatchMindStroke[];
  strokeSeq: number;
  roundWinners: CatchMindRoundWinnerInfo[];
  drawerRoundPoints: number;
  wrongGuesses: { id: string; seatIndex: number; playerName: string; text: string; timestamp: number }[];
  lastRoundSummary: CatchMindRoundSummary | null;
  winnerIds: string[];
  winnerNames: string[];
  turnDeadline: number | null;
  roundStartedAt: number | null;
  lastEventBanner: string | null;
  actionSeq: number;
  lastSoundEvent: {
    seq: number;
    kind: 'word_pick' | 'draw_start' | 'hint' | 'correct' | 'timeout' | 'match_win';
  } | null;
  handLogs: HandLogEntry[];
}

function logCatchMind(state: CatchMindState, text: string, kind: HandLogEntry['kind'] = 'info'): void {
  state.handLogs.push({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    text,
    kind,
    timestamp: Date.now(),
  });
  if (state.handLogs.length > 60) {
    state.handLogs.splice(0, state.handLogs.length - 60);
  }
}

export function normalizeCatchMindText(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/\s+/g, '')
    .toLowerCase();
}

export function catchMindTextContainsWord(rawText: string, targetWord: string): boolean {
  const normWord = normalizeCatchMindText(targetWord);
  if (!normWord) return false;
  const normText = normalizeCatchMindText(rawText);
  return normText.length > 0 && normText.includes(normWord);
}

export function getKoreanChoseong(ch: string): string {
  if (!ch) return '';
  const code = ch.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) {
    const idx = Math.floor((code - 0xac00) / 588);
    return HANGUL_CHOSEONG[idx] ?? ch;
  }
  return ch;
}

export function buildCatchMindHintMask(word: string, hintLevel: 0 | 1 | 2): string {
  const trimmed = word.trim();
  if (!trimmed) return '';
  const chars = Array.from(trimmed);
  if (hintLevel === 0) return '';
  if (hintLevel === 1) {
    return chars.map((ch) => (ch === ' ' ? ' ' : '_')).join(' ');
  }
  return chars
    .map((ch, idx) => {
      if (ch === ' ') return ' ';
      if (idx === 0) return getKoreanChoseong(ch);
      return '_';
    })
    .join(' ');
}

export function createCatchMindState(params: {
  roomId: string;
  hostId: string;
  roomName: string;
  maxSeats: number;
  ante: number;
  startingChips: number;
  turnTimeoutSec: number;
  rules?: Partial<CatchMindRules>;
  seats: (CatchMindSeat | null)[];
}): CatchMindState {
  const drawSecRaw = Math.round(Number(params.rules?.drawTimeSec) || DEFAULT_CATCH_MIND_RULES.drawTimeSec);
  const drawTimeSec = Math.max(60, Math.min(90, drawSecRaw));
  const lapCount: 1 | 2 = params.rules?.lapCount === 2 ? 2 : 1;
  return {
    roomId: params.roomId,
    hostId: params.hostId,
    roomName: params.roomName,
    maxSeats: params.maxSeats,
    ante: params.ante,
    startingChips: params.startingChips,
    turnTimeoutSec: params.turnTimeoutSec,
    rules: {
      drawTimeSec,
      lapCount,
      allowMultipleCorrect: Boolean(params.rules?.allowMultipleCorrect),
    },
    matchNumber: 0,
    roundNumber: 0,
    maxRounds: 0,
    phase: 'WAITING',
    paused: false,
    seats: params.seats,
    pot: 0,
    drawerSeatIndex: -1,
    wordChoices: [],
    currentWord: '',
    currentCategory: '',
    hintLevel: 0,
    strokes: [],
    strokeSeq: 0,
    roundWinners: [],
    drawerRoundPoints: 0,
    wrongGuesses: [],
    lastRoundSummary: null,
    winnerIds: [],
    winnerNames: [],
    turnDeadline: null,
    roundStartedAt: null,
    lastEventBanner: null,
    actionSeq: 0,
    lastSoundEvent: null,
    handLogs: [],
  };
}

function getDrawerEligibleIndices(state: CatchMindState): number[] {
  const humans = state.seats
    .filter((s): s is CatchMindSeat => Boolean(s && s.inRound && !s.isBot))
    .map((s) => s.seatIndex);
  if (humans.length > 0) return humans;
  return state.seats
    .filter((s): s is CatchMindSeat => Boolean(s && s.inRound))
    .map((s) => s.seatIndex);
}

function pickNextDrawerSeatIndex(state: CatchMindState): number {
  const eligible = getDrawerEligibleIndices(state);
  if (eligible.length === 0) return -1;
  if (state.drawerSeatIndex < 0) return eligible[0];
  const nextAfter = eligible.find((idx) => idx > state.drawerSeatIndex);
  return nextAfter ?? eligible[0];
}

function sampleWordChoices(rand: (n: number) => number, excludeWord?: string): CatchMindWordEntry[] {
  const pool = CATCH_MIND_WORDS.filter((entry) => entry.word !== excludeWord);
  const chosen: CatchMindWordEntry[] = [];
  const used = new Set<string>();
  let guard = 0;
  while (chosen.length < 3 && guard < 100) {
    guard++;
    const candidate = pool[rand(pool.length)];
    if (!candidate || used.has(candidate.word)) continue;
    used.add(candidate.word);
    chosen.push(candidate);
  }
  return chosen;
}

function setupCatchMindRound(state: CatchMindState, rand: (n: number) => number): boolean {
  const nextDrawer = pickNextDrawerSeatIndex(state);
  if (nextDrawer === -1) return false;

  const prevWord = state.currentWord;
  state.drawerSeatIndex = nextDrawer;
  state.wordChoices = sampleWordChoices(rand, prevWord);
  state.currentWord = '';
  state.currentCategory = '';
  state.hintLevel = 0;
  state.strokes = [];
  state.roundWinners = [];
  state.drawerRoundPoints = 0;
  state.wrongGuesses = [];
  state.roundStartedAt = null;
  state.phase = 'WORD_SELECT';
  state.turnDeadline = Date.now() + 10_000;

  for (const s of state.seats) {
    if (!s) continue;
    s.roundScoreDelta = 0;
    s.guessedThisRound = false;
    s.lastActionText = s.seatIndex === nextDrawer ? '제시어 선택 중' : '그림 대기';
  }

  const drawerName = state.seats[nextDrawer]?.name ?? '출제자';
  state.lastEventBanner = `라운드 ${state.roundNumber}/${state.maxRounds} · ${drawerName}님 제시어 선택 중 (10초)`;
  state.actionSeq += 1;
  state.lastSoundEvent = { seq: state.actionSeq, kind: 'word_pick' };
  logCatchMind(state, `라운드 ${state.roundNumber}/${state.maxRounds} 출제자: ${drawerName}`, 'info');
  return true;
}

export function startCatchMindMatch(
  state: CatchMindState,
  rand: (n: number) => number = (n) => Math.floor(Math.random() * n)
): { started: boolean } {
  const activeSeats = state.seats.filter((s): s is CatchMindSeat => Boolean(s && s.chips > 0));
  if (activeSeats.length < 2) {
    state.phase = 'WAITING';
    return { started: false };
  }

  state.pot = 0;
  for (const seat of state.seats) {
    if (!seat) continue;
    if (seat.chips > 0) {
      const antePaid = Math.min(seat.chips, state.ante);
      seat.chips -= antePaid;
      state.pot += antePaid;
      seat.inRound = true;
    } else {
      seat.inRound = false;
    }
    seat.totalScore = 0;
    seat.roundScoreDelta = 0;
    seat.guessedThisRound = false;
    seat.lastActionText = null;
  }

  const humanDrawers = state.seats.filter((s): s is CatchMindSeat => Boolean(s && s.inRound && !s.isBot)).length;
  const baseRoundsPerLap =
    humanDrawers >= 2 ? humanDrawers : humanDrawers === 1 ? Math.min(3, activeSeats.length) : activeSeats.length;

  state.matchNumber += 1;
  state.roundNumber = 1;
  state.maxRounds = Math.max(2, baseRoundsPerLap * state.rules.lapCount);
  state.drawerSeatIndex = -1;
  state.lastRoundSummary = null;
  state.winnerIds = [];
  state.winnerNames = [];

  if (!setupCatchMindRound(state, rand)) {
    state.phase = 'WAITING';
    return { started: false };
  }
  return { started: true };
}

export function selectCatchMindWord(
  state: CatchMindState,
  seatIndex: number,
  choiceIndex: number
): { ok: boolean; error?: string } {
  if (state.paused) return { ok: false, error: '게임이 일시정지 중입니다.' };
  if (state.phase !== 'WORD_SELECT') return { ok: false, error: '제시어 선택 단계가 아닙니다.' };
  if (seatIndex !== state.drawerSeatIndex) return { ok: false, error: '현재 출제자만 제시어를 선택할 수 있습니다.' };
  if (!Number.isInteger(choiceIndex) || choiceIndex < 0 || choiceIndex >= state.wordChoices.length) {
    return { ok: false, error: '올바른 제시어 번호가 아닙니다.' };
  }

  const picked = state.wordChoices[choiceIndex];
  state.currentWord = picked.word;
  state.currentCategory = picked.category;
  state.hintLevel = 0;
  state.strokes = [];
  state.roundWinners = [];
  state.drawerRoundPoints = 0;
  state.wrongGuesses = [];
  state.phase = 'DRAWING';
  const now = Date.now();
  state.roundStartedAt = now;
  state.turnDeadline = now + state.rules.drawTimeSec * 1000;

  const drawer = state.seats[seatIndex];
  if (drawer) drawer.lastActionText = '출제 중 🎨';
  for (const s of state.seats) {
    if (s && s.inRound && s.seatIndex !== seatIndex) {
      s.lastActionText = '추측 중 💭';
    }
  }

  state.lastEventBanner = `${drawer?.name ?? '출제자'}님이 그림을 그리기 시작했습니다! (${picked.category})`;
  state.actionSeq += 1;
  state.lastSoundEvent = { seq: state.actionSeq, kind: 'draw_start' };
  logCatchMind(state, `그림 시작 (주제: ${picked.category})`, 'action');
  return { ok: true };
}

function sanitizePoints(rawPoints: unknown): number[] {
  if (!Array.isArray(rawPoints)) return [];
  const out: number[] = [];
  const limit = Math.min(rawPoints.length, 400);
  for (let i = 0; i + 1 < limit; i += 2) {
    const xRaw = Number(rawPoints[i]);
    const yRaw = Number(rawPoints[i + 1]);
    if (!Number.isFinite(xRaw) || !Number.isFinite(yRaw)) continue;
    // Accept either 0..1 float OR 0..1000 int; normalize cleanly to 0..1000 int
    const x = Math.max(0, Math.min(1000, Math.round(xRaw > 1 ? xRaw : xRaw * 1000)));
    const y = Math.max(0, Math.min(1000, Math.round(yRaw > 1 ? yRaw : yRaw * 1000)));
    out.push(x, y);
  }
  return out;
}

function countTotalPoints(strokes: CatchMindStroke[]): number {
  let sum = 0;
  for (const st of strokes) sum += st.points.length;
  return sum;
}

export function applyCatchMindDrawOp(
  state: CatchMindState,
  seatIndex: number,
  rawOp: CatchMindDrawOp
): { ok: boolean; error?: string; sanitizedOp?: CatchMindDrawOp } {
  if (state.paused) return { ok: false, error: '게임이 일시정지 중입니다.' };
  if (state.phase !== 'DRAWING') return { ok: false, error: '그리기 단계가 아닙니다.' };
  if (seatIndex !== state.drawerSeatIndex) return { ok: false, error: '현재 출제자만 그릴 수 있습니다.' };

  if (rawOp.op === 'clear') {
    state.strokes = [];
    state.strokeSeq += 1;
    return { ok: true, sanitizedOp: { op: 'clear' } };
  }

  if (rawOp.op === 'undo') {
    if (state.strokes.length > 0) {
      state.strokes.pop();
      state.strokeSeq += 1;
    }
    return { ok: true, sanitizedOp: { op: 'undo' } };
  }

  if (rawOp.op === 'start') {
    const strokeId = String(rawOp.strokeId || `${Date.now()}-${state.strokeSeq}`).slice(0, 32);
    const eraser = Boolean(rawOp.eraser);
    const color = eraser
      ? '#FFFFFF'
      : ALLOWED_COLORS.has(String(rawOp.color || ''))
        ? String(rawOp.color)
        : '#111827';
    const width = Math.max(2, Math.min(28, Math.round(Number(rawOp.width) || 6)));
    const pts = sanitizePoints(rawOp.points);
    if (pts.length < 2) return { ok: false, error: '유효한 좌표가 없습니다.' };

    if (state.strokes.length >= MAX_STROKES_PER_ROUND) {
      state.strokes.shift();
    }
    state.strokes.push({
      id: strokeId,
      color,
      width,
      eraser,
      points: pts,
    });
    state.strokeSeq += 1;
    return {
      ok: true,
      sanitizedOp: { op: 'start', strokeId, color, width, eraser, points: pts },
    };
  }

  if (rawOp.op === 'append') {
    const strokeId = String(rawOp.strokeId || '').slice(0, 32);
    const target = [...state.strokes].reverse().find((s) => s.id === strokeId);
    if (!target) return { ok: false, error: '스트로크를 찾을 수 없습니다.' };
    const pts = sanitizePoints(rawOp.points);
    if (pts.length < 2) return { ok: true, sanitizedOp: { op: 'append', strokeId, points: [] } };
    if (target.points.length >= MAX_POINTS_PER_STROKE * 2 || countTotalPoints(state.strokes) >= MAX_TOTAL_POINTS_PER_ROUND * 2) {
      return { ok: false, error: '라운드 최대 그림 용량에 도달했습니다.' };
    }
    for (let i = 0; i < pts.length; i++) {
      target.points.push(pts[i]);
    }
    state.strokeSeq += 1;
    return {
      ok: true,
      sanitizedOp: { op: 'append', strokeId, points: pts },
    };
  }

  return { ok: false, error: '지원하지 않는 그리기 명령입니다.' };
}

export function advanceCatchMindHints(state: CatchMindState, now = Date.now()): { changed: boolean; hintLevel: 0 | 1 | 2 } {
  if (state.phase !== 'DRAWING' || state.paused || !state.turnDeadline) {
    return { changed: false, hintLevel: state.hintLevel };
  }
  const remaining = Math.max(0, state.turnDeadline - now);
  let nextLevel: 0 | 1 | 2 = state.hintLevel;
  if (remaining <= 15_000 && nextLevel < 2) {
    nextLevel = 2;
  } else if (remaining <= 30_000 && nextLevel < 1) {
    nextLevel = 1;
  }

  if (nextLevel !== state.hintLevel) {
    state.hintLevel = nextLevel;
    state.actionSeq += 1;
    state.lastSoundEvent = { seq: state.actionSeq, kind: 'hint' };
    state.lastEventBanner =
      nextLevel === 1
        ? `💡 30초 힌트! ${Array.from(state.currentWord.trim()).length}글자 (${state.currentCategory})`
        : `💡 15초 초성 힌트! 첫 글자 초성 '${getKoreanChoseong(Array.from(state.currentWord.trim())[0] || '')}' 공개!`;
    logCatchMind(state, state.lastEventBanner, 'info');
    return { changed: true, hintLevel: nextLevel };
  }
  return { changed: false, hintLevel: state.hintLevel };
}

function settleCatchMindMatch(state: CatchMindState): void {
  state.phase = 'GAME_OVER';
  state.turnDeadline = null;
  const participants = state.seats.filter((s): s is CatchMindSeat => Boolean(s && s.inRound));

  if (participants.length === 0) {
    state.winnerIds = [];
    state.winnerNames = [];
    return;
  }

  let bestScore = -Infinity;
  for (const s of participants) {
    if (s.totalScore > bestScore) bestScore = s.totalScore;
  }
  const winners = participants.filter((s) => s.totalScore === bestScore);
  state.winnerIds = winners.map((w) => w.playerId);
  state.winnerNames = winners.map((w) => w.name);

  if (state.pot > 0 && winners.length > 0) {
    const share = Math.floor(state.pot / winners.length);
    let rem = state.pot - share * winners.length;
    for (const w of winners) {
      w.chips += share + (rem > 0 ? 1 : 0);
      if (rem > 0) rem -= 1;
    }
    state.pot = 0;
  }

  state.lastEventBanner = `🏆 ${state.winnerNames.join(', ')} 우승! (${bestScore}점)`;
  state.actionSeq += 1;
  state.lastSoundEvent = { seq: state.actionSeq, kind: 'match_win' };
  logCatchMind(state, `매치 종료! 최종 우승: ${state.winnerNames.join(', ')} (${bestScore}점)`, 'win');
}

export function finishCatchMindRound(
  state: CatchMindState,
  reason: 'solved' | 'timeout' | 'skip' | 'drawer_disconnected'
): void {
  if (state.phase === 'ROUND_END' || state.phase === 'GAME_OVER' || state.phase === 'WAITING') return;

  const drawer = state.seats[state.drawerSeatIndex];
  state.lastRoundSummary = {
    roundNumber: state.roundNumber,
    drawerSeatIndex: state.drawerSeatIndex,
    drawerName: drawer?.name ?? '출제자',
    word: state.currentWord || state.wordChoices[0]?.word || '',
    category: state.currentCategory || state.wordChoices[0]?.category || '사물',
    reason,
    winners: [...state.roundWinners],
    drawerPoints: state.drawerRoundPoints,
  };

  if (reason === 'timeout') {
    state.lastEventBanner = `⏰ 시간 종료! 정답은 [${state.lastRoundSummary.word}] 였습니다.`;
    state.actionSeq += 1;
    state.lastSoundEvent = { seq: state.actionSeq, kind: 'timeout' };
    logCatchMind(state, `시간 초과 — 정답: ${state.lastRoundSummary.word}`, 'info');
  } else if (reason === 'drawer_disconnected') {
    state.lastEventBanner = `출제자 연결 끊김으로 라운드 종료 (정답: ${state.lastRoundSummary.word})`;
    logCatchMind(state, state.lastEventBanner, 'info');
  } else if (reason === 'skip') {
    state.lastEventBanner = `라운드 스킵 · 정답: [${state.lastRoundSummary.word}]`;
  } else if (state.roundWinners.length > 0) {
    const first = state.roundWinners[0];
    state.lastEventBanner = `🎉 ${first.name}님 정답! [${state.lastRoundSummary.word}]`;
  }

  state.turnDeadline = null;
  if (state.roundNumber >= state.maxRounds) {
    settleCatchMindMatch(state);
  } else {
    state.phase = 'ROUND_END';
  }
}

export function startNextCatchMindRound(
  state: CatchMindState,
  rand: (n: number) => number = (n) => Math.floor(Math.random() * n)
): { started: boolean } {
  if (state.phase !== 'ROUND_END') return { started: false };
  const inRoundCount = state.seats.filter((s) => Boolean(s && s.inRound)).length;
  if (inRoundCount < 2 || state.roundNumber >= state.maxRounds) {
    settleCatchMindMatch(state);
    return { started: false };
  }
  state.roundNumber += 1;
  return { started: setupCatchMindRound(state, rand) };
}

export function submitCatchMindGuess(
  state: CatchMindState,
  seatIndex: number,
  rawGuess: string
): {
  ok: boolean;
  error?: string;
  matched?: boolean;
  alreadyGuessed?: boolean;
  blocked?: boolean;
  pointsAwarded?: number;
  drawerBonus?: number;
  roundEnded?: boolean;
} {
  if (state.paused) return { ok: false, error: '게임이 일시정지 중입니다.' };
  if (state.phase !== 'DRAWING') return { ok: false, error: '지금은 정답 입력 시간이 아닙니다.' };
  const seat = state.seats[seatIndex];
  if (!seat || !seat.inRound) return { ok: false, error: '참가 중인 플레이어만 정답을 입력할 수 있습니다.' };
  if (seatIndex === state.drawerSeatIndex) return { ok: false, error: '출제자는 정답을 입력할 수 없습니다.' };

  const clean = String(rawGuess || '').trim().slice(0, 60);
  if (!clean) return { ok: false, error: '정답을 입력하세요.' };

  if (seat.guessedThisRound) {
    // Already solved in allowMultipleCorrect mode: ignore so the word is never echoed to chat
    return { ok: true, matched: false, alreadyGuessed: true };
  }

  if (normalizeCatchMindText(clean) === normalizeCatchMindText(state.currentWord)) {
    const order = state.roundWinners.length + 1;
    const guesserPts = order === 1 ? 3 : order === 2 ? 2 : 1;
    const drawerPts = order === 1 ? 2 : 1;

    seat.guessedThisRound = true;
    seat.totalScore += guesserPts;
    seat.roundScoreDelta += guesserPts;
    seat.lastActionText = `정답! +${guesserPts}점`;

    const drawer = state.seats[state.drawerSeatIndex];
    if (drawer && drawer.inRound) {
      drawer.totalScore += drawerPts;
      drawer.roundScoreDelta += drawerPts;
      state.drawerRoundPoints += drawerPts;
      drawer.lastActionText = `출제 +${state.drawerRoundPoints}점`;
    }

    state.roundWinners.push({
      seatIndex,
      playerId: seat.playerId,
      name: seat.name,
      points: guesserPts,
      order,
    });

    state.actionSeq += 1;
    state.lastSoundEvent = { seq: state.actionSeq, kind: 'correct' };
    logCatchMind(
      state,
      `🎉 ${seat.name} 정답 (+${guesserPts}점) / 출제자 ${drawer?.name ?? ''} (+${drawerPts}점)`,
      'win'
    );

    const remainingGuessers = state.seats.filter(
      (s) => Boolean(s && s.inRound && s.seatIndex !== state.drawerSeatIndex && !s.guessedThisRound)
    );
    const shouldEnd = !state.rules.allowMultipleCorrect || remainingGuessers.length === 0;

    if (shouldEnd) {
      finishCatchMindRound(state, 'solved');
    } else {
      state.lastEventBanner = `🎉 ${seat.name}님 정답! (+${guesserPts}점) · 추가 정답 진행 중!`;
    }

    return {
      ok: true,
      matched: true,
      pointsAwarded: guesserPts,
      drawerBonus: drawerPts,
      roundEnded: shouldEnd,
    };
  }

  if (catchMindTextContainsWord(clean, state.currentWord)) {
    // Block substring leaks from entering wrongGuesses or public lastActionText
    return { ok: true, matched: false, blocked: true };
  }

  state.wrongGuesses.push({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    seatIndex,
    playerName: seat.name,
    text: clean,
    timestamp: Date.now(),
  });
  if (state.wrongGuesses.length > 25) {
    state.wrongGuesses.splice(0, state.wrongGuesses.length - 25);
  }
  seat.lastActionText = clean.slice(0, 12);

  return { ok: true, matched: false };
}

export function forfeitCatchMindSeat(state: CatchMindState, seatIndex: number): void {
  const seat = state.seats[seatIndex];
  if (!seat) return;
  seat.inRound = false;

  const remaining = state.seats.filter((s): s is CatchMindSeat => Boolean(s && s.inRound));
  if (state.phase === 'WAITING' || state.phase === 'GAME_OVER') return;

  if (remaining.length < 2) {
    if (remaining.length === 1 && state.pot > 0) {
      remaining[0].chips += state.pot;
      state.pot = 0;
      state.winnerIds = [remaining[0].playerId];
      state.winnerNames = [remaining[0].name];
      state.phase = 'GAME_OVER';
      state.turnDeadline = null;
      state.lastEventBanner = `${remaining[0].name}님 단독 승리!`;
      return;
    }
    if (state.pot > 0) {
      seat.chips += state.pot;
      state.pot = 0;
    }
    state.phase = 'WAITING';
    state.turnDeadline = null;
    return;
  }

  if (seatIndex === state.drawerSeatIndex && (state.phase === 'WORD_SELECT' || state.phase === 'DRAWING')) {
    finishCatchMindRound(state, 'drawer_disconnected');
  }
}

export function chooseCatchMindBotGuess(
  state: CatchMindState,
  _seatIndex: number,
  rand: (n: number) => number = (n) => Math.floor(Math.random() * n)
): string {
  // Bots give plausible wrong guesses from the same category (or general pool),
  // and once hintLevel === 2 & strokes exist, have a gentle ~22% chance to solve so solo play feels lively.
  const sameCategory = CATCH_MIND_WORDS.filter(
    (w) => w.category === state.currentCategory && w.word !== state.currentWord
  );
  if (state.hintLevel >= 2 && state.strokes.length >= 2 && rand(100) < 22) {
    return state.currentWord;
  }
  const pool = sameCategory.length > 0 ? sameCategory : CATCH_MIND_WORDS;
  return pool[rand(pool.length)]?.word ?? '사과';
}
