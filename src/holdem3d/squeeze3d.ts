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

export function holeCardsMayShowRank(params: {
  revealed: boolean;
  peel: number;
  street: string;
  folded: boolean;
}): boolean {
  if (params.street === 'SHOWDOWN' || params.street === 'WAITING') return true;
  if (params.folded) return false;
  return Boolean(params.revealed);
}
