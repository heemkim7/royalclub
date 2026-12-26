/** Real poker card size. World units are metres. */
export const CARD_WIDTH_M = 0.0635;
export const CARD_LENGTH_M = 0.0889;
export const CARD_THICKNESS_M = 0.0003;

/** Card_Template in props.glb is authored at 64 × 89 mm. */
export const CARD_TEMPLATE_WIDTH_M = 0.064;
export const CARD_TEMPLATE_LENGTH_M = 0.089;
/** Rest cards are flattened to the real 0.3 mm stock, so Y scale stays 1. */
export const CARD_TEMPLATE_THICKNESS_M = CARD_THICKNESS_M;

export const SQUEEZE_MAX_HINGE_RAD = (40 * Math.PI) / 180;

export function cardMeshScale(): { x: number; y: number; z: number } {
  return {
    x: CARD_WIDTH_M / CARD_TEMPLATE_WIDTH_M,
    y: CARD_THICKNESS_M / CARD_TEMPLATE_THICKNESS_M,
    z: CARD_LENGTH_M / CARD_TEMPLATE_LENGTH_M,
  };
}

/** Face normal is −Y and back normal is +Y. Flat rest keeps the card on the felt. */
export function cardRestRotationX(faceUp: boolean): number {
  return faceUp ? Math.PI : 0;
}

export function squeezeHingeAngle(peel: number): number {
  const t = Math.max(0, Math.min(1, peel));
  return t * SQUEEZE_MAX_HINGE_RAD;
}

/**
 * Rotate a face-down card around its near (+Z) edge so the far edge lifts
 * toward the camera. `restZ` is the card centre on the felt.
 */
export function squeezeHingePose(
  peel: number,
  restZ: number,
  feltY = 0
): { rotationX: number; y: number; z: number } {
  const rotationX = squeezeHingeAngle(peel);
  const half = CARD_LENGTH_M / 2;
  const y = feltY + 0.0004 + Math.sin(rotationX) * half;
  const z = restZ + half * (1 - Math.cos(rotationX));
  return { rotationX, y, z };
}

/**
 * Squeeze keeps the near edge planted and lifts the far edge, then turns the
 * face toward the camera so the corner index can be read.
 *
 * Face-up rest is rotation.x = PI. Adding the hinge angle lifts the far
 * edge toward the seated camera; the matching centre offset keeps the near
 * edge on the felt.
 * The card stays within 45° of the felt, so it never stands up like a billboard.
 */
export function squeezeRevealPose(
  peel: number,
  restZ: number,
  feltY = 0
): { rotationX: number; y: number; z: number; faceUp: boolean } {
  const hinge = squeezeHingePose(peel, restZ, feltY);
  if (peel <= 0.02) {
    return { rotationX: 0, y: feltY + 0.0004, z: restZ, faceUp: false };
  }
  // Face-up rest is PI, which points the printed face straight up. The seated
  // camera looks from +Z, so the lifted face has to tilt toward +Z as well.
  // Subtracting the hinge turns the face away and the card disappears edge-on.
  // Adding the hinge keeps the face toward the camera while the far edge rises.
  return {
    rotationX: Math.PI + hinge.rotationX,
    y: hinge.y,
    z: hinge.z,
    faceUp: true,
  };
}

/** Authored squeeze mesh lifts its +Z edge. Yaw 180° puts that lift on the far edge. */
export const SQUEEZE_MESH_YAW = Math.PI;

/**
 * Scale the authored bend by drag progress. `restY` is the flat height of that
 * card side, so peel 0 lies flat and peel 1 keeps the full bend.
 */
export function squeezeBendY(localY: number, restY: number, peel: number): number {
  const t = Math.max(0, Math.min(1, peel));
  return restY + (localY - restY) * t;
}

/**
 * Card_Template bows about 0.3 mm toward the centre. Flatten both faces so a
 * resting card lies on the felt instead of letting the contact shadow show through.
 */
export function flattenedCardY(isFace: boolean): number {
  return isFace ? -CARD_THICKNESS_M / 2 : CARD_THICKNESS_M / 2;
}
