import type { HandLogEntry } from '../poker/types.ts';

export type LiarPhase = 'WAITING' | 'WORD_CHECK' | 'HINTING' | 'VOTING' | 'LIAR_GUESS' | 'ROUND_END';

export interface LiarWordEntry {
  word: string;
  clues: string[];
}

export interface LiarCategory {
  id: string;
  nameKo: string;
  liarSafeClues: string[];
  words: LiarWordEntry[];
}

export const LIAR_CATEGORIES: LiarCategory[] = [
  {
    id: 'food',
    nameKo: '음식 · 요리',
    liarSafeClues: [
      '어린 시절부터 많이 접해본 음식이에요.',
      '사람들마다 선호하는 스타일이 살짝 달라요.',
      '배고플 때 생각나고 은근히 중독성 있어요.',
      '식당이나 배달로도 자주 시켜 먹는 메뉴죠.',
    ],
    words: [
      { word: '떡볶이', clues: ['빨간 소스가 핵심이에요.', '길거리나 분식집에서 자주 파는 메뉴입니다.', '치즈나 어묵을 곁들이면 더 맛있어요.', '매콤달콤해서 야식으로 최고죠.'] },
      { word: '삼겹살', clues: ['불판 위에서 지글지글 구워 먹어요.', '상추나 깻잎에 싸 먹으면 환상적입니다.', '회식 자리 단골 메뉴로 꼽히죠.', '고소한 지방과 살코기 비율이 중요해요.'] },
      { word: '초밥', clues: ['한 입 크기로 정갈하게 나와요.', '신선한 재료 상태가 맛을 좌우합니다.', '간장이나 와사비와 함께 즐겨요.', '회전 레일 위에서 골라 먹기도 하죠.'] },
      { word: '치킨', clues: ['바삭한 겉면 식감이 정말 좋아요.', '맥주나 탄산음료와 궁합이 완벽합니다.', '양념 반 후라이드 반 고민이 따라와요.', '한국인이 가장 사랑하는 야식 중 하나예요.'] },
      { word: '짜장면', clues: ['춘장 베이스의 진한 소스가 특징이에요.', '단무지와 양파가 꼭 옆에 따라옵니다.', '이사하는 날 빠지지 않고 먹는 음식이죠.', '비벼 먹어야 제맛이 납니다.'] },
      { word: '피자', clues: ['둥글고 얇거나 도톰한 도우 위에 토핑이 올라가요.', '여러 조각으로 나눠 먹기 좋아 파티에 딱입니다.', '쭉 늘어나는 치즈가 포인트예요.', '오븐에서 갓 나왔을 때가 제일 맛있죠.'] },
    ],
  },
  {
    id: 'animal',
    nameKo: '동물 · 생물',
    liarSafeClues: [
      '다큐멘터리나 동물원에서도 볼 수 있는 특징이 있어요.',
      '생각보다 개성이 뚜렷하고 인상 깊은 모습입니다.',
      '먹이나 서식지 환경에 따라 행동이 독특해요.',
      '이름을 들으면 바로 특징적인 실루엣이 떠올라요.',
    ],
    words: [
      { word: '펭귄', clues: ['추운 지역 얼음 위를 뒤뚱뒤뚱 걸어다녀요.', '새이지만 하늘을 날지 못하고 수영을 잘합니다.', '검은색과 흰색 턱시도 같은 깃털을 가졌어요.', '무리 지어 체온을 나누며 살아갑니다.'] },
      { word: '고양이', clues: ['조용히 사뿐사뿐 걷고 높은 곳을 좋아해요.', '혼자만의 시간을 중요하게 여기는 편입니다.', '수염과 예민한 귀를 가지고 있어요.', '박스를 보면 그냥 지나치지 못합니다.'] },
      { word: '코끼리', clues: ['육지 동물 중 덩치가 어마어마하게 큽니다.', '긴 기관을 손처럼 자유자재로 사용해요.', '큰 귀로 부채질을 하며 열을 식힙니다.', '기억력이 매우 뛰어나다고 알려져 있어요.'] },
      { word: '판다', clues: ['대나무를 하루 종일 씹어 먹는 모습이 유명해요.', '눈 주위 까만 무늬가 가장 큰 매력입니다.', '느긋하고 둥글둥글한 움직임이 귀여워요.', '흑백 두 가지 색깔 조합을 가졌습니다.'] },
      { word: '독수리', clues: ['하늘 높은 곳에서 시력이 엄청나게 좋아요.', '날개를 펼치면 위엄이 느껴지는 맹금류입니다.', '날카로운 발톱과 부리를 지녔어요.', '상징적인 마크나 엠블럼에도 자주 쓰입니다.'] },
      { word: '돌고래', clues: ['지능이 높고 바다에서 점프를 즐겨요.', '초음파를 이용해 서로 소통하고 길을 찾습니다.', '무리를 지어 배 옆을 헤엄치기도 해요.', '아쿠아리움이나 바다 투어에서 인기 만점입니다.'] },
    ],
  },
  {
    id: 'place',
    nameKo: '장소 · 공간',
    liarSafeClues: [
      '주말이나 특정 시간대에 사람들이 꽤 붐비는 편이에요.',
      '누구와 가느냐에 따라 분위기가 달라지는 곳입니다.',
      '한 번 방문하면 시간이 금방 지나가는 공간이에요.',
      '도심이나 여행지에서도 쉽게 찾을 수 있습니다.',
    ],
    words: [
      { word: '영화관', clues: ['어두운 공간에서 커다란 화면에 집중하게 돼요.', '달콤하거나 짭짤한 간식을 들고 들어갑니다.', '상영 전에는 휴대폰을 무음으로 해야 해요.', '사운드가 웅장해서 몰입감이 뛰어납니다.'] },
      { word: '놀이공원', clues: ['신나는 음악과 알록달록한 풍경이 가득해요.', '높고 빠른 기구를 타면 스릴을 느낍니다.', '머리띠 같은 소품을 쓰고 다니는 사람이 많아요.', '폐장 시간에는 화려한 불빛 퍼레이드가 열립니다.'] },
      { word: '도서관', clues: ['발소리마저 조심해야 하는 고요한 공간이에요.', '수많은 자료가 분류별로 꽂혀 있습니다.', '시험 기간이면 자리 잡기가 꽤 치열해져요.', '누구나 무료로 지식과 이야기를 접할 수 있죠.'] },
      { word: '찜질방', clues: ['편한 반팔 반바지 옷으로 갈아입고 들어가요.', '따뜻하거나 뜨거운 방에서 땀을 쭉 뺍니다.', '구운 계란과 시원한 식혜가 공식 코스예요.', '바닥에 누워 쉬며 하룻밤을 보내기도 합니다.'] },
      { word: '공항', clues: ['큰 캐리어를 끌고 이동하는 사람들로 가득해요.', '여권과 탑승권을 꼭 챙겨야 통과할 수 있습니다.', '떠나기 전 설렘과 기대감이 공존하는 곳이에요.', '면세 쇼핑과 출국 심사가 이루어집니다.'] },
      { word: '캠핑장', clues: ['자연 속에서 직접 잠자리를 설치해요.', '저녁이 되면 불멍을 하며 고기를 구워 먹습니다.', '아침에 맑은 공기와 새소리를 들을 수 있어요.', '장비를 하나둘 모으는 재미가 쏠쏠합니다.'] },
    ],
  },
  {
    id: 'job',
    nameKo: '직업 · 역할',
    liarSafeClues: [
      '전문성과 경험이 쌓일수록 빛을 발하는 직업이에요.',
      '현장 상황에 따라 순발력과 판단력이 중요합니다.',
      '드라마나 영화에서도 단골로 등장하는 직업군이에요.',
      '많은 사람들의 일상이나 안전과 밀접하게 연결돼 있죠.',
    ],
    words: [
      { word: '소방관', clues: ['사이렌 소리가 울리면 가장 먼저 현장으로 출동해요.', '무거운 보호 장비와 헬멧을 착용하고 일합니다.', '위급한 상황에서 생명을 구하는 영웅이에요.', '화재 진압과 구조 활동이 주 임무입니다.'] },
      { word: '셰프', clues: ['주방의 지휘자이자 요리의 완성을 책임져요.', '재료 손질과 불 조절 감각이 뛰어납니다.', '하얀 조리복과 높은 모자가 상징이에요.', '새로운 레시피와 플레이팅을 연구합니다.'] },
      { word: '탐정', clues: ['작은 단서들을 모아 숨겨진 진실을 파헤쳐요.', '추리력과 관찰력이 남달라야 합니다.', '미궁에 빠진 사건을 해결하는 데 특화됐어요.', '돋보기나 트렌치코트 이미지가 떠오르죠.'] },
      { word: '우주비행사', clues: ['중력이 거의 없는 환경에서 임무를 수행해요.', '특수 제작된 두꺼운 헬멧과 슈트를 입습니다.', '엄청난 체력 테스트와 훈련을 통과해야 해요.', '지구 밖에서 푸른 행성을 내려다볼 수 있습니다.'] },
      { word: '마술사', clues: ['손기술과 심리 트릭으로 관객을 놀라게 해요.', '모자나 카드, 비둘기 같은 소품을 활용합니다.', '눈 깜짝할 사이에 불가능해 보이는 장면을 만들어요.', '무대 위 화려한 쇼맨십이 생명입니다.'] },
      { word: '프로게이머', clues: ['엄청난 반응 속도와 전략적 두뇌 회전이 필요해요.', '키보드나 마우스를 초당 수차례 다룹니다.', '수만 명의 팬 앞에서 경기장에 올라 대결해요.', '컨디션 관리와 팀 호흡이 승부를 가릅니다.'] },
    ],
  },
  {
    id: 'item',
    nameKo: '사물 · 발명품',
    liarSafeClues: [
      '현대인의 일상에서 한 번 쓰기 시작하면 꽤 유용해요.',
      '가격대나 디자인 종류가 정말 다양합니다.',
      '집이나 가방 안에 하나쯤은 꼭 구비해 두는 편이에요.',
      '오래 사용하다 보면 새것으로 교체하게 되죠.',
    ],
    words: [
      { word: '우산', clues: ['하늘 상태가 갑자기 변할 때 절실해져요.', '평소에는 접어두었다가 필요할 때 펼칩니다.', '바람이 너무 강하게 불면 뒤집어지기도 해요.', '식당이나 카페 입구에 두고 잊어버리기 쉽습니다.'] },
      { word: '이어폰', clues: ['외부 소음을 잊고 나만의 소리에 집중하게 해줘요.', '양쪽 귀에 꽂거나 선이 없는 형태도 많습니다.', '출퇴근길 대중교통에서 필수 아이템이에요.', '배터리 충전이나 단선을 조심해야 합니다.'] },
      { word: '거울', clues: ['외출하기 전 반드시 한 번 이상 쳐다보게 돼요.', '내가 하는 행동 그대로를 반대편에서 따라 합니다.', '유리 표면이 깨지면 재수가 없다는 미신도 있어요.', '화장실이나 방 한쪽에 꼭 걸려 있습니다.'] },
      { word: '냉장고', clues: ['24시간 쉬지 않고 전기를 쓰며 일하는 가전이에요.', '문을 열면 시원한 냉기와 불빛이 나옵니다.', '유통기한 지난 재료들이 안쪽에 숨어 있곤 해요.', '주방에서 가장 덩치가 큰 존재 중 하나입니다.'] },
      { word: '여권', clues: ['국경을 넘을 때 나의 신분을 증명해 줍니다.', '표지에 국가 상징 문양이 찍혀 있어요.', '방문할 때마다 도장이 하나씩 쌓여갑니다.', '유효기간을 미리 확인하지 않으면 낭패를 봐요.'] },
      { word: '자명종', clues: ['아침마다 잠을 깨워주는 미운 존재예요.', '정해둔 시각이 되면 요란한 소리로 울립니다.', '스누즈 버튼을 자꾸 누르게 되는 유혹이 있어요.', '늦잠을 막아주는 고마운 도구이기도 합니다.'] },
    ],
  },
];

