import { PLATE_ANCHORS } from './plateCalibration.ts';
import { heroBetAnchor, heroHolePose, opponentBetPlate, opponentHolePose, platePixelToFelt } from './tableLayout.ts';

/** Photoreal plate felt plane. */
export const HOLDEM3D_TABLE_FELT_Y = 0;
export const HOLDEM3D_CARD_REST_Y = HOLDEM3D_TABLE_FELT_Y + 0.00045;
export const HOLDEM3D_CARD_SHADOW_Y = HOLDEM3D_TABLE_FELT_Y + 0.00012;

export interface Holdem3DSeatPose {
  position: [number, number, number];
  rotationYDeg: number;
}

export interface Holdem3DCharacterSeat {
  visualIndex: 1 | 2 | 3 | 4;
  character: 'Marcus' | 'Elena' | 'Minsu' | 'Jack';
  glb: string;
  pose: Holdem3DSeatPose;
  dealClip: 'deal_left' | 'deal_right';
}

export const HOLDEM3D_CHARACTER_SEATS: Holdem3DCharacterSeat[] = [
  {
    visualIndex: 1,
    character: 'Marcus',
    glb: '/3d/glb/opp_marcus.glb',
    pose: { position: [-1.04, -0.25, -0.44], rotationYDeg: 32.09 },
    dealClip: 'deal_left',
  },
  {
    visualIndex: 2,
    character: 'Elena',
    glb: '/3d/glb/opp_elena.glb',
    pose: { position: [-0.56, -0.25, -0.8], rotationYDeg: 13.75 },
    dealClip: 'deal_left',
  },
  {
    visualIndex: 3,
    character: 'Minsu',
    glb: '/3d/glb/opp_minsu.glb',
    pose: { position: [0.56, -0.19, -0.8], rotationYDeg: -13.75 },
    dealClip: 'deal_right',
  },
  {
    visualIndex: 4,
    character: 'Jack',
    glb: '/3d/glb/opp_jack.glb',
    pose: { position: [1.04, -0.25, -0.44], rotationYDeg: -32.09 },
    dealClip: 'deal_right',
  },
];

const LOCAL_POSE: Holdem3DSeatPose = {
  position: [0, -0.22, 0.96],
  rotationYDeg: 180,
};

const EXTRA_POSES: Record<number, Holdem3DSeatPose> = {
  5: { position: [0.92, -0.22, 0.52], rotationYDeg: -118 },
  6: { position: [-0.92, -0.22, 0.52], rotationYDeg: 118 },
  7: { position: [1.18, -0.22, 0.08], rotationYDeg: -78 },
  8: { position: [-1.18, -0.22, 0.08], rotationYDeg: 78 },
};

export function mapServerSeatToVisual(
  serverSeat: number,
  youSeatIndex: number,
  maxSeats: number
): number {
  const seats = Math.max(1, Math.floor(maxSeats) || 1);
  const seat = ((Math.floor(serverSeat) % seats) + seats) % seats;
  if (youSeatIndex < 0) return seat;
  const you = ((Math.floor(youSeatIndex) % seats) + seats) % seats;
  return (seat - you + seats) % seats;
}

export function visualSeatWorld(visualIndex: number): Holdem3DSeatPose {
  if (visualIndex === 0) return LOCAL_POSE;
  const character = HOLDEM3D_CHARACTER_SEATS.find((s) => s.visualIndex === visualIndex);
  if (character) return character.pose;
  return EXTRA_POSES[visualIndex] ?? {
    position: [Math.sin(visualIndex) * 1.1, -0.22, Math.cos(visualIndex) * 0.7],
    rotationYDeg: 0,
  };
}

export function holeCardAnchor(visualIndex: number): [number, number, number] {
  if (visualIndex === 0) {
    const left = heroHolePose(0);
    const right = heroHolePose(1);
    return [(left.x + right.x) / 2, HOLDEM3D_CARD_REST_Y, (left.z + right.z) / 2];
  }
  if (visualIndex >= 1 && visualIndex <= 4) {
    const left = opponentHolePose(visualIndex, 0);
    const right = opponentHolePose(visualIndex, 1);
    return [(left.x + right.x) / 2, HOLDEM3D_CARD_REST_Y, (left.z + right.z) / 2];
  }
  const pose = visualSeatWorld(visualIndex);
  return [pose.position[0] * 0.35, HOLDEM3D_CARD_REST_Y, 0.18];
}

export function chipBetAnchor(visualIndex: number): [number, number, number] {
  if (visualIndex === 0) {
    const bet = heroBetAnchor();
    return [bet.x, HOLDEM3D_TABLE_FELT_Y, bet.z];
  }
  if (visualIndex >= 1 && visualIndex <= 4) {
    const plate = opponentBetPlate(visualIndex);
    const felt = platePixelToFelt(plate.x, plate.y);
    return [felt.x, HOLDEM3D_TABLE_FELT_Y, felt.z];
  }
  const [x, , z] = holeCardAnchor(visualIndex);
  return [x * 0.72, HOLDEM3D_TABLE_FELT_Y, z];
}

export interface ResolvedHoldem3DSeat {
  serverSeat: number;
  visualIndex: number;
  character: string | null;
  glb: string | null;
  dealClip: 'deal_left' | 'deal_center' | 'deal_right' | 'deal_player';
  pose: Holdem3DSeatPose;
}

export function resolveHoldem3DSeat(
  serverSeat: number,
  youSeatIndex: number,
  maxSeats: number
): ResolvedHoldem3DSeat {
  const visualIndex = mapServerSeatToVisual(serverSeat, youSeatIndex, maxSeats);
  const pose = visualSeatWorld(visualIndex);
  if (visualIndex === 0) {
    return {
      serverSeat,
      visualIndex,
      character: 'Local Player',
      glb: '/3d/glb/fp_hands.glb',
      dealClip: 'deal_player',
      pose,
    };
  }
  const character = HOLDEM3D_CHARACTER_SEATS.find((s) => s.visualIndex === visualIndex);
  if (character) {
    return {
      serverSeat,
      visualIndex,
      character: character.character,
      glb: character.glb,
      dealClip: character.dealClip,
      pose,
    };
  }
  return {
    serverSeat,
    visualIndex,
    character: null,
    glb: null,
    dealClip: visualIndex % 2 === 0 ? 'deal_left' : 'deal_right',
    pose,
  };
}

export function communityCardAnchor(index: number): [number, number, number] {
  const anchor = PLATE_ANCHORS.board[Math.max(0, Math.min(4, index))] ?? PLATE_ANCHORS.board[2];
  return [anchor[0], HOLDEM3D_CARD_REST_Y, anchor[2]];
}

export function localHoleCardAnchor(index: 0 | 1): [number, number, number] {
  const pose = heroHolePose(index);
  return [pose.x, HOLDEM3D_CARD_REST_Y, pose.z];
}
