export const SQUEEZE_REVEAL_THRESHOLD = 0.55;
export const THROW_RATE_LIMIT_MS = 1500;
export const THROW_PROP_IDS = ['tomato', 'cash', 'champagne', 'ice', 'bomb'] as const;
export type ThrowPropId = (typeof THROW_PROP_IDS)[number];

export const THROW_PROP_META: Record<
  ThrowPropId,
  { emoji: string; labelKo: string }
> = {
  tomato: { emoji: '🍅', labelKo: '토마토' },
  cash: { emoji: '💵', labelKo: '돈다발' },
  champagne: { emoji: '🍾', labelKo: '샴페인' },
  ice: { emoji: '🧊', labelKo: '얼음' },
  bomb: { emoji: '💣', labelKo: '폭탄' },
};

const THROW_ALLOWED_KEYS = new Set(['type', 'propId', 'targetSeatIndex', 'clientSeq', 'clientInstanceId']);

/**
 * Convert a vertical / slight-diagonal drag into squeeze peel progress (0..1).
 * Downward motion does not peel; modest horizontal drift still counts as a peek.
 */
export function computeSlidePeel(dx: number, dyUp: number, dragDistancePx = 80): number {
  const dist = Math.max(16, dragDistancePx);
  const up = Math.max(0, dyUp);
  const lateral = Math.abs(dx) * 0.42;
  const travel = Math.hypot(lateral, up);
  if (!Number.isFinite(travel) || travel <= 0) return 0;
  return Math.max(0, Math.min(1, travel / dist));
}

export function shouldSpringSqueezeBack(peel: number, threshold = SQUEEZE_REVEAL_THRESHOLD): boolean {
  return peel < threshold;
}

export function shouldSnapSqueezeOpen(peel: number, threshold = SQUEEZE_REVEAL_THRESHOLD): boolean {
  return peel >= threshold;
}

export function isAllowedThrowProp(value: unknown): value is ThrowPropId {
  return typeof value === 'string' && (THROW_PROP_IDS as readonly string[]).includes(value);
}

export function isStrictThrowPayload(msg: Record<string, unknown>): boolean {
  for (const key of Object.keys(msg)) {
    if (!THROW_ALLOWED_KEYS.has(key)) return false;
  }
  if (!isAllowedThrowProp(msg.propId)) return false;
  const target = Number(msg.targetSeatIndex);
  return Number.isInteger(target) && target >= 0 && target <= 16;
}

export function shouldConfirmTableExit(params: { seated: boolean; handInProgress: boolean }): boolean {
  return Boolean(params.seated && params.handInProgress);
}

export function isHandActivelyInProgress(gameType: string, phaseOrStreet: string): boolean {
  const phase = String(phaseOrStreet || '');
  if (!phase) return false;
  if (gameType === 'holdem') {
    return phase !== 'WAITING' && phase !== 'SHOWDOWN';
  }
  if (gameType === 'blackjack') {
    return phase === 'BETTING' || phase === 'PLAYING' || phase === 'DEALER_TURN' || phase === 'PLAYER_TURN';
  }
  if (gameType === 'seven_poker' || gameType === 'seotda_2' || gameType === 'seotda_3') {
    return phase !== 'WAITING' && phase !== 'SHOWDOWN';
  }
  return phase !== 'WAITING' && phase !== 'SHOWDOWN' && phase !== 'ROUND_END';
}

export function applyWinStreakUpdate(
  prev: Record<string, number>,
  winnerIds: string[],
  participantIds: string[]
): Record<string, number> {
  const winners = new Set(winnerIds.filter(Boolean));
  const next: Record<string, number> = { ...prev };
  const ids = new Set([...participantIds.filter(Boolean), ...Object.keys(prev), ...winners]);
  for (const id of ids) {
    if (winners.has(id)) next[id] = (next[id] ?? 0) + 1;
    else next[id] = 0;
  }
  return next;
}

export function streakBadgeLabel(streak: number): string | null {
  if (!Number.isFinite(streak) || streak < 2) return null;
  return `🔥 ${Math.floor(streak)}연승`;
}

export function isBigHandFinisher(params: {
  handNameKo?: string | null;
  blackjack?: boolean;
  allInComeback?: boolean;
}): boolean {
  if (params.blackjack || params.allInComeback) return true;
  const hand = String(params.handNameKo ?? '');
  if (!hand) return false;
  return /38\s*광땡|광땡|장땡|블랙잭|BLACKJACK|로열\s*플러시|스트레이트\s*플러시|스티플|포카드|풀하우스|올인\s*역전|역전승/.test(
    hand
  );
}

export function maskSeotdaHandHint(
  rawHint: string | null | undefined,
  heroCardsRevealed: boolean,
  isShowdownOrFolded: boolean
): string | null {
  if (!rawHint) return null;
  if (isShowdownOrFolded || heroCardsRevealed) return rawHint;
  return '패 확인 중...';
}

export function parabolicPoint(
  from: { x: number; y: number },
  to: { x: number; y: number },
  t: number,
  arcHeight = 18
): { x: number; y: number } {
  const clamped = Math.max(0, Math.min(1, t));
  const x = from.x + (to.x - from.x) * clamped;
  const y = from.y + (to.y - from.y) * clamped - Math.sin(Math.PI * clamped) * arcHeight;
  return { x, y };
}
