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
import { holeCardsMayShowRank, resolveSqueezeRelease } from './squeeze3d.ts';
import { computeSlidePeel } from '../utils/tableUxLogic.ts';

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
const LOOK_IDLE = new THREE.Vector3(0, 0.88, -0.15);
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
            tex.anisotropy = 8;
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
    felt.wrapS = felt.wrapT = THREE.RepeatWrapping;
    bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
    lightmap.wrapS = lightmap.wrapT = THREE.ClampToEdgeWrapping;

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

    const jobs: Array<[string, string]> = [
      ['env', '/3d/glb/casino_env.glb'],
      ['props', '/3d/glb/props.glb'],
      ['dealer', '/3d/glb/dealer_sophia.glb'],
      ['fp', '/3d/glb/fp_hands.glb'],
      ['marcus', '/3d/glb/opp_marcus.glb'],
      ['elena', '/3d/glb/opp_elena.glb'],
      ['minsu', '/3d/glb/opp_minsu.glb'],
      ['jack', '/3d/glb/opp_jack.glb'],
    ];
    let done = 0;
    for (const [keyName, url] of jobs) {
      this.onProgress?.(0.12 + (done / jobs.length) * 0.8, keyName);
      const gltf = await this.loader.loadAsync(url);
      const root = gltf.scene;
      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const mat of mats) {
            const std = mat as THREE.MeshStandardMaterial;
            if (std.map) std.map.colorSpace = THREE.SRGBColorSpace;
            if (std.emissiveMap) std.emissiveMap.colorSpace = THREE.SRGBColorSpace;
            std.envMapIntensity = 0.85;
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
        this.playIdle(keyName);
      }
      done += 1;
    }

    this.setupComposer();
    this.onProgress?.(1, '완료');
    this.loop();
  }

  startSitDown(): void {
    this.sitting = true;
    this.sitT = 0;
  }

  setSnapshot(snapshot: TableSnapshot | null, holeRevealed: boolean): void {
    this.holeRevealed = holeRevealed;
    this.prev = this.snapshot;
    this.snapshot = snapshot;
    if (!snapshot) return;
    this.syncTable(snapshot, this.prev);
  }

  setHoleRevealed(revealed: boolean): void {
    this.holeRevealed = revealed;
    if (revealed) this.squeezeRevealed = true;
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
    const actions = new Map<string, THREE.AnimationAction>();
    if (mixer) {
      for (const clip of clips) {
        const action = mixer.clipAction(clip);
        action.enabled = true;
        actions.set(clip.name, action);
      }
    }
    return { root, mixer, actions, idle: actions.get('idle') ?? null, current: null };
  }

  private playIdle(key: string): void {
    const actor = this.actors.get(key);
    if (!actor?.idle) return;
    actor.idle.reset().setLoop(THREE.LoopRepeat, Infinity).fadeIn(0.2).play();
    actor.current = actor.idle;
  }

  private playClip(key: string, clipName: string): void {
    const actor = this.actors.get(key);
    if (!actor?.mixer) return;
    const next = actor.actions.get(clipName);
    if (!next) return;
    const prev = actor.current;
    next.reset();
    next.setLoop(THREE.LoopOnce, 1);
    next.clampWhenFinished = true;
    next.fadeIn(0.18).play();
    if (prev && prev !== next) prev.fadeOut(0.18);
    actor.current = next;
    const onFinished = (ev: { action: THREE.AnimationAction }) => {
      if (ev.action !== next) return;
      actor.mixer?.removeEventListener('finished', onFinished);
      if (actor.idle) {
        actor.idle.reset().fadeIn(0.22).play();
        next.fadeOut(0.22);
        actor.current = actor.idle;
      }
    };
    actor.mixer.addEventListener('finished', onFinished);
  }

  private setupComposer(): void {
    const size = this.renderer.getSize(new THREE.Vector2());
    const composer = new EffectComposer(this.renderer);
    composer.addPass(new RenderPass(this.scene, this.camera));
    const bloom = new UnrealBloomPass(size, 0.28, 0.55, 0.82);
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
      map.needsUpdate = true;
      faceMat.map = map;
    }
    let mesh: THREE.Object3D;
    if (this.cardTemplate) {
      mesh = this.cardTemplate.clone(true);
      mesh.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (!m.isMesh) return;
        m.material = faceUp ? faceMat : backMat;
        m.castShadow = true;
      });
    } else {
      mesh = new THREE.Mesh(new THREE.BoxGeometry(0.063, 0.0012, 0.088), faceUp ? faceMat : backMat);
    }
    mesh.scale.setScalar(1.15);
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

  private placeCard(view: CardView, pos: THREE.Vector3, faceUp: boolean, yaw = 0): void {
    view.mesh.position.copy(pos);
    view.mesh.rotation.set(0, yaw, 0);
    view.shadow.position.set(pos.x, 0.781, pos.z);
    view.faceUp = faceUp;
    view.mesh.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh) m.material = faceUp ? view.faceMat : view.backMat;
    });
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
      const [x, y, z] = communityCardAnchor(i);
      this.placeCard(view, new THREE.Vector3(x, y, z), true);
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
      const cards = seat.holeCards && showFace ? seat.holeCards : [null, null];
      const count = Math.max(seat.cardCount, cards.length);
      for (let i = 0; i < Math.min(2, count); i++) {
        const card = showFace && seat.holeCards ? seat.holeCards[i] ?? null : null;
        const view = this.makeCard(card, Boolean(card) && showFace);
        if (visual === 0 && !seat.folded && snapshot.street !== 'WAITING') {
          const socketName = i === 0 ? 'CardSocket_L' : 'CardSocket_R';
          const fp = this.actors.get('fp')?.root;
          const socket = fp?.getObjectByName(socketName);
          if (socket && (this.squeezePeel > 0.02 || this.squeezeRevealed || this.holeRevealed)) {
            const wp = new THREE.Vector3();
            socket.getWorldPosition(wp);
            this.placeCard(view, wp, Boolean(card) && showFace, 0);
            view.mesh.rotation.x = -0.35 - this.squeezePeel * 0.55;
          } else {
            const [x, y, z] = holeCardAnchor(0);
            this.placeCard(view, new THREE.Vector3(x + (i - 0.5) * 0.04, y, z), Boolean(card) && showFace, (i - 0.5) * 0.12);
          }
        } else {
          const [x, y, z] = holeCardAnchor(visual);
          this.placeCard(
            view,
            new THREE.Vector3(x + (i - 0.5) * 0.038, y, z),
            Boolean(card) && showFace,
            visual === 0 ? 0 : 0.2
          );
        }
        if (seat.folded) view.mesh.rotation.z = 0.4;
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
      this.playClip('dealer', snapshot.communityCards.length === 3 ? 'flop_reveal' : 'deal_center');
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
        if (key) this.playClip(key, visual === 0 ? 'idle' : 'check_tap');
      } else if (seat.lastAction === 'FOLD') {
        if (key) this.playClip(key, 'fold_muck');
      } else if (seat.lastAction === 'CALL' || seat.lastAction === 'BET' || seat.lastAction === 'RAISE' || seat.lastAction === 'ALL_IN') {
        if (key) this.playClip(key, visual === 0 ? 'chip_push' : 'bet_push');
      }
    });

    if (snapshot.street === 'SHOWDOWN' && prev && prev.street !== 'SHOWDOWN') {
      this.playClip('dealer', 'win_sweep');
      snapshot.seats.forEach((seat, idx) => {
        if (!seat) return;
        const visual = mapServerSeatToVisual(idx, snapshot.youSeatIndex, maxSeats);
        const key = this.actorKeyForVisual(visual);
        if (!key || key === 'fp' || key === 'dealer') return;
        this.playClip(key, seat.isWinner ? 'win_react' : 'lose_react');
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
          this.playClip('dealer', resolved.dealClip);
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
    this.cards.push(view);
    const [x, y, z] = holeCardAnchor(visual);
    const end = new THREE.Vector3(x + (round - 0.5) * 0.038, y, z);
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
  }

  private unbindPointer(): void {
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointercancel', this.onPointerUp);
  }

  private onPointerDown = (e: PointerEvent) => {
    const rect = this.canvas.getBoundingClientRect();
    const y = e.clientY - rect.top;
    const nearHole = y > rect.height * 0.58;
    if (nearHole && this.snapshot && this.snapshot.youSeatIndex >= 0 && !this.holeRevealed) {
      this.squeezeDragging = true;
      this.squeezeStartX = e.clientX;
      this.squeezeStartY = e.clientY;
      this.playClip('fp', 'squeeze_peek');
      this.canvas.setPointerCapture(e.pointerId);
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
      if (moved < 8 || resolveSqueezeRelease(this.squeezePeel) === 'open') {
        this.squeezePeel = 1;
        this.squeezeRevealed = true;
        this.holeRevealed = true;
        this.canvas.dispatchEvent(new CustomEvent('holdem3d-reveal'));
      } else {
        this.squeezePeel = 0;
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
    for (const actor of this.actors.values()) actor.mixer?.update(dt);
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
