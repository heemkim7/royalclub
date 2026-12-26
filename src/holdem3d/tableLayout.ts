import { CARD_LENGTH_M, CARD_WIDTH_M } from './cardPose.ts';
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
 * Fixed hero seat. Across all 17 idle frames the left index tip stays at plate
 * x 594, y 588 (the hand barely moves). The pair sits just in front of that
 * tip: the left card's near edge meets the fingertip, and the palm never
 * covers the faces. The rail matte is cleared under the cards so this seat
 * stays fully visible.
 */
export const HERO_REST_PLATE = { x: 643, y: 571 } as const;

/** Left index tip measured on every idle frame. Span is under 2 px. */
export const IDLE_LEFT_INDEX_TIP = { x: 594, y: 588 } as const;

export function heroHolePose(index: 0 | 1, _breathSec = 0): CardPose {
  const side = index === 0 ? -1 : 1;
  return poseAt(HERO_REST_PLATE.x + side * 14, HERO_REST_PLATE.y, side * 0.12);
}

/** Plate-space corners of a resting hero card, clockwise from the far-left edge. */
export function heroCardPlateQuad(index: 0 | 1): Array<{ x: number; y: number }> {
  const pose = heroHolePose(index);
  const halfL = CARD_LENGTH_M / 2;
  const halfW = CARD_WIDTH_M / 2;
  const c = Math.cos(pose.yaw);
  const s = Math.sin(pose.yaw);
  return ([[-halfW, -halfL], [halfW, -halfL], [halfW, halfL], [-halfW, halfL]] as Array<[number, number]>).map(([lx, lz]) => {
    const x = pose.x + lx * c + lz * s;
    const z = pose.z - lx * s + lz * c;
    return projectFeltToPlate(x, z, pose.y);
  });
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
  { t: 0, px: 643, py: 571 },
  // The fist does not cover the rest seat until about 0.41. Hold the pair there
  // so it does not slide out beside the approaching hand.
  { t: 0.405, px: 643, py: 571 },
  // At 0.42 the fist top is plate y 479 across the card, and the right knuckle
  // drops to y 492. Seat the pair low enough that the far corner stays under it.
  { t: 0.42, px: 520, py: 536 },
  // The peak fist sits to the right of the old seat. Keep the pair under that
  // fist so the bodies stay covered and only the hinged far corner clears.
  { t: 0.46, px: 512, py: 500 },
  { t: 0.50, px: 508, py: 486 },
  // Seat the pair high enough that the hinged far corner clears the knuckles,
  // and low enough that the card bodies stay under the fist.
  { t: 0.54, px: 506, py: 468 },
  { t: 0.58, px: 506, py: 470 },
  // The fist drops after the peak. Lower the pair with it so the faces do not
  // stay exposed above the knuckles.
  { t: 0.64, px: 508, py: 496 },
  { t: 0.72, px: 510, py: 512 },
  { t: 0.83, px: 500, py: 528 },
  // The open hand has moved left. Keep the pair under that palm until the
  // hand comes back over the rest seat.
  { t: 0.86, px: 484, py: 536 },
  { t: 0.88, px: 476, py: 542 },
  { t: 0.91, px: 486, py: 552 },
  // The returning hand stays left of the rest seat through the end of the clip.
  // Hold the pair under it, then land on the rest seat as the idle hand returns.
  { t: 0.995, px: 500, py: 556 },
  { t: 1, px: 643, py: 571 },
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
    [0.405, 0],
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
  if (t <= 0.405 || t >= 1) return rest;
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
