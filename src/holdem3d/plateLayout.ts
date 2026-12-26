import { PLATE_HEIGHT, PLATE_WIDTH } from './plateCalibration.ts';

export interface PlateFit {
  left: number;
  top: number;
  width: number;
  height: number;
  scale: number;
}

/** Fit the 16:9 plate inside the viewport so seat masks stay aligned with the 3D camera. */
export function fitPlate(viewW: number, viewH: number): PlateFit {
  const scale = Math.min(viewW / PLATE_WIDTH, viewH / PLATE_HEIGHT);
  const width = PLATE_WIDTH * scale;
  const height = PLATE_HEIGHT * scale;
  return {
    left: (viewW - width) / 2,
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
