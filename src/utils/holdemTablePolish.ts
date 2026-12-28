import type { ActionKind } from '../poker/types';

function ovalSeatAnchor(visualIdx: number, maxSeats: number): { x: number; y: number } {
  if (maxSeats <= 5) {
    const map = [
      { x: 50, y: 86 },
      { x: 14, y: 60 },
      { x: 24, y: 18 },
      { x: 76, y: 18 },
      { x: 86, y: 60 },
    ];
    return map[visualIdx % map.length];
  }
  if (maxSeats === 6) {
    const map = [
      { x: 50, y: 86 },
      { x: 12, y: 62 },
      { x: 14, y: 26 },
      { x: 50, y: 14 },
      { x: 86, y: 26 },
      { x: 88, y: 62 },
    ];
    return map[visualIdx % map.length];
  }
  const map9 = [
    { x: 50, y: 86 },
    { x: 18, y: 78 },
    { x: 10, y: 50 },
    { x: 16, y: 22 },
    { x: 35, y: 13 },
    { x: 65, y: 13 },
    { x: 84, y: 22 },
    { x: 90, y: 50 },
    { x: 82, y: 78 },
  ];
  return map9[visualIdx % map9.length];
}

export const HOLDEM_CARD_RED = '#C81E1E';
export const HOLDEM_CARD_BLACK = '#111827';
export const HOLDEM_CARD_IVORY = '#F3EBD7';
export const HOLDEM_CARD_IVORY_EDGE = '#E7DCC4';

export type TurnTimerTone = 'green' | 'amber' | 'red';

const HAND_RANK_DISPLAY: Record<string, string> = {
  원페어: '원 페어',
  투페어: '투 페어',
  트리플: '트리플',
  스트레이트: '스트레이트',
  플러시: '플러시',
  풀하우스: '풀하우스',
  포카드: '포카드',
  '스트레이트 플러시': '스트레이트 플러시',
  '로열 플러시': '로열 플러시',
  하이카드: '하이 카드',
};

export function formatShowdownHandRankKo(nameKo: string | null | undefined): string {
  const raw = String(nameKo ?? '').trim();
  if (!raw) return '';
  return HAND_RANK_DISPLAY[raw] ?? raw;
}

export function turnTimerTone(progress: number): TurnTimerTone {
  const p = Number.isFinite(progress) ? progress : 1;
  if (p <= 0.18) return 'red';
  if (p <= 0.42) return 'amber';
  return 'green';
}

export function turnTimerStroke(tone: TurnTimerTone): string {
  if (tone === 'red') return '#F43F5E';
  if (tone === 'amber') return '#F59E0B';
  return '#34D399';
}

export function actionBadgeTone(action: ActionKind | null | undefined): {
  bg: string;
  text: string;
  border: string;
} {
  switch (action) {
    case 'FOLD':
      return { bg: 'bg-slate-800/95', text: 'text-slate-100', border: 'border-slate-400/50' };
    case 'CHECK':
      return { bg: 'bg-emerald-900/95', text: 'text-emerald-50', border: 'border-emerald-300/55' };
    case 'CALL':
      return { bg: 'bg-sky-900/95', text: 'text-sky-50', border: 'border-sky-300/55' };
    case 'BET':
    case 'RAISE':
      return { bg: 'bg-amber-900/95', text: 'text-amber-50', border: 'border-amber-300/60' };
    case 'ALL_IN':
      return { bg: 'bg-rose-900/95', text: 'text-rose-50', border: 'border-rose-300/60' };
    default:
      return { bg: 'bg-black/80', text: 'text-white', border: 'border-white/20' };
  }
}

export function actionBadgeLabel(
  action: ActionKind | null | undefined,
  amount = 0
): string | null {
  if (!action) return null;
  switch (action) {
    case 'FOLD':
      return '폴드';
    case 'CHECK':
      return '체크';
    case 'CALL':
      return amount > 0 ? `콜 ${amount.toLocaleString()}` : '콜';
    case 'BET':
      return amount > 0 ? `벳 ${amount.toLocaleString()}` : '벳';
    case 'RAISE':
      return amount > 0 ? `레이즈 ${amount.toLocaleString()}` : '레이즈';
    case 'ALL_IN':
      return '올인';
    default:
      return null;
  }
}

const PREMIUM_WIN_HANDS = new Set([
  '플러시',
  '풀하우스',
  '포카드',
  '스트레이트 플러시',
  '스트레이트플러시',
  '로열 플러시',
  '로열플러시',
]);

export function isPremiumWinHand(nameKo: string | null | undefined): boolean {
  const raw = String(nameKo ?? '').trim();
  if (!raw) return false;
  if (PREMIUM_WIN_HANDS.has(raw)) return true;
  const compact = raw.replace(/\s+/g, '');
  return PREMIUM_WIN_HANDS.has(compact) || compact.includes('플러시') || compact.includes('포카드') || compact.includes('풀하우스');
}

