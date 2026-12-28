import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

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
  mixer?: THREE.AnimationMixer;
  actions?: Partial<Record<'idle' | 'squeeze_peek' | 'chip_push' | 'fold_muck', THREE.AnimationAction>>;
  restY?: number;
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

const LEG_BONES = ['UpperLegL', 'UpperLegR', 'LowerLegL', 'LowerLegR', 'FootL', 'FootR'] as const;

function rememberBind(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (!(obj as THREE.Bone).isBone && obj.type !== 'Bone' && obj.type !== 'Object3D') return;
    if (!obj.userData.bindQ) obj.userData.bindQ = obj.quaternion.clone();
  });
}

function restoreBind(node: THREE.Object3D): void {
  const bind = node.userData.bindQ as THREE.Quaternion | undefined;
  if (bind) node.quaternion.copy(bind);
}

/** Thighs swing forward from the bind pose and the shins drop under the seat.
 * Male and female Quaternius rigs flex on different local axes, so each family
 * gets the rotation that keeps knees and feet below the rail. */
export function applyLegPose(root: THREE.Object3D): void {
  rememberBind(root);
  const male = root.userData.male === true || isMaleCast(castIdOf(root));
  for (const name of LEG_BONES) {
    const node = root.getObjectByName(name);
    if (node) restoreBind(node);
  }
  const upperL = root.getObjectByName('UpperLegL');
  const upperR = root.getObjectByName('UpperLegR');
  const lowerL = root.getObjectByName('LowerLegL');
  const lowerR = root.getObjectByName('LowerLegR');
  if (!upperL || !upperR || !lowerL || !lowerR) return;
  if (male) {
    // Drop the knees under the rail and fold the shins back toward the chair.
    upperL.rotateZ(0.72);
    upperR.rotateZ(-0.72);
    lowerL.rotateX(2.05);
    lowerR.rotateX(2.05);
  } else {
    upperL.rotateX(-0.92);
    upperR.rotateX(-0.92);
    lowerL.rotateX(1.95);
    lowerR.rotateX(1.95);
  }
}

/** Drop every character fragment below the rail lip. Body meshes include the thighs and shoes. */
export const CAST_RAIL_CLIP_Y = -0.18;

export function clipCastBelowRail(root: THREE.Object3D): void {
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -CAST_RAIL_CLIP_Y);
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of mats) {
      if (!material) continue;
      material.clippingPlanes = [plane];
      material.clipShadows = true;
      material.needsUpdate = true;
    }
  });
}

/** Hide the separate leg and foot meshes. The table and rail then cover the seated lower body. */
export function hideOccludedLegs(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (/(?:Legs|Feet)(?:_\d+)?$/.test(mesh.name)) mesh.visible = false;
  });
}

/** Seated rest pose measured on the Quaternius modular rig.
 * Thighs swing forward, knees bend the shins down, and both hands rest
 * in front of the chest at rail height instead of staying in the bind T-pose. */
