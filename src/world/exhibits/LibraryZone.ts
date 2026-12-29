import * as THREE from 'three';
import type { Vec3Tuple } from '../../types.ts';

export interface LibraryZoneRig {
  group: THREE.Group;
  update: (dt: number, elapsed: number, playerPos: Vec3Tuple) => void;
  dispose: () => void;
}

function tagAction(
  root: THREE.Object3D,
  exhibitId: string,
  controlAction?: string
): void {
  root.userData.exhibitId = exhibitId;
  if (controlAction) {
    root.userData.controlAction = controlAction;
  }
  root.traverse((child) => {
    child.userData.exhibitId = exhibitId;
    if (controlAction) {
      child.userData.controlAction = controlAction;
    }
  });
}

function createBookshelfTexture(wingSeed: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Warm recessed mahogany backing
  ctx.fillStyle = '#24140d';
  ctx.fillRect(0, 0, 512, 512);

  const palette = [
    '#b91c1c',
    '#1d4ed8',
    '#047857',
    '#b45309',
    '#6d28d9',
    '#0f766e',
    '#9f1239',
    '#334155',
    '#a16207',
    '#1e40af',
  ];

  const shelves = 4;
  const shelfH = 512 / shelves;

  for (let s = 0; s < shelves; s++) {
    const yBottom = (s + 1) * shelfH - 14;
    // Warm recessed shelf glow strip
    const glowGrad = ctx.createLinearGradient(0, s * shelfH, 0, s * shelfH + 34);
    glowGrad.addColorStop(0, 'rgba(251, 191, 36, 0.34)');
    glowGrad.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = glowGrad;
    ctx.fillRect(10, s * shelfH + 6, 492, 34);

    // Procedural book spines
    let x = 16;
    let idx = 0;
    while (x < 484) {
      const hash = Math.abs((s * 97 + idx * 53 + wingSeed * 31) % 997);
      const bw = 14 + (hash % 18);
      const bh = 68 + ((hash * 7) % 34);
      if (x + bw > 496) break;

      ctx.fillStyle = palette[hash % palette.length];
      ctx.fillRect(x, yBottom - bh, bw - 2, bh);

      // Gold foil spine bands
      ctx.fillStyle = 'rgba(251, 191, 36, 0.65)';
      ctx.fillRect(x + 2, yBottom - bh + 10, bw - 6, 3);
      ctx.fillRect(x + 2, yBottom - 16, bw - 6, 3);

      // Subtle vertical highlight
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.fillRect(x + 1, yBottom - bh, 2, bh);

      x += bw;
      idx++;
    }

    // Mahogany shelf plank with brass lip
    ctx.fillStyle = '#4a2515';
    ctx.fillRect(0, yBottom, 512, 14);
    ctx.fillStyle = '#d4a34a';
    ctx.fillRect(0, yBottom, 512, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWingCrestTexture(
  title: string,
  accentHex: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 72;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgba(28, 16, 10, 0.94)';
  ctx.beginPath();
  ctx.roundRect(6, 6, 244, 60, 10);
  ctx.fill();

  ctx.strokeStyle = '#d4a34a';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = accentHex;
  ctx.font = 'bold 24px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 128, 37);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCodexPageTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 4;
  ctx.strokeRect(12, 12, 232, 232);

  // Illuminated diagram & lines of text
  ctx.strokeStyle = '#0284c7';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(128, 84, 34, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#78350f';
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(34, 138 + i * 16, 188 - (i % 2) * 32, 5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createLibraryZone(): LibraryZoneRig {
  const group = new THREE.Group();
  group.name = 'LibraryZoneRig';

  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // =========================================================================
  // GRAND DOCUMENTATION LIBRARY (`grand-library` at (-10, 0, 24))
  // =========================================================================
  const libGroup = new THREE.Group();
  libGroup.position.set(-10, 0, 24);

  const mahoganyMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x4a2515,
      roughness: 0.52,
      metalness: 0.12,
    })
  );
  const brassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd9a74a,
      roughness: 0.28,
      metalness: 0.88,
    })
  );
  const floorMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x2b1d17,
      roughness: 0.45,
      metalness: 0.18,
    })
  );

  // Circular warm medallion pavilion floor
  const floorDisc = new THREE.Mesh(
    track(new THREE.CylinderGeometry(8.8, 9.4, 0.45, 40)),
    floorMat
  );
  floorDisc.position.y = 0.225;
  floorDisc.receiveShadow = true;
  floorDisc.castShadow = true;
  libGroup.add(floorDisc);

  const brassFloorRing = new THREE.Mesh(
    track(new THREE.TorusGeometry(8.75, 0.1, 10, 48)),
    brassMat
  );
  brassFloorRing.rotation.x = Math.PI / 2;
  brassFloorRing.position.y = 0.46;
  libGroup.add(brassFloorRing);

  const innerFloorRing = new THREE.Mesh(
    track(new THREE.TorusGeometry(4.2, 0.06, 8, 36)),
    track(
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.55,
      })
    )
  );
  innerFloorRing.rotation.x = Math.PI / 2;
  innerFloorRing.position.y = 0.46;
  libGroup.add(innerFloorRing);

  // --- 3 Curved Illuminated Mahogany & Brass Bookshelf Wings ---
  const wings = [
    { label: 'VMX-DECK WING', hex: '#34d399', angle: -Math.PI * 0.34, seed: 1 },
    { label: 'VMX ENGINE WING', hex: '#38bdf8', angle: 0, seed: 2 },
    { label: 'EMBR HAL WING', hex: '#fbbf24', angle: Math.PI * 0.34, seed: 3 },
  ];

  const shelfBodyGeo = track(new THREE.BoxGeometry(5.8, 5.4, 1.05));
  const corniceGeo = track(new THREE.BoxGeometry(6.15, 0.38, 1.3));
  const bookFaceGeo = track(new THREE.PlaneGeometry(5.3, 4.95));

  for (const w of wings) {
    const wingPivot = new THREE.Group();
    const r = 6.9;
    // Open amphitheater facing north (-Z) toward the main studio desk
    wingPivot.position.set(Math.sin(w.angle) * r, 0.45, Math.cos(w.angle) * r);
    wingPivot.rotation.y = w.angle + Math.PI;

    const shelfBody = new THREE.Mesh(shelfBodyGeo, mahoganyMat);
    shelfBody.position.y = 2.7;
    shelfBody.castShadow = true;
    shelfBody.receiveShadow = true;
    wingPivot.add(shelfBody);

    const cornice = new THREE.Mesh(corniceGeo, mahoganyMat);
    cornice.position.y = 5.55;
    wingPivot.add(cornice);

    const brassTrim = new THREE.Mesh(
      track(new THREE.BoxGeometry(6.2, 0.1, 1.35)),
      brassMat
    );
    brassTrim.position.y = 5.75;
    wingPivot.add(brassTrim);

    const bookTex = track(createBookshelfTexture(w.seed));
    const bookFace = new THREE.Mesh(
      bookFaceGeo,
      track(
        new THREE.MeshStandardMaterial({
          map: bookTex,
          emissiveMap: bookTex,
          emissive: new THREE.Color(0xfbbf24),
          emissiveIntensity: 0.16,
          roughness: 0.6,
        })
      )
    );
    bookFace.position.set(0, 2.7, 0.54);
    wingPivot.add(bookFace);

    // Wing brass crest plaque
    const crest = new THREE.Sprite(
      track(
        new THREE.SpriteMaterial({
          map: track(createWingCrestTexture(w.label, w.hex)),
          transparent: true,
        })
      )
    );
    crest.scale.set(3.2, 0.9, 1);
    crest.position.set(0, 6.45, 0.4);
    wingPivot.add(crest);

    libGroup.add(wingPivot);
  }

  // Warm library brass lantern sconces flanking the entrance
  const lampPostGeo = track(new THREE.CylinderGeometry(0.1, 0.14, 4.2, 10));
  const lanternGlassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.8,
      roughness: 0.2,
    })
  );
  const lanternGlobeGeo = track(new THREE.SphereGeometry(0.36, 14, 14));
  for (const sx of [-6.6, 6.6]) {
    const post = new THREE.Mesh(lampPostGeo, brassMat);
    post.position.set(sx, 2.5, -3.4);
    post.castShadow = true;
    const globe = new THREE.Mesh(lanternGlobeGeo, lanternGlassMat);
    globe.position.set(sx, 4.75, -3.4);
    libGroup.add(post, globe);
  }

  // =========================================================================
  // GLOWING CENTRAL INDEX PODIUM + FLOATING ILLUMINATED CODEX
  // =========================================================================
  const podiumGroup = new THREE.Group();
  podiumGroup.position.set(-1.3, 0.45, -0.4);

  const podiumPedestal = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.55, 0.85, 2.0, 16)),
    mahoganyMat
  );
  podiumPedestal.position.y = 1.0;
  podiumPedestal.castShadow = true;
  podiumGroup.add(podiumPedestal);

  const podiumDesk = new THREE.Mesh(
    track(new THREE.BoxGeometry(1.85, 0.16, 1.35)),
    mahoganyMat
  );
  podiumDesk.position.y = 2.08;
  podiumDesk.rotation.x = 0.22;
  podiumGroup.add(podiumDesk);

  const podiumRing = new THREE.Mesh(
    track(new THREE.TorusGeometry(1.15, 0.05, 8, 28)),
    track(
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.78,
      })
    )
  );
  podiumRing.rotation.x = Math.PI / 2;
  podiumRing.position.y = 2.35;
  podiumGroup.add(podiumRing);

  // Floating open illuminated codex
  const codexPivot = new THREE.Group();
  codexPivot.position.y = 2.85;

  const pageTex = track(createCodexPageTexture());
  const pageMat = track(
    new THREE.MeshStandardMaterial({
      map: pageTex,
      emissiveMap: pageTex,
      emissive: new THREE.Color(0xfde68a),
      emissiveIntensity: 0.45,
      roughness: 0.4,
      side: THREE.DoubleSide,
    })
  );
  const pageGeo = track(new THREE.PlaneGeometry(0.92, 1.15));
  const leftPage = new THREE.Mesh(pageGeo, pageMat);
  leftPage.position.set(-0.44, 0, 0);
  leftPage.rotation.set(-0.55, 0.25, 0.1);
  const rightPage = new THREE.Mesh(pageGeo, pageMat);
  rightPage.position.set(0.44, 0, 0);
  rightPage.rotation.set(-0.55, -0.25, -0.1);
  codexPivot.add(leftPage, rightPage);
  podiumGroup.add(codexPivot);

  tagAction(podiumGroup, 'grand-library', 'open-library');
  libGroup.add(podiumGroup);

  // =========================================================================
  // ARIA THE LIBRARIAN NPC (Stylized Robotic/Holographic Scholar)
  // =========================================================================
  const ariaGroup = new THREE.Group();
  ariaGroup.position.set(1.65, 0.45, -0.2);

  const ariaBodyPivot = new THREE.Group();
  ariaGroup.add(ariaBodyPivot);

  // Translucent layered scholar robe / holographic cape
  const robeMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x0ea5e9,
      emissive: 0x0284c7,
      emissiveIntensity: 0.42,
      roughness: 0.18,
      metalness: 0.15,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    })
  );
  const robeMesh = new THREE.Mesh(
    track(new THREE.ConeGeometry(0.95, 2.35, 16, 1, true)),
    robeMat
  );
  robeMesh.position.y = 1.65;
  ariaBodyPivot.add(robeMesh);

  const hemRing = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.96, 0.045, 8, 28)),
    brassMat
  );
  hemRing.rotation.x = Math.PI / 2;
  hemRing.position.y = 0.52;
  ariaBodyPivot.add(hemRing);

  // Porcelain-white & brass torso core
  const porcelainMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.22,
      metalness: 0.35,
    })
  );
  const torso = new THREE.Mesh(
    track(new THREE.CapsuleGeometry(0.38, 0.85, 8, 16)),
    porcelainMat
  );
  torso.position.y = 2.15;
  torso.castShadow = true;
  ariaBodyPivot.add(torso);

  // Brass collar mantle
  const collar = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.46, 0.07, 8, 24)),
    brassMat
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 2.65;
  ariaBodyPivot.add(collar);

  // Warm lantern-lit scholar head
  const headGroup = new THREE.Group();
  headGroup.position.y = 3.25;

  const headSphere = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.44, 20, 20)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0xfffbeb,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.55,
        roughness: 0.25,
      })
    )
  );
  headGroup.add(headSphere);

  // Friendly glowing visor eyes
  const eyeGeo = track(new THREE.SphereGeometry(0.065, 10, 10));
  const eyeMat = track(
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(-0.15, 0.04, 0.39);
  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.position.set(0.15, 0.04, 0.39);
  headGroup.add(leftEye, rightEye);

  // Hovering Brass Spectacles!
  const specGroup = new THREE.Group();
  specGroup.position.set(0, 0.04, 0.49);
  const lensFrameGeo = track(new THREE.TorusGeometry(0.13, 0.024, 8, 20));
  const lensL = new THREE.Mesh(lensFrameGeo, brassMat);
  lensL.position.x = -0.16;
  const lensR = new THREE.Mesh(lensFrameGeo, brassMat);
  lensR.position.x = 0.16;
  const specBridge = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.09, 0.025, 0.025)),
    brassMat
  );
  specGroup.add(lensL, lensR, specBridge);
  headGroup.add(specGroup);

  // Delicate floating brass halo circlet
  const halo = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.56, 0.028, 8, 28)),
    brassMat
  );
  halo.rotation.x = Math.PI / 2 - 0.18;
  halo.position.y = 0.46;
  headGroup.add(halo);

  ariaBodyPivot.add(headGroup);

  // Luminous Index Tablet held gracefully by Aria
  const tabletPivot = new THREE.Group();
  tabletPivot.position.set(0.52, 2.2, 0.62);
  tabletPivot.rotation.set(-0.45, -0.35, 0);

  const ariaTablet = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.76, 0.96, 0.06)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.95,
        roughness: 0.2,
      })
    )
  );
  tabletPivot.add(ariaTablet);
  ariaBodyPivot.add(tabletPivot);

  // Nameplate above Aria
  const ariaBadge = new THREE.Sprite(
    track(
      new THREE.SpriteMaterial({
        map: track(createWingCrestTexture('ARIA · LIBRARIAN', '#38bdf8')),
        transparent: true,
      })
    )
  );
  ariaBadge.scale.set(2.8, 0.78, 1);
  ariaBadge.position.set(0, 4.45, 0);
  ariaBodyPivot.add(ariaBadge);

  tagAction(ariaGroup, 'grand-library', 'open-library');
  libGroup.add(ariaGroup);

  // Tag remaining library geometry with grand-library (preserving podium/Aria controlAction)
  libGroup.userData.exhibitId = 'grand-library';
  libGroup.traverse((child) => {
    if (!child.userData.exhibitId) {
      child.userData.exhibitId = 'grand-library';
    }
  });
  group.add(libGroup);

  // =========================================================================
  // UPDATE LOOP
  // =========================================================================
  let ariaCurrentYaw = Math.PI; // default facing north toward studio desk

  function update(dt: number, elapsed: number, playerPos: Vec3Tuple): void {
    // 1. Float & gently rock the open illuminated codex
    codexPivot.position.y = 2.85 + Math.sin(elapsed * 1.9) * 0.16;
    codexPivot.rotation.y = Math.sin(elapsed * 0.65) * 0.28;
    podiumRing.rotation.z = elapsed * 0.5;

    // 2. Aria gentle hover & tablet sway
    ariaBodyPivot.position.y = Math.sin(elapsed * 2.1) * 0.15;
    halo.rotation.z = elapsed * 0.7;
    specGroup.position.y = 0.04 + Math.sin(elapsed * 3.2) * 0.015;
    tabletPivot.position.y = 2.2 + Math.cos(elapsed * 2.3) * 0.06;

    // 3. Smoothly turn Aria to face the player when nearby (< 26 units)
    const ariaWorldX = libGroup.position.x + ariaGroup.position.x;
    const ariaWorldZ = libGroup.position.z + ariaGroup.position.z;
    const dx = playerPos.x - ariaWorldX;
    const dz = playerPos.z - ariaWorldZ;
    const dist = Math.hypot(dx, dz);

    const targetYaw = dist < 26 ? Math.atan2(dx, dz) : Math.PI;
    let delta = (targetYaw - ariaCurrentYaw) % (Math.PI * 2);
    if (delta > Math.PI) delta -= Math.PI * 2;
    if (delta < -Math.PI) delta += Math.PI * 2;
    ariaCurrentYaw += delta * (1 - Math.exp(-4.5 * dt));
    ariaGroup.rotation.y = ariaCurrentYaw;
  }

  function dispose(): void {
    for (const d of disposables) {
      d.dispose();
    }
  }

  return { group, update, dispose };
}
