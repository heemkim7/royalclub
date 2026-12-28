/** Photoreal plate calibration. Plate pixels are 1280×720; world units are metres, felt at Y = 0. */

export const PLATE_WIDTH = 1280;
export const PLATE_HEIGHT = 720;
export const PLATE_SRC = '/3d/plate/seated_plate.webp';
export const PLATE_SRC_FALLBACK = '/3d/plate/seated_plate.jpg';

export const PLATE_CAMERA = {
  position: [0, 0.56, 1.08] as [number, number, number],
  lookAt: [0, 0, -0.3201] as [number, number, number],
  fovVerticalDeg: 42.554,
};

/** Dealer action clips play faster than realtime so a practice street can finish. */
export const DEALER_ACTION_RATE = 2.4;

export interface PlateBox {
  x: number;
  y: number;
  w: number;
  h: number;
  feather: number;
}

export interface SeatMask extends PlateBox {
  id: SeatVideoId;
  visualIndex: number;
  face: [number, number];
}

export type SeatVideoId =
  | 'seat_1_marcus'
  | 'seat_2_elena'
  | 'dealer'
  | 'seat_3_minsu'
  | 'seat_4_jack';

export const DEALER_IDLE_BOX: PlateBox = { x: 544, y: 50, w: 196, h: 410, feather: 14 };
export const DEALER_ACTION_BOX: PlateBox = { x: 460, y: 50, w: 360, h: 410, feather: 14 };
export const HANDS_BOX: PlateBox = { x: 0, y: 420, w: 1280, h: 300, feather: 0 };

export const SEAT_MASKS: SeatMask[] = [
  { id: 'seat_1_marcus', visualIndex: 1, x: 0, y: 90, w: 300, h: 360, feather: 14, face: [150, 168] },
  { id: 'seat_2_elena', visualIndex: 2, x: 300, y: 100, w: 244, h: 340, feather: 14, face: [422, 188] },
  { id: 'dealer', visualIndex: -1, x: 544, y: 50, w: 196, h: 410, feather: 14, face: [642, 128] },
  { id: 'seat_3_minsu', visualIndex: 3, x: 740, y: 110, w: 244, h: 330, feather: 14, face: [862, 196] },
  { id: 'seat_4_jack', visualIndex: 4, x: 984, y: 80, w: 296, h: 370, feather: 14, face: [1132, 168] },
];

/** Felt edge just in front of each seat, below the hands and above the hole cards. */
export const SEAT_RAILS: Record<number, [number, number]> = {
  1: [168, 408],
  2: [430, 418],
  3: [850, 418],
  4: [1112, 408],
};

export const PLATE_ANCHORS = {
  board: [
    [-0.1903, 0.0, 0.0575],
    [-0.0951, 0.0, 0.0575],
    [0.0, 0.0, 0.0575],
    [0.0951, 0.0, 0.0575],
    [0.1903, 0.0, 0.0575],
  ] as Array<[number, number, number]>,
  pot: [0.0, 0.0, -0.1199] as [number, number, number],
  burn: [-0.1267, 0.0, -0.1797] as [number, number, number],
  // Open felt above seat 1's bet and left of seat 2's lane, clear of the muck.
  button: [-0.4298, 0.0, -0.1616] as [number, number, number],
  myHoleL: [-0.0631, 0.0, 0.2215] as [number, number, number],
  myHoleR: [0.0631, 0.0, 0.2215] as [number, number, number],
  myChips: [0.393, 0.0, 0.2016] as [number, number, number],
  seats: {
    1: { cards: [-0.4873, 0.0, -0.0253], chips: [-0.5763, 0.0, 0.0147] },
    2: { cards: [-0.2717, 0.0, -0.1199], chips: [-0.3772, 0.0, -0.1131] },
    3: { cards: [0.2717, 0.0, -0.1199], chips: [0.3772, 0.0, -0.1131] },
    4: { cards: [0.4873, 0.0, -0.0253], chips: [0.5763, 0.0, 0.0147] },
  } as Record<number, { cards: [number, number, number]; chips: [number, number, number] }>,
};

export interface DealerRelease {
  clip: string;
  file: string;
  duration: number;
  releaseTime: number;
  /** Clip time when the hand leaves the card at its destination. */
  placeTime?: number;
  releasePoint: [number, number, number];
  sweep?: Array<{ time: number; point: [number, number, number] }>;
}

