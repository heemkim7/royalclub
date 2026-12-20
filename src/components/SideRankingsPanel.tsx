import React from 'react';
import { BookOpen, Sparkles } from 'lucide-react';
import { getGameMeta } from '../games/registry';
import type { GameType } from '../games/registry';

interface SideRankingsPanelProps {
  gameType: GameType;
  currentHandHint?: string | null;
  variant?: 'emerald' | 'crimson';
}

interface RankRow {
  rank: string;
  title: string;
  desc: string;
  matchKeys: string[];
  accent?: string;
}

const POKER_ROWS: RankRow[] = [
  { rank: '1', title: '로열 플러시', desc: 'A·K·Q·J·10 같은 무늬', matchKeys: ['로열 플러시'], accent: 'text-[#F5E0A3]' },
  { rank: '2', title: '스트레이트 플러시', desc: '연속 숫자 5장 같은 무늬', matchKeys: ['스트레이트 플러시'], accent: 'text-[#F5E0A3]' },
  { rank: '3', title: '포카드', desc: '같은 숫자 4장', matchKeys: ['포카드'], accent: 'text-amber-300' },
  { rank: '4', title: '풀하우스', desc: '트리플 + 원페어', matchKeys: ['풀하우스'], accent: 'text-amber-200' },
  { rank: '5', title: '플러시', desc: '같은 무늬 5장', matchKeys: ['플러시'], accent: 'text-emerald-300' },
  { rank: '6', title: '스트레이트', desc: '연속 숫자 5장 (A~5 포함)', matchKeys: ['스트레이트'], accent: 'text-emerald-300' },
  { rank: '7', title: '트리플', desc: '같은 숫자 3장', matchKeys: ['트리플'] },
  { rank: '8', title: '투페어', desc: '같은 숫자 2쌍', matchKeys: ['투페어'] },
  { rank: '9', title: '원페어', desc: '같은 숫자 1쌍', matchKeys: ['원페어'] },
  { rank: '10', title: '하이카드', desc: '높은 카드 순 비교', matchKeys: ['하이카드', '하이'] },
];

const SEOTDA_ROWS: RankRow[] = [
  { rank: '1', title: '38광땡', desc: '3광 + 8광 (최강 무적)', matchKeys: ['38광땡'], accent: 'text-[#F5E0A3]' },
  { rank: '2', title: '18 · 13광땡', desc: '1광+8광 / 1광+3광', matchKeys: ['18광땡', '13광땡'], accent: 'text-amber-300' },
  { rank: '3', title: '장땡 ~ 삥땡', desc: '10땡 > 9땡 > … > 1땡', matchKeys: ['땡'], accent: 'text-amber-200' },
  { rank: '4', title: '알리 / 독사', desc: '1·2월 > 1·4월', matchKeys: ['알리', '독사'], accent: 'text-emerald-300' },
  { rank: '5', title: '구삥 / 장삥', desc: '1·9월 > 1·10월', matchKeys: ['구삥', '장삥'], accent: 'text-emerald-300' },
  { rank: '6', title: '장사 / 세륙', desc: '4·10월 > 4·6월', matchKeys: ['장사', '세륙'], accent: 'text-emerald-200' },
  { rank: '7', title: '갑오 ~ 망통', desc: '두 패 합의 끝자리 (9~0끗)', matchKeys: ['갑오', '끗', '망통'] },
  { rank: '특수', title: '암행어사', desc: '4열+7열 (13·18광땡 저격)', matchKeys: ['암행어사'], accent: 'text-sky-300' },
  { rank: '특수', title: '땡잡이', desc: '3광+7띠 (1~9땡 저격)', matchKeys: ['땡잡이'], accent: 'text-sky-300' },
  { rank: '재경기', title: '멍텅구리 · 구사', desc: '4·9열 / 일반 4·9 패 재분배', matchKeys: ['구사'], accent: 'text-rose-300' },
];