export interface LiarSeat {
  seatIndex: number;
  playerId: string;
  name: string;
  chips: number;
  isBot: boolean;
  connected: boolean;
  inRound: boolean;
  isLiar: boolean;
  checkedWord: boolean;
  hintText: string | null;
  votedTargetIndex: number | null;
  votesReceived: number;
  chipDelta: number;
}

export interface LiarGameState {
  roomId: string;
  hostId: string;
  roomName: string;
  maxSeats: number;
  ante: number;
  startingChips: number;
  turnTimeoutSec: number;
  handNumber: number;
  phase: LiarPhase;
  paused: boolean;
  seats: (LiarSeat | null)[];
  pot: number;
  categoryNameKo: string;
  secretWord: string;
  candidateWords: string[];
  liarSeatIndex: number;
  liarGuessWord: string | null;
  accusedSeatIndex: number | null;
  liarWon: boolean | null;
  currentTurnIndex: number;
  turnDeadline: number | null;
  lastEventBanner: string | null;
  actionSeq: number;
  lastSoundEvent: {
    seq: number;
    kind: 'deal' | 'peek' | 'hint' | 'vote' | 'siren' | 'liar_win' | 'citizen_win';
  } | null;
  handLogs: HandLogEntry[];
}

function emitSound(
  state: LiarGameState,
  kind: NonNullable<LiarGameState['lastSoundEvent']>['kind']
): void {
  state.actionSeq += 1;
  state.lastSoundEvent = { seq: state.actionSeq, kind };
}

