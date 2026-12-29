import * as THREE from 'three';
import type { ChapterId, VirtualDeckSnapshot, WorldMode } from '../../types.ts';

export const LAPTOP_USBC_PORT = {
  x: 5.3,
  y: 0.25,
  z: -4.65,
  nx: 1,
  ny: 0,
  nz: 0,
} as const;

export const LAPTOP_USBC_WORLD_PORT = LAPTOP_USBC_PORT;

export function getLaptopUsbCPortWorld(): {
  position: THREE.Vector3;
  normal: THREE.Vector3;
} {
  return {
    position: new THREE.Vector3(LAPTOP_USBC_PORT.x, LAPTOP_USBC_PORT.y, LAPTOP_USBC_PORT.z),
    normal: new THREE.Vector3(LAPTOP_USBC_PORT.nx, LAPTOP_USBC_PORT.ny, LAPTOP_USBC_PORT.nz),
  };
}

export interface DeskAndMacBookRig {
  group: THREE.Group;
  deskMatAndLampGroup: THREE.Group;
  audioBoothsGroup: THREE.Group;
  update: (
    dt: number,
    elapsed: number,
    snap: VirtualDeckSnapshot,
    mode: WorldMode,
    chapter: ChapterId,
    shouldCloseLid?: boolean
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
  return createAsymmetricRoundedRectShape(w, h, r, r, r, r);
}

function createAsymmetricRoundedRectShape(
  w: number,
  h: number,
  rTL: number,
  rTR: number,
  rBR: number,
  rBL: number
): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  const tl = Math.min(rTL, hw, hh);
  const tr = Math.min(rTR, hw, hh);
  const br = Math.min(rBR, hw, hh);
  const bl = Math.min(rBL, hw, hh);

  s.moveTo(-hw + bl, -hh);
  s.lineTo(hw - br, -hh);
  if (br > 0) s.quadraticCurveTo(hw, -hh, hw, -hh + br);
  s.lineTo(hw, hh - tr);
  if (tr > 0) s.quadraticCurveTo(hw, hh, hw - tr, hh);
  s.lineTo(-hw + tl, hh);
  if (tl > 0) s.quadraticCurveTo(-hw, hh, -hw, hh - tl);
  s.lineTo(-hw, -hh + bl);
  if (bl > 0) s.quadraticCurveTo(-hw, -hh, -hw + bl, -hh);
  return s;
}

