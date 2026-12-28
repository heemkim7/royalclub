import { PLATE_HEIGHT, PLATE_WIDTH } from './plateCalibration.ts';

export interface PlateFit {
  left: number;
  top: number;
  width: number;
  height: number;
  scale: number;
}

let platePanX = 0;

export function setPlatePanX(next: number): void {
  platePanX = next;
}

export function getPlatePanX(): number {
  return platePanX;
}

/** Pan that puts a plate x near the middle of a portrait cover crop. */
export function panToCenterPlateX(plateX: number, viewW: number, viewH: number): number {
  if (viewH <= viewW) return 0;
  const scale = Math.max(viewW / PLATE_WIDTH, viewH / PLATE_HEIGHT);
  const width = PLATE_WIDTH * scale;
  const pan = viewW / 2 - plateX * scale - (viewW - width) / 2;
  return clampPlatePan(viewW, viewH, pan);
}

export function clampPlatePan(viewW: number, viewH: number, panX: number): number {
  if (viewH <= viewW) return 0;
  const scale = Math.max(viewW / PLATE_WIDTH, viewH / PLATE_HEIGHT);
  const width = PLATE_WIDTH * scale;
  const overflow = Math.max(0, (width - viewW) / 2);
  return Math.max(-overflow, Math.min(overflow, panX));
}

/**
 * Landscape keeps the 16:9 plate fully visible. Portrait cover-crops it so the
 * table fills the screen, centered on the dealer, with horizontal pan for the side seats.
 */
export function fitPlate(viewW: number, viewH: number): PlateFit {
  const portrait = viewH > viewW;
  const scale = portrait
    ? Math.max(viewW / PLATE_WIDTH, viewH / PLATE_HEIGHT)
    : Math.min(viewW / PLATE_WIDTH, viewH / PLATE_HEIGHT);
  const width = PLATE_WIDTH * scale;
  const height = PLATE_HEIGHT * scale;
  const pan = portrait ? clampPlatePan(viewW, viewH, platePanX) : 0;
  return {
    left: (viewW - width) / 2 + pan,
    top: (viewH - height) / 2,
    width,
    height,
    scale,
  };
}

export function platePointToView(
  px: number,
  py: number,
  fit: PlateFit
): { x: number; y: number } {
  return {
    x: fit.left + (px / PLATE_WIDTH) * fit.width,
    y: fit.top + (py / PLATE_HEIGHT) * fit.height,
  };
}

/**
 * Seat boxes are authored in 1280×720 plate pixels. The shipped webp is larger,
 * so a matte sample has to scale those boxes into the image's natural pixels.
 */
/** Dealer video and its matte canvas share the live idle/action box. */
export function plateBoxForSeatElement<T extends { w: number }>(
  seatVideo: string | null,
  seatMatte: string | null,
  raw: T,
  dealerBox: T
): T {
  if (seatVideo === 'dealer' || seatMatte === 'dealer') return dealerBox;
  return raw;
}

export function plateSourceRect(
  box: { x: number; y: number; w: number; h: number },
  naturalWidth: number,
  naturalHeight: number
): { sx: number; sy: number; sw: number; sh: number } {
  const sx = naturalWidth / PLATE_WIDTH;
  const sy = naturalHeight / PLATE_HEIGHT;
  return {
    sx: box.x * sx,
    sy: box.y * sy,
    sw: box.w * sx,
    sh: box.h * sy,
  };
}
