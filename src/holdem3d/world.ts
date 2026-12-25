import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { Card, TableSnapshot } from '../poker/types.ts';
import { cardAtlasUv } from './cardAtlas.ts';
import {
  chipBetAnchor,
  communityCardAnchor,
  holeCardAnchor,
  HOLDEM3D_CHARACTER_SEATS,
  mapServerSeatToVisual,
  resolveHoldem3DSeat,
} from './seatMap.ts';
import { cardRestRotationX, communityCardTilt, holeCardTilt, squeezeCardLift, squeezePeelRotationX } from './cardPose.ts';
import { holeCardsMayShowRank, nextHoleRevealState, resolveSqueezeRelease } from './squeeze3d.ts';
import { computeSlidePeel } from '../utils/tableUxLogic.ts';
import { isHoldem3DDebugEnabled, logHoldem3DClip, logHoldem3DMixer } from './debug.ts';
import {
  applyBrowAlpha,
  eyeIrisRadiusUv,
  maxTextureLuma,
  restoreEyeTexturePixels,
  shouldHideLashTexture,
} from './characterMaterials.ts';

export interface Holdem3DLabel {
  id: string;
  x: number;
  y: number;
  name: string;
  chips: number;
  active: boolean;
  folded: boolean;
}

export interface Holdem3DWorldOptions {
  canvas: HTMLCanvasElement;
  onProgress?: (ratio: number, label: string) => void;
  onLabels?: (labels: Holdem3DLabel[]) => void;
  onFps?: (fps: number) => void;
}

interface Actor {
  root: THREE.Object3D;
  mixer: THREE.AnimationMixer | null;
  actions: Map<string, THREE.AnimationAction>;
  idle: THREE.AnimationAction | null;
  current: THREE.AnimationAction | null;
  baseY: number;
  phase: number;
  finishedHandler: ((ev: { action: THREE.AnimationAction }) => void) | null;
  eyesAligned: boolean;
}

interface CardView {
  mesh: THREE.Object3D;
  shadow: THREE.Mesh;
  faceMat: THREE.MeshStandardMaterial;
  backMat: THREE.MeshStandardMaterial;
  card: Card | null;
  faceUp: boolean;
}

const CAMERA_POS = new THREE.Vector3(0, 1.32, 1.26);
const LOOK_IDLE = new THREE.Vector3(0, 0.80, 0.02);
const LOOK_SQUEEZE = new THREE.Vector3(0, 0.84, 0.05);
const FLOOR_POS = new THREE.Vector3(0.15, 2.35, 3.15);
const FLOOR_LOOK = new THREE.Vector3(0, 0.92, -0.2);

function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

export class Holdem3DWorld {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private clock = new THREE.Clock();
  private loader: GLTFLoader;
  private draco: DRACOLoader;
  private actors = new Map<string, Actor>();
  private propsRoot: THREE.Object3D | null = null;
  private cardTemplate: THREE.Object3D | null = null;
  private chipTemplates = new Map<number, THREE.Object3D>();
  private buttonTemplate: THREE.Object3D | null = null;
  private cards: CardView[] = [];
  private chips: THREE.Object3D[] = [];
  private buttonMesh: THREE.Object3D | null = null;
  private atlas: THREE.Texture | null = null;
  private cardBack: THREE.Texture | null = null;
  private snapshot: TableSnapshot | null = null;
  private prev: TableSnapshot | null = null;
  private raf = 0;
  private disposed = false;
  private squeezePeel = 0;
  private squeezeRevealed = false;
  private squeezeDragging = false;
  private squeezeStartX = 0;
  private squeezeStartY = 0;
  private panYaw = 0;
  private panDrag = false;
  private panStartX = 0;
  private panStartYaw = 0;
  private sitT = 1;
  private sitting = false;
  private lookTarget = LOOK_IDLE.clone();
  private fpsFrames = 0;
  private fpsTime = 0;
  private pixelRatio = 1;
  private onLabels?: (labels: Holdem3DLabel[]) => void;
  private onFps?: (fps: number) => void;
  private onProgress?: (ratio: number, label: string) => void;
  private dealQueue: Array<() => void> = [];
  private dealing = false;
  private holeRevealed = false;
  private debugMixerAt = 0;
  private secondaryLoaded = false;
  private squeezeSpringing = false;
  private feltMaps: {
    felt: THREE.Texture;
    bump: THREE.Texture;
    lightmap: THREE.Texture;
    backdrop: THREE.Texture;
  } | null = null;

  constructor(opts: Holdem3DWorldOptions) {
    this.canvas = opts.canvas;
    this.onLabels = opts.onLabels;
    this.onFps = opts.onFps;
    this.onProgress = opts.onProgress;
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 1.75);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.camera = new THREE.PerspectiveCamera(52, 1, 0.05, 60);
    this.camera.position.copy(CAMERA_POS);
    this.camera.lookAt(LOOK_IDLE);

    this.draco = new DRACOLoader();
    this.draco.setDecoderPath('/3d/draco/');
    this.loader = new GLTFLoader();
    this.loader.setDRACOLoader(this.draco);

