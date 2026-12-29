import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EXHIBITS } from '../data/knowledgeGraph.ts';
import { hitTestLaptopScreen } from '../sim/macScreenRenderer.ts';
import { hitTestPhoneScreen } from '../sim/phoneScreenRenderer.ts';
import type {
  ChapterId,
  ExhibitNode,
  Vec3Tuple,
  VirtualDeckSnapshot,
  WorldMode,
} from '../types.ts';
import { PlayerController } from './PlayerController.ts';
import { createStoryBeacon } from './StoryBeacon.ts';
import { createArchitecturePavilions } from './exhibits/ArchitecturePavilions.ts';
import { createComposableModuleStack } from './exhibits/ComposableModuleStack.ts';
import { createDeskAndMacBook } from './exhibits/DeskAndMacBook.ts';
import { createHardwareDeckBench } from './exhibits/HardwareDeckBench.ts';
import { createHarnessAndFoundry } from './exhibits/HarnessAndFoundry.ts';
import { createLibraryZone } from './exhibits/LibraryZone.ts';
import { createWebMixerIsland } from './exhibits/WebMixerIsland.ts';

export interface WorldCallbacks {
  onSelectExhibit: (exhibitId: string) => void;
  onSelectModule?: (moduleId: string) => void;
  onHoverExhibit?: (exhibitId: string | null) => void;
  onNearZoneChange?: (exhibitId: string | null) => void;
  onInteractK1?: (action: 'cw' | 'ccw' | 'press' | 'long') => void;
  onInteractK2?: (action: 'cw' | 'ccw' | 'press') => void;
  onOpenLibrary?: () => void;
  onPointerLockChange?: (locked: boolean) => void;
  onCrosshairTargetChange?: (label: string | null) => void;
  onDirectScreenAction?: (
    screen: 'laptop' | 'phone',
    action: 'click' | 'wheel' | 'drag',
    uv: { u: number; v: number },
    wheelDeltaY?: number,
    lockedTarget?: { kind: 'device-slider' | 'session-slider'; targetId: string }
  ) => boolean;
  onDirectHoverLabel?: (label: string | null) => void;
}

interface ModePalette {
  sky: THREE.Color;
  fogDensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  dirColor: THREE.Color;
  dirIntensity: number;
  rimColor: THREE.Color;
  rimIntensity: number;
}

interface ZoneBanner {
  exhibitId: string;
  sprite: THREE.Sprite;
  baseY: number;
  baseScaleX: number;
  baseScaleY: number;
  phase: number;
}

interface ChapterCameraPreset {
  pos: Vec3Tuple;
  lookAt: Vec3Tuple;
  duration: number;
}

const CHAPTER_CAMERAS: Record<ChapterId, ChapterCameraPreset> = {
  1: {
    pos: { x: 0.0, y: 9.4, z: 20.8 },
    lookAt: { x: 0.0, y: 2.2, z: -1.8 },
    duration: 1.15,
  },
  2: {
    pos: { x: 0.0, y: 13.0, z: 26.5 },
    lookAt: { x: 0.0, y: 2.8, z: -1.5 },
    duration: 1.25,
  },
  3: {
    pos: { x: 0, y: 8.2, z: 4.5 },
    lookAt: { x: 0, y: 6.8, z: -16.0 },
    duration: 1.25,
  },
  4: {
    pos: { x: 0, y: 15.5, z: 34.0 },
    lookAt: { x: 0, y: 3.2, z: -6.0 },
    duration: 1.35,
  },
};

// Synchronized front-desk coordinates (back-campus exhibits inherit knowledgeGraph coordinates)
const DESK_EXHIBIT_OVERRIDES: Record<
  string,
  { pos: Vec3Tuple; cameraOffset: Vec3Tuple; lookY: number }
> = {
  'macbook-host': {
    pos: { x: 0, y: 0, z: -3.0 },
    cameraOffset: { x: 0, y: 6.2, z: 12.2 },
    lookY: 2.7,
  },
  'hardware-deck': {
    pos: { x: 13.0, y: 0, z: -2.6 },
    cameraOffset: { x: -1.5, y: 6.4, z: 11.4 },
    lookY: 1.8,
  },
  'usb-wire-bridge': {
    pos: { x: 8.4, y: 0, z: -6.2 },
    cameraOffset: { x: -0.6, y: 5.8, z: 11.5 },
    lookY: 1.0,
  },
  'web-mixer-island': {
    pos: { x: -13.4, y: 0, z: 0.4 },
    cameraOffset: { x: 3.2, y: 4.8, z: 9.2 },
    lookY: 2.6,
  },
  'audio-apps-stage': {
    pos: { x: -21, y: 0, z: 6 },
    cameraOffset: { x: 10.5, y: 7.0, z: 12.0 },
    lookY: 2.2,
  },
  'bootloader-vault': {
    pos: { x: 24.5, y: 0, z: -4.8 },
    cameraOffset: { x: -6.8, y: 6.2, z: 11.0 },
    lookY: 2.6,
  },
};

const MODE_PALETTES: Record<WorldMode, ModePalette> = {
  studio: {
    sky: new THREE.Color(0x111520),
    fogDensity: 0.0052,
    hemiSky: new THREE.Color(0xdbe8ff),
    hemiGround: new THREE.Color(0x3a2618),
    hemiIntensity: 0.88,
    dirColor: new THREE.Color(0xfff1dc),
    dirIntensity: 1.95,
    rimColor: new THREE.Color(0x7dd3fc),
    rimIntensity: 0.65,
  },
  harness: {
    sky: new THREE.Color(0x06151c),
    fogDensity: 0.0078,
    hemiSky: new THREE.Color(0x67e8f9),
    hemiGround: new THREE.Color(0x091c24),
    hemiIntensity: 0.85,
    dirColor: new THREE.Color(0xcffafe),
    dirIntensity: 1.55,
    rimColor: new THREE.Color(0x22d3ee),
    rimIntensity: 1.25,
  },
  foundry: {
    sky: new THREE.Color(0x0c1026),
    fogDensity: 0.007,
    hemiSky: new THREE.Color(0xa5b4fc),
    hemiGround: new THREE.Color(0x13112b),
    hemiIntensity: 0.9,
    dirColor: new THREE.Color(0xe0e7ff),
    dirIntensity: 1.5,
    rimColor: new THREE.Color(0x818cf8),
    rimIntensity: 1.15,
  },
};

