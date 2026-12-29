import * as THREE from 'three';
import { COMPOSABLE_MODULES } from '../../data/composableModules.ts';
import type { ComposableModuleSpec, RepoId } from '../../types.ts';

export interface ComposableModuleStackRig {
  group: THREE.Group;
  selectModule: (moduleId: string | null) => void;
  triggerTestPulse: (moduleId: string) => void;
  getModuleWorldPosition: (moduleId: string) => THREE.Vector3 | null;
  update: (dt: number, elapsed: number, visible: boolean) => void;
  dispose: () => void;
}

interface ModuleBlockVisual {
  spec: ComposableModuleSpec;
  pivot: THREE.Group;
  homePos: THREE.Vector3;
  targetZ: number;
  slabMat: THREE.MeshPhysicalMaterial;
  edgeMat: THREE.MeshStandardMaterial;
  faceMat: THREE.MeshBasicMaterial;
  railMesh: THREE.Mesh;
  railMat: THREE.MeshBasicMaterial;
  baseColor: THREE.Color;
}

interface StackEdgeVisual {
  from: string;
  to: string;
  curve: THREE.CatmullRomCurve3;
  tubeMat: THREE.MeshBasicMaterial;
  bead: THREE.Mesh;
  beadMat: THREE.MeshBasicMaterial;
  u: number;
  speed: number;
}

interface ActiveTestPulse {
  moduleId: string;
  age: number;
  duration: number;
}

const TIER_HEIGHTS: Record<number, number> = {
  0: 1.8,
  1: 4.2,
  2: 6.6,
  3: 9.0,
  4: 11.4,
};

const TIER_SIDE_LABELS: Record<number, { label: string; accent: string }> = {
  4: { label: 'UI', accent: '#38bdf8' },
  3: { label: 'SERVICES', accent: '#818cf8' },
  2: { label: 'AUDIO & C11', accent: '#34d399' },
  1: { label: 'EMBR SUBSYSTEMS', accent: '#fb923c' },
  0: { label: 'FOUNDATIONS', accent: '#f59e0b' },
};

function repoBadgeLabel(repo: RepoId): string {
  switch (repo) {
    case 'vmx-deck':
      return 'VMX-DECK';
    case 'vmx':
      return 'VMX';
    case 'embr':
      return 'EMBR';
    case 'third-party':
      return '3RD-PARTY';
  }
}