function addLog(
  state: LiarGameState,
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

export function createLiarGameState(params: {
  roomId: string;
  hostId: string;
  roomName: string;
  maxSeats: number;
  ante: number;
  startingChips: number;
  turnTimeoutSec: number;
  seats: (LiarSeat | null)[];
}): LiarGameState {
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
    pot: 0,
    categoryNameKo: '',
    secretWord: '',
    candidateWords: [],
    liarSeatIndex: -1,
    liarGuessWord: null,
    accusedSeatIndex: null,
    liarWon: null,
    currentTurnIndex: -1,
    turnDeadline: null,
    lastEventBanner: null,
    actionSeq: 0,
    lastSoundEvent: null,
    handLogs: [],
  };
}

export function startLiarGameRound(state: LiarGameState): { started: boolean; reason?: string } {
  const activeSeats = state.seats.filter((s): s is LiarSeat => Boolean(s));
  if (activeSeats.length < 3) {
    return { started: false, reason: '라이어 게임은 최소 3명이 필요합니다.' };
  }

  state.handNumber += 1;
  const cat = LIAR_CATEGORIES[Math.floor(Math.random() * LIAR_CATEGORIES.length)];
  const wordObj = cat.words[Math.floor(Math.random() * cat.words.length)];
  const liarPick = activeSeats[Math.floor(Math.random() * activeSeats.length)];

  state.categoryNameKo = cat.nameKo;
  state.secretWord = wordObj.word;
  state.candidateWords = cat.words.map((w) => w.word);
  state.liarSeatIndex = liarPick.seatIndex;
  state.liarGuessWord = null;
  state.accusedSeatIndex = null;
  state.liarWon = null;
  state.pot = 0;

  for (const seat of state.seats) {
    if (!seat) continue;
    seat.inRound = true;
    seat.isLiar = seat.seatIndex === liarPick.seatIndex;
    seat.checkedWord = seat.isBot;
    seat.hintText = null;
    seat.votedTargetIndex = null;
    seat.votesReceived = 0;
    seat.chipDelta = 0;

    const buyin = Math.min(seat.chips, state.ante);
    seat.chips -= buyin;
    seat.chipDelta = -buyin;
    state.pot += buyin;
  }

  // If all humans are skipped or fast mode -> start WORD_CHECK so humans peek their role envelope
  const hasHuman = activeSeats.some((s) => !s.isBot);
  if (hasHuman) {
    state.phase = 'WORD_CHECK';
    state.currentTurnIndex = -1;
    state.turnDeadline = Date.now() + 10000;
    state.lastEventBanner = `주제 [${cat.nameKo}] 배정 완료! 카드를 뒤집어 제시어를 확인하세요.`;
  } else {
    beginHintingPhase(state);
  }

  emitSound(state, 'deal');
  addLog(state, `=== 라이어 게임 #${state.handNumber} (주제: ${cat.nameKo}) ===`);
  return { started: true };
}

