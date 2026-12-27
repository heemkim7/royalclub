/** Seated first-person camera poses for the pure WebGL table. */

export interface CameraPose {
  x: number;
  y: number;
  z: number;
  fov: number;
  lookX: number;
  lookY: number;
  lookZ: number;
}

export function seatedCameraPose(width: number, height: number): CameraPose {
  const portrait = height > width;
  const landscapePhone = !portrait && height < 500;
  if (portrait) {
    // Closer and lower so the table fills the tall frame and the near rail
    // sits just above the action row instead of leaving a floor gap.
    return { x: 0, y: 0.58, z: 1.15, fov: 82, lookX: 0, lookY: -0.1, lookZ: 0.16 };
  }
  if (landscapePhone) {
    return { x: 0, y: 0.92, z: 1.78, fov: 58, lookX: 0, lookY: 0.22, lookZ: -0.48 };
  }
  return { x: 0, y: 0.86, z: 1.52, fov: 56, lookX: 0, lookY: 0.2, lookZ: -0.38 };
}

/** Subtle look-down at the hero pair. The camera stays above the rail. */
export function peekCameraPose(width: number, height: number): CameraPose {
  const seated = seatedCameraPose(width, height);
  return {
    ...seated,
    y: seated.y - 0.02,
    z: seated.z - 0.16,
    lookX: 0,
    lookY: 0.08,
    lookZ: 0.4,
    fov: Math.max(46, seated.fov - 6),
  };
}
