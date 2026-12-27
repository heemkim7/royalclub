import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

export type CastId = 'sophia' | 'marcus' | 'elena' | 'minsu' | 'jack';
export type CastAction =
  | 'idle'
  | 'deal_left'
  | 'deal_right'
  | 'deal_player'
  | 'deal_board'
  | 'burn'
  | 'push_pot'
  | 'check'
  | 'call_raise'
  | 'fold'
  | 'win'
  | 'lose'
  | 'glance_player'
  | 'glance_chips'
  | 'confident'
  | 'nervous'
  | 'tank';

export interface CastRig {
  id: CastId;
  root: THREE.Group;
  head: THREE.Object3D;
  torso: THREE.Object3D;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  handL: THREE.Object3D;
  handR: THREE.Object3D;
  forearmL: THREE.Object3D;
  forearmR: THREE.Object3D;
  chest: THREE.Object3D;
  phase: number;
  action: CastAction;
  actionT: number;
  lookYaw: number;
  lookPitch: number;
  armLSign: number;
  armRSign: number;
  /** Bind-pose torso height. The Quaternius armature is scaled 100x, so this stays near 0.0016. */
  torsoRestY: number;
  chestRestX: number;
  headRestX: number;
}

export interface HandRig {
  root: THREE.Group;
  left: THREE.Group;
  right: THREE.Group;
  mode: 'idle' | 'peek' | 'chip_push' | 'check' | 'fold';
  modeT: number;
}

const CAST_URL: Record<CastId, string> = {
  sophia: '/3d/glb/cast/sophia.glb',
  marcus: '/3d/glb/cast/marcus.glb',
  elena: '/3d/glb/cast/elena.glb',
  minsu: '/3d/glb/cast/minsu.glb',
  jack: '/3d/glb/cast/jack.glb',
};

const loader = new GLTFLoader();
const cache = new Map<string, Promise<THREE.Group>>();

function loadScene(url: string): Promise<THREE.Group> {
  const hit = cache.get(url);
  if (hit) return hit;
  const pending = loader.loadAsync(url).then((gltf) => gltf.scene);
  cache.set(url, pending);
  return pending;
}

function bone(root: THREE.Object3D, name: string): THREE.Object3D {
  const found = root.getObjectByName(name);
  if (!found) throw new Error(`cast bone missing: ${name}`);
  return found;
}

function mat(color: number, roughness = 0.55): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.04 });
}

