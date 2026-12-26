export interface PlatePoint {
  x: number;
  y: number;
}

export interface KeepRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function insideQuad(x: number, y: number, quad: PlatePoint[]): boolean {
  let inside = false;
  for (let i = 0, j = quad.length - 1; i < quad.length; j = i++) {
    const xi = quad[i].x;
    const yi = quad[i].y;
    const xj = quad[j].x;
    const yj = quad[j].y;
    const crosses = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-6) + xi;
    if (crosses) inside = !inside;
  }
  return inside;
}

/**
 * The hands matte paints the near rail opaque, which hides a card edge that
 * meets the fingertip. Clear that rail inside the hero quads, and keep the
 * fingertip so it still rests on the near edge.
 * Coordinates are hands-canvas pixels (plate y minus HANDS_BOX.y).
 */
export function punchRailUnderHeroCards(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  quads: PlatePoint[][],
  railTop: number,
  keep: KeepRect
): void {
  const y0 = Math.max(0, Math.floor(railTop));
  for (let y = y0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!quads.some((quad) => insideQuad(x + 0.5, y + 0.5, quad))) continue;
      const inKeep = x >= keep.x0 && x <= keep.x1 && y >= keep.y0 && y <= keep.y1;
      if (inKeep) continue;
      data[(y * width + x) * 4 + 3] = 0;
    }
  }
}
