export interface PotChipColumnSpec {
  chipValue: number;
  count: number;
}

export interface PotChipTowerSpec {
  tier: 'small' | 'medium' | 'large' | 'massive';
  columns: PotChipColumnSpec[];
  totalVisualChips: number;
}

export interface TapPoint {
  x: number;
  y: number;
  timeMs: number;
}

/**
 * Map a seat's horizontal viewport/stage percentage (0..100) into a Web Audio
 * StereoPannerNode value clamped to [-0.75, 0.75] so panning feels natural
 * without hard-panning 100% into one ear.
 */
export function screenXToPan(xPercent: number): number {
  if (!Number.isFinite(xPercent)) return 0;
  const normalized = (xPercent - 50) / 50; // -1..+1
  const scaled = normalized * 0.75;
  return Math.max(-0.75, Math.min(0.75, Number(scaled.toFixed(3))));
}

/**
 * Compute physical multi-column pot chip tower specs scaling clearly with pot size.
 */
export function getPotChipTowerSpec(totalPot: number, baseUnit = 100): PotChipTowerSpec {
  const safePot = Math.max(0, Math.floor(totalPot));
  const safeBase = Math.max(10, Math.floor(baseUnit));
  const ratio = safePot / safeBase;

  if (safePot <= 0) {
    return { tier: 'small', columns: [], totalVisualChips: 0 };
  }

  let spec: PotChipTowerSpec;
  if (ratio < 6) {
    spec = {
      tier: 'small',
      columns: [
        { chipValue: 50, count: 2 },
        { chipValue: 100, count: Math.max(2, Math.min(4, Math.ceil(ratio))) },
      ],
      totalVisualChips: 0,
    };
  } else if (ratio < 20) {
    spec = {
      tier: 'medium',
      columns: [
        { chipValue: 100, count: 4 },
        { chipValue: 500, count: 5 },
        { chipValue: 50, count: 3 },
      ],
      totalVisualChips: 0,
    };
  } else if (ratio < 60) {
    spec = {
      tier: 'large',
      columns: [
        { chipValue: 100, count: 5 },
        { chipValue: 1000, count: 6 },
        { chipValue: 500, count: 5 },
        { chipValue: 1000, count: 4 },
      ],
      totalVisualChips: 0,
    };
  } else {
    spec = {
      tier: 'massive',
      columns: [
        { chipValue: 500, count: 6 },
        { chipValue: 5000, count: 8 },
        { chipValue: 1000, count: 7 },
        { chipValue: 5000, count: 7 },
        { chipValue: 1000, count: 5 },
      ],
      totalVisualChips: 0,
    };
  }

  spec.totalVisualChips = spec.columns.reduce((sum, c) => sum + c.count, 0);
  return spec;
}

/**
 * Determine whether two consecutive taps on empty felt qualify as a double-tap
 * table knock (Check in Hold'em/Seven Poker, Hit in Blackjack).
 */
export function detectDoubleTap(
  prevTap: TapPoint | null,
  x: number,
  y: number,
  nowMs: number,
  maxIntervalMs = 340,
  maxDistancePx = 46
): boolean {
  if (!prevTap) return false;
  const dt = nowMs - prevTap.timeMs;
  if (dt < 45 || dt > maxIntervalMs) return false;
  const dist = Math.hypot(x - prevTap.x, y - prevTap.y);
  return dist <= maxDistancePx;
}

/**
 * Determine whether a pointer swipe across Blackjack hero cards is a deliberate
 * horizontal wave ("Stand").
 */
export function detectHorizontalSwipe(
  dx: number,
  dy: number,
  elapsedMs: number,
  minDistancePx = 48,
  maxDurationMs = 520
): boolean {
  if (elapsedMs <= 0 || elapsedMs > maxDurationMs) return false;
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  return absX >= minDistancePx && absX > absY * 1.45;
}

/**
 * Determine whether a pointer swipe on an unrevealed Seotda hwatu card is a
 * strong downward slam ("착!" reveal onto the blanket).
 */
export function detectStrongDownSwipe(
  dx: number,
  dy: number,
  elapsedMs: number,
  minDownPx = 42,
  maxDurationMs = 460
): boolean {
  if (elapsedMs <= 0 || elapsedMs > maxDurationMs) return false;
  const velocity = dy / elapsedMs; // px/ms
  return dy >= minDownPx && dy > Math.abs(dx) * 1.25 && velocity >= 0.16;
}

/**
 * Whether an opponent's turn has lingered long enough (>= 3s) to display
 * subtle waiting Tells (peek eye, chip wobble, sweat drop on big pots).
 */
export function shouldShowOpponentTell(
  turnElapsedMs: number,
  isHeroTurn: boolean,
  isSeatTurn: boolean,
  thresholdMs = 3000
): boolean {
  if (!isSeatTurn || isHeroTurn) return false;
  return turnElapsedMs >= thresholdMs;
}

/**
 * Pick a deterministic, subtle Tell style based on seat index and pot size.
 */
export function resolveOpponentTellKind(
  seatIndex: number,
  totalPot: number,
  baseUnit: number
): 'sweat' | 'peek' | 'chip' {
  if (baseUnit > 0 && totalPot >= baseUnit * 12) {
    return seatIndex % 2 === 0 ? 'sweat' : 'peek';
  }
  return seatIndex % 3 === 0 ? 'peek' : 'chip';
}

/**
 * Compute staggered chip clink layer count from pot/action size.
 */
export function getPotClinkIntensity(amount: number, baseUnit: number): {
  count: number;
  heavy: boolean;
} {
  const safeBase = Math.max(10, baseUnit);
  const ratio = amount / safeBase;
  if (ratio >= 20) return { count: 7, heavy: true };
  if (ratio >= 10) return { count: 5, heavy: true };
  if (ratio >= 4) return { count: 3, heavy: false };
  return { count: 2, heavy: false };
}

/**
 * Format masked hand rank placeholder while hero squeeze cards remain unrevealed.
 */
export function maskHoldemHandHint(
  rawHint: string | null | undefined,
  heroCardsRevealed: boolean,
  isShowdownOrFolded: boolean
): string | null {
  if (!rawHint) return null;
  if (isShowdownOrFolded || heroCardsRevealed) return rawHint;
  return '카드 확인 중...';
}

/**
 * Format masked Seven Poker hand rank hint while 7th-street hidden card is unrevealed.
 */
export function maskSevenPokerHandHint(
  rawHint: string | null | undefined,
  seventhHiddenUnrevealed: boolean,
  isShowdownOrFolded: boolean
): string | null {
  if (!rawHint) return null;
  if (isShowdownOrFolded || !seventhHiddenUnrevealed) return rawHint;
  return '히든 확인 전';
}