function addMesh(parent: THREE.Object3D, geo: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

/** Hip bone height in the bind pose, metres. */
export function castHipHeight(id: CastId): number {
  return id === 'sophia' || id === 'elena' ? 1.002 : 0.894;
}

/** Chair-seat height that puts the resting hands on the table rail. */
export function castSeatY(id: CastId): number {
  return id === 'sophia' || id === 'elena' ? -0.12 : -0.14;
}

const SOPHIA_ARM = {
  upperL: [1.05, 0.22, -1.55] as const,
  upperR: [1.05, -0.22, 1.55] as const,
  foreL: [0.85, 0, 0] as const,
  foreR: [0.85, 0, 0] as const,
};
const ELENA_ARM = {
  upperL: [-1.15, -0.35, -1.15] as const,
  upperR: [-1.15, 0.35, 1.15] as const,
  foreL: [-1.15, 0, 0] as const,
  foreR: [-1.15, 0, 0] as const,
};
const MALE_ARM = {
  upperL: [-1.45, 0.85, -0.15] as const,
  upperR: [-1.45, -0.85, 0.15] as const,
  foreL: [-0.55, 0, 0] as const,
  foreR: [-0.55, 0, 0] as const,
};

function armRest(id: CastId) {
  if (id === 'sophia') return SOPHIA_ARM;
  if (id === 'elena') return ELENA_ARM;
  return MALE_ARM;
}

function castIdOf(root: THREE.Object3D): CastId {
  const name = root.name;
  if (name === 'sophia' || name === 'marcus' || name === 'elena' || name === 'minsu' || name === 'jack') return name;
  return root.userData.male === true ? 'marcus' : 'elena';
}

/** Quaternius hands read oversized at table distance. Scale the palm, keep the wrist attached. */
export const CAST_HAND_SCALE = 0.68;

function curlFingers(root: THREE.Object3D): void {
  const curls: Array<[string, number]> = [
    ['Index1L', 0.35], ['Index2L', 0.45], ['Index3L', 0.3],
    ['Middle1L', 0.4], ['Middle2L', 0.5], ['Middle3L', 0.32],
    ['Ring1L', 0.42], ['Ring2L', 0.5], ['Ring3L', 0.32],
    ['Pinky1L', 0.4], ['Pinky2L', 0.48], ['Pinky3L', 0.3],
    ['Index2L', 0.4], ['Index3L', 0.45], ['Index4L', 0.3],
    ['Middle2L', 0.42], ['Middle3L', 0.48], ['Middle4L', 0.3],
    ['Ring2L', 0.42], ['Ring3L', 0.48], ['Ring4L', 0.3],
    ['Pinky2L', 0.4], ['Pinky3L', 0.46], ['Pinky4L', 0.28],
  ];
  for (const side of ['L', 'R'] as const) {
    for (const [base, amount] of curls) {
      const name = base.endsWith('L') ? base.slice(0, -1) + side : base;
      const joint = root.getObjectByName(name);
      if (joint) joint.rotation.x = amount;
    }
  }
}

/** Seated rest pose measured on the Quaternius modular rig.
 * Thighs swing forward, knees bend the shins down, and both hands rest
 * in front of the chest at rail height instead of staying in the bind T-pose. */
export function applySeatedPose(root: THREE.Object3D): void {
  bone(root, 'UpperLegL').rotation.set(1.55, 0, 0.06);
  bone(root, 'UpperLegR').rotation.set(1.55, 0, -0.06);
  bone(root, 'LowerLegL').rotation.set(1.48, 0, 0);
  bone(root, 'LowerLegR').rotation.set(1.48, 0, 0);
  const rest = armRest(castIdOf(root));
  bone(root, 'UpperArmL').rotation.set(rest.upperL[0], rest.upperL[1], rest.upperL[2]);
  bone(root, 'UpperArmR').rotation.set(rest.upperR[0], rest.upperR[1], rest.upperR[2]);
  bone(root, 'LowerArmL').rotation.set(rest.foreL[0], rest.foreL[1], rest.foreL[2]);
  bone(root, 'LowerArmR').rotation.set(rest.foreR[0], rest.foreR[1], rest.foreR[2]);
  bone(root, 'Chest').rotation.set(0.08, 0, 0);
  bone(root, 'HandL').scale.setScalar(CAST_HAND_SCALE);
  bone(root, 'HandR').scale.setScalar(CAST_HAND_SCALE);
  curlFingers(root);
}

function isMaleCast(id: CastId): boolean {
  return id === 'marcus' || id === 'minsu' || id === 'jack';
}

/** Kept for callers that still drop a standing rig onto a chair. */
export function seatDropFor(id: CastId): number {
  return castHipHeight(id) + castSeatY(id);
}

function dressAccessories(id: CastId, head: THREE.Object3D, chest: THREE.Object3D): void {
  if (id === 'sophia') {
    const bow = new THREE.Group();
    bow.position.set(0, 0.12, 0.1);
    addMesh(bow, new THREE.BoxGeometry(0.055, 0.022, 0.016), mat(0x141414, 0.35), -0.024, 0, 0);
    addMesh(bow, new THREE.BoxGeometry(0.055, 0.022, 0.016), mat(0x141414, 0.35), 0.024, 0, 0);
    addMesh(bow, new THREE.SphereGeometry(0.01, 8, 6), mat(0x1a1a1a, 0.3), 0, 0, 0.006);
    chest.add(bow);
    const vest = addMesh(chest, new THREE.BoxGeometry(0.2, 0.18, 0.03), mat(0x16141c, 0.62), 0, 0.01, 0.09);
    vest.scale.set(1, 1, 0.55);
  }
  if (id === 'marcus' || id === 'jack') {
    const glasses = new THREE.Group();
    glasses.position.set(0, 0.03, 0.1);
    const frame = mat(id === 'jack' ? 0x2a2118 : 0x1a1a1a, 0.3);
    for (const side of [-1, 1]) {
      const lens = addMesh(glasses, new THREE.TorusGeometry(0.028, 0.004, 6, 12), frame, side * 0.038, 0, 0);
      lens.rotation.x = 0;
    }
    addMesh(glasses, new THREE.BoxGeometry(0.02, 0.004, 0.004), frame, 0, 0.002, 0);
    head.add(glasses);
  }
  if (id === 'jack') {
    const brim = addMesh(head, new THREE.CylinderGeometry(0.13, 0.13, 0.012, 16), mat(0x3a2a1c, 0.7), 0, 0.12, 0.01);
    brim.rotation.x = 0.04;
    addMesh(head, new THREE.CylinderGeometry(0.075, 0.085, 0.07, 14), mat(0x4a3424, 0.66), 0, 0.155, 0);
  }
  if (id === 'elena') {
    addMesh(head, new THREE.SphereGeometry(0.018, 8, 6), mat(0xd4af37, 0.35), 0.07, -0.02, 0.02);
    addMesh(head, new THREE.SphereGeometry(0.018, 8, 6), mat(0xd4af37, 0.35), -0.07, -0.02, 0.02);
  }
}

function makeChair(): THREE.Group {
  const chair = new THREE.Group();
  chair.name = 'chair';
  const leather = mat(0x3a241c, 0.55);
  const wood = mat(0x2a1c14, 0.6);
  addMesh(chair, new THREE.CylinderGeometry(0.24, 0.26, 0.07, 16), leather, 0, -0.035, -0.02);
  addMesh(chair, new THREE.BoxGeometry(0.42, 0.46, 0.06), leather, 0, 0.26, -0.24);
  addMesh(chair, new THREE.CylinderGeometry(0.03, 0.04, 0.5, 8), wood, 0, -0.28, -0.02);
  return chair;
}

export async function loadSeatedCharacter(id: CastId): Promise<CastRig> {
  const source = await loadScene(CAST_URL[id]);
  const model = cloneSkinned(source) as THREE.Group;
  model.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
  });
  model.name = id;
  model.userData.male = isMaleCast(id);
  applySeatedPose(model);
  const head = bone(model, 'Head');
  const chest = bone(model, 'Chest');
  dressAccessories(id, head, chest);

  const root = new THREE.Group();
  root.name = `cast_${id}`;
  root.add(makeChair());
  root.add(model);

  return {
    id,
    root,
    head,
    torso: bone(model, 'Torso'),
    chest,
    armL: bone(model, 'UpperArmL'),
    armR: bone(model, 'UpperArmR'),
    forearmL: bone(model, 'LowerArmL'),
    forearmR: bone(model, 'LowerArmR'),
    handL: bone(model, 'HandL'),
    handR: bone(model, 'HandR'),
    phase: Math.random() * Math.PI * 2,
    action: 'idle',
    actionT: 0,
    lookYaw: 0,
    lookPitch: 0,
    armLSign: isMaleCast(id) ? 1 : -1,
    armRSign: isMaleCast(id) ? -1 : 1,
    torsoRestY: bone(model, 'Torso').position.y,
    chestRestX: chest.rotation.x,
    headRestX: head.rotation.x,
  };
}

