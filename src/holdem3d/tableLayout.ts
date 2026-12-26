import { PLATE_CAMERA, PLATE_HEIGHT, PLATE_WIDTH } from './plateCalibration.ts';

const CARD_REST_Y = 0.00045;

export const CHIP_DISPLAY_SCALE = 2.75;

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

/**
 * Mid-breath the left index sweeps across the left card. Shift the pair right
 * on those frames so the tip stays on the corner and the faces stay clear.
 * Curl and the breath peak already meet the card at the rest seat.
 */
const BREATH_SHIFT: Array<{ t: number; dx: number; dy: number }> = [
  { t: 0.0, dx: 0, dy: 0 },
  { t: 0.5, dx: 0, dy: 0 },
  // The index leaves the corner and sweeps right. Step the pair with the tip
  // so the corner stays in contact and the faces stay uncovered.
  { t: 0.54, dx: 4, dy: 0 },
  { t: 0.58, dx: 4, dy: 0 },
  { t: 0.62, dx: 16, dy: 0 },
  { t: 0.67, dx: 30, dy: 0 },
  { t: 0.71, dx: 40, dy: 0 },
  { t: 0.75, dx: 54, dy: -2 },
  { t: 0.79, dx: 52, dy: -2 },
  { t: 0.83, dx: 54, dy: -2 },
  { t: 0.88, dx: 52, dy: -2 },
  { t: 0.92, dx: 50, dy: -2 },
  { t: 0.96, dx: 50, dy: -1 },
  { t: 1.0, dx: 52, dy: -1 },
  { t: 1.04, dx: 50, dy: -1 },
  { t: 1.08, dx: 50, dy: 0 },
  { t: 1.12, dx: 49, dy: 0 },
  { t: 1.17, dx: 48, dy: 0 },
  { t: 1.21, dx: 48, dy: 0 },
  { t: 1.25, dx: 50, dy: 0 },
  { t: 1.29, dx: 48, dy: 0 },
  { t: 1.33, dx: 40, dy: 0 },
  { t: 1.37, dx: 28, dy: 0 },
  { t: 1.42, dx: 16, dy: 0 },
  { t: 1.46, dx: 6, dy: 0 },
  { t: 1.52, dx: 0, dy: 0 },
  { t: 2.46, dx: 0, dy: 0 },
  { t: 2.5, dx: 4, dy: 0 },
  { t: 2.54, dx: 4, dy: 0 },
  { t: 2.58, dx: 16, dy: 0 },
  { t: 2.63, dx: 30, dy: 0 },
  { t: 2.67, dx: 40, dy: 0 },
  { t: 2.71, dx: 54, dy: -2 },
  { t: 2.75, dx: 52, dy: -2 },
  { t: 2.79, dx: 54, dy: -2 },
  { t: 2.84, dx: 52, dy: -2 },
  { t: 2.88, dx: 50, dy: -2 },
  { t: 2.92, dx: 50, dy: -1 },
  { t: 2.96, dx: 52, dy: -1 },
  { t: 3.0, dx: 50, dy: -1 },
  { t: 3.04, dx: 50, dy: 0 },
  { t: 3.08, dx: 49, dy: 0 },
  { t: 3.13, dx: 48, dy: 0 },
  { t: 3.17, dx: 48, dy: 0 },
  { t: 3.21, dx: 50, dy: 0 },
  { t: 3.25, dx: 48, dy: 0 },
  { t: 3.29, dx: 42, dy: 0 },
  { t: 3.33, dx: 24, dy: 0 },
  { t: 3.38, dx: 16, dy: 0 },
  { t: 3.42, dx: 6, dy: 0 },
  { t: 3.48, dx: 0, dy: 0 },
  { t: 4.0, dx: 0, dy: 0 },
];

function breathShift(timeSec: number): { dx: number; dy: number } {
  const duration = 4;
  const t = ((timeSec % duration) + duration) % duration;
  let i = 0;
  while (i < BREATH_SHIFT.length - 2 && BREATH_SHIFT[i + 1].t < t) i += 1;
  const a = BREATH_SHIFT[i];
  const b = BREATH_SHIFT[i + 1];
  const u = (t - a.t) / Math.max(1e-6, b.t - a.t);
  return { dx: a.dx + (b.dx - a.dx) * u, dy: a.dy + (b.dy - a.dy) * u };
}

/** Hero pair sits on the felt in the gap between the POV hands, slightly fanned. */
export function heroHolePose(index: 0 | 1, breathSec = 0): CardPose {
  const side = index === 0 ? -1 : 1;
  // Rest the pair just above the rail so the left index tip meets the left
  // card corner. Mid-breath the index rises and sweeps right, and the pair
  // steps ahead of it so the faces stay clear and the tip stays in contact.
  const shift = breathShift(breathSec);
  return poseAt(577 + shift.dx + side * 14, 546 + shift.dy, side * 0.12);
}

const OPPONENT_CARD_PLATE: Record<number, { x: number; y: number; yaw: number }> = {
  // Hands end near plate y 350–370. Cards sit immediately in front of those
  // fingers, still on the felt, with the bet stack just toward the pot.
  1: { x: 198, y: 396, yaw: 0.42 },
  2: { x: 438, y: 376, yaw: 0.2 },
  3: { x: 842, y: 376, yaw: -0.2 },
  4: { x: 1082, y: 396, yaw: -0.42 },
};