export function applySeatedPose(root: THREE.Object3D): void {
  rememberBind(root);
  applyLegPose(root);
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

/** Quaternius bones inherit the armature's 100x scale. Accessories are authored in metres. */
export const CAST_ACCESSORY_SCALE = 0.01;

function dressAccessories(id: CastId, head: THREE.Object3D, chest: THREE.Object3D): void {
  const headMount = new THREE.Group();
  headMount.name = 'cast_accessories_head';
  headMount.scale.setScalar(CAST_ACCESSORY_SCALE);
  head.add(headMount);
  const chestMount = new THREE.Group();
  chestMount.name = 'cast_accessories_chest';
  chestMount.scale.setScalar(CAST_ACCESSORY_SCALE);
  chest.add(chestMount);
  if (id === 'sophia') {
    const bow = new THREE.Group();
    bow.position.set(0, 0.12, 0.1);
    addMesh(bow, new THREE.BoxGeometry(0.055, 0.022, 0.016), mat(0x141414, 0.35), -0.024, 0, 0);
    addMesh(bow, new THREE.BoxGeometry(0.055, 0.022, 0.016), mat(0x141414, 0.35), 0.024, 0, 0);
    addMesh(bow, new THREE.SphereGeometry(0.01, 8, 6), mat(0x1a1a1a, 0.3), 0, 0, 0.006);
    chestMount.add(bow);
    const vest = addMesh(chestMount, new THREE.BoxGeometry(0.2, 0.18, 0.03), mat(0x16141c, 0.62), 0, 0.01, 0.09);
    vest.scale.set(1, 1, 0.55);
  }
  if (id === 'marcus' || id === 'jack') {
    const glasses = new THREE.Group();
    glasses.position.set(0, 0.03, 0.1);
    const frame = mat(id === 'jack' ? 0x2a2118 : 0x1a1a1a, 0.3);
    for (const side of [-1, 1]) {
      const lens = addMesh(glasses, new THREE.TorusGeometry(0.028, 0.004, 8, 16), frame, side * 0.038, 0, 0);
      lens.rotation.x = 0;
    }
    addMesh(glasses, new THREE.BoxGeometry(0.02, 0.004, 0.004), frame, 0, 0.002, 0);
    headMount.add(glasses);
  }
  if (id === 'jack') {
    const brim = addMesh(headMount, new THREE.CylinderGeometry(0.13, 0.13, 0.012, 20), mat(0x3a2a1c, 0.7), 0, 0.12, 0.01);
    brim.rotation.x = 0.04;
    addMesh(headMount, new THREE.CylinderGeometry(0.075, 0.085, 0.07, 16), mat(0x4a3424, 0.66), 0, 0.155, 0);
  }
  if (id === 'elena') {
    addMesh(headMount, new THREE.SphereGeometry(0.018, 10, 8), mat(0xd4af37, 0.35), 0.07, -0.02, 0.02);
    addMesh(headMount, new THREE.SphereGeometry(0.018, 10, 8), mat(0xd4af37, 0.35), -0.07, -0.02, 0.02);
  }
}

/** Average normals across duplicated corners so the low-poly cast shades smoothly. */
function smoothSharedNormals(geometry: THREE.BufferGeometry): void {
  const position = geometry.getAttribute('position');
  if (!position) return;
  if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
  const normal = geometry.getAttribute('normal');
  if (!normal) return;
  const buckets = new Map<string, number[]>();
  for (let i = 0; i < position.count; i++) {
    const key = `${position.getX(i).toFixed(4)},${position.getY(i).toFixed(4)},${position.getZ(i).toFixed(4)}`;
    const bucket = buckets.get(key);
    if (bucket) bucket.push(i);
    else buckets.set(key, [i]);
  }
  for (const ids of buckets.values()) {
    let x = 0;
    let y = 0;
    let z = 0;
    for (const i of ids) {
      x += normal.getX(i);
      y += normal.getY(i);
      z += normal.getZ(i);
    }
    const len = Math.hypot(x, y, z) || 1;
    x /= len;
    y /= len;
    z /= len;
    for (const i of ids) normal.setXYZ(i, x, y, z);
  }
  normal.needsUpdate = true;
}

/** Blend normals across nearby corners so low-poly faces stop reading as flat facets. */
function softenNearbyNormals(geometry: THREE.BufferGeometry): void {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  if (!position || !normal || position.count > 6000) return;
  geometry.computeBoundingBox();
  const size = geometry.boundingBox?.getSize(new THREE.Vector3()) ?? new THREE.Vector3(0.01, 0.01, 0.01);
  // Quaternius meshes live in armature space (~0.01 across), so the blend radius
  // has to follow the mesh instead of a metre-scale constant.
  const radius = Math.max(1e-5, Math.min(size.x, size.y, size.z) * 0.18);
  const radiusSq = radius * radius;
  const next = new Float32Array(normal.count * 3);
  for (let i = 0; i < position.count; i++) {
    const px = position.getX(i);
    const py = position.getY(i);
    const pz = position.getZ(i);
    let x = 0;
    let y = 0;
    let z = 0;
    let w = 0;
    for (let j = 0; j < position.count; j++) {
      const dx = position.getX(j) - px;
      const dy = position.getY(j) - py;
      const dz = position.getZ(j) - pz;
      const d = dx * dx + dy * dy + dz * dz;
      if (d > radiusSq) continue;
      const weight = 1 - Math.sqrt(d) / radius;
      x += normal.getX(j) * weight;
      y += normal.getY(j) * weight;
      z += normal.getZ(j) * weight;
      w += weight;
    }
    const len = Math.hypot(x, y, z) || 1;
    next[i * 3] = x / len;
    next[i * 3 + 1] = y / len;
    next[i * 3 + 2] = z / len;
    void w;
  }
  for (let i = 0; i < normal.count; i++) normal.setXYZ(i, next[i * 3], next[i * 3 + 1], next[i * 3 + 2]);
  normal.needsUpdate = true;
}

/** Smooth the low-poly cast so faces and suits read as stylized PBR, not flat facets. */
export function dressCastMaterials(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.geometry) {
      const skinned = Boolean((mesh as THREE.SkinnedMesh).isSkinnedMesh);
      if (!skinned) {
        try {
          mesh.geometry = mergeVertices(mesh.geometry, 1e-4);
        } catch {
          // Keep the authored buffers if a weld cannot preserve every attribute.
        }
      }
      mesh.geometry.computeVertexNormals();
      smoothSharedNormals(mesh.geometry);
      softenNearbyNormals(mesh.geometry);
    }
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of mats) {
      const mat = material as THREE.MeshStandardMaterial;
      if (!mat) continue;
      mat.flatShading = false;
      if ('roughness' in mat && typeof mat.roughness === 'number') mat.roughness = Math.min(0.68, Math.max(0.42, mat.roughness || 0.55));
      if ('metalness' in mat && typeof mat.metalness === 'number') mat.metalness = Math.min(mat.metalness, 0.06);
      mat.needsUpdate = true;
    }
  });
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
  dressCastMaterials(model);
  applySeatedPose(model);
  hideOccludedLegs(model);
  clipCastBelowRail(model);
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