const BANNER_HEIGHT_MAP: Record<string, number> = {
  'macbook-host': 9.2,
  'audio-apps-stage': 6.6,
  'usb-wire-bridge': 4.1,
  'hardware-deck': 7.8,
  'bootloader-vault': 7.4,
  'web-mixer-island': 9.5,
  'vmx-pavilion': 11.4,
  'embr-pavilion': 11.8,
  'grand-library': 8.8,
  'harness-citadel': 13.0,
};

function createZoneBannerTexture(exhibit: ExhibitNode): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgba(8, 13, 25, 0.88)';
  ctx.beginPath();
  ctx.roundRect(10, 12, 492, 104, 22);
  ctx.fill();

  ctx.strokeStyle = exhibit.color;
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = exhibit.color;
  ctx.beginPath();
  ctx.roundRect(24, 28, 10, 72, 5);
  ctx.fill();

  ctx.fillStyle = exhibit.color;
  ctx.font = 'bold 20px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'left';
  ctx.fillText(exhibit.repo.toUpperCase(), 50, 48);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 32px system-ui, -apple-system, sans-serif';
  ctx.fillText(exhibit.title, 50, 88);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGlowDotTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.35, 'rgba(186, 230, 253, 0.65)');
  grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface RaycastHitInfo {
  moduleId: string | null;
  exhibitId: string | null;
  controlAction: string | null;
  dependencyNodeId: string | null;
  wheelEncoder: 'k1' | 'k2' | null;
  interactiveScreen: 'laptop' | 'phone' | null;
  uv: { u: number; v: number } | null;
  hitObject: THREE.Object3D | null;
}

function extractInteraction(
  obj: THREE.Object3D | null
): Omit<RaycastHitInfo, 'uv' | 'hitObject'> {
  let curr: THREE.Object3D | null = obj;
  let moduleId: string | null = null;
  let exhibitId: string | null = null;
  let controlAction: string | null = null;
  let dependencyNodeId: string | null = null;
  let wheelEncoder: 'k1' | 'k2' | null = null;
  let interactiveScreen: 'laptop' | 'phone' | null = null;
  while (curr) {
    if (!moduleId && typeof curr.userData.moduleId === 'string') {
      moduleId = curr.userData.moduleId;
    }
    if (!controlAction && typeof curr.userData.controlAction === 'string') {
      controlAction = curr.userData.controlAction;
    }
    if (!dependencyNodeId && typeof curr.userData.dependencyNodeId === 'string') {
      dependencyNodeId = curr.userData.dependencyNodeId;
    }
    if (
      !wheelEncoder &&
      (curr.userData.wheelEncoder === 'k1' || curr.userData.wheelEncoder === 'k2')
    ) {
      wheelEncoder = curr.userData.wheelEncoder;
    }
    if (
      !interactiveScreen &&
      (curr.userData.interactiveScreen === 'laptop' ||
        curr.userData.interactiveScreen === 'phone')
    ) {
      interactiveScreen = curr.userData.interactiveScreen;
    }
    if (!exhibitId && typeof curr.userData.exhibitId === 'string') {
      exhibitId = curr.userData.exhibitId;
    }
    if (
      moduleId &&
      exhibitId &&
      controlAction &&
      dependencyNodeId &&
      wheelEncoder &&
      interactiveScreen
    ) {
      break;
    }
    curr = curr.parent;
  }
  return {
    moduleId,
    exhibitId,
    controlAction,
    dependencyNodeId,
    wheelEncoder,
    interactiveScreen,
  };
}

