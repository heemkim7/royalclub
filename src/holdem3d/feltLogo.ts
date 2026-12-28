/**
 * The felt albedo already faces the seated camera: ROYAL MIRAGE reads left to
 * right and the Las Vegas line sits under the title. Flipping Y turns that print
 * upside down, so the decal keeps the source orientation.
 */
export function feltLogoTextureTransform(): { repeatX: number; offsetX: number; flipY: boolean } {
  return { repeatX: 1, offsetX: 0, flipY: false };
}

/** Gold ink on the felt albedo, excluding the brighter rail. */
export function isFeltPrintPixel(r: number, g: number, b: number): boolean {
  return r > 110 && g > 80 && r >= g && g > b + 8 && g < 200;
}

/** Low-contrast multiply tint. CSS multiply uses these channels against the plate. */
export const FELT_PRINT_MULTIPLY: [number, number, number] = [168, 156, 118];

/**
 * Printed felt multiplies the plate under each glyph, so the ink follows the
 * plate lighting. Non-print pixels stay the multiply identity.
 */
export function multiplyFeltPrint(
  plate: readonly [number, number, number],
  printed: boolean
): [number, number, number] {
  if (!printed) return [plate[0], plate[1], plate[2]];
  return [
    Math.round((plate[0] * FELT_PRINT_MULTIPLY[0]) / 255),
    Math.round((plate[1] * FELT_PRINT_MULTIPLY[1]) / 255),
    Math.round((plate[2] * FELT_PRINT_MULTIPLY[2]) / 255),
  ];
}

/** Soft alpha for a gold ink pixel so the print edge stays in the felt weave. */
export function feltPrintAlpha(r: number, g: number, b: number): number {
  if (!isFeltPrintPixel(r, g, b)) return 0;
  const warmth = Math.max(0, Math.min(1, (r - 110) / 70));
  return Math.round(150 + warmth * 70);
}

/** Logo crop inside the 2048×1024 felt albedo, title plus the Las Vegas line. */
export const FELT_LOGO_SOURCE = { x: 700, y: 430, w: 650, h: 220 };

/** Where that print sits on the 1280×720 seated plate, below the gold betting line. */
export const FELT_LOGO_PLATE = { x: 455, y: 396, w: 370, h: 118 };
/** Source crop is already upright for the seated plate. */
export const FELT_LOGO_FLIP_Y = false;
