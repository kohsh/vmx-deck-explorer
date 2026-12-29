import * as THREE from 'three';
import { BOARD_MAP } from '../../data/knowledgeGraph.ts';
import type { BoardId, ChapterId, VirtualDeckSnapshot } from '../../types.ts';

export interface HardwareDeckBenchRig {
  group: THREE.Group;
  packetTunnelGroup: THREE.Group;
  freertosOrbsGroup: THREE.Group;
  bootloaderVaultGroup: THREE.Group;
  update: (
    dt: number,
    elapsed: number,
    snap: VirtualDeckSnapshot,
    chapter: ChapterId
  ) => void;
  dispose: () => void;
}

interface PacketPulse {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  t: number;
  direction: 1 | -1; // 1 = host-to-deck, -1 = deck-to-host
  speed: number;
}

function tagExhibit(root: THREE.Object3D, exhibitId: string): void {
  root.userData.exhibitId = exhibitId;
  root.traverse((child) => {
    child.userData.exhibitId = exhibitId;
  });
}

function tagAction(
  root: THREE.Object3D,
  exhibitId: string,
  controlAction: string
): void {
  root.userData.exhibitId = exhibitId;
  root.userData.controlAction = controlAction;
  root.traverse((child) => {
    child.userData.exhibitId = exhibitId;
    child.userData.controlAction = controlAction;
  });
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 24, 128, 128, 124);
  grad.addColorStop(0, 'rgba(3, 5, 10, 0.72)');
  grad.addColorStop(0.58, 'rgba(3, 5, 10, 0.38)');
  grad.addColorStop(1, 'rgba(3, 5, 10, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBreadboardTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  // Matte off-white ABS breadboard plastic
  ctx.fillStyle = '#edf1f7';
  ctx.fillRect(0, 0, 1024, 1024);

  // Subtle molded bevel border
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 1012, 1012);

  // Power rails (top & bottom)
  const drawRail = (yBase: number) => {
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(46, yBase);
    ctx.lineTo(978, yBase);
    ctx.stroke();

    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(46, yBase + 76);
    ctx.lineTo(978, yBase + 76);
    ctx.stroke();

    for (let col = 0; col < 25; col++) {
      const x = 64 + col * 37.2;
      if (col % 6 === 5) continue;
      // Metallic spring clip shadow + dark square tie hole
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(x - 1, yBase + 15, 15, 15);
      ctx.fillRect(x - 1, yBase + 43, 15, 15);
      ctx.fillStyle = '#111827';
      ctx.fillRect(x + 1, yBase + 17, 11, 11);
      ctx.fillRect(x + 1, yBase + 45, 11, 11);
    }
  };

  drawRail(36);
  drawRail(910);

  // Center DIP channel groove
  const chGrad = ctx.createLinearGradient(0, 480, 0, 544);
  chGrad.addColorStop(0, '#cbd5e1');
  chGrad.addColorStop(0.5, '#e2e8f0');
  chGrad.addColorStop(1, '#d4dde9');
  ctx.fillStyle = chGrad;
  ctx.fillRect(32, 480, 960, 64);

  // 30 columns x 5 rows on upper & lower tie-point banks
  for (let col = 0; col < 30; col++) {
    const x = 44 + col * 31.6;
    for (let row = 0; row < 5; row++) {
      const y1 = 172 + row * 56;
      const y2 = 580 + row * 56;
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(x - 1, y1 - 1, 15, 15);
      ctx.fillRect(x - 1, y2 - 1, 15, 15);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(x + 1, y1 + 1, 11, 11);
      ctx.fillRect(x + 1, y2 + 1, 11, 11);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createKnurledMetalTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#7c8798';
  ctx.fillRect(0, 0, 512, 128);

  // Fine vertical machined aluminum knurling ridges
  for (let x = 0; x < 512; x += 8) {
    ctx.fillStyle = '#a8b3c2';
    ctx.fillRect(x, 0, 3, 128);
    ctx.fillStyle = '#3b4453';
    ctx.fillRect(x + 4, 0, 2, 128);
  }

  // Subtle horizontal brushed sheen
  const vGrad = ctx.createLinearGradient(0, 0, 0, 128);
  vGrad.addColorStop(0, 'rgba(255,255,255,0.22)');
  vGrad.addColorStop(0.5, 'rgba(0,0,0,0)');
  vGrad.addColorStop(1, 'rgba(0,0,0,0.26)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, 512, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createBraidedCableTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#181d27';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#323c4e';
  ctx.lineWidth = 6;
  for (let i = -256; i < 512; i += 18) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 256, 256);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(i + 256, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createPlateSilkscreenTexture(
  text: string,
  accentHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 384, 64);
  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.arc(24, 32, 7, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#cbd5e1';
  ctx.font = 'bold 24px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 44, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createMicroSprite(text: string, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgba(8, 13, 24, 0.9)';
  ctx.beginPath();
  ctx.roundRect(6, 8, 244, 48, 10);
  ctx.fill();

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 21px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawBoardBadge(canvas: HTMLCanvasElement, boardId: BoardId): void {
  const ctx = canvas.getContext('2d')!;
  const spec = BOARD_MAP[boardId];
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = 'rgba(10, 14, 22, 0.9)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const accent = `#${spec.accentColor.toString(16).padStart(6, '0')}`;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 28px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(spec.shortName, canvas.width / 2, 42);

  ctx.fillStyle = accent;
  ctx.font = 'bold 20px ui-monospace, monospace';
  ctx.fillText(`${spec.mcu} · ${spec.clockMHz} MHz`, canvas.width / 2, 76);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '16px ui-monospace, monospace';
  ctx.fillText(`${spec.isa} · ${spec.usbKind}`, canvas.width / 2, 106);
}

export function createHardwareDeckBench(
  tftCanvas: HTMLCanvasElement,
  maxAnisotropy = 4
): HardwareDeckBenchRig {
  const group = new THREE.Group();
  group.name = 'HardwareDeckBenchRig';

  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // =========================================================================
  // 1. HIGH-CRAFT DUAL-BREADBOARD VMX DECK (`hardware-deck` at (9.5, 0, -3.5))
  // =========================================================================
  const deckGroup = new THREE.Group();
  deckGroup.position.set(9.5, 0, -3.5);
  deckGroup.rotation.y = -0.175; // -10 deg inward toward viewer

  // Soft contact shadow directly on the desk mat
  const contactShadowTex = track(createContactShadowTexture());
  const deckShadow = new THREE.Mesh(
    track(new THREE.PlaneGeometry(14.4, 10.6)),
    track(
      new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      })
    )
  );
  deckShadow.rotation.x = -Math.PI / 2;
  deckShadow.position.set(0, 0.068, 0.1);
  deckGroup.add(deckShadow);

  // 4 low-profile rubber feet
  const rubberMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0b0e14,
      roughness: 0.92,
      metalness: 0.05,
    })
  );
  const footGeo = track(new THREE.CylinderGeometry(0.28, 0.32, 0.1, 16));
  for (const fx of [-5.2, 5.2]) {
    for (const fz of [-3.4, 3.4]) {
      const foot = new THREE.Mesh(footGeo, rubberMat);
      foot.position.set(fx, 0.11, fz);
      deckGroup.add(foot);
    }
  }

  // Machined anodized dark-aluminum base plate + chamfered top rim
  const benchMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1b2230,
      roughness: 0.3,
      metalness: 0.84,
    })
  );
  const benchRimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.24,
      metalness: 0.9,
    })
  );
  const benchPlate = new THREE.Mesh(
    track(new THREE.BoxGeometry(11.8, 0.36, 8.2)),
    benchMat
  );
  benchPlate.position.set(0, 0.34, 0);
  benchPlate.castShadow = true;
  benchPlate.receiveShadow = true;
  deckGroup.add(benchPlate);

  const benchChamfer = new THREE.Mesh(
    track(new THREE.BoxGeometry(11.92, 0.05, 8.32)),
    benchRimMat
  );
  benchChamfer.position.set(0, 0.51, 0);
  deckGroup.add(benchChamfer);

  // Precision brass corner standoffs
  const brassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd4a34a,
      roughness: 0.24,
      metalness: 0.9,
    })
  );
  const boltGeo = track(new THREE.CylinderGeometry(0.19, 0.19, 0.44, 14));
  for (const sx of [-5.45, 5.45]) {
    for (const sz of [-3.65, 3.65]) {
      const bolt = new THREE.Mesh(boltGeo, brassMat);
      bolt.position.set(sx, 0.38, sz);
      deckGroup.add(bolt);
    }
  }

  // Engraved silkscreen labels on the aluminum front lip (clean in Chapter 1!)
  const k1Silk = new THREE.Mesh(
    track(new THREE.PlaneGeometry(2.15, 0.36)),
    track(
      new THREE.MeshBasicMaterial({
        map: track(createPlateSilkscreenTexture('K1 · NAV / MODE', '#38bdf8', maxAnisotropy)),
        transparent: true,
      })
    )
  );
  k1Silk.rotation.x = -Math.PI / 2;
  k1Silk.position.set(1.8, 0.54, 3.74);
  deckGroup.add(k1Silk);

  const k2Silk = new THREE.Mesh(
    track(new THREE.PlaneGeometry(2.15, 0.36)),
    track(
      new THREE.MeshBasicMaterial({
        map: track(createPlateSilkscreenTexture('K2 · VOL / MUTE', '#22c55e', maxAnisotropy)),
        transparent: true,
      })
    )
  );
  k2Silk.rotation.x = -Math.PI / 2;
  k2Silk.position.set(4.15, 0.54, 3.74);
  deckGroup.add(k2Silk);

  // Two crisp 400-tie-point white breadboards (A = MCU, B = TFT + Encoders)
  const bbTex = track(createBreadboardTexture(maxAnisotropy));
  const bbMat = track(
    new THREE.MeshStandardMaterial({
      map: bbTex,
      roughness: 0.4,
      metalness: 0.08,
    })
  );
  const bbGeo = track(new THREE.BoxGeometry(4.85, 0.42, 6.75));
  const bbA = new THREE.Mesh(bbGeo, bbMat);
  bbA.position.set(-2.75, 0.74, -0.05);
  bbA.castShadow = true;
  bbA.receiveShadow = true;

  const bbB = new THREE.Mesh(bbGeo, bbMat);
  bbB.position.set(2.75, 0.74, -0.05);
  bbB.castShadow = true;
  bbB.receiveShadow = true;
  deckGroup.add(bbA, bbB);

  // --- Swappable 6-Board MCU Module on Breadboard A ---
  const mcuGroup = new THREE.Group();
  mcuGroup.position.set(-2.75, 1.14, -0.2);

  const mcuPcbMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x161b26,
      roughness: 0.38,
      metalness: 0.32,
    })
  );
  const mcuPcb = new THREE.Mesh(
    track(new THREE.BoxGeometry(2.25, 0.16, 4.95)),
    mcuPcbMat
  );
  mcuPcb.castShadow = true;
  mcuGroup.add(mcuPcb);

  // Accent rim trace
  const mcuAccentMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.95,
      roughness: 0.25,
    })
  );
  const mcuAccentStrip = new THREE.Mesh(
    track(new THREE.BoxGeometry(2.31, 0.05, 5.01)),
    mcuAccentMat
  );
  mcuAccentStrip.position.y = -0.05;
  mcuGroup.add(mcuAccentStrip);

  // QFP / Module silicon IC package with gold pin-1 dot
  const icMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0f131b,
      roughness: 0.28,
      metalness: 0.48,
    })
  );
  const mcuChip = new THREE.Mesh(
    track(new THREE.BoxGeometry(1.06, 0.2, 1.06)),
    icMat
  );
  mcuChip.position.set(0, 0.18, -0.15);
  mcuChip.rotation.y = Math.PI / 4;
  mcuGroup.add(mcuChip);

  // Double-row gold solder header pins seated into Breadboard A
  const pinGeo = track(new THREE.CylinderGeometry(0.04, 0.04, 0.34, 8));
  for (let p = 0; p < 14; p++) {
    const pz = -2.1 + p * 0.32;
    const pL = new THREE.Mesh(pinGeo, brassMat);
    pL.position.set(-0.92, -0.06, pz);
    const pR = new THREE.Mesh(pinGeo, brassMat);
    pR.position.set(0.92, -0.06, pz);
    mcuGroup.add(pL, pR);
  }

  // Machined metallic USB-C receptacle facing left (-X) cleanly toward the braided USB-C cable!
  const usbShellMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      roughness: 0.2,
      metalness: 0.92,
    })
  );
  const mcuUsbPort = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.68, 0.3, 0.82)),
    usbShellMat
  );
  mcuUsbPort.position.set(-0.88, 0.15, 0.1);
  mcuGroup.add(mcuUsbPort);

  // Crisp silkscreen MCU board badge
  const badgeCanvas = document.createElement('canvas');
  badgeCanvas.width = 320;
  badgeCanvas.height = 128;
  drawBoardBadge(badgeCanvas, 'stm32f411ce_blackpill');
  const badgeTex = track(new THREE.CanvasTexture(badgeCanvas));
  badgeTex.colorSpace = THREE.SRGBColorSpace;
  badgeTex.anisotropy = maxAnisotropy;
  const badgeMesh = new THREE.Mesh(
    track(new THREE.PlaneGeometry(1.96, 0.78)),
    track(new THREE.MeshBasicMaterial({ map: badgeTex }))
  );
  badgeMesh.rotation.x = -Math.PI / 2;
  badgeMesh.position.set(0, 0.1, 1.52);
  mcuGroup.add(badgeMesh);

  // Real physical status LED on Breadboard A
  const statusLedMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x22c55e,
      emissiveIntensity: 1.85,
      roughness: 0.15,
    })
  );
  const statusLed = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.18, 16, 16)),
    statusLedMat
  );
  statusLed.position.set(-1.62, -0.02, 2.25);
  mcuGroup.add(statusLed);

  deckGroup.add(mcuGroup);

  // --- Tidy Color-Coded Curved 3D Jumper Wires bridging Breadboard A -> B ---
  const wireSpecs: { color: number; zA: number; zB: number; arcH: number }[] = [
    { color: 0xf97316, zA: -2.0, zB: -2.15, arcH: 1.95 }, // SPI MOSI
    { color: 0xeab308, zA: -1.5, zB: -1.7, arcH: 2.15 }, // SPI SCK
    { color: 0x22c55e, zA: -1.0, zB: -1.25, arcH: 1.88 }, // SPI CS
    { color: 0x3b82f6, zA: -0.5, zB: -0.8, arcH: 2.08 }, // SPI DC
    { color: 0xa855f7, zA: 0.0, zB: -0.35, arcH: 1.82 }, // SPI RST
    { color: 0xf8fafc, zA: 0.5, zB: 0.1, arcH: 1.98 }, // TFT BL
    { color: 0x06b6d4, zA: 1.0, zB: 1.25, arcH: 1.65 }, // K1 A
    { color: 0x14b8a6, zA: 1.4, zB: 1.6, arcH: 1.74 }, // K1 B
    { color: 0xec4899, zA: 1.8, zB: 2.0, arcH: 1.58 }, // K2 A
    { color: 0xf59e0b, zA: 2.2, zB: 2.4, arcH: 1.7 }, // K2 B
    { color: 0xef4444, zA: -2.6, zB: -2.65, arcH: 1.38 }, // 3V3
    { color: 0x1e293b, zA: 2.65, zB: 2.75, arcH: 1.35 }, // GND
  ];
  for (const w of wireSpecs) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.25, 0.96, w.zA),
      new THREE.Vector3(-0.25, w.arcH, (w.zA + w.zB) * 0.5),
      new THREE.Vector3(0.35, w.arcH * 0.92, w.zB),
      new THREE.Vector3(0.95, 0.96, w.zB),
    ]);
    const wire = new THREE.Mesh(
      track(new THREE.TubeGeometry(curve, 18, 0.055, 8, false)),
      track(
        new THREE.MeshStandardMaterial({
          color: w.color,
          roughness: 0.42,
          metalness: 0.1,
        })
      )
    );
    wire.castShadow = true;
    deckGroup.add(wire);
  }

  // --- Glossy Recessed GMT020-02 2.0" 320x240 IPS TFT Module on Breadboard B ---
  const tftGroup = new THREE.Group();
  tftGroup.position.set(2.9, 2.22, -1.25);
  tftGroup.rotation.x = -0.34;

  const tftPcb = new THREE.Mesh(
    track(new THREE.BoxGeometry(4.05, 3.08, 0.16)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0x1d4ed8,
        roughness: 0.36,
        metalness: 0.32,
      })
    )
  );
  tftPcb.castShadow = true;
  tftGroup.add(tftPcb);

  const tftBezel = new THREE.Mesh(
    track(new THREE.BoxGeometry(3.78, 2.84, 0.13)),
    track(
      new THREE.MeshPhysicalMaterial({
        color: 0x090c12,
        roughness: 0.1,
        metalness: 0.15,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
      })
    )
  );
  tftBezel.position.z = 0.12;
  tftGroup.add(tftBezel);

  // Crisp Live CanvasTexture(tftCanvas) with max anisotropy
  const tftTexture = track(new THREE.CanvasTexture(tftCanvas));
  tftTexture.colorSpace = THREE.SRGBColorSpace;
  tftTexture.minFilter = THREE.LinearFilter;
  tftTexture.magFilter = THREE.LinearFilter;
  tftTexture.anisotropy = maxAnisotropy;

  const tftScreenMat = track(
    new THREE.MeshBasicMaterial({
      map: tftTexture,
      color: new THREE.Color(0xffffff),
    })
  );
  const tftScreen = new THREE.Mesh(
    track(new THREE.PlaneGeometry(3.48, 2.6)),
    tftScreenMat
  );
  tftScreen.position.z = 0.195;
  tftGroup.add(tftScreen);

  // Subtle glossy IPS cover glass reflection layer
  const tftGlass = new THREE.Mesh(
    track(new THREE.PlaneGeometry(3.52, 2.64)),
    track(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.05,
        metalness: 0.0,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.06,
        depthWrite: false,
      })
    )
  );
  tftGlass.position.z = 0.205;
  tftGroup.add(tftGlass);

  // Brass standoffs into Breadboard B
  const legGeo = track(new THREE.CylinderGeometry(0.075, 0.075, 1.38, 10));
  for (const lx of [-1.35, 1.35]) {
    const leg = new THREE.Mesh(legGeo, brassMat);
    leg.position.set(lx, -1.24, -0.28);
    leg.rotation.x = 0.34;
    tftGroup.add(leg);
  }
  deckGroup.add(tftGroup);

  // --- Machined Knurled Brushed-Aluminum K1 & K2 Rotary Encoders ---
  const knurlTex = track(createKnurledMetalTexture(maxAnisotropy));
  const knurlSideMat = track(
    new THREE.MeshStandardMaterial({
      map: knurlTex,
      roughness: 0.26,
      metalness: 0.9,
    })
  );
  const knobTopMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.2,
      metalness: 0.92,
    })
  );

  // Floating encoder helper sprites (shown in Chapter 2+ to keep Chapter 1 ultra-clean!)
  const encoderSpritesGroup = new THREE.Group();
  encoderSpritesGroup.visible = false;
  deckGroup.add(encoderSpritesGroup);

  const createEncoder = (
    x: number,
    z: number,
    accentHex: number,
    prefix: 'k1' | 'k2',
    label: string
  ) => {
    const encRoot = new THREE.Group();
    encRoot.position.set(x, 0.96, z);

    // EC11 brushed metal housing
    const housing = new THREE.Mesh(
      track(new THREE.BoxGeometry(1.04, 0.48, 1.04)),
      track(
        new THREE.MeshStandardMaterial({
          color: 0x94a3b8,
          roughness: 0.3,
          metalness: 0.85,
        })
      )
    );
    housing.position.y = 0.24;
    housing.castShadow = true;
    encRoot.add(housing);

    // Brass threaded bushing + hex nut
    const bushing = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.28, 0.32, 0.24, 16)),
      brassMat
    );
    bushing.position.y = 0.58;
    encRoot.add(bushing);

    // Rotating knurled brushed-aluminum knob cap
    const knobPivot = new THREE.Group();
    knobPivot.position.y = 1.0;

    // Knurled cylinder skirt
    const knobSkirt = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.56, 0.6, 0.72, 32, 1, true)),
      knurlSideMat
    );
    knobSkirt.castShadow = true;
    knobPivot.add(knobSkirt);

    // Chamfered brushed aluminum top cap
    const knobTop = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.52, 0.56, 0.1, 32)),
      knobTopMat
    );
    knobTop.position.y = 0.39;
    knobTop.castShadow = true;
    knobPivot.add(knobTop);

    // Anodized accent collar ring
    const accentRing = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.57, 0.032, 8, 28)),
      track(
        new THREE.MeshStandardMaterial({
          color: accentHex,
          emissive: accentHex,
          emissiveIntensity: 0.85,
          roughness: 0.25,
        })
      )
    );
    accentRing.rotation.x = Math.PI / 2;
    accentRing.position.y = -0.32;
    knobPivot.add(accentRing);

    // Machined high-contrast top indicator slot
    const indicatorSlot = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.09, 0.04, 0.34)),
      track(
        new THREE.MeshStandardMaterial({
          color: 0x0f172a,
          emissive: accentHex,
          emissiveIntensity: 1.35,
          roughness: 0.2,
        })
      )
    );
    indicatorSlot.position.set(0, 0.445, -0.22);
    knobPivot.add(indicatorSlot);

    tagAction(knobPivot, 'hardware-deck', `${prefix}-press`);
    encRoot.add(knobPivot);

    // Tactile clickable CCW (left) and CW (right) micro pads
    const padGeo = track(new THREE.CylinderGeometry(0.22, 0.25, 0.12, 16));
    const padMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x263144,
        emissive: accentHex,
        emissiveIntensity: 0.45,
        roughness: 0.3,
        metalness: 0.65,
      })
    );
    const ccwPad = new THREE.Mesh(padGeo, padMat);
    ccwPad.position.set(-0.78, 0.12, 0.32);
    tagAction(ccwPad, 'hardware-deck', `${prefix}-ccw`);

    const cwPad = new THREE.Mesh(padGeo, padMat);
    cwPad.position.set(0.78, 0.12, 0.32);
    tagAction(cwPad, 'hardware-deck', `${prefix}-cw`);

    encRoot.add(ccwPad, cwPad);
    deckGroup.add(encRoot);

    // Chapter 2+ floating callout sprite
    const lblTex = track(
      createMicroSprite(label, `#${accentHex.toString(16).padStart(6, '0')}`)
    );
    const lblSprite = new THREE.Sprite(
      track(new THREE.SpriteMaterial({ map: lblTex, transparent: true }))
    );
    lblSprite.scale.set(1.95, 0.48, 1);
    lblSprite.position.set(x, 3.05, z + 0.3);
    tagAction(lblSprite, 'hardware-deck', `${prefix}-press`);
    encoderSpritesGroup.add(lblSprite);

    return knobPivot;
  };

  const k1Knob = createEncoder(1.75, 1.9, 0x38bdf8, 'k1', 'K1 · NAV / MODE');
  const k2Knob = createEncoder(4.0, 1.9, 0x22c55e, 'k2', 'K2 · VOL / MUTE');

  // --- 4 Hovering FreeRTOS Task Orbs (Chapter 2+ overlay) ---
  const freertosOrbsGroup = new THREE.Group();
  freertosOrbsGroup.name = 'FreeRtosOrbsGroup';
  freertosOrbsGroup.visible = false;

  const rtosTasks = [
    { name: 'ProtocolTask', color: 0x38bdf8, hex: '#38bdf8', x: -3.7 },
    { name: 'InputTask', color: 0x22c55e, hex: '#22c55e', x: -1.25 },
    { name: 'DisplayTask', color: 0xa855f7, hex: '#a855f7', x: 1.25 },
    { name: 'HealthTask', color: 0xf59e0b, hex: '#f59e0b', x: 3.7 },
  ];
  const rtosOrbs: {
    pivot: THREE.Group;
    core: THREE.Mesh;
    ring: THREE.Mesh;
    baseY: number;
    phase: number;
  }[] = [];

  for (let i = 0; i < rtosTasks.length; i++) {
    const task = rtosTasks[i];
    const pivot = new THREE.Group();
    const baseY = 4.35 + (i === 1 || i === 2 ? 0.55 : 0);
    pivot.position.set(task.x, baseY, -4.6);

    const core = new THREE.Mesh(
      track(new THREE.OctahedronGeometry(0.48, 0)),
      track(
        new THREE.MeshStandardMaterial({
          color: task.color,
          emissive: task.color,
          emissiveIntensity: 0.9,
          roughness: 0.2,
          metalness: 0.4,
        })
      )
    );
    pivot.add(core);

    const ring = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.76, 0.032, 8, 24)),
      track(
        new THREE.MeshBasicMaterial({
          color: task.color,
          transparent: true,
          opacity: 0.72,
        })
      )
    );
    pivot.add(ring);

    const taskTex = track(createMicroSprite(task.name, task.hex));
    const taskSprite = new THREE.Sprite(
      track(new THREE.SpriteMaterial({ map: taskTex, transparent: true }))
    );
    taskSprite.scale.set(2.15, 0.52, 1);
    taskSprite.position.y = 1.1;
    pivot.add(taskSprite);

    freertosOrbsGroup.add(pivot);
    rtosOrbs.push({ pivot, core, ring, baseY, phase: i * 1.4 });
  }
  deckGroup.add(freertosOrbsGroup);

  // Tag deckGroup without overwriting encoder controlAction hotspots
  deckGroup.userData.exhibitId = 'hardware-deck';
  deckGroup.traverse((child) => {
    if (!child.userData.exhibitId) {
      child.userData.exhibitId = 'hardware-deck';
    }
  });
  group.add(deckGroup);

  // =========================================================================
  // 2. SLEEK BRAIDED USB-C CABLE (ALWAYS VISIBLE) + PACKET TUNNEL (CH 2+)
  //    Connects Laptop right USB-C port (-5.35, 0.30, -3.25) -> Deck MCU (5.92, 1.28, -2.95)
  // =========================================================================
  const usbGroup = new THREE.Group();
  usbGroup.name = 'UsbCableGroup';

  const cableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-5.35, 0.30, -3.25),
    new THREE.Vector3(-3.2, 0.21, -2.65),
    new THREE.Vector3(0.25, 0.19, -2.15),
    new THREE.Vector3(3.45, 0.36, -2.45),
    new THREE.Vector3(5.92, 1.26, -2.98),
  ]);

  const braidTex = track(createBraidedCableTexture(maxAnisotropy));
  const cableMesh = new THREE.Mesh(
    track(new THREE.TubeGeometry(cableCurve, 64, 0.15, 14, false)),
    track(
      new THREE.MeshStandardMaterial({
        map: braidTex,
        roughness: 0.58,
        metalness: 0.18,
      })
    )
  );
  cableMesh.castShadow = true;
  usbGroup.add(cableMesh);

  // Machined anodized USB-C connector shells + strain-relief collars at both ends
  const plugGeo = track(new THREE.CylinderGeometry(0.24, 0.24, 0.72, 16));
  const bootGeo = track(new THREE.CylinderGeometry(0.18, 0.21, 0.34, 14));
  const plugMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.24,
      metalness: 0.88,
    })
  );
  for (const [uPlug, uBoot] of [
    [0.015, 0.055],
    [0.985, 0.945],
  ] as [number, number][]) {
    const pt = cableCurve.getPoint(uPlug);
    const tangent = cableCurve.getTangent(uPlug);
    const plug = new THREE.Mesh(plugGeo, plugMat);
    plug.position.copy(pt);
    plug.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent);
    usbGroup.add(plug);

    const bpt = cableCurve.getPoint(uBoot);
    const btan = cableCurve.getTangent(uBoot);
    const boot = new THREE.Mesh(bootGeo, rubberMat);
    boot.position.copy(bpt);
    boot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), btan);
    usbGroup.add(boot);
  }

  // --- Chapter 2+ Transparent Glowing COBS+CRC-16 Packet Tunnel & Packets ---
  const packetTunnelGroup = new THREE.Group();
  packetTunnelGroup.name = 'PacketTunnelGroup';
  packetTunnelGroup.visible = false;

  const tunnelCurve = new THREE.CatmullRomCurve3([
    cableCurve.getPoint(0.14),
    cableCurve.getPoint(0.32),
    cableCurve.getPoint(0.5),
    cableCurve.getPoint(0.68),
    cableCurve.getPoint(0.86),
  ]);
  const tunnelMesh = new THREE.Mesh(
    track(new THREE.TubeGeometry(tunnelCurve, 44, 0.64, 18, false)),
    track(
      new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.2,
        roughness: 0.1,
        metalness: 0.05,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      })
    )
  );
  packetTunnelGroup.add(tunnelMesh);

  const gateRingGeo = track(new THREE.TorusGeometry(0.74, 0.045, 10, 28));
  const gateRingMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.95,
      roughness: 0.2,
      metalness: 0.7,
    })
  );
  for (const u of [0.15, 0.38, 0.62, 0.85]) {
    const pt = tunnelCurve.getPoint(u);
    const tangent = tunnelCurve.getTangent(u);
    const ring = new THREE.Mesh(gateRingGeo, gateRingMat);
    ring.position.copy(pt);
    ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tangent);
    packetTunnelGroup.add(ring);
  }

  // Pool of animated COBS+CRC-16 packet pulses
  const packetGeo = track(new THREE.CapsuleGeometry(0.14, 0.48, 6, 12));
  const packetPool: PacketPulse[] = [];
  for (let i = 0; i < 20; i++) {
    const mat = track(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.92,
      })
    );
    const mesh = new THREE.Mesh(packetGeo, mat);
    mesh.visible = false;
    packetTunnelGroup.add(mesh);
    packetPool.push({
      mesh,
      mat,
      active: false,
      t: 0,
      direction: 1,
      speed: 0.7,
    });
  }

  usbGroup.add(packetTunnelGroup);
  tagExhibit(usbGroup, 'usb-wire-bridge');
  group.add(usbGroup);

  // =========================================================================
  // 3. ED25519 BOOTLOADER VAULT (`bootloader-vault` at (21, 0, 3.5)) — CH 2+
  // =========================================================================
  const bootloaderVaultGroup = new THREE.Group();
  bootloaderVaultGroup.name = 'BootloaderVaultGroup';
  bootloaderVaultGroup.position.set(21, 0, 3.5);
  bootloaderVaultGroup.visible = false;

  const vaultBase = new THREE.Mesh(
    track(new THREE.CylinderGeometry(4.0, 4.4, 0.58, 6)),
    benchMat
  );
  vaultBase.position.y = 0.29;
  vaultBase.castShadow = true;
  vaultBase.receiveShadow = true;
  bootloaderVaultGroup.add(vaultBase);

  const vaultCore = new THREE.Mesh(
    track(new THREE.CylinderGeometry(1.85, 2.15, 4.1, 6)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0x172033,
        roughness: 0.32,
        metalness: 0.84,
      })
    )
  );
  vaultCore.position.y = 2.65;
  vaultCore.castShadow = true;
  bootloaderVaultGroup.add(vaultCore);

  const keyRing0 = new THREE.Mesh(
    track(new THREE.TorusGeometry(2.8, 0.1, 10, 6)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x38bdf8,
        emissiveIntensity: 1.2,
        roughness: 0.2,
        metalness: 0.8,
      })
    )
  );
  keyRing0.position.y = 2.95;
  bootloaderVaultGroup.add(keyRing0);

  const keyRing1 = new THREE.Mesh(
    track(new THREE.TorusGeometry(3.2, 0.09, 10, 6)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.15,
        roughness: 0.2,
        metalness: 0.85,
      })
    )
  );
  keyRing1.position.y = 2.95;
  bootloaderVaultGroup.add(keyRing1);

  const flashBarMats: THREE.MeshStandardMaterial[] = [];
  const flashBarGeo = track(new THREE.BoxGeometry(1.4, 0.22, 0.22));
  for (let i = 0; i < 8; i++) {
    const mat = track(
      new THREE.MeshStandardMaterial({
        color: 0x22c55e,
        emissive: 0x22c55e,
        emissiveIntensity: 0.65,
        roughness: 0.25,
      })
    );
    const bar = new THREE.Mesh(flashBarGeo, mat);
    bar.position.set(0, 1.2 + i * 0.39, 2.05);
    bootloaderVaultGroup.add(bar);
    flashBarMats.push(mat);
  }

  const shieldMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x22c55e,
      emissive: 0x22c55e,
      emissiveIntensity: 0.32,
      roughness: 0.1,
      metalness: 0.1,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const shieldMesh = new THREE.Mesh(
    track(new THREE.CylinderGeometry(3.55, 3.55, 5.0, 6, 1, true)),
    shieldMat
  );
  shieldMesh.position.y = 3.1;
  bootloaderVaultGroup.add(shieldMesh);

  tagExhibit(bootloaderVaultGroup, 'bootloader-vault');
  group.add(bootloaderVaultGroup);

  // =========================================================================
  // DYNAMIC UPDATE STATE
  // =========================================================================
  let currentBoardId: BoardId = 'stm32f411ce_blackpill';
  let lastSeenPacketId = 0;
  let idleHeartbeatTimer = 0;
  let internalsReveal = 0;
  const tmpTangent = new THREE.Vector3();
  const upVec = new THREE.Vector3(0, 1, 0);

  function spawnPacket(direction: 1 | -1, colorHex: number): void {
    const slot = packetPool.find((p) => !p.active);
    if (!slot) return;
    slot.active = true;
    slot.direction = direction;
    slot.t = direction === 1 ? 0.03 : 0.97;
    slot.speed = 0.62 + Math.random() * 0.24;
    slot.mat.color.setHex(colorHex);
    slot.mesh.visible = true;
  }

  function update(
    dt: number,
    elapsed: number,
    snap: VirtualDeckSnapshot,
    chapter: ChapterId
  ): void {
    // 1. Live TFT screen update + backlight/sleep dimming
    tftTexture.needsUpdate = true;
    const brightness = snap.displaySleeping
      ? 0.08
      : 0.28 + (snap.backlightPct / 100) * 0.72;
    tftScreenMat.color.setRGB(brightness, brightness, brightness);

    // 2. Swappable MCU Board appearance
    if (snap.activeBoard !== currentBoardId) {
      currentBoardId = snap.activeBoard;
      const spec = BOARD_MAP[currentBoardId];
      if (spec) {
        mcuPcbMat.color.setHex(spec.pcbColor);
        mcuAccentMat.color.setHex(spec.accentColor);
        mcuAccentMat.emissive.setHex(spec.accentColor);
        usbShellMat.color.setHex(
          spec.usbKind.toLowerCase().includes('micro') ? 0x94a3b8 : 0xe2e8f0
        );
        drawBoardBadge(badgeCanvas, currentBoardId);
        badgeTex.needsUpdate = true;
      }
    }

    // 3. Physically rotate K1 & K2 knurled aluminum knobs
    k1Knob.rotation.y = -snap.k1Angle;
    k2Knob.rotation.y = -snap.k2Angle;

    // 4. Status LED behavior
    if (snap.linkState === 'READY') {
      statusLedMat.color.setHex(0x22c55e);
      statusLedMat.emissive.setHex(0x22c55e);
      statusLedMat.emissiveIntensity = 1.85;
    } else if (snap.linkState === 'HANDSHAKING' || snap.linkState === 'SYNCING') {
      const pulse = Math.sin(elapsed * Math.PI * 4) > 0 ? 2.4 : 0.18;
      statusLedMat.color.setHex(0x38bdf8);
      statusLedMat.emissive.setHex(0x38bdf8);
      statusLedMat.emissiveIntensity = pulse;
    } else if (snap.linkState === 'BOOTLOADER') {
      const pulse = 0.8 + Math.sin(elapsed * 8) * 0.8;
      statusLedMat.color.setHex(0xf59e0b);
      statusLedMat.emissive.setHex(0xf59e0b);
      statusLedMat.emissiveIntensity = pulse;
    } else {
      statusLedMat.color.setHex(0x8b5cf6);
      statusLedMat.emissive.setHex(0x8b5cf6);
      statusLedMat.emissiveIntensity = 0.45 + Math.sin(elapsed * 2) * 0.25;
    }

    // 5. Chapter 2+ Internals Reveal (Packet Tunnel, FreeRTOS Orbs, Bootloader Vault)
    const targetInternals = chapter >= 2 ? 1 : 0;
    internalsReveal = THREE.MathUtils.lerp(
      internalsReveal,
      targetInternals,
      1 - Math.exp(-5.5 * dt)
    );
    const showInternals = internalsReveal > 0.015;
    packetTunnelGroup.visible = showInternals;
    freertosOrbsGroup.visible = showInternals;
    bootloaderVaultGroup.visible = showInternals;
    encoderSpritesGroup.visible = chapter >= 2;

    if (!showInternals) return;

    freertosOrbsGroup.scale.setScalar(0.65 + internalsReveal * 0.35);
    bootloaderVaultGroup.position.y = (1 - internalsReveal) * -2.0;
    bootloaderVaultGroup.scale.setScalar(0.84 + internalsReveal * 0.16);

    // 6. Animate 4 FreeRTOS Task Orbs
    for (const orb of rtosOrbs) {
      orb.pivot.position.y = orb.baseY + Math.sin(elapsed * 1.9 + orb.phase) * 0.24;
      orb.core.rotation.y = elapsed * 0.9 + orb.phase;
      orb.core.rotation.x = Math.sin(elapsed * 0.7 + orb.phase) * 0.35;
      orb.ring.rotation.x = elapsed * 1.1 + orb.phase;
      orb.ring.rotation.y = elapsed * 0.65;
    }

    // 7. USB-C Highway Packets from snap.recentPackets
    let maxSeenId = lastSeenPacketId;
    for (const pkt of snap.recentPackets) {
      if (pkt.id > lastSeenPacketId) {
        if (pkt.direction === 'host-to-deck') {
          spawnPacket(1, 0x38bdf8);
        } else if (pkt.direction === 'deck-to-host') {
          spawnPacket(-1, 0x34d399);
        }
        if (pkt.id > maxSeenId) maxSeenId = pkt.id;
      }
    }
    lastSeenPacketId = maxSeenId;

    if (snap.linkState === 'READY') {
      idleHeartbeatTimer += dt;
      if (idleHeartbeatTimer >= 1.1) {
        idleHeartbeatTimer = 0;
        spawnPacket(1, 0x38bdf8);
      }
    }

    for (const pulse of packetPool) {
      if (!pulse.active) continue;
      pulse.t += pulse.direction * pulse.speed * dt;
      if (pulse.t < 0.02 || pulse.t > 0.98) {
        pulse.active = false;
        pulse.mesh.visible = false;
        continue;
      }
      cableCurve.getPoint(pulse.t, pulse.mesh.position);
      cableCurve.getTangent(pulse.t, tmpTangent);
      pulse.mesh.quaternion.setFromUnitVectors(upVec, tmpTangent);
    }

    // 8. Bootloader Vault Ed25519 Key Rings, Flash Bars & Reactive Shield
    const verifying = snap.bootloaderState === 'VERIFYING_ED25519';
    const spinMul = verifying ? 3.2 : 1.0;
    keyRing0.rotation.x = Math.PI * 0.32 + Math.sin(elapsed * 0.6) * 0.25;
    keyRing0.rotation.y = elapsed * 0.75 * spinMul;
    keyRing1.rotation.x = -Math.PI * 0.28 + Math.cos(elapsed * 0.5) * 0.22;
    keyRing1.rotation.z = -elapsed * 0.62 * spinMul;

    let shieldColor = 0x22c55e;
    let shieldOpacity = 0.22;
    if (
      snap.bootloaderState === 'BOOTLOADER_READY' ||
      snap.bootloaderState === 'ERASING' ||
      snap.bootloaderState === 'UPLOADING' ||
      snap.bootloaderState === 'VERIFYING_ED25519'
    ) {
      shieldColor = 0x38bdf8;
      shieldOpacity = 0.28 + Math.sin(elapsed * 5) * 0.08;
    } else if (
      snap.bootloaderState === 'TRIAL_10S' ||
      snap.bootloaderState === 'ROLLBACK_RECOVERY'
    ) {
      shieldColor = 0xf59e0b;
      shieldOpacity = 0.3 + Math.sin(elapsed * 7) * 0.1;
    } else if (snap.bootloaderState === 'SIGNATURE_REJECTED') {
      shieldColor = 0xef4444;
      shieldOpacity = 0.38 + Math.sin(elapsed * 14) * 0.2;
    }

    shieldMat.color.setHex(shieldColor);
    shieldMat.emissive.setHex(shieldColor);
    shieldMat.opacity = shieldOpacity;
    shieldMesh.rotation.y = elapsed * 0.22;

    const progressRatio =
      snap.bootloaderState === 'APP_CONFIRMED'
        ? 1
        : Math.max(0.12, snap.bootloaderProgress / 100);
    const activeBars = Math.round(progressRatio * flashBarMats.length);
    for (let i = 0; i < flashBarMats.length; i++) {
      const m = flashBarMats[i];
      m.color.setHex(shieldColor);
      m.emissive.setHex(shieldColor);
      m.emissiveIntensity = i < activeBars ? 1.35 : 0.1;
    }
  }

  function dispose(): void {
    for (const d of disposables) {
      d.dispose();
    }
  }

  return {
    group,
    packetTunnelGroup,
    freertosOrbsGroup,
    bootloaderVaultGroup,
    update,
    dispose,
  };
}