export function confirmLiarWordCheck(state: LiarGameState, seatIndex: number): { ok: boolean } {
  if (state.phase !== 'WORD_CHECK') return { ok: false };
  const seat = state.seats[seatIndex];
  if (!seat || !seat.inRound) return { ok: false };
  seat.checkedWord = true;
  emitSound(state, 'peek');

  const allConfirmed = state.seats.every((s) => !s || !s.inRound || s.checkedWord);
  if (allConfirmed) {
    beginHintingPhase(state);
  }
  return { ok: true };
}

export function beginHintingPhase(state: LiarGameState): void {
  state.phase = 'HINTING';
  for (const seat of state.seats) {
    if (seat && seat.inRound) seat.checkedWord = true;
  }
  const firstIdx = state.seats.findIndex((s) => s && s.inRound);
  state.currentTurnIndex = firstIdx;
  state.turnDeadline = Date.now() + state.turnTimeoutSec * 1000;
  const firstSeat = state.seats[firstIdx];
  state.lastEventBanner = `설명 차례! ${firstSeat?.name ?? ''}님부터 한 줄 힌트를 입력하세요.`;
}

export function submitLiarHint(
  state: LiarGameState,
  seatIndex: number,
  rawText: string
): { ok: boolean; reason?: string } {
  if (state.phase !== 'HINTING') return { ok: false, reason: '힌트 입력 단계가 아닙니다.' };
  if (state.currentTurnIndex !== seatIndex) return { ok: false, reason: '당신의 설명 차례가 아닙니다.' };
  const seat = state.seats[seatIndex];
  if (!seat || !seat.inRound) return { ok: false, reason: '참여 중인 플레이어가 아닙니다.' };

  let text = rawText.trim().slice(0, 60);
  if (!text) text = '음... 은근히 다들 잘 아는 그 느낌이에요.';
  if (!seat.isLiar && text.includes(state.secretWord)) {
    text = text.replaceAll(state.secretWord, 'OOO');
  }

  seat.hintText = text;
  emitSound(state, 'hint');
  addLog(state, `💬 ${seat.name}: "${text}"`);

  // Find next player who hasn't hinted yet
  const len = state.seats.length;
  for (let offset = 1; offset <= len; offset++) {
    const nextIdx = (seatIndex + offset) % len;
    const candidate = state.seats[nextIdx];
    if (candidate && candidate.inRound && candidate.hintText === null) {
      state.currentTurnIndex = nextIdx;
      state.turnDeadline = Date.now() + state.turnTimeoutSec * 1000;
      state.lastEventBanner = `${candidate.name}님의 설명 차례입니다!`;
      return { ok: true };
    }
  }

  // Everyone finished hinting -> start voting!
  state.phase = 'VOTING';
  state.currentTurnIndex = -1;
  state.turnDeadline = Date.now() + Math.max(18, state.turnTimeoutSec) * 1000;
  state.lastEventBanner = '모든 설명이 끝났습니다! 라이어로 의심되는 사람에게 투표하세요!';
  emitSound(state, 'siren');
  return { ok: true };
}

