import { PLATE_CAMERA, PLATE_HEIGHT, PLATE_WIDTH } from './plateCalibration.ts';

const CARD_REST_Y = 0.00045;

export const CHIP_DISPLAY_SCALE = 2.15;

export interface CardPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  peel: number;
}

const CAM = PLATE_CAMERA.position;
const LOOK = PLATE_CAMERA.lookAt;
const FOV = (PLATE_CAMERA.fovVerticalDeg * Math.PI) / 180;
const ASPECT = PLATE_WIDTH / PLATE_HEIGHT;

function basis() {
  const fwd = [LOOK[0] - CAM[0], LOOK[1] - CAM[1], LOOK[2] - CAM[2]];
  const fl = Math.hypot(fwd[0], fwd[1], fwd[2]);
  fwd[0] /= fl;
  fwd[1] /= fl;
  fwd[2] /= fl;
  let right = [fwd[1] * 0 - fwd[2] * 1, fwd[2] * 0 - fwd[0] * 0, fwd[0] * 1 - fwd[1] * 0];
  const rl = Math.hypot(right[0], right[1], right[2]);
  right = [right[0] / rl, right[1] / rl, right[2] / rl];
  const up = [
    right[1] * fwd[2] - right[2] * fwd[1],
    right[2] * fwd[0] - right[0] * fwd[2],
    right[0] * fwd[1] - right[1] * fwd[0],
  ];
  return { fwd, right, up };
}

export function projectFeltToPlate(x: number, z: number, y = 0): { x: number; y: number } {
  const { fwd, right, up } = basis();
  const rel = [x - CAM[0], y - CAM[1], z - CAM[2]];
  const depth = rel[0] * fwd[0] + rel[1] * fwd[1] + rel[2] * fwd[2];
  const cx = rel[0] * right[0] + rel[1] * right[1] + rel[2] * right[2];
  const cy = rel[0] * up[0] + rel[1] * up[1] + rel[2] * up[2];
  const tan = Math.tan(FOV / 2);
  const ndcX = cx / depth / (tan * ASPECT);
  const ndcY = cy / depth / tan;
  return {
    x: (ndcX * 0.5 + 0.5) * PLATE_WIDTH,
    y: (1 - (ndcY * 0.5 + 0.5)) * PLATE_HEIGHT,
  };
}

export function platePixelToFelt(px: number, py: number): { x: number; z: number } {
  const { fwd, right, up } = basis();
  const ndcX = (px / PLATE_WIDTH) * 2 - 1;
  const ndcY = 1 - (py / PLATE_HEIGHT) * 2;
  const tan = Math.tan(FOV / 2);
  const dir = [
    fwd[0] + right[0] * ndcX * tan * ASPECT + up[0] * ndcY * tan,
    fwd[1] + right[1] * ndcX * tan * ASPECT + up[1] * ndcY * tan,
    fwd[2] + right[2] * ndcX * tan * ASPECT + up[2] * ndcY * tan,
  ];
  const t = (0 - CAM[1]) / dir[1];
  return { x: CAM[0] + dir[0] * t, z: CAM[2] + dir[2] * t };
}

function poseAt(px: number, py: number, yaw: number, peel = 0, y: number = CARD_REST_Y): CardPose {
  const felt = platePixelToFelt(px, py);
  return { x: felt.x, y, z: felt.z, yaw, peel };
}

/** Hero pair sits in the gap between the POV hands, slightly fanned and overlapped. */
export function heroHolePose(index: 0 | 1): CardPose {
  const side = index === 0 ? -1 : 1;
  return poseAt(640 + side * 16, 578, side * 0.12);
}

const OPPONENT_CARD_PLATE: Record<number, { x: number; y: number; yaw: number }> = {
  1: { x: 214, y: 428, yaw: 0.42 },
  2: { x: 468, y: 436, yaw: 0.22 },
  3: { x: 812, y: 436, yaw: -0.22 },
  4: { x: 1066, y: 428, yaw: -0.42 },
};

/** Two cards together just in front of that seat's hands, overlapped and angled toward the player. */
export function opponentHolePose(visual: number, index: 0 | 1): CardPose {
  const seat = OPPONENT_CARD_PLATE[visual] ?? { x: 640, y: 430, yaw: 0 };
  const side = index === 0 ? -1 : 1;
  return poseAt(seat.x + side * 11, seat.y + side * 3, seat.yaw + side * 0.08);
}

export function muckPose(index: number): CardPose {
  return poseAt(548 + (index % 4) * 8, 392, 0.55 + index * 0.04);
}

export function holeCardsFaceUp(input: {
  visual: number;
  folded: boolean;
  street: string;
  hasHoleCards: boolean;
}): boolean {
  if (input.folded || !input.hasHoleCards) return false;
  if (input.visual === 0) return false;
  return input.street === 'SHOWDOWN';
}

/**
 * Peek progress 0..1 follows the POV clip. The pair rises into the left-hand
 * pinch and the corner peel tracks the same progress.
 */
export function peekHolePose(index: 0 | 1, progress: number): CardPose {
  const t = Math.max(0, Math.min(1, progress));
  const rest = heroHolePose(index);
  if (t <= 0.02) return rest;
  const pinchX = 468 + (index === 0 ? -10 : 12);
  const pinchY = 500 - t * 46;
  const lifted = poseAt(pinchX, pinchY, (index === 0 ? -1 : 1) * 0.08, t, CARD_REST_Y + t * 0.028);
  return lifted;
}

const PUSH_PATH: Array<{ t: number; px: number; py: number }> = [
  { t: 0, px: 868, py: 500 },
  { t: 0.28, px: 850, py: 448 },
  { t: 0.5, px: 812, py: 408 },
  { t: 0.72, px: 792, py: 396 },
  { t: 1, px: 786, py: 392 },
];

/** Chip stack follows the right-hand push and stops on the hero bet line. */
export function chipPushPose(progress: number): { x: number; z: number } {
  const t = Math.max(0, Math.min(1, progress));
  let i = 0;
  while (i < PUSH_PATH.length - 2 && PUSH_PATH[i + 1].t < t) i += 1;
  const a = PUSH_PATH[i];
  const b = PUSH_PATH[i + 1];
  const u = (t - a.t) / Math.max(1e-6, b.t - a.t);
  const felt = platePixelToFelt(a.px + (b.px - a.px) * u, a.py + (b.py - a.py) * u);
  return felt;
}

export function heroBetAnchor(): { x: number; z: number } {
  return chipPushPose(1);
}

export function opponentBetPlate(visual: number): { x: number; y: number } {
  const seat = OPPONENT_CARD_PLATE[visual];
  if (!seat) return { x: 640, y: 400 };
  const inward = visual <= 2 ? 36 : -36;
  return { x: seat.x + inward, y: seat.y - 8 };
}

export function stackedChipCount(amount: number): number {
  if (amount <= 0) return 0;
  if (amount < 100) return 3;
  if (amount < 500) return 5;
  if (amount < 2000) return 7;
  return 9;
}
