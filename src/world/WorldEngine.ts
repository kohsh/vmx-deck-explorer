import * as THREE from 'three';
import { EXHIBITS } from '../data/knowledgeGraph.ts';
import type {
  ExhibitNode,
  Vec3Tuple,
  VirtualDeckSnapshot,
  WorldMode,
} from '../types.ts';
import { PlayerController } from './PlayerController.ts';
import { createArchitecturePavilions } from './exhibits/ArchitecturePavilions.ts';
import { createDeskAndMacBook } from './exhibits/DeskAndMacBook.ts';
import { createHardwareDeckBench } from './exhibits/HardwareDeckBench.ts';
import { createHarnessAndFoundry } from './exhibits/HarnessAndFoundry.ts';
import { createLibraryZone } from './exhibits/LibraryZone.ts';
import { createWebMixerIsland } from './exhibits/WebMixerIsland.ts';

export interface WorldCallbacks {
  onSelectExhibit: (exhibitId: string) => void;
  onHoverExhibit?: (exhibitId: string | null) => void;
  onNearZoneChange?: (exhibitId: string | null) => void;
  onInteractK1?: (action: 'cw' | 'ccw' | 'press') => void;
  onInteractK2?: (action: 'cw' | 'ccw' | 'press') => void;
  onOpenLibrary?: () => void;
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

const MODE_PALETTES: Record<WorldMode, ModePalette> = {
  studio: {
    sky: new THREE.Color(0x121826),
    fogDensity: 0.0068,
    hemiSky: new THREE.Color(0xb4d2ff),
    hemiGround: new THREE.Color(0x3a281c),
    hemiIntensity: 0.95,
    dirColor: new THREE.Color(0xfff1dc),
    dirIntensity: 1.85,
    rimColor: new THREE.Color(0x38bdf8),
    rimIntensity: 0.75,
  },
  harness: {
    sky: new THREE.Color(0x06151c),
    fogDensity: 0.0082,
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
    fogDensity: 0.0074,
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
  'macbook-host': 9.8,
  'audio-apps-stage': 6.8,
  'usb-wire-bridge': 4.4,
  'hardware-deck': 8.2,
  'bootloader-vault': 7.6,
  'web-mixer-island': 8.8,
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

  // Dark frosted pill background
  ctx.fillStyle = 'rgba(8, 13, 25, 0.88)';
  ctx.beginPath();
  ctx.roundRect(10, 12, 492, 104, 22);
  ctx.fill();

  ctx.strokeStyle = exhibit.color;
  ctx.lineWidth = 4;
  ctx.stroke();

  // Left color bar
  ctx.fillStyle = exhibit.color;
  ctx.beginPath();
  ctx.roundRect(24, 28, 10, 72, 5);
  ctx.fill();

  // Repo badge
  ctx.fillStyle = exhibit.color;
  ctx.font = 'bold 20px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'left';
  ctx.fillText(exhibit.repo.toUpperCase(), 50, 48);

  // Title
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

function extractInteraction(obj: THREE.Object3D | null): {
  exhibitId: string | null;
  controlAction: string | null;
  dependencyNodeId: string | null;
} {
  let curr: THREE.Object3D | null = obj;
  let exhibitId: string | null = null;
  let controlAction: string | null = null;
  let dependencyNodeId: string | null = null;
  while (curr) {
    if (!controlAction && typeof curr.userData.controlAction === 'string') {
      controlAction = curr.userData.controlAction;
    }
    if (!dependencyNodeId && typeof curr.userData.dependencyNodeId === 'string') {
      dependencyNodeId = curr.userData.dependencyNodeId;
    }
    if (!exhibitId && typeof curr.userData.exhibitId === 'string') {
      exhibitId = curr.userData.exhibitId;
    }
    if (exhibitId && controlAction && dependencyNodeId) break;
    curr = curr.parent;
  }
  return { exhibitId, controlAction, dependencyNodeId };
}

export class WorldEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly callbacks: WorldCallbacks;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controller: PlayerController;

  private readonly bgColor = new THREE.Color(0x121826);
  private readonly fog: THREE.FogExp2;

  private readonly hemiLight: THREE.HemisphereLight;
  private readonly dirLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly libraryLight: THREE.PointLight;

  private readonly deskRig: ReturnType<typeof createDeskAndMacBook>;
  private readonly deckRig: ReturnType<typeof createHardwareDeckBench>;
  private readonly webRig: ReturnType<typeof createWebMixerIsland>;
  private readonly pavilionsRig: ReturnType<typeof createArchitecturePavilions>;
  private readonly libraryRig: ReturnType<typeof createLibraryZone>;
  private readonly harnessFoundryRig: ReturnType<typeof createHarnessAndFoundry>;

  private readonly banners: ZoneBanner[] = [];
  private readonly hoverBeacon: THREE.Mesh;
  private readonly hoverBeaconMat: THREE.MeshBasicMaterial;
  private readonly starPoints: THREE.Points;
  private readonly extraDisposables: { dispose: () => void }[] = [];

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly exhibitLookup = new Map<string, ExhibitNode>();

  private mode: WorldMode = 'studio';
  private elapsed = 0;
  private hoveredExhibitId: string | null = null;
  private nearExhibitId: string | null = null;
  private activeDepNodeId: string | null = null;
  private lastHoverCheckMs = 0;

  private readonly onPointerMoveBound: (e: PointerEvent) => void;
  private readonly onPointerUpBound: (e: PointerEvent) => void;
  private readonly onPointerLeaveBound: () => void;

  constructor(
    canvas: HTMLCanvasElement,
    tftCanvas: HTMLCanvasElement,
    macCanvas: HTMLCanvasElement,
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
    this.renderer.toneMappingExposure = 1.16;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // 2. Scene & Fog
    this.scene = new THREE.Scene();
    this.scene.background = this.bgColor;
    this.fog = new THREE.FogExp2(this.bgColor.getHex(), MODE_PALETTES.studio.fogDensity);
    this.scene.fog = this.fog;

    // 3. Camera & PlayerController
    const aspect =
      this.canvas.clientWidth > 0 && this.canvas.clientHeight > 0
        ? this.canvas.clientWidth / this.canvas.clientHeight
        : window.innerWidth / Math.max(1, window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(52, aspect, 0.25, 220);
    this.controller = new PlayerController(this.camera, this.canvas);

    // 4. Rich Warm-Meets-Neon Lighting Rig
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
    this.dirLight.position.set(24, 42, 26);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(2048, 2048);
    this.dirLight.shadow.camera.near = 6;
    this.dirLight.shadow.camera.far = 135;
    const shadowSpan = 54;
    this.dirLight.shadow.camera.left = -shadowSpan;
    this.dirLight.shadow.camera.right = shadowSpan;
    this.dirLight.shadow.camera.top = shadowSpan;
    this.dirLight.shadow.camera.bottom = -shadowSpan;
    this.dirLight.shadow.bias = -0.0005;
    this.scene.add(this.dirLight);

    this.rimLight = new THREE.DirectionalLight(
      initPal.rimColor.getHex(),
      initPal.rimIntensity
    );
    this.rimLight.position.set(-28, 24, -36);
    this.scene.add(this.rimLight);

    // Warm golden Library sanctuary light
    this.libraryLight = new THREE.PointLight(0xfbbf24, 24, 30, 1.4);
    this.libraryLight.position.set(-10, 7.5, 24);
    this.scene.add(this.libraryLight);

    // Subtle cool accent point light over Hardware Deck & USB Highway
    const benchLight = new THREE.PointLight(0x38bdf8, 16, 28, 1.4);
    benchLight.position.set(8, 9, -6);
    this.scene.add(benchLight);

    // 5. Build all 6 modular exhibit rigs
    this.deskRig = createDeskAndMacBook(macCanvas);
    this.deckRig = createHardwareDeckBench(tftCanvas);
    this.webRig = createWebMixerIsland();
    this.pavilionsRig = createArchitecturePavilions();
    this.libraryRig = createLibraryZone();
    this.harnessFoundryRig = createHarnessAndFoundry();

    this.scene.add(
      this.deskRig.group,
      this.deckRig.group,
      this.webRig.group,
      this.pavilionsRig.group,
      this.libraryRig.group,
      this.harnessFoundryRig.group
    );

    // 6. Floating Zone Banners above all 10 exhibits
    for (let i = 0; i < EXHIBITS.length; i++) {
      const ex = EXHIBITS[i];
      const tex = createZoneBannerTexture(ex);
      const mat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
      });
      this.extraDisposables.push(tex, mat);

      const sprite = new THREE.Sprite(mat);
      const baseY = BANNER_HEIGHT_MAP[ex.id] ?? 8.2;
      const baseScaleX = 6.8;
      const baseScaleY = 1.7;
      sprite.scale.set(baseScaleX, baseScaleY, 1);
      sprite.position.set(ex.position.x, baseY, ex.position.z);
      sprite.userData.exhibitId = ex.id;
      this.scene.add(sprite);

      this.banners.push({
        exhibitId: ex.id,
        sprite,
        baseY,
        baseScaleX,
        baseScaleY,
        phase: i * 0.72,
      });
    }

    // 7. Floor Hover Highlight Ring
    const hoverGeo = new THREE.RingGeometry(4.6, 5.15, 48);
    this.hoverBeaconMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.extraDisposables.push(hoverGeo, this.hoverBeaconMat);
    this.hoverBeacon = new THREE.Mesh(hoverGeo, this.hoverBeaconMat);
    this.hoverBeacon.rotation.x = -Math.PI / 2;
    this.hoverBeacon.position.y = 0.14;
    this.hoverBeacon.visible = false;
    this.scene.add(this.hoverBeacon);

    // 8. Ambient Floating Twilight Dust / Starfield Motes
    const moteCount = 320;
    const positions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 140;
      positions[i * 3 + 1] = 3 + Math.random() * 44;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 140;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const dotTex = createGlowDotTexture();
    const starMat = new THREE.PointsMaterial({
      map: dotTex,
      size: 0.75,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.extraDisposables.push(starGeo, dotTex, starMat);
    this.starPoints = new THREE.Points(starGeo, starMat);
    this.scene.add(this.starPoints);

    // 9. Pointer Interaction Listeners
    this.onPointerMoveBound = (e) => this.handlePointerMove(e);
    this.onPointerUpBound = (e) => this.handlePointerUp(e);
    this.onPointerLeaveBound = () => this.clearHover();

    this.canvas.addEventListener('pointermove', this.onPointerMoveBound);
    this.canvas.addEventListener('pointerup', this.onPointerUpBound);
    this.canvas.addEventListener('pointerleave', this.onPointerLeaveBound);

    this.resize();
  }

  private raycastPointer(e: PointerEvent): {
    exhibitId: string | null;
    controlAction: string | null;
    dependencyNodeId: string | null;
  } {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      return { exhibitId: null, controlAction: null, dependencyNodeId: null };
    }
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.scene.children, true);
    for (const hit of hits) {
      if (!hit.object.visible) continue;
      // Skip objects inside hidden parent groups (e.g. inactive mode overlays)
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
      if (result.controlAction || result.dependencyNodeId || result.exhibitId) {
        return result;
      }
    }
    return { exhibitId: null, controlAction: null, dependencyNodeId: null };
  }

  private handlePointerMove(e: PointerEvent): void {
    if (this.controller.isPointerActive()) {
      this.canvas.style.cursor = 'grabbing';
      return;
    }

    const now = performance.now();
    if (now - this.lastHoverCheckMs < 32) return;
    this.lastHoverCheckMs = now;

    const { exhibitId, controlAction, dependencyNodeId } = this.raycastPointer(e);
    this.canvas.style.cursor =
      exhibitId || controlAction || dependencyNodeId ? 'pointer' : 'grab';

    if (exhibitId !== this.hoveredExhibitId) {
      this.hoveredExhibitId = exhibitId;
      this.callbacks.onHoverExhibit?.(exhibitId);

      if (exhibitId) {
        const ex = this.exhibitLookup.get(exhibitId);
        if (ex) {
          this.hoverBeacon.position.set(ex.position.x, 0.14, ex.position.z);
          this.hoverBeaconMat.color.set(ex.color);
          this.hoverBeacon.visible = true;
        }
      } else {
        this.hoverBeacon.visible = false;
      }
    }
  }

  private handlePointerUp(e: PointerEvent): void {
    this.canvas.style.cursor = this.hoveredExhibitId ? 'pointer' : 'grab';
    if (e.button !== 0) return;
    if (this.controller.isDragging()) return;

    const { exhibitId, controlAction, dependencyNodeId } = this.raycastPointer(e);

    if (dependencyNodeId && this.mode === 'foundry') {
      const nextId = this.activeDepNodeId === dependencyNodeId ? null : dependencyNodeId;
      this.highlightDependencyNode(nextId);
      return;
    }

    if (controlAction === 'k1-cw') {
      this.callbacks.onInteractK1?.('cw');
      return;
    }
    if (controlAction === 'k1-ccw') {
      this.callbacks.onInteractK1?.('ccw');
      return;
    }
    if (controlAction === 'k1-press') {
      this.callbacks.onInteractK1?.('press');
      return;
    }
    if (controlAction === 'k2-cw') {
      this.callbacks.onInteractK2?.('cw');
      return;
    }
    if (controlAction === 'k2-ccw') {
      this.callbacks.onInteractK2?.('ccw');
      return;
    }
    if (controlAction === 'k2-press') {
      this.callbacks.onInteractK2?.('press');
      return;
    }
    if (controlAction === 'open-library') {
      this.callbacks.onOpenLibrary?.();
      return;
    }

    if (exhibitId) {
      this.callbacks.onSelectExhibit(exhibitId);
    }
  }

  private clearHover(): void {
    if (this.hoveredExhibitId !== null) {
      this.hoveredExhibitId = null;
      this.hoverBeacon.visible = false;
      this.callbacks.onHoverExhibit?.(null);
    }
  }

  public setMode(mode: WorldMode): void {
    this.mode = mode;
  }

  public flyToExhibit(exhibitId: string): void {
    const ex = this.exhibitLookup.get(exhibitId);
    if (!ex) return;

    const targetPos: Vec3Tuple = {
      x: ex.position.x + ex.cameraOffset.x,
      y: ex.position.y + ex.cameraOffset.y,
      z: ex.position.z + ex.cameraOffset.z,
    };
    const lookAt: Vec3Tuple = {
      x: ex.position.x,
      y: ex.position.y + 2.4,
      z: ex.position.z,
    };
    this.controller.flyTo(targetPos, lookAt, 1.25);
  }

  public highlightDependencyNode(nodeId: string | null): void {
    this.activeDepNodeId = nodeId;
    this.harnessFoundryRig.highlightNode(nodeId);
  }

  public triggerHarnessVisual(effect: string): void {
    this.harnessFoundryRig.triggerEffect(effect);
  }

  public getPlayerPosition(): Vec3Tuple {
    return this.controller.getPosition();
  }

  public resize(): void {
    const parent = this.canvas.parentElement;
    const width = Math.max(1, parent ? parent.clientWidth : window.innerWidth);
    const height = Math.max(1, parent ? parent.clientHeight : window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  public update(dt: number, snap: VirtualDeckSnapshot): void {
    const safeDt = Math.min(Math.max(dt, 0.001), 0.05);
    this.elapsed += safeDt;

    // 1. Update Player Controller
    this.controller.update(safeDt);
    const playerPos = this.controller.getPosition();

    // 2. Smoothly lerp atmosphere, fog & lights to active WorldMode palette
    const targetPal = MODE_PALETTES[this.mode];
    const lerpRate = 1 - Math.exp(-3.8 * safeDt);

    this.bgColor.lerp(targetPal.sky, lerpRate);
    this.fog.color.copy(this.bgColor);
    this.fog.density = THREE.MathUtils.lerp(
      this.fog.density,
      targetPal.fogDensity,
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
    this.libraryLight.intensity = 22 + Math.sin(this.elapsed * 2.5) * 3;

    // 3. Update all 6 Exhibit Rigs
    this.deskRig.update(safeDt, this.elapsed, snap, this.mode);
    this.deckRig.update(safeDt, this.elapsed, snap);
    this.webRig.update(safeDt, this.elapsed, snap);
    this.pavilionsRig.update(safeDt, this.elapsed, snap);
    this.libraryRig.update(safeDt, this.elapsed, playerPos);
    this.harnessFoundryRig.update(safeDt, this.elapsed, this.mode);

    // 4. Proximity detection (nearest exhibit within 13 units)
    let nearestId: string | null = null;
    let nearestDistSq = 13 * 13;
    for (const ex of EXHIBITS) {
      const dx = playerPos.x - ex.position.x;
      const dz = playerPos.z - ex.position.z;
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

    // 5. Animate Zone Banners & Hover Beacon & Starfield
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

    if (this.hoverBeacon.visible) {
      const pulse = 1 + Math.sin(this.elapsed * 5.2) * 0.06;
      this.hoverBeacon.scale.setScalar(pulse);
    }

    this.starPoints.rotation.y = this.elapsed * 0.012;

    // 6. Render frame
    this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    this.canvas.removeEventListener('pointermove', this.onPointerMoveBound);
    this.canvas.removeEventListener('pointerup', this.onPointerUpBound);
    this.canvas.removeEventListener('pointerleave', this.onPointerLeaveBound);

    this.controller.dispose();
    this.deskRig.dispose();
    this.deckRig.dispose();
    this.webRig.dispose();
    this.pavilionsRig.dispose();
    this.libraryRig.dispose();
    this.harnessFoundryRig.dispose();

    for (const d of this.extraDisposables) {
      d.dispose();
    }
    this.renderer.dispose();
  }
}