/** One tapered, curved phalanx. The tip closes so the digit does not read as an open pipe. */
function taperedFingerGeometry(length: number, radius: number, tipScale = 0.72): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.001, 0.002),
    new THREE.Vector3(0, -length * 0.03, -length * 0.32),
    new THREE.Vector3(0, -length * 0.08, -length * 0.66),
    new THREE.Vector3(0, -length * 0.14, -length * 0.92),
  ]);
  const tubular = 16;
  const radial = 12;
  const frames = curve.computeFrenetFrames(tubular, false);
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= tubular; i++) {
    const u = i / tubular;
    const point = curve.getPointAt(u);
    const swell = 1 + 0.04 * Math.sin(u * Math.PI);
    const ring = radius * (1 - u * (1 - tipScale)) * swell;
    const normal = frames.normals[i];
    const binormal = frames.binormals[i];
    for (let j = 0; j <= radial; j++) {
      const v = (j / radial) * Math.PI * 2;
      const cx = Math.cos(v);
      const sy = Math.sin(v);
      const nx = cx * normal.x + sy * binormal.x;
      const ny = cx * normal.y + sy * binormal.y;
      const nz = cx * normal.z + sy * binormal.z;
      positions.push(point.x + ring * nx * 0.9, point.y + ring * ny * 0.72, point.z + ring * nz);
      normals.push(nx, ny, nz);
      uvs.push(j / radial, u);
    }
  }
  for (let i = 0; i < tubular; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j;
      const b = a + radial + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const tip = curve.getPointAt(1);
  const tipIndex = positions.length / 3;
  positions.push(tip.x, tip.y - radius * 0.08, tip.z - radius * tipScale * 0.85);
  normals.push(0, -0.2, -1);
  uvs.push(0.5, 1);
  const lastRing = tubular * (radial + 1);
  for (let j = 0; j < radial; j++) indices.push(lastRing + j, tipIndex, lastRing + j + 1);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function sculptedPalmGeometry(): THREE.BufferGeometry {
  const width = 0.1;
  const depth = 0.078;
  const thick = 0.026;
  const geo = new THREE.SphereGeometry(1, 32, 20);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const knuckle = THREE.MathUtils.clamp((-z + 0.2) / 1.2, 0, 1);
    const wrist = THREE.MathUtils.clamp((z + 0.15) / 1.15, 0, 1);
    // Wide across the knuckles, narrower at the wrist, so the back of the hand
    // reads as a palm instead of a round pad.
    x *= width * 0.5 * (0.62 + knuckle * 0.5 - wrist * 0.08);
    z *= depth * 0.5;
    y *= thick * 0.5 * (0.82 + knuckle * 0.28);
    y += Math.max(0, y) * 0.18;
    const heel = Math.exp(-((x * 14) ** 2) - ((z - 0.012) * 18) ** 2);
    y -= heel * 0.003;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function sculptFinger(
  parent: THREE.Object3D,
  skin: THREE.Material,
  nail: THREE.Material,
  length: number,
  radius: number,
): void {
  const shares = [0.4, 0.33, 0.27];
  const radii = [radius, radius * 0.84, radius * 0.66];
  let mount: THREE.Object3D = parent;
  let traveled = 0;
  for (let i = 0; i < 3; i++) {
    const joint = new THREE.Group();
    joint.name = `phalanx_${i}`;
    const segLen = length * shares[i];
    joint.position.set(0, i === 0 ? 0 : -0.0004, i === 0 ? 0 : -traveled);
    // A light curl keeps the tapered digit and its knuckles in view from the
    // seated camera. A deep curl folds the fingers under the palm.
    joint.rotation.x = -(0.035 + i * 0.03);
    // Knuckles stay inside the shaft so the digit reads as one tapered finger
    // instead of a chain of beads.
    const knuckle = addMesh(joint, new THREE.SphereGeometry(radii[i] * 0.78, 14, 10), skin, 0, 0.0004, 0.001);
    knuckle.scale.set(1.04, 0.7, 0.72);
    const shaft = new THREE.Mesh(taperedFingerGeometry(segLen * 1.08, radii[i], i === 2 ? 0.62 : 0.9), skin);
    shaft.castShadow = true;
    joint.add(shaft);
    if (i === 2) {
      const tip = addMesh(joint, new THREE.SphereGeometry(radii[i] * 0.58, 12, 10), skin, 0, -segLen * 0.12, -segLen * 0.98);
      tip.scale.set(0.9, 0.62, 1.15);
      const nailPlate = addMesh(joint, new THREE.SphereGeometry(radii[i] * 0.42, 10, 8), nail, 0, -segLen * 0.08, -segLen * 0.78);
      nailPlate.scale.set(0.72, 0.14, 1.15);
    }
    mount.add(joint);
    mount = joint;
    traveled = segLen * 0.96;
  }
}

function handMesh(skin: THREE.Material, cuff: THREE.Material, mirror: number): THREE.Group {
  const hand = new THREE.Group();
  const nail = mat(0xf0d2c4, 0.38);
  const palm = addMesh(hand, sculptedPalmGeometry(), skin, 0, 0, -0.002);
  palm.name = 'palm';
  const knuckleRidge = addMesh(hand, new THREE.SphereGeometry(0.02, 18, 12), skin, 0, 0.004, -0.03);
  knuckleRidge.scale.set(1.55, 0.18, 0.28);
  const heel = addMesh(hand, new THREE.SphereGeometry(0.018, 16, 12), skin, 0, -0.002, 0.026);
  heel.scale.set(1.15, 0.28, 0.7);
  const thenar = addMesh(hand, new THREE.SphereGeometry(0.016, 14, 12), skin, mirror * 0.03, 0, 0.004);
  thenar.scale.set(0.85, 0.32, 1.15);
  const hypothenar = addMesh(hand, new THREE.SphereGeometry(0.012, 12, 10), skin, -mirror * 0.028, -0.001, 0.012);
  hypothenar.scale.set(0.72, 0.26, 0.95);
  for (let i = 0; i < 4; i++) {
    const finger = new THREE.Group();
    finger.name = `finger_${i}`;
    const spread = (i - 1.5) * 0.022;
    finger.position.set(spread, 0.004, -0.034);
    const len = i === 1 || i === 2 ? 0.118 : i === 0 ? 0.104 : 0.088;
    const radius = i === 3 ? 0.0076 : i === 0 ? 0.0082 : 0.0086;
    sculptFinger(finger, skin, nail, len, radius);
    finger.rotation.z = spread * 1.35;
    finger.rotation.y = spread * 0.4;
    finger.rotation.x = -0.1;
    hand.add(finger);
  }
  const thumb = new THREE.Group();
  thumb.name = 'thumb';
  thumb.position.set(mirror * 0.042, -0.001, 0.006);
  sculptFinger(thumb, skin, nail, 0.074, 0.0088);
  thumb.rotation.z = mirror * 0.95;
  thumb.rotation.y = mirror * -0.35;
  thumb.rotation.x = -0.22;
  hand.add(thumb);

  const wrist = addMesh(hand, new THREE.CylinderGeometry(0.02, 0.024, 0.05, 16), skin, 0, 0, 0.062);
  wrist.name = 'wrist';
  wrist.rotation.x = Math.PI / 2;
  const cuffRing = addMesh(hand, new THREE.CylinderGeometry(0.028, 0.03, 0.022, 16), mat(0xf4f1ea, 0.42), 0, 0, 0.096);
  cuffRing.rotation.x = Math.PI / 2;
  // Sleeve starts inside the cuff and runs back toward the seated camera, dropping
  // just enough to leave the bottom of the viewport instead of ending in mid-air.
  const forearm = new THREE.Group();
  forearm.name = 'fp_forearm';
  const sleeve = addMesh(forearm, new THREE.CylinderGeometry(0.026, 0.034, 0.36, 20), cuff, 0, -0.014, 0.27);
  sleeve.rotation.x = Math.PI / 2 + 0.1;
  const upper = addMesh(forearm, new THREE.CylinderGeometry(0.034, 0.04, 0.44, 20), cuff, 0, -0.058, 0.62);
  upper.rotation.x = Math.PI / 2 + 0.18;
  const elbow = addMesh(forearm, new THREE.SphereGeometry(0.036, 14, 12), cuff, 0, -0.1, 0.82);
  elbow.scale.set(1, 0.88, 1.12);
  hand.add(forearm);
  return hand;
}

export function buildFirstPersonHands(): HandRig {
  const root = new THREE.Group();
  root.name = 'fp_hands';
  const skin = new THREE.MeshStandardMaterial({ color: 0xd7a07c, roughness: 0.58, metalness: 0.01, emissive: 0x1a100c, emissiveIntensity: 0.03 });
  const cuff = mat(0x1c1a22, 0.55);
  const left = handMesh(skin, cuff, 1);
  const right = handMesh(skin, cuff, -1);
  root.scale.setScalar(1.42);
  // Hands lie flat on the near rail. Backs face the seated camera, fingers reach the hero cards.
  left.position.set(-0.07, 0.05, 0.468);
  right.position.set(0.078, 0.05, 0.474);
  left.rotation.set(-0.12, 0.1, 0.04);
  right.rotation.set(-0.1, -0.1, -0.04);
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
  push_pot: 900,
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
  // A software hitch must not skip the dealer sweep or the seated idle.
  const step = Math.min(0.1, Math.max(0, dt));
  rig.lookYaw += (lookYaw - rig.lookYaw) * Math.min(1, step * 3.2);
  rig.lookPitch += (lookPitch - rig.lookPitch) * Math.min(1, step * 3.2);
  const breath = Math.sin(now * 1.7 + rig.phase);

  const dealer = rig.id === 'sophia';
  let yaw = rig.lookYaw;
  let pitch = rig.lookPitch + breath * (dealer ? 0.16 : 0.04);
  let reach = 0;
  let side = 0;
  let tap = 0;
  let fold = 0;
  let cheer = 0;
  let slump = 0;
  let push = 0;

  if (rig.action !== 'idle') {
    rig.actionT += step * 1000;
    const dur = castActionMs(rig.action);
    const t = Math.min(1, rig.actionT / dur);
    const beat = pulse(t);
    if (rig.action.startsWith('deal') || rig.action === 'burn' || rig.action === 'push_pot') {
      reach = beat;
      side = rig.action === 'deal_left' ? -1 : rig.action === 'deal_right' ? 1 : rig.action === 'deal_player' ? 0.15 : 0;
      pitch = -0.22 * beat;
      if (rig.action === 'push_pot') {
        // Hold the forward sweep through the middle of the clip so the pot slide
        // stays synced even when a slow frame lands on the ease-in.
        push = t < 0.18 ? ease(t / 0.18) : t > 0.82 ? ease((1 - t) / 0.18) : 1;
        reach = push;
      }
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

  if (dealer && rig.action === 'idle') {
    yaw += Math.sin(now * 0.65 + rig.phase) * 0.18;
    pitch += Math.sin(now * 1.05 + rig.phase * 0.7) * 0.05;
  }
  rig.head.rotation.y = yaw;
  rig.head.rotation.x = rig.headRestX + pitch + slump * 0.25;
  rig.chest.rotation.x = rig.chestRestX + 0.06 + breath * (dealer ? 0.12 : 0.03) - slump * 0.08;
  rig.chest.rotation.y = dealer ? yaw * 0.55 : Math.sin(now * 0.8 + rig.phase) * 0.03;
  const idleSway = rig.action === 'idle' ? Math.sin(now * 1.15 + rig.phase) * (dealer ? 0.1 : 0.035) : 0;
  rig.chest.rotation.z = cheer * 0.04 + (dealer ? breath * 0.03 : 0);
  // Armature scale is 100, so a 0.004 local offset would lift the head by 40cm.
  rig.torso.position.y = rig.torsoRestY + breath * 0.00008 + cheer * 0.00005;
  const model = rig.root.getObjectByName(rig.id);
  if (model) applyLegPose(model);

  const rest = armRest(rig.id);
  const male = isMaleCast(rig.id);
  const dealLift = dealer ? reach * 0.55 : reach * 0.28;
  const dealSwing = side * reach * (dealer ? 0.72 : 0.35);
  const targetL = {
    x: rest.upperL[0] - fold * 0.12 - cheer * 0.22 - push * 0.95 - (dealer ? breath * 0.05 : 0) - idleSway * 0.4,
    y: rest.upperL[1] - push * 0.38,
    z: rest.upperL[2] + fold * 0.08 + push * 0.18,
  };
  const targetR = {
    x: rest.upperR[0] - dealLift - tap * 0.16 - fold * 0.12 - cheer * 0.22 - push * 1.02 + idleSway,
    y: rest.upperR[1] + dealSwing + push * 0.38,
    z: rest.upperR[2] - fold * 0.08 + (dealer ? -reach * 0.34 : 0) - push * 0.18,
  };
  const foreL = rest.foreL[0] - fold * 0.16 - push * 0.85;
  const foreR = rest.foreR[0] - reach * (dealer ? 0.58 : 0.32) - tap * 0.28 - push * 0.9;
  const blend = Math.min(1, step * 12);
  rig.armL.rotation.x += (targetL.x - rig.armL.rotation.x) * blend;
  rig.armL.rotation.y += (targetL.y - rig.armL.rotation.y) * blend;
  rig.armL.rotation.z += (targetL.z - rig.armL.rotation.z) * blend;
  rig.armR.rotation.x += (targetR.x - rig.armR.rotation.x) * blend;
  rig.armR.rotation.y += (targetR.y - rig.armR.rotation.y) * blend;
  rig.armR.rotation.z += (targetR.z - rig.armR.rotation.z) * blend;
  rig.forearmL.rotation.x += (foreL - rig.forearmL.rotation.x) * blend;
  rig.forearmR.rotation.x += (foreR - rig.forearmR.rotation.x) * blend;
  void male;
}

export function playHandMode(hands: HandRig, mode: HandRig['mode']): void {
  hands.mode = mode;
  hands.modeT = 0;
}

/** Seat the authored first-person rig on the dropped felt plane. */
export function bindAuthoredHands(
  root: THREE.Object3D,
  clips: THREE.AnimationClip[],
): HandRig {
  const mixer = new THREE.AnimationMixer(root);
  const actions: HandRig['actions'] = {};
  for (const name of ['idle', 'squeeze_peek', 'chip_push', 'fold_muck'] as const) {
    const clip = clips.find((item) => item.name === name);
    if (!clip) continue;
    const action = mixer.clipAction(clip);
    action.enabled = true;
    action.setLoop(name === 'idle' ? THREE.LoopRepeat : THREE.LoopOnce, name === 'idle' ? Infinity : 1);
    action.clampWhenFinished = name !== 'idle';
    actions[name] = action;
  }
  actions.idle?.play();
  // The casino room was dropped so the felt sits near y=-0.06. The hand rig was
  // authored against the old felt height, so lower it onto the current rail.
  root.position.set(0, -0.86, 0.1);
  root.scale.setScalar(1.08);
  root.name = 'fp_hands';
  // The authored sleeves end in open cuts. Carry each forearm back past the
  // camera so those cuts never sit in the middle of the viewport.
  const sleeve = new THREE.MeshStandardMaterial({ color: 0x2a2c33, roughness: 0.62, metalness: 0.04 });
  for (const side of [-1, 1]) {
    const ext = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.55, 18), sleeve);
    ext.name = side < 0 ? 'fp_forearm_l' : 'fp_forearm_r';
    ext.rotation.x = Math.PI / 2 + 0.55;
    ext.position.set(side * 0.2, 0.78, 1.12);
    ext.castShadow = true;
    root.add(ext);
  }
  const left = new THREE.Group();
  const right = new THREE.Group();
  root.add(left, right);
  return { root: root as THREE.Group, left, right, mode: 'idle', modeT: 0, mixer, actions, restY: root.position.y };
}

function scrubHandClip(hands: HandRig, name: 'idle' | 'squeeze_peek' | 'chip_push' | 'fold_muck', time: number, weight: number): void {
  const action = hands.actions?.[name];
  if (!action) return;
  action.enabled = true;
  action.setEffectiveWeight(weight);
  // Paused actions are skipped by the mixer, so freeze the clip with timeScale 0.
  action.paused = false;
  action.timeScale = name === 'idle' ? 1 : 0;
  if (name !== 'idle') action.time = Math.min(action.getClip().duration, Math.max(0, time));
  if (!action.isRunning()) action.play();
}

export function updateHands(hands: HandRig, dt: number, now: number, peek: number, push: number): number {
  hands.modeT += dt;
  if (hands.mixer && hands.actions) {
    const peeking = hands.mode === 'peek' || peek > 0.02;
    const pushing = hands.mode === 'chip_push' || push >= 0;
    const folding = hands.mode === 'fold';
    const peekU = peeking ? Math.min(1, Math.max(peek, hands.modeT / 0.55)) : 0;
    const pushU = pushing ? Math.min(1, Math.max(push, hands.modeT / 0.7)) : 0;
    const foldU = folding ? Math.min(1, hands.modeT / 0.7) : 0;
    const idleW = peeking || pushing || folding ? 0 : 1;
    scrubHandClip(hands, 'idle', 0, idleW);
    scrubHandClip(hands, 'squeeze_peek', peekU * (hands.actions.squeeze_peek?.getClip().duration ?? 1), peeking ? 1 : 0);
    scrubHandClip(hands, 'chip_push', pushU * (hands.actions.chip_push?.getClip().duration ?? 1), pushing ? 1 : 0);
    scrubHandClip(hands, 'fold_muck', foldU * (hands.actions.fold_muck?.getClip().duration ?? 1), folding ? 1 : 0);
    hands.mixer.update(dt);
    const breath = Math.sin(now * 1.6) * 0.003;
    hands.root.position.y = (hands.restY ?? hands.root.position.y) + breath;
    if (folding && hands.modeT > 0.75) {
      hands.mode = 'idle';
      hands.modeT = 0;
    }
    if (hands.mode === 'peek' && peek <= 0.02 && hands.modeT > 0.2) hands.mode = 'idle';
    if (hands.mode === 'chip_push' && push < 0 && hands.modeT > 0.2) hands.mode = 'idle';
    return peekU;
  }
  const breath = Math.sin(now * 1.6) * 0.004;
  const peeking = hands.mode === 'peek' || peek > 0.02;
  const pushing = hands.mode === 'chip_push' || push >= 0;
  const checking = hands.mode === 'check';
  const folding = hands.mode === 'fold';
  const peekU = peeking ? Math.min(1, Math.max(peek, hands.modeT / 0.55)) : 0;
  const pushU = pushing ? Math.min(1, Math.max(push, 0)) : 0;
  const checkU = checking ? pulse(Math.min(1, hands.modeT / 0.7)) : 0;
  const foldU = folding ? pulse(Math.min(1, hands.modeT / 0.8)) : 0;

  // Left hand slides onto the near corner and stays mostly flat so the
  // tapered fingers and knuckles remain visible while the pair lifts.
  hands.left.position.set(-0.07 - peekU * 0.028, 0.05 + breath + peekU * 0.026, 0.468 - peekU * 0.034);
  hands.left.rotation.set(-0.12 - peekU * 0.08, 0.1 + peekU * 0.16, 0.04 + peekU * 0.1);
  const curl = (hand: THREE.Group, amount: number) => {
    hand.traverse((child) => {
      if (child.name.startsWith('finger_')) child.rotation.x = amount;
    });
  };
  curl(hands.left, -0.06 - peekU * 0.04);
  curl(hands.right, -0.05 - pushU * 0.05);
  hands.right.position.set(
    0.078 - pushU * 0.012,
    0.05 + breath + checkU * 0.016 + foldU * 0.01,
    0.474 - pushU * 0.12 - foldU * 0.07,
  );
  hands.right.rotation.set(-0.1 - pushU * 0.08 - checkU * 0.12, -0.1, -0.04);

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
