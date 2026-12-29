import * as THREE from 'three';
import type { ChapterId, VirtualDeckSnapshot } from '../../types.ts';

export interface WebMixerIslandRig {
  group: THREE.Group;
  update: (
    dt: number,
    elapsed: number,
    snap: VirtualDeckSnapshot,
    chapter: ChapterId
  ) => void;
  dispose: () => void;
}

function tagExhibit(root: THREE.Object3D, exhibitId: string): void {
  root.userData.exhibitId = exhibitId;
  root.traverse((child) => {
    child.userData.exhibitId = exhibitId;
  });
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

export function createWebMixerIsland(maxAnisotropy = 4): WebMixerIslandRig {
  const group = new THREE.Group();
  group.name = 'WebMixerIslandRig';
  // Hidden in Chapter 1 so the desk phone stands cleanly by itself; unveiled in Chapter 2+
  group.visible = false;

  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // =========================================================================
  // 1. CHAPTER 2+ WIRELESS OVERLAYS ANCHORED AROUND DESK PHONE (-13.4, 0, 0.4)
  // =========================================================================
  const phoneAnchor = new THREE.Group();
  phoneAnchor.position.set(-13.4, 0, 0.4);

  // Subtle glowing wireless aura ring around the MagSafe phone stand base
  const auraRing = new THREE.Mesh(
    track(new THREE.TorusGeometry(2.15, 0.055, 10, 48)),
    track(
      new THREE.MeshBasicMaterial({
        color: 0xa855f7,
        transparent: true,
        opacity: 0.72,
      })
    )
  );
  auraRing.rotation.x = Math.PI / 2;
  auraRing.position.y = 0.09;
  phoneAnchor.add(auraRing);

  // --- Floating Faceted 60 KB Emscripten WASM Crystal hovering above Phone ---
  const crystalPivot = new THREE.Group();
  crystalPivot.position.set(0, 6.75, 0);

  const wasmCrystal = new THREE.Mesh(
    track(new THREE.OctahedronGeometry(0.88, 0)),
    track(
      new THREE.MeshPhysicalMaterial({
        color: 0xa855f7,
        emissive: 0x7c3aed,
        emissiveIntensity: 0.75,
        roughness: 0.12,
        metalness: 0.35,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.88,
      })
    )
  );
  wasmCrystal.scale.set(0.82, 1.32, 0.82);
  crystalPivot.add(wasmCrystal);

  const crystalOrbit1 = new THREE.Mesh(
    track(new THREE.TorusGeometry(1.28, 0.035, 8, 32)),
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
    track(new THREE.TorusGeometry(1.52, 0.03, 8, 32)),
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
  wasmBadge.scale.set(2.55, 0.64, 1);
  wasmBadge.position.y = 1.65;
  crystalPivot.add(wasmBadge);

  phoneAnchor.add(crystalPivot);

  // --- 6-Digit Pairing & QR Monolith + Crow /ws Origin Policy Firewall Ring ---
  const monolithGroup = new THREE.Group();
  monolithGroup.position.set(3.45, 2.35, -0.55);
  monolithGroup.rotation.y = -0.45;

  const qrCanvas = document.createElement('canvas');
  qrCanvas.width = 256;
  qrCanvas.height = 320;
  drawQrMonolith(qrCanvas, '000000');
  const qrTex = track(new THREE.CanvasTexture(qrCanvas));
  qrTex.colorSpace = THREE.SRGBColorSpace;
  qrTex.anisotropy = maxAnisotropy;

  const monolithBody = new THREE.Mesh(
    track(new THREE.BoxGeometry(2.0, 2.8, 0.28)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        roughness: 0.24,
        metalness: 0.85,
      })
    )
  );
  monolithBody.castShadow = true;
  monolithGroup.add(monolithBody);

  const qrFace = new THREE.Mesh(
    track(new THREE.PlaneGeometry(1.8, 2.48)),
    track(new THREE.MeshBasicMaterial({ map: qrTex }))
  );
  qrFace.position.z = 0.15;
  monolithGroup.add(qrFace);

  const firewallRing = new THREE.Mesh(
    track(new THREE.TorusGeometry(1.75, 0.065, 8, 6)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0xa855f7,
        emissiveIntensity: 1.1,
        roughness: 0.2,
      })
    )
  );
  firewallRing.position.z = 0.04;
  monolithGroup.add(firewallRing);

  phoneAnchor.add(monolithGroup);
  tagExhibit(phoneAnchor, 'web-mixer-island');
  group.add(phoneAnchor);

  // =========================================================================
  // 2. ENCRYPTED X25519 + XChaCha20-Poly1305 BEAM (Laptop <-> Desk Phone)
  // =========================================================================
  const beamCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, 2.8, -3.0),
    new THREE.Vector3(-4.6, 6.8, -1.6),
    new THREE.Vector3(-9.4, 6.2, -0.4),
    new THREE.Vector3(-13.4, 2.5, 0.4),
  ]);

  const beamMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.34,
    })
  );
  const beamTube = new THREE.Mesh(
    track(new THREE.TubeGeometry(beamCurve, 56, 0.085, 8, false)),
    beamMat
  );
  tagExhibit(beamTube, 'web-mixer-island');
  group.add(beamTube);

  // Streaming violet encrypted packet motes
  const moteGeo = track(new THREE.OctahedronGeometry(0.19, 0));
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
  let lastWebPacketId = 0;
  let burstBoost = 0;
  let revealProgress = 0;

  function update(
    dt: number,
    elapsed: number,
    snap: VirtualDeckSnapshot,
    chapter: ChapterId
  ): void {
    const targetReveal = chapter >= 2 ? 1 : 0;
    revealProgress = THREE.MathUtils.lerp(
      revealProgress,
      targetReveal,
      1 - Math.exp(-5.5 * dt)
    );
    group.visible = revealProgress > 0.015;
    if (!group.visible) return;

    phoneAnchor.scale.setScalar(0.84 + revealProgress * 0.16);
    phoneAnchor.position.y = (1 - revealProgress) * -1.4;

    // 1. Rotate floating 60 KB WASM Crystal & orbits
    crystalPivot.position.y = 6.75 + Math.sin(elapsed * 1.7) * 0.28;
    wasmCrystal.rotation.y = elapsed * 0.85;
    crystalOrbit1.rotation.x = elapsed * 1.1;
    crystalOrbit1.rotation.y = elapsed * 0.55;
    crystalOrbit2.rotation.y = -elapsed * 0.9;
    crystalOrbit2.rotation.z = elapsed * 0.7;

    // 2. Rotate Crow /ws Firewall Ring + subtle monolith hover
    firewallRing.rotation.z = elapsed * 0.55;
    monolithGroup.position.y = 2.35 + Math.sin(elapsed * 1.4 + 0.8) * 0.12;
    auraRing.scale.setScalar(1 + Math.sin(elapsed * 2.4) * 0.03);

    // 3. Refresh QR Monolith if pairingCode changed
    if (snap.pairingCode !== lastPairingCode) {
      lastPairingCode = snap.pairingCode;
      drawQrMonolith(qrCanvas, snap.pairingCode);
      qrTex.needsUpdate = true;
    }

    // 4. Check for fresh web-to-host / host-to-web packets to boost beam intensity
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

    beamMat.opacity =
      (0.28 + Math.sin(elapsed * 3.5) * 0.07 + burstBoost * 0.35) * revealProgress;

    // 5. Stream encrypted violet motes along the X25519 beam
    const speedMul = 1 + burstBoost * 2.2;
    for (const mote of motes) {
      mote.u = (mote.u + mote.dir * mote.speed * speedMul * dt + 1) % 1;
      beamCurve.getPoint(mote.u, mote.mesh.position);
      mote.mesh.rotation.y = elapsed * 2.4;
      const s = 0.85 + Math.sin(elapsed * 5 + mote.u * 12) * 0.2 + burstBoost * 0.35;
      mote.mesh.scale.setScalar(s * revealProgress);
    }
  }

  function dispose(): void {
    for (const d of disposables) {
      d.dispose();
    }
  }

  return { group, update, dispose };
}