function handMesh(skin: THREE.Material, cuff: THREE.Material, mirror: number): THREE.Group {
  const hand = new THREE.Group();
  const palm = addMesh(hand, new THREE.BoxGeometry(0.078, 0.022, 0.086), skin, 0, 0, 0);
  palm.scale.set(1, 1, 1);
  for (let i = 0; i < 4; i++) {
    const finger = new THREE.Group();
    finger.name = `finger_${i}`;
    finger.position.set((i - 1.5) * 0.018, 0.002, -0.046);
    const len = i === 1 || i === 2 ? 0.058 : 0.048;
    const proximal = addMesh(finger, new THREE.CapsuleGeometry(0.0085, len * 0.55, 3, 8), skin, 0, 0, -len * 0.28);
    proximal.rotation.x = Math.PI / 2;
    const distal = new THREE.Group();
    distal.position.set(0, 0, -len * 0.58);
    const tip = addMesh(distal, new THREE.CapsuleGeometry(0.0074, len * 0.38, 3, 8), skin, 0, 0, -len * 0.16);
    tip.rotation.x = Math.PI / 2;
    distal.rotation.x = 0.28;
    finger.add(distal);
    finger.rotation.x = 0.12;
    hand.add(finger);
  }
  const thumb = new THREE.Group();
  thumb.position.set(mirror * 0.042, 0, 0.006);
  const thumbMesh = addMesh(thumb, new THREE.CapsuleGeometry(0.0095, 0.034, 3, 8), skin, 0, 0, -0.014);
  thumbMesh.rotation.x = Math.PI / 2;
  thumb.rotation.z = mirror * 0.55;
  thumb.rotation.y = mirror * -0.35;
  hand.add(thumb);
  const wrist = addMesh(hand, new THREE.CylinderGeometry(0.024, 0.028, 0.046, 10), skin, 0, 0, 0.058);
  wrist.rotation.x = Math.PI / 2;
  const cuffRing = addMesh(hand, new THREE.CylinderGeometry(0.03, 0.03, 0.018, 12), mat(0xf4f1ea, 0.42), 0, 0.001, 0.088);
  cuffRing.rotation.x = Math.PI / 2;
  const sleeve = addMesh(hand, new THREE.CylinderGeometry(0.024, 0.028, 0.045, 12), cuff, 0, -0.002, 0.112);
  sleeve.rotation.x = Math.PI / 2;
  return hand;
}

