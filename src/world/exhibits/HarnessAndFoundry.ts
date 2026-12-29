import * as THREE from 'three';
import {
  DEPENDENCY_EDGES,
  DEPENDENCY_NODES,
} from '../../data/knowledgeGraph.ts';
import type { RepoId, WorldMode } from '../../types.ts';

export interface HarnessAndFoundryRig {
  group: THREE.Group;
  update: (dt: number, elapsed: number, mode: WorldMode) => void;
  highlightNode: (nodeId: string | null) => void;
  triggerEffect: (effect: string) => void;
  dispose: () => void;
}

interface FoundryNodeVisual {
  id: string;
  group: THREE.Group;
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  spriteMat: THREE.SpriteMaterial;
  baseY: number;
  phase: number;
}

interface FoundryEdgeVisual {
  from: string;
  to: string;
  tubeMat: THREE.MeshBasicMaterial;
  bead: THREE.Mesh;
  beadMat: THREE.MeshBasicMaterial;
  curve: THREE.CatmullRomCurve3;
  u: number;
  speed: number;
}

interface ActiveEffectWave {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  duration: number;
  maxScale: number;
  spinSpeed: number;
}

function tagExhibit(root: THREE.Object3D, exhibitId: string): void {
  root.userData.exhibitId = exhibitId;
  root.traverse((child) => {
    child.userData.exhibitId = exhibitId;
  });
}

function createBadgeTexture(text: string, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 68;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgba(7, 12, 24, 0.92)';
  ctx.beginPath();
  ctx.roundRect(6, 6, 308, 56, 10);
  ctx.fill();

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 20px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 160, 35);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function repoColorHex(repo: RepoId): { num: number; hex: string } {
  switch (repo) {
    case 'vmx-deck':
      return { num: 0x34d399, hex: '#34d399' };
    case 'vmx':
      return { num: 0x38bdf8, hex: '#38bdf8' };
    case 'embr':
      return { num: 0xf59e0b, hex: '#f59e0b' };
    case 'third-party':
      return { num: 0xa855f7, hex: '#a855f7' };
  }
}

