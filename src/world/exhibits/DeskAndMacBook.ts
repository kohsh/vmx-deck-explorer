import * as THREE from 'three';
import type { ChapterId, VirtualDeckSnapshot, WorldMode } from '../../types.ts';

export interface DeskAndMacBookRig {
  group: THREE.Group;
  deskMatAndLampGroup: THREE.Group;
  audioBoothsGroup: THREE.Group;
  update: (
    dt: number,
    elapsed: number,
    snap: VirtualDeckSnapshot,
    mode: WorldMode,
    chapter: ChapterId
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

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  const cr = Math.min(r, hw, hh);
  s.moveTo(-hw + cr, -hh);
  s.lineTo(hw - cr, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  s.lineTo(hw, hh - cr);
  s.quadraticCurveTo(hw, hh, hw - cr, hh);
  s.lineTo(-hw + cr, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  s.lineTo(-hw, -hh + cr);
  s.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  return s;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 22, 128, 128, 124);
  grad.addColorStop(0, 'rgba(3, 5, 10, 0.72)');
  grad.addColorStop(0.55, 'rgba(3, 5, 10, 0.42)');
  grad.addColorStop(1, 'rgba(3, 5, 10, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWalnutTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = 1024;
  colorCanvas.height = 1024;
  const ctx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 1024;
  roughCanvas.height = 1024;
  const rctx = roughCanvas.getContext('2d')!;

  // Rich warm architectural walnut base
  const grad = ctx.createLinearGradient(0, 0, 1024, 1024);
  grad.addColorStop(0, '#442c1d');
  grad.addColorStop(0.5, '#523624');
  grad.addColorStop(1, '#3b2518');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 1024);

  rctx.fillStyle = '#747474';
  rctx.fillRect(0, 0, 1024, 1024);

  // Crafted walnut butcher-block planks + satin grain variation
  const planks = 7;
  const plankH = 1024 / planks;
  for (let p = 0; p < planks; p++) {
    const y0 = p * plankH;
    const shift = ((p * 29) % 18) - 9;
    ctx.fillStyle = `rgb(${76 + shift}, ${50 + Math.floor(shift * 0.72)}, ${34 + Math.floor(shift * 0.45)})`;
    ctx.fillRect(0, y0, 1024, plankH - 1.5);

    const roughVal = 106 + ((p * 17) % 24);
    rctx.fillStyle = `rgb(${roughVal},${roughVal},${roughVal})`;
    rctx.fillRect(0, y0, 1024, plankH - 1.5);

    for (let i = 0; i < 84; i++) {
      const gy = y0 + (i / 84) * plankH;
      const alpha = 0.04 + ((i * 23 + p * 13) % 12) * 0.011;
      const isDarkFiber = i % 3 === 0;
      ctx.strokeStyle = isDarkFiber
        ? `rgba(26, 14, 7, ${alpha * 1.25})`
        : `rgba(136, 92, 58, ${alpha * 0.85})`;
      ctx.lineWidth = 0.8 + (i % 3) * 0.7;
      ctx.beginPath();
      ctx.moveTo(0, gy);

      rctx.strokeStyle = isDarkFiber
        ? 'rgba(155, 155, 155, 0.25)'
        : 'rgba(82, 82, 82, 0.22)';
      rctx.lineWidth = ctx.lineWidth;
      rctx.beginPath();
      rctx.moveTo(0, gy);

      for (let x = 0; x <= 1024; x += 48) {
        const wave =
          Math.sin(x * 0.0065 + p * 2.1 + i * 0.14) * 5.2 +
          Math.cos(x * 0.019 - i * 0.28) * 1.9;
        ctx.lineTo(x, gy + wave);
        rctx.lineTo(x, gy + wave);
      }
      ctx.stroke();
      rctx.stroke();
    }

    // Subtle joined wood seam
    ctx.fillStyle = 'rgba(20, 10, 5, 0.42)';
    ctx.fillRect(0, y0 + plankH - 1.5, 1024, 1.5);
    rctx.fillStyle = 'rgba(205, 205, 205, 0.6)';
    rctx.fillRect(0, y0 + plankH - 1.5, 1024, 1.5);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 1.6);
  map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 1.6);
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, roughnessMap };
}

function createDeskMatTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Fine dark charcoal wool-felt / matte leather base
  ctx.fillStyle = '#181c24';
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle woven micro-texture
  for (let y = 0; y < 512; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.018)' : 'rgba(0,0,0,0.03)';
    ctx.fillRect(0, y, 1024, 2);
  }
  for (let x = 0; x < 1024; x += 6) {
    ctx.fillStyle = x % 12 === 0 ? 'rgba(255,255,255,0.012)' : 'rgba(0,0,0,0.02)';
    ctx.fillRect(x, 0, 2, 512);
  }

  // Fine architectural perimeter stitching
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  ctx.strokeRect(18, 18, 988, 476);
  ctx.setLineDash([]);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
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

function createKeyboardTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 440;
  const ctx = canvas.getContext('2d')!;

  // Recessed anodized black keyboard well
  ctx.fillStyle = '#090b10';
  ctx.fillRect(0, 0, 1024, 440);

  const rowLayouts: number[][] = [
    [1.3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.1], // Function row
    [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5], // Number row
    [1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // QWERTY
    [1.75, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.75], // ASDF
    [2.25, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.25], // ZXCV
    [1, 1, 1, 1.25, 5.2, 1.25, 1, 0.9, 0.9, 0.9], // Bottom + spacebar + arrows
  ];

  const padX = 24;
  const padY = 20;
  const availW = 1024 - padX * 2;
  const rowH = (440 - padY * 2) / rowLayouts.length;

  for (let r = 0; r < rowLayouts.length; r++) {
    const weights = rowLayouts[r];
    const sum = weights.reduce((a, b) => a + b, 0);
    let cursorX = padX;
    for (let c = 0; c < weights.length; c++) {
      const w = (weights[c] / sum) * availW;
      const kx = cursorX + 4;
      const ky = padY + r * rowH + 5;
      const kw = w - 8;
      const kh = rowH - 10;

      // Keycap matte surface
      ctx.fillStyle = '#151922';
      ctx.beginPath();
      ctx.roundRect(kx, ky, kw, kh, 6);
      ctx.fill();

      // Soft white keycap rim backlight
      ctx.strokeStyle = 'rgba(219, 234, 254, 0.24)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Subtle center legend pip on alphanumeric keys
      if (r >= 1 && r <= 4 && weights[c] <= 1.1) {
        ctx.fillStyle = 'rgba(226, 232, 240, 0.34)';
        ctx.fillRect(kx + kw * 0.42, ky + kh * 0.42, kw * 0.16, 4);
      }

      cursorX += w;
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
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
  macCanvas: HTMLCanvasElement,
  phoneCanvas: HTMLCanvasElement,
  maxAnisotropy = 4
): DeskAndMacBookRig {
  const group = new THREE.Group();
  group.name = 'DeskAndMacBookRig';

  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const contactShadowTex = track(createContactShadowTexture());
  const contactShadowMat = track(
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    })
  );

  // =========================================================================
  // 1. ARCHITECTURAL WALNUT STUDIO DESK (72 x 52) + CAMPUS EXTENSION
  // =========================================================================
  const deskGroup = new THREE.Group();
  deskGroup.position.set(0, 0, -4);

  const { map: woodTex, roughnessMap: woodRoughTex } = createWalnutTextures(maxAnisotropy);
  track(woodTex);
  track(woodRoughTex);

  const deskMat = track(
    new THREE.MeshStandardMaterial({
      map: woodTex,
      roughnessMap: woodRoughTex,
      roughness: 0.42,
      metalness: 0.05,
    })
  );
  const deskMesh = new THREE.Mesh(
    track(new THREE.BoxGeometry(72, 1.3, 52)),
    deskMat
  );
  deskMesh.position.set(0, -0.65, 0);
  deskMesh.receiveShadow = true;
  deskGroup.add(deskMesh);

  // Chamfered dark walnut / satin bronze perimeter trim
  const trimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x261a14,
      roughness: 0.36,
      metalness: 0.35,
    })
  );
  const trimFBGeo = track(new THREE.BoxGeometry(72.6, 1.38, 0.42));
  const trimLRGeo = track(new THREE.BoxGeometry(0.42, 1.38, 52.42));
  const trimN = new THREE.Mesh(trimFBGeo, trimMat);
  trimN.position.set(0, -0.66, -26.15);
  const trimS = new THREE.Mesh(trimFBGeo, trimMat);
  trimS.position.set(0, -0.66, 26.15);
  const trimW = new THREE.Mesh(trimLRGeo, trimMat);
  trimW.position.set(-36.15, -0.66, 0);
  const trimE = new THREE.Mesh(trimLRGeo, trimMat);
  trimE.position.set(36.15, -0.66, 0);
  deskGroup.add(trimN, trimS, trimW, trimE);

  // Architectural powder-coated steel trestle legs beneath the walnut slab
  const legMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x131720,
      roughness: 0.5,
      metalness: 0.72,
    })
  );
  const legPostGeo = track(new THREE.BoxGeometry(1.1, 14, 1.1));
  for (const lx of [-31, 31]) {
    for (const lz of [-21, 21]) {
      const post = new THREE.Mesh(legPostGeo, legMat);
      post.position.set(lx, -8.3, lz);
      deskGroup.add(post);
    }
  }

  // Campus extension deck (hidden in Chapter 1-2, visible in Chapter 3-4 for Pavilions/Citadel/Library)
  const campusExtensionGroup = new THREE.Group();
  campusExtensionGroup.visible = false;
  const campusFloorMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x141925,
      roughness: 0.68,
      metalness: 0.2,
    })
  );
  const campusFloor = new THREE.Mesh(
    track(new THREE.BoxGeometry(118, 0.9, 108)),
    campusFloorMat
  );
  campusFloor.position.set(0, -0.5, -5);
  campusFloor.receiveShadow = true;
  campusExtensionGroup.add(campusFloor);
  deskGroup.add(campusExtensionGroup);

  // Harness & Foundry floor grid overlays (crossfade smoothly when mode !== 'studio')
  const harnessGridTex = track(
    createGridOverlayTexture(
      '#061922',
      'rgba(34, 211, 238, 0.12)',
      'rgba(34, 211, 238, 0.36)',
      'rgba(103, 232, 249, 0.75)'
    )
  );
  const overlayGeo = track(new THREE.PlaneGeometry(114, 104));
  const harnessOverlayMat = track(
    new THREE.MeshStandardMaterial({
      map: harnessGridTex,
      emissive: new THREE.Color(0x0ea5e9),
      emissiveMap: harnessGridTex,
      emissiveIntensity: 0.42,
      transparent: true,
      opacity: 0,
      roughness: 0.4,
      metalness: 0.3,
      depthWrite: false,
    })
  );
  const harnessOverlay = new THREE.Mesh(overlayGeo, harnessOverlayMat);
  harnessOverlay.rotation.x = -Math.PI / 2;
  harnessOverlay.position.set(0, 0.018, -5);
  harnessOverlay.receiveShadow = true;
  deskGroup.add(harnessOverlay);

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
      emissiveIntensity: 0.48,
      transparent: true,
      opacity: 0,
      roughness: 0.45,
      metalness: 0.25,
      depthWrite: false,
    })
  );
  const foundryOverlay = new THREE.Mesh(overlayGeo, foundryOverlayMat);
  foundryOverlay.rotation.x = -Math.PI / 2;
  foundryOverlay.position.set(0, 0.022, -5);
  foundryOverlay.receiveShadow = true;
  deskGroup.add(foundryOverlay);

  group.add(deskGroup);

  // =========================================================================
  // 2. CHARCOAL STITCHED DESK MAT (36 x 18) & ARCHITECTURAL STUDIO LAMP
  // =========================================================================
  const deskMatAndLampGroup = new THREE.Group();
  deskMatAndLampGroup.name = 'DeskMatAndLampGroup';

  const deskMatTex = track(createDeskMatTexture(maxAnisotropy));
  const deskMatMesh = new THREE.Mesh(
    track(new THREE.BoxGeometry(36, 0.06, 18)),
    track(
      new THREE.MeshStandardMaterial({
        map: deskMatTex,
        roughness: 0.88,
        metalness: 0.04,
      })
    )
  );
  deskMatMesh.position.set(-0.5, 0.03, -0.5);
  deskMatMesh.receiveShadow = true;
  deskMatAndLampGroup.add(deskMatMesh);

  // --- Sculpted Architectural Studio Desk Lamp (back-left at (-21.5, 0, -13)) ---
  const lampGroup = new THREE.Group();
  lampGroup.position.set(-21.5, 0, -13);
  lampGroup.rotation.y = 0.62;

  const lampBlackMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x171a21,
      roughness: 0.34,
      metalness: 0.78,
    })
  );
  const lampBrassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xc89d54,
      roughness: 0.26,
      metalness: 0.9,
    })
  );

  // Weighted base + contact shadow
  const lampShadow = new THREE.Mesh(
    track(new THREE.PlaneGeometry(5.6, 5.6)),
    contactShadowMat
  );
  lampShadow.rotation.x = -Math.PI / 2;
  lampShadow.position.y = 0.015;
  lampGroup.add(lampShadow);

  const lampBase = new THREE.Mesh(
    track(new THREE.CylinderGeometry(2.05, 2.25, 0.42, 32)),
    lampBlackMat
  );
  lampBase.position.y = 0.21;
  lampBase.castShadow = true;
  lampBase.receiveShadow = true;
  lampGroup.add(lampBase);

  const baseCollar = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.42, 0.52, 0.5, 20)),
    lampBrassMat
  );
  baseCollar.position.set(0, 0.58, 0);
  lampGroup.add(baseCollar);

  // Lower articulated arm leaning slightly back
  const lowerArm = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.14, 0.16, 7.6, 16)),
    lampBlackMat
  );
  lowerArm.position.set(0, 4.1, -1.1);
  lowerArm.rotation.x = -0.28;
  lowerArm.castShadow = true;
  lampGroup.add(lowerArm);

  // Brass elbow knuckle
  const elbowKnuckle = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.28, 0.28, 0.65, 20)),
    lampBrassMat
  );
  elbowKnuckle.rotation.z = Math.PI / 2;
  elbowKnuckle.position.set(0, 7.65, -2.15);
  lampGroup.add(elbowKnuckle);

  // Upper articulated arm reaching over the desk
  const upperArm = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.12, 0.13, 8.8, 16)),
    lampBlackMat
  );
  upperArm.position.set(0, 9.65, 1.65);
  upperArm.rotation.x = 1.08;
  upperArm.castShadow = true;
  lampGroup.add(upperArm);

  // Wrist brass joint + sleek linear architectural light head
  const wristJoint = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.24, 16, 16)),
    lampBrassMat
  );
  wristJoint.position.set(0, 11.65, 5.45);
  lampGroup.add(wristJoint);

  const lampHeadPivot = new THREE.Group();
  lampHeadPivot.position.set(0, 11.6, 5.55);
  lampHeadPivot.rotation.x = 0.22;

  const shadeBar = new THREE.Mesh(
    track(new THREE.BoxGeometry(5.6, 0.34, 1.15)),
    lampBlackMat
  );
  shadeBar.castShadow = true;
  lampHeadPivot.add(shadeBar);

  const diffuserMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfff6e5,
      emissive: 0xffd8a8,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    })
  );
  const diffuser = new THREE.Mesh(
    track(new THREE.PlaneGeometry(5.2, 0.84)),
    diffuserMat
  );
  diffuser.rotation.x = Math.PI / 2;
  diffuser.position.y = -0.175;
  lampHeadPivot.add(diffuser);
  lampGroup.add(lampHeadPivot);

  // Warm studio key PointLight right under the architectural lamp diffuser
  const lampLight = new THREE.PointLight(0xffe1b8, 34, 42, 1.45);
  lampLight.position.set(0, 10.6, 5.8);
  lampGroup.add(lampLight);

  deskMatAndLampGroup.add(lampGroup);
  group.add(deskMatAndLampGroup);

  // Glowing campus circuit inlay pathways (Chapter 4 only — zero clutter in Chapter 1-3!)
  const campusInlaysGroup = new THREE.Group();
  campusInlaysGroup.visible = false;
  const inlayMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.32,
    })
  );
  const pathways: [THREE.Vector3, THREE.Vector3][] = [
    [new THREE.Vector3(-11, 0.04, -3.5), new THREE.Vector3(-21, 0.04, 6)],
    [new THREE.Vector3(-11, 0.04, -3.5), new THREE.Vector3(-16, 0.04, -26)],
    [new THREE.Vector3(9.5, 0.04, -3.5), new THREE.Vector3(21, 0.04, 3.5)],
    [new THREE.Vector3(9.5, 0.04, -3.5), new THREE.Vector3(16, 0.04, -26)],
    [new THREE.Vector3(-11, 0.04, -3.5), new THREE.Vector3(-10, 0.04, 24)],
    [new THREE.Vector3(-16, 0.04, -26), new THREE.Vector3(0, 0.04, -40)],
    [new THREE.Vector3(16, 0.04, -26), new THREE.Vector3(0, 0.04, -40)],
  ];
  for (const [a, b] of pathways) {
    const mid = a.clone().lerp(b, 0.5);
    const curve = new THREE.CatmullRomCurve3([
      a,
      new THREE.Vector3(mid.x, 0.04, a.z * 0.4 + b.z * 0.6),
      b,
    ]);
    const tube = new THREE.Mesh(
      track(new THREE.TubeGeometry(curve, 24, 0.06, 6, false)),
      inlayMat
    );
    campusInlaysGroup.add(tube);
  }
  group.add(campusInlaysGroup);

  // =========================================================================
  // 3. SCULPTED SWITCHABLE LAPTOP (`macbook-host` at (-11, 0, -3.5))
  // =========================================================================
  const macGroup = new THREE.Group();
  macGroup.position.set(-11, 0, -3.5);
  macGroup.rotation.y = 0.244; // ~14 deg inward toward viewer

  // Soft contact shadow directly on the desk mat
  const macShadow = new THREE.Mesh(
    track(new THREE.PlaneGeometry(13.4, 9.6)),
    contactShadowMat
  );
  macShadow.rotation.x = -Math.PI / 2;
  macShadow.position.set(0, 0.068, 0.15);
  macGroup.add(macShadow);

  // 4 dark low-profile rubber feet
  const rubberMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0b0e14,
      roughness: 0.92,
      metalness: 0.05,
    })
  );
  const footGeo = track(new THREE.CylinderGeometry(0.28, 0.3, 0.08, 16));
  for (const fx of [-4.4, 4.4]) {
    for (const fz of [-2.8, 2.8]) {
      const foot = new THREE.Mesh(footGeo, rubberMat);
      foot.position.set(fx, 0.1, fz);
      macGroup.add(foot);
    }
  }

  // Dynamic unibody chassis material (morphs smoothly for macOS / Windows / Linux)
  const chassisMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd2d8e0,
      roughness: 0.24,
      metalness: 0.88,
    })
  );
  const darkMetalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x151922,
      roughness: 0.38,
      metalness: 0.68,
    })
  );

  // Sculpted chamfered CNC laptop base (rounded rectangle extrusion)
  const baseShape = createRoundedRectShape(10.8, 7.3, 0.42);
  const baseGeo = track(
    new THREE.ExtrudeGeometry(baseShape, {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.05,
      bevelSegments: 3,
      curveSegments: 12,
    })
  );
  baseGeo.rotateX(Math.PI / 2);
  const baseBody = new THREE.Mesh(baseGeo, chassisMat);
  baseBody.position.set(0, 0.42, 0);
  baseBody.castShadow = true;
  baseBody.receiveShadow = true;
  macGroup.add(baseBody);

  // Front thumb-opening cutout
  const thumbNotch = new THREE.Mesh(
    track(new THREE.BoxGeometry(1.7, 0.12, 0.14)),
    darkMetalMat
  );
  thumbNotch.position.set(0, 0.38, 3.66);
  macGroup.add(thumbNotch);

  // Machined USB-C port bezel on right side facing the VMX Deck cable
  const usbPortSocket = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.1, 0.12, 0.42)),
    darkMetalMat
  );
  usbPortSocket.position.set(5.44, 0.3, 1.55);
  macGroup.add(usbPortSocket);

  // Tiny subtle status LED near front-right edge
  const statusLedMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    })
  );
  const statusLed = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.28, 0.035, 0.04)),
    statusLedMat
  );
  statusLed.position.set(4.5, 0.34, 3.69);
  macGroup.add(statusLed);

  // Recessed dark keyboard well + high-DPI backlit keycap grid
  const kbWell = new THREE.Mesh(
    track(new THREE.BoxGeometry(8.65, 0.04, 3.35)),
    darkMetalMat
  );
  kbWell.position.set(0, 0.46, -0.82);
  macGroup.add(kbWell);

  const kbTex = track(createKeyboardTexture(maxAnisotropy));
  const kbMat = track(
    new THREE.MeshStandardMaterial({
      map: kbTex,
      emissiveMap: kbTex,
      emissive: new THREE.Color(0xcbd5e1),
      emissiveIntensity: 0.16,
      roughness: 0.52,
      metalness: 0.18,
    })
  );
  const kbMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(8.45, 3.18)), kbMat);
  kbMesh.rotation.x = -Math.PI / 2;
  kbMesh.position.set(0, 0.486, -0.82);
  macGroup.add(kbMesh);

  // Laser-perforated speaker grilles flanking keyboard
  const grilleGeo = track(new THREE.PlaneGeometry(0.72, 3.18));
  const grilleLeft = new THREE.Mesh(grilleGeo, darkMetalMat);
  grilleLeft.rotation.x = -Math.PI / 2;
  grilleLeft.position.set(-4.82, 0.482, -0.82);
  const grilleRight = new THREE.Mesh(grilleGeo, darkMetalMat);
  grilleRight.rotation.x = -Math.PI / 2;
  grilleRight.position.set(4.82, 0.482, -0.82);
  macGroup.add(grilleLeft, grilleRight);

  // Wide glass Force Touch trackpad
  const trackpadMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xaab4c2,
      roughness: 0.14,
      metalness: 0.55,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    })
  );
  const trackpad = new THREE.Mesh(
    track(new THREE.PlaneGeometry(3.9, 2.3)),
    trackpadMat
  );
  trackpad.rotation.x = -Math.PI / 2;
  trackpad.position.set(0, 0.482, 2.15);
  macGroup.add(trackpad);

  // Realistic anodized clutch hinge barrel
  const hingeBarrel = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.14, 0.14, 7.2, 16)),
    darkMetalMat
  );
  hingeBarrel.rotation.z = Math.PI / 2;
  hingeBarrel.position.set(0, 0.48, -3.52);
  macGroup.add(hingeBarrel);

  // Hinged Sculpted Display Lid holding Live CanvasTexture(macCanvas)
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.48, -3.54);
  lidPivot.rotation.x = -0.21;

  const lidShape = createRoundedRectShape(10.8, 6.95, 0.36);
  const lidGeo = track(
    new THREE.ExtrudeGeometry(lidShape, {
      depth: 0.11,
      bevelEnabled: true,
      bevelThickness: 0.035,
      bevelSize: 0.035,
      bevelSegments: 2,
      curveSegments: 10,
    })
  );
  const lidShell = new THREE.Mesh(lidGeo, chassisMat);
  lidShell.position.set(0, 3.48, -0.15);
  lidShell.castShadow = true;
  lidPivot.add(lidShell);

  // Glossy black display bezel
  const bezelMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x07090e,
      roughness: 0.08,
      metalness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    })
  );
  const bezelMesh = new THREE.Mesh(
    track(new THREE.PlaneGeometry(10.52, 6.68)),
    bezelMat
  );
  bezelMesh.position.set(0, 3.48, 0.002);
  lidPivot.add(bezelMesh);

  // Live crisp MacBook CanvasTexture(macCanvas)
  const macTexture = track(new THREE.CanvasTexture(macCanvas));
  macTexture.colorSpace = THREE.SRGBColorSpace;
  macTexture.minFilter = THREE.LinearFilter;
  macTexture.magFilter = THREE.LinearFilter;
  macTexture.anisotropy = maxAnisotropy;

  const macScreenMat = track(
    new THREE.MeshBasicMaterial({
      map: macTexture,
    })
  );
  const macScreen = new THREE.Mesh(
    track(new THREE.PlaneGeometry(10.22, 6.32)),
    macScreenMat
  );
  macScreen.position.set(0, 3.5, 0.015);
  lidPivot.add(macScreen);

  // Authentic macOS top camera notch (hides cleanly in Windows/Linux mode!)
  const cameraNotch = new THREE.Mesh(
    track(new THREE.BoxGeometry(1.48, 0.24, 0.03)),
    bezelMat
  );
  cameraNotch.position.set(0, 6.55, 0.022);
  lidPivot.add(cameraNotch);

  // Subtle camera lens dot
  const camLens = new THREE.Mesh(
    track(new THREE.CircleGeometry(0.045, 12)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        emissive: 0x22c55e,
        emissiveIntensity: 0.35,
        roughness: 0.1,
      })
    )
  );
  camLens.position.set(0, 6.55, 0.04);
  lidPivot.add(camLens);

  // Subtle mirrored back emblem
  const lidBackEmblem = new THREE.Mesh(
    track(new THREE.CircleGeometry(0.55, 24)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0x1e2430,
        roughness: 0.12,
        metalness: 0.96,
      })
    )
  );
  lidBackEmblem.rotation.y = Math.PI;
  lidBackEmblem.position.set(0, 3.55, -0.195);
  lidPivot.add(lidBackEmblem);

  macGroup.add(lidPivot);
  tagExhibit(macGroup, 'macbook-host');
  group.add(macGroup);

  // =========================================================================
  // 4. SMARTPHONE ON ANODIZED MAGSAFE STAND (`web-mixer-island` at (9.5, 0, 5.5))
  // =========================================================================
  const phoneStandGroup = new THREE.Group();
  phoneStandGroup.position.set(9.5, 0, 5.5);
  phoneStandGroup.rotation.y = -0.314; // -18 deg inward toward viewer

  // Soft grounded contact shadow
  const phoneShadow = new THREE.Mesh(
    track(new THREE.PlaneGeometry(4.4, 4.4)),
    contactShadowMat
  );
  phoneShadow.rotation.x = -Math.PI / 2;
  phoneShadow.position.set(0, 0.068, 0.15);
  phoneStandGroup.add(phoneShadow);

  const standAluMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xc5cdd8,
      roughness: 0.24,
      metalness: 0.9,
    })
  );

  // Weighted brushed-aluminum circular MagSafe desk foot
  const standFoot = new THREE.Mesh(
    track(new THREE.CylinderGeometry(1.42, 1.54, 0.18, 36)),
    standAluMat
  );
  standFoot.position.set(0, 0.15, -0.05);
  standFoot.castShadow = true;
  standFoot.receiveShadow = true;
  phoneStandGroup.add(standFoot);

  // Chamfered aluminum stem rising at an ergonomic angle
  const standNeck = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.46, 2.75, 0.14)),
    standAluMat
  );
  standNeck.position.set(0, 1.4, -0.45);
  standNeck.rotation.x = -0.26;
  standNeck.castShadow = true;
  phoneStandGroup.add(standNeck);

  // Circular MagSafe magnetic puck behind phone
  const magPuck = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.88, 0.88, 0.14, 32)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.35,
        metalness: 0.45,
      })
    )
  );
  magPuck.rotation.x = Math.PI / 2 - 0.32;
  magPuck.position.set(0, 2.68, -0.24);
  phoneStandGroup.add(magPuck);

  // Machined Space-Black Titanium Smartphone tilted on the MagSafe stand
  const phonePivot = new THREE.Group();
  phonePivot.position.set(0, 2.9, 0.08);
  phonePivot.rotation.x = -0.32;

  const titaniumMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1c2029,
      roughness: 0.26,
      metalness: 0.86,
    })
  );
  const phoneShape = createRoundedRectShape(2.58, 5.18, 0.36);
  const phoneBodyGeo = track(
    new THREE.ExtrudeGeometry(phoneShape, {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.035,
      bevelSize: 0.035,
      bevelSegments: 3,
      curveSegments: 14,
    })
  );
  const phoneBody = new THREE.Mesh(phoneBodyGeo, titaniumMat);
  phoneBody.position.z = -0.18;
  phoneBody.castShadow = true;
  phonePivot.add(phoneBody);

  // Side titanium power & volume buttons
  const sideBtnGeo = track(new THREE.BoxGeometry(0.05, 0.42, 0.08));
  const powerBtn = new THREE.Mesh(sideBtnGeo, titaniumMat);
  powerBtn.position.set(1.33, 0.55, -0.1);
  const volUpBtn = new THREE.Mesh(sideBtnGeo, titaniumMat);
  volUpBtn.position.set(-1.33, 0.85, -0.1);
  const volDnBtn = new THREE.Mesh(sideBtnGeo, titaniumMat);
  volDnBtn.position.set(-1.33, 0.3, -0.1);
  phonePivot.add(powerBtn, volUpBtn, volDnBtn);

  // Rear triple-lens camera bump (visible when orbiting behind the phone!)
  const camPlateau = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.98, 1.04, 0.08)),
    track(
      new THREE.MeshPhysicalMaterial({
        color: 0x14171f,
        roughness: 0.18,
        metalness: 0.6,
        clearcoat: 1.0,
      })
    )
  );
  camPlateau.position.set(-0.55, 1.72, -0.24);
  phonePivot.add(camPlateau);

  const lensRingGeo = track(new THREE.CylinderGeometry(0.19, 0.19, 0.07, 18));
  const lensPositions: [number, number][] = [
    [-0.78, 1.96],
    [-0.78, 1.48],
    [-0.32, 1.72],
  ];
  for (const [lx, ly] of lensPositions) {
    const lens = new THREE.Mesh(lensRingGeo, darkMetalMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(lx, ly, -0.29);
    phonePivot.add(lens);
  }

  // Front glossy glass bezel
  const phoneBezel = new THREE.Mesh(
    track(new THREE.PlaneGeometry(2.44, 4.98)),
    bezelMat
  );
  phoneBezel.position.z = 0.018;
  phonePivot.add(phoneBezel);

  // Live crisp portrait CanvasTexture(phoneCanvas) showing real Mobile Web Mixer!
  const phoneTexture = track(new THREE.CanvasTexture(phoneCanvas));
  phoneTexture.colorSpace = THREE.SRGBColorSpace;
  phoneTexture.minFilter = THREE.LinearFilter;
  phoneTexture.magFilter = THREE.LinearFilter;
  phoneTexture.anisotropy = maxAnisotropy;

  const phoneScreen = new THREE.Mesh(
    track(new THREE.PlaneGeometry(2.3, 4.82)),
    track(new THREE.MeshBasicMaterial({ map: phoneTexture }))
  );
  phoneScreen.position.z = 0.028;
  phonePivot.add(phoneScreen);

  // Subtle top Dynamic Island pill
  const dynamicIsland = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.62, 0.14, 0.016)),
    bezelMat
  );
  dynamicIsland.position.set(0, 2.24, 0.036);
  phonePivot.add(dynamicIsland);

  phoneStandGroup.add(phonePivot);
  tagExhibit(phoneStandGroup, 'web-mixer-island');
  group.add(phoneStandGroup);

  // =========================================================================
  // 5. 5 RUNNING AUDIO APP SOUND BOOTHS (`audio-apps-stage` at (-21, 0, 6))
  //    Hidden cleanly in Chapter 1, smoothly raised into view in Chapter 2+
  // =========================================================================
  const audioBoothsGroup = new THREE.Group();
  audioBoothsGroup.name = 'AudioBoothsGroup';
  audioBoothsGroup.position.set(-21, 0, 6);
  audioBoothsGroup.visible = false;

  const stageBaseMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x151a26,
      roughness: 0.44,
      metalness: 0.52,
    })
  );
  const stagePlatform = new THREE.Mesh(
    track(new THREE.CylinderGeometry(7.0, 7.6, 0.4, 36)),
    stageBaseMat
  );
  stagePlatform.position.y = 0.2;
  stagePlatform.receiveShadow = true;
  stagePlatform.castShadow = true;
  audioBoothsGroup.add(stagePlatform);

  const stageRim = new THREE.Mesh(
    track(new THREE.TorusGeometry(7.05, 0.08, 10, 48)),
    track(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.55,
      })
    )
  );
  stageRim.rotation.x = Math.PI / 2;
  stageRim.position.y = 0.41;
  audioBoothsGroup.add(stageRim);

  const boothSpecs = [
    { label: 'Music', hex: '#22c55e', color: 0x22c55e },
    { label: 'Browser', hex: '#38bdf8', color: 0x38bdf8 },
    { label: 'Call', hex: '#a855f7', color: 0xa855f7 },
    { label: 'Game', hex: '#f59e0b', color: 0xf59e0b },
    { label: 'System', hex: '#fb7185', color: 0xfb7185 },
  ];

  const booths: SoundBoothVisual[] = [];
  const vuBarGeo = track(new THREE.BoxGeometry(0.62, 0.26, 0.62));
  const peakCapGeo = track(new THREE.BoxGeometry(0.7, 0.09, 0.7));
  const soundRingGeo = track(new THREE.TorusGeometry(0.88, 0.042, 8, 28));
  const speakerBoxGeo = track(new THREE.BoxGeometry(1.35, 1.7, 1.0));
  const wooferGeo = track(new THREE.CylinderGeometry(0.42, 0.24, 0.18, 20));
  const podBaseGeo = track(new THREE.CylinderGeometry(1.15, 1.3, 0.46, 20));

  for (let i = 0; i < boothSpecs.length; i++) {
    const spec = boothSpecs[i];
    const angle = -Math.PI * 0.78 + (i / (boothSpecs.length - 1)) * Math.PI * 0.96;
    const radius = 4.75;

    const booth = new THREE.Group();
    booth.position.set(Math.cos(angle) * radius, 0.4, Math.sin(angle) * radius);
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
    podBase.position.y = 0.23;
    podBase.castShadow = true;
    booth.add(podBase);

    const podAccent = new THREE.Mesh(
      track(new THREE.TorusGeometry(1.18, 0.055, 8, 24)),
      trimMaterial
    );
    podAccent.rotation.x = Math.PI / 2;
    podAccent.position.y = 0.48;
    booth.add(podAccent);

    const selectionRing = new THREE.Mesh(
      track(new THREE.TorusGeometry(1.42, 0.065, 8, 28)),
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

    const speakerBox = new THREE.Mesh(speakerBoxGeo, darkMetalMat);
    speakerBox.position.set(-0.4, 1.32, -0.14);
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
    speakerCone.position.set(-0.4, 1.2, 0.38);
    booth.add(speakerCone);

    const vuBars: THREE.Mesh[] = [];
    const vuMaterials: THREE.MeshStandardMaterial[] = [];
    for (let seg = 0; seg < 8; seg++) {
      const segColor = seg >= 6 ? 0xef4444 : seg >= 4 ? 0xf59e0b : spec.color;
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
      bar.position.set(0.62, 0.68 + seg * 0.35, -0.05);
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
    peakCap.position.set(0.62, 0.68, -0.05);
    booth.add(peakCap);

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
      ringMesh.position.set(-0.4, 1.26, 0.52);
      booth.add(ringMesh);
      soundRings.push({ mesh: ringMesh, mat, phase: r * 0.5 });
    }

    const muteRingMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xef4444,
        transparent: true,
        opacity: 0.9,
      })
    );
    const muteRing = new THREE.Mesh(
      track(new THREE.TorusGeometry(1.08, 0.075, 10, 28)),
      muteRingMat
    );
    muteRing.rotation.x = Math.PI / 2;
    muteRing.position.y = 2.45;
    muteRing.visible = false;
    booth.add(muteRing);

    const labelTex = track(createBoothLabelTexture(spec.label, spec.hex));
    const labelSprite = new THREE.Sprite(
      track(new THREE.SpriteMaterial({ map: labelTex, transparent: true }))
    );
    labelSprite.scale.set(2.15, 0.54, 1);
    labelSprite.position.set(0, 4.05, 0);
    booth.add(labelSprite);

    audioBoothsGroup.add(booth);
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

  tagExhibit(audioBoothsGroup, 'audio-apps-stage');
  group.add(audioBoothsGroup);

  // =========================================================================
  // UPDATE LOOP
  // =========================================================================
  const targetChassisColor = new THREE.Color();
  const targetTrackpadColor = new THREE.Color();
  const targetLedColor = new THREE.Color();
  let boothsReveal = 0;

  function update(
    dt: number,
    elapsed: number,
    snap: VirtualDeckSnapshot,
    mode: WorldMode,
    chapter: ChapterId
  ): void {
    // 1. Live MacBook & Smartphone screen canvas refreshes
    macTexture.needsUpdate = true;
    phoneTexture.needsUpdate = true;

    const lerpRate = 1 - Math.exp(-5.5 * dt);

    // 2. Progressive chapter unveils: campus floor (Ch 3+), inlays (Ch 4), booths (Ch 2+)
    campusExtensionGroup.visible = chapter >= 3;
    campusInlaysGroup.visible = chapter >= 4;

    const targetBoothReveal = chapter >= 2 ? 1 : 0;
    boothsReveal = THREE.MathUtils.lerp(boothsReveal, targetBoothReveal, lerpRate);
    audioBoothsGroup.visible = boothsReveal > 0.015;
    if (audioBoothsGroup.visible) {
      audioBoothsGroup.position.y = (1 - boothsReveal) * -2.0;
      audioBoothsGroup.scale.setScalar(0.85 + boothsReveal * 0.15);
    }

    // 3. Smoothly cross-fade studio walnut <-> harness grid <-> foundry blueprint
    const targetHarness = mode === 'harness' ? 0.92 : 0;
    const targetFoundry = mode === 'foundry' ? 0.92 : 0;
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

    // 4. Switchable Laptop chassis finish + camera notch (macOS / Windows / Linux)
    if (snap.hostPlatform === 'macOS') {
      targetChassisColor.setHex(0xd2d8e0);
      targetTrackpadColor.setHex(0xaab4c2);
      targetLedColor.setHex(0x38bdf8);
      chassisMat.metalness = THREE.MathUtils.lerp(chassisMat.metalness, 0.88, lerpRate);
      chassisMat.roughness = THREE.MathUtils.lerp(chassisMat.roughness, 0.24, lerpRate);
      cameraNotch.visible = true;
    } else if (snap.hostPlatform === 'Windows') {
      targetChassisColor.setHex(0x272d38);
      targetTrackpadColor.setHex(0x1f2530);
      targetLedColor.setHex(0x60a5fa);
      chassisMat.metalness = THREE.MathUtils.lerp(chassisMat.metalness, 0.58, lerpRate);
      chassisMat.roughness = THREE.MathUtils.lerp(chassisMat.roughness, 0.38, lerpRate);
      cameraNotch.visible = false;
    } else {
      targetChassisColor.setHex(0x303846);
      targetTrackpadColor.setHex(0x232a36);
      targetLedColor.setHex(0x34d399);
      chassisMat.metalness = THREE.MathUtils.lerp(chassisMat.metalness, 0.72, lerpRate);
      chassisMat.roughness = THREE.MathUtils.lerp(chassisMat.roughness, 0.32, lerpRate);
      cameraNotch.visible = false;
    }
    chassisMat.color.lerp(targetChassisColor, lerpRate);
    trackpadMat.color.lerp(targetTrackpadColor, lerpRate);
    statusLedMat.color.lerp(targetLedColor, lerpRate);
    statusLedMat.emissive.lerp(targetLedColor, lerpRate);

    // Subtle warm lamp breathing
    lampLight.intensity = 33 + Math.sin(elapsed * 1.2) * 1.5;

    // 5. Update 5 Audio App Sound Booths when visible (Chapter 2+)
    if (!audioBoothsGroup.visible) return;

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

      const coneScale = 1 + peak * 0.18;
      booth.speakerCone.scale.set(coneScale, 1, coneScale);
      booth.speakerCone.position.z = 0.38 + peak * 0.11;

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

      const holdY = 0.68 + Math.min(1, peakHold) * (booth.vuBars.length - 1) * 0.35;
      booth.peakCap.position.y = holdY + 0.18;
      booth.peakCapMat.emissiveIntensity = muted ? 0.05 : 1.5;

      for (const ring of booth.soundRings) {
        if (muted || peak < 0.03) {
          ring.mesh.visible = false;
        } else {
          ring.mesh.visible = true;
          ring.phase = (ring.phase + dt * (0.65 + peak * 1.4)) % 1;
          const s = 0.45 + ring.phase * (1.15 + peak * 0.85);
          ring.mesh.scale.setScalar(s);
          ring.mesh.position.z = 0.52 + ring.phase * 1.5;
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

  return { group, deskMatAndLampGroup, audioBoothsGroup, update, dispose };
}