const GOSTOP_ROWS: RankRow[] = [
  { rank: '광', title: '오광 15 · 사광 4 · 삼광 3', desc: '비광(12월) 포함 삼광은 2점', matchKeys: ['광'], accent: 'text-[#F5E0A3]' },
  { rank: '열', title: '고도리 +5점', desc: '2·4·8월 새 3장 · 열 5장부터 +1점', matchKeys: ['고도리', '열'], accent: 'text-amber-300' },
  { rank: '띠', title: '홍단 · 청단 · 초단 각 +3', desc: '각 3장 완성 · 띠 5장부터 +1점', matchKeys: ['단', '띠'], accent: 'text-rose-300' },
  { rank: '피', title: '피 10장부터 +1점', desc: '쌍피=2장 · 9월 열끗 자동 최적', matchKeys: ['피'], accent: 'text-emerald-300' },
  { rank: '특수', title: '쪽 · 따닥 · 싹쓸이 · 뻑', desc: '성공 시 상대 피 1장 뺏기', matchKeys: [] },
  { rank: '배수', title: '고 · 흔들기 · 박', desc: '3고↑×2^(고-2) · 흔들기/피박/광박/멍따 ×2', matchKeys: [], accent: 'text-amber-200' },
];

const LIARS_ROWS: RankRow[] = [
  { rank: '★1', title: '눈금 1은 만능 조커', desc: '2~6 선언 시 1도 함께 합산 계산', matchKeys: ['★1'], accent: 'text-[#F5E0A3]' },
  { rank: '상향', title: '개수↑ 또는 같은 개수 눈금↑', desc: '예: 4눈 3개 → 5눈 3개 또는 2눈 4개', matchKeys: ['현재 선언'], accent: 'text-emerald-300' },
  { rank: '도전', title: '거짓말! 선언', desc: '실제 개수 부족 시 선언자 주사위 -1', matchKeys: [], accent: 'text-rose-300' },
  { rank: '역공', title: '도전 실패 시', desc: '실제 개수가 맞으면 도전자 주사위 -1', matchKeys: [], accent: 'text-amber-200' },
  { rank: '우승', title: '최후의 생존자', desc: '마지막까지 주사위가 남으면 상금 독식', matchKeys: [] },
];

const YACHT_ROWS: RankRow[] = [
  { rank: '50', title: '야추 (Yacht)', desc: '같은 숫자 5개 완성 시 50점', matchKeys: ['야추'], accent: 'text-[#F5E0A3]' },
  { rank: '30', title: '라지 스트레이트', desc: '1-2-3-4-5 또는 2-3-4-5-6', matchKeys: ['라지'], accent: 'text-sky-300' },
  { rank: '15', title: '스몰 스트레이트', desc: '연속된 숫자 4개 완성', matchKeys: ['스몰'], accent: 'text-sky-200' },
  { rank: '합산', title: '포카드 · 풀하우스', desc: '4개 이상 같음 / 3+2 조합 (총합)', matchKeys: ['포카드', '풀하우스'], accent: 'text-emerald-300' },
  { rank: '+35', title: '상단 보너스 63점', desc: '에이스~식스 합계 63점↑ 보너스', matchKeys: ['에이스', '듀스', '트레이', '포 (4)', '파이브', '식스'], accent: 'text-amber-300' },
];

const PRESIDENT_ROWS: RankRow[] = [
  { rank: '최강', title: '조커 > 2 > A > K … > 3', desc: '기본 서열 (높은 숫자로 제압)', matchKeys: ['선'], accent: 'text-[#F5E0A3]' },
  { rank: '혁명', title: '같은 숫자 4장 = 서열 역전!', desc: '혁명 중엔 3이 최강, 2가 최약!', matchKeys: ['혁명'], accent: 'text-rose-300' },
  { rank: '규칙', title: '선(리드) 장수 맞추기', desc: '페어엔 더 높은 페어 · 조커 결합 가능', matchKeys: ['장'], accent: 'text-purple-200' },
  { rank: '조공', title: '다음 판 세금 교환', desc: '꼴찌 최고 패 2장 ↔ 대통령 최저 패 2장', matchKeys: ['계급'], accent: 'text-amber-200' },
];

