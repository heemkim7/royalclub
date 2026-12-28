import { CARD_LENGTH_M, CARD_WIDTH_M } from './cardPose.ts';
import { PLATE_CAMERA, PLATE_HEIGHT, PLATE_WIDTH } from './plateCalibration.ts';

const CARD_REST_Y = 0.00045;

/** Chip_Template radius in props.glb. */
export const CHIP_TEMPLATE_RADIUS_M = 0.0205;
/** Real casino chip: 39 mm across, about 3.3 mm thick. */
export const CHIP_DIAMETER_M = 0.039;
export const CHIP_THICKNESS_M = 0.0033;
/** Scale the 41 mm template down to a 39 mm chip, about 0.62 of a card width. */
export const CHIP_DISPLAY_SCALE = CHIP_DIAMETER_M / (CHIP_TEMPLATE_RADIUS_M * 2);
export const CHIP_STACK_STEP_M = CHIP_THICKNESS_M;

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
 * Fixed hero seat. Across the idle loop the left index tip stays at plate
 * x 576, and the near edge of the pair meets that tip at plate y 570. The
 * faces stay clear of the palm for the whole loop.
 */
export const HERO_REST_PLATE = { x: 616, y: 550 } as const;

/** Left index tip measured on the idle loop. The trimmed loop does not move it. */
export const IDLE_LEFT_INDEX_TIP = { x: 576, y: 570 } as const;

