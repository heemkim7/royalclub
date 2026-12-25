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