export class WorldEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly callbacks: WorldCallbacks;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controller: PlayerController;

  private readonly bgColor = new THREE.Color(0x111520);
  private readonly fog: THREE.FogExp2;

  private readonly hemiLight: THREE.HemisphereLight;
  private readonly dirLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly libraryLight: THREE.PointLight;
  private readonly benchLight: THREE.PointLight;

  private readonly deskRig: ReturnType<typeof createDeskAndMacBook>;
  private readonly deckRig: ReturnType<typeof createHardwareDeckBench>;
  private readonly webRig: ReturnType<typeof createWebMixerIsland>;
  private readonly moduleStackRig: ReturnType<typeof createComposableModuleStack>;
  private readonly pavilionsRig: ReturnType<typeof createArchitecturePavilions>;
  private readonly libraryRig: ReturnType<typeof createLibraryZone>;
  private readonly harnessFoundryRig: ReturnType<typeof createHarnessAndFoundry>;
  private readonly storyBeacon: ReturnType<typeof createStoryBeacon>;

  private readonly bannersGroup: THREE.Group;
  private readonly banners: ZoneBanner[] = [];
  private readonly hoverBeacon: THREE.Mesh;
  private readonly hoverBeaconMat: THREE.MeshBasicMaterial;
  private readonly starPoints: THREE.Points;
  private readonly extraDisposables: { dispose: () => void }[] = [];

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly tmpCamDir = new THREE.Vector3();
  private readonly exhibitLookup = new Map<string, ExhibitNode>();

  private mode: WorldMode = 'studio';
  private chapter: ChapterId = 1;
  private tourCloseLaptop = false;
  private elapsed = 0;
  private hoveredExhibitId: string | null = null;
  private hoveredModuleId: string | null = null;
  private crosshairLabel: string | null = null;
  private directHoverLabel: string | null = null;
  private nearExhibitId: string | null = null;
  private activeDepNodeId: string | null = null;
  private lastHoverCheckMs = 0;
  private lastDirectRefreshMs = 0;
  private lastMouseClient = { x: 0, y: 0 };
  private latestSnap: VirtualDeckSnapshot | null = null;
  private phoneShowingPairing = false;
  private ecosystemReveal = 0;
  private activeScreenDrag: {
    screen: 'laptop' | 'phone';
    mesh: THREE.Object3D;
    kind: 'device-slider' | 'session-slider';
    targetId: string;
  } | null = null;
  private suppressNextPointerUp = false;
  private k1HoldActive = false;
  private k1LongFired = false;
  private k1HoldTimer: number | null = null;

  private readonly onPointerDownBound: (e: PointerEvent) => void;
  private readonly onPointerMoveBound: (e: PointerEvent) => void;
  private readonly onWindowPointerMoveBound: (e: PointerEvent) => void;
  private readonly onPointerUpBound: (e: PointerEvent) => void;
  private readonly onWindowPointerUpBound: () => void;
  private readonly onPointerLeaveBound: () => void;

  constructor(
    canvas: HTMLCanvasElement,
    tftCanvas: HTMLCanvasElement,
    macCanvas: HTMLCanvasElement,
    phoneCanvas: HTMLCanvasElement,
    callbacks: WorldCallbacks
  ) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    for (const ex of EXHIBITS) {
      this.exhibitLookup.set(ex.id, ex);
    }

    // 1. Renderer setup
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const maxAnisotropy = Math.min(
      this.renderer.capabilities.getMaxAnisotropy(),
      16
    );

    // 2. Scene, Fog & Studio RoomEnvironment PBR IBL Reflections
    this.scene = new THREE.Scene();
    this.scene.background = this.bgColor;
    this.fog = new THREE.FogExp2(this.bgColor.getHex(), MODE_PALETTES.studio.fogDensity);
    this.scene.fog = this.fog;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = envTarget.texture;
    this.scene.environmentIntensity = 0.85;
    roomEnv.dispose();
    pmrem.dispose();
    this.extraDisposables.push(envTarget);

    // 3. Camera & PlayerController (opens directly on Chapter 1 hero desk framing)
    const aspect =
      this.canvas.clientWidth > 0 && this.canvas.clientHeight > 0
        ? this.canvas.clientWidth / this.canvas.clientHeight
        : window.innerWidth / Math.max(1, window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(aspect < 0.85 ? 60 : 50, aspect, 0.25, 240);
    this.controller = new PlayerController(
      this.camera,
      this.canvas,
      (locked) => {
        if (!locked) {
          this.setCrosshairLabel(null);
        } else {
          this.setDirectHoverLabel(null);
        }
        this.callbacks.onPointerLockChange?.(locked);
      },
      (e) => this.handleWheelIntercept(e)
    );
    this.controller.setPointerDownInterceptor((e) => this.handlePointerDownIntercept(e));

    // 4. High-Craft Studio Lighting Rig
    const initPal = MODE_PALETTES.studio;
    this.hemiLight = new THREE.HemisphereLight(
      initPal.hemiSky.getHex(),
      initPal.hemiGround.getHex(),
      initPal.hemiIntensity
    );
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(
      initPal.dirColor.getHex(),
      initPal.dirIntensity
    );
    this.dirLight.position.set(18, 34, 24);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(2048, 2048);
    this.dirLight.shadow.camera.near = 4;
    this.dirLight.shadow.camera.far = 135;
    const shadowSpan = 52;
    this.dirLight.shadow.camera.left = -shadowSpan;
    this.dirLight.shadow.camera.right = shadowSpan;
    this.dirLight.shadow.camera.top = shadowSpan;
    this.dirLight.shadow.camera.bottom = -shadowSpan;
    this.dirLight.shadow.bias = -0.00045;
    this.scene.add(this.dirLight);

    this.rimLight = new THREE.DirectionalLight(
      initPal.rimColor.getHex(),
      initPal.rimIntensity
    );
    this.rimLight.position.set(-24, 20, -32);
    this.scene.add(this.rimLight);

    // Warm golden Library sanctuary light (only active in Chapter 4)
    this.libraryLight = new THREE.PointLight(0xfbbf24, 0, 30, 1.4);
    this.libraryLight.position.set(-10, 7.5, 24);
    this.scene.add(this.libraryLight);

    // Subtle cool key accent over Hardware Deck & Module Stack
    this.benchLight = new THREE.PointLight(0x93c5fd, 10, 32, 1.5);
    this.benchLight.position.set(12.5, 10, -2.5);
    this.scene.add(this.benchLight);

    // 5. Build all 7 modular exhibit rigs
    this.deskRig = createDeskAndMacBook(macCanvas, phoneCanvas, maxAnisotropy);
    this.deckRig = createHardwareDeckBench(tftCanvas, maxAnisotropy);
    this.webRig = createWebMixerIsland(maxAnisotropy);
    this.moduleStackRig = createComposableModuleStack(maxAnisotropy);
    this.pavilionsRig = createArchitecturePavilions();
    this.libraryRig = createLibraryZone();
    this.harnessFoundryRig = createHarnessAndFoundry();

    // Start cleanly in Chapter 1: hide Chapter 4 ecosystem structures immediately
    this.pavilionsRig.group.visible = false;
    this.libraryRig.group.visible = false;
    this.harnessFoundryRig.group.visible = false;

    this.scene.add(
      this.deskRig.group,
      this.deckRig.group,
      this.webRig.group,
      this.moduleStackRig.group,
      this.pavilionsRig.group,
      this.libraryRig.group,
      this.harnessFoundryRig.group
    );

    // 6. Floating Zone Banners (ONLY visible in Chapter 4!)
    this.bannersGroup = new THREE.Group();
    this.bannersGroup.name = 'ZoneBannersGroup';
    this.bannersGroup.visible = false;

    for (let i = 0; i < EXHIBITS.length; i++) {
      const ex = EXHIBITS[i];
      const effPos = this.getEffectiveExhibitPos(ex);
      const tex = createZoneBannerTexture(ex);
      const mat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
      });
      this.extraDisposables.push(tex, mat);

      const sprite = new THREE.Sprite(mat);
      const baseY = BANNER_HEIGHT_MAP[ex.id] ?? 8.2;
      const baseScaleX = 6.4;
      const baseScaleY = 1.6;
      sprite.scale.set(baseScaleX, baseScaleY, 1);
      sprite.position.set(effPos.x, baseY, effPos.z);
      sprite.userData.exhibitId = ex.id;
      this.bannersGroup.add(sprite);

      this.banners.push({
        exhibitId: ex.id,
        sprite,
        baseY,
        baseScaleX,
        baseScaleY,
        phase: i * 0.72,
      });
    }
    this.scene.add(this.bannersGroup);

    // 7. Floor Hover Highlight Ring (Chapter 2+ only so Chapter 1 has zero neon rings)
    const hoverGeo = new THREE.RingGeometry(4.2, 4.7, 48);
    this.hoverBeaconMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.extraDisposables.push(hoverGeo, this.hoverBeaconMat);
    this.hoverBeacon = new THREE.Mesh(hoverGeo, this.hoverBeaconMat);
    this.hoverBeacon.rotation.x = -Math.PI / 2;
    this.hoverBeacon.position.y = 0.12;
    this.hoverBeacon.visible = false;
    this.scene.add(this.hoverBeacon);

    // 7b. Story Campaign 3D Waypoint Beacon & Breadcrumb Trail
    this.storyBeacon = createStoryBeacon();
    this.scene.add(this.storyBeacon.group);

    // 8. Ambient Floating Twilight Dust / Starfield Motes (subtle in Ch 2+)
    const moteCount = 260;
    const positions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 140;
      positions[i * 3 + 1] = 4 + Math.random() * 44;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 140;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const dotTex = createGlowDotTexture();
    const starMat = new THREE.PointsMaterial({
      map: dotTex,
      size: 0.7,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.extraDisposables.push(starGeo, dotTex, starMat);
    this.starPoints = new THREE.Points(starGeo, starMat);
    this.starPoints.visible = false;
    this.scene.add(this.starPoints);

    // 9. Pointer Interaction Listeners
    this.onPointerDownBound = (e) => this.handleLockedPointerDown(e);
    this.onPointerMoveBound = (e) => this.handlePointerMove(e);
    this.onWindowPointerMoveBound = (e) => this.handleActiveDragMove(e);
    this.onPointerUpBound = (e) => this.handlePointerUp(e);
    this.onWindowPointerUpBound = () => this.handleWindowPointerUp();
    this.onPointerLeaveBound = () => this.clearHover();

    this.canvas.addEventListener('pointerdown', this.onPointerDownBound);
    this.canvas.addEventListener('pointermove', this.onPointerMoveBound);
    window.addEventListener('pointermove', this.onWindowPointerMoveBound);
    this.canvas.addEventListener('pointerup', this.onPointerUpBound);
    window.addEventListener('pointerup', this.onWindowPointerUpBound);
    this.canvas.addEventListener('pointerleave', this.onPointerLeaveBound);

    this.resize();
  }

  private getEffectiveExhibitPos(ex: ExhibitNode): Vec3Tuple {
    return DESK_EXHIBIT_OVERRIDES[ex.id]?.pos ?? ex.position;
  }

  private raycastNdc(ndcX: number, ndcY: number): RaycastHitInfo {
    this.pointerNdc.set(ndcX, ndcY);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.scene.children, true);
    for (const hit of hits) {
      if (!hit.object.visible) continue;
      let hidden = false;
      let p: THREE.Object3D | null = hit.object;
      while (p) {
        if (!p.visible) {
          hidden = true;
          break;
        }
        p = p.parent;
      }
      if (hidden) continue;

      const result = extractInteraction(hit.object);
      if (
        result.moduleId ||
        result.controlAction ||
        result.dependencyNodeId ||
        result.wheelEncoder ||
        result.interactiveScreen ||
        result.exhibitId
      ) {
        return {
          ...result,
          uv: hit.uv ? { u: hit.uv.x, v: hit.uv.y } : null,
          hitObject: hit.object,
        };
      }
    }
    return {
      moduleId: null,
      exhibitId: null,
      controlAction: null,
      dependencyNodeId: null,
      wheelEncoder: null,
      interactiveScreen: null,
      uv: null,
      hitObject: null,
    };
  }

  private raycastClient(clientX: number, clientY: number): RaycastHitInfo {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      return {
        moduleId: null,
        exhibitId: null,
        controlAction: null,
        dependencyNodeId: null,
        wheelEncoder: null,
        interactiveScreen: null,
        uv: null,
        hitObject: null,
      };
    }
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;
    return this.raycastNdc(ndcX, ndcY);
  }

  private raycastPointer(e: PointerEvent): RaycastHitInfo {
    return this.raycastClient(e.clientX, e.clientY);
  }

  private setCrosshairLabel(label: string | null): void {
    if (label !== this.crosshairLabel) {
      this.crosshairLabel = label;
      this.callbacks.onCrosshairTargetChange?.(label);
    }
  }

  private setDirectHoverLabel(label: string | null): void {
    if (label !== this.directHoverLabel) {
      this.directHoverLabel = label;
      this.callbacks.onDirectHoverLabel?.(label);
    }
  }

  public setPhoneShowingPairing(showing: boolean): void {
    this.phoneShowingPairing = showing;
  }

  private describeDirectInteraction(hit: RaycastHitInfo): string | null {
    if (hit.interactiveScreen && hit.uv && this.latestSnap) {
      const action =
        hit.interactiveScreen === 'phone'
          ? hitTestPhoneScreen(
              hit.uv.u,
              hit.uv.v,
              this.latestSnap,
              this.phoneShowingPairing
            )
          : hitTestLaptopScreen(hit.uv.u, hit.uv.v, this.latestSnap, this.mode);
      if (action.kind !== 'none' && action.label) {
        return action.label;
      }
    }

    if (hit.controlAction === 'k1-cw' || hit.controlAction === 'k1-ccw') {
      return 'Scroll · Turn K1 Nav · Click · Step K1';
    }
    if (hit.controlAction === 'k1-press' || hit.wheelEncoder === 'k1') {
      return 'Scroll · Turn K1 · Click · Screen · Hold 0.7s · Sleep';
    }
    if (hit.controlAction === 'k2-cw' || hit.controlAction === 'k2-ccw') {
      return 'Scroll · Turn K2 Volume · Click · Step K2';
    }
    if (hit.controlAction === 'k2-press' || hit.wheelEncoder === 'k2') {
      return 'Scroll · Turn K2 Volume · Click · Mute';
    }
    return null;
  }

  private describeTarget(hit: RaycastHitInfo): string | null {
    const directLabel = this.describeDirectInteraction(hit);
    if (directLabel) return directLabel;
    if (hit.controlAction === 'open-library') return 'Click · Talk to Aria & Open Library';
    if (hit.moduleId) return `Click · Isolate Module (${hit.moduleId.replace(/^mod-/, '')})`;
    if (hit.dependencyNodeId && this.mode === 'foundry') return `Click · Highlight ${hit.dependencyNodeId}`;
    if (hit.exhibitId) {
      const ex = this.exhibitLookup.get(hit.exhibitId);
      return ex ? `Click · Inspect ${ex.title}` : `Click · Inspect ${hit.exhibitId}`;
    }
    return null;
  }

  private handleWheelIntercept(e: WheelEvent): boolean {
    if (e.deltaY === 0) return false;

    const locked = this.controller.isPointerLocked();
    if (!locked && (e.clientX !== 0 || e.clientY !== 0)) {
      this.lastMouseClient.x = e.clientX;
      this.lastMouseClient.y = e.clientY;
    }

    const hit = locked
      ? this.raycastNdc(0, 0)
      : this.raycastClient(this.lastMouseClient.x, this.lastMouseClient.y);

    if (hit.wheelEncoder === 'k1') {
      this.callbacks.onInteractK1?.(e.deltaY < 0 ? 'cw' : 'ccw');
      return true;
    }
    if (hit.wheelEncoder === 'k2') {
      this.callbacks.onInteractK2?.(e.deltaY < 0 ? 'cw' : 'ccw');
      return true;
    }
    if (hit.interactiveScreen && hit.uv) {
      const handled =
        this.callbacks.onDirectScreenAction?.(
          hit.interactiveScreen,
          'wheel',
          hit.uv,
          e.deltaY
        ) ?? false;
      if (handled) {
        return true;
      }
    }
    return false;
  }

  private dispatchHit(hit: RaycastHitInfo, fromPointerLock: boolean): boolean {
    if (hit.interactiveScreen && hit.uv) {
      const handled =
        this.callbacks.onDirectScreenAction?.(
          hit.interactiveScreen,
          'click',
          hit.uv
        ) ?? false;
      if (handled) {
        return true;
      }
    }

    if (hit.moduleId) {
      if (fromPointerLock) this.controller.exitPointerLock();
      this.selectModule(hit.moduleId);
      this.callbacks.onSelectModule?.(hit.moduleId);
      return true;
    }

    if (hit.dependencyNodeId && this.mode === 'foundry') {
      const nextId =
        this.activeDepNodeId === hit.dependencyNodeId ? null : hit.dependencyNodeId;
      this.highlightDependencyNode(nextId);
      return true;
    }

    if (hit.controlAction === 'k1-cw') {
      this.callbacks.onInteractK1?.('cw');
      return true;
    }
    if (hit.controlAction === 'k1-ccw') {
      this.callbacks.onInteractK1?.('ccw');
      return true;
    }
    if (hit.controlAction === 'k1-press') {
      this.callbacks.onInteractK1?.('press');
      return true;
    }
    if (hit.controlAction === 'k2-cw') {
      this.callbacks.onInteractK2?.('cw');
      return true;
    }
    if (hit.controlAction === 'k2-ccw') {
      this.callbacks.onInteractK2?.('ccw');
      return true;
    }
    if (hit.controlAction === 'k2-press') {
      this.callbacks.onInteractK2?.('press');
      return true;
    }
    if (hit.controlAction === 'open-library') {
      if (fromPointerLock) this.controller.exitPointerLock();
      this.callbacks.onOpenLibrary?.();
      return true;
    }

    if (hit.exhibitId) {
      if (fromPointerLock) this.controller.exitPointerLock();
      this.callbacks.onSelectExhibit(hit.exhibitId);
      return true;
    }
    return false;
  }

  private startK1Hold(): void {
    this.cancelK1Hold();
    this.k1HoldActive = true;
    this.k1LongFired = false;
    this.k1HoldTimer = window.setTimeout(() => {
      this.k1HoldTimer = null;
      if (!this.k1HoldActive) return;
      this.k1LongFired = true;
      this.callbacks.onInteractK1?.('long');
    }, 700);
  }

  private cancelK1Hold(): void {
    if (this.k1HoldTimer !== null) {
      window.clearTimeout(this.k1HoldTimer);
      this.k1HoldTimer = null;
    }
    this.k1HoldActive = false;
  }

  private handlePointerDownIntercept(e: PointerEvent): boolean {
    this.lastMouseClient.x = e.clientX;
    this.lastMouseClient.y = e.clientY;
    const hit = this.raycastClient(e.clientX, e.clientY);

    // 1. Direct 3D Phone / Laptop screen slider drag, mute click, or pairing click
    if (hit.interactiveScreen && hit.uv && hit.hitObject && this.latestSnap) {
      const action =
        hit.interactiveScreen === 'phone'
          ? hitTestPhoneScreen(
              hit.uv.u,
              hit.uv.v,
              this.latestSnap,
              this.phoneShowingPairing
            )
          : hitTestLaptopScreen(hit.uv.u, hit.uv.v, this.latestSnap, this.mode);

      if (
        (action.kind === 'device-slider' || action.kind === 'session-slider') &&
        action.targetId
      ) {
        this.activeScreenDrag = {
          screen: hit.interactiveScreen,
          mesh: hit.hitObject,
          kind: action.kind,
          targetId: action.targetId,
        };
        this.suppressNextPointerUp = true;
        this.canvas.style.cursor = 'ew-resize';
        this.callbacks.onDirectScreenAction?.(
          hit.interactiveScreen,
          'drag',
          hit.uv,
          undefined,
          { kind: action.kind, targetId: action.targetId }
        );
        return true;
      }

      if (
        action.kind === 'device-mute' ||
        action.kind === 'session-mute' ||
        action.kind === 'toggle-pairing'
      ) {
        this.suppressNextPointerUp = true;
        this.callbacks.onDirectScreenAction?.(
          hit.interactiveScreen,
          'click',
          hit.uv
        );
        return true;
      }
    }

    // 2. K1 press-and-hold (700 ms = display sleep/wake, <700 ms = next screen)
    if (hit.controlAction === 'k1-press') {
      this.suppressNextPointerUp = true;
      this.startK1Hold();
      return true;
    }

    return false;
  }

  private handleActiveDragMove(e: PointerEvent): void {
    if (!this.activeScreenDrag) return;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    const hits = this.raycaster.intersectObject(this.activeScreenDrag.mesh, false);
    if (hits.length > 0 && hits[0].uv) {
      this.callbacks.onDirectScreenAction?.(
        this.activeScreenDrag.screen,
        'drag',
        { u: hits[0].uv.x, v: hits[0].uv.y },
        undefined,
        {
          kind: this.activeScreenDrag.kind,
          targetId: this.activeScreenDrag.targetId,
        }
      );
    }
  }

  private handleWindowPointerUp(): void {
    if (this.activeScreenDrag) {
      this.activeScreenDrag = null;
      this.canvas.style.cursor = 'pointer';
    }
    if (this.k1HoldActive) {
      const firedLong = this.k1LongFired;
      this.cancelK1Hold();
      if (!firedLong) {
        this.callbacks.onInteractK1?.('press');
      }
    }
  }

  private handleLockedPointerDown(e: PointerEvent): void {
    if (!this.controller.isPointerLocked()) return;
    if (e.button !== 0) return;
    const hit = this.raycastNdc(0, 0);
    if (hit.controlAction === 'k1-press') {
      this.startK1Hold();
      return;
    }
    this.dispatchHit(hit, true);
  }

  private handlePointerMove(e: PointerEvent): void {
    this.lastMouseClient.x = e.clientX;
    this.lastMouseClient.y = e.clientY;

    if (this.activeScreenDrag) {
      this.canvas.style.cursor = 'ew-resize';
      return;
    }
    if (this.controller.isPointerLocked()) return;
    if (this.controller.isPointerActive()) {
      this.canvas.style.cursor = 'grabbing';
      this.setDirectHoverLabel(null);
      return;
    }

    const now = performance.now();
    if (now - this.lastHoverCheckMs < 32) return;
    this.lastHoverCheckMs = now;

    const hit = this.raycastPointer(e);
    const {
      moduleId,
      exhibitId,
      controlAction,
      dependencyNodeId,
      wheelEncoder,
      interactiveScreen,
    } = hit;
    this.hoveredModuleId = moduleId;
    this.canvas.style.cursor =
      moduleId ||
      exhibitId ||
      controlAction ||
      dependencyNodeId ||
      wheelEncoder ||
      interactiveScreen
        ? 'pointer'
        : 'crosshair';

    this.setDirectHoverLabel(this.describeDirectInteraction(hit));

    if (exhibitId !== this.hoveredExhibitId) {
      this.hoveredExhibitId = exhibitId;
      this.callbacks.onHoverExhibit?.(exhibitId);

      if (exhibitId && this.chapter >= 2) {
        const ex = this.exhibitLookup.get(exhibitId);
        if (ex) {
          const eff = this.getEffectiveExhibitPos(ex);
          this.hoverBeacon.position.set(eff.x, 0.12, eff.z);
          this.hoverBeaconMat.color.set(ex.color);
          this.hoverBeacon.visible = true;
        }
      } else {
        this.hoverBeacon.visible = false;
      }
    }
  }

  private handlePointerUp(e: PointerEvent): void {
    if (this.suppressNextPointerUp) {
      this.suppressNextPointerUp = false;
      return;
    }
    if (this.controller.isPointerLocked()) return;
    this.canvas.style.cursor =
      this.hoveredExhibitId || this.hoveredModuleId ? 'pointer' : 'crosshair';
    if (e.button !== 0) return;
    if (this.controller.isDragging()) return;

    const hit = this.raycastPointer(e);
    const handled = this.dispatchHit(hit, false);
    if (!handled && !window.matchMedia('(pointer: coarse)').matches) {
      // Clicking open 3D space engages Counter-Strike-style FPS mouse look on desktop
      this.controller.requestPointerLock();
    }
  }

  public requestPointerLock(): void {
    this.controller.requestPointerLock();
  }

  public exitPointerLock(): void {
    this.controller.exitPointerLock();
  }

  public isPointerLocked(): boolean {
    return this.controller.isPointerLocked();
  }

  private clearHover(): void {
    this.hoveredModuleId = null;
    this.setDirectHoverLabel(null);
    if (this.hoveredExhibitId !== null) {
      this.hoveredExhibitId = null;
      this.hoverBeacon.visible = false;
      this.callbacks.onHoverExhibit?.(null);
    }
  }

  public setChapter(chapter: ChapterId): void {
    this.chapter = chapter;
    if (chapter === 1) {
      this.hoverBeacon.visible = false;
    }
    const preset = CHAPTER_CAMERAS[chapter];
    this.controller.flyTo(preset.pos, preset.lookAt, preset.duration);
  }

  public selectModule(moduleId: string | null): void {
    this.moduleStackRig.selectModule(moduleId);
  }

  public triggerModuleTestPulse(moduleId: string): void {
    this.moduleStackRig.triggerTestPulse(moduleId);
  }

  public setMode(mode: WorldMode): void {
    this.mode = mode;
  }

  public flyToExhibit(exhibitId: string): void {
    const ex = this.exhibitLookup.get(exhibitId);
    if (!ex) return;

    const override = DESK_EXHIBIT_OVERRIDES[exhibitId];
    const basePos = override ? override.pos : ex.position;
    const camOffset = override ? override.cameraOffset : ex.cameraOffset;
    const lookY = override ? override.lookY : basePos.y + 2.4;

    const targetPos: Vec3Tuple = {
      x: basePos.x + camOffset.x,
      y: basePos.y + camOffset.y,
      z: basePos.z + camOffset.z,
    };
    const lookAt: Vec3Tuple = {
      x: basePos.x,
      y: lookY,
      z: basePos.z,
    };
    this.controller.flyTo(targetPos, lookAt, 1.2);
  }

  public highlightDependencyNode(nodeId: string | null): void {
    this.activeDepNodeId = nodeId;
    this.harnessFoundryRig.highlightNode(nodeId);
  }

  public triggerHarnessVisual(effect: string): void {
    this.harnessFoundryRig.triggerEffect(effect);
  }

  public setStoryWaypoint(pos: Vec3Tuple | null, colorHex?: number): void {
    this.storyBeacon.setTarget(pos, colorHex);
  }

  public flyToPosition(
    pos: Vec3Tuple,
    lookAt: Vec3Tuple,
    durationSec = 1.25
  ): void {
    this.controller.flyTo(pos, lookAt, durationSec);
  }

  public setTourLaptopClosed(closed: boolean): void {
    this.tourCloseLaptop = closed;
  }

  public getPlayerPosition(): Vec3Tuple {
    return this.controller.getPosition();
  }

  public resize(): void {
    const parent = this.canvas.parentElement;
    const width = Math.max(1, parent ? parent.clientWidth : window.innerWidth);
    const height = Math.max(1, parent ? parent.clientHeight : window.innerHeight);
    const aspect = width / height;
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 0.85 ? 60 : 50;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  public update(dt: number, snap: VirtualDeckSnapshot): void {
    const safeDt = Math.min(Math.max(dt, 0.001), 0.05);
    this.elapsed += safeDt;
    this.latestSnap = snap;

    // 1. Update Player Controller
    this.controller.update(safeDt);
    const playerPos = this.controller.getPosition();

    // 1b. When FPS Pointer Lock is active, raycast from center crosshair;
    //     otherwise refresh live % readout when hovering a direct 3D screen/encoder control.
    const nowMs = performance.now();
    if (this.controller.isPointerLocked()) {
      if (nowMs - this.lastHoverCheckMs >= 40) {
        this.lastHoverCheckMs = nowMs;
        const centerHit = this.raycastNdc(0, 0);
        this.setCrosshairLabel(this.describeTarget(centerHit));
      }
    } else if (
      this.directHoverLabel !== null &&
      !this.controller.isPointerActive() &&
      nowMs - this.lastDirectRefreshMs >= 80
    ) {
      this.lastDirectRefreshMs = nowMs;
      const hoverHit = this.raycastClient(
        this.lastMouseClient.x,
        this.lastMouseClient.y
      );
      this.setDirectHoverLabel(this.describeDirectInteraction(hoverHit));
    }

    // 2. Smoothly lerp atmosphere, fog & lights to active WorldMode palette
    const targetPal = MODE_PALETTES[this.mode];
    const lerpRate = 1 - Math.exp(-3.8 * safeDt);

    this.bgColor.lerp(targetPal.sky, lerpRate);
    this.fog.color.copy(this.bgColor);
    this.fog.density = THREE.MathUtils.lerp(
      this.fog.density,
      this.chapter === 1 ? 0.0038 : targetPal.fogDensity,
      lerpRate
    );
    this.hemiLight.color.lerp(targetPal.hemiSky, lerpRate);
    this.hemiLight.groundColor.lerp(targetPal.hemiGround, lerpRate);
    this.hemiLight.intensity = THREE.MathUtils.lerp(
      this.hemiLight.intensity,
      targetPal.hemiIntensity,
      lerpRate
    );
    this.dirLight.color.lerp(targetPal.dirColor, lerpRate);
    this.dirLight.intensity = THREE.MathUtils.lerp(
      this.dirLight.intensity,
      targetPal.dirIntensity,
      lerpRate
    );
    this.rimLight.color.lerp(targetPal.rimColor, lerpRate);
    this.rimLight.intensity = THREE.MathUtils.lerp(
      this.rimLight.intensity,
      targetPal.rimIntensity,
      lerpRate
    );

    const showEcosystemTarget = this.chapter >= 4 ? 1 : 0;
    this.ecosystemReveal = THREE.MathUtils.lerp(
      this.ecosystemReveal,
      showEcosystemTarget,
      1 - Math.exp(-5.0 * safeDt)
    );
    const showEcosystem = this.ecosystemReveal > 0.015;

    this.libraryLight.intensity = showEcosystem
      ? (22 + Math.sin(this.elapsed * 2.5) * 3) * this.ecosystemReveal
      : 0;
    this.benchLight.intensity = this.chapter === 3 ? 18 : 10;

    // 3. Update progressive chapter rigs & compute automatic laptop lid sightline closing (Chapters 3 & 4 only)
    let shouldCloseLid = false;
    if (this.chapter >= 3 && this.activeScreenDrag?.screen !== 'laptop') {
      if (
        this.tourCloseLaptop ||
        this.chapter === 3 ||
        (this.chapter === 4 && this.mode !== 'studio') ||
        playerPos.z < -2.6
      ) {
        shouldCloseLid = true;
      } else {
        this.camera.getWorldDirection(this.tmpCamDir);
        if (this.tmpCamDir.z < -0.25) {
          const t = (-6.5 - playerPos.z) / this.tmpCamDir.z;
          if (t > 0 && t < 36) {
            const hitX = playerPos.x + this.tmpCamDir.x * t;
            const hitY = playerPos.y + this.tmpCamDir.y * t;
            if (
              Math.abs(hitX) < 6.4 &&
              hitY > 0.6 &&
              hitY < 7.8 &&
              (playerPos.z < 5.5 ||
                this.chapter >= 4 ||
                this.nearExhibitId === 'vmx-pavilion' ||
                this.nearExhibitId === 'embr-pavilion' ||
                this.nearExhibitId === 'harness-citadel')
            ) {
              shouldCloseLid = true;
            }
          }
        }
      }
    }

    this.deskRig.update(safeDt, this.elapsed, snap, this.mode, this.chapter, shouldCloseLid);
    this.deckRig.update(safeDt, this.elapsed, snap, this.chapter);
    this.webRig.update(safeDt, this.elapsed, snap, this.chapter);
    this.moduleStackRig.update(safeDt, this.elapsed, this.chapter === 3);

    // Chapter 4 ecosystem exhibits (VMX/Embr Pavilions, Grand Library, Verification Citadel/Renode/Foundry)
    this.pavilionsRig.group.visible = showEcosystem;
    this.libraryRig.group.visible = showEcosystem;
    this.harnessFoundryRig.group.visible = showEcosystem;
    this.bannersGroup.visible = this.chapter >= 4;

    if (showEcosystem) {
      const liftY = (1 - this.ecosystemReveal) * -2.8;
      this.pavilionsRig.group.position.y = liftY;
      this.libraryRig.group.position.y = liftY;
      this.harnessFoundryRig.group.position.y = liftY;

      this.pavilionsRig.update(safeDt, this.elapsed, snap);
      this.libraryRig.update(safeDt, this.elapsed, playerPos);
      this.harnessFoundryRig.update(safeDt, this.elapsed, this.mode);
    }

    // 4. Proximity detection (nearest exhibit within 12 units)
    let nearestId: string | null = null;
    let nearestDistSq = 12 * 12;
    for (const ex of EXHIBITS) {
      const effPos = this.getEffectiveExhibitPos(ex);
      const dx = playerPos.x - effPos.x;
      const dz = playerPos.z - effPos.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < nearestDistSq) {
        nearestDistSq = d2;
        nearestId = ex.id;
      }
    }
    if (nearestId !== this.nearExhibitId) {
      this.nearExhibitId = nearestId;
      this.callbacks.onNearZoneChange?.(nearestId);
    }

    // 5. Animate Zone Banners (Chapter 4), Hover Beacon & Ambient Motes
    if (this.bannersGroup.visible) {
      for (const b of this.banners) {
        b.sprite.position.y = b.baseY + Math.sin(this.elapsed * 1.4 + b.phase) * 0.22;
        const emphasized =
          b.exhibitId === this.hoveredExhibitId || b.exhibitId === this.nearExhibitId;
        const targetMult = emphasized ? 1.14 : 1.0;
        const nextX = THREE.MathUtils.lerp(
          b.sprite.scale.x,
          b.baseScaleX * targetMult,
          1 - Math.exp(-8 * safeDt)
        );
        const nextY = THREE.MathUtils.lerp(
          b.sprite.scale.y,
          b.baseScaleY * targetMult,
          1 - Math.exp(-8 * safeDt)
        );
        b.sprite.scale.set(nextX, nextY, 1);
      }
    }

    if (this.hoverBeacon.visible) {
      const pulse = 1 + Math.sin(this.elapsed * 5.2) * 0.06;
      this.hoverBeacon.scale.setScalar(pulse);
    }

    this.starPoints.visible = this.chapter >= 2;
    if (this.starPoints.visible) {
      this.starPoints.rotation.y = this.elapsed * 0.012;
    }

    this.storyBeacon.update(safeDt, this.elapsed, playerPos);

    // 6. Render frame
    this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    this.cancelK1Hold();
    this.canvas.removeEventListener('pointerdown', this.onPointerDownBound);
    this.canvas.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('pointermove', this.onWindowPointerMoveBound);
    this.canvas.removeEventListener('pointerup', this.onPointerUpBound);
    window.removeEventListener('pointerup', this.onWindowPointerUpBound);
    this.canvas.removeEventListener('pointerleave', this.onPointerLeaveBound);

    this.controller.dispose();
    this.deskRig.dispose();
    this.deckRig.dispose();
    this.webRig.dispose();
    this.moduleStackRig.dispose();
    this.pavilionsRig.dispose();
    this.libraryRig.dispose();
    this.harnessFoundryRig.dispose();
    this.storyBeacon.dispose();

    for (const d of this.extraDisposables) {
      d.dispose();
    }
    this.renderer.dispose();
  }
}