export const DEALER_RELEASES: Record<string, DealerRelease> = {
  deal_left: {
    clip: 'deal_left',
    file: '/3d/seats/dealer/dealer_deal_left_v1.mp4',
    duration: 3.04,
    releaseTime: 1.375,
    releasePoint: [-0.1321, 0.0, -0.3201],
  },
  deal_right: {
    clip: 'deal_right',
    file: '/3d/seats/dealer/dealer_deal_right_v1.mp4',
    duration: 3.04,
    releaseTime: 1.542,
    releasePoint: [0.1091, 0.0, -0.3424],
  },
  deal_player: {
    clip: 'deal_player',
    file: '/3d/seats/dealer/dealer_deal_player_v1.mp4',
    duration: 3.04,
    releaseTime: 1.458,
    releasePoint: [-0.0031, 0.0, -0.2609],
  },
  deal_board: {
    clip: 'deal_board',
    file: '/3d/seats/dealer/dealer_deal_board_v1.mp4',
    duration: 4.04,
    releaseTime: 2.208,
    // 2.75s is the frame where the hand lifts off the community slot.
    placeTime: 2.75,
    releasePoint: [-0.0133, 0.0, -0.1651],
    // Pre-release frames stay on the dealer rail. After contact the hand
    // carries the card toward the community line, closer to the player.
    sweep: [
      { time: 1.292, point: [-0.1945, 0.0, -0.2328] },
      { time: 1.958, point: [0.0931, 0.0, -0.1907] },
      { time: 2.4, point: [-0.08, 0.0, -0.08] },
      { time: 2.7, point: [-0.17, 0.0, 0.03] },
    ],
  },
  push_pot: {
    clip: 'push_pot',
    file: '/3d/seats/dealer/dealer_push_pot_v1.mp4',
    duration: 3.04,
    releaseTime: 1.583,
    releasePoint: [-0.0016, 0.0, -0.2568],
  },
  burn: {
    clip: 'burn',
    file: '/3d/seats/dealer/dealer_burn_v1.mp4',
    duration: 3.04,
    // 1.167s shows the card already on the felt with the fingers still above it.
    // 1.583s is the frame where the hand covers the card.
    releaseTime: 1.583,
    // 2.05s is the frame where the hand has left the card at the burn pile.
    placeTime: 2.05,
    releasePoint: [0.0047, 0.0, -0.2487],
    // After contact the hand sweeps the card to the burn pile.
    sweep: [
      { time: 1.9, point: [-0.04, 0.0, -0.22] },
      { time: 2.05, point: [-0.1267, 0.0, -0.1797] },
    ],
  },
};

export function seatIdForVisual(visual: number): SeatVideoId | null {
  if (visual === 1) return 'seat_1_marcus';
  if (visual === 2) return 'seat_2_elena';
  if (visual === 3) return 'seat_3_minsu';
  if (visual === 4) return 'seat_4_jack';
  if (visual < 0) return 'dealer';
  return null;
}

export function dealerClipForVisual(visual: number): string {
  if (visual === 0) return 'deal_player';
  if (visual === 1 || visual === 2) return 'deal_left';
  return 'deal_right';
}

/** Map older GLB clip names onto the v2 video clip ids. */
export function normalizeSeatClip(clip: string): string {
  if (clip === 'check_tap') return 'check';
  if (clip === 'fold_muck') return 'fold';
  if (clip === 'bet_push') return 'call_raise';
  if (clip === 'win_react') return 'win';
  if (clip === 'lose_react') return 'lose';
  if (clip === 'deal_center' || clip === 'flop_reveal') return 'deal_board';
  if (clip === 'win_sweep') return 'push_pot';
  if (clip === 'squeeze_peek') return 'peek';
  if (clip === 'chip_push') return 'chip_push';
  return clip;
}

export function seatClipUrl(seatId: SeatVideoId, clip: string, variant: 'v1' | 'v2' = 'v1'): string {
  const normalized = normalizeSeatClip(clip);
  if (seatId === 'dealer') {
    if (normalized === 'idle' || normalized === 'neutral') {
      const ver = variant === 'v2' ? 'v2' : 'v1';
      return `/3d/seats/dealer/dealer_idle_${ver}.mp4`;
    }
    const release = DEALER_RELEASES[normalized];
    return release?.file ?? '/3d/seats/dealer/dealer_idle_v1.mp4';
  }
  const readyV2 = normalized === 'idle' || normalized === 'neutral';
  const ver = variant === 'v2' && readyV2 ? 'v2' : 'v1';
  return `/3d/seats/${seatId}/${normalized}_${ver}.mp4`;
}

/** Opaque idle silhouette. A still person matches the plate, so a difference matte goes see-through. */
export function seatIdleMatteUrl(seatId: SeatVideoId): string {
  return `/3d/seats/${seatId}/idle_matte.png`;
}

export function isLoopClip(clip: string): boolean {
  const normalized = normalizeSeatClip(clip);
  return normalized === 'idle' || normalized === 'neutral';
}

export function isDealerAction(clip: string): boolean {
  return Boolean(DEALER_RELEASES[normalizeSeatClip(clip)]);
}

/**
 * Idle dealer video is 196px wide and action video is 360px. Keep the current
 * crop until the new clip reports its own width, otherwise the canvas stretches
 * the previous frame and the plate shows a second dealer.
 */
export function dealerBoxForVideo(clip: string, videoWidth: number, current: PlateBox): PlateBox | null {
  if (videoWidth <= 0) return null;
  const action = isDealerAction(clip);
  const readyW = action ? DEALER_ACTION_BOX.w : DEALER_IDLE_BOX.w;
  if (videoWidth !== readyW) return null;
  return action ? DEALER_ACTION_BOX : DEALER_IDLE_BOX;
}

/** A clip change must hard-cut. Blending two head poses leaves a second face. */
export function dealerCrossfadeAllowed(previousClip: string, nextClip: string): boolean {
  return normalizeSeatClip(previousClip) === normalizeSeatClip(nextClip);
}

/** Draw only after the new clip has decoded a frame at its own crop width. */
export function dealerFrameReady(clip: string, videoWidth: number, readyState: number): boolean {
  if (readyState < 2) return false;
  return dealerBoxForVideo(clip, videoWidth, DEALER_IDLE_BOX) !== null;
}