function createRoundedRectRingShape(
  outerW: number,
  outerH: number,
  outerR: number,
  border: number
): THREE.Shape {
  const outer = createRoundedRectShape(outerW, outerH, outerR);
  const iw = outerW - border * 2;
  const ih = outerH - border * 2;
  const ir = Math.max(0.02, outerR - border);
  const hw = iw / 2;
  const hh = ih / 2;

  const hole = new THREE.Path();
  hole.moveTo(-hw + ir, -hh);
  hole.quadraticCurveTo(-hw, -hh, -hw, -hh + ir);
  hole.lineTo(-hw, hh - ir);
  hole.quadraticCurveTo(-hw, hh, -hw + ir, hh);
  hole.lineTo(hw - ir, hh);
  hole.quadraticCurveTo(hw, hh, hw, hh - ir);
  hole.lineTo(hw, -hh + ir);
  hole.quadraticCurveTo(hw, -hh, hw - ir, -hh);
  hole.lineTo(-hw + ir, -hh);
  outer.holes.push(hole);
  return outer;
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

interface KeycapDef {
  /** Normalized x in [0, 1] of keyboard area */
  nx: number;
  /** Normalized y in [0, 1] of keyboard area (0 = top row, 1 = bottom row) */
  ny: number;
  /** Normalized width in [0, 1] */
  nw: number;
  /** Normalized height in [0, 1] */
  nh: number;
  label?: string;
  subLabel?: string;
  align?: 'center' | 'left' | 'right';
  isTouchId?: boolean;
}

function buildMacKeycapLayout(): KeycapDef[] {
  const keys: KeycapDef[] = [];
  const rows: { label: string; w: number; align?: 'center' | 'left' | 'right'; isTouchId?: boolean }[][] = [
    // Row 0: Full-height MacBook Pro Function row + Touch ID
    [
      { label: 'esc', w: 1.5, align: 'left' },
      { label: 'F1', w: 1 },
      { label: 'F2', w: 1 },
      { label: 'F3', w: 1 },
      { label: 'F4', w: 1 },
      { label: 'F5', w: 1 },
      { label: 'F6', w: 1 },
      { label: 'F7', w: 1 },
      { label: 'F8', w: 1 },
      { label: 'F9', w: 1 },
      { label: 'F10', w: 1 },
      { label: 'F11', w: 1 },
      { label: 'F12', w: 1 },
      { label: '', w: 1, isTouchId: true },
    ],
    // Row 1: Number row
    [
      { label: '`', w: 1 },
      { label: '1', w: 1 },
      { label: '2', w: 1 },
      { label: '3', w: 1 },
      { label: '4', w: 1 },
      { label: '5', w: 1 },
      { label: '6', w: 1 },
      { label: '7', w: 1 },
      { label: '8', w: 1 },
      { label: '9', w: 1 },
      { label: '0', w: 1 },
      { label: '-', w: 1 },
      { label: '=', w: 1 },
      { label: 'delete', w: 1.5, align: 'right' },
    ],
    // Row 2: QWERTY
    [
      { label: 'tab', w: 1.5, align: 'left' },
      { label: 'Q', w: 1 },
      { label: 'W', w: 1 },
      { label: 'E', w: 1 },
      { label: 'R', w: 1 },
      { label: 'T', w: 1 },
      { label: 'Y', w: 1 },
      { label: 'U', w: 1 },
      { label: 'I', w: 1 },
      { label: 'O', w: 1 },
      { label: 'P', w: 1 },
      { label: '[', w: 1 },
      { label: ']', w: 1 },
      { label: '\\', w: 1 },
    ],
    // Row 3: ASDF
    [
      { label: 'caps', w: 1.75, align: 'left' },
      { label: 'A', w: 1 },
      { label: 'S', w: 1 },
      { label: 'D', w: 1 },
      { label: 'F', w: 1 },
      { label: 'G', w: 1 },
      { label: 'H', w: 1 },
      { label: 'J', w: 1 },
      { label: 'K', w: 1 },
      { label: 'L', w: 1 },
      { label: ';', w: 1 },
      { label: "'", w: 1 },
      { label: 'return', w: 1.75, align: 'right' },
    ],
    // Row 4: ZXCV
    [
      { label: 'shift', w: 2.25, align: 'left' },
      { label: 'Z', w: 1 },
      { label: 'X', w: 1 },
      { label: 'C', w: 1 },
      { label: 'V', w: 1 },
      { label: 'B', w: 1 },
      { label: 'N', w: 1 },
      { label: 'M', w: 1 },
      { label: ',', w: 1 },
      { label: '.', w: 1 },
      { label: '/', w: 1 },
      { label: 'shift', w: 2.25, align: 'right' },
    ],
  ];

  const totalRows = 6;
  const rowH = 1 / totalRows;
  const totalUnits = 14.5;

  for (let r = 0; r < rows.length; r++) {
    let cursor = 0;
    for (const item of rows[r]) {
      keys.push({
        nx: cursor / totalUnits,
        ny: r * rowH,
        nw: item.w / totalUnits,
        nh: rowH,
        label: item.label,
        align: item.align ?? 'center',
        isTouchId: item.isTouchId,
      });
      cursor += item.w;
    }
  }

  // Row 5: Bottom row with Command, Spacebar, and Inverted-T half-height arrows
  const bottomPrefix: { label: string; w: number; align?: 'center' | 'left' | 'right' }[] = [
    { label: 'fn', w: 1.0, align: 'left' },
    { label: '⌃', w: 1.0 },
    { label: '⌥', w: 1.0 },
    { label: '⌘', w: 1.25 },
    { label: '', w: 5.0 },
    { label: '⌘', w: 1.25 },
    { label: '⌥', w: 1.0 },
  ];
  let cursor = 0;
  for (const item of bottomPrefix) {
    keys.push({
      nx: cursor / totalUnits,
      ny: 5 * rowH,
      nw: item.w / totalUnits,
      nh: rowH,
      label: item.label,
      align: item.align ?? 'center',
    });
    cursor += item.w;
  }
  // Inverted-T arrows (3 units wide total: Left bottom-half, Up top-half, Down bottom-half, Right bottom-half)
  const arrowStart = cursor / totalUnits;
  const arrowW = 1 / totalUnits;
  const halfH = rowH * 0.5;
  keys.push({ nx: arrowStart, ny: 5 * rowH + halfH, nw: arrowW, nh: halfH, label: '◀' });
  keys.push({ nx: arrowStart + arrowW, ny: 5 * rowH, nw: arrowW, nh: halfH, label: '▲' });
  keys.push({ nx: arrowStart + arrowW, ny: 5 * rowH + halfH, nw: arrowW, nh: halfH, label: '▼' });
  keys.push({ nx: arrowStart + arrowW * 2, ny: 5 * rowH + halfH, nw: arrowW, nh: halfH, label: '▶' });

  return keys;
}

function buildDellKeycapLayout(): KeycapDef[] {
  const keys: KeycapDef[] = [];
  const rows: { label: string; w: number; align?: 'center' | 'left' | 'right' }[][] = [
    // Row 0: Number row (Capacitive touch function bar sits above this!)
    [
      { label: '`', w: 1 },
      { label: '1', w: 1 },
      { label: '2', w: 1 },
      { label: '3', w: 1 },
      { label: '4', w: 1 },
      { label: '5', w: 1 },
      { label: '6', w: 1 },
      { label: '7', w: 1 },
      { label: '8', w: 1 },
      { label: '9', w: 1 },
      { label: '0', w: 1 },
      { label: '-', w: 1 },
      { label: '=', w: 1 },
      { label: '⌫', w: 1.5, align: 'right' },
    ],
    // Row 1: QWERTY
    [
      { label: 'tab', w: 1.5, align: 'left' },
      { label: 'Q', w: 1 },
      { label: 'W', w: 1 },
      { label: 'E', w: 1 },
      { label: 'R', w: 1 },
      { label: 'T', w: 1 },
      { label: 'Y', w: 1 },
      { label: 'U', w: 1 },
      { label: 'I', w: 1 },
      { label: 'O', w: 1 },
      { label: 'P', w: 1 },
      { label: '[', w: 1 },
      { label: ']', w: 1 },
      { label: '\\', w: 1 },
    ],
    // Row 2: ASDF
    [
      { label: 'caps', w: 1.75, align: 'left' },
      { label: 'A', w: 1 },
      { label: 'S', w: 1 },
      { label: 'D', w: 1 },
      { label: 'F', w: 1 },
      { label: 'G', w: 1 },
      { label: 'H', w: 1 },
      { label: 'J', w: 1 },
      { label: 'K', w: 1 },
      { label: 'L', w: 1 },
      { label: ';', w: 1 },
      { label: "'", w: 1 },
      { label: 'enter', w: 1.75, align: 'right' },
    ],
    // Row 3: ZXCV
    [
      { label: 'shift', w: 2.25, align: 'left' },
      { label: 'Z', w: 1 },
      { label: 'X', w: 1 },
      { label: 'C', w: 1 },
      { label: 'V', w: 1 },
      { label: 'B', w: 1 },
      { label: 'N', w: 1 },
      { label: 'M', w: 1 },
      { label: ',', w: 1 },
      { label: '.', w: 1 },
      { label: '/', w: 1 },
      { label: 'shift', w: 2.25, align: 'right' },
    ],
  ];

  const totalRows = 5;
  const rowH = 1 / totalRows;
  const totalUnits = 14.5;

  for (let r = 0; r < rows.length; r++) {
    let cursor = 0;
    for (const item of rows[r]) {
      keys.push({
        nx: cursor / totalUnits,
        ny: r * rowH,
        nw: item.w / totalUnits,
        nh: rowH,
        label: item.label,
        align: item.align ?? 'center',
      });
      cursor += item.w;
    }
  }

  // Row 4: Dell XPS Zero-Lattice bottom row (full-height Left/Right arrows + stacked Up/Down)
  const bottomPrefix: { label: string; w: number; align?: 'center' | 'left' | 'right' }[] = [
    { label: 'ctrl', w: 1.1, align: 'left' },
    { label: 'fn', w: 1.0 },
    { label: '⊞', w: 1.0 },
    { label: 'alt', w: 1.1 },
    { label: '', w: 4.8 },
    { label: 'alt', w: 1.1 },
    { label: 'ctrl', w: 1.1 },
    { label: '◀', w: 1.1 },
  ];
  let cursor = 0;
  for (const item of bottomPrefix) {
    keys.push({
      nx: cursor / totalUnits,
      ny: 4 * rowH,
      nw: item.w / totalUnits,
      nh: rowH,
      label: item.label,
      align: item.align ?? 'center',
    });
    cursor += item.w;
  }
  const arrowCenterStart = cursor / totalUnits;
  const arrowW = 1.1 / totalUnits;
  const halfH = rowH * 0.5;
  keys.push({ nx: arrowCenterStart, ny: 4 * rowH, nw: arrowW, nh: halfH, label: '▲' });
  keys.push({ nx: arrowCenterStart, ny: 4 * rowH + halfH, nw: arrowW, nh: halfH, label: '▼' });
  keys.push({ nx: arrowCenterStart + arrowW, ny: 4 * rowH, nw: arrowW, nh: rowH, label: '▶' });

  return keys;
}

function createKeycapLegendTexture(
  keys: KeycapDef[],
  maxAnisotropy: number,
  legendColor: string,
  fontWeight: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1536;
  canvas.height = 600;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = legendColor;
  ctx.textBaseline = 'middle';

  for (const k of keys) {
    if (!k.label) continue;
    const x = k.nx * canvas.width;
    const y = k.ny * canvas.height;
    const w = k.nw * canvas.width;
    const h = k.nh * canvas.height;

    const isWord = k.label.length > 2;
    const isArrow = '◀▲▼▶'.includes(k.label);
    const fontSize = isArrow ? 18 : isWord ? 21 : 29;
    ctx.font = `${fontWeight} ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif`;

    let tx = x + w * 0.5;
    if (k.align === 'left') {
      ctx.textAlign = 'left';
      tx = x + 16;
    } else if (k.align === 'right') {
      ctx.textAlign = 'right';
      tx = x + w - 16;
    } else {
      ctx.textAlign = 'center';
    }
    ctx.fillText(k.label, tx, y + h * 0.52);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createAnodizedAluminumRoughnessMap(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#5a5a5a';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle bead-blasted anodized aluminum micro-grain
  for (let y = 0; y < 512; y += 2) {
    for (let x = 0; x < 512; x += 2) {
      const n = ((x * 73856093) ^ (y * 19349663)) & 255;
      const v = 82 + (n % 26);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 2, 2);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createSpeakerGrilleTexture(
  dotHex: string,
  bgHex: string,
  cols: number,
  rows: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 256, 1024);

  const padX = 24;
  const padY = 24;
  const stepX = (256 - padX * 2) / Math.max(1, cols - 1);
  const stepY = (1024 - padY * 2) / Math.max(1, rows - 1);
  const radius = Math.min(stepX, stepY) * 0.27;

  for (let r = 0; r < rows; r++) {
    const cy = padY + r * stepY;
    const offset = r % 2 === 1 ? stepX * 0.5 : 0;
    const colCount = r % 2 === 1 ? cols - 1 : cols;
    for (let c = 0; c < colCount; c++) {
      const cx = padX + c * stepX + offset;
      // Subtle specular bevel highlight below hole
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.beginPath();
      ctx.arc(cx, cy + 1.4, radius * 1.05, 0, Math.PI * 2);
      ctx.fill();

      // Laser-drilled micro perforation
      ctx.fillStyle = dotHex;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createDellCapacitiveTouchBarTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = 1536;
  mapCanvas.height = 96;
  const ctx = mapCanvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = 1536;
  emCanvas.height = 96;
  const ectx = emCanvas.getContext('2d')!;

  // Flush dark-tinted frosted glass surface
  ctx.fillStyle = '#181c24';
  ctx.fillRect(0, 0, 1536, 96);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 2;
  ctx.strokeRect(2, 2, 1532, 92);

  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 1536, 96);

  const items = [
    'esc',
    '🔇',
    '🔉',
    '🔊',
    '▶⏸',
    '⌨',
    '☀-',
    '☀+',
    '❏',
    'F9',
    'F10',
    'F11',
    'F12',
    'prt sc',
    'del',
  ];

  const slotW = 1480 / items.length;
  for (let i = 0; i < items.length; i++) {
    const label = items[i];
    const cx = 28 + (i + 0.5) * slotW;
    const isWord = label.length > 2;
    const font = `600 ${isWord ? 22 : 27}px "Segoe UI", system-ui, sans-serif`;

    for (const c of [ctx, ectx]) {
      c.font = font;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = c === ectx ? '#e8f4ff' : '#f8fafc';
      c.fillText(label, cx, 50);
    }
  }

  const map = new THREE.CanvasTexture(mapCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = maxAnisotropy;

  return { map, emissiveMap };
}

function createWordmarkDecalTexture(
  text: string,
  color: string,
  width: number,
  height: number,
  fontSpec: string,
  letterSpacing = 0,
  tiltE = false
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, width, height);

  ctx.fillStyle = color;
  ctx.font = fontSpec;
  ctx.textBaseline = 'middle';

  if (tiltE && text === 'DELL') {
    const chars = ['D', 'E', 'L', 'L'];
    const spacing = 84;
    const startX = width / 2 - (spacing * 1.5);
    ctx.textAlign = 'center';
    chars.forEach((ch, idx) => {
      const cx = startX + idx * spacing;
      ctx.save();
      ctx.translate(cx, height / 2);
      if (ch === 'E') ctx.rotate(-0.46);
      ctx.fillText(ch, 0, 0);
      ctx.restore();
    });
  } else if (letterSpacing > 0) {
    ctx.textAlign = 'center';
    const chars = text.split('');
    const totalW = (chars.length - 1) * letterSpacing;
    const startX = width / 2 - totalW / 2;
    chars.forEach((ch, idx) => {
      ctx.fillText(ch, startX + idx * letterSpacing, height / 2);
    });
  } else {
    ctx.textAlign = 'center';
    ctx.fillText(text, width / 2, height / 2);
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
    [new THREE.Vector3(0, 0.04, -3.0), new THREE.Vector3(-23.5, 0.04, 4.5)],
    [new THREE.Vector3(0, 0.04, -3.0), new THREE.Vector3(-16, 0.04, -26)],
    [new THREE.Vector3(13.0, 0.04, -2.6), new THREE.Vector3(24.5, 0.04, -4.8)],
    [new THREE.Vector3(13.0, 0.04, -2.6), new THREE.Vector3(16, 0.04, -26)],
    [new THREE.Vector3(0, 0.04, -3.0), new THREE.Vector3(-10, 0.04, 24)],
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
  // 3. PHOTOREALISTIC SWITCHABLE LAPTOPS (`macbook-host` at (-11, 0, -3.5))
  //    - macGroup: Authentic Apple MacBook Pro 16" (macOS)
  //    - dellGroup: Latest-Gen Dell XPS 14/16 (Windows / Linux)
  // =========================================================================
  const LAPTOP_W = 10.6;
  const LAPTOP_D = 7.4;
  const LAPTOP_BASE_TOP_Y = 0.49; // Base bottom at 0.07, top at 0.49 (H = 0.42), port center y = 0.25
  const LAPTOP_LID_OPEN_ANGLE = -0.31416; // 108° ergonomic viewing angle (90° + 18°)
  const LAPTOP_LID_CLOSED_ANGLE = Math.PI * 0.5 - 0.035; // ~88° forward onto keyboard with gasket clearance

  const laptopAnchorGroup = new THREE.Group();
  laptopAnchorGroup.name = 'LaptopAnchorGroup';
  laptopAnchorGroup.position.set(0, 0, -3.0);
  laptopAnchorGroup.rotation.y = 0; // Centered hero laptop matching LAPTOP_USBC_PORT

  // Shared soft contact shadow directly on the charcoal desk mat
  const laptopShadow = new THREE.Mesh(
    track(new THREE.PlaneGeometry(13.2, 9.6)),
    contactShadowMat
  );
  laptopShadow.rotation.x = -Math.PI / 2;
  laptopShadow.position.set(0, 0.064, 0.12);
  laptopAnchorGroup.add(laptopShadow);

  // Shared high-craft materials (darkMetalMat & bezelMat are also reused by phone & audio booths)
  const aluRoughnessMap = track(createAnodizedAluminumRoughnessMap(maxAnisotropy));

  const darkMetalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x151922,
      roughness: 0.38,
      metalness: 0.68,
    })
  );
  const deepCavityMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x050609,
      roughness: 0.85,
      metalness: 0.15,
    })
  );
  const portRimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x8c95a3,
      roughness: 0.26,
      metalness: 0.92,
    })
  );
  const portTongueMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3b4252,
      roughness: 0.35,
      metalness: 0.72,
    })
  );
  const goldPinMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd9a84e,
      roughness: 0.22,
      metalness: 0.96,
    })
  );
  const rubberMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0b0e14,
      roughness: 0.92,
      metalness: 0.04,
    })
  );
  const bezelMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x06080d,
      roughness: 0.06,
      metalness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    })
  );

  // Shared live CanvasTexture(macCanvas) (1280x800, 16:10) driving both laptops
  const macTexture = track(new THREE.CanvasTexture(macCanvas));
  macTexture.colorSpace = THREE.SRGBColorSpace;
  macTexture.minFilter = THREE.LinearFilter;
  macTexture.magFilter = THREE.LinearFilter;
  macTexture.anisotropy = maxAnisotropy;

  const liveScreenMat = track(
    new THREE.MeshBasicMaterial({
      map: macTexture,
    })
  );

  // Reusable precision side I/O port geometries
  const usbCRimGeo = track(
    new THREE.ExtrudeGeometry(createRoundedRectShape(0.35, 0.13, 0.065), {
      depth: 0.03,
      bevelEnabled: false,
      curveSegments: 10,
    })
  );
  usbCRimGeo.rotateY(Math.PI / 2);

  const usbCCavityGeo = track(
    new THREE.ExtrudeGeometry(createRoundedRectShape(0.29, 0.088, 0.044), {
      depth: 0.012,
      bevelEnabled: false,
      curveSegments: 10,
    })
  );
  usbCCavityGeo.rotateY(Math.PI / 2);

  const usbCTongueGeo = track(new THREE.BoxGeometry(0.014, 0.022, 0.21));

  const addUsbCPort = (parent: THREE.Group, side: 1 | -1, y: number, z: number): void => {
    const rim = new THREE.Mesh(usbCRimGeo, portRimMat);
    rim.position.set(side === 1 ? LAPTOP_W / 2 - 0.018 : -LAPTOP_W / 2 - 0.012, y, z);
    parent.add(rim);

    const cavity = new THREE.Mesh(usbCCavityGeo, deepCavityMat);
    cavity.position.set(side === 1 ? LAPTOP_W / 2 + 0.005 : -LAPTOP_W / 2 - 0.017, y, z);
    parent.add(cavity);

    const tongue = new THREE.Mesh(usbCTongueGeo, portTongueMat);
    tongue.position.set(side === 1 ? LAPTOP_W / 2 + 0.013 : -LAPTOP_W / 2 - 0.013, y, z);
    parent.add(tongue);
  };

  const jackRimGeo = track(new THREE.CylinderGeometry(0.086, 0.086, 0.028, 20));
  const jackBoreGeo = track(new THREE.CylinderGeometry(0.06, 0.06, 0.014, 18));

  const addHeadphoneJack = (parent: THREE.Group, side: 1 | -1, y: number, z: number): void => {
    const rim = new THREE.Mesh(jackRimGeo, portRimMat);
    rim.rotation.z = Math.PI / 2;
    rim.position.set(side * (LAPTOP_W / 2 - 0.002), y, z);
    parent.add(rim);

    const bore = new THREE.Mesh(jackBoreGeo, deepCavityMat);
    bore.rotation.z = Math.PI / 2;
    bore.position.set(side * (LAPTOP_W / 2 + 0.009), y, z);
    parent.add(bore);
  };

  const addSdSlot = (
    parent: THREE.Group,
    side: 1 | -1,
    y: number,
    z: number,
    width: number,
    height: number
  ): void => {
    const rimGeo = track(
      new THREE.ExtrudeGeometry(createRoundedRectShape(width + 0.06, height + 0.036, 0.024), {
        depth: 0.026,
        bevelEnabled: false,
        curveSegments: 6,
      })
    );
    rimGeo.rotateY(Math.PI / 2);
    const rim = new THREE.Mesh(rimGeo, portRimMat);
    rim.position.set(side === 1 ? LAPTOP_W / 2 - 0.015 : -LAPTOP_W / 2 - 0.011, y, z);
    parent.add(rim);

    const slot = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.014, height, width)),
      deepCavityMat
    );
    slot.position.set(side * (LAPTOP_W / 2 + 0.008), y, z);
    parent.add(slot);
  };

  // Trapezoidal HDMI 2.1 port helper (MacBook Pro right side)
  const createHdmiShape = (wTop: number, wBot: number, h: number): THREE.Shape => {
    const s = new THREE.Shape();
    const ht = wTop / 2;
    const hb = wBot / 2;
    const hh = h / 2;
    s.moveTo(-ht, hh);
    s.lineTo(ht, hh);
    s.lineTo(ht, -hh * 0.15);
    s.lineTo(hb, -hh);
    s.lineTo(-hb, -hh);
    s.lineTo(-ht, -hh * 0.15);
    s.closePath();
    return s;
  };
  const hdmiRimGeo = track(
    new THREE.ExtrudeGeometry(createHdmiShape(0.52, 0.4, 0.165), {
      depth: 0.028,
      bevelEnabled: false,
    })
  );
  hdmiRimGeo.rotateY(Math.PI / 2);
  const hdmiCavGeo = track(
    new THREE.ExtrudeGeometry(createHdmiShape(0.45, 0.34, 0.12), {
      depth: 0.012,
      bevelEnabled: false,
    })
  );
  hdmiCavGeo.rotateY(Math.PI / 2);

  // MagSafe 3 port geometry (MacBook Pro left side)
  const magSafeRimGeo = track(
    new THREE.ExtrudeGeometry(createRoundedRectShape(0.68, 0.145, 0.042), {
      depth: 0.028,
      bevelEnabled: false,
      curveSegments: 8,
    })
  );
  magSafeRimGeo.rotateY(Math.PI / 2);
  const magSafeCavGeo = track(
    new THREE.ExtrudeGeometry(createRoundedRectShape(0.6, 0.095, 0.026), {
      depth: 0.012,
      bevelEnabled: false,
      curveSegments: 8,
    })
  );
  magSafeCavGeo.rotateY(Math.PI / 2);

  // Shared 1x1x1 unit keycap geometry for InstancedMesh keyboards
  const unitKeycapGeo = track(new THREE.BoxGeometry(1, 1, 1));
  const instDummy = new THREE.Object3D();

  // =========================================================================
  // 3A. AUTHENTIC APPLE MACBOOK PRO 16" (`macGroup`, macOS)
  // =========================================================================
  const macGroup = new THREE.Group();
  macGroup.name = 'AppleMacBookPro16';

  const macAluMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd3d8e0, // Space Silver brushed anodized aluminum
      roughnessMap: aluRoughnessMap,
      roughness: 0.24,
      metalness: 0.88,
    })
  );
  const macAnodizedWellMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0e1015,
      roughness: 0.62,
      metalness: 0.24,
    })
  );
  const macKeycapMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x151820,
      roughness: 0.56,
      metalness: 0.12,
    })
  );
  const macBacklightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfff8eb,
      emissive: 0xffefd2,
      emissiveIntensity: 0.42,
      roughness: 0.4,
    })
  );
  const macTrackpadMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xc0c7d1,
      roughness: 0.14,
      metalness: 0.46,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
    })
  );

  // 4 signature low-profile dark rubber feet with chamfered metallic rings (y = 0.06..0.095)
  const macFootRingGeo = track(new THREE.CylinderGeometry(0.36, 0.38, 0.03, 24));
  const macFootPadGeo = track(new THREE.CylinderGeometry(0.3, 0.32, 0.036, 20));
  for (const fx of [-4.2, 4.2]) {
    for (const fz of [-2.75, 2.75]) {
      const ring = new THREE.Mesh(macFootRingGeo, darkMetalMat);
      ring.position.set(fx, 0.082, fz);
      macGroup.add(ring);

      const pad = new THREE.Mesh(macFootPadGeo, rubberMat);
      pad.position.set(fx, 0.074, fz);
      macGroup.add(pad);
    }
  }

  // CNC Rounded Unibody Base (exact outer W = 10.6, D = 7.4, H = 0.42, top at y = 0.49)
  const macBaseShape = createRoundedRectShape(LAPTOP_W - 0.1, LAPTOP_D - 0.1, 0.46);
  const macBaseGeo = track(
    new THREE.ExtrudeGeometry(macBaseShape, {
      depth: 0.34,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.05,
      bevelSegments: 3,
      curveSegments: 14,
    })
  );
  macBaseGeo.rotateX(Math.PI / 2);
  const macBaseBody = new THREE.Mesh(macBaseGeo, macAluMat);
  macBaseBody.position.set(0, 0.45, 0);
  macBaseBody.castShadow = true;
  macBaseBody.receiveShadow = true;
  macGroup.add(macBaseBody);

  // Front Thumb-Scoop (authentic curved indentation centered on front edge z = +3.70)
  const scoopShape = createRoundedRectShape(1.88, 0.125, 0.06);
  const scoopGeo = track(
    new THREE.ExtrudeGeometry(scoopShape, {
      depth: 0.14,
      bevelEnabled: false,
      curveSegments: 10,
    })
  );
  const macThumbScoop = new THREE.Mesh(scoopGeo, darkMetalMat);
  macThumbScoop.position.set(0, 0.435, LAPTOP_D / 2 - 0.115);
  macGroup.add(macThumbScoop);

  const macScoopInnerLip = new THREE.Mesh(
    track(new THREE.BoxGeometry(1.74, 0.032, 0.055)),
    deepCavityMat
  );
  macScoopInnerLip.position.set(0, 0.432, LAPTOP_D / 2 - 0.012);
  macGroup.add(macScoopInnerLip);

  // Authentic MacBook Pro Side I/O Ports (y = 0.25)
  // Right Side (x = +5.30): HDMI (z = -2.45), Thunderbolt 4 USB-C (z = -1.65), SDXC slot (z = -0.75)
  const macHdmiRim = new THREE.Mesh(hdmiRimGeo, portRimMat);
  macHdmiRim.position.set(LAPTOP_W / 2 - 0.016, 0.25, -2.45);
  macGroup.add(macHdmiRim);
  const macHdmiCav = new THREE.Mesh(hdmiCavGeo, deepCavityMat);
  macHdmiCav.position.set(LAPTOP_W / 2 + 0.005, 0.25, -2.45);
  macGroup.add(macHdmiCav);
  const macHdmiTongue = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.014, 0.026, 0.34)),
    portTongueMat
  );
  macHdmiTongue.position.set(LAPTOP_W / 2 + 0.013, 0.256, -2.45);
  macGroup.add(macHdmiTongue);

  addUsbCPort(macGroup, 1, 0.25, -1.65); // EXACT USB-C cable anchor!
  addSdSlot(macGroup, 1, 0.25, -0.75, 0.78, 0.072);

  // Left Side (x = -5.30): MagSafe 3 (z = -2.55), 2x Thunderbolt 4 (z = -1.80, -1.15), 3.5mm jack (z = -0.45)
  const magSafeRim = new THREE.Mesh(magSafeRimGeo, portRimMat);
  magSafeRim.position.set(-LAPTOP_W / 2 - 0.012, 0.25, -2.55);
  macGroup.add(magSafeRim);
  const magSafeCav = new THREE.Mesh(magSafeCavGeo, deepCavityMat);
  magSafeCav.position.set(-LAPTOP_W / 2 - 0.017, 0.25, -2.55);
  macGroup.add(magSafeCav);
  const magPinGeo = track(new THREE.BoxGeometry(0.012, 0.036, 0.032));
  for (let p = -2; p <= 2; p++) {
    const pin = new THREE.Mesh(magPinGeo, goldPinMat);
    pin.position.set(-LAPTOP_W / 2 - 0.014, 0.25, -2.55 + p * 0.095);
    macGroup.add(pin);
  }

  addUsbCPort(macGroup, -1, 0.25, -1.8);
  addUsbCPort(macGroup, -1, 0.25, -1.15);
  addHeadphoneJack(macGroup, -1, 0.25, -0.45);

  // Recessed Matte-Black Anodized Keyboard Well
  const macKbW = 8.26;
  const macKbD = 3.16;
  const macKbZ = -0.78;

  const macKbWellGeo = track(
    new THREE.ShapeGeometry(createRoundedRectShape(macKbW + 0.2, macKbD + 0.16, 0.12))
  );
  macKbWellGeo.rotateX(-Math.PI / 2);
  const macKbWell = new THREE.Mesh(macKbWellGeo, macAnodizedWellMat);
  macKbWell.position.set(0, LAPTOP_BASE_TOP_Y + 0.0015, macKbZ);
  macGroup.add(macKbWell);

  // Subtle warm-white under-key backlight diffuser bed
  const macBacklightBed = new THREE.Mesh(
    track(new THREE.PlaneGeometry(macKbW - 0.02, macKbD - 0.02)),
    macBacklightMat
  );
  macBacklightBed.rotation.x = -Math.PI / 2;
  macBacklightBed.position.set(0, LAPTOP_BASE_TOP_Y + 0.004, macKbZ);
  macGroup.add(macBacklightBed);

  // 3D Sculpted Individual MacBook Keycaps (InstancedMesh)
  const macKeys = buildMacKeycapLayout();
  const macKeyMesh = track(new THREE.InstancedMesh(unitKeycapGeo, macKeycapMat, macKeys.length));
  const macKeyHeight = 0.036;
  const macKeyCenterY = LAPTOP_BASE_TOP_Y + 0.004 + macKeyHeight * 0.5;
  let touchIdCenterX = 0;
  let touchIdCenterZ = 0;

  macKeys.forEach((k, idx) => {
    const cx = (k.nx + k.nw * 0.5 - 0.5) * macKbW;
    const cz = macKbZ + (k.ny + k.nh * 0.5 - 0.5) * macKbD;
    const kw = Math.max(0.05, k.nw * macKbW - 0.068);
    const kd = Math.max(0.05, k.nh * macKbD - 0.065);
    instDummy.position.set(cx, macKeyCenterY, cz);
    instDummy.rotation.set(0, 0, 0);
    instDummy.scale.set(kw, macKeyHeight, kd);
    instDummy.updateMatrix();
    macKeyMesh.setMatrixAt(idx, instDummy.matrix);
    if (k.isTouchId) {
      touchIdCenterX = cx;
      touchIdCenterZ = cz;
    }
  });
  macKeyMesh.instanceMatrix.needsUpdate = true;
  macKeyMesh.receiveShadow = true;
  macGroup.add(macKeyMesh);

  // Touch ID circular anodized sensor ring on top-right keycap
  const touchIdRing = new THREE.Mesh(
    track(new THREE.RingGeometry(0.105, 0.148, 24)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0x6b7280,
        roughness: 0.25,
        metalness: 0.9,
      })
    )
  );
  touchIdRing.rotation.x = -Math.PI / 2;
  touchIdRing.position.set(touchIdCenterX, LAPTOP_BASE_TOP_Y + 0.043, touchIdCenterZ);
  macGroup.add(touchIdRing);

  // Crisp backlit white MacBook keycap legend overlay aligned 1:1 over InstancedMesh keys
  const macLegendTex = track(
    createKeycapLegendTexture(macKeys, maxAnisotropy, 'rgba(241, 245, 249, 0.88)', '500')
  );
  const macLegendPlane = new THREE.Mesh(
    track(new THREE.PlaneGeometry(macKbW, macKbD)),
    track(
      new THREE.MeshBasicMaterial({
        map: macLegendTex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      })
    )
  );
  macLegendPlane.rotation.x = -Math.PI / 2;
  macLegendPlane.position.set(0, LAPTOP_BASE_TOP_Y + 0.042, macKbZ);
  macGroup.add(macLegendPlane);

  // Precision CNC micro-perforated aluminum speaker grilles flanking the keyboard
  const macSpeakerTex = track(
    createSpeakerGrilleTexture('#101319', '#c4cbd4', 14, 58, maxAnisotropy)
  );
  const macSpeakerMat = track(
    new THREE.MeshStandardMaterial({
      map: macSpeakerTex,
      roughness: 0.34,
      metalness: 0.72,
    })
  );
  const macGrilleGeo = track(new THREE.PlaneGeometry(0.76, macKbD + 0.12));
  const macGrilleL = new THREE.Mesh(macGrilleGeo, macSpeakerMat);
  macGrilleL.rotation.x = -Math.PI / 2;
  macGrilleL.position.set(-4.68, LAPTOP_BASE_TOP_Y + 0.002, macKbZ);
  const macGrilleR = new THREE.Mesh(macGrilleGeo, macSpeakerMat);
  macGrilleR.rotation.x = -Math.PI / 2;
  macGrilleR.position.set(4.68, LAPTOP_BASE_TOP_Y + 0.002, macKbZ);
  macGroup.add(macGrilleL, macGrilleR);

  // Centered Flush Force Touch Glass Trackpad + thin precision chamfer outline
  const macTpChamferGeo = track(
    new THREE.ShapeGeometry(createRoundedRectShape(4.18, 2.48, 0.14))
  );
  macTpChamferGeo.rotateX(-Math.PI / 2);
  const macTpChamfer = new THREE.Mesh(macTpChamferGeo, darkMetalMat);
  macTpChamfer.position.set(0, LAPTOP_BASE_TOP_Y + 0.0012, 2.22);
  macGroup.add(macTpChamfer);

  const macTpGeo = track(new THREE.ShapeGeometry(createRoundedRectShape(4.12, 2.42, 0.12)));
  macTpGeo.rotateX(-Math.PI / 2);
  const macTrackpad = new THREE.Mesh(macTpGeo, macTrackpadMat);
  macTrackpad.position.set(0, LAPTOP_BASE_TOP_Y + 0.0025, 2.22);
  macGroup.add(macTrackpad);

  // Recessed black clutch hinge trough & anodized hinge barrel (z = -3.55)
  const macHingeTrough = new THREE.Mesh(
    track(new THREE.BoxGeometry(8.5, 0.06, 0.34)),
    deepCavityMat
  );
  macHingeTrough.position.set(0, LAPTOP_BASE_TOP_Y - 0.02, -3.5);
  macGroup.add(macHingeTrough);

  const macHingeBarrel = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.13, 0.13, 7.6, 20)),
    darkMetalMat
  );
  macHingeBarrel.rotation.z = Math.PI / 2;
  macHingeBarrel.position.set(0, LAPTOP_BASE_TOP_Y, -3.55);
  macGroup.add(macHingeBarrel);

  // MacBook Pro 16" Ultra-Thin CNC Aluminum Display Lid (108° opening angle)
  const macLidPivot = new THREE.Group();
  macLidPivot.position.set(0, LAPTOP_BASE_TOP_Y, -3.55);
  macLidPivot.rotation.x = LAPTOP_LID_OPEN_ANGLE;

  const macLidShape = createRoundedRectShape(LAPTOP_W - 0.07, 6.88, 0.4);
  const macLidGeo = track(
    new THREE.ExtrudeGeometry(macLidShape, {
      depth: 0.08,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.035,
      bevelSegments: 3,
      curveSegments: 14,
    })
  );
  const macLidShell = new THREE.Mesh(macLidGeo, macAluMat);
  macLidShell.position.set(0, 3.52, -0.11); // Front face at z = 0, back face at z = -0.14
  macLidShell.castShadow = true;
  macLidPivot.add(macLidShell);

  // Matte-black display rubber perimeter gasket + glossy black glass bezel
  const macGasketGeo = track(new THREE.ShapeGeometry(createRoundedRectShape(10.5, 6.84, 0.36)));
  const macGasket = new THREE.Mesh(macGasketGeo, rubberMat);
  macGasket.position.set(0, 3.52, 0.002);
  macLidPivot.add(macGasket);

  const macBezelGeo = track(new THREE.ShapeGeometry(createRoundedRectShape(10.42, 6.76, 0.32)));
  const macBezel = new THREE.Mesh(macBezelGeo, bezelMat);
  macBezel.position.set(0, 3.52, 0.005);
  macLidPivot.add(macBezel);

  // Live 16:10 Liquid Retina XDR Screen (`macCanvas`)
  const macScreen = new THREE.Mesh(track(new THREE.PlaneGeometry(10.14, 6.3375)), liveScreenMat);
  macScreen.position.set(0, 3.55, 0.013);
  macScreen.userData.interactiveScreen = 'laptop';
  macLidPivot.add(macScreen);

  // Authentic macOS Camera Notch (flat top, rounded bottom corners dipping into screen)
  const notchShape = createAsymmetricRoundedRectShape(1.38, 0.25, 0, 0, 0.075, 0.075);
  const macCameraNotch = new THREE.Mesh(track(new THREE.ShapeGeometry(notchShape)), bezelMat);
  macCameraNotch.position.set(0, 6.6, 0.018);
  macLidPivot.add(macCameraNotch);

  // FaceTime HD dark optical lens + subtle green LED indicator dot inside notch
  const macCamLens = new THREE.Mesh(
    track(new THREE.CircleGeometry(0.044, 16)),
    track(
      new THREE.MeshPhysicalMaterial({
        color: 0x0b1220,
        roughness: 0.05,
        metalness: 0.4,
        clearcoat: 1.0,
      })
    )
  );
  macCamLens.position.set(0, 6.605, 0.022);
  macLidPivot.add(macCamLens);

  const macCamGlint = new THREE.Mesh(
    track(new THREE.CircleGeometry(0.018, 12)),
    track(
      new THREE.MeshBasicMaterial({
        color: 0x3b82f6,
        transparent: true,
        opacity: 0.45,
      })
    )
  );
  macCamGlint.position.set(-0.01, 6.612, 0.024);
  macLidPivot.add(macCamGlint);

  const macCamGreenLed = new THREE.Mesh(
    track(new THREE.CircleGeometry(0.017, 12)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0x22c55e,
        emissive: 0x22c55e,
        emissiveIntensity: 1.6,
        roughness: 0.2,
      })
    )
  );
  macCamGreenLed.position.set(0.15, 6.605, 0.023);
  macLidPivot.add(macCamGreenLed);

  // Subtle mirrored metallic geometric emblem centered on back of aluminum lid
  const mirrorEmblemMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x1e2430,
      roughness: 0.06,
      metalness: 0.98,
      clearcoat: 1.0,
    })
  );
  const emblemOuterShape = createRoundedRectShape(0.84, 0.84, 0.28);
  const macBackEmblem = new THREE.Mesh(
    track(new THREE.ShapeGeometry(emblemOuterShape)),
    mirrorEmblemMat
  );
  macBackEmblem.rotation.set(0, Math.PI, Math.PI / 4);
  macBackEmblem.position.set(0, 3.55, -0.144);
  macLidPivot.add(macBackEmblem);

  macGroup.add(macLidPivot);
  tagExhibit(macGroup, 'macbook-host');
  laptopAnchorGroup.add(macGroup);

  // =========================================================================
  // 3B. AUTHENTIC LATEST-GEN DELL XPS 14/16 (`dellGroup`, Windows / Linux)
  // =========================================================================
  const dellGroup = new THREE.Group();
  dellGroup.name = 'DellXPS14_16';
  dellGroup.visible = false;

  const dellPlatinumMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xcfd5de, // Iconic CNC Platinum Silver aluminum
      roughnessMap: aluRoughnessMap,
      roughness: 0.21,
      metalness: 0.9,
    })
  );
  const dellDiamondCutMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf1f5f9, // Bright diamond-cut chamfer highlights
      roughness: 0.1,
      metalness: 0.98,
    })
  );
  const dellKeycapMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x22262e, // Zero-lattice matte-slate oversized keycaps
      roughness: 0.46,
      metalness: 0.12,
    })
  );
  const dellBacklightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf0f8ff,
      emissive: 0xe0f2fe,
      emissiveIntensity: 0.62,
      roughness: 0.35,
    })
  );
  const dellHapticGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xd5dce6, // Seamless frosted Gorilla Glass palm rest (ZERO trackpad cutout!)
      roughness: 0.15,
      metalness: 0.2,
      clearcoat: 0.96,
      clearcoatRoughness: 0.12,
    })
  );
  const dellStatusLedMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x60a5fa,
      emissive: 0x60a5fa,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    })
  );

  // Two sleek horizontal Dell XPS rubber anti-slip bar feet underneath
  const dellFootBarGeo = track(new THREE.BoxGeometry(8.8, 0.036, 0.3));
  for (const fz of [-2.82, 2.82]) {
    const bar = new THREE.Mesh(dellFootBarGeo, rubberMat);
    bar.position.set(0, 0.074, fz);
    dellGroup.add(bar);
  }

  // CNC Platinum Silver Aluminum Chassis (exact outer W = 10.6, D = 7.4, H = 0.42, top at y = 0.49)
  const dellBaseShape = createRoundedRectShape(LAPTOP_W - 0.1, LAPTOP_D - 0.1, 0.34);
  const dellBaseGeo = track(
    new THREE.ExtrudeGeometry(dellBaseShape, {
      depth: 0.34,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.05,
      bevelSegments: 2, // Sharper diamond-cut CNC bevel profile
      curveSegments: 12,
    })
  );
  dellBaseGeo.rotateX(Math.PI / 2);
  const dellBaseBody = new THREE.Mesh(dellBaseGeo, dellPlatinumMat);
  dellBaseBody.position.set(0, 0.45, 0);
  dellBaseBody.castShadow = true;
  dellBaseBody.receiveShadow = true;
  dellGroup.add(dellBaseBody);

  // Crisp bright diamond-cut top perimeter chamfer highlight
  const dellChamferRingGeo = track(
    new THREE.ShapeGeometry(createRoundedRectRingShape(LAPTOP_W - 0.08, LAPTOP_D - 0.08, 0.34, 0.055))
  );
  dellChamferRingGeo.rotateX(-Math.PI / 2);
  const dellChamferRing = new THREE.Mesh(dellChamferRingGeo, dellDiamondCutMat);
  dellChamferRing.position.set(0, LAPTOP_BASE_TOP_Y + 0.0012, 0);
  dellGroup.add(dellChamferRing);

  // Subtle front-lip Dell XPS status indicator LED bar
  const dellStatusLed = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.46, 0.024, 0.022)),
    dellStatusLedMat
  );
  dellStatusLed.position.set(0, 0.28, LAPTOP_D / 2 + 0.002);
  dellGroup.add(dellStatusLed);

  // Authentic Dell XPS Side I/O Ports (y = 0.25)
  // Right Side (x = +5.30): Thunderbolt 4 USB-C at EXACT z = -1.65 + microSD + 3.5mm jack
  addUsbCPort(dellGroup, 1, 0.25, -1.65); // Matches MacBook & cable anchor to the millimeter!
  addSdSlot(dellGroup, 1, 0.25, -0.9, 0.38, 0.052); // microSD card slot
  addHeadphoneJack(dellGroup, 1, 0.25, -0.25);

  // Left Side (x = -5.30): Two Thunderbolt 4 USB-C ports
  addUsbCPort(dellGroup, -1, 0.25, -2.1);
  addUsbCPort(dellGroup, -1, 0.25, -1.3);

  // Flanking CNC Micro-Perforated Top-Firing Quad Speaker Grilles
  const dellSpeakerTex = track(
    createSpeakerGrilleTexture('#161a22', '#c8cfd9', 15, 64, maxAnisotropy)
  );
  const dellSpeakerMat = track(
    new THREE.MeshStandardMaterial({
      map: dellSpeakerTex,
      roughness: 0.3,
      metalness: 0.78,
    })
  );
  const dellGrilleGeo = track(new THREE.PlaneGeometry(0.8, 3.46));
  const dellGrilleL = new THREE.Mesh(dellGrilleGeo, dellSpeakerMat);
  dellGrilleL.rotation.x = -Math.PI / 2;
  dellGrilleL.position.set(-4.72, LAPTOP_BASE_TOP_Y + 0.0022, -0.82);
  const dellGrilleR = new THREE.Mesh(dellGrilleGeo, dellSpeakerMat);
  dellGrilleR.rotation.x = -Math.PI / 2;
  dellGrilleR.position.set(4.72, LAPTOP_BASE_TOP_Y + 0.0022, -0.82);
  dellGroup.add(dellGrilleL, dellGrilleR);

  // Signature Illuminated Capacitive Touch Function Row (flush glowing glass strip above keyboard!)
  const dellKbW = 8.44;
  const { map: touchBarMap, emissiveMap: touchBarEmissive } =
    createDellCapacitiveTouchBarTexture(maxAnisotropy);
  track(touchBarMap);
  track(touchBarEmissive);
  const dellTouchBarMat = track(
    new THREE.MeshStandardMaterial({
      map: touchBarMap,
      emissiveMap: touchBarEmissive,
      emissive: new THREE.Color(0xf0f8ff),
      emissiveIntensity: 1.25,
      roughness: 0.14,
      metalness: 0.22,
    })
  );
  const dellTouchBar = new THREE.Mesh(
    track(new THREE.PlaneGeometry(dellKbW, 0.38)),
    dellTouchBarMat
  );
  dellTouchBar.rotation.x = -Math.PI / 2;
  dellTouchBar.position.set(0, LAPTOP_BASE_TOP_Y + 0.003, -2.34);
  dellGroup.add(dellTouchBar);

  // Zero-Lattice Edge-to-Edge Oversized Square Keycaps (InstancedMesh)
  const dellKbD = 2.94;
  const dellKbZ = -0.6;

  const dellBacklightBed = new THREE.Mesh(
    track(new THREE.PlaneGeometry(dellKbW, dellKbD)),
    dellBacklightMat
  );
  dellBacklightBed.rotation.x = -Math.PI / 2;
  dellBacklightBed.position.set(0, LAPTOP_BASE_TOP_Y + 0.003, dellKbZ);
  dellGroup.add(dellBacklightBed);

  const dellKeys = buildDellKeycapLayout();
  const dellKeyMesh = track(new THREE.InstancedMesh(unitKeycapGeo, dellKeycapMat, dellKeys.length));
  const dellKeyHeight = 0.032;
  const dellKeyCenterY = LAPTOP_BASE_TOP_Y + 0.0035 + dellKeyHeight * 0.5;

  dellKeys.forEach((k, idx) => {
    const cx = (k.nx + k.nw * 0.5 - 0.5) * dellKbW;
    const cz = dellKbZ + (k.ny + k.nh * 0.5 - 0.5) * dellKbD;
    // Ultra-tight zero-lattice hairline gap (0.022) for oversized edge-to-edge XPS squares!
    const kw = Math.max(0.05, k.nw * dellKbW - 0.022);
    const kd = Math.max(0.05, k.nh * dellKbD - 0.022);
    instDummy.position.set(cx, dellKeyCenterY, cz);
    instDummy.rotation.set(0, 0, 0);
    instDummy.scale.set(kw, dellKeyHeight, kd);
    instDummy.updateMatrix();
    dellKeyMesh.setMatrixAt(idx, instDummy.matrix);
  });
  dellKeyMesh.instanceMatrix.needsUpdate = true;
  dellKeyMesh.receiveShadow = true;
  dellGroup.add(dellKeyMesh);

  // Crisp bright white Dell XPS keycap legend overlay
  const dellLegendTex = track(
    createKeycapLegendTexture(dellKeys, maxAnisotropy, 'rgba(248, 250, 252, 0.94)', '600')
  );
  const dellLegendPlane = new THREE.Mesh(
    track(new THREE.PlaneGeometry(dellKbW, dellKbD)),
    track(
      new THREE.MeshBasicMaterial({
        map: dellLegendTex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      })
    )
  );
  dellLegendPlane.rotation.x = -Math.PI / 2;
  dellLegendPlane.position.set(0, LAPTOP_BASE_TOP_Y + 0.037, dellKbZ);
  dellGroup.add(dellLegendPlane);

  // Iconic Seamless Edge-to-Edge Haptic Frosted Gorilla Glass Palm Rest (NO trackpad cutout!)
  const dellPalmShape = createAsymmetricRoundedRectShape(10.36, 2.58, 0.04, 0.04, 0.28, 0.28);
  const dellPalmGeo = track(new THREE.ShapeGeometry(dellPalmShape));
  dellPalmGeo.rotateX(-Math.PI / 2);
  const dellPalmRest = new THREE.Mesh(dellPalmGeo, dellHapticGlassMat);
  dellPalmRest.position.set(0, LAPTOP_BASE_TOP_Y + 0.0028, 2.28);
  dellGroup.add(dellPalmRest);

  // Minimalist twin rear dark hinge barrels (flush sleek Dell XPS silhouette)
  const dellHingeBar = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.11, 0.11, 6.9, 16)),
    darkMetalMat
  );
  dellHingeBar.rotation.z = Math.PI / 2;
  dellHingeBar.position.set(0, LAPTOP_BASE_TOP_Y - 0.01, -3.55);
  dellGroup.add(dellHingeBar);

  // Dell XPS 4-Sided InfinityEdge Display Lid (108° opening angle, NO camera notch!)
  const dellLidPivot = new THREE.Group();
  dellLidPivot.position.set(0, LAPTOP_BASE_TOP_Y, -3.55);
  dellLidPivot.rotation.x = LAPTOP_LID_OPEN_ANGLE;

  const dellLidShape = createRoundedRectShape(LAPTOP_W - 0.07, 6.88, 0.3);
  const dellLidGeo = track(
    new THREE.ExtrudeGeometry(dellLidShape, {
      depth: 0.075,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.035,
      bevelSegments: 2,
      curveSegments: 12,
    })
  );
  const dellLidShell = new THREE.Mesh(dellLidGeo, dellPlatinumMat);
  dellLidShell.position.set(0, 3.52, -0.105);
  dellLidShell.castShadow = true;
  dellLidPivot.add(dellLidShell);

  // Bright diamond-cut perimeter edge on lid
  const dellLidEdgeGeo = track(
    new THREE.ShapeGeometry(createRoundedRectRingShape(10.54, 6.9, 0.3, 0.045))
  );
  const dellLidEdge = new THREE.Mesh(dellLidEdgeGeo, dellDiamondCutMat);
  dellLidEdge.position.set(0, 3.52, 0.001);
  dellLidPivot.add(dellLidEdge);

  // Full edge-to-edge 4-sided InfinityEdge Gorilla Glass black bezel
  const dellBezelGeo = track(new THREE.ShapeGeometry(createRoundedRectShape(10.46, 6.82, 0.24)));
  const dellBezel = new THREE.Mesh(dellBezelGeo, bezelMat);
  dellBezel.position.set(0, 3.52, 0.004);
  dellLidPivot.add(dellBezel);

  // Live 16:10 InfinityEdge Screen (`macCanvas`) with razor-thin symmetrical borders on all 4 sides
  const dellScreen = new THREE.Mesh(track(new THREE.PlaneGeometry(10.22, 6.3875)), liveScreenMat);
  dellScreen.position.set(0, 3.55, 0.013);
  dellScreen.userData.interactiveScreen = 'laptop';
  dellLidPivot.add(dellScreen);

  // Tiny 2mm recessed webcam dot + Windows Hello IR pips tucked into ultra-thin top bezel (NO NOTCH!)
  const dellCamDot = new THREE.Mesh(
    track(new THREE.CircleGeometry(0.03, 14)),
    track(
      new THREE.MeshPhysicalMaterial({
        color: 0x0f172a,
        roughness: 0.06,
        metalness: 0.5,
        clearcoat: 1.0,
      })
    )
  );
  dellCamDot.position.set(0, 6.83, 0.016);
  dellLidPivot.add(dellCamDot);

  const dellIrDotGeo = track(new THREE.CircleGeometry(0.016, 10));
  const dellIrMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x334155,
    })
  );
  const dellIrL = new THREE.Mesh(dellIrDotGeo, dellIrMat);
  dellIrL.position.set(-0.14, 6.83, 0.016);
  const dellIrR = new THREE.Mesh(dellIrDotGeo, dellIrMat);
  dellIrR.position.set(0.14, 6.83, 0.016);
  dellLidPivot.add(dellIrL, dellIrR);

  // Subtle crisp `XPS` micro-badge centered on the bottom InfinityEdge glass chin
  const xpsChinTex = track(
    createWordmarkDecalTexture(
      'XPS',
      'rgba(203, 213, 225, 0.72)',
      256,
      64,
      '500 30px "Segoe UI", system-ui, sans-serif',
      28
    )
  );
  const xpsChinBadge = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.72, 0.18)),
    track(
      new THREE.MeshBasicMaterial({
        map: xpsChinTex,
        transparent: true,
        depthWrite: false,
      })
    )
  );
  xpsChinBadge.position.set(0, 0.23, 0.016);
  dellLidPivot.add(xpsChinBadge);

  // Centered chrome `DELL` precision wordmark decal on back of Platinum Silver lid
  const dellBackLogoTex = track(
    createWordmarkDecalTexture(
      'DELL',
      'rgba(241, 245, 249, 0.92)',
      512,
      160,
      '800 84px "Segoe UI", Arial, sans-serif',
      0,
      true
    )
  );
  const dellBackLogo = new THREE.Mesh(
    track(new THREE.PlaneGeometry(2.35, 0.74)),
    track(
      new THREE.MeshStandardMaterial({
        map: dellBackLogoTex,
        transparent: true,
        roughness: 0.12,
        metalness: 0.96,
        depthWrite: false,
      })
    )
  );
  dellBackLogo.rotation.y = Math.PI;
  dellBackLogo.position.set(0, 3.55, -0.14);
  dellLidPivot.add(dellBackLogo);

  dellGroup.add(dellLidPivot);
  tagExhibit(dellGroup, 'macbook-host');
  laptopAnchorGroup.add(dellGroup);

  group.add(laptopAnchorGroup);

  // =========================================================================
  // 4. SMARTPHONE ON ANODIZED MAGSAFE STAND (`web-mixer-island` at (-13.4, 0, 0.4))
  // =========================================================================
  const phoneStandGroup = new THREE.Group();
  phoneStandGroup.position.set(-13.4, 0, 0.4);
  phoneStandGroup.rotation.y = 0.34; // +19.5 deg inward on left side of desk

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
  phoneScreen.userData.interactiveScreen = 'phone';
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
  const targetDellLedColor = new THREE.Color();
  let boothsReveal = 0;
  let lidCloseFactor = 0;

  function update(
    dt: number,
    elapsed: number,
    snap: VirtualDeckSnapshot,
    mode: WorldMode,
    chapter: ChapterId,
    shouldCloseLid = false
  ): void {
    // 1. Live MacBook / Dell XPS & Smartphone screen canvas refreshes
    macTexture.needsUpdate = true;
    phoneTexture.needsUpdate = true;

    const lerpRate = 1 - Math.exp(-5.5 * dt);

    // 1b. Smoothly hinge the laptop lid open/closed for clear rear sightlines
    lidCloseFactor = THREE.MathUtils.lerp(
      lidCloseFactor,
      shouldCloseLid ? 1 : 0,
      1 - Math.exp(-4.6 * dt)
    );
    const lidAngle = THREE.MathUtils.lerp(
      LAPTOP_LID_OPEN_ANGLE,
      LAPTOP_LID_CLOSED_ANGLE,
      lidCloseFactor
    );
    macLidPivot.rotation.x = lidAngle;
    dellLidPivot.rotation.x = lidAngle;

    const brightness = THREE.MathUtils.clamp(
      1 - Math.max(0, (lidCloseFactor - 0.55) / 0.45) * 0.92,
      0.08,
      1
    );
    liveScreenMat.color.setRGB(brightness, brightness, brightness);

    const screenInteractive = lidCloseFactor > 0.35 ? null : 'laptop';
    macScreen.userData.interactiveScreen = screenInteractive;
    dellScreen.userData.interactiveScreen = screenInteractive;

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

    // 4. Switchable Photorealistic Laptop Model (Apple MacBook Pro 16" vs Dell XPS 14/16)
    const isMacOS = snap.hostPlatform === 'macOS';
    macGroup.visible = isMacOS;
    dellGroup.visible = !isMacOS;

    if (!isMacOS) {
      targetDellLedColor.setHex(snap.hostPlatform === 'Windows' ? 0x93c5fd : 0x34d399);
      dellStatusLedMat.color.lerp(targetDellLedColor, lerpRate);
      dellStatusLedMat.emissive.lerp(targetDellLedColor, lerpRate);
    }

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