function createModuleFaceTexture(
  mod: ComposableModuleSpec,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 224;
  const ctx = canvas.getContext('2d')!;

  // Sleek frosted dark glass face backing
  const bgGrad = ctx.createLinearGradient(0, 0, 512, 224);
  bgGrad.addColorStop(0, 'rgba(11, 17, 30, 0.96)');
  bgGrad.addColorStop(1, 'rgba(18, 27, 46, 0.94)');
  ctx.fillStyle = bgGrad;
  ctx.beginPath();
  ctx.roundRect(6, 6, 500, 212, 18);
  ctx.fill();

  // Subtle top specular highlight
  const topGrad = ctx.createLinearGradient(0, 6, 0, 74);
  topGrad.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
  topGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = topGrad;
  ctx.beginPath();
  ctx.roundRect(8, 8, 496, 66, 16);
  ctx.fill();

  // Crisp accent border
  ctx.strokeStyle = mod.color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(8, 8, 496, 208, 16);
  ctx.stroke();

  // Left vertical accent bar
  ctx.fillStyle = mod.color;
  ctx.beginPath();
  ctx.roundRect(22, 26, 8, 172, 4);
  ctx.fill();

  // Top row: Repo badge + Language pill
  const repoTxt = repoBadgeLabel(mod.repo);
  ctx.font = 'bold 17px ui-monospace, SFMono-Regular, monospace';
  const repoW = Math.max(96, ctx.measureText(repoTxt).width + 24);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
  ctx.beginPath();
  ctx.roundRect(44, 24, repoW, 30, 8);
  ctx.fill();
  ctx.strokeStyle = mod.color;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = mod.color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(repoTxt, 56, 39);

  if (mod.language) {
    ctx.font = '600 15px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = '#94a3b8';
    ctx.textAlign = 'right';
    const shortLang =
      mod.language.length > 26 ? `${mod.language.slice(0, 24)}…` : mod.language;
    ctx.fillText(shortLang, 484, 39, 430 - repoW);
  }

  // Primary CMake target title
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f8fafc';
  const targetSize =
    mod.cmakeTarget.length > 24 ? 23 : mod.cmakeTarget.length > 18 ? 27 : 31;
  ctx.font = `bold ${targetSize}px ui-monospace, SFMono-Regular, monospace`;
  ctx.fillText(mod.cmakeTarget, 44, 96, 440);

  // Display name subtitle
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 20px system-ui, -apple-system, sans-serif';
  const subtitle =
    mod.displayName.length > 36
      ? `${mod.displayName.slice(0, 34)}…`
      : mod.displayName;
  ctx.fillText(subtitle, 44, 134, 440);

  // Bottom verification & seam badges
  const suiteCount = mod.unitSuites.length;
  const fuzzCount = mod.fuzzTargets.length;
  const suiteText =
    suiteCount > 0
      ? `${suiteCount} ${suiteCount === 1 ? 'unit suite' : 'unit suites'}`
      : 'verified target';
  const badgeLabel = fuzzCount > 0 ? `${suiteText} · ${fuzzCount} fuzz` : suiteText;

  ctx.font = 'bold 16px ui-monospace, SFMono-Regular, monospace';
  const badgeW = Math.min(340, ctx.measureText(badgeLabel).width + 36);
  ctx.fillStyle = 'rgba(16, 185, 129, 0.16)';
  ctx.beginPath();
  ctx.roundRect(44, 162, badgeW, 34, 9);
  ctx.fill();
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.65)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Green verification dot
  ctx.fillStyle = '#34d399';
  ctx.beginPath();
  ctx.arc(62, 179, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#a7f3d0';
  ctx.fillText(badgeLabel, 76, 179);

  // Dependency count pill on bottom right
  const depText =
    mod.dependsOn.length === 0
      ? 'LEAF'
      : `${mod.dependsOn.length} ${mod.dependsOn.length === 1 ? 'dep' : 'deps'}`;
  ctx.fillStyle = '#64748b';
  ctx.font = '600 15px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'right';
  ctx.fillText(depText, 484, 179);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createTierSideLabelTexture(
  tierNum: number,
  label: string,
  accent: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgba(10, 15, 28, 0.9)';
  ctx.beginPath();
  ctx.roundRect(6, 10, 372, 76, 14);
  ctx.fill();

  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = accent;
  ctx.font = 'bold 18px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`T${tierNum}`, 22, 48);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
  ctx.fillText(label, 68, 48);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createSpotlightPlaqueTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 448;
  canvas.height = 80;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgba(6, 24, 22, 0.92)';
  ctx.beginPath();
  ctx.roundRect(6, 8, 436, 64, 14);
  ctx.fill();

  ctx.strokeStyle = '#34d399';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = '#34d399';
  ctx.font = 'bold 22px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ISOLATED TEST SEAM · MOCK/FAKE BOUNDARY', 224, 41);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function tagModule(root: THREE.Object3D, moduleId: string): void {
  root.userData.moduleId = moduleId;
  root.traverse((child) => {
    child.userData.moduleId = moduleId;
  });
}

export function createComposableModuleStack(
  maxAnisotropy = 4
): ComposableModuleStackRig {
  const group = new THREE.Group();
  group.name = 'ComposableModuleStackRig';
  // Centered at (0, 0, -16) so world tier Y positions sit cleanly at 1.8..11.4
  group.position.set(0, 0, -16);
  group.visible = false;

  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // =========================================================================
  // 1. ARCHITECTURAL GLASS & BRUSHED ALUMINUM STACK FRAME
  // =========================================================================
  const frameAluMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xb8c4d4,
      roughness: 0.28,
      metalness: 0.88,
    })
  );
  const darkBaseMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x111726,
      roughness: 0.35,
      metalness: 0.65,
    })
  );
  const shelfGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x94a3b8,
      emissive: 0x1e293b,
      emissiveIntensity: 0.2,
      roughness: 0.1,
      metalness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      transparent: true,
      opacity: 0.26,
    })
  );
  const railEdgeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x64748b,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.28,
      roughness: 0.25,
      metalness: 0.85,
    })
  );

  // Sleek low architectural base plinth
  const plinth = new THREE.Mesh(
    track(new THREE.BoxGeometry(25.2, 0.42, 4.4)),
    darkBaseMat
  );
  plinth.position.set(0, 0.21, 0);
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  group.add(plinth);

  const plinthTrim = new THREE.Mesh(
    track(new THREE.BoxGeometry(25.4, 0.08, 4.55)),
    frameAluMat
  );
  plinthTrim.position.set(0, 0.44, 0);
  group.add(plinthTrim);

  // Slim twin brushed-aluminum vertical architectural columns at x = ±12.1
  const colGeo = track(new THREE.CylinderGeometry(0.16, 0.18, 12.6, 16));
  const capGeo = track(new THREE.CylinderGeometry(0.28, 0.28, 0.18, 16));
  for (const sx of [-12.1, 12.1]) {
    const col = new THREE.Mesh(colGeo, frameAluMat);
    col.position.set(sx, 6.5, -0.35);
    col.castShadow = true;
    group.add(col);

    const topCap = new THREE.Mesh(capGeo, frameAluMat);
    topCap.position.set(sx, 12.85, -0.35);
    group.add(topCap);
  }

  // Horizontal glass tier shelves + side tier label plates
  const shelfGeo = track(new THREE.BoxGeometry(24.0, 0.08, 2.2));
  const shelfFrontEdgeGeo = track(new THREE.BoxGeometry(24.0, 0.06, 0.06));
  const sideLabelGeo = track(new THREE.PlaneGeometry(3.4, 0.85));

  for (let t = 0; t <= 4; t++) {
    const tierY = TIER_HEIGHTS[t];
    const shelfY = tierY - 0.82;

    const shelf = new THREE.Mesh(shelfGeo, shelfGlassMat);
    shelf.position.set(0, shelfY, -0.05);
    group.add(shelf);

    const frontEdge = new THREE.Mesh(shelfFrontEdgeGeo, railEdgeMat);
    frontEdge.position.set(0, shelfY, 1.06);
    group.add(frontEdge);

    const sideInfo = TIER_SIDE_LABELS[t];
    const sideTex = track(
      createTierSideLabelTexture(t, sideInfo.label, sideInfo.accent, maxAnisotropy)
    );
    const sidePlate = new THREE.Mesh(
      sideLabelGeo,
      track(
        new THREE.MeshBasicMaterial({
          map: sideTex,
          transparent: true,
        })
      )
    );
    sidePlate.position.set(-14.2, tierY, 0.15);
    group.add(sidePlate);
  }

  // =========================================================================
  // 2. MODULE BLOCKS (5 TIERS, DYNAMICALLY LAID OUT FROM COMPOSABLE_MODULES)
  // =========================================================================
  const blocksById = new Map<string, ModuleBlockVisual>();
  const modulesByTier = new Map<number, ComposableModuleSpec[]>();
  for (const mod of COMPOSABLE_MODULES) {
    const list = modulesByTier.get(mod.tier) ?? [];
    list.push(mod);
    modulesByTier.set(mod.tier, list);
  }

  const railSlideGeo = track(new THREE.BoxGeometry(0.14, 0.06, 3.6));

  for (let tier = 0; tier <= 4; tier++) {
    const mods = modulesByTier.get(tier) ?? [];
    if (mods.length === 0) continue;

    const tierY = TIER_HEIGHTS[tier] ?? 1.8 + tier * 2.4;
    const maxSpan = 22.4;
    const gap = 0.56;
    const blockW = Math.min(
      5.8,
      Math.max(3.4, (maxSpan - gap * (mods.length - 1)) / mods.length)
    );
    const step = blockW + gap;
    const totalW = step * (mods.length - 1);

    for (let i = 0; i < mods.length; i++) {
      const mod = mods[i];
      const x = -totalW * 0.5 + i * step;
      const homePos = new THREE.Vector3(x, tierY, 0);
      const baseColor = new THREE.Color(mod.color);

      // Subtle glowing extraction rail on the shelf (lights up when block slides forward)
      const railMat = track(
        new THREE.MeshBasicMaterial({
          color: 0x34d399,
          transparent: true,
          opacity: 0.0,
          depthWrite: false,
        })
      );
      const railMesh = new THREE.Mesh(railSlideGeo, railMat);
      railMesh.position.set(x, tierY - 0.78, 1.8);
      group.add(railMesh);

      const pivot = new THREE.Group();
      pivot.position.copy(homePos);

      // Translucent anodized-glass body slab
      const slabMat = track(
        new THREE.MeshPhysicalMaterial({
          color: 0x111a2c,
          emissive: baseColor.clone(),
          emissiveIntensity: 0.16,
          roughness: 0.14,
          metalness: 0.2,
          clearcoat: 1.0,
          clearcoatRoughness: 0.1,
          transparent: true,
          opacity: 0.9,
        })
      );
      const slab = new THREE.Mesh(
        track(new THREE.BoxGeometry(blockW, 1.44, 1.56)),
        slabMat
      );
      slab.castShadow = true;
      slab.receiveShadow = true;
      pivot.add(slab);

      // Machined aluminum top & bottom structural cap trims
      const capStripGeo = track(new THREE.BoxGeometry(blockW + 0.06, 0.08, 1.62));
      const topStrip = new THREE.Mesh(capStripGeo, frameAluMat);
      topStrip.position.y = 0.73;
      const botStrip = new THREE.Mesh(capStripGeo, frameAluMat);
      botStrip.position.y = -0.73;
      pivot.add(topStrip, botStrip);

      // Glowing repo accent edge lights on left & right sides
      const edgeMat = track(
        new THREE.MeshStandardMaterial({
          color: baseColor.clone(),
          emissive: baseColor.clone(),
          emissiveIntensity: 1.15,
          roughness: 0.2,
          metalness: 0.3,
          transparent: true,
          opacity: 0.95,
        })
      );
      const edgeGeo = track(new THREE.BoxGeometry(0.075, 1.38, 1.6));
      const leftEdge = new THREE.Mesh(edgeGeo, edgeMat);
      leftEdge.position.x = -blockW * 0.5 - 0.02;
      const rightEdge = new THREE.Mesh(edgeGeo, edgeMat);
      rightEdge.position.x = blockW * 0.5 + 0.02;
      pivot.add(leftEdge, rightEdge);

      // High-DPI front canvas label plate
      const faceTex = track(createModuleFaceTexture(mod, maxAnisotropy));
      const faceMat = track(
        new THREE.MeshBasicMaterial({
          map: faceTex,
          transparent: true,
          opacity: 1.0,
        })
      );
      const facePlate = new THREE.Mesh(
        track(new THREE.PlaneGeometry(blockW - 0.14, 1.32)),
        faceMat
      );
      facePlate.position.z = 0.795;
      pivot.add(facePlate);

      tagModule(pivot, mod.id);
      group.add(pivot);

      blocksById.set(mod.id, {
        spec: mod,
        pivot,
        homePos,
        targetZ: 0,
        slabMat,
        edgeMat,
        faceMat,
        railMesh,
        railMat,
        baseColor,
      });
    }
  }

  // =========================================================================
  // 3. DEPENDENCY SEAM TUBES & DIRECTIONAL DATA BEADS
  // =========================================================================
  const edges: StackEdgeVisual[] = [];
  const beadGeo = track(new THREE.SphereGeometry(0.11, 10, 10));

  for (let i = 0; i < COMPOSABLE_MODULES.length; i++) {
    const mod = COMPOSABLE_MODULES[i];
    const fromBlock = blocksById.get(mod.id);
    if (!fromBlock) continue;

    for (let j = 0; j < mod.dependsOn.length; j++) {
      const depId = mod.dependsOn[j];
      const toBlock = blocksById.get(depId);
      if (!toBlock) continue;

      const start = fromBlock.homePos.clone().add(new THREE.Vector3(0, -0.7, -0.55));
      const end = toBlock.homePos.clone().add(new THREE.Vector3(0, 0.7, -0.55));
      const mid = start.clone().lerp(end, 0.5);
      // Bow gently backward behind the glass shelves so wires stay uncluttered
      mid.z -= 1.0 + Math.abs(start.x - end.x) * 0.08;

      const curve = new THREE.CatmullRomCurve3([start, mid, end]);
      const tubeGeo = track(new THREE.TubeGeometry(curve, 24, 0.055, 6, false));
      const tubeMat = track(
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.16,
          depthWrite: false,
        })
      );
      const tube = new THREE.Mesh(tubeGeo, tubeMat);
      group.add(tube);

      const beadMat = track(
        new THREE.MeshBasicMaterial({
          color: 0x34d399,
          transparent: true,
          opacity: 0,
        })
      );
      const bead = new THREE.Mesh(beadGeo, beadMat);
      bead.visible = false;
      group.add(bead);

      edges.push({
        from: mod.id,
        to: depId,
        curve,
        tubeMat,
        bead,
        beadMat,
        u: ((i * 7 + j * 3) % 10) / 10,
        speed: 0.42 + ((i + j) % 3) * 0.09,
      });
    }
  }

  // =========================================================================
  // 4. ISOLATED TEST SEAM SPOTLIGHT PEDESTAL (GLIDES UNDER SELECTED MODULE)
  // =========================================================================
  const spotlightGroup = new THREE.Group();
  spotlightGroup.position.set(0, 6.6 - 0.96, 3.6);
  spotlightGroup.visible = false;

  const spotOuterMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    })
  );
  const spotOuterRing = new THREE.Mesh(
    track(new THREE.TorusGeometry(2.45, 0.06, 10, 48)),
    spotOuterMat
  );
  spotOuterRing.rotation.x = Math.PI / 2;
  spotlightGroup.add(spotOuterRing);

  const spotInnerMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
    })
  );
  const spotInnerRing = new THREE.Mesh(
    track(new THREE.TorusGeometry(1.9, 0.04, 8, 40)),
    spotInnerMat
  );
  spotInnerRing.rotation.x = Math.PI / 2;
  spotInnerRing.position.y = 0.04;
  spotlightGroup.add(spotInnerRing);

  const spotDiscMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const spotDisc = new THREE.Mesh(
    track(new THREE.CircleGeometry(2.4, 40)),
    spotDiscMat
  );
  spotDisc.rotation.x = -Math.PI / 2;
  spotDisc.position.y = -0.02;
  spotlightGroup.add(spotDisc);

  const spotPlaque = new THREE.Mesh(
    track(new THREE.PlaneGeometry(4.4, 0.78)),
    track(
      new THREE.MeshBasicMaterial({
        map: track(createSpotlightPlaqueTexture(maxAnisotropy)),
        transparent: true,
      })
    )
  );
  spotPlaque.position.set(0, -0.58, 1.35);
  spotlightGroup.add(spotPlaque);

  group.add(spotlightGroup);

  // =========================================================================
  // 5. EMERALD TEST-PROBE SHOCKWAVE & ORBITING PARTICLES
  // =========================================================================
  const pulseGroup = new THREE.Group();
  pulseGroup.visible = false;

  const waveRing1Mat = track(
    new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    })
  );
  const waveRing1 = new THREE.Mesh(
    track(new THREE.TorusGeometry(1.0, 0.09, 10, 40)),
    waveRing1Mat
  );
  waveRing1.rotation.x = Math.PI / 2;
  pulseGroup.add(waveRing1);

  const waveRing2Mat = track(
    new THREE.MeshBasicMaterial({
      color: 0x6ee7b7,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    })
  );
  const waveRing2 = new THREE.Mesh(
    track(new THREE.TorusGeometry(1.0, 0.06, 10, 40)),
    waveRing2Mat
  );
  pulseGroup.add(waveRing2);

  const orbPartGeo = track(new THREE.OctahedronGeometry(0.14, 0));
  const orbPartMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.95,
    })
  );
  const orbitParticles: { mesh: THREE.Mesh; angle: number; yOff: number; radius: number }[] = [];
  for (let i = 0; i < 18; i++) {
    const pMesh = new THREE.Mesh(orbPartGeo, orbPartMat);
    pulseGroup.add(pMesh);
    orbitParticles.push({
      mesh: pMesh,
      angle: (i / 18) * Math.PI * 2,
      yOff: ((i % 3) - 1) * 0.45,
      radius: 1.85 + (i % 4) * 0.38,
    });
  }
  group.add(pulseGroup);

  // =========================================================================
  // INTERACTION STATE
  // =========================================================================
  let selectedModuleId: string | null = null;
  let activePulse: ActiveTestPulse | null = null;
  let revealProgress = 0;
  const spotTargetPos = new THREE.Vector3(0, 6.6 - 0.96, 3.6);
  const emeraldColor = new THREE.Color(0x10b981);

  function selectModule(moduleId: string | null): void {
    selectedModuleId = moduleId && blocksById.has(moduleId) ? moduleId : null;
    if (selectedModuleId) {
      const b = blocksById.get(selectedModuleId)!;
      spotTargetPos.set(b.homePos.x, b.homePos.y - 0.92, 3.6);
    }
  }

  function triggerTestPulse(moduleId: string): void {
    if (!blocksById.has(moduleId)) return;
    selectedModuleId = moduleId;
    const b = blocksById.get(moduleId)!;
    spotTargetPos.set(b.homePos.x, b.homePos.y - 0.92, 3.6);
    activePulse = {
      moduleId,
      age: 0,
      duration: 2.2,
    };
    pulseGroup.visible = true;
  }

  function getModuleWorldPosition(moduleId: string): THREE.Vector3 | null {
    const b = blocksById.get(moduleId);
    if (!b) return null;
    const out = new THREE.Vector3();
    b.pivot.getWorldPosition(out);
    return out;
  }

  // =========================================================================
  // UPDATE LOOP
  // =========================================================================
  function update(dt: number, elapsed: number, visible: boolean): void {
    const targetReveal = visible ? 1 : 0;
    revealProgress = THREE.MathUtils.lerp(
      revealProgress,
      targetReveal,
      1 - Math.exp(-5.5 * dt)
    );
    group.visible = revealProgress > 0.015;
    if (!group.visible) return;

    // Subtle architectural rise on chapter unveil
    group.position.y = (1 - revealProgress) * -2.2;
    const sc = 0.92 + revealProgress * 0.08;
    group.scale.setScalar(sc);

    // Determine direct dependencies and upstream dependents of selected module
    const directDeps = new Set<string>();
    const directParents = new Set<string>();
    if (selectedModuleId) {
      const sel = blocksById.get(selectedModuleId);
      if (sel) {
        for (const d of sel.spec.dependsOn) directDeps.add(d);
      }
      for (const b of blocksById.values()) {
        if (b.spec.dependsOn.includes(selectedModuleId)) {
          directParents.add(b.spec.id);
        }
      }
    }

    const slideLerp = 1 - Math.exp(-7.5 * dt);
    const pulseActive = activePulse !== null;
    const pulseModuleId = activePulse?.moduleId ?? null;
    let pulseIntensity = 0;

    if (activePulse) {
      activePulse.age += dt;
      const t = activePulse.age / activePulse.duration;
      if (t >= 1) {
        activePulse = null;
        pulseGroup.visible = false;
      } else {
        pulseIntensity = Math.sin(t * Math.PI);
        const targetBlock = blocksById.get(activePulse.moduleId);
        if (targetBlock) {
          pulseGroup.position.copy(targetBlock.pivot.position);
          const ringScale1 = 0.9 + (1 - Math.pow(1 - t, 3)) * 3.8;
          waveRing1.scale.setScalar(ringScale1);
          waveRing1Mat.opacity = (1 - t) * 0.95;

          const t2 = (t * 1.4) % 1;
          const ringScale2 = 0.8 + t2 * 3.0;
          waveRing2.scale.setScalar(ringScale2);
          waveRing2.rotation.y = elapsed * 2.4;
          waveRing2.rotation.x = Math.PI * 0.35 + Math.sin(elapsed * 3) * 0.3;
          waveRing2Mat.opacity = (1 - t2) * (1 - t) * 0.85;

          orbPartMat.opacity = (1 - t * 0.7) * 0.95;
          for (const op of orbitParticles) {
            const a = op.angle + elapsed * 3.6;
            const r = op.radius + Math.sin(elapsed * 6 + op.angle) * 0.28;
            op.mesh.position.set(
              Math.cos(a) * r * 1.35,
              op.yOff + Math.sin(elapsed * 5 + op.angle * 2) * 0.25,
              Math.sin(a) * r * 0.75
            );
            op.mesh.rotation.y = elapsed * 4;
          }
        }
      }
    }

    // Animate module blocks
    for (const b of blocksById.values()) {
      const isSelected = b.spec.id === selectedModuleId;
      const isRelated =
        isSelected ||
        directDeps.has(b.spec.id) ||
        directParents.has(b.spec.id);
      const isPulsing = pulseActive && b.spec.id === pulseModuleId;

      b.targetZ = isSelected ? 3.6 : directDeps.has(b.spec.id) ? 0.5 : 0;
      b.pivot.position.z = THREE.MathUtils.lerp(
        b.pivot.position.z,
        b.targetZ,
        slideLerp
      );

      // Gentle hover breathing for selected block
      const floatY = isSelected ? Math.sin(elapsed * 2.4) * 0.08 : 0;
      b.pivot.position.y = THREE.MathUtils.lerp(
        b.pivot.position.y,
        b.homePos.y + floatY,
        slideLerp
      );

      const dimmed = selectedModuleId !== null && !isRelated;
      const targetSlabOpacity = dimmed ? 0.24 : isSelected ? 0.96 : 0.88;
      const targetFaceOpacity = dimmed ? 0.28 : 1.0;
      const targetEmissive = isPulsing
        ? 0.75 + pulseIntensity * 0.9
        : isSelected
          ? 0.42
          : dimmed
            ? 0.03
            : 0.16;

      b.slabMat.opacity = THREE.MathUtils.lerp(
        b.slabMat.opacity,
        targetSlabOpacity,
        slideLerp
      );
      b.faceMat.opacity = THREE.MathUtils.lerp(
        b.faceMat.opacity,
        targetFaceOpacity,
        slideLerp
      );
      b.slabMat.emissiveIntensity = THREE.MathUtils.lerp(
        b.slabMat.emissiveIntensity,
        targetEmissive,
        slideLerp
      );

      if (isPulsing) {
        b.edgeMat.emissive.lerp(emeraldColor, slideLerp * 1.5);
        b.edgeMat.emissiveIntensity = 1.8 + pulseIntensity * 1.4;
      } else {
        b.edgeMat.emissive.lerp(b.baseColor, slideLerp);
        b.edgeMat.emissiveIntensity = dimmed ? 0.15 : isSelected ? 1.75 : 1.05;
      }

      b.railMat.opacity = THREE.MathUtils.lerp(
        b.railMat.opacity,
        isSelected ? 0.72 : 0.0,
        slideLerp
      );
    }

    // Animate Isolated Test Seam Spotlight
    spotlightGroup.visible = selectedModuleId !== null;
    if (selectedModuleId !== null) {
      spotlightGroup.position.lerp(spotTargetPos, slideLerp);
      spotOuterRing.rotation.z = elapsed * 0.55;
      spotInnerRing.rotation.z = -elapsed * 0.85;
      const spotPulse = 1 + Math.sin(elapsed * 3.8) * 0.035 + pulseIntensity * 0.12;
      spotOuterRing.scale.setScalar(spotPulse);
      spotOuterMat.opacity = 0.72 + Math.sin(elapsed * 4.2) * 0.18 + pulseIntensity * 0.15;
    }

    // Animate dependency seam tubes & beads
    for (const e of edges) {
      const isOutgoing = selectedModuleId !== null && e.from === selectedModuleId;
      const isIncoming = selectedModuleId !== null && e.to === selectedModuleId;
      const isHighlighted = isOutgoing || isIncoming;

      let targetOpacity = 0.15;
      if (selectedModuleId !== null) {
        targetOpacity = isOutgoing ? 0.94 : isIncoming ? 0.78 : 0.04;
      }
      e.tubeMat.opacity = THREE.MathUtils.lerp(
        e.tubeMat.opacity,
        targetOpacity,
        slideLerp
      );

      if (isOutgoing) {
        e.tubeMat.color.setHex(
          pulseActive && e.from === pulseModuleId ? 0x10b981 : 0x34d399
        );
        e.beadMat.color.setHex(0x6ee7b7);
      } else if (isIncoming) {
        e.tubeMat.color.setHex(0x38bdf8);
        e.beadMat.color.setHex(0x7dd3fc);
      } else {
        e.tubeMat.color.setHex(0x475569);
      }

      e.bead.visible = isHighlighted;
      if (isHighlighted) {
        const boost =
          pulseActive && e.from === pulseModuleId ? 2.6 : 1.0;
        e.u = (e.u + e.speed * boost * dt) % 1;
        e.curve.getPoint(e.u, e.bead.position);
        e.beadMat.opacity = 0.95;
      }
    }
  }

  function dispose(): void {
    for (const d of disposables) {
      d.dispose();
    }
  }

  return {
    group,
    selectModule,
    triggerTestPulse,
    getModuleWorldPosition,
    update,
    dispose,
  };
}