export function holdemSeatBetOffsetClass(visualIdx: number, maxSeats: number): string {
  if (maxSeats === 6) {
    const map = [
      'max-sm:left-[calc(100%+4px)] max-sm:top-[58%] sm:-top-12 sm:left-1/2 sm:-translate-x-1/2',
      'max-sm:left-[calc(100%+2px)] max-sm:top-[8%] sm:left-full sm:ml-1.5 sm:top-1/2 sm:-translate-y-1/2',
      'max-sm:left-[18%] max-sm:top-[calc(100%+3px)] sm:left-full sm:ml-1.5 sm:top-1/2 sm:-translate-y-1/2',
      'max-sm:left-1/2 max-sm:-translate-x-1/2 max-sm:top-[calc(100%+8px)] sm:left-[calc(100%+8px)] sm:top-[42%] sm:bottom-auto',
      'max-sm:right-[18%] max-sm:top-[calc(100%+3px)] sm:right-full sm:mr-1.5 sm:top-1/2 sm:-translate-y-1/2',
      'max-sm:right-[calc(100%+2px)] max-sm:top-[8%] sm:right-full sm:mr-1.5 sm:top-1/2 sm:-translate-y-1/2',
    ];
    return map[visualIdx % map.length];
  }
  if (visualIdx === 0) return '-top-12 short:-top-9 left-1/2 -translate-x-1/2';
  return visualIdx < maxSeats / 2
    ? 'left-full ml-1.5 top-1/2 -translate-y-1/2'
    : 'right-full mr-1.5 top-1/2 -translate-y-1/2';
}

export function getBetSpotAnchor(visualIdx: number, maxSeats: number): { x: number; y: number } {
  const seat = ovalSeatAnchor(visualIdx, maxSeats);
  return {
    x: Number((seat.x + (50 - seat.x) * 0.38).toFixed(2)),
    y: Number((seat.y + (46 - seat.y) * 0.38).toFixed(2)),
  };
}

export function holdemQuickBetPresets(params: {
  minRaiseTo: number;
  maxRaiseTo: number;
  currentBet: number;
  potSize: number;
}): { id: string; label: string; shortLabel: string; value: number }[] {
  const minRaiseTo = Math.max(0, params.minRaiseTo);
  const maxRaiseTo = Math.max(minRaiseTo, params.maxRaiseTo);
  const pot = Math.max(0, params.potSize);
  const currentBet = Math.max(0, params.currentBet);
  const sized = (fraction: number) =>
    Math.min(maxRaiseTo, Math.max(minRaiseTo, Math.round((currentBet + pot * fraction) / 10) * 10));

  return [
    { id: 'third', label: '1/3', shortLabel: '1/3', value: sized(1 / 3) },
    { id: 'half', label: '1/2', shortLabel: '1/2', value: sized(0.5) },
    { id: 'pot', label: '팟', shortLabel: '팟', value: sized(1) },
    { id: 'allin', label: '올인', shortLabel: '올인', value: maxRaiseTo },
  ];
}

export function shouldDimShowdownHoleCard(params: {
  street: string;
  wonByFold: boolean;
  winningCardKeys: Set<string>;
  cardKey: string;
  folded: boolean;
}): boolean {
  if (params.folded) return true;
  if (params.street !== 'SHOWDOWN' || params.wonByFold) return false;
  if (params.winningCardKeys.size === 0) return false;
  return !params.winningCardKeys.has(params.cardKey);
}

export function dealFlightTiming(cardIndex: number): { delayMs: number; durationMs: number } {
  return {
    delayMs: Math.max(0, cardIndex) * 36,
    durationMs: 260,
  };
}

export type HoldemSeatCardPlacement =
  | 'above'
  | 'below'
  | 'beside'
  | 'left'
  | 'right'
  | 'rail-left'
  | 'rail-right'
  | 'showdown-bl'
  | 'showdown-br'
  | 'showdown-top';

export function holdemSeatCardPlacement(params: {
  visualIdx: number;
  maxSeats: number;
  isHero: boolean;
  showdown?: boolean;
}): HoldemSeatCardPlacement {
  if (params.isHero || params.visualIdx === 0) return 'above';
  if (params.maxSeats === 9) {
    if (params.visualIdx === 4 || params.visualIdx === 5) return 'beside';
    if (params.visualIdx === 3 || params.visualIdx === 6) return 'below';
    if (params.showdown && (params.visualIdx === 1 || params.visualIdx === 2)) return 'showdown-bl';
    if (params.showdown && (params.visualIdx === 7 || params.visualIdx === 8)) return 'showdown-br';
    return params.visualIdx < 4 ? 'rail-left' : 'rail-right';
  }
  if (params.visualIdx === 3) return params.showdown ? 'showdown-top' : 'beside';
  if (params.visualIdx === 2 || params.visualIdx === 4) return 'below';
  if (params.showdown && params.visualIdx === 1) return 'showdown-bl';
  if (params.showdown && params.visualIdx === 5) return 'showdown-br';
  return params.visualIdx < params.maxSeats / 2 ? 'rail-left' : 'rail-right';
}
