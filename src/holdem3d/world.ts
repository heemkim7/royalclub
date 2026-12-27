import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { LUTPass } from 'three/examples/jsm/postprocessing/LUTPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import type { Card, TableSnapshot } from '../poker/types.ts';
import {
  CARD_ATLAS_COLS,
  CARD_ATLAS_ROWS,
  cardAtlasCell,
} from './cardAtlas.ts';
import {
  chipBetAnchor,
  communityCardAnchor,
  localHoleCardAnchor,
  HOLDEM3D_CARD_REST_Y,
  HOLDEM3D_CARD_SHADOW_Y,
  HOLDEM3D_CHARACTER_SEATS,
  HOLDEM3D_TABLE_FELT_Y,
  mapServerSeatToVisual,
  resolveHoldem3DSeat,
} from './seatMap.ts';
import {
  cardMeshScale,
  cardRestRotationX,
  flattenedCardY,
  squeezeBendY,
  squeezeHingePose,
  squeezeRevealPose,
} from './cardPose.ts';
import { CARD_ATLAS_SRC } from './cardAtlas.ts';
import { formatCardLabel, paintCardFace, paintFeltCanvas } from './cardFace.ts';
import { holeCardsMayShowRank, nextHoleRevealState, resolveSqueezeRelease } from './squeeze3d.ts';
import { computeSlidePeel } from '../utils/tableUxLogic.ts';
import { isHoldem3DDebugEnabled, logHoldem3DClip, logHoldem3DMixer } from './debug.ts';
import { sweepFlightMs } from './releaseClock.ts';
import { seatReactions } from './seatReaction.ts';
import { CallbackCharacterLayer, type CharacterLayer } from './characterLayer.ts';
import {
  DEALER_ACTION_RATE,
  DEALER_RELEASES,
  PLATE_ANCHORS,
  SEAT_RAILS,
  PLATE_CAMERA,
  PLATE_SRC,
  SEAT_MASKS,
  dealerClipForVisual,
  normalizeSeatClip,
} from './plateCalibration.ts';
import { clampPlatePan, fitPlate, getPlatePanX, panToCenterPlateX, platePointToView, setPlatePanX } from './plateLayout.ts';
import {
  CHIP_DISPLAY_SCALE,
  CHIP_DIAMETER_M,
  CHIP_STACK_STEP_M,
  chipPushPose,
  heroHolePose,
  holeCardsFaceUp,
  MUCK_SLIDE_MS,
  advanceSlideClock,
  muckPose,
  muckSlidePose,
  opponentHolePose,
  peekBend,
  peekHolePose,
  POT_AWARD_MS,
  potAwardPose,
  potStackLayout,
  stackedChipCount,
  STREET_BET_MS,
  streetBetPose,
} from './tableLayout.ts';
import { peekCameraPose, seatedCameraPose } from './cameraPose.ts';
import { pokerSound } from '../utils/sound.ts';
import { visualSeatWorld } from './seatMap.ts';
import { crispPixelRatio, pickRenderQuality, type RenderQuality } from './renderQuality.ts';
import {
  GRADE_SHADER,
  applyRimLight,
  applySkinWrap,
  buildChipMaps,
  buildFeltDetailMaps,
  buildLeatherMaps,
  buildPaperGrain,
  buildTungstenLut,
} from './tableLook.ts';
import {
  applyBrowAlpha,
  isCorneaUv,
  maxTextureLuma,
  restoreEyeTexture,
  shouldHideLashTexture,
} from './characterMaterials.ts';

/** Cards leave this shoe, centered on the far rail. */
const DEALER_SHOE: [number, number, number] = [0, 0.018, -0.34];

export interface Holdem3DLabel {
  id: string;
  x: number;
  y: number;
  railX: number;
  railY: number;
  name: string;
  chips: number;
  active: boolean;
  folded: boolean;
  side: 'left' | 'right';
  dealer?: boolean;
  action?: string | null;
  winner?: boolean;
  visual?: number;
  cards?: string[];
}

export interface Holdem3DWorldOptions {
  canvas: HTMLCanvasElement;
  videoBus?: unknown;
  onProgress?: (ratio: number, label: string) => void;
  onLabels?: (labels: Holdem3DLabel[]) => void;
  onFps?: (fps: number) => void;
  onVisualIdle?: () => void;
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
  burn?: boolean;
  heroHole?: 0 | 1;
  /** Hole-card flights finish while the dealer is still pitching. Breath can move those cards. */
  settled?: boolean;
  muckVisual?: number;
  holeVisual?: number;
}