export function castLiarVote(
  state: LiarGameState,
  voterSeatIndex: number,
  targetSeatIndex: number
): { ok: boolean; reason?: string } {
  if (state.phase !== 'VOTING') return { ok: false, reason: '투표 단계가 아닙니다.' };
  const voter = state.seats[voterSeatIndex];
  const target = state.seats[targetSeatIndex];
  if (!voter || !voter.inRound) return { ok: false, reason: '유효한 투표자가 아닙니다.' };
  if (!target || !target.inRound) return { ok: false, reason: '유효한 대상이 아닙니다.' };
  if (voterSeatIndex === targetSeatIndex) return { ok: false, reason: '자기 자신에게는 투표할 수 없습니다.' };
  if (voter.votedTargetIndex !== null) return { ok: false, reason: '이미 투표했습니다.' };

  voter.votedTargetIndex = targetSeatIndex;
  target.votesReceived += 1;
  emitSound(state, 'vote');
  addLog(state, `🗳️ ${voter.name} → ${target.name} 지목`);

  const allVoted = state.seats.every((s) => !s || !s.inRound || s.votedTargetIndex !== null);
  if (allVoted) {
    resolveLiarVotes(state);
  }
  return { ok: true };
}

export function forceResolveVoting(state: LiarGameState): void {
  if (state.phase !== 'VOTING') return;
  const active = state.seats.filter((s): s is LiarSeat => Boolean(s && s.inRound));
  for (const voter of active) {
    if (voter.votedTargetIndex === null) {
      const candidates = active.filter((t) => t.seatIndex !== voter.seatIndex);
      const pick = candidates[Math.floor(Math.random() * candidates.length)];
      if (pick) {
        voter.votedTargetIndex = pick.seatIndex;
        pick.votesReceived += 1;
      }
    }
  }
  resolveLiarVotes(state);
}

