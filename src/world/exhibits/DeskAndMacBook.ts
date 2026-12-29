import * as THREE from 'three';
import type { VirtualDeckSnapshot, WorldMode } from '../../types.ts';

export interface DeskAndMacBookRig {
  group: THREE.Group;
  update: (
    dt: number,
    elapsed: number,
    snap: VirtualDeckSnapshot,
    mode: WorldMode
  ) => void;
  dispose: () => void;
}

interface SoundBoothVisual {
  group: THREE.Group;
  baseColor: THREE.Color;
  vuBars: THREE.Mesh[];
  vuMaterials: THREE.MeshStandardMaterial[];
  peakCap: THREE.Mesh;
  peakCapMat: THREE.MeshStandardMaterial;
  speakerCone: THREE.Mesh;
  soundRings: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number }[];
  muteRing: THREE.Mesh;
  muteRingMat: THREE.MeshBasicMaterial;
  selectionRing: THREE.Mesh;
  trimMat: THREE.MeshStandardMaterial;
}

function tagExhibit(root: THREE.Object3D, exhibitId: string): void {
  root.userData.exhibitId = exhibitId;
  root.traverse((child) => {
    child.userData.exhibitId = exhibitId;
  });
}

function createWoodDeskTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  // Rich warm dark walnut base
  const grad = ctx.createLinearGradient(0, 0, 1024, 1024);
  grad.addColorStop(0, '#3a271c');
  grad.addColorStop(0.5, '#462f21');
  grad.addColorStop(1, '#322017');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 1024);

  // Plank seams & organic wood grain fibers
  const planks = 8;
  const plankH = 1024 / planks;
  for (let p = 0; p < planks; p++) {
    const y0 = p * plankH;
    const toneShift = ((p * 37) % 16) - 8;
    ctx.fillStyle = `rgb(${64 + toneShift}, ${43 + Math.floor(toneShift * 0.7)}, ${30 + Math.floor(toneShift * 0.5)})`;
    ctx.fillRect(0, y0, 1024, plankH - 2);

    // Subtle grain streaks
    for (let i = 0; i < 65; i++) {
      const gy = y0 + (i / 65) * plankH;
      const alpha = 0.04 + ((i * 19 + p * 11) % 10) * 0.012;
      ctx.strokeStyle =
        i % 3 === 0
          ? `rgba(24, 14, 9, ${alpha})`
          : `rgba(112, 76, 48, ${alpha * 0.85})`;
      ctx.lineWidth = 1 + (i % 3);
      ctx.beginPath();
      ctx.moveTo(0, gy);
      for (let x = 0; x <= 1024; x += 64) {
        const wave =
          Math.sin(x * 0.008 + p * 1.9 + i * 0.17) * 4.5 +
          Math.cos(x * 0.021 - i * 0.3) * 1.8;
        ctx.lineTo(x, gy + wave);
      }
      ctx.stroke();
    }

    // Subtle dark plank seam
    ctx.fillStyle = 'rgba(18, 10, 6, 0.45)';
    ctx.fillRect(0, y0 + plankH - 2, 1024, 2);
  }

  // Subtle metallic inlay border frame
  ctx.strokeStyle = 'rgba(218, 175, 114, 0.22)';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, 976, 976);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function createGridOverlayTexture(
  bgHex: string,
  minorRgba: string,
  majorRgba: string,
  accentRgba: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 1024, 1024);

  // Minor grid
  ctx.strokeStyle = minorRgba;
  ctx.lineWidth = 1;
  for (let i = 0; i <= 1024; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 1024);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(1024, i);
    ctx.stroke();
  }

  // Major grid
  ctx.strokeStyle = majorRgba;
  ctx.lineWidth = 2;
  for (let i = 0; i <= 1024; i += 128) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 1024);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(1024, i);
    ctx.stroke();
  }

  // Crosshair ticks at major intersections
  ctx.strokeStyle = accentRgba;
  ctx.lineWidth = 2.5;
  for (let x = 128; x < 1024; x += 256) {
    for (let y = 128; y < 1024; y += 256) {
      ctx.beginPath();
      ctx.moveTo(x - 10, y);
      ctx.lineTo(x + 10, y);
      ctx.moveTo(x, y - 10);
      ctx.lineTo(x, y + 10);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

function createKeyboardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0e1118';
  ctx.fillRect(0, 0, 512, 256);

  const rows = [14, 14, 13, 12, 10];
  const padX = 18;
  const padY = 16;
  const rowH = (256 - padY * 2) / rows.length;

  for (let r = 0; r < rows.length; r++) {
    const count = rows[r];
    const totalW = 512 - padX * 2;
    const keyW = totalW / count;
    for (let c = 0; c < count; c++) {
      const x = padX + c * keyW + 3;
      const y = padY + r * rowH + 4;
      const w = keyW - 6;
      const h = rowH - 8;

      ctx.fillStyle = '#1b202b';
      ctx.fillRect(x, y, w, h);

      // Subtle white keycap backlight edge
      ctx.strokeStyle = 'rgba(186, 224, 255, 0.28)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBoothLabelTexture(title: string, hexColor: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgba(10, 14, 24, 0.88)';
  ctx.beginPath();
  ctx.roundRect(6, 6, 244, 52, 12);
  ctx.fill();

  ctx.strokeStyle = hexColor;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 128, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createDeskAndMacBook(
  macCanvas: HTMLCanvasElement
): DeskAndMacBookRig {
  const group = new THREE.Group();
  group.name = 'DeskAndMacBookRig';

  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // =========================================================================
  // 1. GIANT STUDIO DESK SURFACE (96 x 84) + MODE-MORPHING OVERLAYS
  // =========================================================================
  const deskGroup = new THREE.Group();
  deskGroup.position.set(0, 0, -6);

  const woodTex = track(createWoodDeskTexture());
  const deskGeo = track(new THREE.BoxGeometry(96, 1.2, 84));
  const deskMat = track(
    new THREE.MeshStandardMaterial({
      map: woodTex,
      roughness: 0.62,
      metalness: 0.08,
    })
  );
  const deskMesh = new THREE.Mesh(deskGeo, deskMat);
  deskMesh.position.set(0, -0.6, 0);
  deskMesh.receiveShadow = true;
  deskGroup.add(deskMesh);

  // Beveled metallic/walnut trim around the desk perimeter
  const trimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e2533,
      roughness: 0.35,
      metalness: 0.72,
    })
  );
  const trimFrontBackGeo = track(new THREE.BoxGeometry(97.2, 1.4, 0.8));
  const trimLeftRightGeo = track(new THREE.BoxGeometry(0.8, 1.4, 84.8));
  const trimN = new THREE.Mesh(trimFrontBackGeo, trimMat);
  trimN.position.set(0, -0.58, -42.2);
  const trimS = new THREE.Mesh(trimFrontBackGeo, trimMat);
  trimS.position.set(0, -0.58, 42.2);
  const trimW = new THREE.Mesh(trimLeftRightGeo, trimMat);
  trimW.position.set(-48.2, -0.58, 0);
  const trimE = new THREE.Mesh(trimLeftRightGeo, trimMat);
  trimE.position.set(48.2, -0.58, 0);
  deskGroup.add(trimN, trimS, trimW, trimE);

  // Subtle glowing under-edge accent strip
  const edgeGlowMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.32,
    })
  );
  const edgeLineGeo = track(new THREE.BoxGeometry(96.4, 0.08, 84.4));
  const edgeLine = new THREE.Mesh(edgeLineGeo, edgeGlowMat);
  edgeLine.position.set(0, -0.02, 0);
  deskGroup.add(edgeLine);

  // Harness holographic floor overlay (cross-fades in 'harness' mode)
  const harnessGridTex = track(
    createGridOverlayTexture(
      '#061922',
      'rgba(34, 211, 238, 0.12)',
      'rgba(34, 211, 238, 0.36)',
      'rgba(103, 232, 249, 0.75)'
    )
  );
  const overlayGeo = track(new THREE.PlaneGeometry(95.6, 83.6));
  const harnessOverlayMat = track(
    new THREE.MeshStandardMaterial({
      map: harnessGridTex,
      emissive: new THREE.Color(0x0ea5e9),
      emissiveMap: harnessGridTex,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0,
      roughness: 0.4,
      metalness: 0.3,
      depthWrite: false,
    })
  );
  const harnessOverlay = new THREE.Mesh(overlayGeo, harnessOverlayMat);
  harnessOverlay.rotation.x = -Math.PI / 2;
  harnessOverlay.position.y = 0.02;
  harnessOverlay.receiveShadow = true;
  deskGroup.add(harnessOverlay);

  // Foundry blueprint floor overlay (cross-fades in 'foundry' mode)
  const foundryGridTex = track(
    createGridOverlayTexture(
      '#0b1029',
      'rgba(129, 140, 248, 0.14)',
      'rgba(165, 180, 252, 0.38)',
      'rgba(251, 191, 36, 0.75)'
    )
  );
  const foundryOverlayMat = track(
    new THREE.MeshStandardMaterial({
      map: foundryGridTex,
      emissive: new THREE.Color(0x6366f1),
      emissiveMap: foundryGridTex,
      emissiveIntensity: 0.5,
      transparent: true,
      opacity: 0,
      roughness: 0.45,
      metalness: 0.25,
      depthWrite: false,
    })
  );
  const foundryOverlay = new THREE.Mesh(overlayGeo, foundryOverlayMat);
  foundryOverlay.rotation.x = -Math.PI / 2;
  foundryOverlay.position.y = 0.025;
  foundryOverlay.receiveShadow = true;
  deskGroup.add(foundryOverlay);

  // Studio Desk Mat under MacBook & Hardware Deck
  const deskMatGeo = track(new THREE.BoxGeometry(50, 0.08, 22));
  const deskMatMaterial = track(
    new THREE.MeshStandardMaterial({
      color: 0x161b26,
      roughness: 0.88,
      metalness: 0.05,
    })
  );
  const deskMatMesh = new THREE.Mesh(deskMatGeo, deskMatMaterial);
  deskMatMesh.position.set(-1, 0.04, -1); // world z = -7
  deskMatMesh.receiveShadow = true;
  deskGroup.add(deskMatMesh);

  // Subtle stitched mat border
  const matBorderGeo = track(new THREE.BoxGeometry(50.3, 0.04, 22.3));
  const matBorderMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      emissive: 0x1e3a5f,
      emissiveIntensity: 0.35,
      roughness: 0.5,
    })
  );
  const matBorderMesh = new THREE.Mesh(matBorderGeo, matBorderMat);
  matBorderMesh.position.set(-1, 0.02, -1);
  deskGroup.add(matBorderMesh);

  // Glowing Circuit Inlay Pathways connecting all zones
  const inlayMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.34,
    })
  );
  const pathways: [THREE.Vector3, THREE.Vector3][] = [
    [new THREE.Vector3(-18, 0.05, -8), new THREE.Vector3(-24, 0.05, 8)],
    [new THREE.Vector3(-18, 0.05, -8), new THREE.Vector3(-16, 0.05, -26)],
    [new THREE.Vector3(16, 0.05, -6), new THREE.Vector3(24, 0.05, 7)],
    [new THREE.Vector3(16, 0.05, -6), new THREE.Vector3(16, 0.05, -26)],
    [new THREE.Vector3(-18, 0.05, -8), new THREE.Vector3(-10, 0.05, 24)],
    [new THREE.Vector3(-16, 0.05, -26), new THREE.Vector3(0, 0.05, -40)],
    [new THREE.Vector3(16, 0.05, -26), new THREE.Vector3(0, 0.05, -40)],
    [new THREE.Vector3(16, 0.05, -6), new THREE.Vector3(11, 0.05, 16)],
  ];
  for (const [a, b] of pathways) {
    const mid = a.clone().lerp(b, 0.5);
    const curve = new THREE.CatmullRomCurve3([
      a,
      new THREE.Vector3(mid.x, 0.05, a.z * 0.4 + b.z * 0.6),
      b,
    ]);
    const tubeGeo = track(new THREE.TubeGeometry(curve, 24, 0.07, 6, false));
    const tube = new THREE.Mesh(tubeGeo, inlayMat);
    group.add(tube);
  }

  group.add(deskGroup);

  // =========================================================================
  // 2. GIANT MACBOOK PRO (`macbook-host` at (-18, 0, -8))
  // =========================================================================
  const macGroup = new THREE.Group();
  macGroup.position.set(-18, 0, -8);
  macGroup.rotation.y = 0.24; // slight ergonomic angle toward viewer

  // CoreAudio / VMX illuminated glass pedestal
  const pedestalGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.22,
      roughness: 0.14,
      metalness: 0.1,
      transmission: 0.45,
      transparent: true,
      opacity: 0.9,
      thickness: 0.8,
    })
  );
  const pedestalBase = new THREE.Mesh(
    track(new THREE.BoxGeometry(12.2, 0.65, 8.6)),
    pedestalGlassMat
  );
  pedestalBase.position.set(0, 0.36, 0);
  pedestalBase.castShadow = true;
  pedestalBase.receiveShadow = true;
  macGroup.add(pedestalBase);

  const pedestalGlowMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
    })
  );
  const pedestalRing = new THREE.Mesh(
    track(new THREE.BoxGeometry(12.5, 0.12, 8.9)),
    pedestalGlowMat
  );
  pedestalRing.position.set(0, 0.12, 0);
  macGroup.add(pedestalRing);

  // Brushed aluminum unibody base
  const aluMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.28,
      metalness: 0.86,
    })
  );
  const darkAluMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e2430,
      roughness: 0.45,
      metalness: 0.65,
    })
  );
  const baseBody = new THREE.Mesh(
    track(new THREE.BoxGeometry(10.6, 0.42, 7.2)),
    aluMat
  );
  baseBody.position.set(0, 0.92, 0);
  baseBody.castShadow = true;
  baseBody.receiveShadow = true;
  macGroup.add(baseBody);

  // Side USB-C port indicator (right side facing USB Highway)
  const usbPortGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    })
  );
  const usbPortMesh = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.14, 0.14, 0.46)),
    usbPortGlowMat
  );
  usbPortMesh.position.set(5.32, 0.92, -0.5);
  macGroup.add(usbPortMesh);

  // Recessed keyboard deck
  const kbTex = track(createKeyboardTexture());
  const kbMat = track(
    new THREE.MeshStandardMaterial({
      map: kbTex,
      emissiveMap: kbTex,
      emissive: new THREE.Color(0x93c5fd),
      emissiveIntensity: 0.22,
      roughness: 0.55,
      metalness: 0.2,
    })
  );
  const kbMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(8.2, 3.2)), kbMat);
  kbMesh.rotation.x = -Math.PI / 2;
  kbMesh.position.set(0, 1.14, -0.75);
  macGroup.add(kbMesh);

  // Speaker grilles flanking keyboard
  const grilleGeo = track(new THREE.PlaneGeometry(0.8, 3.2));
  const grilleLeft = new THREE.Mesh(grilleGeo, darkAluMat);
  grilleLeft.rotation.x = -Math.PI / 2;
  grilleLeft.position.set(-4.65, 1.135, -0.75);
  const grilleRight = new THREE.Mesh(grilleGeo, darkAluMat);
  grilleRight.rotation.x = -Math.PI / 2;
  grilleRight.position.set(4.65, 1.135, -0.75);
  macGroup.add(grilleLeft, grilleRight);

  // Force Touch Trackpad
  const trackpadMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.16,
      metalness: 0.72,
    })
  );
  const trackpad = new THREE.Mesh(
    track(new THREE.PlaneGeometry(3.7, 2.25)),
    trackpadMat
  );
  trackpad.rotation.x = -Math.PI / 2;
  trackpad.position.set(0, 1.14, 2.15);
  macGroup.add(trackpad);

  // Hinged Display Lid holding Live CanvasTexture(macCanvas)
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 1.1, -3.52);
  lidPivot.rotation.x = -0.22; // tilted slightly back like a real open laptop

  const lidShell = new THREE.Mesh(
    track(new THREE.BoxGeometry(10.6, 6.9, 0.24)),
    aluMat
  );
  lidShell.position.set(0, 3.45, -0.12);
  lidShell.castShadow = true;
  lidPivot.add(lidShell);

  // Glowing VMX prism emblem on back of lid
  const lidEmblem = new THREE.Mesh(
    track(new THREE.OctahedronGeometry(0.65, 0)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x38bdf8,
        emissiveIntensity: 1.1,
        roughness: 0.2,
        metalness: 0.5,
      })
    )
  );
  lidEmblem.scale.set(1, 1, 0.2);
  lidEmblem.position.set(0, 3.6, -0.26);
  lidPivot.add(lidEmblem);

  // Slim black display bezel
  const bezelMesh = new THREE.Mesh(
    track(new THREE.PlaneGeometry(10.25, 6.6)),
    darkAluMat
  );
  bezelMesh.position.set(0, 3.45, 0.01);
  lidPivot.add(bezelMesh);

  // Live MacBook CanvasTexture screen
  const macTexture = track(new THREE.CanvasTexture(macCanvas));
  macTexture.colorSpace = THREE.SRGBColorSpace;
  macTexture.minFilter = THREE.LinearFilter;
  macTexture.magFilter = THREE.LinearFilter;
  const macScreenMat = track(
    new THREE.MeshBasicMaterial({
      map: macTexture,
    })
  );
  const macScreen = new THREE.Mesh(
    track(new THREE.PlaneGeometry(9.85, 6.15)),
    macScreenMat
  );
  macScreen.position.set(0, 3.48, 0.025);
  lidPivot.add(macScreen);

  macGroup.add(lidPivot);
  tagExhibit(macGroup, 'macbook-host');
  group.add(macGroup);

  // =========================================================================
  // 3. 5 RUNNING AUDIO APP SOUND BOOTHS (`audio-apps-stage` at (-24, 0, 8))
  // =========================================================================
  const stageGroup = new THREE.Group();
  stageGroup.position.set(-24, 0, 8);

  const stageBaseMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x151a26,
      roughness: 0.48,
      metalness: 0.45,
    })
  );
  const stagePlatform = new THREE.Mesh(
    track(new THREE.CylinderGeometry(7.8, 8.4, 0.42, 36)),
    stageBaseMat
  );
  stagePlatform.position.y = 0.21;
  stagePlatform.receiveShadow = true;
  stagePlatform.castShadow = true;
  stageGroup.add(stagePlatform);

  const stageRim = new THREE.Mesh(
    track(new THREE.TorusGeometry(7.85, 0.09, 10, 48)),
    track(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.55,
      })
    )
  );
  stageRim.rotation.x = Math.PI / 2;
  stageRim.position.y = 0.43;
  stageGroup.add(stageRim);

  const boothSpecs = [
    { label: 'Music', hex: '#22c55e', color: 0x22c55e },
    { label: 'Browser', hex: '#38bdf8', color: 0x38bdf8 },
    { label: 'Call', hex: '#a855f7', color: 0xa855f7 },
    { label: 'Game', hex: '#f59e0b', color: 0xf59e0b },
    { label: 'System', hex: '#fb7185', color: 0xfb7185 },
  ];

  const booths: SoundBoothVisual[] = [];
  const vuBarGeo = track(new THREE.BoxGeometry(0.68, 0.28, 0.68));
  const peakCapGeo = track(new THREE.BoxGeometry(0.76, 0.1, 0.76));
  const soundRingGeo = track(new THREE.TorusGeometry(0.95, 0.045, 8, 28));
  const speakerBoxGeo = track(new THREE.BoxGeometry(1.45, 1.8, 1.1));
  const wooferGeo = track(new THREE.CylinderGeometry(0.45, 0.25, 0.2, 20));
  const podBaseGeo = track(new THREE.CylinderGeometry(1.25, 1.4, 0.5, 20));

  for (let i = 0; i < boothSpecs.length; i++) {
    const spec = boothSpecs[i];
    const angle = -Math.PI * 0.78 + (i / (boothSpecs.length - 1)) * Math.PI * 0.96;
    const radius = 5.3;

    const booth = new THREE.Group();
    booth.position.set(Math.cos(angle) * radius, 0.42, Math.sin(angle) * radius);
    booth.lookAt(
      stageGroup.position.x + 2,
      0.42,
      stageGroup.position.z - 2
    );
    // Keep booth oriented cleanly toward stage center/MacBook
    booth.rotation.set(0, Math.atan2(-booth.position.x + 2, -booth.position.z - 1), 0);

    const trimMaterial = track(
      new THREE.MeshStandardMaterial({
        color: spec.color,
        emissive: spec.color,
        emissiveIntensity: 0.7,
        roughness: 0.3,
        metalness: 0.5,
      })
    );

    const podBase = new THREE.Mesh(podBaseGeo, stageBaseMat);
    podBase.position.y = 0.25;
    podBase.castShadow = true;
    booth.add(podBase);

    const podAccent = new THREE.Mesh(
      track(new THREE.TorusGeometry(1.28, 0.06, 8, 24)),
      trimMaterial
    );
    podAccent.rotation.x = Math.PI / 2;
    podAccent.position.y = 0.51;
    booth.add(podAccent);

    // Selection halo ring
    const selectionRing = new THREE.Mesh(
      track(new THREE.TorusGeometry(1.55, 0.07, 8, 28)),
      track(
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.85,
        })
      )
    );
    selectionRing.rotation.x = Math.PI / 2;
    selectionRing.position.y = 0.06;
    selectionRing.visible = false;
    booth.add(selectionRing);

    // Studio monitor speaker enclosure
    const speakerBox = new THREE.Mesh(speakerBoxGeo, darkAluMat);
    speakerBox.position.set(-0.42, 1.4, -0.15);
    speakerBox.castShadow = true;
    booth.add(speakerBox);

    const speakerCone = new THREE.Mesh(
      wooferGeo,
      track(
        new THREE.MeshStandardMaterial({
          color: 0x0f172a,
          emissive: spec.color,
          emissiveIntensity: 0.35,
          roughness: 0.35,
          metalness: 0.6,
        })
      )
    );
    speakerCone.rotation.x = Math.PI / 2;
    speakerCone.position.set(-0.42, 1.28, 0.42);
    booth.add(speakerCone);

    // 8-segment real-time 3D VU Level Tower
    const vuBars: THREE.Mesh[] = [];
    const vuMaterials: THREE.MeshStandardMaterial[] = [];
    for (let seg = 0; seg < 8; seg++) {
      const segColor =
        seg >= 6 ? 0xef4444 : seg >= 4 ? 0xf59e0b : spec.color;
      const mat = track(
        new THREE.MeshStandardMaterial({
          color: segColor,
          emissive: segColor,
          emissiveIntensity: 0.12,
          roughness: 0.25,
          metalness: 0.25,
        })
      );
      const bar = new THREE.Mesh(vuBarGeo, mat);
      bar.position.set(0.68, 0.72 + seg * 0.38, -0.05);
      bar.castShadow = true;
      booth.add(bar);
      vuBars.push(bar);
      vuMaterials.push(mat);
    }

    const peakCapMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: spec.color,
        emissiveIntensity: 1.4,
        roughness: 0.15,
      })
    );
    const peakCap = new THREE.Mesh(peakCapGeo, peakCapMat);
    peakCap.position.set(0.68, 0.72, -0.05);
    booth.add(peakCap);

    // Expanding acoustic sound rings
    const soundRings: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number }[] = [];
    for (let r = 0; r < 2; r++) {
      const mat = track(
        new THREE.MeshBasicMaterial({
          color: spec.color,
          transparent: true,
          opacity: 0.45,
        })
      );
      const ringMesh = new THREE.Mesh(soundRingGeo, mat);
      ringMesh.position.set(-0.42, 1.35, 0.55);
      booth.add(ringMesh);
      soundRings.push({ mesh: ringMesh, mat, phase: r * 0.5 });
    }

    // Red mute warning halo
    const muteRingMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xef4444,
        transparent: true,
        opacity: 0.9,
      })
    );
    const muteRing = new THREE.Mesh(
      track(new THREE.TorusGeometry(1.15, 0.08, 10, 28)),
      muteRingMat
    );
    muteRing.rotation.x = Math.PI / 2;
    muteRing.position.y = 2.6;
    muteRing.visible = false;
    booth.add(muteRing);

    // Floating mini label sprite
    const labelTex = track(createBoothLabelTexture(spec.label, spec.hex));
    const labelSprite = new THREE.Sprite(
      track(new THREE.SpriteMaterial({ map: labelTex, transparent: true }))
    );
    labelSprite.scale.set(2.3, 0.58, 1);
    labelSprite.position.set(0, 4.35, 0);
    booth.add(labelSprite);

    stageGroup.add(booth);
    booths.push({
      group: booth,
      baseColor: new THREE.Color(spec.color),
      vuBars,
      vuMaterials,
      peakCap,
      peakCapMat,
      speakerCone,
      soundRings,
      muteRing,
      muteRingMat,
      selectionRing,
      trimMat: trimMaterial,
    });
  }

  tagExhibit(stageGroup, 'audio-apps-stage');
  group.add(stageGroup);

  // =========================================================================
  // UPDATE LOOP
  // =========================================================================
  const platformColor = new THREE.Color();

  function update(
    dt: number,
    elapsed: number,
    snap: VirtualDeckSnapshot,
    mode: WorldMode
  ): void {
    // 1. Live MacBook screen texture refresh
    macTexture.needsUpdate = true;

    // 2. Smoothly cross-fade studio wood <-> harness grid <-> foundry blueprint
    const targetHarness = mode === 'harness' ? 0.94 : 0;
    const targetFoundry = mode === 'foundry' ? 0.94 : 0;
    const lerpRate = 1 - Math.exp(-5.5 * dt);
    harnessOverlayMat.opacity = THREE.MathUtils.lerp(
      harnessOverlayMat.opacity,
      targetHarness,
      lerpRate
    );
    foundryOverlayMat.opacity = THREE.MathUtils.lerp(
      foundryOverlayMat.opacity,
      targetFoundry,
      lerpRate
    );

    const inlayColor =
      mode === 'harness' ? 0x22d3ee : mode === 'foundry' ? 0x818cf8 : 0x38bdf8;
    inlayMat.color.setHex(inlayColor);
    edgeGlowMat.color.setHex(inlayColor);

    // 3. MacBook pedestal accent responds to hostPlatform
    if (snap.hostPlatform === 'macOS') {
      platformColor.setHex(0x38bdf8);
    } else if (snap.hostPlatform === 'Windows') {
      platformColor.setHex(0x60a5fa);
    } else {
      platformColor.setHex(0x34d399);
    }
    pedestalGlowMat.color.lerp(platformColor, lerpRate);
    pedestalGlassMat.emissive.lerp(platformColor, lerpRate);
    pedestalGlowMat.opacity = 0.58 + Math.sin(elapsed * 2.2) * 0.16;

    // 4. Update 5 Audio App Sound Booths from snap.sessions
    const deviceCount = snap.devices.length;
    for (let i = 0; i < booths.length; i++) {
      const booth = booths[i];
      const session = snap.sessions[i];
      const peak = session ? (session.muted ? 0 : session.peak) : 0;
      const peakHold = session ? (session.muted ? 0 : session.peakHold) : 0;
      const volume = session ? Math.min(session.volume, 1.5) : 0.7;
      const muted = session ? session.muted : false;
      const isSelected = snap.selectedIndex === deviceCount + i;

      booth.selectionRing.visible = isSelected;
      if (isSelected) {
        booth.selectionRing.scale.setScalar(1 + Math.sin(elapsed * 5) * 0.05);
      }

      booth.muteRing.visible = muted;
      if (muted) {
        booth.muteRingMat.opacity = 0.55 + Math.sin(elapsed * 6) * 0.35;
        booth.trimMat.emissive.setHex(0x7f1d1d);
        booth.trimMat.emissiveIntensity = 0.45;
      } else {
        booth.trimMat.emissive.copy(booth.baseColor);
        booth.trimMat.emissiveIntensity = 0.55 + peak * 1.1;
      }

      // Speaker cone acoustic excursion
      const coneScale = 1 + peak * 0.18;
      booth.speakerCone.scale.set(coneScale, 1, coneScale);
      booth.speakerCone.position.z = 0.42 + peak * 0.12;

      // 8-segment VU tower driven by peak * volume
      const level = Math.min(1, peak * (0.45 + volume * 0.65));
      const litCount = level * booth.vuBars.length;
      for (let s = 0; s < booth.vuBars.length; s++) {
        const active = !muted && s < litCount;
        const bar = booth.vuBars[s];
        const mat = booth.vuMaterials[s];
        mat.emissiveIntensity = active ? 1.35 : 0.08;
        const targetS = active ? 1.04 : 0.88;
        bar.scale.set(targetS, 1, targetS);
      }

      // Peak hold cap
      const holdY = 0.72 + Math.min(1, peakHold) * (booth.vuBars.length - 1) * 0.38;
      booth.peakCap.position.y = holdY + 0.2;
      booth.peakCapMat.emissiveIntensity = muted ? 0.05 : 1.5;

      // Pulsing acoustic sound rings
      for (const ring of booth.soundRings) {
        if (muted || peak < 0.03) {
          ring.mesh.visible = false;
        } else {
          ring.mesh.visible = true;
          ring.phase = (ring.phase + dt * (0.65 + peak * 1.4)) % 1;
          const s = 0.45 + ring.phase * (1.2 + peak * 0.9);
          ring.mesh.scale.setScalar(s);
          ring.mesh.position.z = 0.55 + ring.phase * 1.65;
          ring.mat.opacity = (1 - ring.phase) * (0.35 + peak * 0.55);
        }
      }
    }
  }

  function dispose(): void {
    for (const d of disposables) {
      d.dispose();
    }
  }

  return { group, update, dispose };
}
