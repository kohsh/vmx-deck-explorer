import * as THREE from 'three';
import type { VirtualDeckSnapshot } from '../../types.ts';

export interface ArchitecturePavilionsRig {
  group: THREE.Group;
  update: (dt: number, elapsed: number, snap: VirtualDeckSnapshot) => void;
  dispose: () => void;
}

interface PlatformArch {
  platform: 'Windows' | 'macOS' | 'Linux';
  glowMat: THREE.MeshStandardMaterial;
  ribbonMat: THREE.MeshBasicMaterial;
  keystone: THREE.Mesh;
}

interface DepCube {
  pivot: THREE.Group;
  cube: THREE.Mesh;
  angle: number;
  radius: number;
  baseY: number;
  phase: number;
}

function tagExhibit(root: THREE.Object3D, exhibitId: string): void {
  root.userData.exhibitId = exhibitId;
  root.traverse((child) => {
    child.userData.exhibitId = exhibitId;
  });
}

function createPlaqueTexture(
  title: string,
  subtitle: string,
  accentHex: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 84;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgba(10, 14, 26, 0.92)';
  ctx.beginPath();
  ctx.roundRect(6, 6, 308, 72, 12);
  ctx.fill();

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 160, 36);

  ctx.fillStyle = accentHex;
  ctx.font = 'bold 15px ui-monospace, monospace';
  ctx.fillText(subtitle, 160, 62);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSmallBadgeTexture(text: string, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgba(9, 13, 24, 0.9)';
  ctx.beginPath();
  ctx.roundRect(6, 8, 244, 48, 10);
  ctx.fill();
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 20px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createArchitecturePavilions(): ArchitecturePavilionsRig {
  const group = new THREE.Group();
  group.name = 'ArchitecturePavilionsRig';

  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const obsidianMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x151c2c,
      roughness: 0.4,
      metalness: 0.55,
    })
  );
  const bronzeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x9a7542,
      roughness: 0.34,
      metalness: 0.8,
    })
  );

  // =========================================================================
  // 1. VMX AUDIO ENGINE PAVILION (`vmx-pavilion` at (-16, 0, -26))
  // =========================================================================
  const vmxGroup = new THREE.Group();
  vmxGroup.position.set(-16, 0, -26);

  const vmxBase1 = new THREE.Mesh(
    track(new THREE.CylinderGeometry(8.6, 9.2, 0.5, 36)),
    obsidianMat
  );
  vmxBase1.position.y = 0.25;
  vmxBase1.receiveShadow = true;
  vmxBase1.castShadow = true;
  vmxGroup.add(vmxBase1);

  const vmxBase2 = new THREE.Mesh(
    track(new THREE.CylinderGeometry(7.2, 7.6, 0.35, 36)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.45,
        metalness: 0.4,
      })
    )
  );
  vmxBase2.position.y = 0.65;
  vmxBase2.receiveShadow = true;
  vmxGroup.add(vmxBase2);

  // --- Three Glowing Platform Arches ---
  const archSpecs: {
    platform: 'Windows' | 'macOS' | 'Linux';
    title: string;
    subtitle: string;
    color: number;
    hex: string;
    angle: number;
  }[] = [
    {
      platform: 'Windows',
      title: 'Windows WASAPI',
      subtitle: 'IAudioSessionControl2',
      color: 0x3b82f6,
      hex: '#3b82f6',
      angle: -Math.PI * 0.72,
    },
    {
      platform: 'macOS',
      title: 'macOS CoreAudio',
      subtitle: 'Process Taps · CATap',
      color: 0x38bdf8,
      hex: '#38bdf8',
      angle: 0,
    },
    {
      platform: 'Linux',
      title: 'Linux PipeWire',
      subtitle: 'dlopen() · 150% Boost',
      color: 0x10b981,
      hex: '#10b981',
      angle: Math.PI * 0.72,
    },
  ];

  const platformArches: PlatformArch[] = [];
  const pillarGeo = track(new THREE.CylinderGeometry(0.32, 0.4, 5.2, 12));
  const archTopGeo = track(new THREE.TorusGeometry(2.1, 0.24, 10, 24, Math.PI));

  for (const spec of archSpecs) {
    const archPivot = new THREE.Group();
    const r = 5.5;
    archPivot.position.set(Math.sin(spec.angle) * r, 0.82, -Math.cos(spec.angle) * r);
    archPivot.rotation.y = -spec.angle;

    const glowMat = track(
      new THREE.MeshStandardMaterial({
        color: spec.color,
        emissive: spec.color,
        emissiveIntensity: 0.55,
        roughness: 0.25,
        metalness: 0.5,
      })
    );

    const pLeft = new THREE.Mesh(pillarGeo, obsidianMat);
    pLeft.position.set(-2.1, 2.6, 0);
    pLeft.castShadow = true;
    const pRight = new THREE.Mesh(pillarGeo, obsidianMat);
    pRight.position.set(2.1, 2.6, 0);
    pRight.castShadow = true;

    const archTop = new THREE.Mesh(archTopGeo, glowMat);
    archTop.position.set(0, 5.1, 0);

    const keystone = new THREE.Mesh(
      track(new THREE.OctahedronGeometry(0.45, 0)),
      glowMat
    );
    keystone.position.set(0, 7.25, 0);

    const plaqueTex = track(
      createPlaqueTexture(spec.title, spec.subtitle, spec.hex)
    );
    const plaque = new THREE.Sprite(
      track(new THREE.SpriteMaterial({ map: plaqueTex, transparent: true }))
    );
    plaque.scale.set(3.8, 1.0, 1);
    plaque.position.set(0, 8.2, 0);

    // Energy ribbon flowing from arch to central FIFO cylinder
    const ribbonMat = track(
      new THREE.MeshBasicMaterial({
        color: spec.color,
        transparent: true,
        opacity: 0.45,
      })
    );
    const ribbon = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.24, 0.08, 4.4)),
      ribbonMat
    );
    ribbon.position.set(0, 0.08, 2.4);

    archPivot.add(pLeft, pRight, archTop, keystone, plaque, ribbon);
    vmxGroup.add(archPivot);

    platformArches.push({
      platform: spec.platform,
      glowMat,
      ribbonMat,
      keystone,
    });
  }

  // --- Central Glass NotificationDispatcher FIFO Cylinder ---
  const fifoCylinder = new THREE.Mesh(
    track(new THREE.CylinderGeometry(1.55, 1.55, 7.6, 28, 1, true)),
    track(
      new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.16,
        roughness: 0.08,
        metalness: 0.05,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    )
  );
  fifoCylinder.position.y = 4.65;
  vmxGroup.add(fifoCylinder);

  const fifoCapGeo = track(new THREE.CylinderGeometry(1.78, 1.78, 0.35, 28));
  const fifoBottom = new THREE.Mesh(fifoCapGeo, obsidianMat);
  fifoBottom.position.y = 0.95;
  const fifoTop = new THREE.Mesh(fifoCapGeo, obsidianMat);
  fifoTop.position.y = 8.55;
  vmxGroup.add(fifoBottom, fifoTop);

  // Rising FIFO event rings inside glass cylinder
  const fifoRings: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number }[] = [];
  const fifoRingGeo = track(new THREE.TorusGeometry(1.25, 0.075, 8, 28));
  for (let i = 0; i < 6; i++) {
    const mat = track(
      new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x38bdf8 : 0x34d399,
        transparent: true,
        opacity: 0.82,
      })
    );
    const mesh = new THREE.Mesh(fifoRingGeo, mat);
    mesh.rotation.x = Math.PI / 2;
    vmxGroup.add(mesh);
    fifoRings.push({ mesh, mat, phase: i / 6 });
  }

  // --- Spinning PeakRouter Frequency Ladder ---
  const peakRouterPivot = new THREE.Group();
  peakRouterPivot.position.y = 4.65;
  const ladderBars: THREE.Mesh[] = [];
  const ladderBarGeo = track(new THREE.BoxGeometry(0.95, 0.16, 0.16));
  const ladderMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.1,
      roughness: 0.2,
    })
  );
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 4;
    const y = -3.1 + (i / 15) * 6.2;
    const bar = new THREE.Mesh(ladderBarGeo, ladderMat);
    bar.position.set(Math.cos(a) * 2.15, y, Math.sin(a) * 2.15);
    bar.rotation.y = -a;
    peakRouterPivot.add(bar);
    ladderBars.push(bar);
  }
  vmxGroup.add(peakRouterPivot);

  const fifoBadge = new THREE.Sprite(
    track(
      new THREE.SpriteMaterial({
        map: track(createSmallBadgeTexture('NotificationDispatcher', '#38bdf8')),
        transparent: true,
      })
    )
  );
  fifoBadge.scale.set(3.2, 0.8, 1);
  fifoBadge.position.set(0, 9.5, 0);
  vmxGroup.add(fifoBadge);

  tagExhibit(vmxGroup, 'vmx-pavilion');
  group.add(vmxGroup);

  // =========================================================================
  // 2. EMBR FOUNDATIONS PAVILION (`embr-pavilion` at (16, 0, -26))
  // =========================================================================
  const embrGroup = new THREE.Group();
  embrGroup.position.set(16, 0, -26);

  const embrBase = new THREE.Mesh(
    track(new THREE.CylinderGeometry(8.6, 9.2, 0.5, 8)),
    obsidianMat
  );
  embrBase.position.y = 0.25;
  embrBase.receiveShadow = true;
  embrBase.castShadow = true;
  embrGroup.add(embrBase);

  const embrAccentRim = new THREE.Mesh(
    track(new THREE.TorusGeometry(8.65, 0.09, 8, 8)),
    track(
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.65,
      })
    )
  );
  embrAccentRim.rotation.x = Math.PI / 2;
  embrAccentRim.rotation.z = Math.PI / 8;
  embrAccentRim.position.y = 0.52;
  embrGroup.add(embrAccentRim);

  // --- 5-Layer Zero-Leakage Stack Monolith ---
  const stackLayers: {
    label: string;
    color: number;
    hex: string;
    width: number;
    y: number;
  }[] = [
    { label: 'HAL · 17 Peripherals', color: 0x0d9488, hex: '#14b8a6', width: 5.4, y: 1.25 },
    { label: 'Zero-Heap OS', color: 0x06b6d4, hex: '#22d3ee', width: 4.6, y: 2.85 },
    { label: 'OS-HAL Bridge', color: 0x38bdf8, hex: '#38bdf8', width: 3.9, y: 4.45 },
    { label: '8 Stateless Drivers', color: 0x6366f1, hex: '#818cf8', width: 3.2, y: 6.05 },
    { label: 'Embr Link & Boot', color: 0xf59e0b, hex: '#f59e0b', width: 2.5, y: 7.65 },
  ];

  const layerTrimMats: THREE.MeshStandardMaterial[] = [];
  for (const layer of stackLayers) {
    const slab = new THREE.Mesh(
      track(new THREE.BoxGeometry(layer.width, 1.05, layer.width)),
      obsidianMat
    );
    slab.position.y = layer.y;
    slab.castShadow = true;
    slab.receiveShadow = true;
    embrGroup.add(slab);

    const trimMat = track(
      new THREE.MeshStandardMaterial({
        color: layer.color,
        emissive: layer.color,
        emissiveIntensity: 0.85,
        roughness: 0.25,
        metalness: 0.45,
      })
    );
    const band = new THREE.Mesh(
      track(new THREE.BoxGeometry(layer.width + 0.16, 0.18, layer.width + 0.16)),
      trimMat
    );
    band.position.y = layer.y + 0.46;
    embrGroup.add(band);
    layerTrimMats.push(trimMat);

    // Floating front label for each architectural layer
    const lblSprite = new THREE.Sprite(
      track(
        new THREE.SpriteMaterial({
          map: track(createSmallBadgeTexture(layer.label, layer.hex)),
          transparent: true,
        })
      )
    );
    lblSprite.scale.set(3.0, 0.72, 1);
    lblSprite.position.set(0, layer.y, layer.width * 0.5 + 1.05);
    embrGroup.add(lblSprite);
  }

  // Crown crystal atop Embr Link & Boot
  const embrCrown = new THREE.Mesh(
    track(new THREE.OctahedronGeometry(0.92, 0)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.25,
        roughness: 0.18,
        metalness: 0.7,
      })
    )
  );
  embrCrown.position.y = 9.55;
  embrGroup.add(embrCrown);

  // Corner bronze structural columns framing the monolith
  const colGeo = track(new THREE.CylinderGeometry(0.14, 0.18, 7.6, 10));
  for (const sx of [-2.95, 2.95]) {
    for (const sz of [-2.95, 2.95]) {
      const col = new THREE.Mesh(colGeo, bronzeMat);
      col.position.set(sx, 4.3, sz);
      embrGroup.add(col);
    }
  }

  // --- Third-Party Dependency Hall (9 floating glass cubes) ---
  const depNames = [
    { name: 'Monocypher', hex: '#f472b6', color: 0xf472b6 },
    { name: 'Asio', hex: '#38bdf8', color: 0x38bdf8 },
    { name: 'Crow', hex: '#a855f7', color: 0xa855f7 },
    { name: 'FreeRTOS', hex: '#22c55e', color: 0x22c55e },
    { name: 'Pico SDK', hex: '#ec4899', color: 0xec4899 },
    { name: 'ESP-IDF', hex: '#ef4444', color: 0xef4444 },
    { name: 'FTXUI', hex: '#06b6d4', color: 0x06b6d4 },
    { name: 'SDL2', hex: '#f59e0b', color: 0xf59e0b },
    { name: 'GoogleTest', hex: '#84cc16', color: 0x84cc16 },
  ];

  const depCubes: DepCube[] = [];
  const glassCubeGeo = track(new THREE.BoxGeometry(1.15, 1.15, 1.15));
  const coreCubeGeo = track(new THREE.OctahedronGeometry(0.42, 0));

  for (let i = 0; i < depNames.length; i++) {
    const dep = depNames[i];
    const angle = (i / depNames.length) * Math.PI * 2;
    const radius = 7.35;
    const baseY = 3.2 + (i % 3) * 1.15;

    const pivot = new THREE.Group();
    pivot.position.set(Math.cos(angle) * radius, baseY, Math.sin(angle) * radius);

    const glassBox = new THREE.Mesh(
      glassCubeGeo,
      track(
        new THREE.MeshPhysicalMaterial({
          color: dep.color,
          emissive: dep.color,
          emissiveIntensity: 0.25,
          roughness: 0.12,
          metalness: 0.1,
          transparent: true,
          opacity: 0.45,
        })
      )
    );
    pivot.add(glassBox);

    const core = new THREE.Mesh(
      coreCubeGeo,
      track(
        new THREE.MeshStandardMaterial({
          color: dep.color,
          emissive: dep.color,
          emissiveIntensity: 1.2,
          roughness: 0.2,
        })
      )
    );
    pivot.add(core);

    const badge = new THREE.Sprite(
      track(
        new THREE.SpriteMaterial({
          map: track(createSmallBadgeTexture(dep.name, dep.hex)),
          transparent: true,
        })
      )
    );
    badge.scale.set(2.1, 0.52, 1);
    badge.position.y = 1.02;
    pivot.add(badge);

    embrGroup.add(pivot);
    depCubes.push({
      pivot,
      cube: glassBox,
      angle,
      radius,
      baseY,
      phase: i * 0.7,
    });
  }

  tagExhibit(embrGroup, 'embr-pavilion');
  group.add(embrGroup);

  // =========================================================================
  // UPDATE LOOP
  // =========================================================================
  function update(dt: number, elapsed: number, snap: VirtualDeckSnapshot): void {
    // 1. Highlight active hostPlatform arch on VMX Pavilion
    const lerpRate = 1 - Math.exp(-6 * dt);
    for (const arch of platformArches) {
      const isActive = arch.platform === snap.hostPlatform;
      const targetEmissive = isActive ? 1.85 + Math.sin(elapsed * 4) * 0.3 : 0.28;
      arch.glowMat.emissiveIntensity = THREE.MathUtils.lerp(
        arch.glowMat.emissiveIntensity,
        targetEmissive,
        lerpRate
      );
      arch.ribbonMat.opacity = THREE.MathUtils.lerp(
        arch.ribbonMat.opacity,
        isActive ? 0.92 : 0.18,
        lerpRate
      );
      arch.keystone.rotation.y = elapsed * (isActive ? 1.8 : 0.5);
    }

    // 2. Rising FIFO event rings inside NotificationDispatcher cylinder
    for (const ring of fifoRings) {
      ring.phase = (ring.phase + dt * 0.28) % 1;
      ring.mesh.position.y = 1.2 + ring.phase * 7.1;
      ring.mat.opacity = Math.sin(ring.phase * Math.PI) * 0.85;
    }

    // 3. PeakRouter helical frequency ladder spins & pulses with live audio peak
    let avgPeak = 0;
    if (snap.sessions.length > 0) {
      let sum = 0;
      for (const s of snap.sessions) {
        sum += s.muted ? 0 : s.peak;
      }
      avgPeak = sum / snap.sessions.length;
    }
    peakRouterPivot.rotation.y = elapsed * (0.65 + avgPeak * 1.4);
    for (let i = 0; i < ladderBars.length; i++) {
      const bar = ladderBars[i];
      const wave = 0.75 + Math.sin(elapsed * 5 + i * 0.65) * 0.25 + avgPeak * 0.95;
      bar.scale.set(wave, 1, 1);
    }

    // 4. Embr crown & layer shimmer + orbiting Third-Party Dependency Hall
    embrCrown.rotation.y = elapsed * 0.9;
    embrCrown.position.y = 9.55 + Math.sin(elapsed * 1.8) * 0.24;

    for (let i = 0; i < layerTrimMats.length; i++) {
      layerTrimMats[i].emissiveIntensity =
        0.75 + Math.sin(elapsed * 2.2 - i * 0.7) * 0.3;
    }

    for (const dc of depCubes) {
      const a = dc.angle + elapsed * 0.12;
      dc.pivot.position.x = Math.cos(a) * dc.radius;
      dc.pivot.position.z = Math.sin(a) * dc.radius;
      dc.pivot.position.y = dc.baseY + Math.sin(elapsed * 1.6 + dc.phase) * 0.28;
      dc.cube.rotation.y = elapsed * 0.75 + dc.phase;
      dc.cube.rotation.x = Math.sin(elapsed * 0.5 + dc.phase) * 0.25;
    }
  }

  function dispose(): void {
    for (const d of disposables) {
      d.dispose();
    }
  }

  return { group, update, dispose };
}