export function buildFirstPersonHands(): HandRig {
  const root = new THREE.Group();
  root.name = 'fp_hands';
  const skin = new THREE.MeshStandardMaterial({ color: 0xe0b089, roughness: 0.46, metalness: 0.02, emissive: 0x3a2418, emissiveIntensity: 0.18 });
  const cuff = mat(0x1c1a22, 0.55);
  const left = handMesh(skin, cuff, 1);
  const right = handMesh(skin, cuff, -1);
  root.scale.setScalar(1.42);
  // Hands lie flat on the near rail. Backs face the seated camera, fingers reach the hero cards.
  left.position.set(-0.062, 0.05, 0.468);
  right.position.set(0.07, 0.05, 0.474);
  left.rotation.set(-0.12, 0.16, 0.06);
  right.rotation.set(-0.1, -0.14, -0.06);
  root.add(left, right);
  return { root, left, right, mode: 'idle', modeT: 0 };
}

const ACTION_MS: Record<CastAction, number> = {
  idle: 0,
  deal_left: 1100,
  deal_right: 1100,
  deal_player: 1100,
  deal_board: 1200,
  burn: 900,
  push_pot: 1400,
  check: 900,
  call_raise: 1100,
  fold: 1000,
  win: 1600,
  lose: 1500,
  glance_player: 1400,
  glance_chips: 1400,
  confident: 1500,
  nervous: 1500,
  tank: 1800,
};

export function castActionMs(action: CastAction): number {
  return ACTION_MS[action] ?? 1000;
}

export function playCastAction(rig: CastRig, action: CastAction): void {
  if (action === 'idle') {
    rig.action = 'idle';
    rig.actionT = 0;
    return;
  }
  rig.action = action;
  rig.actionT = 0;
}

function ease(t: number): number {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
}

function pulse(t: number): number {
  const u = Math.min(1, Math.max(0, t));
  return Math.sin(u * Math.PI);
}