/** Two cards together just in front of that seat's hands, overlapped and angled toward the player. */
export function opponentHolePose(visual: number, index: 0 | 1): CardPose {
  const seat = OPPONENT_CARD_PLATE[visual] ?? { x: 640, y: 430, yaw: 0 };
  const side = index === 0 ? -1 : 1;
  return poseAt(seat.x + side * 8, seat.y + side * 2, seat.yaw + side * 0.08);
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
 * Left-hand cover in plate pixels. Times are clip progress (duration 3.042s).
 * px/py are the card-pair center. The live fist covers the felt below the
 * knuckle line, so the pair sits under the palm and the far corner hinges up
 * past that line on the same clock.
 */
const PEEK_PINCH: Array<{ t: number; px: number; py: number }> = [
  { t: 0, px: 577, py: 546 },
  { t: 0.34, px: 577, py: 546 },
  // At 0.42 the fist top is still near plate y 493. Keep the pair under it.
  { t: 0.42, px: 500, py: 523 },
  // Fist rises through y 463 at 0.46 and y 437 at 0.50. Follow that knuckle line.
  { t: 0.46, px: 478, py: 495 },
  { t: 0.50, px: 456, py: 473 },
  // Peak knuckle line is plate y 424 across x 416–520. Seat the pair on that
  // plateau so the hinged far corner clears the line and the bodies stay covered.
  { t: 0.54, px: 452, py: 461 },
  { t: 0.58, px: 452, py: 463 },
  // The fist drops after the peak: y 453 at 0.64, y 464 at 0.72, y 471 at 0.83.
  // Lower the pair with it so the faces do not stay exposed above the knuckles.
  { t: 0.64, px: 468, py: 486 },
  { t: 0.72, px: 486, py: 496 },
  { t: 0.83, px: 504, py: 503 },
  { t: 0.92, px: 572, py: 544 },
  { t: 1, px: 577, py: 546 },
];

/**
 * Corner bend follows the left fist, not the raw clip clock. The fist is highest
 * around progress 0.53–0.58, so the card corner peaks there and settles as the
 * hand comes back down.
 */
export function peekBend(progress: number): number {
  const t = Math.max(0, Math.min(1, progress));
  const keys: Array<[number, number]> = [
    [0, 0],
    [0.42, 0.22],
    [0.46, 0.5],
    [0.5, 0.82],
    [0.54, 1],
    [0.58, 0.96],
    // Fist drops after the peak. Ease the corner down with the knuckles.
    [0.64, 0.68],
    [0.72, 0.55],
    [0.83, 0.46],
    [0.92, 0.08],
    [1, 0],
  ];
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1][0] < t) i += 1;
  const a = keys[i];
  const b = keys[i + 1];
  const u = (t - a[0]) / Math.max(1e-6, b[0] - a[0]);
  return a[1] + (b[1] - a[1]) * u;
}

function samplePath(path: Array<{ t: number; px: number; py: number }>, progress: number): { px: number; py: number } {
  const t = Math.max(0, Math.min(1, progress));
  let i = 0;
  while (i < path.length - 2 && path[i + 1].t < t) i += 1;
  const a = path[i];
  const b = path[i + 1];
  const u = (t - a.t) / Math.max(1e-6, b.t - a.t);
  return { px: a.px + (b.px - a.px) * u, py: a.py + (b.py - a.py) * u };
}

/**
 * Peek progress 0..1 follows the POV clip. The pair slides under the left-hand
 * pinch, stays covered by that hand, and the corner peel tracks the same clock.
 */
export function peekHolePose(index: 0 | 1, progress: number): CardPose {
  const t = Math.max(0, Math.min(1, progress));
  const rest = heroHolePose(index);
  if (t <= 0.34 || t >= 1) return rest;
  const pinch = samplePath(PEEK_PINCH, t);
  // Pair stays together under the left palm. A tight fan keeps both cards
  // inside the fist while the hinged far corner clears the knuckle line.
  const side = index === 0 ? -1 : 1;
  return poseAt(pinch.px + side * 8, pinch.py + side * 1, side * 0.05, peekBend(t), CARD_REST_Y);
}

/** Right fingertips lead the stack; after the hand turns back the stack stays on the bet line. */
const PUSH_PATH: Array<{ t: number; px: number; py: number }> = [
  // The index tip stays near plate x 848 through progress 0.18. The stack
  // center sits under those fingers, then follows the push and parks on
  // the bet line when the hand releases near progress 0.41.
  { t: 0, px: 868, py: 556 },
  { t: 0.08, px: 850, py: 550 },
  // At 0.12 the hand has lifted. The stack sits under the fingertips,
  // close enough that the index finger overlaps the near edge.
  { t: 0.12, px: 830, py: 548 },
  { t: 0.16, px: 838, py: 544 },
  { t: 0.18, px: 830, py: 538 },
  { t: 0.22, px: 772, py: 526 },
  { t: 0.28, px: 736, py: 514 },
  { t: 0.33, px: 698, py: 502 },
  { t: 0.41, px: 640, py: 488 },
  { t: 1, px: 640, py: 488 },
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
  const bets: Record<number, { x: number; y: number }> = {
    1: { x: 318, y: 452 },
    2: { x: 548, y: 448 },
    3: { x: 742, y: 448 },
    4: { x: 962, y: 452 },
  };
  return bets[visual] ?? { x: 640, y: 400 };
}

export function stackedChipCount(amount: number): number {
  if (amount <= 0) return 0;
  if (amount < 100) return 4;
  if (amount < 500) return 6;
  if (amount < 2000) return 8;
  return 10;
}
