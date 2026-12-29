import * as THREE from 'three';
import type { VirtualDeckSnapshot } from '../../types.ts';

export interface WebMixerIslandRig {
  group: THREE.Group;
  update: (dt: number, elapsed: number, snap: VirtualDeckSnapshot) => void;
  dispose: () => void;
}

function tagExhibit(root: THREE.Object3D, exhibitId: string): void {
  root.userData.exhibitId = exhibitId;
  root.traverse((child) => {
    child.userData.exhibitId = exhibitId;
  });
}

function drawMiniWebMixer(
  canvas: HTMLCanvasElement,
  snap: VirtualDeckSnapshot
): void {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;

  ctx.fillStyle = '#090d1a';
  ctx.fillRect(0, 0, w, h);

  // Header bar
  ctx.fillStyle = '#141c33';
  ctx.fillRect(0, 0, w, 52);
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('VMX Web Mixer · WASM', 16, 32);

  ctx.fillStyle = '#a855f7';
  ctx.font = 'bold 16px ui-monospace, monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`PAIR ${snap.pairingCode}`, w - 16, 32);

  // Channel sliders
  const count = Math.min(5, snap.sessions.length);
  const colW = (w - 32) / Math.max(1, count);
  for (let i = 0; i < count; i++) {
    const s = snap.sessions[i];
    const x = 16 + i * colW + 8;
    const bw = colW - 16;
    const trackTop = 76;
    const trackH = h - 134;

    ctx.fillStyle = '#141b2d';
    ctx.beginPath();
    ctx.roundRect(x, trackTop, bw, trackH, 8);
    ctx.fill();

    const volRatio = Math.min(1, s.volume / Math.max(1, snap.maxVolume));
    const fillH = Math.max(8, volRatio * (trackH - 12));
    ctx.fillStyle = s.muted ? '#7f1d1d' : s.synthColor;
    ctx.beginPath();
    ctx.roundRect(x + 6, trackTop + trackH - fillH - 6, bw - 12, fillH, 5);
    ctx.fill();

    // Live peak indicator line
    const peakY = trackTop + trackH - Math.min(1, s.peak) * (trackH - 12) - 6;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x + 4, peakY, bw - 8, 3);

    // Label
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(s.name.slice(0, 6), x + bw / 2, h - 30);
  }
}

function drawQrMonolith(canvas: HTMLCanvasElement, pairingCode: string): void {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;

  ctx.fillStyle = '#0b1020';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#a855f7';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, w - 12, h - 12);

  ctx.fillStyle = '#c084fc';
  ctx.font = 'bold 20px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('CROW /ws PAIRING', w / 2, 38);

  // Crisp procedural QR matrix
  const qrSize = 152;
  const qrX = (w - qrSize) / 2;
  const qrY = 56;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(qrX - 10, qrY - 10, qrSize + 20, qrSize + 20);

  const cells = 15;
  const cell = qrSize / cells;
  let seed = 0;
  for (let i = 0; i < pairingCode.length; i++) {
    seed = (seed * 31 + pairingCode.charCodeAt(i)) | 0;
  }

  ctx.fillStyle = '#090d1a';
  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      const inFinder =
        (r < 4 && c < 4) ||
        (r < 4 && c >= cells - 4) ||
        (r >= cells - 4 && c < 4);
      if (inFinder) {
        const border =
          r === 0 ||
          r === 3 ||
          r === cells - 1 ||
          r === cells - 4 ||
          c === 0 ||
          c === 3 ||
          c === cells - 1 ||
          c === cells - 4;
        const center =
          (r === 1 || r === 2 || r === cells - 2 || r === cells - 3) &&
          (c === 1 || c === 2 || c === cells - 2 || c === cells - 3);
        if (border || center) {
          ctx.fillRect(qrX + c * cell, qrY + r * cell, cell - 0.5, cell - 0.5);
        }
      } else {
        const hash = Math.abs((r * 73 + c * 139 + seed * 17) % 19);
        if (hash < 9) {
          ctx.fillRect(qrX + c * cell, qrY + r * cell, cell - 0.5, cell - 0.5);
        }
      }
    }
  }

  // 6-digit pairing code
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 34px ui-monospace, monospace';
  ctx.fillText(pairingCode, w / 2, 266);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '14px ui-monospace, monospace';
  ctx.fillText('X25519 + XChaCha20', w / 2, 296);
}

function createWasmBadgeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgba(14, 10, 28, 0.9)';
  ctx.beginPath();
  ctx.roundRect(8, 8, 240, 48, 12);
  ctx.fill();
  ctx.strokeStyle = '#c084fc';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#f5f3ff';
  ctx.font = 'bold 21px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('60 KB WASM CORE', 128, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createWebMixerIsland(): WebMixerIslandRig {
  const group = new THREE.Group();
  group.name = 'WebMixerIslandRig';

  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // =========================================================================
  // 1. WEB MIXER ISLAND (`web-mixer-island` at (11, 0, 16))
  // =========================================================================
  const islandGroup = new THREE.Group();
  islandGroup.position.set(11, 0, 16);
  islandGroup.rotation.y = -0.42;

  // Circular acrylic & silver pedestal
  const baseMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x161c2e,
      roughness: 0.35,
      metalness: 0.65,
    })
  );
  const islandBase = new THREE.Mesh(
    track(new THREE.CylinderGeometry(5.6, 6.2, 0.5, 36)),
    baseMat
  );
  islandBase.position.y = 0.25;
  islandBase.castShadow = true;
  islandBase.receiveShadow = true;
  islandGroup.add(islandBase);

  const acrylicMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x1e1b4b,
      emissive: 0x7c3aed,
      emissiveIntensity: 0.2,
      roughness: 0.12,
      metalness: 0.08,
      transparent: true,
      opacity: 0.72,
    })
  );
  const acrylicTier = new THREE.Mesh(
    track(new THREE.CylinderGeometry(4.8, 5.1, 0.35, 36)),
    acrylicMat
  );
  acrylicTier.position.y = 0.68;
  islandGroup.add(acrylicTier);

  const islandHalo = new THREE.Mesh(
    track(new THREE.TorusGeometry(5.65, 0.08, 10, 48)),
    track(
      new THREE.MeshBasicMaterial({
        color: 0xa855f7,
        transparent: true,
        opacity: 0.75,
      })
    )
  );
  islandHalo.rotation.x = Math.PI / 2;
  islandHalo.position.y = 0.52;
  islandGroup.add(islandHalo);

  // Live procedural mini Web Mixer screen texture shared by Tablet & Phone
  const mixerCanvas = document.createElement('canvas');
  mixerCanvas.width = 384;
  mixerCanvas.height = 256;
  const mixerTex = track(new THREE.CanvasTexture(mixerCanvas));
  mixerTex.colorSpace = THREE.SRGBColorSpace;

  const deviceChassisMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.24,
      metalness: 0.85,
    })
  );
  const deviceScreenMat = track(new THREE.MeshBasicMaterial({ map: mixerTex }));

  // Sleek tilted 3D Tablet on acrylic stand
  const tabletGroup = new THREE.Group();
  tabletGroup.position.set(-1.35, 2.3, 0.6);
  tabletGroup.rotation.set(-0.28, 0.16, 0);

  const tabletBody = new THREE.Mesh(
    track(new THREE.BoxGeometry(3.8, 2.6, 0.16)),
    deviceChassisMat
  );
  tabletBody.castShadow = true;
  tabletGroup.add(tabletBody);

  const tabletScreen = new THREE.Mesh(
    track(new THREE.PlaneGeometry(3.52, 2.34)),
    deviceScreenMat
  );
  tabletScreen.position.z = 0.09;
  tabletGroup.add(tabletScreen);
  islandGroup.add(tabletGroup);

  // Acrylic tablet cradle
  const standMesh = new THREE.Mesh(
    track(new THREE.BoxGeometry(2.4, 0.9, 1.3)),
    acrylicMat
  );
  standMesh.position.set(-1.35, 1.15, 0.45);
  islandGroup.add(standMesh);

  // Sleek tilted 3D Smartphone next to tablet
  const phoneGroup = new THREE.Group();
  phoneGroup.position.set(1.45, 1.95, 1.55);
  phoneGroup.rotation.set(-0.34, -0.25, 0);

  const phoneBody = new THREE.Mesh(
    track(new THREE.BoxGeometry(1.25, 2.35, 0.14)),
    deviceChassisMat
  );
  phoneBody.castShadow = true;
  phoneGroup.add(phoneBody);

  const phoneScreen = new THREE.Mesh(
    track(new THREE.PlaneGeometry(1.12, 2.15)),
    deviceScreenMat
  );
  phoneScreen.position.z = 0.08;
  phoneGroup.add(phoneScreen);
  islandGroup.add(phoneGroup);

  // --- Floating Faceted 60 KB Emscripten WASM Crystal ---
  const crystalPivot = new THREE.Group();
  crystalPivot.position.set(0, 5.1, 0);

  const wasmCrystal = new THREE.Mesh(
    track(new THREE.OctahedronGeometry(1.15, 0)),
    track(
      new THREE.MeshPhysicalMaterial({
        color: 0xa855f7,
        emissive: 0x7c3aed,
        emissiveIntensity: 0.75,
        roughness: 0.12,
        metalness: 0.35,
        transparent: true,
        opacity: 0.88,
      })
    )
  );
  wasmCrystal.scale.set(0.82, 1.35, 0.82);
  crystalPivot.add(wasmCrystal);

  const crystalOrbit1 = new THREE.Mesh(
    track(new THREE.TorusGeometry(1.65, 0.04, 8, 32)),
    track(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.78,
      })
    )
  );
  crystalPivot.add(crystalOrbit1);

  const crystalOrbit2 = new THREE.Mesh(
    track(new THREE.TorusGeometry(1.92, 0.035, 8, 32)),
    track(
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.65,
      })
    )
  );
  crystalPivot.add(crystalOrbit2);

  const wasmBadge = new THREE.Sprite(
    track(
      new THREE.SpriteMaterial({
        map: track(createWasmBadgeTexture()),
        transparent: true,
      })
    )
  );
  wasmBadge.scale.set(2.8, 0.7, 1);
  wasmBadge.position.y = 2.0;
  crystalPivot.add(wasmBadge);

  islandGroup.add(crystalPivot);

  // --- 6-Digit Pairing & QR Monolith + Crow /ws Origin Policy Firewall Ring ---
  const monolithGroup = new THREE.Group();
  monolithGroup.position.set(2.3, 2.35, -1.65);
  monolithGroup.rotation.y = -0.35;

  const qrCanvas = document.createElement('canvas');
  qrCanvas.width = 256;
  qrCanvas.height = 320;
  drawQrMonolith(qrCanvas, '000000');
  const qrTex = track(new THREE.CanvasTexture(qrCanvas));
  qrTex.colorSpace = THREE.SRGBColorSpace;

  const monolithBody = new THREE.Mesh(
    track(new THREE.BoxGeometry(2.2, 3.1, 0.34)),
    deviceChassisMat
  );
  monolithBody.castShadow = true;
  monolithGroup.add(monolithBody);

  const qrFace = new THREE.Mesh(
    track(new THREE.PlaneGeometry(1.98, 2.75)),
    track(new THREE.MeshBasicMaterial({ map: qrTex }))
  );
  qrFace.position.z = 0.18;
  monolithGroup.add(qrFace);

  // Crow /ws Origin Policy Firewall Ring
  const firewallRing = new THREE.Mesh(
    track(new THREE.TorusGeometry(1.95, 0.075, 8, 6)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0xa855f7,
        emissiveIntensity: 1.1,
        roughness: 0.2,
      })
    )
  );
  firewallRing.position.z = 0.05;
  monolithGroup.add(firewallRing);

  islandGroup.add(monolithGroup);

  tagExhibit(islandGroup, 'web-mixer-island');
  group.add(islandGroup);

  // =========================================================================
  // 2. ENCRYPTED X25519 + XChaCha20-Poly1305 LASER BEAM (MacBook <-> Web Island)
  // =========================================================================
  const beamCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-17.5, 4.6, -7.8),
    new THREE.Vector3(-7.5, 9.8, 1.5),
    new THREE.Vector3(2.8, 9.2, 9.5),
    new THREE.Vector3(11.0, 5.1, 16.0),
  ]);

  const beamMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.34,
    })
  );
  const beamTube = new THREE.Mesh(
    track(new THREE.TubeGeometry(beamCurve, 56, 0.1, 8, false)),
    beamMat
  );
  tagExhibit(beamTube, 'web-mixer-island');
  group.add(beamTube);

  // Streaming violet encrypted packet motes
  const moteGeo = track(new THREE.OctahedronGeometry(0.22, 0));
  const moteMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xe879f9,
      transparent: true,
      opacity: 0.95,
    })
  );
  const motes: { mesh: THREE.Mesh; u: number; dir: 1 | -1; speed: number }[] = [];
  for (let i = 0; i < 16; i++) {
    const mesh = new THREE.Mesh(moteGeo, moteMat);
    tagExhibit(mesh, 'web-mixer-island');
    group.add(mesh);
    motes.push({
      mesh,
      u: i / 16,
      dir: i % 2 === 0 ? 1 : -1,
      speed: 0.16 + (i % 4) * 0.035,
    });
  }

  // =========================================================================
  // UPDATE LOOP
  // =========================================================================
  let lastPairingCode = '';
  let redrawTimer = 0;
  let lastWebPacketId = 0;
  let burstBoost = 0;

  function update(dt: number, elapsed: number, snap: VirtualDeckSnapshot): void {
    // 1. Rotate floating 60 KB WASM Crystal & orbits
    crystalPivot.position.y = 5.1 + Math.sin(elapsed * 1.7) * 0.32;
    wasmCrystal.rotation.y = elapsed * 0.85;
    crystalOrbit1.rotation.x = elapsed * 1.1;
    crystalOrbit1.rotation.y = elapsed * 0.55;
    crystalOrbit2.rotation.y = -elapsed * 0.9;
    crystalOrbit2.rotation.z = elapsed * 0.7;

    // 2. Rotate Crow /ws Firewall Ring
    firewallRing.rotation.z = elapsed * 0.55;

    // 3. Refresh QR Monolith if pairingCode changed
    if (snap.pairingCode !== lastPairingCode) {
      lastPairingCode = snap.pairingCode;
      drawQrMonolith(qrCanvas, snap.pairingCode);
      qrTex.needsUpdate = true;
    }

    // 4. Redraw mini Web Mixer screens at ~12 Hz
    redrawTimer += dt;
    if (redrawTimer >= 0.085) {
      redrawTimer = 0;
      drawMiniWebMixer(mixerCanvas, snap);
      mixerTex.needsUpdate = true;
    }

    // 5. Check for fresh web-to-host / host-to-web packets to boost laser intensity
    for (const pkt of snap.recentPackets) {
      if (
        pkt.id > lastWebPacketId &&
        (pkt.direction === 'web-to-host' || pkt.direction === 'host-to-web')
      ) {
        lastWebPacketId = pkt.id;
        burstBoost = 1.0;
      }
    }
    burstBoost = Math.max(0, burstBoost - dt * 1.6);

    beamMat.opacity = 0.28 + Math.sin(elapsed * 3.5) * 0.07 + burstBoost * 0.35;

    // 6. Stream encrypted violet motes along the X25519 beam
    const speedMul = 1 + burstBoost * 2.2;
    for (const mote of motes) {
      mote.u = (mote.u + mote.dir * mote.speed * speedMul * dt + 1) % 1;
      beamCurve.getPoint(mote.u, mote.mesh.position);
      mote.mesh.rotation.y = elapsed * 2.4;
      const s = 0.85 + Math.sin(elapsed * 5 + mote.u * 12) * 0.2 + burstBoost * 0.35;
      mote.mesh.scale.setScalar(s);
    }
  }

  function dispose(): void {
    for (const d of disposables) {
      d.dispose();
    }
  }

  return { group, update, dispose };
}