const CAMERA_POS = new THREE.Vector3(...PLATE_CAMERA.position);
const LOOK_IDLE = new THREE.Vector3(...PLATE_CAMERA.lookAt);
const SEATED_LOOK = new THREE.Vector3(0, 0.24, -0.55);
const FLOOR_POS = new THREE.Vector3(0, 1.78, 3.25);
const FLOOR_LOOK = new THREE.Vector3(0, 0.28, -0.4);
const INTRO_POS = new THREE.Vector3(0.55, 2.45, 5.6);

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
  private cardSqueezeTemplate: THREE.Object3D | null = null;
  private chipTemplates = new Map<number, THREE.Object3D>();
  private buttonTemplate: THREE.Object3D | null = null;
  private cards: CardView[] = [];
  private burnCount = 0;
  private chips: THREE.Object3D[] = [];
  private buttonMesh: THREE.Object3D | null = null;
  private atlas: THREE.Texture | null = null;
  private bakedFaces = new Map<string, THREE.CanvasTexture>();
  private cardBack: THREE.Texture | null = null;
  private snapshot: TableSnapshot | null = null;
  private prev: TableSnapshot | null = null;
  private raf = 0;
  private disposed = false;
  private squeezePeel = 0;
  private peekProgress = 0;
  private idleBreathSec = 0;
  private chipPushProgress = -1;
  private peekRevealPending = false;
  private chipPushAmount = 0;
  private squeezeRevealed = false;
  private squeezeDragging = false;
  private squeezeStartX = 0;
  private squeezeStartY = 0;
  private panYaw = 0;
  private panDrag = false;
  private panStartX = 0;
  private panStartYaw = 0;
  private panHoldUntil = 0;
  private portraitLookX = 0;
  private sitT = 1;
  private sitting = false;
  private floorView = true;
  private floorT = 0;
  private lookTarget = LOOK_IDLE.clone();
  private fpsFrames = 0;
  private fpsTime = 0;
  private pixelRatio = 1;
  private onLabels?: (labels: Holdem3DLabel[]) => void;
  private onFps?: (fps: number) => void;
  private onVisualIdle?: () => void;
  private onProgress?: (ratio: number, label: string) => void;
  private dealQueue: Array<() => void> = [];
  private dealing = false;
  private dealGen = 0;
  private dealtCommunity = 0;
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
  private quality: RenderQuality;
  private characterLayer: CharacterLayer;
  private paperMaps: { normal: THREE.CanvasTexture; roughness: THREE.CanvasTexture } | null = null;
  private chipMaps: ReturnType<typeof buildChipMaps> | null = null;
  private gradePass: ShaderPass | null = null;
  private lutTexture: THREE.Data3DTexture | null = null;
  private shoeRoot: THREE.Object3D | null = null;
  private seatGlow: THREE.Mesh | null = null;
  private hoverPeek = false;
  private streetGather: {
    t0: number;
    bets: Array<{ amount: number; x: number; z: number }>;
  } | null = null;
  private pointerX = 0;
  private pointerY = 0;
  private heroActionKey = '';
  private pendingRelease: { clip: string; resolve: () => void } | null = null;
  private dealtKeys = new Set<string>();
  private muckSlides: Array<{
    visual: number;
    views: CardView[];
    from: Array<{ x: number; y: number; z: number; yaw: number; peel: number }>;
    to: Array<{ x: number; y: number; z: number; yaw: number; peel: number }>;
    t0: number;
  }> = [];
  private muckSettled = new Set<number>();
  private potAward: { t0: number; toX: number; toZ: number; progress: number } | null = null;
  private slideMs = 0;
  private slideWall = 0;

  constructor(opts: Holdem3DWorldOptions) {
    this.canvas = opts.canvas;
    this.onLabels = opts.onLabels;
    this.onFps = opts.onFps;
    this.onVisualIdle = opts.onVisualIdle;
    this.onProgress = opts.onProgress;
    const previewGl = document.createElement('canvas').getContext('webgl');
    const previewInfo = previewGl?.getExtension('WEBGL_debug_renderer_info');
    const previewName = previewInfo && previewGl ? String(previewGl.getParameter(previewInfo.UNMASKED_RENDERER_WEBGL)) : '';
    const softwareGl = /llvmpipe|swiftshader|software/i.test(previewName);
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    void softwareGl;
    this.renderer.setClearColor(0x120c08, 1);
    this.quality = pickRenderQuality({
      width: window.innerWidth,
      height: window.innerHeight,
      deviceMemoryGb: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
    });
    const gl = this.renderer.getContext();
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererName = debugInfo ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)) : '';
    if (/llvmpipe|swiftshader|software/i.test(rendererName)) {
      // Keep the drawing buffer at least 1x. Software GL can drop bloom and shadows,
      // but a 0.42 pixel ratio turns a 1080p table into an 806x453 blur.
      this.quality = { ...this.quality, tier: 'low', bloom: false, shadowMapSize: 256, pixelRatioCap: Math.max(1, this.quality.pixelRatioCap), contactShadows: false };
    }
    this.characterLayer = new CallbackCharacterLayer((seat, clip) => this.playSeatClip(seat, clip));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = this.quality.shadowMapSize > 256;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.localClippingEnabled = false;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.camera = new THREE.PerspectiveCamera(PLATE_CAMERA.fovVerticalDeg, 1280 / 720, 0.05, 28);
    this.camera.position.copy(CAMERA_POS);
    this.camera.lookAt(LOOK_IDLE);
    this.scene.add(this.camera);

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
            tex.anisotropy = Math.min(this.quality.anisotropy, this.renderer.capabilities.getMaxAnisotropy());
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
    const [atlas, back, feltLoaded, bump, lightmap, backdrop] = await Promise.all([
      loadTex(CARD_ATLAS_SRC, true),
      loadTex('/3d/textures/card_back_art.webp', true),
      loadTex('/3d/textures/felt_albedo.webp', true),
      loadTex('/3d/textures/felt_bump.webp', false),
      loadTex('/3d/textures/felt_baked_lightmap.webp', false),
      loadTex('/3d/textures/casino_backdrop_warm.webp', true),
    ]);
    this.atlas = atlas;
    this.cardBack = back;
    atlas.wrapS = atlas.wrapT = THREE.ClampToEdgeWrapping;
    back.wrapS = back.wrapT = THREE.ClampToEdgeWrapping;
    let felt = feltLoaded;
    felt.wrapS = felt.wrapT = THREE.ClampToEdgeWrapping;
    lightmap.wrapS = lightmap.wrapT = THREE.ClampToEdgeWrapping;
    // GLTF UVs already face the seated camera. The loader default flip turns
    // ROYAL MIRAGE upside down.
    felt.flipY = false;
    bump.flipY = false;
    lightmap.flipY = false;
    const feltCanvas = paintFeltCanvas();
    const sharpFelt = new THREE.CanvasTexture(feltCanvas);
    sharpFelt.colorSpace = THREE.SRGBColorSpace;
    sharpFelt.flipY = false;
    sharpFelt.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    sharpFelt.generateMipmaps = true;
    sharpFelt.minFilter = THREE.LinearMipmapLinearFilter;
    sharpFelt.magFilter = THREE.LinearFilter;
    sharpFelt.wrapS = sharpFelt.wrapT = THREE.ClampToEdgeWrapping;
    sharpFelt.needsUpdate = true;
    felt.dispose();
    felt = sharpFelt;
    felt.needsUpdate = true;
    bump.needsUpdate = true;
    lightmap.needsUpdate = true;

    const plateCanvas = document.createElement('canvas');
    plateCanvas.width = 1024;
    plateCanvas.height = 512;
    const plateCtx = plateCanvas.getContext('2d');
    if (plateCtx && backdrop.image) plateCtx.drawImage(backdrop.image as CanvasImageSource, 0, 0, 1024, 512);
    const plateTex = new THREE.CanvasTexture(plateCanvas);
    plateTex.colorSpace = THREE.SRGBColorSpace;
    plateTex.mapping = THREE.EquirectangularReflectionMapping;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const env = pmrem.fromEquirectangular(plateTex).texture;
    this.scene.environment = env;
    this.scene.background = new THREE.Color(0x140e0a);
    pmrem.dispose();
    plateTex.dispose();

    this.paperMaps = buildPaperGrain(this.quality);
    this.chipMaps = buildChipMaps(this.quality);

    this.scene.add(new THREE.AmbientLight(0xffe0b8, 0.42));
    this.scene.add(new THREE.HemisphereLight(0xffe6c8, 0x3a2418, 0.38));
    const tableLight = new THREE.PointLight(0xffdfaa, 1.55, 10, 1.4);
    tableLight.position.set(0, 2.15, 0.05);
    tableLight.castShadow = true;
    tableLight.shadow.mapSize.set(this.quality.shadowMapSize, this.quality.shadowMapSize);
    this.scene.add(tableLight);
    // Chandelier key sits above and behind the dealer, matching the plate.
    const key = new THREE.DirectionalLight(0xffd2a0, 1.05);
    key.position.set(0.08, 3.55, -1.45);
    key.castShadow = true;
    key.shadow.mapSize.set(this.quality.shadowMapSize, this.quality.shadowMapSize);
    key.shadow.radius = 3.2;
    key.shadow.bias = -0.00015;
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 12;
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0xffc98a, 0.46);
    fill.position.set(-1.4, 2.2, 0.4);
    this.scene.add(fill);
    const faceFill = new THREE.PointLight(0xffe2c0, 0.52, 3.2, 1.6);
    faceFill.position.set(0, 1.35, -0.15);
    this.scene.add(faceFill);
    const handFill = new THREE.PointLight(0xffe6c8, 0.85, 1.6, 1.4);
    handFill.position.set(0, 0.42, 0.72);
    this.scene.add(handFill);
    this.feltMaps = { felt, bump, lightmap, backdrop };

    const critical: Array<[string, string]> = [
      ['env', '/3d/glb/casino_env.glb'],
      ['props', '/3d/glb/props.glb'],
    ];
    await this.loadCharacterBatch(critical, felt, bump, lightmap, backdrop, 0.12, 0.62);
    this.spawnTableDressing();
    if (this.quality.bloom) this.setupComposer();
    else this.composer = null;
    this.secondaryLoaded = true;
    this.onProgress?.(1, '완료');
    this.loop();
  }

  /** Sleek shoe on the far rail, plus a soft glow that follows the acting seat. */
  private spawnTableDressing(): void {
    if (!this.shoeRoot) {
      const shoe = new THREE.Group();
      shoe.name = 'dealer_shoe';
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.028, 0.11),
        new THREE.MeshStandardMaterial({ color: 0x1a120c, roughness: 0.38, metalness: 0.18 }),
      );
      body.position.set(0, 0.016, 0);
      body.castShadow = true;
      const lip = new THREE.Mesh(
        new THREE.BoxGeometry(0.168, 0.006, 0.118),
        new THREE.MeshStandardMaterial({ color: 0xc6a15a, roughness: 0.28, metalness: 0.72 }),
      );
      lip.position.set(0, 0.032, 0);
      const stack = new THREE.Mesh(
        new THREE.BoxGeometry(0.064, 0.012, 0.089),
        new THREE.MeshStandardMaterial({ color: 0x7a1d28, roughness: 0.46, metalness: 0.04 }),
      );
      stack.position.set(0.01, 0.04, -0.004);
      stack.rotation.y = 0.08;
      shoe.add(body, lip, stack);
      shoe.position.set(DEALER_SHOE[0], 0, DEALER_SHOE[2]);
      this.scene.add(shoe);
      this.shoeRoot = shoe;
    }
    if (!this.seatGlow) {
      const glow = new THREE.Mesh(
        new THREE.CircleGeometry(0.09, 28),
        new THREE.MeshBasicMaterial({
          color: 0xf0d78c,
          transparent: true,
          opacity: 0.0,
          depthWrite: false,
        }),
      );
      glow.name = 'seat_glow';
      glow.rotation.x = -Math.PI / 2;
      glow.position.y = 0.0012;
      glow.renderOrder = 1;
      this.scene.add(glow);
      this.seatGlow = glow;
    }
  }

  private updateSeatGlow(): void {
    if (!this.seatGlow || !this.snapshot) {
      if (this.seatGlow) (this.seatGlow.material as THREE.MeshBasicMaterial).opacity = 0;
      return;
    }
    const acting = this.snapshot.seats.findIndex((seat) => seat?.isTurn);
    if (acting < 0 || this.snapshot.street === 'WAITING' || this.snapshot.street === 'SHOWDOWN') {
      (this.seatGlow.material as THREE.MeshBasicMaterial).opacity = 0;
      return;
    }
    const visual = mapServerSeatToVisual(acting, this.snapshot.youSeatIndex, this.snapshot.seats.length);
    const [x, , z] = chipBetAnchor(visual);
    this.seatGlow.position.set(x, 0.0014, z);
    const pulse = 0.16 + Math.sin(this.clock.elapsedTime * 3.2) * 0.05;
    (this.seatGlow.material as THREE.MeshBasicMaterial).opacity = pulse;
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
          this.splitEyeShell(mesh as THREE.SkinnedMesh);
        }
        if (keyName === 'fp') this.dressHandMaterial(mesh);
      }
    });
    if (keyName === 'env') {
      this.dressEnvironment(root, felt, bump, lightmap, backdrop);
      // The authored felt sits at y=0.822. Drop the room so cards and chips
      // stay on the same felt plane the seat anchors already use.
      root.position.y = -0.822;
      this.scene.add(root);
      this.addTableSkirt();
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
    this.floorView = false;
    this.sitting = true;
    this.sitT = 0;
  }

  isVisualBusy(): boolean {
    return this.dealing || this.dealQueue.length > 0 || Boolean(this.pendingBoard) || Boolean(this.pendingRelease);
  }

  private markVisualIdle(): void {
    if (!this.isVisualBusy()) this.onVisualIdle?.();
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
      this.peekRevealPending = false;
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
    if (this.snapshot) {
      this.maybeStartPotAward(this.snapshot);
      this.layoutCards(this.snapshot);
      this.layoutChips(this.snapshot);
    }
  }

  resize(): void {
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);
    this.canvas.style.position = 'absolute';
    this.canvas.style.left = '0px';
    this.canvas.style.top = '0px';
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.camera.aspect = width / height;
    const peekingNow = this.peekProgress > 0.02 || this.squeezeDragging;
    this.camera.fov = peekingNow ? peekCameraPose(width, height).fov : seatedCameraPose(width, height).fov;
    this.camera.updateProjectionMatrix();
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(width, height, false);
    this.composer?.setPixelRatio(this.pixelRatio);
    this.composer?.setSize(width, height);
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.unbindPointer();
    this.composer?.dispose();
    this.renderer.dispose();
    this.draco.dispose();
    for (const tex of this.bakedFaces.values()) tex.dispose();
    this.bakedFaces.clear();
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
      const eye = new THREE.MeshPhysicalMaterial({
        name: mat.name,
        map: mat.map ?? null,
        color: 0xffffff,
        roughness: 0.18,
        metalness: 0,
        clearcoat: 0.72,
        clearcoatRoughness: 0.08,
        ior: 1.38,
        transparent: false,
        side: THREE.FrontSide,
        envMapIntensity: 0.28,
        emissive: new THREE.Color(0x000000),
        emissiveIntensity: 0,
      });
      eye.userData.eyeMap = true;
      if (eye.map) {
        eye.map.colorSpace = THREE.SRGBColorSpace;
        eye.map.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
        eye.map.flipY = false;
        // The iris occupies a tiny UV island; mipmaps average it into blank sclera.
        eye.map.generateMipmaps = false;
        eye.map.minFilter = THREE.LinearFilter;
        eye.map.magFilter = THREE.LinearFilter;
        eye.map.needsUpdate = true;
      }
      return eye;
    }
    return mat;
  }

  private alignEyeIrises(root: THREE.Object3D): void {
    root.traverse((obj) => {
      const mesh = obj as THREE.SkinnedMesh;
      if (mesh.isMesh && mesh.userData?.eyeBall) this.splitEyeShell(mesh);
    });
  }

  /**
   * The cornea shell sits in front of the eyeball and samples a blank UV island.
   * Split it off, restore the authored irises on the eyeball, and leave the cornea
   * as a clear wet layer with a specular highlight.
   */
  private splitEyeShell(mesh: THREE.SkinnedMesh): void {
    if (!mesh.isMesh || mesh.userData.eyeSplit) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const eye = mats.find((mat) => mat.userData?.eyeMap) as THREE.MeshPhysicalMaterial | undefined;
    if (!eye) return;
    const pixels = this.readTexturePixels(eye.map);
    if (!pixels) return;
    const restored = restoreEyeTexture(pixels.data, pixels.width, pixels.height);
    const canvas = document.createElement('canvas');
    canvas.width = pixels.width;
    canvas.height = pixels.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const imageData = ctx.createImageData(pixels.width, pixels.height);
    imageData.data.set(restored);
    ctx.putImageData(imageData, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    tex.flipY = false;
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;

    const geometry = mesh.geometry;
    const uv = geometry.getAttribute('uv');
    const index = geometry.getIndex();
    if (!uv || !index) return;
    const ball: number[] = [];
    const cornea: number[] = [];
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i);
      const b = index.getX(i + 1);
      const c = index.getX(i + 2);
      const shell =
        isCorneaUv(uv.getX(a), uv.getY(a)) &&
        isCorneaUv(uv.getX(b), uv.getY(b)) &&
        isCorneaUv(uv.getX(c), uv.getY(c));
      (shell ? cornea : ball).push(a, b, c);
    }
    if (ball.length < 3 || cornea.length < 3) return;

    const ballGeo = geometry.clone();
    ballGeo.setIndex(ball);
    const corneaGeo = geometry.clone();
    corneaGeo.setIndex(cornea);

    const ballMat = eye.clone();
    ballMat.map = tex;
    ballMat.transparent = false;
    ballMat.roughness = 0.28;
    ballMat.clearcoat = 0.22;
    ballMat.clearcoatRoughness = 0.12;
    ballMat.needsUpdate = true;

    const corneaMat = new THREE.MeshPhysicalMaterial({
      name: `${eye.name || mesh.name}_Cornea`,
      color: 0xffffff,
      transparent: true,
      opacity: 0.14,
      roughness: 0.04,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
      ior: 1.38,
      depthWrite: false,
      side: THREE.FrontSide,
      envMapIntensity: 0.8,
    });

    const parent = mesh.parent;
    if (!parent) return;
    const attach = (geo: THREE.BufferGeometry, mat: THREE.Material, order: number) => {
      const part = mesh.isSkinnedMesh
        ? new THREE.SkinnedMesh(geo, mat)
        : new THREE.Mesh(geo, mat);
      part.position.copy(mesh.position);
      part.quaternion.copy(mesh.quaternion);
      part.scale.copy(mesh.scale);
      part.castShadow = false;
      part.receiveShadow = false;
      part.renderOrder = order;
      part.frustumCulled = false;
      if (part instanceof THREE.SkinnedMesh && mesh.isSkinnedMesh) {
        part.bind(mesh.skeleton, mesh.bindMatrix);
        part.bindMode = mesh.bindMode;
      }
      parent.add(part);
      return part;
    };
    const ballMesh = attach(ballGeo, ballMat, 2);
    ballMesh.userData.eyeBall = true;
    attach(corneaGeo, corneaMat, 3);
    mesh.visible = false;
    mesh.userData.eyeSplit = true;
    if (isHoldem3DDebugEnabled()) {
      ballMesh.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(ballMesh);
      console.info(
        `[holdem3d] eye split ${mesh.name} ball=${ball.length / 3} cornea=${cornea.length / 3} skinned=${mesh.isSkinnedMesh} box=${box.min.y.toFixed(3)}..${box.max.y.toFixed(3)} vis=${ballMesh.visible}`
      );
      if (/Sophia/i.test(eye.name || mesh.name)) {
        (window as unknown as { __holdem3dEye?: string }).__holdem3dEye = canvas.toDataURL('image/png');
      }
    }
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

  /** The authored apron stops at y=-0.18, so a look-down still sees knees in the gap under the rail. */
  private addTableSkirt(): void {
    if (this.scene.getObjectByName('table_skirt')) return;
    const skirt = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1.01, 0.42, 72, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x4a2e1c, roughness: 0.58, metalness: 0.03 }),
    );
    skirt.name = 'table_skirt';
    // Stay inside the rail and below the authored apron so the seated camera
    // still sees the original table edge, while a look-down cannot see knees.
    skirt.scale.set(1.12, 1, 0.57);
    skirt.position.set(0, -0.42, 0);
    skirt.castShadow = true;
    skirt.receiveShadow = true;
    this.scene.add(skirt);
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
        const detail = buildFeltDetailMaps(this.quality);
        const mat = new THREE.MeshStandardMaterial({
          map: felt,
          bumpMap: bump,
          bumpScale: 0.01,
          normalMap: detail.normal,
          normalScale: new THREE.Vector2(0.55, 0.55),
          roughnessMap: detail.roughness,
          lightMap: lightmap,
          lightMapIntensity: 0.9,
          roughness: 0.92,
          metalness: 0,
          color: 0xffffff,
          envMapIntensity: 0.18,
        });
        mesh.material = mat;
        mesh.receiveShadow = true;
        const geo = mesh.geometry;
        if (geo && !geo.getAttribute('uv2') && geo.getAttribute('uv')) {
          geo.setAttribute('uv2', geo.getAttribute('uv'));
        }
        const wear = new THREE.Mesh(
          mesh.geometry,
          new THREE.MeshBasicMaterial({
            map: detail.wear,
            transparent: true,
            depthWrite: false,
            opacity: 0.22,
          })
        );
        wear.position.y = 0.0004;
        wear.renderOrder = 1;
        mesh.add(wear);
      }
      let chairNode: THREE.Object3D | null = obj;
      while (chairNode) {
        if (/^Chair_/i.test(chairNode.name)) {
          mesh.visible = false;
          break;
        }
        chairNode = chairNode.parent;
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
        const maps = buildLeatherMaps(this.quality);
        leather.envMapIntensity = 1.25;
        leather.roughness = 0.46;
        leather.metalness = 0.04;
        leather.normalMap = maps.normal;
        leather.normalScale = new THREE.Vector2(0.45, 0.45);
        leather.roughnessMap = maps.roughness;
        leather.needsUpdate = true;
        applyRimLight(leather, 0.12);
      }
    });
  }

  private capturePropTemplates(root: THREE.Object3D): void {
    root.traverse((obj) => {
      if (obj.name === 'Card_Template') this.cardTemplate = obj;
      if (obj.name === 'Card_Squeeze_Template') this.cardSqueezeTemplate = obj;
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
        actor.idle.paused = false;
        actor.idle.setLoop(THREE.LoopRepeat, Infinity);
        actor.idle.clampWhenFinished = false;
        if (!actor.idle.isRunning()) actor.idle.play();
        actor.idle.fadeIn(0.22);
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
    if (this.quality.bloom) {
      const bloom = new UnrealBloomPass(size, this.quality.bloomStrength, 0.28, 0.92);
      composer.addPass(bloom);
    }
    composer.addPass(new SMAAPass());
    composer.addPass(new OutputPass());
    this.lutTexture = buildTungstenLut(this.quality.tier === 'low' ? 8 : 16);
    const lutPass = new LUTPass({ lut: this.lutTexture, intensity: 0.72 });
    composer.addPass(lutPass);
    const grade = new ShaderPass(GRADE_SHADER);
    grade.uniforms.grain.value = this.quality.grain;
    grade.uniforms.vignette.value = this.quality.vignette;
    composer.addPass(grade);
    this.gradePass = grade;
    this.composer = composer;
  }

  private makeCard(card: Card | null, faceUp: boolean, squeezePeel = 0): CardView {
    const faceMat = new THREE.MeshStandardMaterial({
      map: this.atlas,
      roughness: 0.34,
      metalness: 0.02,
      envMapIntensity: 0.22,
    });
    const backMat = new THREE.MeshStandardMaterial({
      map: this.cardBack,
      roughness: 0.32,
      metalness: 0.02,
      envMapIntensity: 0.45,
    });
    if (card && this.atlas) {
      faceMat.map = this.bakedFace(card);
    }
    if (this.paperMaps) {
      faceMat.normalMap = this.paperMaps.normal;
      faceMat.roughnessMap = this.paperMaps.roughness;
      faceMat.normalScale = new THREE.Vector2(0.28, 0.28);
      backMat.normalMap = this.paperMaps.normal;
      backMat.roughnessMap = this.paperMaps.roughness;
      backMat.normalScale = new THREE.Vector2(0.22, 0.22);
    }
    applyRimLight(faceMat, 0.2);
    applyRimLight(backMat, 0.16);
    faceMat.roughness = 0.42;
    backMat.roughness = 0.4;
    faceMat.envMapIntensity = 0.22;
    faceMat.side = THREE.FrontSide;
    backMat.side = THREE.FrontSide;
    faceMat.polygonOffset = true;
    backMat.polygonOffset = true;
    faceMat.polygonOffsetFactor = -1;
    backMat.polygonOffsetFactor = -1;
    faceMat.polygonOffsetUnits = -1;
    backMat.polygonOffsetUnits = -1;
    faceMat.name = 'Mat_PlayerCard_Face';
    backMat.name = 'Mat_Card_Back';
    let mesh: THREE.Object3D;
    const scale = cardMeshScale();
    // The authored squeeze mesh stands the card up. Keep the flat template and
    // hinge the far edge in layoutCards so the corner lift stays under 45°.
    if (this.cardTemplate) {
      mesh = this.cardTemplate.clone(true);
      this.flattenCardMesh(mesh);
      this.applyCardMaterials(mesh, faceMat, backMat);
    } else {
      mesh = new THREE.Mesh(new THREE.BoxGeometry(0.0635, 0.0003, 0.0889), [backMat, backMat, faceMat, backMat, backMat, backMat]);
    }
    mesh.scale.set(scale.x, scale.y, scale.z);
    mesh.visible = true;
    this.scene.add(mesh);
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.034, 20),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.scale.set(1.05, 1.35, 1);
    shadow.renderOrder = 0;
    this.scene.add(shadow);
    return { mesh, shadow, faceMat, backMat, card, faceUp };
  }

  /** Drop the authored centre bow so a resting card lies flat on the felt. */
  private flattenCardMesh(mesh: THREE.Object3D): void {
    mesh.traverse((obj) => {
      const cardMesh = obj as THREE.Mesh;
      if (!cardMesh.isMesh) return;
      const geo = cardMesh.geometry.clone();
      const pos = geo.getAttribute('position');
      const face = /Face/i.test(cardMesh.name) || /Face/i.test((cardMesh.material as THREE.Material)?.name || '');
      const y = flattenedCardY(face);
      for (let i = 0; i < pos.count; i++) pos.setY(i, y);
      pos.needsUpdate = true;
      geo.computeVertexNormals();
      geo.computeBoundingSphere();
      geo.computeBoundingBox();
      cardMesh.geometry = geo;
    });
  }

  /**
   * Cut one card out of the full-resolution 52-card atlas. A dedicated texture
   * keeps the printed rank sharp and stops atlas mipmaps from bleeding neighbours.
   */
  private bakedFace(card: Card): THREE.CanvasTexture {
    const key = `${card.rank}${card.suit}`;
    const cached = this.bakedFaces.get(key);
    if (cached) return cached;
    const canvas = paintCardFace(card);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    this.bakedFaces.set(key, tex);
    return tex;
  }

  /** Flatten the authored squeeze bend toward the felt as peel falls. */
  private bendSqueezeCard(mesh: THREE.Object3D, peel: number): void {
    mesh.traverse((obj) => {
      const cardMesh = obj as THREE.Mesh;
      if (!cardMesh.isMesh) return;
      const geo = cardMesh.geometry.clone();
      const pos = geo.getAttribute('position');
      const face = /Face/i.test(cardMesh.name) || /Face/i.test((cardMesh.material as THREE.Material)?.name || '');
      const restY = face ? -0.00015 : 0.00045;
      for (let i = 0; i < pos.count; i++) {
        pos.setY(i, squeezeBendY(pos.getY(i), restY, peel));
      }
      pos.needsUpdate = true;
      geo.computeVertexNormals();
      geo.computeBoundingSphere();
      geo.computeBoundingBox();
      cardMesh.geometry = geo;
    });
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

  private presentCard(view: CardView, scale: number, tiltRad: number): void {
    const base = cardMeshScale();
    view.mesh.scale.set(base.x * scale, base.y, base.z * scale);
    if (view.faceUp) view.mesh.rotation.x = cardRestRotationX(true) + tiltRad;
    view.mesh.position.y += Math.sin(Math.abs(tiltRad)) * 0.03 * scale;
  }

  private placeCard(view: CardView, pos: THREE.Vector3, faceUp: boolean, yaw = 0): void {
    view.mesh.position.copy(pos);
    view.mesh.rotation.set(cardRestRotationX(faceUp), yaw, 0);
    const base = cardMeshScale();
    view.mesh.scale.set(base.x, base.y, base.z);
    view.shadow.position.set(pos.x, HOLDEM3D_CARD_SHADOW_Y, pos.z);
    view.shadow.visible = this.quality.contactShadows;
    view.faceUp = faceUp;
    this.applyCardMaterials(view.mesh, view.faceMat, view.backMat);
  }

  private clearCards(): void {
    const sliding = new Set(this.muckSlides.flatMap((slide) => slide.views));
    const kept: CardView[] = [];
    for (const c of this.cards) {
      if (sliding.has(c)) {
        kept.push(c);
        continue;
      }
      this.scene.remove(c.mesh);
      this.scene.remove(c.shadow);
    }
    this.cards = kept;
  }

  private startMuckSlide(visual: number): void {
    if (this.muckSettled.has(visual) || this.muckSlides.some((slide) => slide.visual === visual)) return;
    const views: CardView[] = [];
    const from: Array<{ x: number; y: number; z: number; yaw: number; peel: number }> = [];
    const to: Array<{ x: number; y: number; z: number; yaw: number; peel: number }> = [];
    const existing = this.cards.filter((view) => view.holeVisual === visual && view.muckVisual === undefined);
    for (let i = 0; i < 2; i++) {
      const startPose = visual === 0 ? heroHolePose(i === 0 ? 0 : 1) : opponentHolePose(visual, i === 0 ? 0 : 1);
      const view = existing[i] ?? this.makeCard(null, false);
      view.muckVisual = visual;
      view.holeVisual = visual;
      const start = {
        x: view.mesh.position.x || startPose.x,
        y: HOLDEM3D_CARD_REST_Y,
        z: view.mesh.position.z || startPose.z,
        yaw: view.mesh.rotation.y || startPose.yaw,
        peel: 0,
      };
      if (!existing[i]) {
        start.x = startPose.x;
        start.z = startPose.z;
        start.yaw = startPose.yaw;
        this.cards.push(view);
      }
      const dest = muckPose(visual * 2 + i);
      this.placeCard(view, new THREE.Vector3(start.x, HOLDEM3D_CARD_REST_Y, start.z), false, start.yaw);
      views.push(view);
      from.push(start);
      to.push(dest);
    }
    this.muckSlides.push({ visual, views, from, to, t0: this.slideMs });
  }

  private beginFoldMucks(snapshot: TableSnapshot, prev: TableSnapshot | null): void {
    if (!prev) return;
    snapshot.seats.forEach((seat, serverSeat) => {
      if (!seat?.folded) return;
      const before = prev.seats[serverSeat];
      if (before?.folded) return;
      const visual = mapServerSeatToVisual(serverSeat, snapshot.youSeatIndex, snapshot.seats.length);
      if (visual < 0 || visual > 4) return;
      this.startMuckSlide(visual);
    });
  }

  private beginStreetGather(snapshot: TableSnapshot, prev: TableSnapshot): void {
    if (this.streetGather) return;
    const bets: Array<{ amount: number; x: number; z: number }> = [];
    prev.seats.forEach((seat, serverSeat) => {
      if (!seat || seat.betThisRound <= 0) return;
      const visual = mapServerSeatToVisual(serverSeat, prev.youSeatIndex, prev.seats.length);
      if (visual > 4) return;
      const [x, , z] = this.characterLayer.anchor(visual).chips;
      bets.push({ amount: seat.betThisRound, x, z });
    });
    if (bets.length === 0) return;
    this.streetGather = { t0: this.slideMs, bets };
    pokerSound.playChipSweep();
  }

  private maybeStartPotAward(snapshot: TableSnapshot): void {
    if (snapshot.street !== 'SHOWDOWN' || this.potAward) return;
    // Opponent cards flip as soon as the street is SHOWDOWN. Waiting for the
    // hero reveal click left the pot frozen in the center after the cards showed.
    if (this.dealing || this.pendingBoard) return;
    this.characterLayer.play(-1, 'push_pot');
    let winnerVisual = 0;
    snapshot.seats.forEach((seat, idx) => {
      if (!seat) return;
      const visual = mapServerSeatToVisual(idx, snapshot.youSeatIndex, snapshot.seats.length);
      if (seat.isWinner) winnerVisual = visual;
      if (visual === 0) return;
      this.characterLayer.play(visual, seat.isWinner ? 'win' : 'lose');
    });
    const dest = winnerVisual === 0
      ? { x: PLATE_ANCHORS.myChips[0], z: PLATE_ANCHORS.myChips[2] }
      : { x: chipBetAnchor(winnerVisual)[0], z: chipBetAnchor(winnerVisual)[2] };
    this.potAward = { t0: this.slideMs, toX: dest.x, toZ: dest.z, progress: 0 };
    pokerSound.playShowdownChime();
    pokerSound.playChipSweep();
  }

  private tickPotAward(): void {
    if (!this.potAward || !this.snapshot) return;
    const next = Math.min(1, (this.slideMs - this.potAward.t0) / POT_AWARD_MS);
    if (Math.abs(next - this.potAward.progress) < 0.001 && next < 1) return;
    this.potAward.progress = next;
    this.layoutChips(this.snapshot);
  }

  private tickStreetGather(): void {
    if (!this.streetGather || !this.snapshot) return;
    this.layoutChips(this.snapshot);
  }

  private tickMuckSlides(): void {
    if (this.muckSlides.length === 0) return;
    const now = this.slideMs;
    const finished: number[] = [];
    for (const slide of this.muckSlides) {
      const t = (now - slide.t0) / MUCK_SLIDE_MS;
      slide.views.forEach((view, i) => {
        const pose = muckSlidePose(slide.from[i], slide.to[i], t);
        this.placeCard(view, new THREE.Vector3(pose.x, HOLDEM3D_CARD_REST_Y, pose.z), false, pose.yaw);
      });
      if (t >= 1) finished.push(slide.visual);
    }
    if (finished.length === 0) return;
    for (const visual of finished) this.muckSettled.add(visual);
    this.muckSlides = this.muckSlides.filter((slide) => !this.muckSettled.has(slide.visual));
    if (this.snapshot && !this.dealing && !this.pendingBoard) this.layoutCards(this.snapshot);
  }

  private clearChips(): void {
    for (const c of this.chips) this.scene.remove(c);
    this.chips = [];
  }

  private spawnChipStack(amount: number, pos: THREE.Vector3): void {
    if (amount <= 0) return;
    const denom = amount >= 1000 ? 1000 : amount >= 500 ? 500 : amount >= 100 ? 100 : 25;
    const tmpl = this.chipTemplates.get(denom);
    const count = stackedChipCount(amount);
    for (let i = 0; i < count; i++) {
      const chip = tmpl ? tmpl.clone(true) : new THREE.Mesh(
        new THREE.CylinderGeometry(CHIP_DIAMETER_M / 2, CHIP_DIAMETER_M / 2, CHIP_STACK_STEP_M, 20),
        new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.4, roughness: 0.35 })
      );
      if (tmpl) chip.scale.multiplyScalar(CHIP_DISPLAY_SCALE);
      chip.position.set(pos.x, HOLDEM3D_TABLE_FELT_Y + i * CHIP_STACK_STEP_M, pos.z);
      chip.visible = true;
      chip.userData.stack = true;
      this.dressChip(chip);
      this.scene.add(chip);
      this.chips.push(chip);
    }
    if (this.quality.contactShadows) {
      const blob = new THREE.Mesh(
        new THREE.CircleGeometry(CHIP_DIAMETER_M * 0.62, 16),
        new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.34, depthWrite: false })
      );
      blob.rotation.x = -Math.PI / 2;
      blob.position.set(pos.x, HOLDEM3D_CARD_SHADOW_Y, pos.z);
      this.scene.add(blob);
      this.chips.push(blob);
    }
  }

  private dressChip(root: THREE.Object3D): void {
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const source = mesh.material as THREE.MeshStandardMaterial;
      const mat = source?.clone ? source.clone() : new THREE.MeshStandardMaterial({ color: 0xd4af37 });
      const edge = /side|edge|rim/i.test(mesh.name) || /side|edge/i.test(mat.name || '');
      mat.envMapIntensity = edge ? 0.7 : 1.35;
      mat.metalness = edge ? 0.08 : 0.22;
      mat.roughness = edge ? 0.48 : 0.22;
      if (this.chipMaps) {
        if (edge) {
          mat.normalMap = this.chipMaps.edgeNormal;
          mat.roughnessMap = this.chipMaps.edgeRoughness;
        } else {
          mat.roughnessMap = this.chipMaps.faceRoughness;
        }
      }
      applyRimLight(mat, edge ? 0.28 : 0.14);
      mesh.material = mat;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    });
  }

  private dressHandMaterial(mesh: THREE.Mesh): void {
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const named = `${mesh.name} ${mats.map((mat) => mat?.name || '').join(' ')}`;
    if (/sleeve|shirt|cloth|fabric|nail/i.test(named)) return;
    if (/watch|metal|gold|steel/i.test(named)) {
      for (const mat of mats) {
        const metal = mat as THREE.MeshStandardMaterial;
        metal.metalness = 0.86;
        metal.roughness = 0.22;
        metal.envMapIntensity = 1.4;
        metal.needsUpdate = true;
      }
      return;
    }
    const next = mats.map((mat) => {
      const src = mat as THREE.MeshStandardMaterial;
      const skin = new THREE.MeshPhysicalMaterial({
        name: src.name,
        map: src.map ?? null,
        color: src.color?.clone() ?? new THREE.Color(0xffffff),
        roughness: 0.48,
        metalness: 0,
        sheen: 0.55,
        sheenColor: new THREE.Color(0xffc2a8),
        sheenRoughness: 0.42,
        transmission: 0.08,
        thickness: 0.012,
        ior: 1.38,
        envMapIntensity: 0.35,
      });
      applySkinWrap(skin);
      return skin;
    });
    mesh.material = Array.isArray(mesh.material) ? next : next[0];
  }

  private castKey(seat: number): string | null {
    if (seat < 0) return 'dealer';
    if (seat === 0) return null;
    return this.actorKeyForVisual(seat);
  }

  private playSeatClip(seat: number, clip: string): void {
    const normalized = normalizeSeatClip(clip);
    if (seat === 0) {
      if (normalized === 'peek' || normalized === 'squeeze_peek') pokerSound.playCardSlideSqueeze(0.7);
      else if (normalized === 'chip_push') pokerSound.playChipBet(false, 0);
      else if (normalized === 'check') pokerSound.playCheck(0);
      else if (normalized === 'fold') pokerSound.playFoldMuck(0);
      return;
    }
    if (normalized === 'deal_left' || normalized === 'deal_right' || normalized === 'deal_center' || normalized === 'deal_board' || normalized === 'deal_player') {
      pokerSound.playCardDeal(0, seat <= 2 ? -0.25 : 0.25);
    }
  }

  private waitForRelease(clip: string, fallbackMs: number): Promise<void> {
    return new Promise((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        if (this.pendingRelease?.resolve === finish) this.pendingRelease = null;
        resolve();
      };
      this.pendingRelease = { clip, resolve: finish };
      window.setTimeout(finish, Math.min(Math.max(fallbackMs, 420), 900));
    });
  }

  private placeHeroHole(view: CardView, index: 0 | 1, squeezing: boolean, showFace: boolean): void {
    const pose = squeezing ? peekHolePose(index, this.peekProgress) : heroHolePose(index, this.idleBreathSec);
    const scale = cardMeshScale();
    if (squeezing) {
      // No hands cover the pair. The cards lift toward the camera and the
      // printed face turns up once the peel clears the felt.
      const bend = pose.peel;
      const faceUp = bend > 0.32 && Boolean(view.card);
      const hingePose = faceUp
        ? squeezeRevealPose(bend, pose.z, HOLDEM3D_TABLE_FELT_Y)
        : squeezeHingePose(bend, pose.z, HOLDEM3D_TABLE_FELT_Y);
      const lift = 2.05 + bend * 0.7;
      this.placeCard(view, new THREE.Vector3(pose.x, hingePose.y + pose.y + bend * 0.04, hingePose.z + bend * 0.02), faceUp, pose.yaw);
      view.mesh.rotation.x = hingePose.rotationX;
      view.mesh.scale.set(scale.x * lift, scale.y, scale.z * lift);
      return;
    }
    const faceUp = Boolean(view.card) && showFace;
    view.mesh.scale.set(scale.x, scale.y, scale.z);
    this.placeCard(view, new THREE.Vector3(pose.x, pose.y, pose.z), faceUp, pose.yaw);
    if (faceUp) this.presentCard(view, 1.55, THREE.MathUtils.degToRad(16));
    else this.presentCard(view, 1.48, 0);
  }

  private placeHeroPeek(snapshot: TableSnapshot): void {
    const hero = snapshot.youSeatIndex >= 0 ? snapshot.seats[snapshot.youSeatIndex] : null;
    if (!hero || hero.folded) return;
    for (const view of this.cards) {
      if (view.heroHole === undefined) continue;
      this.placeHeroHole(view, view.heroHole, true, false);
    }
  }

  private layoutCards(snapshot: TableSnapshot): void {
    // Resize and squeeze relayouts must not snap cards onto the felt mid-pitch.
    // A peek can still start while the last card is settling, and the fist has
    // to carry the hero pair on that same clock.
    if (this.dealing || this.pendingBoard) {
      snapshot.seats.forEach((seat, serverSeat) => {
        if (!seat?.folded) return;
        const visual = mapServerSeatToVisual(serverSeat, snapshot.youSeatIndex, snapshot.seats.length);
        if (visual >= 0 && visual <= 4) this.startMuckSlide(visual);
      });
      if (this.peekProgress > 0.02) this.placeHeroPeek(snapshot);
      return;
    }
    this.clearCards();
    const maxSeats = snapshot.seats.length;
    const you = snapshot.youSeatIndex;
    snapshot.communityCards.forEach((card, i) => {
      if (i >= this.dealtCommunity && this.dealing) return;
      const view = this.makeCard(card, true);
      const [x, y, z] = communityCardAnchor(i);
      this.placeCard(view, new THREE.Vector3(x, y, z), true, 0);
      this.presentCard(view, 1.45, THREE.MathUtils.degToRad(18));
      this.cards.push(view);
    });
    snapshot.seats.forEach((seat, serverSeat) => {
      if (!seat || seat.cardCount <= 0) return;
      const visual = mapServerSeatToVisual(serverSeat, you, maxSeats);
      if (visual > 4) return;
      const showFace =
        visual !== 0
          ? holeCardsFaceUp({
              visual,
              folded: seat.folded,
              street: snapshot.street,
              hasHoleCards: Boolean(seat.holeCards && seat.holeCards.length === 2),
            }) || Boolean(seat.revealedAtEnd && seat.holeCards)
          : holeCardsMayShowRank({
              revealed: this.holeRevealed || this.squeezeRevealed,
              peel: this.squeezePeel,
              street: snapshot.street,
              folded: seat.folded,
            });
      const cards = seat.holeCards && (showFace || visual === 0) ? seat.holeCards : [null, null];
      const count = Math.max(seat.cardCount, cards.length);
      if (seat.folded && visual >= 0) {
        // The slide owns these cards until they reach the tray. Snapping them
        // here made a fold look like the pair vanished.
        if (this.muckSlides.some((slide) => slide.visual === visual)) return;
        if (!this.muckSettled.has(visual)) {
          this.startMuckSlide(visual);
          return;
        }
        for (let i = 0; i < Math.min(2, count); i++) {
          const view = this.makeCard(null, false);
          const muck = muckPose(visual * 2 + i);
          this.placeCard(view, new THREE.Vector3(muck.x, muck.y, muck.z), false, muck.yaw);
          this.cards.push(view);
        }
        return;
      }
      for (let i = 0; i < Math.min(2, count); i++) {
        const card =
          seat.holeCards && (showFace || visual === 0) ? seat.holeCards[i] ?? null : null;
        // The hand clip owns the squeeze. Drag distance only decides whether the
        // peek completes; it must not slide or flip the cards ahead of the fist.
        const clipPeel = this.peekProgress;
        const squeezingPreview =
          visual === 0 &&
          !seat.folded &&
          snapshot.street !== 'WAITING' &&
          snapshot.street !== 'SHOWDOWN' &&
          this.peekProgress > 0.02 &&
          !(this.squeezeRevealed || this.holeRevealed);
        const view = this.makeCard(
          card,
          Boolean(card) && (showFace || (squeezingPreview && peekBend(clipPeel) > 0.45)),
          squeezingPreview ? peekBend(clipPeel) : 0
        );
        view.holeVisual = visual;
        if (visual === 0 && !seat.folded && snapshot.street !== 'WAITING') {
          view.heroHole = i === 0 ? 0 : 1;
          view.settled = true;
          this.placeHeroHole(view, i === 0 ? 0 : 1, squeezingPreview, showFace);
        } else {
          const pose = opponentHolePose(visual, i === 0 ? 0 : 1);
          const faceUp = showFace && Boolean(seat.holeCards?.[i]);
          this.placeCard(view, new THREE.Vector3(pose.x, pose.y, pose.z), faceUp, pose.yaw);
          if (faceUp) this.presentCard(view, 1.4, THREE.MathUtils.degToRad(18));
        }
        if (seat.folded) {
          const muck = muckPose(i);
          this.placeCard(view, new THREE.Vector3(muck.x, muck.y, muck.z), false, muck.yaw);
        }
        this.cards.push(view);
      }
    });
    for (let i = 0; i < this.burnCount; i++) {
      const view = this.makeCard(null, false);
      view.burn = true;
      if (snapshot.street === 'SHOWDOWN') {
        const muck = muckPose(8 + i);
        this.placeCard(view, new THREE.Vector3(muck.x, muck.y, muck.z), false, muck.yaw);
      } else {
        const [x, , z] = PLATE_ANCHORS.burn;
        this.placeCard(view, new THREE.Vector3(x - i * 0.012, HOLDEM3D_CARD_REST_Y, z + i * 0.008), false, 0.2);
      }
      this.cards.push(view);
    }
  }

  private layoutChips(snapshot: TableSnapshot): void {
    this.clearChips();
    const maxSeats = snapshot.seats.length;
    snapshot.seats.forEach((seat, serverSeat) => {
      if (!seat) return;
      const visual = mapServerSeatToVisual(serverSeat, snapshot.youSeatIndex, maxSeats);
      if (visual > 4) return;
      const pushing = visual === 0 && this.chipPushProgress >= 0;
      const bet = pushing
        ? Math.max(seat.betThisRound, this.chipPushAmount, snapshot.settings.bigBlind)
        : seat.betThisRound;
      const gatheringSeat = Boolean(this.streetGather);
      if (bet > 0 && !gatheringSeat) {
        if (pushing) {
          const push = chipPushPose(this.chipPushProgress);
          this.spawnChipStack(bet, new THREE.Vector3(push.x, HOLDEM3D_TABLE_FELT_Y, push.z));
        } else {
          const [x, y, z] = this.characterLayer.anchor(visual).chips;
          this.spawnChipStack(bet, new THREE.Vector3(x, y, z));
        }
      }
    });
    let gatheringAmount = 0;
    if (this.streetGather) {
      const t = Math.min(1, (this.slideMs - this.streetGather.t0) / STREET_BET_MS);
      const pot = PLATE_ANCHORS.pot;
      gatheringAmount = this.streetGather.bets.reduce((sum, bet) => sum + bet.amount, 0);
      for (const bet of this.streetGather.bets) {
        const pose = streetBetPose({ x: bet.x, z: bet.z }, { x: pot[0], z: pot[2] }, t);
        this.spawnChipStack(bet.amount, new THREE.Vector3(pose.x, HOLDEM3D_TABLE_FELT_Y, pose.z));
      }
      if (t >= 1) {
        this.streetGather = null;
        gatheringAmount = 0;
      }
    }
    const potAmount = Math.max(0, snapshot.totalPot - gatheringAmount);
    if (potAmount > 0) {
      const pot = PLATE_ANCHORS.pot;
      const award = this.potAward;
      const dest = award
        ? potAwardPose({ x: pot[0], z: pot[2] }, { x: award.toX, z: award.toZ }, award.progress)
        : { x: pot[0], z: pot[2] };
      for (const stack of potStackLayout(potAmount)) {
        this.spawnChipStack(
          stack.amount,
          new THREE.Vector3(dest.x + stack.dx, HOLDEM3D_TABLE_FELT_Y, dest.z + stack.dz),
        );
      }
    }
    if (this.buttonTemplate) {
      if (this.buttonMesh) this.scene.remove(this.buttonMesh);
      const dealerSeat = snapshot.seats.findIndex((s) => s?.isDealer);
      if (dealerSeat >= 0) {
        const visual = mapServerSeatToVisual(dealerSeat, snapshot.youSeatIndex, maxSeats);
        this.buttonMesh = this.buttonTemplate.clone(true);
        this.buttonMesh.position.set(PLATE_ANCHORS.button[0], HOLDEM3D_TABLE_FELT_Y, PLATE_ANCHORS.button[2]);
        this.buttonMesh.visible = true;
        this.dressChip(this.buttonMesh);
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
    if (!prev || snapshot.handNumber !== prev.handNumber) {
      this.squeezePeel = 0;
      this.squeezeRevealed = false;
      this.dealtKeys.clear();
      this.dealtCommunity = 0;
      this.muckSlides = [];
      this.muckSettled.clear();
      this.potAward = null;
      this.enqueueDeal(snapshot);
    } else if (snapshot.communityCards.length > prev.communityCards.length) {
      this.pendingBoard = {
        from: this.pendingBoard?.from ?? prev.communityCards.length,
        to: snapshot.communityCards.length,
      };
      if (!this.dealing) void this.flushBoardDeal();
    }

    this.beginFoldMucks(snapshot, prev);
    const streetChanged = Boolean(prev && snapshot.street !== prev.street && snapshot.street !== 'SHOWDOWN');
    const betsCleared = Boolean(
      prev &&
        prev.seats.some((seat) => seat && seat.betThisRound > 0) &&
        snapshot.seats.every((seat) => !seat || seat.betThisRound <= 0) &&
        snapshot.totalPot >= prev.totalPot,
    );
    if (prev && (streetChanged || betsCleared)) this.beginStreetGather(snapshot, prev);

    const handChanged = !prev || snapshot.handNumber !== prev.handNumber;
    for (const reaction of seatReactions({
      dealing: this.dealing,
      handChanged,
      youSeatIndex: snapshot.youSeatIndex,
      previous: (prev?.seats ?? []).map((seat) =>
        seat ? { lastAction: seat.lastAction, lastActionAmount: seat.lastActionAmount } : null
      ),
      next: snapshot.seats.map((seat) =>
        seat ? { lastAction: seat.lastAction, lastActionAmount: seat.lastActionAmount } : null
      ),
    })) {
      this.characterLayer.play(reaction.visual, reaction.clip);
    }

    const hero = snapshot.youSeatIndex >= 0 ? snapshot.seats[snapshot.youSeatIndex] : null;
    if (hero?.lastAction && !handChanged) {
      const key = `${snapshot.handNumber}:${hero.lastAction}:${hero.lastActionAmount}`;
      if (key !== this.heroActionKey) {
        this.heroActionKey = key;
        if (hero.lastAction === 'CHECK') this.characterLayer.play(0, 'check');
        if (hero.lastAction === 'FOLD') this.characterLayer.play(0, 'fold');
      }
    }

    if (snapshot.street === 'SHOWDOWN' && (!prev || prev.street !== 'SHOWDOWN' || prev.handNumber !== snapshot.handNumber)) {
      this.squeezePeel = 0;
      this.squeezeDragging = false;
      this.squeezeSpringing = false;
    }
    this.maybeStartPotAward(snapshot);

    if (!this.dealing && !this.pendingBoard) {
      this.layoutCards(snapshot);
    }
    // Blinds and the pot are already on the table while the dealer is still pitching.
    this.layoutChips(snapshot);
  }

  private enqueueDeal(snapshot: TableSnapshot): void {
    this.dealGen += 1;
    this.dealQueue = [];
    this.pendingBoard = null;
    this.pendingRelease?.resolve();
    this.pendingRelease = null;
    this.dealing = true;
    this.burnCount = 0;
    this.clearCards();
    const order: number[] = [];
    snapshot.seats.forEach((seat, idx) => {
      if (seat && seat.cardCount > 0) order.push(idx);
    });
    for (let round = 0; round < 2; round++) {
      for (const serverSeat of order) {
        const visual = mapServerSeatToVisual(serverSeat, snapshot.youSeatIndex, snapshot.seats.length);
        this.dealQueue.push(() => {
          void this.dealOneHoleCard(visual, round);
        });
      }
    }
    this.pumpDeal();
  }

  private pumpDeal(): void {
    const next = this.dealQueue.shift();
    if (!next) {
      this.dealing = false;
      if (this.pendingBoard) {
        void this.flushBoardDeal();
        return;
      }
      if (this.snapshot) {
        this.layoutCards(this.snapshot);
        this.layoutChips(this.snapshot);
      }
      this.markVisualIdle();
      return;
    }
    next();
  }

  private async dealOneHoleCard(visual: number, round: number): Promise<void> {
    const gen = this.dealGen;
    if (this.disposed || gen !== this.dealGen) return;
    this.noteSpawn('deal_shoe', DEALER_SHOE);
    pokerSound.playCardDeal(round, visual === 1 || visual === 2 ? -0.4 : visual === 0 ? 0 : 0.4);
    this.flyCardToSeat(visual, round, DEALER_SHOE);
    // Count only unheld time so a QA freeze cannot start the next pitch mid-flight.
    await this.waitUnheld(this.flightMs(220));
    if (this.disposed || gen !== this.dealGen) return;
    void this.advanceDeal(gen);
  }

  private async advanceDeal(gen: number): Promise<void> {
    await this.waitWhileFlightHeld();
    if (this.disposed || gen !== this.dealGen) return;
    this.pumpDeal();
  }

  private async waitWhileFlightHeld(): Promise<void> {
    while (this.flightClock().held && !this.disposed) {
      await new Promise((resolve) => window.setTimeout(resolve, 32));
    }
  }

  /** Wall time that ignores intervals while the QA flight clock is frozen. */
  private async waitUnheld(ms: number): Promise<void> {
    let left = ms;
    let last = performance.now();
    while (left > 0 && !this.disposed) {
      await new Promise((resolve) => window.setTimeout(resolve, 16));
      const now = performance.now();
      if (!this.flightClock().held) left -= now - last;
      last = now;
    }
  }

  private pendingBoard: { from: number; to: number } | null = null;

  private async flushBoardDeal(): Promise<void> {
    const pending = this.pendingBoard;
    if (!pending || this.dealing) return;
    this.pendingBoard = null;
    await this.dealBoardCards(pending.from, pending.to);
  }

  private async dealBoardCards(from: number, to: number): Promise<void> {
    const gen = this.dealGen;
    this.dealing = true;
    if (this.disposed || gen !== this.dealGen) return;
    this.noteSpawn('burn', DEALER_SHOE);
    this.flyBurnCard(DEALER_SHOE);
    await this.waitUnheld(this.flightMs(180));
    for (let index = from; index < to; index++) {
      if (gen !== this.dealGen) return;
      await this.waitWhileFlightHeld();
      if (this.disposed || gen !== this.dealGen) return;
      this.noteSpawn('deal_board', DEALER_SHOE);
      pokerSound.playCardDeal(index, 0);
      this.flyBoardCard(index, DEALER_SHOE);
      this.dealtCommunity = index + 1;
      await this.waitUnheld(this.flightMs(200));
    }
    if (gen !== this.dealGen) return;
    this.dealing = false;
    if (this.pendingBoard) {
      void this.flushBoardDeal();
      return;
    }
    if (this.snapshot) {
      this.layoutCards(this.snapshot);
      this.layoutChips(this.snapshot);
    }
    this.markVisualIdle();
  }

  private flyBurnCard(startPoint: [number, number, number]): void {
    const view = this.makeCard(null, false);
    view.burn = true;
    this.burnCount += 1;
    this.cards.push(view);
    const start = new THREE.Vector3(startPoint[0], 0.02, startPoint[2]);
    view.mesh.position.copy(start);
    view.shadow.position.set(start.x, HOLDEM3D_CARD_SHADOW_Y, start.z);
    const path = [
      start,
      new THREE.Vector3(PLATE_ANCHORS.burn[0], HOLDEM3D_CARD_REST_Y, PLATE_ANCHORS.burn[2]),
    ];
    this.animatePath(view, path, this.flightMs(220));
  }

  private flyBoardCard(index: number, startPoint: [number, number, number]): void {
    const view = this.makeCard(null, false);
    this.cards.push(view);
    const start = new THREE.Vector3(startPoint[0], 0.012, startPoint[2]);
    view.mesh.position.copy(start);
    view.shadow.position.set(start.x, HOLDEM3D_CARD_SHADOW_Y, start.z);
    const [x, y, z] = communityCardAnchor(index);
    const target = new THREE.Vector3(x, y, z);
    this.animatePath(view, [start, target], this.flightMs(240));
  }

  /** QA release proofs stretch the pitch so a slow headless frame can catch mid-flight. */
  private flightMs(ms: number): number {
    const proof = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('qaRelease') === '1';
    return proof ? ms * 3 : ms;
  }

  private flightClock(): { held: boolean; now: number } {
    const qa = window as unknown as { __holdem3dQa?: { holdFlight?: boolean } };
    return { held: Boolean(qa.__holdem3dQa?.holdFlight), now: performance.now() };
  }

  private animatePath(view: CardView, path: THREE.Vector3[], dur: number): void {
    const t0 = performance.now();
    let heldMs = 0;
    let holdStarted = 0;
    const tick = () => {
      const clock = this.flightClock();
      if (clock.held) {
        if (!holdStarted) holdStarted = clock.now;
        // Freeze wherever the card is. Snapping back to the release point hid mid-flight proof.
        view.shadow.position.set(view.mesh.position.x, HOLDEM3D_CARD_SHADOW_Y, view.mesh.position.z);
        if (!this.disposed) requestAnimationFrame(tick);
        return;
      }
      if (holdStarted) {
        heldMs += clock.now - holdStarted;
        holdStarted = 0;
      }
      const t = Math.min(1, (clock.now - t0 - heldMs) / dur);
      const scaled = t * (path.length - 1);
      const i = Math.min(path.length - 2, Math.floor(scaled));
      const local = scaled - i;
      view.mesh.position.lerpVectors(path[i], path[i + 1], local);
      view.mesh.position.y += Math.sin(t * Math.PI) * 0.02;
      view.shadow.position.set(view.mesh.position.x, HOLDEM3D_CARD_SHADOW_Y, view.mesh.position.z);
      if (t < 1 && !this.disposed) requestAnimationFrame(tick);
    };
    tick();
  }

  private noteSpawn(clip: string, point: [number, number, number]): void {
    const qa = window as unknown as {
      __holdem3dQa?: { spawns: Array<{ clip: string; x: number; y: number; z: number; at: number }> };
    };
    qa.__holdem3dQa ??= { spawns: [] };
    qa.__holdem3dQa.spawns ??= [];
    qa.__holdem3dQa.spawns.push({ clip, x: point[0], y: 0.012, z: point[2], at: performance.now() });
  }

  private flyCardToSeat(visual: number, round: number, startPoint: [number, number, number]): void {
    const view = this.makeCard(null, false);
    view.mesh.rotation.set(cardRestRotationX(false), 0, 0);
    if (visual === 0) view.heroHole = round === 0 ? 0 : 1;
    this.cards.push(view);
    const start = new THREE.Vector3(startPoint[0], 0.012, startPoint[2]);
    const end =
      visual === 0
        ? new THREE.Vector3(...localHoleCardAnchor(round === 0 ? 0 : 1))
        : (() => {
            const pose = opponentHolePose(visual, round === 0 ? 0 : 1);
            return new THREE.Vector3(pose.x, pose.y, pose.z);
          })();
    this.animateFlight(view, start, end, this.flightMs(280));
  }

  private animateFlight(view: CardView, start: THREE.Vector3, end: THREE.Vector3, dur: number): void {
    view.mesh.position.copy(start);
    const t0 = performance.now();
    let heldMs = 0;
    let holdStarted = 0;
    const tick = () => {
      const clock = this.flightClock();
      if (clock.held) {
        if (!holdStarted) holdStarted = clock.now;
        // Freeze wherever the card is. Snapping back to the release point hid mid-flight proof.
        view.shadow.position.set(view.mesh.position.x, HOLDEM3D_CARD_SHADOW_Y, view.mesh.position.z);
        if (!this.disposed) requestAnimationFrame(tick);
        return;
      }
      if (holdStarted) {
        heldMs += clock.now - holdStarted;
        holdStarted = 0;
      }
      // A peek that starts while the hole cards are still landing owns those
      // two cards. Letting the flight finish would pull them out from under the fist.
      if (this.peekProgress > 0.02 && view.heroHole !== undefined) return;
      const t = Math.min(1, (clock.now - t0 - heldMs) / dur);
      const e = easeInOut(t);
      view.mesh.position.lerpVectors(start, end, e);
      view.mesh.position.y += Math.sin(e * Math.PI) * 0.03;
      view.shadow.position.set(view.mesh.position.x, HOLDEM3D_CARD_SHADOW_Y, view.mesh.position.z);
      if (t < 1 && !this.disposed) {
        requestAnimationFrame(tick);
        return;
      }
      view.settled = true;
      // Land on the current breath pose. The pitch target is the rest seat, and
      // the index may already be sweeping when the card arrives.
      if (view.heroHole !== undefined && this.peekProgress <= 0.02) {
        const pose = heroHolePose(view.heroHole, this.idleBreathSec);
        this.placeCard(view, new THREE.Vector3(pose.x, pose.y, pose.z), view.faceUp, pose.yaw);
      }
    };
    tick();
  }

  /**
   * The dealer keeps pitching after the hero cards are down. A full relayout
   * would snap cards that are still in the air, so breath only moves the pair
   * that has already landed.
   */
  private syncHeroBreath(): void {
    if (!this.snapshot) return;
    if (!this.dealing && !this.pendingBoard) {
      this.layoutCards(this.snapshot);
      return;
    }
    if (this.peekProgress > 0.02) return;
    for (const view of this.cards) {
      if (view.heroHole === undefined || !view.settled) continue;
      this.placeHeroHole(view, view.heroHole, false, view.faceUp);
    }
  }

  private bindPointer(): void {
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerup', this.onPointerUp);
    this.canvas.addEventListener('pointercancel', this.onPointerUp);
    this.canvas.addEventListener('mouseup', this.onPointerUp);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('mouseup', this.onPointerUp);
  }

  private unbindPointer(): void {
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointercancel', this.onPointerUp);
    this.canvas.removeEventListener('mouseup', this.onPointerUp);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('mouseup', this.onPointerUp);
  }

  private onPointerDown = (e: PointerEvent) => {
    const rect = this.canvas.getBoundingClientRect();
    const y = e.clientY - rect.top;
    const portrait = window.innerHeight > window.innerWidth;
    // Portrait cover-crop keeps the hero cards in the lower band. A drag that
    // starts above them pans the table so the side seats can be brought in.
    const nearHole = portrait ? e.clientY > window.innerHeight * 0.62 : y > rect.height * 0.48;
    if (nearHole && this.snapshot && this.snapshot.youSeatIndex >= 0 && !this.holeRevealed && this.snapshot.street !== 'WAITING') {
      this.squeezeDragging = true;
      this.squeezeSpringing = false;
      this.hoverPeek = false;
      this.squeezeStartX = e.clientX;
      this.squeezeStartY = e.clientY;
      this.characterLayer.play(0, 'squeeze_peek');
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch {
        // Pointer capture is optional in some headless environments.
      }
      return;
    }
    if (window.innerHeight > window.innerWidth) {
      this.panDrag = true;
      this.panStartX = e.clientX;
      this.panStartYaw = getPlatePanX();
      this.panHoldUntil = performance.now() + 4000;
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.squeezeDragging) {
      const dx = e.clientX - this.squeezeStartX;
      const dyUp = this.squeezeStartY - e.clientY;
      this.squeezePeel = computeSlidePeel(dx, dyUp, 90);
      this.peekProgress = Math.max(this.peekProgress, this.squeezePeel);
      if (this.snapshot) this.layoutCards(this.snapshot);
      return;
    }
    this.pointerX = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    this.pointerY = -((e.clientY / Math.max(1, window.innerHeight)) * 2 - 1);
    const rect = this.canvas.getBoundingClientRect();
    const portrait = window.innerHeight > window.innerWidth;
    const overHole = portrait ? e.clientY > window.innerHeight * 0.62 : e.clientY - rect.top > rect.height * 0.5;
    const canPeek = Boolean(
      this.snapshot &&
        this.snapshot.youSeatIndex >= 0 &&
        !this.holeRevealed &&
        this.snapshot.street !== 'WAITING' &&
        this.snapshot.street !== 'SHOWDOWN',
    );
    if (canPeek && overHole && !this.squeezeDragging) {
      if (!this.hoverPeek) pokerSound.playCardSlideSqueeze(0.45);
      this.hoverPeek = true;
    } else if (!this.squeezeDragging) {
      this.hoverPeek = false;
    }
    if (this.panDrag) {
      const dx = e.clientX - this.panStartX;
      if (window.innerHeight > window.innerWidth) {
        setPlatePanX(clampPlatePan(window.innerWidth, window.innerHeight, this.panStartYaw + dx));
        this.resize();
        window.dispatchEvent(new Event('holdem3d-plate-pan'));
      } else {
        this.panYaw = THREE.MathUtils.clamp(this.panStartYaw + dx * 0.0035, -0.45, 0.45);
      }
    }
  };

  private onPointerUp = (e: PointerEvent | MouseEvent) => {
    if (this.squeezeDragging) {
      this.squeezeDragging = false;
      const moved = Math.hypot(e.clientX - this.squeezeStartX, e.clientY - this.squeezeStartY);
      if (moved < 10 || resolveSqueezeRelease(this.squeezePeel) === 'open') {
        this.squeezePeel = 1;
        this.squeezeSpringing = false;
        // Reveal after the fist has covered the pair and lifted the corner.
        this.peekRevealPending = true;
      } else {
        this.squeezeSpringing = true;
        this.peekRevealPending = false;
      }
      this.lookTarget.copy(SEATED_LOOK);
      if (this.snapshot) this.layoutCards(this.snapshot);
    }
    this.panDrag = false;
  };

  private finishPeekReveal(): void {
    this.peekRevealPending = false;
    this.squeezeRevealed = true;
    this.holeRevealed = true;
    this.canvas.dispatchEvent(new CustomEvent('holdem3d-reveal'));
  }

  /** Finish a completed peek. Bets sit on the felt without a hand push. */
  private syncHandClips(): void {
    this.canvas.style.zIndex = '2';
    this.chipPushProgress = -1;
    if (this.peekProgress >= 0.99 && this.peekRevealPending && !this.squeezeDragging) {
      this.peekProgress = 0;
      this.hoverPeek = false;
      this.finishPeekReveal();
      if (this.snapshot) this.layoutCards(this.snapshot);
    }
  }

  /** Portrait is narrow. Ease the seated camera toward whoever is acting. */
  private updatePortraitPan(dt: number): void {
    if (typeof window === 'undefined' || window.innerHeight <= window.innerWidth) {
      this.portraitLookX += (0 - this.portraitLookX) * Math.min(1, dt * 2.4);
      return;
    }
    if (this.panDrag || performance.now() < this.panHoldUntil) return;
    let target = 0;
    if (this.snapshot) {
      const acting = this.snapshot.seats.findIndex((seat) => seat?.isTurn);
      if (acting >= 0) {
        const visual = mapServerSeatToVisual(acting, this.snapshot.youSeatIndex, this.snapshot.seats.length);
        if (visual === 1) target = -0.16;
        else if (visual === 2) target = -0.08;
        else if (visual === 3) target = 0.08;
        else if (visual === 4) target = 0.16;
      }
    }
    this.portraitLookX += (target - this.portraitLookX) * Math.min(1, dt * 2.4);
  }

  private portraitPanTarget(): number {
    if (!this.snapshot) return 0;
    const acting = this.snapshot.seats.findIndex((seat) => seat?.isTurn);
    if (acting < 0) return 0;
    const visual = mapServerSeatToVisual(acting, this.snapshot.youSeatIndex, this.snapshot.seats.length);
    if (visual <= 0 || visual > 4) return 0;
    const face = SEAT_MASKS.find((mask) => mask.visualIndex === visual)?.face[0] ?? 640;
    return panToCenterPlateX(face, window.innerWidth, window.innerHeight);
  }

  private updateCamera(dt: number): void {
    if (this.sitting && this.sitT < 1) {
      this.sitT = Math.min(1, this.sitT + dt / 1.55);
      if (this.sitT >= 1) this.sitting = false;
    }
    const now = this.clock.elapsedTime;
    const sit = easeInOut(this.sitT);
    const breath = Math.sin(now * 1.35) * 0.008;
    const from = new THREE.Vector3(0, 1.7, 2.8);
    const portrait = window.innerHeight > window.innerWidth;
    const seatedPose = seatedCameraPose(window.innerWidth, window.innerHeight);
    const seated = new THREE.Vector3(seatedPose.x, seatedPose.y, seatedPose.z);
    this.camera.position.lerpVectors(from, seated, sit);
    const peeking = this.peekProgress > 0.02 || this.squeezeDragging;
    if (peeking) {
      const peekAmt = Math.min(1, Math.max(this.peekProgress, this.squeezePeel));
      const peekPose = peekCameraPose(window.innerWidth, window.innerHeight);
      this.camera.position.lerp(new THREE.Vector3(peekPose.x, peekPose.y, peekPose.z), peekAmt * 0.35);
    }
    this.camera.position.y += breath;
    this.camera.position.x += this.pointerX * 0.035 + (portrait ? this.portraitLookX : 0);
    this.camera.position.y += this.pointerY * 0.02;

    if (this.floorView) {
      this.floorT = Math.min(1, this.floorT + dt / 2.2);
      const u = easeInOut(this.floorT);
      this.camera.position.lerpVectors(INTRO_POS, FLOOR_POS, u);
      this.camera.position.x += this.pointerX * 0.04;
      this.camera.position.y += this.pointerY * 0.02;
      this.lookTarget.lerp(FLOOR_LOOK, Math.min(1, dt * 3));
      this.camera.lookAt(this.lookTarget);
      return;
    }
    const look = new THREE.Vector3(seatedPose.lookX, seatedPose.lookY, seatedPose.lookZ);
    if (peeking) {
      const peekPose = peekCameraPose(window.innerWidth, window.innerHeight);
      look.set(peekPose.lookX, peekPose.lookY, peekPose.lookZ);
    } else if (this.snapshot?.street === 'SHOWDOWN') {
      look.z += 0.04;
    } else if (this.snapshot) {
      const acting = this.snapshot.seats.findIndex((seat) => seat?.isTurn);
      if (acting >= 0) {
        const visual = mapServerSeatToVisual(acting, this.snapshot.youSeatIndex, this.snapshot.seats.length);
        if (visual > 0) {
          const pose = visualSeatWorld(visual);
          look.x += pose.position[0] * 0.04;
        }
      }
    }
    look.x += this.pointerX * 0.04;
    look.y += this.pointerY * 0.02;
    this.lookTarget.lerp(look, Math.min(1, dt * 2.4));
    this.camera.lookAt(this.lookTarget);
    const nextFov = peeking ? peekCameraPose(window.innerWidth, window.innerHeight).fov : seatedPose.fov;
    if (Math.abs(this.camera.fov - nextFov) > 0.05) {
      this.camera.fov += (nextFov - this.camera.fov) * Math.min(1, dt * 4);
      this.camera.updateProjectionMatrix();
    }
  }

  private projectLabels(): void {
    if (!this.snapshot || !this.onLabels) return;
    const labels: Holdem3DLabel[] = [];
    const projectSeat = (x: number, y: number, z: number) => {
      const projected = new THREE.Vector3(x, y, z).project(this.camera);
      return {
        x: (projected.x * 0.5 + 0.5) * window.innerWidth,
        y: (-projected.y * 0.5 + 0.5) * window.innerHeight,
      };
    };
    const dealerPoint = projectSeat(0, 0.34, -0.92);
    labels.push({
      id: 'dealer-sophia',
      x: dealerPoint.x,
      y: dealerPoint.y,
      railX: dealerPoint.x,
      railY: dealerPoint.y + 28,
      name: 'Sophia',
      chips: 0,
      active: false,
      folded: false,
      side: 'left',
      dealer: true,
      action: this.snapshot.street === 'SHOWDOWN' ? null : '딜러',
      visual: -1,
    });
    this.snapshot.seats.forEach((seat, idx) => {
      if (!seat) return;
      const visual = mapServerSeatToVisual(idx, this.snapshot!.youSeatIndex, this.snapshot!.seats.length);
      if (visual <= 0 || visual > 4) return;
      const pose = visualSeatWorld(visual);
      const point = projectSeat(pose.position[0], 0.3, pose.position[2] - 0.08);
      labels.push({
        id: seat.playerId,
        x: point.x,
        y: point.y,
        railX: point.x,
        railY: point.y + 28,
        name: seat.name,
        chips: seat.chips,
        active: seat.isTurn,
        folded: seat.folded,
        side: visual <= 2 ? 'left' : 'right',
        action: seat.lastAction,
        winner: Boolean(seat.isWinner),
        visual,
        cards:
          this.snapshot!.street === 'SHOWDOWN' && seat.holeCards && seat.holeCards.length === 2 && !seat.folded
            ? seat.holeCards.map((card) => formatCardLabel(card))
            : undefined,
      });
    });
    labels.sort((a, b) => a.x - b.x);
    const minGap = window.innerWidth < 500 ? 78 : 108;
    for (let i = 1; i < labels.length; i++) {
      const gap = labels[i].x - labels[i - 1].x;
      if (gap < minGap) {
        const push = (minGap - gap) / 2;
        labels[i - 1].x -= push;
        labels[i].x += push;
      }
    }
    for (const label of labels) {
      label.x = Math.min(window.innerWidth - 52, Math.max(52, label.x));
      label.y = Math.min(window.innerHeight - 120, Math.max(72, label.y));
    }
    this.onLabels(labels);
    const qa = window as unknown as {
      __holdem3dQa?: {
        cards?: Array<{ x: number; y: number; z: number }>;
        chips?: Array<{ x: number; y: number; z: number }>;
        push?: { progress: number; amount: number };
        activeCard?: { x: number; y: number; z: number } | null;
      };
    };
    if (qa.__holdem3dQa) {
      qa.__holdem3dQa.cards = this.cards.map((view) => {
        const box = new THREE.Box3().setFromObject(view.mesh);
        return {
          x: view.mesh.position.x,
          y: view.mesh.position.y,
          z: view.mesh.position.z,
          faceUp: view.faceUp,
          rx: view.mesh.rotation.x,
          ry: view.mesh.rotation.y,
          box: {
            min: box.min.toArray(),
            max: box.max.toArray(),
          },
          childRx: view.mesh.children[0]?.rotation.x ?? null,
        };
      });
      qa.__holdem3dQa.chips = this.chips.map((chip) => ({
        x: chip.position.x,
        y: chip.position.y,
        z: chip.position.z,
      }));
      qa.__holdem3dQa.push = { progress: this.chipPushProgress, amount: this.chipPushAmount };
      (qa.__holdem3dQa as { potAward?: unknown }).potAward = this.potAward
        ? { progress: this.potAward.progress, x: this.potAward.toX, z: this.potAward.toZ }
        : null;
      (qa.__holdem3dQa as { streetGather?: unknown }).streetGather = this.streetGather
        ? { t: Math.min(1, (this.slideMs - this.streetGather.t0) / STREET_BET_MS) }
        : null;
      (qa.__holdem3dQa as { muckSlides?: unknown }).muckSlides = this.muckSlides.map((slide) => ({
        visual: slide.visual,
        t: Math.min(1, Math.max(0, (this.slideMs - slide.t0) / MUCK_SLIDE_MS)),
      }));
      const canvas = this.renderer.domElement;
      (qa.__holdem3dQa as { pixelRatio?: number }).pixelRatio = this.pixelRatio;
      (qa.__holdem3dQa as { drawingBuffer?: { w: number; h: number } }).drawingBuffer = {
        w: canvas.width,
        h: canvas.height,
      };
      (qa.__holdem3dQa as { peek?: unknown }).peek = {
        progress: this.peekProgress,
        dealing: this.dealing,
        pendingBoard: Boolean(this.pendingBoard),
        tagged: this.cards.filter((card) => card.heroHole !== undefined).length,
      };
      const live = this.cards[this.cards.length - 1];
      qa.__holdem3dQa.activeCard = live
        ? { x: live.mesh.position.x, y: live.mesh.position.y, z: live.mesh.position.z }
        : null;
      let humans = 0;
      this.scene.traverse((obj) => {
        if (/fp_hands|cast_|sophia|marcus|elena|minsu|jack/i.test(obj.name)) humans += 1;
      });
      (qa.__holdem3dQa as { humans?: number }).humans = humans;
      (qa.__holdem3dQa as { shoe?: boolean }).shoe = Boolean(this.scene.getObjectByName('dealer_shoe'));
    }
  }

  private loop = (): void => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    if ((window as unknown as { __holdem3dQa?: { pauseRender?: boolean } }).__holdem3dQa?.pauseRender) return;
    const dt = this.clock.getDelta();
    const now = this.clock.elapsedTime;
    const wall = performance.now();
    if (this.slideWall === 0) this.slideWall = wall;
    this.slideMs = advanceSlideClock(this.slideMs, wall - this.slideWall);
    this.slideWall = wall;
    const holdPeek = (window as unknown as { __holdem3dQa?: { holdPeek?: boolean | number } }).__holdem3dQa?.holdPeek;
    if (holdPeek) {
      this.peekProgress = typeof holdPeek === 'number' ? holdPeek : 0.72;
      if (this.snapshot) this.layoutCards(this.snapshot);
    } else if (this.squeezeDragging) {
      this.peekProgress = Math.max(this.peekProgress, this.squeezePeel);
    } else if (this.hoverPeek && !this.holeRevealed) {
      this.peekProgress = Math.min(1, this.peekProgress + dt * 2.4);
      this.squeezePeel = this.peekProgress;
      if (this.peekProgress > 0.55) pokerSound.playCardSlideSqueeze(this.peekProgress);
      if (this.snapshot) this.layoutCards(this.snapshot);
    } else if (this.peekRevealPending && !this.squeezeDragging) {
      this.peekProgress = Math.min(1, this.peekProgress + dt * 2.2);
      if (this.snapshot) this.layoutCards(this.snapshot);
    } else if (this.squeezeSpringing) {
      this.peekProgress = Math.max(0, this.squeezePeel);
    } else if (!this.squeezeDragging && this.peekProgress > 0 && !this.holeRevealed) {
      this.peekProgress = Math.max(0, this.peekProgress - dt * 3.2);
      this.squeezePeel = this.peekProgress;
      if (this.peekProgress <= 0.02) this.peekProgress = 0;
      if (this.snapshot) this.layoutCards(this.snapshot);
    }
    if (isHoldem3DDebugEnabled() && now - this.debugMixerAt > 2) {
      this.debugMixerAt = now;
      for (const [key, actor] of this.actors) {
        const clip = actor.current?.getClip().name ?? 'none';
        logHoldem3DMixer(key, clip, actor.current?.time ?? 0);
      }
    }
    this.syncHandClips();
    this.tickMuckSlides();
    this.tickPotAward();
    this.tickStreetGather();
    this.updatePortraitPan(dt);
    if (this.squeezeSpringing) {
      this.squeezePeel = Math.max(0, this.squeezePeel - dt * 4.4);
      if (this.squeezePeel <= 0.001) {
        this.squeezePeel = 0;
        this.squeezeSpringing = false;
      }
      if (this.snapshot) this.layoutCards(this.snapshot);
    }
    this.updateCamera(dt);
    this.updateSeatGlow();
    this.projectLabels();
    if (this.gradePass) this.gradePass.uniforms.time.value = now;
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
    const qaDraw = window as unknown as { __holdem3dQa?: { drawCalls?: number; triangles?: number } };
    if (qaDraw.__holdem3dQa) {
      qaDraw.__holdem3dQa.drawCalls = this.renderer.info.render.calls;
      qaDraw.__holdem3dQa.triangles = this.renderer.info.render.triangles;
    }

    this.fpsFrames += 1;
    this.fpsTime += dt;
    if (this.fpsTime >= 0.5) {
      const fps = this.fpsFrames / this.fpsTime;
      this.onFps?.(fps);
      const qa = window as unknown as { __holdem3dQa?: { fps?: number; frameMs?: number } };
      if (qa.__holdem3dQa) {
        qa.__holdem3dQa.fps = fps;
        qa.__holdem3dQa.frameMs = 1000 / Math.max(1, fps);
      }
      this.fpsFrames = 0;
      this.fpsTime = 0;
    }
  };
}

export const HOLDEM3D_CHARACTER_GLBS: string[] = [];