const LEXIO_ROWS: RankRow[] = [
  { rank: '서열', title: '구름 < 별 < 달 < 해', desc: '파랑(云) < 노랑(星) < 초록(月) < 빨강(日)', matchKeys: ['구름'], accent: 'text-sky-300' },
  { rank: '숫자', title: '3 < 4 < … < 15 < 1 < 2', desc: '2가 가장 강함 · 1라운드 구름 3 선', matchKeys: ['3'], accent: 'text-[#F5E0A3]' },
  { rank: '기본', title: '싱글 · 페어 · 트리플', desc: '같은 장수끼리 숫자 → 문양 순 비교', matchKeys: ['싱글', '페어', '트리플'] },
  { rank: '5장1', title: '스트레이트', desc: '연속 5장 (1-2-3-4-5 최강 > 2-3-4-5-6)', matchKeys: ['스트레이트'], accent: 'text-emerald-300' },
  { rank: '5장2', title: '플러쉬', desc: '같은 문양 5장 (높은 숫자 순)', matchKeys: ['플러쉬'], accent: 'text-emerald-200' },
  { rank: '5장3', title: '풀하우스', desc: '트리플 + 페어 (트리플 숫자 비교)', matchKeys: ['풀하우스'], accent: 'text-amber-200' },
  { rank: '5장4', title: '포카드 (4+1)', desc: '같은 숫자 4장 + 아무 타일 1장', matchKeys: ['포카드'], accent: 'text-amber-300' },
  { rank: '최강', title: '스트레이트 플러쉬', desc: '같은 문양 연속 5장 (5장 족보 최강)', matchKeys: ['스트레이트 플러쉬'], accent: 'text-[#F5E0A3]' },
  { rank: '정산', title: '남은 2 타일 ×2 벌점', desc: '승자에게 차등 지불 · 2 1장당 2배!', matchKeys: [], accent: 'text-rose-300' },
];

const BLACKJACK_ROWS: RankRow[] = [
  { rank: '21', title: '블랙잭 (내추럴)', desc: '첫 2장이 A+10/J/Q/K · 배당 3:2 (1.5배)', matchKeys: ['블랙잭'], accent: 'text-[#F5E0A3]' },
  { rank: '액션', title: '히트 · 스탠드', desc: '카드 1장 더 받기 / 현재 점수로 멈추기', matchKeys: ['소프트'] },
  { rank: '×2', title: '더블 다운 (Double)', desc: '베팅 2배 후 딱 1장만 추가 수령', matchKeys: [], accent: 'text-amber-300' },
  { rank: '분할', title: '스플릿 (Split)', desc: '같은 점수 카드 2장 시 2핸드로 분할', matchKeys: [], accent: 'text-sky-300' },
  { rank: '딜러', title: '딜러 17 스탠드', desc: '딜러는 16 이하 히트 · 17 이상 스탠드', matchKeys: ['버스트'], accent: 'text-rose-300' },
];

const ONECARD_ROWS: RankRow[] = [
  { rank: '공격', title: '2(+2) < A(+3) < 흑조커(+5) < 컬러(+7)', desc: '더 강한 공격 카드나 같은 등급으로 누적 방어!', matchKeys: ['공격'], accent: 'text-rose-300' },
  { rank: '방패', title: '무늬 3(+2 방어) · ♠A(흑조커 방어)', desc: '조건 충족 시 누적 공격 0으로 무효화', matchKeys: [], accent: 'text-emerald-300' },
  { rank: '특수', title: '7(무늬변경) · J(점프) · Q(반대) · K(한번더)', desc: '상황을 단숨에 뒤집는 특수 카드', matchKeys: ['스페이드', '하트', '다이아', '클로버'], accent: 'text-[#F5E0A3]' },
  { rank: '선언', title: '원카드 외치기 & 잡기!', desc: '1장 남기 전 선언! 미선언 상대는 +1장 잡기', matchKeys: [], accent: 'text-amber-300' },
  { rank: '파산', title: '손패 16장 이상 시 파산', desc: '0장 달성 시 남은 카드 수 × 기본단위 획득', matchKeys: [] },
];

const LIARGAME_ROWS: RankRow[] = [
  { rank: '1단계', title: '비밀 카드 확인', desc: '시민은 제시어 수령 · 라이어 1명은 주제만 확인', matchKeys: ['주제'], accent: 'text-[#F5E0A3]' },
  { rank: '2단계', title: '순서대로 힌트 발언', desc: '시민은 너무 쉽지도 어렵지도 않게 힌트 제시', matchKeys: [] },
  { rank: '3단계', title: '라이어 지목 투표', desc: '가장 의심되는 용의자 1명을 선택해 투표', matchKeys: [], accent: 'text-rose-300' },
  { rank: '역전', title: '라이어 최후의 정답 추리', desc: '지목당한 라이어가 제시어를 맞히면 단독 역전승!', matchKeys: [], accent: 'text-amber-300' },
];