function resolveLiarVotes(state: LiarGameState): void {
  const active = state.seats.filter((s): s is LiarSeat => Boolean(s && s.inRound));
  let maxVotes = -1;
  for (const s of active) {
    if (s.votesReceived > maxVotes) maxVotes = s.votesReceived;
  }
  const topSuspects = active.filter((s) => s.votesReceived === maxVotes);
  if (topSuspects.length === 1 && topSuspects[0].seatIndex === state.liarSeatIndex) {
    state.accusedSeatIndex = state.liarSeatIndex;
    state.phase = 'LIAR_GUESS';
    state.currentTurnIndex = state.liarSeatIndex;
    state.turnDeadline = Date.now() + 18000;
    state.lastEventBanner = `🚨 ${topSuspects[0].name} 라이어 검거! 최후의 제시어 맞히기 역전 찬스!`;
    emitSound(state, 'siren');
    addLog(state, `🚨 ${topSuspects[0].name} 최다 득표(${maxVotes}표)로 라이어 지목! 정답 맞히기 대기`);
  } else {
    state.accusedSeatIndex = topSuspects[0]?.seatIndex ?? null;
    settleLiarRound(state, true, topSuspects.length > 1 ? '동률로 라이어 색출 실패!' : '시민을 지목해 라이어가 숨는 데 성공했습니다!');
  }
}

export function submitLiarFinalGuess(
  state: LiarGameState,
  seatIndex: number,
  guess: string
): { ok: boolean; reason?: string } {
  if (state.phase !== 'LIAR_GUESS') return { ok: false, reason: '라이어 정답 추리 단계가 아닙니다.' };
  if (seatIndex !== state.liarSeatIndex) return { ok: false, reason: '라이어만 정답을 제출할 수 있습니다.' };

  const clean = guess.trim();
  state.liarGuessWord = clean;
  const hit = clean === state.secretWord;
  if (hit) {
    settleLiarRound(state, true, `라이어가 제시어 "${state.secretWord}"를 맞혀 대역전승!`);
  } else {
    settleLiarRound(state, false, `라이어가 "${clean}"(오답)을 선택해 시민팀 완승!`);
  }
  return { ok: true };
}

function settleLiarRound(state: LiarGameState, liarWon: boolean, reasonText: string): void {
  state.phase = 'ROUND_END';
  state.liarWon = liarWon;
  state.currentTurnIndex = -1;
  state.turnDeadline = null;

  const active = state.seats.filter((s): s is LiarSeat => Boolean(s && s.inRound));
  const liar = state.seats[state.liarSeatIndex];

  if (liarWon && liar) {
    liar.chips += state.pot;
    liar.chipDelta += state.pot;
    emitSound(state, 'liar_win');
  } else {
    const citizens = active.filter((s) => !s.isLiar);
    const share = citizens.length > 0 ? Math.floor(state.pot / citizens.length) : 0;
    let rem = citizens.length > 0 ? state.pot - share * citizens.length : 0;
    for (const c of citizens) {
      const payout = share + (rem > 0 ? 1 : 0);
      if (rem > 0) rem -= 1;
      c.chips += payout;
      c.chipDelta += payout;
    }
    emitSound(state, 'citizen_win');
  }

  state.lastEventBanner = `${reasonText} (정답: ${state.secretWord} · 라이어: ${liar?.name ?? ''})`;
  addLog(state, `🏁 ${reasonText} (정답: ${state.secretWord})`);
}

