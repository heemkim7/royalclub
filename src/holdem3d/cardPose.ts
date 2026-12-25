/** Face geometry points −Y; the back points +Y. Camera looks down from +Y toward −Z. */
export function cardRestRotationX(faceUp: boolean, tiltTowardCamera = 0.92): number {
  const tilt = Math.max(0.2, Math.min(1.25, tiltTowardCamera));
  // Face normal is −Y and back normal is +Y. A camera on +Z sees the back when
  // rotation.x is positive, and sees the face after the π flip plus the same tilt.
  return faceUp ? Math.PI + tilt : tilt;
}

export function communityCardTilt(): number {
  // Keep the board readable without leaning the near edge into the local hole cards.
  return 0.64;
}

export function holeCardTilt(local: boolean, squeezing: boolean): number {
  if (squeezing) return 0.98;
  return local ? 0.86 : 0.7;
}

export function squeezeCardLift(peel: number): { y: number; z: number; tilt: number } {
  const t = Math.max(0, Math.min(1, peel));
  return {
    y: 0.05 + t * 0.16,
    z: 0.06 + t * 0.2,
    tilt: holeCardTilt(true, true) + t * 0.12,
  };
}

/** Peel turns the hole cards from the back toward the printed face. */
export function squeezePeelRotationX(peel: number, tiltTowardCamera = 0.98): number {
  const t = Math.max(0, Math.min(1, peel));
  const down = cardRestRotationX(false, tiltTowardCamera);
  const up = cardRestRotationX(true, tiltTowardCamera);
  // Keep the backs readable while the cards lift. Once the face turns toward
  // the camera, use the same upright pose as a tap reveal so ranks stay readable.
  if (t < 0.28) return down + t * 0.18;
  return up;
}
