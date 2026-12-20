export type GameType =
  | 'holdem'
  | 'seven_poker'
  | 'seotda_2'
  | 'seotda_3'
  | 'gostop'
  | 'blackjack'
  | 'onecard'
  | 'liars_dice'
  | 'yacht_dice'
  | 'president'
  | 'lexio'
  | 'liar_game'
  | 'bluemarble'
  | 'skull_king'
  | 'catch_mind'
  | 'indian_poker';

export type GameCategory = 'all' | 'card' | 'board';

export interface GameMeta {
  id: GameType;
  category: Exclude<GameCategory, 'all'>;
  titleKo: string;
  subtitleEn: string;
  badgeKo: string;
  descriptionKo: string;
  minPlayers: number;
  maxPlayers: number;
  defaultSeats: number;
  defaultAnteOrBB: number;
  defaultStartingChips: number;
  accentColor: string;
}

export const GAME_CATALOG: GameMeta[] = [
  {
    id: 'holdem',
    category: 'card',
    titleKo: '텍사스 홀덤',
    subtitleEn: 'No-Limit Texas Hold’em',
    badgeKo: '2~9인 · 정통 카지노',
    descriptionKo: '커뮤니티 카드 5장과 2장의 홀카드로 승부하는 라스베가스 대표 포커. 사이드팟과 올인 승부를 즐겨보세요.',
    minPlayers: 2,
    maxPlayers: 9,
    defaultSeats: 6,
    defaultAnteOrBB: 100,
    defaultStartingChips: 10000,
    accentColor: '#D4AF37',
  },
  {
    id: 'blackjack',
    category: 'card',
    titleKo: '블랙잭',
    subtitleEn: 'Royal Casino Blackjack',
    badgeKo: '1~5인 · 21 딜러 대결',
    descriptionKo: '딜러를 상대로 21에 가깝게 맞추는 카지노 클래식! 내추럴 3:2 배당, 더블 다운, 스플릿의 짜릿한 승부.',
    minPlayers: 2,
    maxPlayers: 5,
    defaultSeats: 4,
    defaultAnteOrBB: 200,
    defaultStartingChips: 10000,
    accentColor: '#22C55E',
  },
  {
    id: 'onecard',
    category: 'card',
    titleKo: '원카드',
    subtitleEn: 'Korean Classic One Card',
    badgeKo: '2~6인 · 공격·방어 국민카드',
    descriptionKo: '조커(+5/+7), A(+3), 2(+2) 공격 누적과 방어, J 점프·Q 리버스·K 한 장 더! 마지막 1장엔 “원카드!” 외치기.',
    minPlayers: 2,
    maxPlayers: 6,
    defaultSeats: 4,
    defaultAnteOrBB: 100,
    defaultStartingChips: 10000,
    accentColor: '#EF4444',
  },
  {
    id: 'seven_poker',
    category: 'card',
    titleKo: '세븐 포커',
    subtitleEn: '7-Card Stud Choice',
    badgeKo: '2~5인 · 초이스 룰',
    descriptionKo: '4장을 받아 1장을 버리고 1장을 공개하는 한국식 초이스 룰! 하프·쿼터·풀 베팅의 짜릿한 심리전.',
    minPlayers: 2,
    maxPlayers: 5,
    defaultSeats: 5,
    defaultAnteOrBB: 100,
    defaultStartingChips: 10000,
    accentColor: '#38BDF8',
  },
  {
    id: 'seotda_2',
    category: 'card',
    titleKo: '2장 섯다',
    subtitleEn: 'Classic Korean Seotda',
    badgeKo: '2~6인 · 화투 20장',
    descriptionKo: '1월부터 10월까지 20장의 화투패로 즐기는 정통 섯다. 광땡, 땡잡이, 암행어사, 구사 재경기 완벽 구현.',
    minPlayers: 2,
    maxPlayers: 6,
    defaultSeats: 5,
    defaultAnteOrBB: 100,
    defaultStartingChips: 10000,
    accentColor: '#F43F5E',
  },
  {
    id: 'seotda_3',
    category: 'card',
    titleKo: '3장 섯다',
    subtitleEn: '3-Card Strategic Seotda',
    badgeKo: '2~5인 · 조합 승부',
    descriptionKo: '3장의 패를 받아 최적의 2장을 직접 조합해 승부하는 전략 섯다. 마지막 패 선택의 역전 묘미.',
    minPlayers: 2,
    maxPlayers: 5,
    defaultSeats: 5,
    defaultAnteOrBB: 100,
    defaultStartingChips: 10000,
    accentColor: '#FB923C',
  },
  {
    id: 'gostop',
    category: 'card',
    titleKo: '고스톱 · 맞고',
    subtitleEn: 'Royal Hwatu Go-Stop',
    badgeKo: '2인 맞고 · 3인 고스톱',
    descriptionKo: '48장 정통 화투패! 고도리·홍단·청단·초단, 쪽·따닥·폭탄, 피박·광박과 고/스톱 배수 승부까지.',
    minPlayers: 2,
    maxPlayers: 3,
    defaultSeats: 3,
    defaultAnteOrBB: 100,
    defaultStartingChips: 10000,
    accentColor: '#10B981',
  },
  {
    id: 'bluemarble',
    category: 'board',
    titleKo: '부루마블',
    subtitleEn: 'World Tour Blue Marble',
    badgeKo: '2~4인 · 세계일주 보드',
    descriptionKo: '더블 주사위로 세계 도시를 매입하고 별장·빌딩·호텔 건설! 황금열쇠, 무인도, 올림픽, 우주여행까지 한판에.',
    minPlayers: 2,
    maxPlayers: 4,
    defaultSeats: 4,
    defaultAnteOrBB: 100,
    defaultStartingChips: 10000,
    accentColor: '#3B82F6',
  },
  {
    id: 'liar_game',
    category: 'board',
    titleKo: '라이어 게임',
    subtitleEn: 'Secret Word Deduction Party',
    badgeKo: '3~8인 · 국민 추리 파티',
    descriptionKo: '모두가 아는 제시어를 모른 척 숨기는 1명의 라이어! 한 줄 힌트와 투표 추리, 라이어의 최후 역전 찬스까지.',
    minPlayers: 3,
    maxPlayers: 8,
    defaultSeats: 5,
    defaultAnteOrBB: 200,
    defaultStartingChips: 10000,
    accentColor: '#EC4899',
  },
  {
    id: 'liars_dice',
    category: 'board',
    titleKo: '거짓말 주사위',
    subtitleEn: 'Liar’s Dice · Perudo',
    badgeKo: '2~6인 · 블러핑 보드게임',
    descriptionKo: '컵 속 주사위를 숨기고 전체 개수를 외쳐 배팅! 상대의 허풍을 눈치채면 “거짓말!”을 외쳐 컵을 뒤집으세요.',
    minPlayers: 2,
    maxPlayers: 6,
    defaultSeats: 5,
    defaultAnteOrBB: 200,
    defaultStartingChips: 10000,
    accentColor: '#F59E0B',
  },
  {
    id: 'yacht_dice',
    category: 'board',
    titleKo: '야추 다이스',
    subtitleEn: 'Yacht Dice Royale',
    badgeKo: '2~5인 · 12라운드 전략',
    descriptionKo: '주사위 5개를 최대 3번 굴려 12칸 점수판을 채우는 국민 보드게임! 풀하우스·스트레이트·야추 50점 대역전.',
    minPlayers: 2,
    maxPlayers: 5,
    defaultSeats: 5,
    defaultAnteOrBB: 200,
    defaultStartingChips: 10000,
    accentColor: '#A855F7',
  },
  {
    id: 'president',
    category: 'board',
    titleKo: '달무티 · 대통령',
    subtitleEn: 'President · Daifugō',
    badgeKo: '3~6인 · 계급 역전 파티',
    descriptionKo: '모임 국룰 보드게임! 손패를 가장 먼저 털어 대통령에 오르고, 4장 혁명과 세금 상납으로 역전하세요.',
    minPlayers: 3,
    maxPlayers: 6,
    defaultSeats: 5,
    defaultAnteOrBB: 200,
    defaultStartingChips: 10000,
    accentColor: '#14B8A6',
  },
  {
    id: 'lexio',
    category: 'board',
    titleKo: '렉시오',
    subtitleEn: 'Lexio · Korean Climbing Tile',
    badgeKo: '3~5인 · 타일 포커 전략',
    descriptionKo: '해·달·별·구름 4가지 문양의 타일로 즐기는 족보 탈출 게임! 2가 최강, 1~5 스트레이트 최고, 남은 2타일 배수 정산까지.',
    minPlayers: 3,
    maxPlayers: 5,
    defaultSeats: 4,
    defaultAnteOrBB: 100,
    defaultStartingChips: 10000,
    accentColor: '#F97316',
  },
  {
    id: 'skull_king',
    category: 'card',
    titleKo: '스컬킹',
    subtitleEn: 'Skull King · Pirate Trick-Taking',
    badgeKo: '2~6인 · 예측 트릭테이킹',
    descriptionKo: '1~10라운드 동안 내 손패로 몇 승을 거둘지 비공개 예측! 인어 > 스컬킹 > 해적 상성과 콤보 보너스로 대역전을 노리세요.',
    minPlayers: 2,
    maxPlayers: 6,
    defaultSeats: 4,
    defaultAnteOrBB: 100,
    defaultStartingChips: 10000,
    accentColor: '#0EA5E9',
  },
  {
    id: 'catch_mind',
    category: 'board',
    titleKo: '캐치마인드',
    subtitleEn: 'Catch Mind · Live Draw & Guess',
    badgeKo: '2~8인 · 실시간 그림 퀴즈',
    descriptionKo: '출제자가 실시간으로 그린 그림을 보고 제시어를 맞히는 국민 파티 게임! 30초 글자수·15초 초성 힌트와 빠른 정답 보너스까지.',
    minPlayers: 2,
    maxPlayers: 8,
    defaultSeats: 4,
    defaultAnteOrBB: 100,
    defaultStartingChips: 10000,
    accentColor: '#F472B6',
  },
  {
    id: 'indian_poker',
    category: 'card',
    titleKo: '인디언 포커',
    subtitleEn: 'Indian Poker · Forehead Card',
    badgeKo: '2~6인 · 심리전 베팅',
    descriptionKo: '내 카드만 안 보이고 상대 카드만 보이는 극한의 심리전! 높은 숫자가 승리하며 10 카드로 폴드하면 5배 페널티!',
    minPlayers: 2,
    maxPlayers: 6,
    defaultSeats: 4,
    defaultAnteOrBB: 100,
    defaultStartingChips: 10000,
    accentColor: '#FB7185',
  },
];

export function getGameMeta(type: GameType): GameMeta {
  return GAME_CATALOG.find((g) => g.id === type) ?? GAME_CATALOG[0];
}