export function generateLiarBotHint(state: LiarGameState, seatIndex: number): string {
  const seat = state.seats[seatIndex];
  const cat = LIAR_CATEGORIES.find((c) => c.nameKo === state.categoryNameKo) ?? LIAR_CATEGORIES[0];
  if (!seat || seat.isLiar) {
    // Liar bot avoids contradicting previous clues and uses safe generic clues
    const used = new Set(state.seats.map((s) => s?.hintText).filter(Boolean));
    const fresh = cat.liarSafeClues.filter((c) => !used.has(c));
    const pool = fresh.length > 0 ? fresh : cat.liarSafeClues;
    return pool[Math.floor(Math.random() * pool.length)];
  }
  const wordObj = cat.words.find((w) => w.word === state.secretWord);
  if (!wordObj) return '생각보다 우리 주변에서 아주 친숙한 거예요.';
  const used = new Set(state.seats.map((s) => s?.hintText).filter(Boolean));
  const fresh = wordObj.clues.filter((c) => !used.has(c));
  const pool = fresh.length > 0 ? fresh : wordObj.clues;
  return pool[Math.floor(Math.random() * pool.length)];
}

export function chooseLiarBotVote(state: LiarGameState, voterSeatIndex: number): number {
  const active = state.seats.filter(
    (s): s is LiarSeat => Boolean(s && s.inRound && s.seatIndex !== voterSeatIndex)
  );
  if (active.length === 0) return voterSeatIndex;
  // Slightly perceptive bots: 40% chance to lean toward vague clues, otherwise random
  const liar = active.find((s) => s.isLiar);
  if (liar && Math.random() < 0.42) return liar.seatIndex;
  return active[Math.floor(Math.random() * active.length)].seatIndex;
}

export function chooseLiarBotGuess(state: LiarGameState): string {
  const pool = state.candidateWords.length > 0 ? state.candidateWords : [state.secretWord];
  return pool[Math.floor(Math.random() * pool.length)];
}

export function forfeitLiarSeat(state: LiarGameState, seatIndex: number): void {
  const seat = state.seats[seatIndex];
  if (!seat || !seat.inRound) return;
  seat.inRound = false;
  const remaining = state.seats.filter((s): s is LiarSeat => Boolean(s && s.inRound));
  if (remaining.length < 2) {
    if (state.phase !== 'ROUND_END' && state.pot > 0) {
      if (remaining.length === 1) {
        const survivor = remaining[0];
        survivor.chips += state.pot;
        survivor.chipDelta += state.pot;
        state.lastEventBanner = `${survivor.name}님 외 전원 퇴장으로 판돈 ${state.pot.toLocaleString()} 반환`;
        addLog(state, state.lastEventBanner);
      } else {
        const contributors = state.seats.filter((s): s is LiarSeat => Boolean(s && s.chipDelta < 0));
        if (contributors.length > 0) {
          let left = state.pot;
          for (const c of contributors) {
            const refund = Math.min(left, Math.abs(c.chipDelta));
            c.chips += refund;
            c.chipDelta += refund;
            left -= refund;
          }
          if (left > 0) {
            contributors[0].chips += left;
            contributors[0].chipDelta += left;
          }
        }
        state.lastEventBanner = '참가자 이탈로 라운드가 종료되어 판돈이 반환되었습니다.';
        addLog(state, state.lastEventBanner);
      }
      state.pot = 0;
    }
    state.phase = 'ROUND_END';
    state.currentTurnIndex = -1;
    state.turnDeadline = null;
    return;
  }
  if (seat.isLiar && state.phase !== 'ROUND_END') {
    settleLiarRound(state, false, `${seat.name}(라이어) 이탈로 시민팀 승리!`);
    return;
  }
  if (state.phase === 'HINTING' && state.currentTurnIndex === seatIndex) {
    submitLiarHint(state, seatIndex, '자리를 비웠습니다.');
  } else if (state.phase === 'VOTING') {
    const allVoted = remaining.every((s) => s.votedTargetIndex !== null);
    if (allVoted) resolveLiarVotes(state);
  }
}
