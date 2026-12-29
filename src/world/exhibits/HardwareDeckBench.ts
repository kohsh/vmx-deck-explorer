import * as THREE from 'three';
import { BOARD_MAP } from '../../data/knowledgeGraph.ts';
import type { BoardId, VirtualDeckSnapshot } from '../../types.ts';

export interface HardwareDeckBenchRig {
  group: THREE.Group;
  update: (dt: number, elapsed: number, snap: VirtualDeckSnapshot) => void;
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

function createBreadboardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle plastic bevel lines
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 504, 504);

  // Power rails (top & bottom)
  const drawRail = (yBase: number) => {
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(24, yBase);
    ctx.lineTo(488, yBase);
    ctx.stroke();

    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(24, yBase + 38);
    ctx.lineTo(488, yBase + 38);
    ctx.stroke();

    ctx.fillStyle = '#1e293b';
    for (let col = 0; col < 25; col++) {
      const x = 32 + col * 18.6;
      if (col % 6 === 5) continue;
      ctx.fillRect(x, yBase + 8, 7, 7);
      ctx.fillRect(x, yBase + 22, 7, 7);
    }
  };

  drawRail(20);
  drawRail(454);

  // Center DIP channel
  ctx.fillStyle = '#dde4ee';
  ctx.fillRect(16, 240, 480, 32);

  // 30 columns x 5 rows on upper and lower tie-point banks
  ctx.fillStyle = '#1e293b';
  for (let col = 0; col < 30; col++) {
    const x = 22 + col * 15.8;
    for (let row = 0; row < 5; row++) {
      ctx.fillRect(x, 86 + row * 28, 7, 7);
      ctx.fillRect(x, 290 + row * 28, 7, 7);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBraidedCableTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#141824';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#2b3548';
  ctx.lineWidth = 6;
  for (let i = -256; i < 512; i += 20) {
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
  tex.repeat.set(16, 2);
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

function drawBoardBadge(
  canvas: HTMLCanvasElement,
  boardId: BoardId
): void {
  const ctx = canvas.getContext('2d')!;
  const spec = BOARD_MAP[boardId];
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = 'rgba(10, 14, 22, 0.85)';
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
  tftCanvas: HTMLCanvasElement
): HardwareDeckBenchRig {
  const group = new THREE.Group();
  group.name = 'HardwareDeckBenchRig';

  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // =========================================================================
  // 1. GIANT DUAL-BREADBOARD VMX DECK (`hardware-deck` at (16, 0, -6))
  // =========================================================================
  const deckGroup = new THREE.Group();
  deckGroup.position.set(16, 0, -6);
  deckGroup.rotation.y = -0.22;

  // Anodized aluminum bench plate
  const benchMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e2636,
      roughness: 0.36,
      metalness: 0.78,
    })
  );
  const benchPlate = new THREE.Mesh(
    track(new THREE.BoxGeometry(13.8, 0.45, 9.6)),
    benchMat
  );
  benchPlate.position.set(0, 0.225, 0);
  benchPlate.castShadow = true;
  benchPlate.receiveShadow = true;
  deckGroup.add(benchPlate);

  // Brass corner standoffs
  const brassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd4a34a,
      roughness: 0.28,
      metalness: 0.88,
    })
  );
  const boltGeo = track(new THREE.CylinderGeometry(0.22, 0.22, 0.52, 12));
  for (const sx of [-6.35, 6.35]) {
    for (const sz of [-4.25, 4.25]) {
      const bolt = new THREE.Mesh(boltGeo, brassMat);
      bolt.position.set(sx, 0.28, sz);
      deckGroup.add(bolt);
    }
  }

  // Two 400-tie-point white breadboards (A = left MCU, B = right TFT + Encoders)
  const bbTex = track(createBreadboardTexture());
  const bbMat = track(
    new THREE.MeshStandardMaterial({
      map: bbTex,
      roughness: 0.48,
      metalness: 0.05,
    })
  );
  const bbGeo = track(new THREE.BoxGeometry(5.6, 0.48, 7.6));
  const bbA = new THREE.Mesh(bbGeo, bbMat);
  bbA.position.set(-3.2, 0.68, 0.2);
  bbA.castShadow = true;
  bbA.receiveShadow = true;

  const bbB = new THREE.Mesh(bbGeo, bbMat);
  bbB.position.set(3.2, 0.68, 0.2);
  bbB.castShadow = true;
  bbB.receiveShadow = true;
  deckGroup.add(bbA, bbB);

  // --- Swappable MCU Board on Breadboard A ---
  const mcuGroup = new THREE.Group();
  mcuGroup.position.set(-3.2, 1.15, -0.35);

  const mcuPcbMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x161922,
      roughness: 0.42,
      metalness: 0.28,
    })
  );
  const mcuPcb = new THREE.Mesh(
    track(new THREE.BoxGeometry(2.5, 0.2, 5.4)),
    mcuPcbMat
  );
  mcuPcb.castShadow = true;
  mcuGroup.add(mcuPcb);

  // Accent LED strip / board rim
  const mcuAccentMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.15,
      roughness: 0.25,
    })
  );
  const mcuAccentStrip = new THREE.Mesh(
    track(new THREE.BoxGeometry(2.58, 0.06, 5.46)),
    mcuAccentMat
  );
  mcuAccentStrip.position.y = -0.06;
  mcuGroup.add(mcuAccentStrip);

  // Main MCU IC silicon package
  const icMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0f131b,
      roughness: 0.3,
      metalness: 0.45,
    })
  );
  const mcuChip = new THREE.Mesh(
    track(new THREE.BoxGeometry(1.15, 0.22, 1.15)),
    icMat
  );
  mcuChip.position.set(0, 0.2, -0.1);
  mcuChip.rotation.y = Math.PI / 4;
  mcuGroup.add(mcuChip);

  // Gold pin headers seated into Breadboard A
  const headerGeo = track(new THREE.BoxGeometry(0.18, 0.42, 4.8));
  const pinL = new THREE.Mesh(headerGeo, brassMat);
  pinL.position.set(-1.05, -0.16, 0);
  const pinR = new THREE.Mesh(headerGeo, brassMat);
  pinR.position.set(1.05, -0.16, 0);
  mcuGroup.add(pinL, pinR);

  // USB Connector at left/top edge of MCU
  const usbShellMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      roughness: 0.22,
      metalness: 0.9,
    })
  );
  const mcuUsbPort = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.92, 0.36, 0.68)),
    usbShellMat
  );
  mcuUsbPort.position.set(0, 0.16, -2.65);
  mcuGroup.add(mcuUsbPort);

  // Dynamic silkscreen badge floating slightly above MCU
  const badgeCanvas = document.createElement('canvas');
  badgeCanvas.width = 320;
  badgeCanvas.height = 128;
  drawBoardBadge(badgeCanvas, 'stm32f411ce_blackpill');
  const badgeTex = track(new THREE.CanvasTexture(badgeCanvas));
  badgeTex.colorSpace = THREE.SRGBColorSpace;
  const badgeMesh = new THREE.Mesh(
    track(new THREE.PlaneGeometry(2.2, 0.88)),
    track(new THREE.MeshBasicMaterial({ map: badgeTex }))
  );
  badgeMesh.rotation.x = -Math.PI / 2;
  badgeMesh.position.set(0, 0.12, 1.55);
  mcuGroup.add(badgeMesh);

  // Status LED on Breadboard A
  const statusLedMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x22c55e,
      emissiveIntensity: 2.0,
      roughness: 0.15,
    })
  );
  const statusLed = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.24, 16, 16)),
    statusLedMat
  );
  statusLed.position.set(-1.95, 0.05, 2.3);
  mcuGroup.add(statusLed);

  deckGroup.add(mcuGroup);

  // --- Color-coded 3D Curved Jumper Wires arcing from Breadboard A to Breadboard B ---
  const wireSpecs: { color: number; zA: number; zB: number; arcH: number }[] = [
    { color: 0xf97316, zA: -2.2, zB: -2.4, arcH: 2.2 }, // SPI MOSI
    { color: 0xeab308, zA: -1.65, zB: -1.9, arcH: 2.45 }, // SPI SCK
    { color: 0x22c55e, zA: -1.1, zB: -1.4, arcH: 2.15 }, // SPI CS
    { color: 0x3b82f6, zA: -0.55, zB: -0.9, arcH: 2.35 }, // SPI DC
    { color: 0xa855f7, zA: 0.0, zB: -0.4, arcH: 2.05 }, // SPI RST
    { color: 0xf8fafc, zA: 0.55, zB: 0.1, arcH: 2.25 }, // TFT BL
    { color: 0x06b6d4, zA: 1.1, zB: 1.35, arcH: 1.85 }, // K1 A
    { color: 0x14b8a6, zA: 1.55, zB: 1.75, arcH: 1.95 }, // K1 B
    { color: 0xec4899, zA: 2.0, zB: 2.25, arcH: 1.75 }, // K2 A
    { color: 0xf59e0b, zA: 2.45, zB: 2.65, arcH: 1.9 }, // K2 B
    { color: 0xef4444, zA: -2.9, zB: -2.95, arcH: 1.45 }, // 3V3
    { color: 0x1e293b, zA: 2.95, zB: 3.05, arcH: 1.4 }, // GND
  ];
  for (const w of wireSpecs) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.45, 0.94, w.zA),
      new THREE.Vector3(-0.3, w.arcH, (w.zA + w.zB) * 0.5),
      new THREE.Vector3(0.4, w.arcH * 0.92, w.zB),
      new THREE.Vector3(1.15, 0.94, w.zB),
    ]);
    const wGeo = track(new THREE.TubeGeometry(curve, 20, 0.065, 8, false));
    const wMat = track(
      new THREE.MeshStandardMaterial({
        color: w.color,
        roughness: 0.42,
        metalness: 0.1,
      })
    );
    const wire = new THREE.Mesh(wGeo, wMat);
    wire.castShadow = true;
    deckGroup.add(wire);
  }

  // --- GMT020-02 2.0" 320x240 IPS TFT Display on Breadboard B ---
  const tftGroup = new THREE.Group();
  tftGroup.position.set(3.35, 2.35, -1.3);
  tftGroup.rotation.x = -0.35; // ergonomic angled view toward camera

  // Blue breakout PCB
  const tftPcb = new THREE.Mesh(
    track(new THREE.BoxGeometry(4.4, 3.35, 0.18)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0x1d4ed8,
        roughness: 0.42,
        metalness: 0.3,
      })
    )
  );
  tftPcb.castShadow = true;
  tftGroup.add(tftPcb);

  // Raised black bezel
  const tftBezel = new THREE.Mesh(
    track(new THREE.BoxGeometry(4.05, 3.05, 0.14)),
    icMat
  );
  tftBezel.position.z = 0.14;
  tftGroup.add(tftBezel);

  // Live CanvasTexture(tftCanvas)
  const tftTexture = track(new THREE.CanvasTexture(tftCanvas));
  tftTexture.colorSpace = THREE.SRGBColorSpace;
  tftTexture.minFilter = THREE.LinearFilter;
  tftTexture.magFilter = THREE.LinearFilter;
  const tftScreenMat = track(
    new THREE.MeshBasicMaterial({
      map: tftTexture,
      color: new THREE.Color(0xffffff),
    })
  );
  const tftScreen = new THREE.Mesh(
    track(new THREE.PlaneGeometry(3.7, 2.75)),
    tftScreenMat
  );
  tftScreen.position.z = 0.22;
  tftGroup.add(tftScreen);

  // Stand legs connecting TFT PCB down into Breadboard B
  const legGeo = track(new THREE.CylinderGeometry(0.08, 0.08, 1.5, 8));
  for (const lx of [-1.4, 1.4]) {
    const leg = new THREE.Mesh(legGeo, brassMat);
    leg.position.set(lx, -1.35, -0.3);
    leg.rotation.x = 0.35;
    tftGroup.add(leg);
  }
  deckGroup.add(tftGroup);

  // --- Interactive K1 (Nav/Mode) & K2 (Volume/Mute) Rotary Encoders ---
  const createEncoder = (
    x: number,
    z: number,
    accentHex: number,
    prefix: 'k1' | 'k2',
    label: string
  ) => {
    const encRoot = new THREE.Group();
    encRoot.position.set(x, 0.94, z);

    // EC11 metal housing
    const housing = new THREE.Mesh(
      track(new THREE.BoxGeometry(1.15, 0.55, 1.15)),
      track(
        new THREE.MeshStandardMaterial({
          color: 0x94a3b8,
          roughness: 0.32,
          metalness: 0.82,
        })
      )
    );
    housing.position.y = 0.28;
    housing.castShadow = true;
    encRoot.add(housing);

    // Brass bushing
    const bushing = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.32, 0.35, 0.28, 16)),
      brassMat
    );
    bushing.position.y = 0.65;
    encRoot.add(bushing);

    // Rotating knurled metallic knob
    const knobPivot = new THREE.Group();
    knobPivot.position.y = 1.1;

    const knobBody = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.62, 0.66, 0.85, 24)),
      track(
        new THREE.MeshStandardMaterial({
          color: 0x334155,
          roughness: 0.28,
          metalness: 0.88,
        })
      )
    );
    knobBody.castShadow = true;
    knobPivot.add(knobBody);

    // Luminous top cap & position notch (click = press)
    const capRing = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.54, 0.045, 8, 24)),
      track(
        new THREE.MeshStandardMaterial({
          color: accentHex,
          emissive: accentHex,
          emissiveIntensity: 1.25,
        })
      )
    );
    capRing.rotation.x = Math.PI / 2;
    capRing.position.y = 0.43;
    knobPivot.add(capRing);

    const notch = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.11, 0.08, 0.36)),
      track(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: accentHex,
          emissiveIntensity: 1.8,
        })
      )
    );
    notch.position.set(0, 0.44, -0.26);
    knobPivot.add(notch);

    tagAction(knobPivot, 'hardware-deck', `${prefix}-press`);
    encRoot.add(knobPivot);

    // Clickable CCW (left) and CW (right) glowing arc buttons
    const padGeo = track(new THREE.CylinderGeometry(0.28, 0.32, 0.14, 14));
    const padMat = track(
      new THREE.MeshStandardMaterial({
        color: accentHex,
        emissive: accentHex,
        emissiveIntensity: 0.75,
        roughness: 0.25,
      })
    );
    const ccwPad = new THREE.Mesh(padGeo, padMat);
    ccwPad.position.set(-0.92, 0.14, 0.35);
    tagAction(ccwPad, 'hardware-deck', `${prefix}-ccw`);

    const cwPad = new THREE.Mesh(padGeo, padMat);
    cwPad.position.set(0.92, 0.14, 0.35);
    tagAction(cwPad, 'hardware-deck', `${prefix}-cw`);

    encRoot.add(ccwPad, cwPad);

    // Micro label sprite below encoder
    const lblTex = track(
      createMicroSprite(label, `#${accentHex.toString(16).padStart(6, '0')}`)
    );
    const lblSprite = new THREE.Sprite(
      track(new THREE.SpriteMaterial({ map: lblTex, transparent: true }))
    );
    lblSprite.scale.set(2.1, 0.52, 1);
    lblSprite.position.set(0, 2.25, 0.4);
    tagAction(lblSprite, 'hardware-deck', `${prefix}-press`);
    encRoot.add(lblSprite);

    deckGroup.add(encRoot);
    return knobPivot;
  };

  const k1Knob = createEncoder(2.1, 2.1, 0x38bdf8, 'k1', 'K1 · NAV / MODE');
  const k2Knob = createEncoder(4.5, 2.1, 0x22c55e, 'k2', 'K2 · VOL / MUTE');

  // --- 4 Hovering FreeRTOS Task Orbs behind the Bench ---
  const rtosTasks = [
    { name: 'ProtocolTask', color: 0x38bdf8, hex: '#38bdf8', x: -4.2 },
    { name: 'InputTask', color: 0x22c55e, hex: '#22c55e', x: -1.4 },
    { name: 'DisplayTask', color: 0xa855f7, hex: '#a855f7', x: 1.4 },
    { name: 'HealthTask', color: 0xf59e0b, hex: '#f59e0b', x: 4.2 },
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
    const baseY = 4.6 + (i === 1 || i === 2 ? 0.65 : 0);
    pivot.position.set(task.x, baseY, -5.2);

    const core = new THREE.Mesh(
      track(new THREE.OctahedronGeometry(0.55, 0)),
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
      track(new THREE.TorusGeometry(0.88, 0.035, 8, 24)),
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
    taskSprite.scale.set(2.35, 0.58, 1);
    taskSprite.position.y = 1.25;
    pivot.add(taskSprite);

    deckGroup.add(pivot);
    rtosOrbs.push({ pivot, core, ring, baseY, phase: i * 1.4 });
  }

  // Tag deckGroup WITHOUT overwriting the encoder controlAction hotspots!
  deckGroup.userData.exhibitId = 'hardware-deck';
  deckGroup.traverse((child) => {
    if (!child.userData.exhibitId) {
      child.userData.exhibitId = 'hardware-deck';
    }
  });
  group.add(deckGroup);

  // =========================================================================
  // 2. USB-C CABLE HIGHWAY (`usb-wire-bridge` at (-1, 0, -5))
  // =========================================================================
  const usbGroup = new THREE.Group();
  usbGroup.position.set(-1, 0, -5);

  // Curve in local space of (-1, 0, -5) spanning from MacBook port (-12.5, 0.9, -7.8) to Deck MCU (12.2, 1.3, -8.5)
  const cableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-11.4, 0.92, -3.1),
    new THREE.Vector3(-6.8, 0.75, -0.8),
    new THREE.Vector3(0, 1.15, 0.2),
    new THREE.Vector3(6.8, 0.95, -0.6),
    new THREE.Vector3(12.2, 1.25, -3.4),
  ]);

  const braidTex = track(createBraidedCableTexture());
  const cableMesh = new THREE.Mesh(
    track(new THREE.TubeGeometry(cableCurve, 64, 0.26, 12, false)),
    track(
      new THREE.MeshStandardMaterial({
        map: braidTex,
        roughness: 0.65,
        metalness: 0.2,
      })
    )
  );
  cableMesh.castShadow = true;
  usbGroup.add(cableMesh);

  // Transparent glowing glass packet-tunnel around mid-span
  const tunnelCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-7.6, 0.85, -1.1),
    new THREE.Vector3(-3.5, 1.0, -0.1),
    new THREE.Vector3(0, 1.15, 0.2),
    new THREE.Vector3(3.5, 1.05, -0.15),
    new THREE.Vector3(7.6, 1.0, -1.0),
  ]);
  const tunnelMesh = new THREE.Mesh(
    track(new THREE.TubeGeometry(tunnelCurve, 48, 0.92, 18, false)),
    track(
      new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.16,
        roughness: 0.1,
        metalness: 0.05,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      })
    )
  );
  usbGroup.add(tunnelMesh);

  // COBS + CRC-16 Gateway rings along the tunnel
  const gateRingGeo = track(new THREE.TorusGeometry(1.06, 0.065, 10, 28));
  const gateRingMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.95,
      roughness: 0.2,
      metalness: 0.7,
    })
  );
  for (const u of [0.16, 0.38, 0.62, 0.84]) {
    const pt = tunnelCurve.getPoint(u);
    const tangent = tunnelCurve.getTangent(u);
    const ring = new THREE.Mesh(gateRingGeo, gateRingMat);
    ring.position.copy(pt);
    ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tangent);
    usbGroup.add(ring);
  }

  // Metallic USB-C plug collars at both ends
  const plugGeo = track(new THREE.CylinderGeometry(0.42, 0.42, 1.1, 14));
  const plugMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.25,
      metalness: 0.88,
    })
  );
  for (const u of [0.02, 0.98]) {
    const pt = cableCurve.getPoint(u);
    const tangent = cableCurve.getTangent(u);
    const plug = new THREE.Mesh(plugGeo, plugMat);
    plug.position.copy(pt);
    plug.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent);
    usbGroup.add(plug);
  }

  // Pool of animated COBS+CRC-16 packet pulses
  const packetGeo = track(new THREE.CapsuleGeometry(0.18, 0.62, 6, 12));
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
    usbGroup.add(mesh);
    packetPool.push({
      mesh,
      mat,
      active: false,
      t: 0,
      direction: 1,
      speed: 0.7,
    });
  }

  tagExhibit(usbGroup, 'usb-wire-bridge');
  group.add(usbGroup);

  // =========================================================================
  // 3. ED25519 BOOTLOADER VAULT (`bootloader-vault` at (24, 0, 7))
  // =========================================================================
  const vaultGroup = new THREE.Group();
  vaultGroup.position.set(24, 0, 7);

  const vaultBase = new THREE.Mesh(
    track(new THREE.CylinderGeometry(4.4, 4.9, 0.65, 6)),
    benchMat
  );
  vaultBase.position.y = 0.325;
  vaultBase.castShadow = true;
  vaultBase.receiveShadow = true;
  vaultGroup.add(vaultBase);

  // Armored hexagonal vault core tower
  const vaultCore = new THREE.Mesh(
    track(new THREE.CylinderGeometry(2.05, 2.35, 4.4, 6)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0x172033,
        roughness: 0.34,
        metalness: 0.82,
      })
    )
  );
  vaultCore.position.y = 2.85;
  vaultCore.castShadow = true;
  vaultGroup.add(vaultCore);

  // Dual rotating Ed25519 Key Rings (Key ID 0 = Cyan, Key ID 1 = Gold)
  const keyRing0 = new THREE.Mesh(
    track(new THREE.TorusGeometry(3.05, 0.11, 10, 6)),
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
  keyRing0.position.y = 3.2;
  vaultGroup.add(keyRing0);

  const keyRing1 = new THREE.Mesh(
    track(new THREE.TorusGeometry(3.45, 0.1, 10, 6)),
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
  keyRing1.position.y = 3.2;
  vaultGroup.add(keyRing1);

  // Flash slot memory bars (8 stacked luminous segments)
  const flashBarMats: THREE.MeshStandardMaterial[] = [];
  const flashBarGeo = track(new THREE.BoxGeometry(1.5, 0.24, 0.24));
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
    bar.position.set(0, 1.3 + i * 0.42, 2.25);
    vaultGroup.add(bar);
    flashBarMats.push(mat);
  }

  // Reactive hexagonal force-field shield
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
    track(new THREE.CylinderGeometry(3.85, 3.85, 5.4, 6, 1, true)),
    shieldMat
  );
  shieldMesh.position.y = 3.35;
  vaultGroup.add(shieldMesh);

  tagExhibit(vaultGroup, 'bootloader-vault');
  group.add(vaultGroup);

  // =========================================================================
  // DYNAMIC UPDATE STATE
  // =========================================================================
  let currentBoardId: BoardId = 'stm32f411ce_blackpill';
  let lastSeenPacketId = 0;
  let idleHeartbeatTimer = 0;
  const tmpTangent = new THREE.Vector3();
  const upVec = new THREE.Vector3(0, 1, 0);

  function spawnPacket(direction: 1 | -1, colorHex: number): void {
    const slot = packetPool.find((p) => !p.active);
    if (!slot) return;
    slot.active = true;
    slot.direction = direction;
    slot.t = direction === 1 ? 0.02 : 0.98;
    slot.speed = 0.62 + Math.random() * 0.24;
    slot.mat.color.setHex(colorHex);
    slot.mesh.visible = true;
  }

  function update(dt: number, elapsed: number, snap: VirtualDeckSnapshot): void {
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

    // 3. Physically rotate K1 & K2 knobs
    k1Knob.rotation.y = -snap.k1Angle;
    k2Knob.rotation.y = -snap.k2Angle;

    // 4. Status LED behavior
    if (snap.linkState === 'READY') {
      statusLedMat.color.setHex(0x22c55e);
      statusLedMat.emissive.setHex(0x22c55e);
      statusLedMat.emissiveIntensity = 1.85;
    } else if (snap.linkState === 'HANDSHAKING' || snap.linkState === 'SYNCING') {
      const pulse = Math.sin(elapsed * Math.PI * 4) > 0 ? 2.4 : 0.18; // 2 Hz blink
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

    // 5. Animate 4 FreeRTOS Task Orbs
    for (const orb of rtosOrbs) {
      orb.pivot.position.y = orb.baseY + Math.sin(elapsed * 1.9 + orb.phase) * 0.28;
      orb.core.rotation.y = elapsed * 0.9 + orb.phase;
      orb.core.rotation.x = Math.sin(elapsed * 0.7 + orb.phase) * 0.35;
      orb.ring.rotation.x = elapsed * 1.1 + orb.phase;
      orb.ring.rotation.y = elapsed * 0.65;
    }

    // 6. USB-C Highway Packets from snap.recentPackets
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

    // Gentle alive heartbeat pulse when READY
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
      if (pulse.t < 0 || pulse.t > 1) {
        pulse.active = false;
        pulse.mesh.visible = false;
        continue;
      }
      cableCurve.getPoint(pulse.t, pulse.mesh.position);
      cableCurve.getTangent(pulse.t, tmpTangent);
      pulse.mesh.quaternion.setFromUnitVectors(upVec, tmpTangent);
    }

    // 7. Bootloader Vault Ed25519 Key Rings, Flash Bars & Reactive Shield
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

  return { group, update, dispose };
}
