import {
  SQUEEZE_REVEAL_THRESHOLD,
  shouldSnapSqueezeOpen,
} from '../utils/tableUxLogic.ts';

export function resolveSqueezeRelease(
  peel: number,
  threshold = SQUEEZE_REVEAL_THRESHOLD
): 'spring' | 'open' {
  return shouldSnapSqueezeOpen(peel, threshold) ? 'open' : 'spring';
}

export function nextHoleRevealState(params: {
  newHand: boolean;
  incomingRevealed: boolean;
  currentHoleRevealed: boolean;
  currentSqueezeRevealed: boolean;
}): { holeRevealed: boolean; squeezeRevealed: boolean } {
  // A new hand always starts face-down. The previous React reveal flag can still
  // be true for one frame after the hand number changes.
  if (params.newHand) {
    return { holeRevealed: false, squeezeRevealed: false };
  }
  if (params.incomingRevealed) {
    return { holeRevealed: true, squeezeRevealed: true };
  }
  // Keep a canvas squeeze reveal until React commits holeRevealed.
  return {
    holeRevealed: params.currentHoleRevealed,
    squeezeRevealed: params.currentSqueezeRevealed,
  };
}

export function holeCardsMayShowRank(params: {
  revealed: boolean;
  peel: number;
  street: string;
  folded: boolean;
}): boolean {
  if (params.street === 'SHOWDOWN' || params.street === 'WAITING') return true;
  if (params.folded) return Boolean(params.revealed);
  if (params.peel >= 0.28) return true;
  return Boolean(params.revealed);
}