export function heroHolePose(index: 0 | 1, _breathSec = 0): CardPose {
  const side = index === 0 ? -1 : 1;
  return { x: side * 0.024, y: CARD_REST_Y, z: 0.46, yaw: side * 0.1, peel: 0 };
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

/**
 * Dealer tray on the open felt left of the pot. The left showdown stack reaches
 * plate x 536, and a turned card's corner ran into that edge. The pile stays
 * square, with each card stepped just enough to show the one beneath, inside
 * the 390 portrait crop and below seat 2's cards.
 */
export const MUCK_TRAY_PLATE = { x: 488, y: 416 } as const;

export function muckPose(index: number): CardPose {
  const layer = ((index % 6) + 6) % 6;
  return poseAt(
    MUCK_TRAY_PLATE.x + (layer % 3) * 3,
    MUCK_TRAY_PLATE.y + Math.floor(layer / 3) * 2,
    0.06,
  );
}

export const MUCK_SLIDE_MS = 500;
/** A hitch must not finish a felt slide in one painted frame. */
export const SLIDE_CLOCK_MAX_STEP_MS = 100;

export function advanceSlideClock(clockMs: number, wallDeltaMs: number): number {
  const step = Math.min(SLIDE_CLOCK_MAX_STEP_MS, Math.max(0, wallDeltaMs));
  return clockMs + step;
}

/** Folded hole cards stay on the felt and slide from the seat into the muck. */
export function muckSlidePose(from: CardPose, to: CardPose, t: number): CardPose {
  const u = Math.min(1, Math.max(0, t));
  const eased = u * u * (3 - 2 * u);
  return {
    x: from.x + (to.x - from.x) * eased,
    y: from.y + (to.y - from.y) * eased,
    z: from.z + (to.z - from.z) * eased,
    yaw: from.yaw + (to.yaw - from.yaw) * eased,
    peel: 0,
  };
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
 * px/py are the card-pair center. The pair stays under the cupped palm, and
 * only the far corner hinges up past the fingertips.
 */
const PEEK_PINCH: Array<{ t: number; px: number; py: number }> = [
  { t: 0, px: 616, py: 550 },
  // Hold the frozen rest seat until the cupped hand is over the pair.
  { t: 0.28, px: 616, py: 550 },
  // Follow the left palm. The pair stays under the fingertips instead of
  // sliding out onto the open felt toward the pot.
  { t: 0.35, px: 490, py: 548 },
  { t: 0.39, px: 484, py: 536 },
  { t: 0.44, px: 480, py: 508 },
  // Peak knuckles sit at plate y 424. The hinged corner has to clear that
  // line by enough pixels for the rank index to read, while the card body
  // stays under the palm. The fist center sits near plate x 480.
  { t: 0.49, px: 480, py: 458 },
  { t: 0.54, px: 482, py: 442 },
  { t: 0.59, px: 480, py: 456 },
  // The fist opens on the way back. Keep the pair under the palm and
  // fingers until the hand is over the rest seat again.
  { t: 0.64, px: 478, py: 508 },
  // The fist opens and stays left of the rest seat until the clip ends.
  // Keep the pair under that palm; sliding toward rest early parks the
  // cards on the open felt beside the fingers.
  { t: 0.72, px: 470, py: 532 },
  { t: 0.80, px: 462, py: 544 },
  { t: 0.88, px: 478, py: 548 },
  { t: 0.94, px: 488, py: 550 },
  // Stay under the returning palm through the last peek frame. The rest seat
  // is applied only after the idle hand is back over that corner.
  { t: 1, px: 500, py: 550 },
];

/**
 * Corner bend follows the left first-person hand. The pair stays flat until the
 * fingers reach the cards, then the corner stays lifted for as long as the peek
 * is held. Releasing the peek returns progress to 0 and lays the pair flat.
 */
export function peekBend(progress: number): number {
  const t = Math.max(0, Math.min(1, progress));
  const keys: Array<[number, number]> = [
    [0, 0],
    [0.12, 0],
    [0.28, 0.35],
    [0.48, 0.78],
    [0.68, 1],
    [1, 1],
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
  // Hold the rest seat until the fist covers the pair. The last peek frame
  // stays under the palm; idle layout puts the pair back on the rest corner.
  const lift = peekBend(t);
  const side = index === 0 ? -1 : 1;
  return {
    x: rest.x + side * lift * 0.012,
    y: rest.y + lift * 0.046,
    z: rest.z + lift * 0.035,
    yaw: side * (0.08 - lift * 0.04),
    peel: lift,
  };
}

/**
 * Right index tip on the paused push frames:
 * rest (808, 568), 0.12 (782, 532), 0.22 (758, 500), 0.32 (682, 492), 0.41 (642, 512).
 * The stack felt center sits just under that tip. After the hand turns back the
 * stack stays on the bet line right of the hero pair, clear of the board.
 */
const PUSH_PATH: Array<{ t: number; px: number; py: number }> = [
  { t: 0, px: 848, py: 588 },
  { t: 0.12, px: 826, py: 554 },
  { t: 0.18, px: 796, py: 530 },
  { t: 0.22, px: 782, py: 520 },
  { t: 0.28, px: 728, py: 508 },
  { t: 0.32, px: 694, py: 510 },
  { t: 0.41, px: 658, py: 518 },
  // The flop occupies plate y 455–490 across the middle. The settled stack parks
  // on the open felt right of the hero pair and below that board line.
  { t: 0.55, px: 710, py: 536 },
  { t: 0.72, px: 748, py: 546 },
  { t: 1, px: 748, py: 546 },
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
    // Street bets sit in the open lanes beside the board. The five community
    // cards span plate x 457–822, so the inner seats park outside that span
    // and below their own hole cards.
    1: { x: 310, y: 452 },
    2: { x: 404, y: 452 },
    3: { x: 876, y: 452 },
    4: { x: 970, y: 452 },
  };
  return bets[visual] ?? { x: 640, y: 400 };
}

export function stackedChipCount(amount: number): number {
  if (amount <= 0) return 0;
  // True-size chips are 3.3 mm thick, so a readable stack is a real pile
  // rather than a few giant cylinders.
  if (amount < 100) return 6;
  if (amount < 500) return 10;
  if (amount < 2000) return 14;
  return 18;
}

/** Pot sits as a tight cluster of smaller stacks, spaced by one chip diameter. */
export const POT_AWARD_MS = 800;

export const STREET_BET_MS = 450;

/** Street bets leave the betting line and slide into the center pot. */
export function streetBetPose(
  from: { x: number; z: number },
  to: { x: number; z: number },
  t: number,
): { x: number; z: number } {
  const u = Math.min(1, Math.max(0, t));
  const eased = u * u * (3 - 2 * u);
  return {
    x: from.x + (to.x - from.x) * eased,
    z: from.z + (to.z - from.z) * eased,
  };
}

/** Showdown pot stays on the felt and slides from the center to the winner. */
export function potAwardPose(
  from: { x: number; z: number },
  to: { x: number; z: number },
  t: number,
): { x: number; z: number } {
  const u = Math.min(1, Math.max(0, t));
  const eased = u * u * (3 - 2 * u);
  return {
    x: from.x + (to.x - from.x) * eased,
    z: from.z + (to.z - from.z) * eased,
  };
}

export function potStackLayout(totalPot: number): Array<{ amount: number; dx: number; dz: number }> {
  if (totalPot <= 0) return [];
  const step = CHIP_DIAMETER_M * 1.15;
  const slices = [
    Math.ceil(totalPot * 0.28),
    Math.ceil(totalPot * 0.22),
    Math.ceil(totalPot * 0.2),
    Math.ceil(totalPot * 0.16),
    Math.max(25, Math.ceil(totalPot * 0.14)),
  ];
  const spots: Array<[number, number]> = [
    [-step, 0],
    [step, 0.004],
    [0, -step],
    [-step * 0.55, step * 0.85],
    [step * 0.55, step * 0.85],
  ];
  return slices.map((amount, i) => ({ amount, dx: spots[i][0], dz: spots[i][1] }));
}