const BLUEMARBLE_ROWS: RankRow[] = [
  { rank: '월급', title: '출발지 통과 +1,000', desc: '기본단위 ×10 월급 지급 · 더블 시 1회 더!', matchKeys: ['보유'], accent: 'text-[#F5E0A3]' },
  { rank: '건설', title: '땅 → 별장 → 빌딩 → 호텔', desc: '건물 등급이 오를수록 통행료가 급상승!', matchKeys: [], accent: 'text-emerald-300' },
  { rank: '특수칸', title: '올림픽(×2) · 우주여행 · 국세청', desc: '황금열쇠 카드·무인도 탈출권 등 변수 가득', matchKeys: [], accent: 'text-sky-300' },
  { rank: '승리', title: '16턴 총자산 1위 / 독점 파산', desc: '현금 + 소유 부동산 가치 합산 최고 부자 우승', matchKeys: [], accent: 'text-amber-300' },
];

const SKULL_KING_ROWS: RankRow[] = [
  { rank: '상성', title: '인어 > 스컬킹 > 해적 > 인어', desc: '스컬킹 최강이지만 인어와 만나면 인어 승리(+40)', matchKeys: ['스컬킹', '인어'], accent: 'text-[#F5E0A3]' },
  { rank: '트럼프', title: '검정 해적선 (1~13)', desc: '일반 색(노·보·초)을 모두 제압 · 리드 수트 우선', matchKeys: ['검정'], accent: 'text-sky-300' },
  { rank: '보너스', title: '해적→인어 +30 · 스컬킹→해적 +30', desc: '인어→스컬킹 포획 +40 (예측 정확히 적중 시)', matchKeys: ['포획'], accent: 'text-amber-300' },
  { rank: '0승', title: '성공 +10×라운드 / 실패 -10×라운드', desc: '1승↑ 적중 +20×예측+보너스 · 오차 -10×차이', matchKeys: ['예측'], accent: 'text-emerald-300' },
];

const CATCH_MIND_ROWS: RankRow[] = [
  { rank: '1등', title: '첫 정답자 +3점 · 출제자 +2점', desc: '공백·대소문자 무시하고 즉시 정답 처리', matchKeys: ['정답'], accent: 'text-emerald-300' },
  { rank: '30초', title: '글자 수 힌트 자동 공개', desc: '밑줄(_ _ _)로 글자 수 표시', matchKeys: ['글자'], accent: 'text-amber-300' },
  { rank: '15초', title: '첫 글자 초성 자동 공개', desc: '예: ㄱ _ _ (주제 카테고리 포함)', matchKeys: ['초성'], accent: 'text-pink-300' },
];

const INDIAN_POKER_ROWS: RankRow[] = [
  { rank: '규칙', title: '내 카드 비공개 · 상대 카드 공개', desc: '1~10 카드 2벌(총 20장) · 높은 숫자 승리', matchKeys: ['승리'], accent: 'text-[#F5E0A3]' },
  { rank: '동률', title: '무승부 시 팟 균등 분배', desc: '홀수 칩은 딜러 왼쪽 시계방향 배분', matchKeys: ['무승부'], accent: 'text-sky-300' },
  { rank: '페널티', title: '10 카드 폴드 → 앤티 × 5 납부', desc: '보유 칩 한도 내에서 팟에 누적됩니다', matchKeys: ['페널티'], accent: 'text-rose-300' },
];