export function createHarnessAndFoundry(): HarnessAndFoundryRig {
  const group = new THREE.Group();
  group.name = 'HarnessAndFoundryRig';

  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // =========================================================================
  // 1. VERIFICATION CITADEL (`harness-citadel` at (0, 0, -40)) — ALWAYS VISIBLE
  // =========================================================================
  const citadelGroup = new THREE.Group();
  citadelGroup.position.set(0, 0, -40);

  const obsidianMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.36,
      metalness: 0.68,
    })
  );

  // 5-tier illuminated Verification Pyramid
  const tiers = [
    { label: 'Tier 1 · C11 Unit', color: 0x22c55e, hex: '#22c55e', size: 12.0, y: 0.85 },
    { label: 'Tier 2 · Host Transports', color: 0x38bdf8, hex: '#38bdf8', size: 9.8, y: 2.55 },
    { label: 'Tier 3 · In-Process Mocks', color: 0x6366f1, hex: '#6366f1', size: 7.6, y: 4.25 },
    { label: 'Tier 4 · 2-Proc Integration', color: 0xa855f7, hex: '#a855f7', size: 5.4, y: 5.95 },
    { label: 'Tier 5 · 6-Board Renode HIL', color: 0xf59e0b, hex: '#f59e0b', size: 3.3, y: 7.65 },
  ];

  const tierBandMats: THREE.MeshStandardMaterial[] = [];
  for (const tier of tiers) {
    const block = new THREE.Mesh(
      track(new THREE.BoxGeometry(tier.size, 1.45, tier.size)),
      obsidianMat
    );
    block.position.y = tier.y;
    block.castShadow = true;
    block.receiveShadow = true;
    citadelGroup.add(block);

    const bandMat = track(
      new THREE.MeshStandardMaterial({
        color: tier.color,
        emissive: tier.color,
        emissiveIntensity: 1.0,
        roughness: 0.2,
        metalness: 0.5,
      })
    );
    const band = new THREE.Mesh(
      track(new THREE.BoxGeometry(tier.size + 0.18, 0.22, tier.size + 0.18)),
      bandMat
    );
    band.position.y = tier.y + 0.65;
    citadelGroup.add(band);
    tierBandMats.push(bandMat);

    const lbl = new THREE.Sprite(
      track(
        new THREE.SpriteMaterial({
          map: track(createBadgeTexture(tier.label, tier.hex)),
          transparent: true,
        })
      )
    );
    lbl.scale.set(3.8, 0.8, 1);
    lbl.position.set(0, tier.y + 0.1, tier.size * 0.5 + 1.05);
    citadelGroup.add(lbl);
  }

  // Spinning apex verification beacon
  const apexBeacon = new THREE.Mesh(
    track(new THREE.OctahedronGeometry(1.15, 0)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x38bdf8,
        emissiveIntensity: 1.5,
        roughness: 0.15,
        metalness: 0.6,
      })
    )
  );
  apexBeacon.position.y = 10.1;
  citadelGroup.add(apexBeacon);

  const apexRing = new THREE.Mesh(
    track(new THREE.TorusGeometry(2.0, 0.08, 8, 32)),
    track(
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.85,
      })
    )
  );
  apexRing.position.y = 10.1;
  citadelGroup.add(apexRing);

  // --- Flanked by 56 LibFuzzer Furnaces (28 cells left + 28 cells right) ---
  const furnaceCellMats: THREE.MeshStandardMaterial[] = [];
  const cellGeo = track(new THREE.BoxGeometry(0.46, 0.46, 0.46));

  for (const side of [-1, 1]) {
    const bankGroup = new THREE.Group();
    bankGroup.position.set(side * 10.2, 0, 0.8);
    bankGroup.rotation.y = side * -0.22;

    const frame = new THREE.Mesh(
      track(new THREE.BoxGeometry(4.8, 6.2, 2.2)),
      obsidianMat
    );
    frame.position.y = 3.1;
    frame.castShadow = true;
    bankGroup.add(frame);

    // 7 rows x 4 columns = 28 furnace cells per bank (56 total!)
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 4; c++) {
        const mat = track(
          new THREE.MeshStandardMaterial({
            color: 0xf97316,
            emissive: 0xf97316,
            emissiveIntensity: 1.0,
            roughness: 0.25,
          })
        );
        const cell = new THREE.Mesh(cellGeo, mat);
        cell.position.set(-1.35 + c * 0.9, 1.0 + r * 0.74, 1.15);
        bankGroup.add(cell);
        furnaceCellMats.push(mat);
      }
    }

    const bankLabel = new THREE.Sprite(
      track(
        new THREE.SpriteMaterial({
          map: track(
            createBadgeTexture(
              side < 0 ? '28 LIBFUZZER CORES (L)' : '28 LIBFUZZER CORES (R)',
              '#f97316'
            )
          ),
          transparent: true,
        })
      )
    );
    bankLabel.scale.set(3.6, 0.78, 1);
    bankLabel.position.set(0, 6.9, 0.4);
    bankGroup.add(bankLabel);

    citadelGroup.add(bankGroup);
  }

  tagExhibit(citadelGroup, 'harness-citadel');
  group.add(citadelGroup);

  // =========================================================================
  // 2. HARNESS MODE OVERLAY (Renode Twin Cage + Fuzz Arcs + Radar Rings)
  // =========================================================================
  const harnessOverlayGroup = new THREE.Group();
  harnessOverlayGroup.visible = false;

  // Holographic Renode Digital Twin Wireframe Cage right around Hardware Deck (13.0, 0, -2.6)
  const renodeCage = new THREE.Group();
  renodeCage.position.set(13.0, 0, -2.6);
  renodeCage.rotation.y = -0.175;

  const cageWireMat = track(
    new THREE.LineBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.85,
    })
  );
  const cageEdgesGeo = track(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(15.2, 7.6, 11.2))
  );
  const cageWireframe = new THREE.LineSegments(cageEdgesGeo, cageWireMat);
  cageWireframe.position.y = 3.8;
  renodeCage.add(cageWireframe);

  const cageScanMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const cageScanPlane = new THREE.Mesh(
    track(new THREE.PlaneGeometry(15.1, 11.1)),
    cageScanMat
  );
  cageScanPlane.rotation.x = -Math.PI / 2;
  cageScanPlane.position.y = 2.0;
  renodeCage.add(cageScanPlane);

  // 4 Orbiting Renode Peripheral Twin Plates
  const renodeTwinNames = [
    'EmbrSt7789',
    'EmbrQuadEncoder',
    'EmbrUsbHostServer',
    'EmbrFlash',
  ];
  const renodeTwinSprites: { sprite: THREE.Sprite; angle: number }[] = [];
  for (let i = 0; i < renodeTwinNames.length; i++) {
    const sprite = new THREE.Sprite(
      track(
        new THREE.SpriteMaterial({
          map: track(createBadgeTexture(renodeTwinNames[i], '#22d3ee')),
          transparent: true,
        })
      )
    );
    sprite.scale.set(3.4, 0.72, 1);
    renodeCage.add(sprite);
    renodeTwinSprites.push({ sprite, angle: (i / 4) * Math.PI * 2 });
  }
  harnessOverlayGroup.add(renodeCage);

  // Firing LibFuzzer Mutation Arcs from Citadel Furnaces -> Pyramid & Hardware Deck
  const fuzzArcDefs = [
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-10.2, 4.0, -39.2),
      new THREE.Vector3(-4.0, 12.5, -37.0),
      new THREE.Vector3(0, 9.8, -40.0),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(10.2, 4.0, -39.2),
      new THREE.Vector3(11.0, 14.5, -21.0),
      new THREE.Vector3(13.0, 5.0, -2.6),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(10.2, 4.0, -39.2),
      new THREE.Vector3(20.0, 16.0, -16.0),
      new THREE.Vector3(21.0, 4.5, 3.5),
    ]),
  ];

  const fuzzArcMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.42,
    })
  );
  const fuzzSparks: {
    mesh: THREE.Mesh;
    curve: THREE.CatmullRomCurve3;
    u: number;
    speed: number;
  }[] = [];
  const sparkGeo = track(new THREE.OctahedronGeometry(0.32, 0));
  const sparkMat = track(
    new THREE.MeshBasicMaterial({ color: 0xfb923c })
  );

  for (const curve of fuzzArcDefs) {
    const tube = new THREE.Mesh(
      track(new THREE.TubeGeometry(curve, 40, 0.08, 6, false)),
      fuzzArcMat
    );
    harnessOverlayGroup.add(tube);

    for (let k = 0; k < 4; k++) {
      const spark = new THREE.Mesh(sparkGeo, sparkMat);
      harnessOverlayGroup.add(spark);
      fuzzSparks.push({
        mesh: spark,
        curve,
        u: k / 4,
        speed: 0.42 + k * 0.06,
      });
    }
  }

  // Pulsing holographic test-wave rings across the floor
  const testWaveRings: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number }[] = [];
  const waveRingGeo = track(new THREE.RingGeometry(0.85, 1.0, 48));
  for (let i = 0; i < 3; i++) {
    const mat = track(
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const ring = new THREE.Mesh(waveRingGeo, mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.14, -40);
    harnessOverlayGroup.add(ring);
    testWaveRings.push({ mesh: ring, mat, phase: i / 3 });
  }

  group.add(harnessOverlayGroup);

  // =========================================================================
  // 3. FOUNDRY MODE OVERLAY (3D CMake & Dependency Graph Constellation)
  // =========================================================================
  const foundryGroup = new THREE.Group();
  foundryGroup.visible = false;

  const foundryNodes = new Map<string, FoundryNodeVisual>();
  const foundryEdges: FoundryEdgeVisual[] = [];
  const nodePosMap = new Map<string, THREE.Vector3>();

  const nodeGeo = track(new THREE.IcosahedronGeometry(0.88, 0));
  for (let i = 0; i < DEPENDENCY_NODES.length; i++) {
    const node = DEPENDENCY_NODES[i];
    const palette = repoColorHex(node.repo);
    const pos = new THREE.Vector3(
      node.position.x,
      node.position.y + 4.5,
      node.position.z
    );
    nodePosMap.set(node.id, pos);

    const nodeGroup = new THREE.Group();
    nodeGroup.position.copy(pos);

    const mat = track(
      new THREE.MeshStandardMaterial({
        color: palette.num,
        emissive: palette.num,
        emissiveIntensity: 0.95,
        roughness: 0.2,
        metalness: 0.45,
        transparent: true,
        opacity: 0.96,
      })
    );
    const mesh = new THREE.Mesh(nodeGeo, mat);
    mesh.userData.dependencyNodeId = node.id;
    nodeGroup.add(mesh);

    const spriteMat = track(
      new THREE.SpriteMaterial({
        map: track(createBadgeTexture(node.label, palette.hex)),
        transparent: true,
        opacity: 0.96,
      })
    );
    const sprite = new THREE.Sprite(spriteMat);
    sprite.scale.set(3.5, 0.74, 1);
    sprite.position.y = 1.45;
    sprite.userData.dependencyNodeId = node.id;
    nodeGroup.add(sprite);

    foundryGroup.add(nodeGroup);
    foundryNodes.set(node.id, {
      id: node.id,
      group: nodeGroup,
      mesh,
      mat,
      spriteMat,
      baseY: pos.y,
      phase: i * 0.65,
    });
  }

  const edgeColorMap: Record<'PUBLIC' | 'PRIVATE' | 'RUNTIME' | 'TOOLCHAIN', number> = {
    PUBLIC: 0x38bdf8,
    PRIVATE: 0x818cf8,
    RUNTIME: 0x34d399,
    TOOLCHAIN: 0xf59e0b,
  };
  const beadGeo = track(new THREE.SphereGeometry(0.18, 10, 10));

  for (let i = 0; i < DEPENDENCY_EDGES.length; i++) {
    const edge = DEPENDENCY_EDGES[i];
    const fromPos = nodePosMap.get(edge.from);
    const toPos = nodePosMap.get(edge.to);
    if (!fromPos || !toPos) continue;

    const mid = fromPos.clone().lerp(toPos, 0.5);
    mid.y += 1.65;
    const curve = new THREE.CatmullRomCurve3([fromPos.clone(), mid, toPos.clone()]);

    const edgeColor = edgeColorMap[edge.visibility];
    const tubeMat = track(
      new THREE.MeshBasicMaterial({
        color: edgeColor,
        transparent: true,
        opacity: 0.65,
      })
    );
    const tube = new THREE.Mesh(
      track(new THREE.TubeGeometry(curve, 24, 0.085, 6, false)),
      tubeMat
    );
    foundryGroup.add(tube);

    const beadMat = track(
      new THREE.MeshBasicMaterial({
        color: edgeColor,
        transparent: true,
        opacity: 0.95,
      })
    );
    const bead = new THREE.Mesh(beadGeo, beadMat);
    foundryGroup.add(bead);

    foundryEdges.push({
      from: edge.from,
      to: edge.to,
      tubeMat,
      bead,
      beadMat,
      curve,
      u: (i * 0.19) % 1,
      speed: 0.24 + (i % 3) * 0.05,
    });
  }

  group.add(foundryGroup);

  // =========================================================================
  // 4. TRIGGERABLE HARNESS VISUAL EFFECTS
  // =========================================================================
  const effectsGroup = new THREE.Group();
  group.add(effectsGroup);

  const activeEffects: ActiveEffectWave[] = [];
  const shockRingGeo = track(new THREE.TorusGeometry(1.0, 0.14, 10, 36));
  const domeGeo = track(new THREE.SphereGeometry(1.0, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2));

  let powerFlickerTimer = 0;
  let fuzzBurstTimer = 0;

  function spawnWave(
    pos: THREE.Vector3,
    colorHex: number,
    isDome: boolean,
    maxScale: number,
    duration: number,
    spinSpeed = 0
  ): void {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9,
      wireframe: isDome,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(isDome ? domeGeo : shockRingGeo, mat);
    mesh.position.copy(pos);
    if (!isDome) {
      mesh.rotation.x = Math.PI / 2;
    }
    effectsGroup.add(mesh);
    activeEffects.push({
      mesh,
      mat,
      age: 0,
      duration,
      maxScale,
      spinSpeed,
    });
  }

  function triggerEffect(effect: string): void {
    const vaultPos = new THREE.Vector3(21, 1.5, 3.5);
    const deckPos = new THREE.Vector3(13.0, 1.5, -2.6);
    const citadelPos = new THREE.Vector3(0, 2.0, -40);

    switch (effect) {
      case 'upload-forged':
        spawnWave(vaultPos, 0xef4444, true, 9.5, 1.4, 2.2);
        spawnWave(vaultPos, 0xf43f5e, false, 12.0, 1.2, 0);
        break;
      case 'power-cut':
        powerFlickerTimer = 1.6;
        spawnWave(deckPos, 0xfbbf24, false, 10.5, 0.95, 3.0);
        spawnWave(vaultPos, 0xef4444, false, 8.5, 1.1, -2.5);
        break;
      case 'crash-rollback':
        spawnWave(vaultPos, 0xf59e0b, false, 11.0, 1.5, -4.2);
        spawnWave(vaultPos.clone().setY(4.2), 0xfbbf24, false, 7.5, 1.3, 4.2);
        break;
      case 'fuzz-burst':
        fuzzBurstTimer = 2.4;
        spawnWave(citadelPos, 0xf97316, true, 16.0, 1.4, 1.8);
        spawnWave(deckPos, 0xf43f5e, false, 11.0, 1.25, 2.0);
        break;
      case 'boot-check':
      case 'uart-sync':
      case 'confirm-trial':
        spawnWave(deckPos, 0x22d3ee, true, 10.5, 1.3, 1.5);
        spawnWave(citadelPos, 0x34d399, false, 15.0, 1.5, 0);
        break;
      default:
        spawnWave(deckPos, 0x38bdf8, false, 9.5, 1.1, 1.5);
        break;
    }
  }

  // =========================================================================
  // 5. HIGHLIGHT DEPENDENCY NODE (FOUNDRY MODE)
  // =========================================================================
  let highlightedNodeId: string | null = null;

  function highlightNode(nodeId: string | null): void {
    highlightedNodeId = nodeId;
    if (!nodeId) {
      for (const n of foundryNodes.values()) {
        n.mat.opacity = 0.96;
        n.mat.emissiveIntensity = 0.95;
        n.spriteMat.opacity = 0.96;
        n.mesh.scale.setScalar(1.0);
      }
      for (const e of foundryEdges) {
        e.tubeMat.opacity = 0.65;
        e.beadMat.opacity = 0.95;
      }
      return;
    }

    const connectedIds = new Set<string>([nodeId]);
    for (const e of foundryEdges) {
      if (e.from === nodeId || e.to === nodeId) {
        connectedIds.add(e.from);
        connectedIds.add(e.to);
      }
    }

    for (const n of foundryNodes.values()) {
      const isTarget = n.id === nodeId;
      const isConnected = connectedIds.has(n.id);
      n.mat.opacity = isConnected ? 1.0 : 0.18;
      n.mat.emissiveIntensity = isTarget ? 2.1 : isConnected ? 1.25 : 0.15;
      n.spriteMat.opacity = isConnected ? 1.0 : 0.18;
      n.mesh.scale.setScalar(isTarget ? 1.38 : isConnected ? 1.08 : 0.8);
    }

    for (const e of foundryEdges) {
      const active = e.from === nodeId || e.to === nodeId;
      e.tubeMat.opacity = active ? 0.98 : 0.1;
      e.beadMat.opacity = active ? 1.0 : 0.08;
    }
  }

  // =========================================================================
  // UPDATE LOOP
  // =========================================================================
  function update(dt: number, elapsed: number, mode: WorldMode): void {
    // 1. Always animate Verification Citadel & 56 LibFuzzer Furnaces
    apexBeacon.rotation.y = elapsed * 1.1;
    apexBeacon.position.y = 10.1 + Math.sin(elapsed * 2.0) * 0.25;
    apexRing.rotation.x = Math.PI / 3 + Math.sin(elapsed * 0.7) * 0.25;
    apexRing.rotation.y = elapsed * 0.85;

    for (let i = 0; i < tierBandMats.length; i++) {
      tierBandMats[i].emissiveIntensity =
        0.85 + Math.sin(elapsed * 2.4 - i * 0.55) * 0.35;
    }

    fuzzBurstTimer = Math.max(0, fuzzBurstTimer - dt);
    const fuzzBoost = fuzzBurstTimer > 0 ? 1.6 : 0;

    for (let i = 0; i < furnaceCellMats.length; i++) {
      const pulse =
        0.55 + Math.sin(elapsed * (4.5 + fuzzBoost * 4) + i * 0.73) * 0.5 + fuzzBoost;
      furnaceCellMats[i].emissiveIntensity = Math.max(0.15, pulse);
      if (fuzzBurstTimer > 0) {
        furnaceCellMats[i].emissive.setHex(i % 2 === 0 ? 0xf43f5e : 0xfb923c);
      } else {
        furnaceCellMats[i].emissive.setHex(0xf97316);
      }
    }

    // 2. Harness Mode Overlay
    const showHarness = mode === 'harness';
    harnessOverlayGroup.visible = showHarness;
    if (showHarness) {
      powerFlickerTimer = Math.max(0, powerFlickerTimer - dt);
      const flicker =
        powerFlickerTimer > 0
          ? Math.sin(elapsed * 48) > 0
            ? 0.95
            : 0.12
          : 0.85;
      cageWireMat.opacity = flicker;
      cageScanPlane.position.y = 0.6 + ((elapsed * 2.4) % 6.8);

      for (let i = 0; i < renodeTwinSprites.length; i++) {
        const t = renodeTwinSprites[i];
        const a = t.angle + elapsed * 0.45;
        t.sprite.position.set(
          Math.cos(a) * 9.2,
          5.2 + Math.sin(elapsed * 2 + i) * 0.4,
          Math.sin(a) * 7.2
        );
      }

      const sparkSpeedMul = 1 + fuzzBoost * 1.8;
      for (const s of fuzzSparks) {
        s.u = (s.u + s.speed * sparkSpeedMul * dt) % 1;
        s.curve.getPoint(s.u, s.mesh.position);
        s.mesh.rotation.y = elapsed * 4;
      }

      for (const ring of testWaveRings) {
        ring.phase = (ring.phase + dt * 0.35) % 1;
        const sc = 4 + ring.phase * 42;
        ring.mesh.scale.setScalar(sc);
        ring.mat.opacity = (1 - ring.phase) * 0.42;
      }
    }

    // 3. Foundry Mode Constellation
    const showFoundry = mode === 'foundry';
    foundryGroup.visible = showFoundry;
    if (showFoundry) {
      for (const n of foundryNodes.values()) {
        n.group.position.y = n.baseY + Math.sin(elapsed * 1.4 + n.phase) * 0.32;
        n.mesh.rotation.y = elapsed * 0.6 + n.phase;
        n.mesh.rotation.x = Math.sin(elapsed * 0.4 + n.phase) * 0.25;
      }
      for (const e of foundryEdges) {
        const fast =
          highlightedNodeId !== null &&
          (e.from === highlightedNodeId || e.to === highlightedNodeId);
        e.u = (e.u + e.speed * (fast ? 2.1 : 1.0) * dt) % 1;
        e.curve.getPoint(e.u, e.bead.position);
      }
    }

    // 4. Update active transient 3D visual effects
    for (let i = activeEffects.length - 1; i >= 0; i--) {
      const fx = activeEffects[i];
      fx.age += dt;
      const t = fx.age / fx.duration;
      if (t >= 1) {
        effectsGroup.remove(fx.mesh);
        fx.mat.dispose();
        activeEffects.splice(i, 1);
        continue;
      }
      const easeOut = 1 - Math.pow(1 - t, 3);
      fx.mesh.scale.setScalar(0.5 + easeOut * fx.maxScale);
      fx.mesh.rotation.y += fx.spinSpeed * dt;
      fx.mat.opacity = (1 - t) * 0.9;
    }
  }

  function dispose(): void {
    for (const fx of activeEffects) {
      effectsGroup.remove(fx.mesh);
      fx.mat.dispose();
    }
    activeEffects.length = 0;
    for (const d of disposables) {
      d.dispose();
    }
  }

  return { group, update, highlightNode, triggerEffect, dispose };
}
