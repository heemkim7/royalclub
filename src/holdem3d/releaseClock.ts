/** Dealer card release follows the clip clock, not the matte draw rate. */

export function releaseDue(currentTime: number, releaseTime: number): boolean {
  return currentTime + 0.004 >= releaseTime;
}

export function msUntilRelease(currentTime: number, releaseTime: number, playbackRate: number): number {
  const rate = playbackRate > 0 ? playbackRate : 1;
  return Math.max(0, ((releaseTime - currentTime) / rate) * 1000);
}

/** Wall time for a card to travel from fingertip contact to the place frame. */
export function sweepFlightMs(
  release: { releaseTime: number; placeTime?: number },
  playbackRate: number
): number {
  const place = release.placeTime ?? release.releaseTime + 0.4;
  const rate = playbackRate > 0 ? playbackRate : 1;
  return Math.max(80, ((place - release.releaseTime) / rate) * 1000);
}