    this.bindPointer();
    this.resize();
  }

  async load(): Promise<void> {
    const texLoader = new THREE.TextureLoader();
    const loadTex = (url: string, srgb: boolean) =>
      new Promise<THREE.Texture>((resolve, reject) => {
        texLoader.load(
          url,
          (tex) => {
            tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
            tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
            tex.generateMipmaps = true;
            tex.minFilter = THREE.LinearMipmapLinearFilter;
            tex.magFilter = THREE.LinearFilter;
            tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
            resolve(tex);
          },
          undefined,
          reject
        );
      });

    this.onProgress?.(0.04, '텍스처');
    const [atlas, back, felt, bump, lightmap, backdrop] = await Promise.all([
      loadTex('/3d/textures/card_atlas_52.webp', true),
      loadTex('/3d/textures/card_back_art.webp', true),
      loadTex('/3d/textures/felt_albedo.webp', true),
      loadTex('/3d/textures/felt_bump.webp', false),
      loadTex('/3d/textures/felt_baked_lightmap.webp', true),
      loadTex('/3d/textures/casino_backdrop_warm.webp', true),
    ]);
    this.atlas = atlas;
    this.cardBack = back;
    atlas.wrapS = atlas.wrapT = THREE.ClampToEdgeWrapping;
    back.wrapS = back.wrapT = THREE.ClampToEdgeWrapping;
    // Felt UVs are glTF-style (v=0 at the dealer edge). TextureLoader flips Y by default,
    // which turns the print upside down; a 180° rotation then mirrors it. Keep loader
    // orientation aligned with the mesh so ROYAL MIRAGE reads from seat 0.
    for (const tex of [felt, bump, lightmap]) {
      tex.flipY = false;
      tex.center.set(0, 0);
      tex.rotation = 0;
      tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.needsUpdate = true;
    }

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    backdrop.mapping = THREE.EquirectangularReflectionMapping;
    const env = pmrem.fromEquirectangular(backdrop).texture;
    this.scene.environment = env;
    this.scene.background = new THREE.Color(0x120c08);
    pmrem.dispose();

    this.scene.add(new THREE.AmbientLight(0xffe0b8, 0.42));
    const tableLight = new THREE.PointLight(0xffdfaa, 1.9, 10, 1.4);
    tableLight.position.set(0, 2.15, 0.05);
    tableLight.castShadow = true;
    tableLight.shadow.mapSize.set(1024, 1024);
    this.scene.add(tableLight);
    const key = new THREE.DirectionalLight(0xffdca8, 0.85);
    key.position.set(0.6, 3.4, 1.8);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 12;
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0xffc98a, 0.28);
    fill.position.set(-1.4, 2.2, 0.4);
    this.scene.add(fill);
    const faceFill = new THREE.PointLight(0xffe2c0, 0.52, 3.2, 1.6);
    faceFill.position.set(0, 1.35, -0.15);
    this.scene.add(faceFill);
    this.feltMaps = { felt, bump, lightmap, backdrop };

    const critical: Array<[string, string]> = [
      ['env', '/3d/glb/casino_env.glb'],
      ['props', '/3d/glb/props.glb'],
      ['dealer', '/3d/glb/dealer_sophia.glb'],
      ['fp', '/3d/glb/fp_hands.glb'],
    ];
    await this.loadCharacterBatch(critical, felt, bump, lightmap, backdrop, 0.12, 0.62);

    this.setupComposer();
    this.onProgress?.(0.82, '상대');
    this.loop();
    await this.loadSecondaryOpponents();
  }

  private async loadCharacterBatch(
    jobs: Array<[string, string]>,
    felt: THREE.Texture,
    bump: THREE.Texture,
    lightmap: THREE.Texture,
    backdrop: THREE.Texture,
    progressStart: number,
    progressSpan: number
  ): Promise<void> {
    let done = 0;
    const loaded = await Promise.all(
      jobs.map(async ([keyName, url]) => {
        const gltf = await this.loader.loadAsync(url);
        done += 1;
        this.onProgress?.(progressStart + (done / jobs.length) * progressSpan, keyName);
        await new Promise((resolve) => window.setTimeout(resolve, 0));
        return { keyName, gltf };
      })
    );
    for (const { keyName, gltf } of loaded) {
      if (this.disposed) return;
      this.installLoadedGltf(keyName, gltf, felt, bump, lightmap, backdrop);
    }
  }

  private async loadSecondaryOpponents(): Promise<void> {
    if (this.secondaryLoaded || this.disposed) return;
    const jobs: Array<[string, string]> = [
      ['marcus', '/3d/glb/opp_marcus.glb'],
      ['elena', '/3d/glb/opp_elena.glb'],
      ['minsu', '/3d/glb/opp_minsu.glb'],
      ['jack', '/3d/glb/opp_jack.glb'],
    ];
    const maps = this.feltMaps;
    const dummy = new THREE.Texture();
    try {
      await this.loadCharacterBatch(
        jobs,
        maps?.felt ?? dummy,
        maps?.bump ?? dummy,
        maps?.lightmap ?? dummy,
        maps?.backdrop ?? dummy,
        0.82,
        0.16
      );
    } catch {
      // Keep the seated table playable even if a secondary opponent mesh fails.
    }
    this.secondaryLoaded = true;
    this.onProgress?.(1, '완료');
    if (this.snapshot) this.syncTable(this.snapshot, this.snapshot);
  }

  private installLoadedGltf(
    keyName: string,
    gltf: { scene: THREE.Object3D; animations: THREE.AnimationClip[] },
    felt: THREE.Texture,
    bump: THREE.Texture,
    lightmap: THREE.Texture,
    backdrop: THREE.Texture
  ): void {
    const root = gltf.scene;
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if (!mesh.geometry.getAttribute('normal')) mesh.geometry.computeVertexNormals();
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const nextMats = mats.map((mat) =>
          this.dressCharacterMaterial(mat as THREE.MeshStandardMaterial, mesh.name, mesh.parent?.name || '')
        );
        mesh.material = Array.isArray(mesh.material) ? nextMats : nextMats[0];
        if (nextMats.some((mat) => mat.userData?.hideMesh)) mesh.visible = false;
        if (nextMats.some((mat) => mat.userData?.eyeMap)) {
          mesh.castShadow = false;
          mesh.receiveShadow = false;
          mesh.renderOrder = 2;
        }
      }
    });
    if (keyName === 'env') {
      this.dressEnvironment(root, felt, bump, lightmap, backdrop);
      this.scene.add(root);
    } else if (keyName === 'props') {
      this.propsRoot = root;
      root.visible = false;
      this.scene.add(root);
      this.capturePropTemplates(root);
    } else {
      this.scene.add(root);
      this.actors.set(keyName, this.makeActor(root, gltf.animations));
      if (isHoldem3DDebugEnabled()) {
        console.info(`[holdem3d] ${keyName} clips: ${gltf.animations.map((clip) => clip.name).join(', ') || 'none'}`);
      }
      this.playIdle(keyName);
    }
  }

  startSitDown(): void {
    this.sitting = true;
    this.sitT = 0;
  }

  setSnapshot(snapshot: TableSnapshot | null, holeRevealed: boolean): void {
    const newHand = Boolean(snapshot && this.snapshot && snapshot.handNumber !== this.snapshot.handNumber);
    // A canvas squeeze can reveal before React commits holeRevealed. Keep that local
    // reveal until the next hand. A new hand always starts face-down, even if the
    // previous React flag is still true for one frame.
    const next = nextHoleRevealState({
      newHand,
      incomingRevealed: holeRevealed,
      currentHoleRevealed: this.holeRevealed,
      currentSqueezeRevealed: this.squeezeRevealed,
    });
    this.holeRevealed = next.holeRevealed;
    this.squeezeRevealed = next.squeezeRevealed;
    if (newHand) {
      this.squeezePeel = 0;
      this.squeezeDragging = false;
      this.squeezeSpringing = false;
    }
    this.prev = this.snapshot;
    this.snapshot = snapshot;
    if (!snapshot) return;
    this.syncTable(snapshot, this.prev);
  }

  setHoleRevealed(revealed: boolean): void {
    if (revealed) {
      this.holeRevealed = true;
      this.squeezeRevealed = true;
    } else if (!this.squeezeRevealed) {
      this.holeRevealed = false;
    }
    if (this.snapshot) this.layoutCards(this.snapshot);
  }

  resize(): void {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    const portrait = h > w;
    this.camera.fov = portrait ? 62 : 52;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer?.setSize(w, h);
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.unbindPointer();
    this.composer?.dispose();
    this.renderer.dispose();
    this.draco.dispose();
  }

  private dressCharacterMaterial(
    mat: THREE.MeshStandardMaterial,
    meshName = '',
    parentName = ''
  ): THREE.Material {
    if (!mat) return mat;
    if (mat.map) {
      mat.map.colorSpace = THREE.SRGBColorSpace;
      mat.map.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    }
    if (mat.emissiveMap) mat.emissiveMap.colorSpace = THREE.SRGBColorSpace;
    if (mat.normalMap) mat.normalMap.colorSpace = THREE.NoColorSpace;
    mat.envMapIntensity = 0.85;
    const name = `${mat.name || ''} ${meshName} ${parentName}`;
    if (/Hair_Card/i.test(name)) {
      mat.transparent = true;
      mat.alphaTest = 0.28;
      mat.depthWrite = false;
      mat.side = THREE.DoubleSide;
      mat.needsUpdate = true;
    }
    if (/Eyelash/i.test(name)) {
      const pixels = this.readTexturePixels(mat.map);
      if (!pixels || shouldHideLashTexture(maxTextureLuma(pixels.data))) {
        mat.userData.hideMesh = true;
        mat.visible = false;
        return mat;
      }
    }
    if (/Eyebrow/i.test(name) && mat.map) {
      const prepared = this.rewriteTexture(mat.map, (pixels, w, h) => applyBrowAlpha(pixels));
      if (prepared) {
        mat.map = prepared;
        mat.transparent = true;
        mat.alphaTest = 0.18;
        mat.depthWrite = false;
        mat.side = THREE.DoubleSide;
        mat.needsUpdate = true;
      }
    }
    if (/EyeWet/i.test(name) || /high-poly/i.test(meshName) || /_Eyes$/i.test(parentName)) {
      const prepared = mat.map
        ? this.rewriteTexture(mat.map, (pixels, w, h) => restoreEyeTexturePixels(pixels, w, h).data)
        : null;
      if (prepared) prepared.flipY = false;
      const eye = new THREE.MeshPhysicalMaterial({
        name: mat.name,
        map: prepared ?? mat.map ?? null,
        color: 0xffffff,
        roughness: 0.22,
        metalness: 0,
        clearcoat: 0.48,
        clearcoatRoughness: 0.12,
        ior: 1.38,
        transparent: false,
        side: THREE.FrontSide,
        envMapIntensity: 0.32,
        emissive: new THREE.Color(0x000000),
        emissiveIntensity: 0,
      });
      eye.userData.eyeMap = true;
      if (eye.map) {
        eye.map.colorSpace = THREE.SRGBColorSpace;
        eye.map.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
        // Eye maps come from the GLB, so V=0 is the top of the iris atlas.
        eye.map.flipY = false;
        eye.map.needsUpdate = true;
      }
      if (isHoldem3DDebugEnabled()) {
        console.info(`[holdem3d] eye material ${mat.name || meshName} rewritten=${Boolean(prepared)}`);
        if (prepared?.image && typeof document !== 'undefined' && /Sophia/i.test(mat.name || '')) {
          (window as unknown as { __holdem3dEye?: string }).__holdem3dEye = (prepared.image as HTMLCanvasElement).toDataURL?.('image/png');
        }
      }
      return eye;
    }
    return mat;
  }

  private alignEyeIrises(root: THREE.Object3D): void {
    root.updateMatrixWorld(true);
    const raycaster = new THREE.Raycaster();
    const direction = new THREE.Vector3();
    root.traverse((obj) => {
      const mesh = obj as THREE.SkinnedMesh;
      if (!mesh.isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const eye = mats.find((mat) => mat.userData?.eyeMap) as THREE.MeshPhysicalMaterial | undefined;
      const map = eye?.map;
      if (!eye || !map || !(map.image instanceof HTMLCanvasElement)) return;
      const pos = mesh.geometry.getAttribute('position');
      if (!pos) return;
      mesh.skeleton?.update();
      const world = new THREE.Vector3();
      const points: THREE.Vector3[] = [];
      for (let i = 0; i < pos.count; i++) {
        if (mesh.isSkinnedMesh) mesh.getVertexPosition(i, world);
        else world.fromBufferAttribute(pos, i);
        mesh.localToWorld(world);
        points.push(world.clone());
      }
      if (points.length < 16) return;
      const midX = points.reduce((sum, point) => sum + point.x, 0) / points.length;
      const canvas = map.image;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const stamped: string[] = [];
      const uvAttr = mesh.geometry.getAttribute('uv');
      for (const side of [-1, 1]) {
        const group = points.filter((point) => (side < 0 ? point.x < midX : point.x >= midX));
        if (group.length < 8) continue;
        const center = group.reduce((sum, point) => sum.add(point), new THREE.Vector3()).multiplyScalar(1 / group.length);
        direction.subVectors(center, this.camera.position).normalize();
        raycaster.set(this.camera.position, direction);
        const hit = raycaster.intersectObject(mesh, false).find((entry) => entry.uv);
        if (!hit?.uv) continue;
        const samples: Array<{ u: number; v: number; distanceM: number }> = [];
        if (uvAttr) {
          const pWorld = new THREE.Vector3();
          for (let i = 0; i < pos.count; i++) {
            if (mesh.isSkinnedMesh) mesh.getVertexPosition(i, pWorld);
            else pWorld.fromBufferAttribute(pos, i);
            mesh.localToWorld(pWorld);
            samples.push({
              u: uvAttr.getX(i),
              v: uvAttr.getY(i),
              distanceM: pWorld.distanceTo(hit.point),
            });
          }
        }
        const cx = hit.uv.x * canvas.width;
        const cy = (map.flipY ? 1 - hit.uv.y : hit.uv.y) * canvas.height;
        const irisR = canvas.width * eyeIrisRadiusUv(hit.uv.x, hit.uv.y, samples);
        const pupilR = irisR * 0.38;
        const iris = ctx.createRadialGradient(cx, cy, pupilR * 0.3, cx, cy, irisR);
        iris.addColorStop(0, '#3a2418');
        iris.addColorStop(0.55, '#6d4128');
        iris.addColorStop(1, '#d9d1c6');
        ctx.fillStyle = iris;
        ctx.beginPath();
        ctx.arc(cx, cy, irisR, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#120e0c';
        ctx.beginPath();
        ctx.arc(cx, cy, pupilR, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.beginPath();
        ctx.arc(cx - pupilR * 0.4, cy - pupilR * 0.4, Math.max(1.2, pupilR * 0.28), 0, Math.PI * 2);
        ctx.fill();
        stamped.push(`${hit.uv.x.toFixed(3)},${hit.uv.y.toFixed(3)}`);
      }
      map.needsUpdate = true;
      if (isHoldem3DDebugEnabled()) {
        console.info(`[holdem3d] eye iris uv ${mesh.name} ${stamped.join(' | ') || 'miss'}`);
        if (/Sophia/i.test(eye.name || mesh.name) && typeof document !== 'undefined') {
          (window as unknown as { __holdem3dEye?: string }).__holdem3dEye = canvas.toDataURL('image/png');
        }
      }
    });
  }

  private readTexturePixels(
    map: THREE.Texture | null | undefined
  ): { data: Uint8ClampedArray; width: number; height: number } | null {
    const image = map?.image as CanvasImageSource | undefined;
    if (!image) return null;
    const width = Number((image as { width?: number }).width || 0);
    const height = Number((image as { height?: number }).height || 0);
    if (!width || !height) return null;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(image, 0, 0);
    const pixels = ctx.getImageData(0, 0, width, height);
    return { data: pixels.data, width, height };
  }

  private rewriteTexture(
    map: THREE.Texture,
    rewrite: (pixels: Uint8ClampedArray, width: number, height: number) => Uint8ClampedArray
  ): THREE.CanvasTexture | null {
    const pixels = this.readTexturePixels(map);
    if (!pixels) return null;
    const canvas = document.createElement('canvas');
    canvas.width = pixels.width;
    canvas.height = pixels.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const next = rewrite(pixels.data, pixels.width, pixels.height);
    const imageData = ctx.createImageData(pixels.width, pixels.height);
    imageData.data.set(next);
    ctx.putImageData(imageData, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    tex.needsUpdate = true;
    tex.flipY = map.flipY;
    tex.wrapS = map.wrapS;
    tex.wrapT = map.wrapT;
    tex.offset.copy(map.offset);
    tex.repeat.copy(map.repeat);
    tex.center.copy(map.center);
    tex.rotation = map.rotation;
    return tex;
  }

  private dressEnvironment(
    root: THREE.Object3D,
    felt: THREE.Texture,
    bump: THREE.Texture,
    lightmap: THREE.Texture,
    backdrop: THREE.Texture
  ): void {
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      if (mesh.name === 'Table_Felt' || mesh.parent?.name === 'Table_Felt') {
        const mat = new THREE.MeshStandardMaterial({
          map: felt,
          bumpMap: bump,
          bumpScale: 0.012,
          lightMap: lightmap,
          lightMapIntensity: 0.85,
          roughness: 0.88,
          metalness: 0,
          color: 0xffffff,
        });
        mesh.material = mat;
        const geo = mesh.geometry;
        if (geo && !geo.getAttribute('uv2') && geo.getAttribute('uv')) {
          geo.setAttribute('uv2', geo.getAttribute('uv'));
        }
      }
      if (mesh.name === 'Casino_Cyclorama' || mesh.parent?.name === 'Casino_Cyclorama') {
        const mat = mesh.material as THREE.MeshStandardMaterial;
        if (mat) {
          mat.map = backdrop;
          mat.needsUpdate = true;
        }
      }
      if (/Chandelier_.*Crystals/.test(mesh.name) || /Chandelier_.*Crystals/.test(mesh.parent?.name || '')) {
        const mat = mesh.material as THREE.MeshStandardMaterial;
        if (mat) {
          mat.emissive = new THREE.Color(0xffd9a0);
          mat.emissiveIntensity = 1.8;
        }
      }
      const leather = mesh.material as THREE.MeshStandardMaterial;
      if (leather && (mesh.name.includes('Leather') || mesh.name.includes('Rail'))) {
        leather.envMapIntensity = 1.15;
        leather.roughness = 0.42;
      }
    });
  }

  private capturePropTemplates(root: THREE.Object3D): void {
    root.traverse((obj) => {
      if (obj.name === 'Card_Template') this.cardTemplate = obj;
      if (obj.name === 'Dealer_Button') this.buttonTemplate = obj;
      if (obj.name === 'Chip_25') this.chipTemplates.set(25, obj);
      if (obj.name === 'Chip_100') this.chipTemplates.set(100, obj);
      if (obj.name === 'Chip_500') this.chipTemplates.set(500, obj);
      if (obj.name === 'Chip_1000') this.chipTemplates.set(1000, obj);
    });
  }

  private makeActor(root: THREE.Object3D, clips: THREE.AnimationClip[]): Actor {
    const mixer = clips.length ? new THREE.AnimationMixer(root) : null;
    if (mixer) mixer.timeScale = 1;
    const actions = new Map<string, THREE.AnimationAction>();
    if (mixer) {
      for (const clip of clips) {
        const action = mixer.clipAction(clip);
        action.enabled = true;
        actions.set(clip.name, action);
      }
    }
    return {
      root,
      mixer,
      actions,
      idle: actions.get('idle') ?? null,
      current: null,
      baseY: root.position.y,
      phase: Math.random() * Math.PI * 2,
      finishedHandler: null,
      eyesAligned: false,
    };
  }

  private playIdle(key: string, reason = 'idle'): void {
    const actor = this.actors.get(key);
    if (!actor?.idle) return;
    if (actor.current === actor.idle && actor.idle.isRunning()) {
      actor.idle.setLoop(THREE.LoopRepeat, Infinity);
      actor.idle.paused = false;
      return;
    }
    if (actor.current && actor.current !== actor.idle) {
      actor.current.fadeOut(0.22);
    }
    actor.idle.enabled = true;
    actor.idle.paused = false;
    actor.idle.setLoop(THREE.LoopRepeat, Infinity);
    actor.idle.clampWhenFinished = false;
    actor.idle.reset().fadeIn(0.22).play();
    actor.current = actor.idle;
    logHoldem3DClip(key, 'idle', reason);
  }

  private playClip(key: string, clipName: string, reason = 'action'): void {
    const actor = this.actors.get(key);
    if (!actor?.mixer) return;
    if (clipName === 'idle') {
      this.playIdle(key, reason);
      return;
    }
    const next = actor.actions.get(clipName);
    if (!next) return;
    const prev = actor.current;
    if (actor.finishedHandler) {
      actor.mixer.removeEventListener('finished', actor.finishedHandler);
      actor.finishedHandler = null;
    }
    next.reset();
    next.setLoop(THREE.LoopOnce, 1);
    next.clampWhenFinished = true;
    next.fadeIn(0.18).play();
    if (prev && prev !== next) prev.fadeOut(0.18);
    actor.current = next;
    logHoldem3DClip(key, clipName, reason);
    const onFinished = (ev: { action: THREE.AnimationAction }) => {
      if (ev.action !== next) return;
      actor.mixer?.removeEventListener('finished', onFinished);
      actor.finishedHandler = null;
      if (actor.current !== next) return;
      if (actor.idle) {
        actor.idle.enabled = true;
        actor.idle.setLoop(THREE.LoopRepeat, Infinity);
        actor.idle.clampWhenFinished = false;
        actor.idle.reset().fadeIn(0.22).play();
        next.fadeOut(0.22);
        actor.current = actor.idle;
        logHoldem3DClip(key, 'idle', 'return');
      }
    };
    actor.finishedHandler = onFinished;
    actor.mixer.addEventListener('finished', onFinished);
  }

  private setupComposer(): void {
    const size = this.renderer.getSize(new THREE.Vector2());
    const composer = new EffectComposer(this.renderer);
    composer.addPass(new RenderPass(this.scene, this.camera));
    const bloom = new UnrealBloomPass(size, 0.06, 0.3, 0.98);
    composer.addPass(bloom);
    composer.addPass(new SMAAPass());
    composer.addPass(new OutputPass());
    this.composer = composer;
  }

  private makeCard(card: Card | null, faceUp: boolean): CardView {
    const faceMat = new THREE.MeshStandardMaterial({
      map: this.atlas,
      roughness: 0.32,
      metalness: 0.02,
    });
    const backMat = new THREE.MeshStandardMaterial({
      map: this.cardBack,
      roughness: 0.3,
      metalness: 0.02,
    });
    if (card && this.atlas) {
      const uv = cardAtlasUv(card);
      const map = this.atlas.clone();
      map.offset.set(uv.offsetX, uv.offsetY);
      map.repeat.set(uv.repeatX, uv.repeatY);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
      map.generateMipmaps = true;
      map.minFilter = THREE.LinearMipmapLinearFilter;
      map.magFilter = THREE.LinearFilter;
      map.wrapS = THREE.ClampToEdgeWrapping;
      map.wrapT = THREE.ClampToEdgeWrapping;
      map.flipY = this.atlas.flipY;
      map.needsUpdate = true;
      faceMat.map = map;
    }
    faceMat.roughness = 0.28;
    backMat.roughness = 0.28;
    faceMat.side = THREE.FrontSide;
    backMat.side = THREE.FrontSide;
    faceMat.name = 'Mat_PlayerCard_Face';
    backMat.name = 'Mat_Card_Back';
    let mesh: THREE.Object3D;
    if (this.cardTemplate) {
      mesh = this.cardTemplate.clone(true);
      this.applyCardMaterials(mesh, faceMat, backMat);
    } else {
      mesh = new THREE.Mesh(new THREE.BoxGeometry(0.063, 0.0012, 0.088), [backMat, backMat, faceMat, backMat, backMat, backMat]);
    }
    mesh.scale.setScalar(1.22);
    mesh.visible = true;
    this.scene.add(mesh);
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.038, 18),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    this.scene.add(shadow);
    return { mesh, shadow, faceMat, backMat, card, faceUp };
  }

  private applyCardMaterials(
    mesh: THREE.Object3D,
    faceMat: THREE.Material,
    backMat: THREE.Material
  ): void {
    mesh.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      m.receiveShadow = true;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      const next = mats.map((mat) => {
        const matName = (mat as THREE.Material | undefined)?.name || '';
        if (/Back/i.test(matName)) return backMat;
        if (/Face/i.test(matName)) return faceMat;
        return faceMat;
      });
      m.material = Array.isArray(m.material) ? next : next[0];
    });
  }

  private placeCard(view: CardView, pos: THREE.Vector3, faceUp: boolean, yaw = 0, tilt = 0.38): void {
    view.mesh.position.copy(pos);
    view.mesh.rotation.set(cardRestRotationX(faceUp, tilt), yaw, 0);
    view.shadow.position.set(pos.x, 0.781, pos.z);
    view.shadow.scale.setScalar(view.mesh.scale.x / 1.22);
    view.faceUp = faceUp;
    this.applyCardMaterials(view.mesh, view.faceMat, view.backMat);
  }

  private clearCards(): void {
    for (const c of this.cards) {
      this.scene.remove(c.mesh);
      this.scene.remove(c.shadow);
    }
    this.cards = [];
  }

  private clearChips(): void {
    for (const c of this.chips) this.scene.remove(c);
    this.chips = [];
  }

  private spawnChipStack(amount: number, pos: THREE.Vector3): void {
    if (amount <= 0) return;
    const denom = amount >= 1000 ? 1000 : amount >= 500 ? 500 : amount >= 100 ? 100 : 25;
    const tmpl = this.chipTemplates.get(denom);
    const count = Math.min(8, Math.max(1, Math.round(amount / denom)));
    for (let i = 0; i < count; i++) {
      const chip = tmpl ? tmpl.clone(true) : new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.02, 0.0035, 20),
        new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.4, roughness: 0.35 })
      );
      chip.position.set(pos.x, pos.y + i * 0.0036, pos.z);
      chip.visible = true;
      this.scene.add(chip);
      this.chips.push(chip);
    }
  }

  private layoutCards(snapshot: TableSnapshot): void {
    this.clearCards();
    const maxSeats = snapshot.seats.length;
    const you = snapshot.youSeatIndex;
    snapshot.communityCards.forEach((card, i) => {
      const view = this.makeCard(card, true);
      view.mesh.scale.setScalar(2.18);
      const [x, y, z] = communityCardAnchor(i);
      this.placeCard(view, new THREE.Vector3(x, y + 0.012, z), true, 0, communityCardTilt());
      this.cards.push(view);
    });
    snapshot.seats.forEach((seat, serverSeat) => {
      if (!seat || seat.cardCount <= 0) return;
      const visual = mapServerSeatToVisual(serverSeat, you, maxSeats);
      const showFace =
        visual !== 0
          ? Boolean(seat.holeCards && (snapshot.street === 'SHOWDOWN' || seat.revealedAtEnd))
          : holeCardsMayShowRank({
              revealed: this.holeRevealed || this.squeezeRevealed,
              peel: this.squeezePeel,
              street: snapshot.street,
              folded: seat.folded,
            });
      const cards = seat.holeCards && (showFace || visual === 0) ? seat.holeCards : [null, null];
      const count = Math.max(seat.cardCount, cards.length);
      for (let i = 0; i < Math.min(2, count); i++) {
        const card =
          seat.holeCards && (showFace || visual === 0) ? seat.holeCards[i] ?? null : null;
        const view = this.makeCard(card, Boolean(card) && showFace);
        view.mesh.scale.setScalar(visual === 0 ? 2.35 : 2.2);
        if (visual === 0 && !seat.folded && snapshot.street !== 'WAITING') {
          const revealed = this.squeezeRevealed || this.holeRevealed;
          const squeezing = (this.squeezePeel > 0.02 || this.squeezeDragging || this.squeezeSpringing) && !revealed;
          const [x, y, z] = holeCardAnchor(0);
          if (squeezing) {
            const lift = squeezeCardLift(this.squeezePeel);
            this.placeCard(
              view,
              new THREE.Vector3(x + (i - 0.5) * 0.152, y + lift.y, z + lift.z),
              showFace,
              (i - 0.5) * 0.22,
              lift.tilt
            );
            view.mesh.scale.setScalar(2.45);
            view.mesh.rotation.x = squeezePeelRotationX(this.squeezePeel, lift.tilt);
          } else {
            const faceUp = Boolean(card) && showFace;
            this.placeCard(
              view,
              new THREE.Vector3(x + (i - 0.5) * (faceUp ? 0.158 : 0.15), y + (revealed ? 0.016 : 0.004), z),
              faceUp,
              (i - 0.5) * 0.16,
              holeCardTilt(true, false)
            );
            view.mesh.scale.setScalar(faceUp ? 2.4 : 2.35);
          }
        } else {
          const [x, y, z] = holeCardAnchor(visual);
          const faceUp = Boolean(card) && showFace;
          this.placeCard(
            view,
            new THREE.Vector3(x + (i - 0.5) * 0.092, y + 0.004, z),
            faceUp,
            (i - 0.5) * 0.08,
            holeCardTilt(false, false)
          );
        }
        if (seat.folded) {
          view.mesh.rotation.z = 0.4;
          view.mesh.position.y -= 0.002;
        }
        this.cards.push(view);
      }
    });
  }

  private layoutChips(snapshot: TableSnapshot): void {
    this.clearChips();
    const maxSeats = snapshot.seats.length;
    snapshot.seats.forEach((seat, serverSeat) => {
      if (!seat) return;
      const visual = mapServerSeatToVisual(serverSeat, snapshot.youSeatIndex, maxSeats);
      if (seat.betThisRound > 0) {
        const [x, y, z] = chipBetAnchor(visual);
        this.spawnChipStack(seat.betThisRound, new THREE.Vector3(x, y, z));
      }
    });
    if (snapshot.totalPot > 0) {
      this.spawnChipStack(snapshot.totalPot, new THREE.Vector3(0.0, 0.786, 0.12));
    }
    if (this.buttonTemplate) {
      if (this.buttonMesh) this.scene.remove(this.buttonMesh);
      const dealerSeat = snapshot.seats.findIndex((s) => s?.isDealer);
      if (dealerSeat >= 0) {
        const visual = mapServerSeatToVisual(dealerSeat, snapshot.youSeatIndex, maxSeats);
        const [x, y, z] = chipBetAnchor(visual);
        this.buttonMesh = this.buttonTemplate.clone(true);
        this.buttonMesh.position.set(x + 0.06, y, z);
        this.buttonMesh.visible = true;
        this.scene.add(this.buttonMesh);
      }
    }
  }

  private actorKeyForVisual(visual: number): string | null {
    if (visual === 0) return 'fp';
    const map: Record<number, string> = { 1: 'marcus', 2: 'elena', 3: 'minsu', 4: 'jack' };
    return map[visual] ?? null;
  }

  private syncTable(snapshot: TableSnapshot, prev: TableSnapshot | null): void {
    const maxSeats = snapshot.seats.length;
    if (!prev || snapshot.handNumber !== prev.handNumber) {
      this.squeezePeel = 0;
      this.squeezeRevealed = false;
      this.enqueueDeal(snapshot);
    } else if (snapshot.communityCards.length > prev.communityCards.length) {
      this.playClip('dealer', snapshot.communityCards.length === 3 ? 'flop_reveal' : 'deal_center', 'board');
    }

    snapshot.seats.forEach((seat, idx) => {
      if (!seat || !seat.lastAction) return;
      const prevSeat = prev?.seats[idx];
      const changed =
        !prevSeat ||
        prevSeat.lastAction !== seat.lastAction ||
        prevSeat.lastActionAmount !== seat.lastActionAmount;
      if (!changed || !prev || snapshot.handNumber !== prev.handNumber) return;
      const visual = mapServerSeatToVisual(idx, snapshot.youSeatIndex, maxSeats);
      const key = this.actorKeyForVisual(visual);
      if (seat.lastAction === 'CHECK') {
        if (key) this.playClip(key, visual === 0 ? 'idle' : 'check_tap', 'check');
      } else if (seat.lastAction === 'FOLD') {
        if (key) this.playClip(key, 'fold_muck', 'fold');
      } else if (seat.lastAction === 'CALL' || seat.lastAction === 'BET' || seat.lastAction === 'RAISE' || seat.lastAction === 'ALL_IN') {
        if (key) this.playClip(key, visual === 0 ? 'chip_push' : 'bet_push', seat.lastAction.toLowerCase());
      }
    });

    if (snapshot.street === 'SHOWDOWN' && prev && prev.street !== 'SHOWDOWN') {
      this.playClip('dealer', 'win_sweep', 'showdown');
      snapshot.seats.forEach((seat, idx) => {
        if (!seat) return;
        const visual = mapServerSeatToVisual(idx, snapshot.youSeatIndex, maxSeats);
        const key = this.actorKeyForVisual(visual);
        if (!key || key === 'fp' || key === 'dealer') return;
        this.playClip(key, seat.isWinner ? 'win_react' : 'lose_react', 'showdown');
      });
    }

    if (!this.dealing) {
      this.layoutCards(snapshot);
      this.layoutChips(snapshot);
    }
  }

  private enqueueDeal(snapshot: TableSnapshot): void {
    this.dealing = true;
    this.clearCards();
    const order: number[] = [];
    snapshot.seats.forEach((seat, idx) => {
      if (seat && seat.cardCount > 0) order.push(idx);
    });
    let delay = 0;
    for (let round = 0; round < 2; round++) {
      for (const serverSeat of order) {
        const visual = mapServerSeatToVisual(serverSeat, snapshot.youSeatIndex, snapshot.seats.length);
        const resolved = resolveHoldem3DSeat(serverSeat, snapshot.youSeatIndex, snapshot.seats.length);
        const wait = delay;
        this.dealQueue.push(() => {
          this.playClip('dealer', resolved.dealClip, 'deal');
          window.setTimeout(() => this.flyCardToSeat(visual, round), 380);
        });
        delay += 420;
        void wait;
      }
    }
    window.setTimeout(() => {
      this.dealing = false;
      if (this.snapshot) {
        this.layoutCards(this.snapshot);
        this.layoutChips(this.snapshot);
      }
    }, delay + 500);
    this.pumpDeal();
  }

  private pumpDeal(): void {
    const next = this.dealQueue.shift();
    if (!next) return;
    next();
    window.setTimeout(() => this.pumpDeal(), 420);
  }

  private flyCardToSeat(visual: number, round: number): void {
    const dealer = this.actors.get('dealer')?.root;
    const socket = dealer?.getObjectByName('CardSocket_Dealer_R');
    const start = new THREE.Vector3(-0.08, 0.94, -0.36);
    socket?.getWorldPosition(start);
    const view = this.makeCard(null, false);
    view.mesh.scale.setScalar(visual === 0 ? 1.98 : 1.86);
    view.mesh.rotation.set(cardRestRotationX(false, holeCardTilt(visual === 0, false)), 0, 0);
    this.cards.push(view);
    const [x, y, z] = holeCardAnchor(visual);
    const spread = visual === 0 ? 0.15 : 0.092;
    const end = new THREE.Vector3(x + (round - 0.5) * spread, y, z);
    const t0 = performance.now();
    const dur = 380;
    const tick = () => {
      const t = Math.min(1, (performance.now() - t0) / dur);
      const e = easeInOut(t);
      view.mesh.position.lerpVectors(start, end, e);
      view.mesh.position.y += Math.sin(e * Math.PI) * 0.08;
      view.shadow.position.set(view.mesh.position.x, 0.781, view.mesh.position.z);
      if (t < 1 && !this.disposed) requestAnimationFrame(tick);
    };
    tick();
  }

  private bindPointer(): void {
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerup', this.onPointerUp);
    this.canvas.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
  }

  private unbindPointer(): void {
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
  }

  private onPointerDown = (e: PointerEvent) => {
    const rect = this.canvas.getBoundingClientRect();
    const y = e.clientY - rect.top;
    const nearHole = y > rect.height * 0.42;
    if (nearHole && this.snapshot && this.snapshot.youSeatIndex >= 0 && !this.holeRevealed && this.snapshot.street !== 'WAITING') {
      this.squeezeDragging = true;
      this.squeezeSpringing = false;
      this.squeezeStartX = e.clientX;
      this.squeezeStartY = e.clientY;
      this.playClip('fp', 'squeeze_peek', 'squeeze');
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch {
        // Pointer capture is optional in some headless environments.
      }
      return;
    }
    if (rect.height > rect.width) {
      this.panDrag = true;
      this.panStartX = e.clientX;
      this.panStartYaw = this.panYaw;
      this.canvas.setPointerCapture(e.pointerId);
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.squeezeDragging) {
      const dx = e.clientX - this.squeezeStartX;
      const dyUp = this.squeezeStartY - e.clientY;
      this.squeezePeel = computeSlidePeel(dx, dyUp, 90);
      if (this.snapshot) this.layoutCards(this.snapshot);
      this.lookTarget.lerp(LOOK_SQUEEZE, 0.2);
      return;
    }
    if (this.panDrag) {
      const dx = e.clientX - this.panStartX;
      this.panYaw = THREE.MathUtils.clamp(this.panStartYaw + dx * 0.0035, -0.45, 0.45);
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    if (this.squeezeDragging) {
      this.squeezeDragging = false;
      const moved = Math.hypot(e.clientX - this.squeezeStartX, e.clientY - this.squeezeStartY);
      if (moved < 10 || resolveSqueezeRelease(this.squeezePeel) === 'open') {
        this.squeezePeel = 1;
        this.squeezeSpringing = false;
        this.squeezeRevealed = true;
        this.holeRevealed = true;
        this.canvas.dispatchEvent(new CustomEvent('holdem3d-reveal'));
      } else {
        this.squeezeSpringing = true;
      }
      this.lookTarget.copy(LOOK_IDLE);
      if (this.snapshot) this.layoutCards(this.snapshot);
    }
    this.panDrag = false;
  };

  private updateCamera(dt: number): void {
    if (this.sitting && this.sitT < 1) {
      this.sitT = Math.min(1, this.sitT + dt / 1.55);
      const e = easeInOut(this.sitT);
      this.camera.position.lerpVectors(FLOOR_POS, CAMERA_POS, e);
      const look = FLOOR_LOOK.clone().lerp(LOOK_IDLE, e);
      this.camera.lookAt(look);
      if (this.sitT >= 1) this.sitting = false;
      return;
    }
    const portrait = this.camera.aspect < 1;
    const target = CAMERA_POS.clone();
    if (portrait) {
      target.z = 1.08;
      target.y = 1.28;
    }
    this.camera.position.lerp(target, 0.08);
    const look = this.lookTarget.clone();
    look.x += Math.sin(this.panYaw) * 0.35;
    this.camera.lookAt(look);
  }

  private projectLabels(): void {
    if (!this.snapshot || !this.onLabels) return;
    const labels: Holdem3DLabel[] = [];
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    this.snapshot.seats.forEach((seat, idx) => {
      if (!seat) return;
      const visual = mapServerSeatToVisual(idx, this.snapshot!.youSeatIndex, this.snapshot!.seats.length);
      if (visual === 0) return;
      const resolved = resolveHoldem3DSeat(idx, this.snapshot!.youSeatIndex, this.snapshot!.seats.length);
      const pos = new THREE.Vector3(
        resolved.pose.position[0],
        1.18,
        resolved.pose.position[2]
      );
      pos.project(this.camera);
      labels.push({
        id: seat.playerId,
        x: (pos.x * 0.5 + 0.5) * w,
        y: (-pos.y * 0.5 + 0.5) * h,
        name: seat.name,
        chips: seat.chips,
        active: seat.isTurn,
        folded: seat.folded,
      });
    });
    this.onLabels(labels);
  }

  private loop = (): void => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = this.clock.getDelta();
    const now = this.clock.elapsedTime;
    for (const [key, actor] of this.actors) {
      actor.mixer?.update(dt);
      if (!actor.eyesAligned && this.sitT >= 0.98) {
        actor.root.updateMatrixWorld(true);
        this.alignEyeIrises(actor.root);
        actor.eyesAligned = true;
      }
      const actionDone =
        actor.current &&
        actor.current !== actor.idle &&
        (actor.current.paused || !actor.current.isRunning() || actor.current.time >= actor.current.getClip().duration - 0.02);
      if (actionDone) {
        this.playIdle(key, 'watchdog-action');
      } else if (actor.idle && (!actor.current || actor.current === actor.idle) && !actor.idle.isRunning()) {
        this.playIdle(key, 'watchdog');
      } else if (!actor.current && actor.idle) {
        this.playIdle(key, 'watchdog-missing');
      }
      actor.root.position.y = actor.baseY + Math.sin(now * 1.35 + actor.phase) * 0.012;
    }
    if (isHoldem3DDebugEnabled() && now - this.debugMixerAt > 2) {
      this.debugMixerAt = now;
      for (const [key, actor] of this.actors) {
        const clip = actor.current?.getClip().name ?? 'none';
        logHoldem3DMixer(key, clip, actor.current?.time ?? 0);
      }
    }
    if (this.squeezeSpringing) {
      this.squeezePeel = Math.max(0, this.squeezePeel - dt * 4.4);
      if (this.squeezePeel <= 0.001) {
        this.squeezePeel = 0;
        this.squeezeSpringing = false;
      }
      if (this.snapshot) this.layoutCards(this.snapshot);
    }
    this.updateCamera(dt);
    if (this.snapshot) {
      const occupied = new Set<number>();
      this.snapshot.seats.forEach((seat, idx) => {
        if (!seat) return;
        occupied.add(mapServerSeatToVisual(idx, this.snapshot!.youSeatIndex, this.snapshot!.seats.length));
      });
      for (const [visual, key] of [
        [1, 'marcus'],
        [2, 'elena'],
        [3, 'minsu'],
        [4, 'jack'],
      ] as Array<[number, string]>) {
        const actor = this.actors.get(key);
        if (actor) actor.root.visible = occupied.has(visual);
      }
    }
    this.projectLabels();
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);

    this.fpsFrames += 1;
    this.fpsTime += dt;
    if (this.fpsTime >= 0.5) {
      const fps = this.fpsFrames / this.fpsTime;
      this.onFps?.(fps);
      if (fps < 38 && this.pixelRatio > 0.85) {
        this.pixelRatio = Math.max(0.85, this.pixelRatio - 0.15);
        this.renderer.setPixelRatio(this.pixelRatio);
        this.resize();
      }
      if (fps < 28 && this.composer) {
        this.composer = null;
      }
      this.fpsFrames = 0;
      this.fpsTime = 0;
    }
  };
}

export const HOLDEM3D_CHARACTER_GLBS = HOLDEM3D_CHARACTER_SEATS.map((s) => s.glb);