export function updateCast(rig: CastRig, dt: number, now: number, lookYaw: number, lookPitch: number): void {
  rig.lookYaw += (lookYaw - rig.lookYaw) * Math.min(1, dt * 3.2);
  rig.lookPitch += (lookPitch - rig.lookPitch) * Math.min(1, dt * 3.2);
  const breath = Math.sin(now * 1.7 + rig.phase);

  let yaw = rig.lookYaw;
  let pitch = rig.lookPitch + breath * 0.025;
  let reach = 0;
  let side = 0;
  let tap = 0;
  let fold = 0;
  let cheer = 0;
  let slump = 0;

  if (rig.action !== 'idle') {
    rig.actionT += dt * 1000;
    const dur = castActionMs(rig.action);
    const t = Math.min(1, rig.actionT / dur);
    const beat = pulse(t);
    if (rig.action.startsWith('deal') || rig.action === 'burn' || rig.action === 'push_pot') {
      reach = beat;
      side = rig.action === 'deal_left' ? -0.55 : rig.action === 'deal_right' ? 0.55 : 0;
      pitch = -0.16 * beat;
    } else if (rig.action === 'call_raise') {
      reach = beat;
    } else if (rig.action === 'check') {
      tap = Math.abs(Math.sin(t * Math.PI * 2)) * (t < 0.85 ? 1 : 0);
    } else if (rig.action === 'fold') {
      fold = beat;
    } else if (rig.action === 'win') {
      cheer = beat;
    } else if (rig.action === 'lose') {
      slump = ease(Math.min(1, t * 1.4));
    } else if (rig.action === 'glance_player') {
      yaw += 0.4 * beat;
    } else if (rig.action === 'glance_chips') {
      pitch -= 0.32 * beat;
    } else if (rig.action === 'confident') {
      pitch += 0.1 * beat;
    } else if (rig.action === 'nervous') {
      yaw += Math.sin(t * Math.PI * 6) * 0.1;
    } else if (rig.action === 'tank') {
      pitch -= 0.2 * beat;
      yaw += Math.sin(t * Math.PI * 2) * 0.08;
    }
    if (t >= 1) {
      rig.action = 'idle';
      rig.actionT = 0;
    }
  }

  rig.head.rotation.y = yaw;
  rig.head.rotation.x = rig.headRestX + pitch + slump * 0.25;
  rig.chest.rotation.x = rig.chestRestX + 0.06 + breath * 0.018 - slump * 0.08;
  rig.chest.rotation.z = cheer * 0.04;
  // Armature scale is 100, so a 0.004 local offset would lift the head by 40cm.
  rig.torso.position.y = rig.torsoRestY + breath * 0.000035 + cheer * 0.00005;
  const model = rig.root.getObjectByName(rig.id);
  if (model) {
    bone(model, 'UpperLegL').rotation.set(1.55, 0, 0.06);
    bone(model, 'UpperLegR').rotation.set(1.55, 0, -0.06);
    bone(model, 'LowerLegL').rotation.set(1.48, 0, 0);
    bone(model, 'LowerLegR').rotation.set(1.48, 0, 0);
  }

  const rest = armRest(rig.id);
  rig.armL.rotation.set(rest.upperL[0] - fold * 0.08 - cheer * 0.18, rest.upperL[1], rest.upperL[2] + fold * 0.05);
  rig.armR.rotation.set(
    rest.upperR[0] - reach * 0.12 - tap * 0.06 - fold * 0.08 - cheer * 0.18,
    rest.upperR[1] + side * reach,
    rest.upperR[2] - fold * 0.05,
  );
  rig.forearmL.rotation.set(rest.foreL[0] - fold * 0.1, rest.foreL[1], rest.foreL[2]);
  rig.forearmR.rotation.set(rest.foreR[0] - reach * 0.16 - tap * 0.2, rest.foreR[1], rest.foreR[2]);
}

export function playHandMode(hands: HandRig, mode: HandRig['mode']): void {
  hands.mode = mode;
  hands.modeT = 0;
}