export const SideRankingsPanel: React.FC<SideRankingsPanelProps> = ({
  gameType,
  currentHandHint,
  variant = 'emerald',
}) => {
  const meta = getGameMeta(gameType);
  const rows =
    gameType === 'blackjack'
      ? BLACKJACK_ROWS
      : gameType === 'onecard'
        ? ONECARD_ROWS
        : gameType === 'liar_game'
          ? LIARGAME_ROWS
          : gameType === 'bluemarble'
            ? BLUEMARBLE_ROWS
            : gameType === 'skull_king'
              ? SKULL_KING_ROWS
              : gameType === 'catch_mind'
                ? CATCH_MIND_ROWS
                : gameType === 'indian_poker'
                  ? INDIAN_POKER_ROWS
                  : gameType === 'gostop'
                ? GOSTOP_ROWS
                : gameType === 'seotda_2' || gameType === 'seotda_3'
                  ? SEOTDA_ROWS
                  : gameType === 'liars_dice'
                    ? LIARS_ROWS
                    : gameType === 'yacht_dice'
                      ? YACHT_ROWS
                      : gameType === 'president'
                        ? PRESIDENT_ROWS
                        : gameType === 'lexio'
                          ? LEXIO_ROWS
                          : POKER_ROWS;

  const isMaskedHint =
    currentHandHint === '카드 확인 중...' || currentHandHint === '히든 확인 전';

  const isMatched = (row: RankRow): boolean => {
    if (!currentHandHint || isMaskedHint) return false;
    // Handle exact/specific matches for Seotda (avoid '땡' matching '38광땡' or '18광땡')
    if (gameType === 'seotda_2' || gameType === 'seotda_3') {
      if (row.rank === '3') {
        return currentHandHint.endsWith('땡') && !currentHandHint.includes('광땡');
      }
    }
    if (gameType === 'holdem' || gameType === 'seven_poker') {
      if (row.title === '플러시') {
        return currentHandHint.includes('플러시') && !currentHandHint.includes('스트레이트') && !currentHandHint.includes('로열');
      }
      if (row.title === '스트레이트') {
        return currentHandHint.includes('스트레이트') && !currentHandHint.includes('플러시');
      }
    }
    return row.matchKeys.some((k) => currentHandHint.includes(k));
  };

  const bgClass =
    variant === 'crimson'
      ? 'border-white/10 bg-[#15070A]/92'
      : 'border-white/10 bg-[#07130E]/92';
  const cardBgClass =
    variant === 'crimson'
      ? 'border-white/8 bg-[#1F0B10]/85'
      : 'border-white/8 bg-[#0C1D16]/85';

  return (
    <aside
      aria-label={`${meta.titleKo} 상시 족보표`}
      className={`hidden lg:flex short:hidden w-[248px] xl:w-[272px] shrink-0 flex-col border-l ${bgClass} z-20`}
    >
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-3.5 py-2.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <BookOpen className="h-3.5 w-3.5 shrink-0 text-[#D4AF37]" />
          <h2 className="text-xs font-bold tracking-wide text-[#F5E0A3] truncate">
            {meta.titleKo} {gameType === 'gostop' ? '점수표' : '족보표'}
          </h2>
        </div>
        <span className="text-[10px] font-medium text-[#8D9C94] whitespace-nowrap">상시 안내</span>
      </div>

      {currentHandHint && (
        <div className="mx-3 mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-[#D4AF37]/45 bg-[#D4AF37]/12 px-2.5 py-1.5">
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#D4AF37] whitespace-nowrap">
            <Sparkles className="h-3 w-3" />
            <span>현재 내 패</span>
          </span>
          <span className="text-xs font-bold text-white truncate">{currentHandHint}</span>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-1.5">
        {rows.map((row) => {
          const active = isMatched(row);
          return (
            <div
              key={row.title}
              className={`rounded-lg border px-2.5 py-1.5 transition-colors ${
                active
                  ? 'border-[#D4AF37] bg-[#D4AF37]/16 shadow-[0_0_12px_rgba(212,175,55,0.2)]'
                  : cardBgClass
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`inline-flex h-4 min-w-[18px] items-center justify-center rounded px-1 text-[10px] font-bold tabular-nums shrink-0 ${
                      active
                        ? 'bg-[#D4AF37] text-[#09120E]'
                        : 'bg-white/10 text-[#C4CEC8]'
                    }`}
                  >
                    {row.rank}
                  </span>
                  <span className={`text-xs font-bold truncate ${active ? 'text-[#FFF4D2]' : row.accent ?? 'text-white'}`}>
                    {row.title}
                  </span>
                </div>
              </div>
              <p className="mt-0.5 text-[10px] leading-snug text-[#9AA8A0]">{row.desc}</p>
            </div>
          );
        })}
        {gameType === 'lexio' && (
          <div className="mt-2 overflow-hidden rounded-lg border border-orange-400/30 bg-black/40">
            <img
              src="/assets/aistudio/IMG_6954_007a88ee.jfif"
              alt="렉시오 공식 족보표"
              className="w-full h-auto object-cover"
            />
          </div>
        )}
      </div>
    </aside>
  );
};
