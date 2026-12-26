export function isHoldem3DDebugEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('debug3d') === '1') return true;
    return window.localStorage.getItem('royalclub_3d_debug') === '1';
  } catch {
    return false;
  }
}

export function logHoldem3DClip(actor: string, clip: string, reason: string): void {
  if (!isHoldem3DDebugEnabled()) return;
  console.info(`[holdem3d] ${actor} → ${clip} (${reason})`);
}

export function logHoldem3DMixer(actor: string, clip: string, time: number): void {
  if (!isHoldem3DDebugEnabled()) return;
  console.info(`[holdem3d] mixer ${actor} ${clip} t=${time.toFixed(2)}`);
}