export function updateHands(hands: HandRig, dt: number, now: number, peek: number, push: number): number {
  hands.modeT += dt;
  const breath = Math.sin(now * 1.6) * 0.004;
  const peeking = hands.mode === 'peek' || peek > 0.02;
  const pushing = hands.mode === 'chip_push' || push >= 0;
  const checking = hands.mode === 'check';
  const folding = hands.mode === 'fold';
  const peekU = peeking ? Math.min(1, Math.max(peek, hands.modeT / 0.55)) : 0;
  const pushU = pushing ? Math.min(1, Math.max(push, 0)) : 0;
  const checkU = checking ? pulse(Math.min(1, hands.modeT / 0.7)) : 0;
  const foldU = folding ? pulse(Math.min(1, hands.modeT / 0.8)) : 0;

  // Left hand reaches the near corner of the hero pair and lifts with the peel.
  hands.left.position.set(-0.062 + peekU * 0.016, 0.05 + breath + peekU * 0.042, 0.468 - peekU * 0.03);
  hands.left.rotation.set(-0.12 - peekU * 0.32, 0.16 + peekU * 0.08, 0.06);
  hands.left.traverse((child) => {
    if (child.name.startsWith('finger_')) child.rotation.x = 0.12 + peekU * 0.32;
  });
  hands.right.position.set(
    0.07 - pushU * 0.012,
    0.05 + breath + checkU * 0.016 + foldU * 0.01,
    0.474 - pushU * 0.12 - foldU * 0.07,
  );
  hands.right.rotation.set(-0.1 - pushU * 0.08 - checkU * 0.12, -0.14, -0.06);

  if ((checking && hands.modeT > 0.75) || (folding && hands.modeT > 0.85)) {
    hands.mode = 'idle';
    hands.modeT = 0;
  }
  if (hands.mode === 'peek' && peek <= 0.02 && hands.modeT > 0.2) hands.mode = 'idle';
  if (hands.mode === 'chip_push' && push < 0 && hands.modeT > 0.2) hands.mode = 'idle';
  return peekU;
}

export function castHeadWorld(rig: CastRig, target = new THREE.Vector3()): THREE.Vector3 {
  return rig.head.getWorldPosition(target);
}

/** Test helper: a rig with named bones and no mesh, so pose math can run without WebGL. */
export function buildSeatedCharacter(id: CastId): CastRig {
  const root = new THREE.Group();
  root.name = `cast_${id}`;
  const model = new THREE.Group();
  const names = ['Torso', 'Chest', 'Head', 'UpperArmL', 'UpperArmR', 'LowerArmL', 'LowerArmR', 'HandL', 'HandR', 'UpperLegL', 'UpperLegR', 'LowerLegL', 'LowerLegR'];
  const nodes = new Map<string, THREE.Object3D>();
  for (const name of names) {
    const node = new THREE.Object3D();
    node.name = name;
    nodes.set(name, node);
  }
  model.add(nodes.get('Torso')!);
  nodes.get('Torso')!.add(nodes.get('Chest')!);
  nodes.get('Chest')!.add(nodes.get('Head')!);
  nodes.get('Chest')!.add(nodes.get('UpperArmL')!, nodes.get('UpperArmR')!);
  nodes.get('UpperArmL')!.add(nodes.get('LowerArmL')!);
  nodes.get('UpperArmR')!.add(nodes.get('LowerArmR')!);
  nodes.get('LowerArmL')!.add(nodes.get('HandL')!);
  nodes.get('LowerArmR')!.add(nodes.get('HandR')!);
  model.add(nodes.get('UpperLegL')!, nodes.get('UpperLegR')!);
  nodes.get('UpperLegL')!.add(nodes.get('LowerLegL')!);
  nodes.get('UpperLegR')!.add(nodes.get('LowerLegR')!);
  root.add(model);
  nodes.get('Head')!.position.y = 0.5;
  model.name = id;
  model.userData.male = id === 'marcus' || id === 'minsu' || id === 'jack';
  applySeatedPose(model);
  return {
    id,
    root,
    head: nodes.get('Head')!,
    torso: nodes.get('Torso')!,
    chest: nodes.get('Chest')!,
    armL: nodes.get('UpperArmL')!,
    armR: nodes.get('UpperArmR')!,
    forearmL: nodes.get('LowerArmL')!,
    forearmR: nodes.get('LowerArmR')!,
    handL: nodes.get('HandL')!,
    handR: nodes.get('HandR')!,
    phase: 0,
    action: 'idle',
    actionT: 0,
    lookYaw: 0,
    lookPitch: 0,
    armLSign: isMaleCast(id) ? 1 : -1,
    armRSign: isMaleCast(id) ? -1 : 1,
    torsoRestY: nodes.get('Torso')!.position.y,
    chestRestX: nodes.get('Chest')!.rotation.x,
    headRestX: nodes.get('Head')!.rotation.x,
  };
}
