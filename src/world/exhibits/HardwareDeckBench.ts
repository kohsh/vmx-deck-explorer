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

type BoardSide = 'A' | 'B';
type HoleCol =
  | 'L+'
  | 'L-'
  | 'a'
  | 'b'
  | 'c'
  | 'd'
  | 'e'
  | 'f'
  | 'g'
  | 'h'
  | 'i'
  | 'j'
  | 'R+'
  | 'R-';

type NetId =
  | 'gnd'
  | '3v3'
  | 'mosi'
  | 'sck'
  | 'rst'
  | 'dc'
  | 'cs'
  | 'bl'
  | 'e1sw'
  | 'e1b'
  | 'e1a'
  | 'e2b'
  | 'e2a'
  | 'e2sw'
  | 'rx'
  | 'tx';

interface PacketPulse {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  t: number;
  direction: 1 | -1; // 1 = host-to-deck, -1 = deck-to-host
  speed: number;
}

interface BoardPhysicalLayout {
  leftCol: HoleCol;
  rightCol: HoleCol;
  rightTap: HoleCol;
  leftRows: number; // total header rows on left (1..leftRows)
  rightRowStart: number; // 1 for symmetric boards, 5 for Feather
  rightRowEnd: number;
  enc1Row0: number;
  enc2Row0: number;
  uartRow0: number | null;
  bridgeGndRow: number;
  bridge3v3Row: number;
  pcbHex: string;
  silkAccent: string;
  usbKind: 'usb-c' | 'micro-usb';
  chipStyle: 'stm32-qfn' | 'pico-qfn' | 'esp32p4-shield' | 'feather-mini';
  ledPos: { u: number; row: number; defaultColor: number };
  leftNets: Partial<Record<NetId, number>>;
  rightNets: Partial<Record<NetId, number>>;
  boardTitle: string;
  boardSub: string;
}

// Exact breadboard physical dimensions (benchGroup local coordinates)
// Top surface at y = 0.36; Desk mat top is y = 0.06.
const BB_WIDTH = 4.15;
const BB_DEPTH = 7.8;
const BB_BODY_H = 0.28;
const BB_PAD_H = 0.02;
const BB_BASE_Y = 0.06;
const BB_TOP_Y = BB_BASE_Y + BB_PAD_H + BB_BODY_H; // 0.36
const BB_SEAM = 0.06;
const BB_CENTER_X: Record<BoardSide, number> = {
  A: -(BB_WIDTH * 0.5 + BB_SEAM * 0.5), // -2.105
  B: +(BB_WIDTH * 0.5 + BB_SEAM * 0.5), // +2.105
};
const ROW1_Z = -3.45;
const ROW30_Z = 3.45;
const ROW_STEP = (ROW30_Z - ROW1_Z) / 29; // ~0.23793 (matches 2.54mm pitch!)

// Normalized horizontal UV coordinates matching generate_breadboard.py (452px board width)
const COL_U: Record<HoleCol, number> = {
  'L+': 26 / 452,
  'L-': 48 / 452,
  a: 94 / 452,
  b: 120 / 452,
  c: 146 / 452,
  d: 172 / 452,
  e: 198 / 452,
  f: 254 / 452,
  g: 280 / 452,
  h: 306 / 452,
  i: 332 / 452,
  j: 358 / 452,
  'R+': 404 / 452,
  'R-': 426 / 452,
};

const MAIN_COLS: HoleCol[] = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];
const RAIL_COLS: HoleCol[] = ['L+', 'L-', 'R+', 'R-'];

// Exact net colors straight from generate_wiring.py
const NET_COLORS: Record<NetId, number> = {
  gnd: 0x475569, // slate-charcoal (readable on ivory & dark mat)
  '3v3': 0xef4444, // red
  mosi: 0x84cc16, // lime
  sck: 0xf97316, // orange
  rst: 0xec4899, // pink
  dc: 0xa855f7, // purple
  cs: 0x38bdf8, // sky blue
  bl: 0xfacc15, // yellow
  e1sw: 0xe879f9, // magenta
  e1b: 0x2dd4bf, // teal
  e1a: 0x22c55e, // green
  e2b: 0xa78bfa, // violet
  e2a: 0x3b82f6, // blue
  e2sw: 0xfb923c, // orange
  rx: 0x06b6d4, // cyan
  tx: 0xfbbf24, // amber
};

const LCD_ROWS: Record<'gnd' | '3v3' | 'sck' | 'mosi' | 'rst' | 'dc' | 'cs' | 'bl', number> = {
  gnd: 4,
  '3v3': 5,
  sck: 6,
  mosi: 7,
  rst: 8,
  dc: 9,
  cs: 10,
  bl: 11,
};

const LCD_SIGNAL_NETS: ('mosi' | 'sck' | 'rst' | 'dc' | 'cs' | 'bl')[] = [
  'mosi',
  'sck',
  'rst',
  'dc',
  'cs',
  'bl',
];

// Per-board verified physical layouts from generate_breadboard.py & generate_wiring.py
const BOARD_LAYOUTS: Record<BoardId, BoardPhysicalLayout> = {
  stm32f411ce_blackpill: {
    leftCol: 'b',
    rightCol: 'f',
    rightTap: 'g',
    leftRows: 20,
    rightRowStart: 1,
    rightRowEnd: 20,
    enc1Row0: 23,
    enc2Row0: 23,
    uartRow0: 27,
    bridgeGndRow: 18,
    bridge3v3Row: 19,
    pcbHex: '#141821',
    silkAccent: '#38bdf8',
    usbKind: 'usb-c',
    chipStyle: 'stm32-qfn',
    ledPos: { u: 0.72, row: 18.5, defaultColor: 0x38bdf8 },
    leftNets: {
      tx: 6,
      rx: 7,
      e2sw: 11,
      e2a: 12,
      e2b: 13,
      e1a: 14,
      e1b: 15,
      e1sw: 16,
    },
    rightNets: {
      gnd: 2,
      '3v3': 3,
      mosi: 8,
      sck: 10,
      rst: 11,
      dc: 12,
      cs: 13,
      bl: 14,
    },
    boardTitle: 'BLACK PILL',
    boardSub: 'STM32F411CE',
  },
  stm32g474ce_weact: {
    leftCol: 'b',
    rightCol: 'f',
    rightTap: 'g',
    leftRows: 24,
    rightRowStart: 1,
    rightRowEnd: 24,
    enc1Row0: 25,
    enc2Row0: 25,
    uartRow0: 27,
    bridgeGndRow: 21,
    bridge3v3Row: 22,
    pcbHex: '#182032',
    silkAccent: '#818cf8',
    usbKind: 'usb-c',
    chipStyle: 'stm32-qfn',
    ledPos: { u: 0.3, row: 9, defaultColor: 0x38bdf8 },
    leftNets: {
      tx: 11,
      rx: 12,
      e2sw: 18,
      e2a: 19,
      e2b: 20,
      e1a: 21,
      e1b: 22,
      e1sw: 23,
    },
    rightNets: {
      gnd: 1,
      '3v3': 3,
      mosi: 12,
      sck: 14,
      rst: 15,
      dc: 16,
      cs: 17,
      bl: 18,
    },
    boardTitle: 'WeAct G474',
    boardSub: 'STM32G474CE',
  },
  rp2350_pico2_arm: {
    leftCol: 'b',
    rightCol: 'g',
    rightTap: 'h',
    leftRows: 20,
    rightRowStart: 1,
    rightRowEnd: 20,
    enc1Row0: 23,
    enc2Row0: 23,
    uartRow0: 28,
    bridgeGndRow: 18,
    bridge3v3Row: 19,
    pcbHex: '#166534',
    silkAccent: '#4ade80',
    usbKind: 'micro-usb',
    chipStyle: 'pico-qfn',
    ledPos: { u: 0.28, row: 3.2, defaultColor: 0x22c55e },
    leftNets: {
      tx: 1,
      rx: 2,
      e2sw: 14,
      e2a: 15,
      e2b: 16,
      e1a: 17,
      e1b: 19,
      e1sw: 20,
    },
    rightNets: {
      gnd: 3,
      '3v3': 5,
      mosi: 9,
      sck: 10,
      rst: 14,
      dc: 15,
      cs: 16,
      bl: 17,
    },
    boardTitle: 'PICO 2',
    boardSub: 'RP2350 ARM',
  },
  rp2350_pico2_riscv: {
    leftCol: 'b',
    rightCol: 'g',
    rightTap: 'h',
    leftRows: 20,
    rightRowStart: 1,
    rightRowEnd: 20,
    enc1Row0: 23,
    enc2Row0: 23,
    uartRow0: 28,
    bridgeGndRow: 18,
    bridge3v3Row: 19,
    pcbHex: '#156a38',
    silkAccent: '#2dd4bf',
    usbKind: 'micro-usb',
    chipStyle: 'pico-qfn',
    ledPos: { u: 0.28, row: 3.2, defaultColor: 0x22c55e },
    leftNets: {
      tx: 1,
      rx: 2,
      e2sw: 14,
      e2a: 15,
      e2b: 16,
      e1a: 17,
      e1b: 19,
      e1sw: 20,
    },
    rightNets: {
      gnd: 3,
      '3v3': 5,
      mosi: 9,
      sck: 10,
      rst: 14,
      dc: 15,
      cs: 16,
      bl: 17,
    },
    boardTitle: 'PICO 2',
    boardSub: 'RP2350 RV32',
  },
  esp32p4_pico: {
    leftCol: 'b',
    rightCol: 'g',
    rightTap: 'h',
    leftRows: 20,
    rightRowStart: 1,
    rightRowEnd: 20,
    enc1Row0: 23,
    enc2Row0: 23,
    uartRow0: null,
    bridgeGndRow: 18,
    bridge3v3Row: 19,
    pcbHex: '#1e1b4b',
    silkAccent: '#c084fc',
    usbKind: 'usb-c',
    chipStyle: 'esp32p4-shield',
    ledPos: { u: 0.28, row: 2.5, defaultColor: 0x38bdf8 },
    leftNets: {
      e2sw: 4,
      e2a: 5,
      e2b: 6,
      e1a: 7,
      e1b: 9,
      e1sw: 10,
    },
    rightNets: {
      gnd: 3,
      '3v3': 5,
      sck: 6,
      mosi: 7,
      rst: 9,
      dc: 10,
      cs: 12,
      bl: 14,
    },
    boardTitle: 'ESP32-P4',
    boardSub: 'WAVESHARE',
  },
  esp32s3_feather: {
    leftCol: 'b',
    rightCol: 'h',
    rightTap: 'i',
    leftRows: 16,
    rightRowStart: 5,
    rightRowEnd: 16,
    enc1Row0: 23,
    enc2Row0: 23,
    uartRow0: 28,
    bridgeGndRow: 18,
    bridge3v3Row: 19,
    pcbHex: '#18181b',
    silkAccent: '#f472b6',
    usbKind: 'usb-c',
    chipStyle: 'feather-mini',
    ledPos: { u: 0.72, row: 8, defaultColor: 0xef4444 },
    leftNets: {
      '3v3': 2,
      gnd: 4,
      e2sw: 5,
      e2a: 6,
      e2b: 7,
      e1a: 8,
      e1b: 9,
      e1sw: 10,
      rx: 14,
      tx: 15,
    },
    rightNets: {
      sck: 9,
      mosi: 10,
      rst: 11,
      dc: 12,
      cs: 13,
      bl: 14,
    },
    boardTitle: 'FEATHER S3',
    boardSub: 'ADAFRUIT',
  },
};

function rowToZ(row: number): number {
  return ROW1_Z + (row - 1) * ROW_STEP;
}

function rowToV(row: number): number {
  return (rowToZ(row) + BB_DEPTH * 0.5) / BB_DEPTH;
}

function colToX(board: BoardSide, col: HoleCol): number {
  return BB_CENTER_X[board] + (COL_U[col] - 0.5) * BB_WIDTH;
}

function holePos(board: BoardSide, col: HoleCol, row: number, yOffset = 0): THREE.Vector3 {
  return new THREE.Vector3(colToX(board, col), BB_TOP_Y + yOffset, rowToZ(row));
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

function tagWheelEncoder(root: THREE.Object3D, encoder: 'k1' | 'k2'): void {
  root.userData.wheelEncoder = encoder;
  root.traverse((child) => {
    child.userData.wheelEncoder = encoder;
  });
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 28, 128, 128, 124);
  grad.addColorStop(0, 'rgba(3, 5, 10, 0.72)');
  grad.addColorStop(0.62, 'rgba(3, 5, 10, 0.36)');
  grad.addColorStop(1, 'rgba(3, 5, 10, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * High-DPI 1024x1024 400-tie-point (30-row) ivory-white ABS solderless breadboard texture.
 * Exact UV alignment with `holePos(board, col, row)`!
 */
function createBreadboardTopTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const S = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;

  // Realistic warm ivory-white matte ABS plastic
  ctx.fillStyle = '#e8e6df';
  ctx.fillRect(0, 0, S, S);

  // Subtle molded ABS micro-sheen gradient
  const plasticGrad = ctx.createLinearGradient(0, 0, S, S);
  plasticGrad.addColorStop(0, 'rgba(255, 253, 248, 0.24)');
  plasticGrad.addColorStop(0.5, 'rgba(232, 230, 223, 0)');
  plasticGrad.addColorStop(1, 'rgba(180, 176, 165, 0.16)');
  ctx.fillStyle = plasticGrad;
  ctx.fillRect(0, 0, S, S);

  // Outer chamfered rim bevel
  ctx.strokeStyle = '#d4d0c5';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, S - 10, S - 10);
  ctx.strokeStyle = '#f4f2ec';
  ctx.lineWidth = 3;
  ctx.strokeRect(11, 11, S - 22, S - 22);

  // Snap-off power rail groove lines (left & right power strips)
  const leftSeamX = Math.round((66 / 452) * S);
  const rightSeamX = Math.round(((452 - 66) / 452) * S);
  for (const sx of [leftSeamX, rightSeamX]) {
    ctx.fillStyle = '#c8c4b8';
    ctx.fillRect(sx - 2, 10, 4, S - 20);
    ctx.fillStyle = '#f6f4ee';
    ctx.fillRect(sx + 2, 10, 2, S - 20);
  }

  // Center recessed DIP trough channel
  const troughX0 = Math.round((214 / 452) * S);
  const troughW = Math.round((24 / 452) * S);
  const tGrad = ctx.createLinearGradient(troughX0, 0, troughX0 + troughW, 0);
  tGrad.addColorStop(0, '#c2beb2');
  tGrad.addColorStop(0.18, '#d9d6cc');
  tGrad.addColorStop(0.82, '#dfdcd2');
  tGrad.addColorStop(1, '#f3f1ea');
  ctx.fillStyle = tGrad;
  ctx.fillRect(troughX0, 16, troughW, S - 32);
  ctx.strokeStyle = '#b8b3a6';
  ctx.lineWidth = 2;
  ctx.strokeRect(troughX0, 16, troughW, S - 32);

  // Red (+) and Blue (-) power rail stripes
  const yStart = Math.round(rowToV(1) * S) - 18;
  const yEnd = Math.round(rowToV(30) * S) + 18;
  const railStripes: { u: number; color: string; sym: string; symU: number }[] = [
    { u: 14 / 452, color: '#dc2626', sym: '+', symU: COL_U['L+'] },
    { u: 60 / 452, color: '#2563eb', sym: '−', symU: COL_U['L-'] },
    { u: 392 / 452, color: '#dc2626', sym: '+', symU: COL_U['R+'] },
    { u: 438 / 452, color: '#2563eb', sym: '−', symU: COL_U['R-'] },
  ];
  for (const rs of railStripes) {
    const lx = rs.u * S;
    ctx.strokeStyle = rs.color;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(lx, yStart);
    ctx.lineTo(lx, yEnd);
    ctx.stroke();

    ctx.fillStyle = rs.color;
    ctx.font = 'bold 24px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(rs.sym, rs.symU * S, 27);
    ctx.fillText(rs.sym, rs.symU * S, S - 24);
  }

  // Subtle 5-hole power rail grouping brackets/dividers
  ctx.strokeStyle = 'rgba(130, 126, 114, 0.42)';
  ctx.lineWidth = 2;
  for (const rDiv of [5, 10, 15, 20, 25]) {
    const yMid = ((rowToV(rDiv) + rowToV(rDiv + 1)) * 0.5) * S;
    ctx.beginPath();
    ctx.moveTo((18 / 452) * S, yMid);
    ctx.lineTo((56 / 452) * S, yMid);
    ctx.moveTo((396 / 452) * S, yMid);
    ctx.lineTo((434 / 452) * S, yMid);
    ctx.stroke();
  }

  // Molded column letters (a..e | f..j) top & bottom
  ctx.fillStyle = '#52525b';
  ctx.font = 'bold 21px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const col of MAIN_COLS) {
    const cx = COL_U[col] * S;
    ctx.fillText(col, cx, 29);
    ctx.fillText(col, cx, S - 26);
  }

  // Helper to draw a realistic chamfered rectangular tie-point hole
  const drawHole = (cx: number, cy: number, halfW: number, halfH: number) => {
    // Outer molded chamfer bevel
    ctx.fillStyle = '#c4bfb2';
    ctx.fillRect(cx - halfW - 3, cy - halfH - 3, (halfW + 3) * 2, (halfH + 3) * 2);
    // Light bottom-right bevel highlight
    ctx.fillStyle = '#f5f3ec';
    ctx.fillRect(cx - halfW - 1, cy - halfH - 1, (halfW + 2) * 2, (halfH + 2) * 2);
    // Deep recessed square hole
    ctx.fillStyle = '#181a1f';
    ctx.fillRect(cx - halfW, cy - halfH, halfW * 2, halfH * 2);
    // Subtle metallic spring-clip glint inside
    ctx.fillStyle = '#475569';
    ctx.fillRect(cx - halfW * 0.45, cy - halfH + 1.5, halfW * 0.9, 2.2);
  };

  // Row numbers + 30 rows x (10 main + 4 power rail) chamfered holes
  for (let row = 1; row <= 30; row++) {
    const cy = rowToV(row) * S;

    if (row === 1 || row % 5 === 0) {
      ctx.fillStyle = '#4b5563';
      ctx.font = 'bold 17px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(row), (76 / 452) * S, cy + 1);
      ctx.fillText(String(row), (376 / 452) * S, cy + 1);
    } else {
      // Subtle molded tick dot
      ctx.fillStyle = '#a8a29e';
      ctx.fillRect((75 / 452) * S - 2, cy - 1, 4, 2);
      ctx.fillRect((377 / 452) * S - 2, cy - 1, 4, 2);
    }

    for (const col of MAIN_COLS) {
      drawHole(COL_U[col] * S, cy, 7.5, 6.2);
    }
    for (const rail of RAIL_COLS) {
      drawHole(COL_U[rail] * S, cy, 6.8, 5.8);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Crisp realistic silkscreen PCB top texture for each of the 6 supported MCU boards.
 */
function createMcuPcbTexture(
  boardId: BoardId,
  layout: BoardPhysicalLayout,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const W = 512;
  const H = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const spec = BOARD_MAP[boardId];

  // Solder mask base
  ctx.fillStyle = layout.pcbHex;
  ctx.fillRect(0, 0, W, H);

  // Subtle copper traces beneath solder mask
  ctx.strokeStyle =
    layout.chipStyle === 'pico-qfn'
      ? 'rgba(74, 222, 128, 0.14)'
      : 'rgba(148, 163, 184, 0.11)';
  ctx.lineWidth = 4;
  for (let i = 0; i < 14; i++) {
    const y = 130 + i * 56;
    ctx.beginPath();
    ctx.moveTo(46, y);
    ctx.lineTo(155, y);
    ctx.lineTo(220, y - 24);
    ctx.moveTo(W - 46, y + 18);
    ctx.lineTo(W - 155, y + 18);
    ctx.lineTo(W - 220, y - 6);
    ctx.stroke();
  }

  // Outer silkscreen border
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.25)';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, W - 20, H - 20);

  // Gold ENIG plated through-hole header pads along left & right edges
  const padStepL = (H - 110) / Math.max(1, layout.leftRows - 1);
  for (let r = 1; r <= layout.leftRows; r++) {
    const py = 55 + (r - 1) * padStepL;
    // Castellated edge notches for Raspberry Pi Pico 2
    if (layout.chipStyle === 'pico-qfn') {
      ctx.fillStyle = '#d4a34a';
      ctx.beginPath();
      ctx.arc(4, py, 10, -Math.PI / 2, Math.PI / 2);
      ctx.fill();
    }
    ctx.fillStyle = '#d4a34a';
    ctx.beginPath();
    ctx.arc(36, py, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0b0e14';
    ctx.beginPath();
    ctx.arc(36, py, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let r = layout.rightRowStart; r <= layout.rightRowEnd; r++) {
    const py = 55 + (r - 1) * padStepL;
    if (layout.chipStyle === 'pico-qfn') {
      ctx.fillStyle = '#d4a34a';
      ctx.beginPath();
      ctx.arc(W - 4, py, 10, Math.PI / 2, (Math.PI * 3) / 2);
      ctx.fill();
    }
    ctx.fillStyle = '#d4a34a';
    ctx.beginPath();
    ctx.arc(W - 36, py, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0b0e14';
    ctx.beginPath();
    ctx.arc(W - 36, py, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Feather 4 gold mounting holes
  if (layout.chipStyle === 'feather-mini') {
    for (const [mx, my] of [
      [62, 52],
      [W - 62, 52],
      [62, H - 52],
      [W - 62, H - 52],
    ]) {
      ctx.fillStyle = '#d4a34a';
      ctx.beginPath();
      ctx.arc(mx, my, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#111318';
      ctx.beginPath();
      ctx.arc(mx, my, 13, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Crisp silkscreen board title & MCU specs near bottom half
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 34px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(layout.boardTitle, W * 0.5, H * 0.72);

  ctx.fillStyle = layout.silkAccent;
  ctx.font = 'bold 24px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(layout.boardSub, W * 0.5, H * 0.768);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '20px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(`${spec.clockMHz} MHz · ${spec.isa.split(' ')[0]}`, W * 0.5, H * 0.812);

  // Subtle USB / SWD silkscreen cues
  ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
  ctx.font = 'bold 18px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(layout.usbKind === 'micro-usb' ? 'MICRO-USB' : 'USB-C', W * 0.5, 118);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Crisp GMT020-02 2.0" ST7789VW breakout PCB silkscreen texture.
 */
function createLcdBreakoutPcbTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const W = 512;
  const H = 384;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Dark navy/blue GMT020-02 breakout PCB
  ctx.fillStyle = '#102038';
  ctx.fillRect(0, 0, W, H);

  // Subtle border silkscreen
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 3;
  ctx.strokeRect(8, 8, W - 16, H - 16);

  // 4 corner gold-ring mounting holes
  for (const [mx, my] of [
    [24, 24],
    [W - 24, 24],
    [24, H - 24],
    [W - 24, H - 24],
  ]) {
    ctx.fillStyle = '#d4a34a';
    ctx.beginPath();
    ctx.arc(mx, my, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#09111f';
    ctx.beginPath();
    ctx.arc(mx, my, 7.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Right-side 8-pin header gold pads + silkscreen labels (GND..BL)
  const pinNames = ['GND', 'VCC', 'SCL', 'SDA', 'RST', 'DC', 'CS', 'BL'];
  ctx.font = 'bold 15px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 8; i++) {
    const py = 58 + i * 38;
    ctx.fillStyle = '#d4a34a';
    ctx.beginPath();
    ctx.arc(W - 26, py, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0b0f17';
    ctx.beginPath();
    ctx.arc(W - 26, py, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(pinNames[i], W - 40, py + 1);
  }

  // Bottom silkscreen title
  ctx.fillStyle = '#93c5fd';
  ctx.font = 'bold 14px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('GMT020-02 · 2.0" IPS ST7789VW · 320x240', W * 0.45, H - 14);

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

  ctx.fillStyle = '#252b36';
  ctx.fillRect(0, 0, 512, 128);

  // Fine machined knurled black/silver aluminum ridges
  for (let x = 0; x < 512; x += 8) {
    ctx.fillStyle = '#6b7280';
    ctx.fillRect(x, 0, 2.5, 128);
    ctx.fillStyle = '#11151d';
    ctx.fillRect(x + 4, 0, 2.5, 128);
  }

  const vGrad = ctx.createLinearGradient(0, 0, 0, 128);
  vGrad.addColorStop(0, 'rgba(255,255,255,0.22)');
  vGrad.addColorStop(0.5, 'rgba(0,0,0,0)');
  vGrad.addColorStop(1, 'rgba(0,0,0,0.34)');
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

  // Dark graphite nylon woven braid
  ctx.fillStyle = '#141820';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#2c3442';
  ctx.lineWidth = 7;
  for (let i = -256; i < 512; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 256, 256);
    ctx.stroke();
  }
  ctx.strokeStyle = '#202632';
  ctx.lineWidth = 6;
  for (let i = -256; i < 512; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i + 256, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(36, 2);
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

  // Shared PBR Materials
  const rubberMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0f1218,
      roughness: 0.92,
      metalness: 0.04,
    })
  );
  const absSideMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xdfdCD3,
      roughness: 0.44,
      metalness: 0.03,
    })
  );
  const goldPinMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd9ab4c,
      roughness: 0.22,
      metalness: 0.92,
    })
  );
  const silverMetalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd5dce6,
      roughness: 0.22,
      metalness: 0.92,
    })
  );
  const darkHeaderMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x15181f,
      roughness: 0.56,
      metalness: 0.08,
    })
  );
  const icSiliconMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x11151d,
      roughness: 0.34,
      metalness: 0.32,
    })
  );
  const whitePlasticMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.4,
      metalness: 0.04,
    })
  );
  const dupontBootMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x14171f,
      roughness: 0.36,
      metalness: 0.14,
    })
  );
  const tinnedLeadMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.24,
      metalness: 0.9,
    })
  );

  // Net-colored PVC wire insulation materials (shared across all wire harnesses)
  const netMaterials = {} as Record<NetId, THREE.MeshStandardMaterial>;
  (Object.keys(NET_COLORS) as NetId[]).forEach((net) => {
    netMaterials[net] = track(
      new THREE.MeshStandardMaterial({
        color: NET_COLORS[net],
        roughness: 0.42,
        metalness: 0.08,
      })
    );
  });

  // Shared micro-geometries for header pins, Dupont boots, and solid-core wire necks
  const dupontBootGeo = track(new THREE.BoxGeometry(0.088, 0.24, 0.088));
  const pinLeadGeo = track(new THREE.CylinderGeometry(0.02, 0.02, 0.09, 6));
  const headerPinGeo = track(new THREE.BoxGeometry(0.036, 0.32, 0.036));

  // =========================================================================
  // 1. DUAL 30-ROW (400 TIE-POINT) SIDE-BY-SIDE BREADBOARDS (`hardware-deck`)
  //    Centered at (5.8, 0, -3.2), gently angled rotation.y = -0.10
  // =========================================================================
  const deckGroup = new THREE.Group();
  deckGroup.name = 'HardwareDeckBench';
  deckGroup.position.set(5.8, 0, -3.2);
  deckGroup.rotation.y = -0.1;

  // Soft contact shadow directly on the charcoal desk mat
  const contactShadowTex = track(createContactShadowTexture());
  const deckShadow = new THREE.Mesh(
    track(new THREE.PlaneGeometry(11.4, 9.8)),
    track(
      new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
      })
    )
  );
  deckShadow.rotation.x = -Math.PI / 2;
  deckShadow.position.set(-0.2, BB_BASE_Y + 0.004, 0.15);
  deckGroup.add(deckShadow);

  // High-DPI breadboard top surface texture
  const bbTopTex = track(createBreadboardTopTexture(maxAnisotropy));
  const bbTopMat = track(
    new THREE.MeshStandardMaterial({
      map: bbTopTex,
      roughness: 0.48,
      metalness: 0.04,
    })
  );
  const bbMaterials = [
    absSideMat,
    absSideMat,
    bbTopMat,
    rubberMat,
    absSideMat,
    absSideMat,
  ];
  const bbGeo = track(new THREE.BoxGeometry(BB_WIDTH, BB_BODY_H, BB_DEPTH));
  const bbPadGeo = track(new THREE.BoxGeometry(BB_WIDTH - 0.06, BB_PAD_H, BB_DEPTH - 0.06));
  const dovetailGeo = track(new THREE.BoxGeometry(0.14, 0.22, 0.26));

  for (const side of ['A', 'B'] as BoardSide[]) {
    const cx = BB_CENTER_X[side];

    // Subtle dark rubber foam backing pad (y = 0.06..0.08)
    const pad = new THREE.Mesh(bbPadGeo, rubberMat);
    pad.position.set(cx, BB_BASE_Y + BB_PAD_H * 0.5, 0);
    deckGroup.add(pad);

    // Ivory-white matte ABS 400-tie-point breadboard slab (y = 0.08..0.36)
    const bbMesh = new THREE.Mesh(bbGeo, bbMaterials);
    bbMesh.position.set(cx, BB_BASE_Y + BB_PAD_H + BB_BODY_H * 0.5, 0);
    bbMesh.castShadow = true;
    bbMesh.receiveShadow = true;
    deckGroup.add(bbMesh);
  }

  // Realistic interlocking ABS side dovetail tabs joining Breadboard A & B + outer snap lugs
  for (const dz of [-2.4, 0, 2.4]) {
    // Seam interlocking bridge tabs between A & B
    const seamTab = new THREE.Mesh(dovetailGeo, absSideMat);
    seamTab.position.set(0, BB_BASE_Y + BB_PAD_H + BB_BODY_H * 0.48, dz);
    deckGroup.add(seamTab);

    // Outer right edge dovetail tabs on Board B
    const outerTab = new THREE.Mesh(dovetailGeo, absSideMat);
    outerTab.position.set(
      BB_CENTER_X.B + BB_WIDTH * 0.5 + 0.04,
      BB_BASE_Y + BB_PAD_H + BB_BODY_H * 0.45,
      dz
    );
    deckGroup.add(outerTab);
  }

  // =========================================================================
  // 2. GMT020-02 2.0" IPS TFT DISPLAY (`ST7789VW`) ON BREADBOARD B (`B:j4..j11`)
  // =========================================================================
  const lcdPcbTex = track(createLcdBreakoutPcbTexture(maxAnisotropy));
  const lcdPcbTopMat = track(
    new THREE.MeshStandardMaterial({
      map: lcdPcbTex,
      roughness: 0.36,
      metalness: 0.28,
    })
  );
  const lcdPcbEdgeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0e1d33,
      roughness: 0.44,
      metalness: 0.22,
    })
  );

  // Black 8-pin female/male header block seated on Breadboard B column j, rows 4..11
  const lcdPinCenterZ = (rowToZ(4) + rowToZ(11)) * 0.5;
  const lcdPinSpanZ = rowToZ(11) - rowToZ(4) + 0.22;
  const lcdHeaderShroud = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.14, 0.22, lcdPinSpanZ)),
    darkHeaderMat
  );
  lcdHeaderShroud.position.set(colToX('B', 'j'), BB_TOP_Y + 0.11, lcdPinCenterZ);
  deckGroup.add(lcdHeaderShroud);

  // Tilted GMT020-02 module anchored cleanly over B:a..j, rows 3..14
  const tftGroup = new THREE.Group();
  tftGroup.name = 'GMT020DisplayGroup';
  const lcdCenterX = (colToX('B', 'a') + colToX('B', 'j')) * 0.5 - 0.04;
  const lcdCenterZ = (rowToZ(3) + rowToZ(14)) * 0.5;
  const LCD_TILT_RAD = 0.34; // ~19.5 deg ergonomic pitch toward front viewer
  tftGroup.position.set(lcdCenterX, BB_TOP_Y + 0.58, lcdCenterZ);
  tftGroup.rotation.x = -Math.PI / 2 + LCD_TILT_RAD;

  const LCD_PCB_W = 3.46;
  const LCD_PCB_H = 2.6;
  const lcdPcbMesh = new THREE.Mesh(
    track(new THREE.BoxGeometry(LCD_PCB_W, LCD_PCB_H, 0.09)),
    [
      lcdPcbEdgeMat,
      lcdPcbEdgeMat,
      lcdPcbEdgeMat,
      lcdPcbEdgeMat,
      lcdPcbTopMat,
      lcdPcbEdgeMat,
    ]
  );
  lcdPcbMesh.castShadow = true;
  lcdPcbMesh.receiveShadow = true;
  tftGroup.add(lcdPcbMesh);

  // Glossy black display bezel (shifted slightly left so right-edge 8-pin silkscreen is visible!)
  const tftBezel = new THREE.Mesh(
    track(new THREE.BoxGeometry(2.92, 2.26, 0.09)),
    track(
      new THREE.MeshPhysicalMaterial({
        color: 0x070a10,
        roughness: 0.08,
        metalness: 0.14,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
      })
    )
  );
  tftBezel.position.set(-0.14, 0.04, 0.085);
  tftBezel.castShadow = true;
  tftGroup.add(tftBezel);

  // Golden FPC polyimide flex ribbon peeking cleanly from the left edge of the glass panel
  const fpcMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xc97b1e,
      roughness: 0.34,
      metalness: 0.62,
    })
  );
  const fpcRibbon = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.24, 1.32, 0.035)),
    fpcMat
  );
  fpcRibbon.position.set(-1.66, 0.04, 0.055);
  tftGroup.add(fpcRibbon);

  // Exact 4:3 (320x240) live CanvasTexture(tftCanvas)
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
    track(new THREE.PlaneGeometry(2.72, 2.04)),
    tftScreenMat
  );
  tftScreen.position.set(-0.14, 0.04, 0.135);
  tftGroup.add(tftScreen);

  // Subtle glossy IPS glass specular highlight layer
  const tftGlass = new THREE.Mesh(
    track(new THREE.PlaneGeometry(2.74, 2.06)),
    track(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.05,
        metalness: 0.0,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.05,
        depthWrite: false,
      })
    )
  );
  tftGlass.position.set(-0.14, 0.04, 0.141);
  tftGroup.add(tftGlass);

  deckGroup.add(tftGroup);

  // Connect all 8 real gold square header pins straight from Breadboard B:j4..j11 into the tilted LCD PCB pads!
  tftGroup.updateMatrix();
  const pinDirTmp = new THREE.Vector3();
  const upAxis = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < 8; i++) {
    const row = 4 + i;
    const basePt = holePos('B', 'j', row, -0.02);
    // Corresponding pad on right edge of tilted LCD PCB
    const localPadY = 0.86 - i * (1.72 / 7);
    const topPt = new THREE.Vector3(LCD_PCB_W * 0.5 - 0.17, localPadY, -0.02).applyMatrix4(
      tftGroup.matrix
    );
    pinDirTmp.subVectors(topPt, basePt);
    const pinLen = pinDirTmp.length();
    const pinMesh = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.036, pinLen, 0.036)),
      goldPinMat
    );
    pinMesh.position.copy(basePt).addScaledVector(pinDirTmp, 0.5);
    pinMesh.quaternion.setFromUnitVectors(upAxis, pinDirTmp.clone().normalize());
    deckGroup.add(pinMesh);
  }

  // Subtle rear-left nylon support spacer resting on B:a3 so the tilted LCD sits solidly
  const lcdSupportStart = holePos('B', 'a', 4, 0);
  const lcdSupportEnd = new THREE.Vector3(-LCD_PCB_W * 0.5 + 0.18, 0.85, -0.04).applyMatrix4(
    tftGroup.matrix
  );
  const supVec = lcdSupportEnd.clone().sub(lcdSupportStart);
  const lcdSpacer = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.045, 0.055, supVec.length(), 10)),
    darkHeaderMat
  );
  lcdSpacer.position.copy(lcdSupportStart).addScaledVector(supVec, 0.5);
  lcdSpacer.quaternion.setFromUnitVectors(upAxis, supVec.clone().normalize());
  deckGroup.add(lcdSpacer);

  // =========================================================================
  // 3. DUAL HW-040 PUSH-BUTTON ROTARY ENCODERS (K1 on A:h23..27, K2 on B:c23..27)
  // =========================================================================
  const knurlTex = track(createKnurledMetalTexture(maxAnisotropy));
  const knurlSideMat = track(
    new THREE.MeshStandardMaterial({
      map: knurlTex,
      roughness: 0.34,
      metalness: 0.82,
    })
  );
  const knobTopMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x262c38,
      roughness: 0.24,
      metalness: 0.86,
    })
  );
  const hw040PcbMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x101c2e,
      roughness: 0.38,
      metalness: 0.28,
    })
  );
  const ec11BodyMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xb8c3d1,
      roughness: 0.26,
      metalness: 0.9,
    })
  );
  const ec11WaferMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1d4ed8,
      roughness: 0.48,
      metalness: 0.08,
    })
  );

  // Chapter 2+ floating encoder helper sprites (hidden in Chapter 1!)
  const encoderSpritesGroup = new THREE.Group();
  encoderSpritesGroup.visible = false;
  deckGroup.add(encoderSpritesGroup);

  interface EncoderRig {
    root: THREE.Group;
    knobPivot: THREE.Group;
    sprite: THREE.Sprite;
  }

  const createHw040Encoder = (
    board: BoardSide,
    pinCol: HoleCol,
    row0: number,
    accentHex: number,
    prefix: 'k1' | 'k2',
    label: string
  ): EncoderRig => {
    const encRoot = new THREE.Group();
    const pinX = colToX(board, pinCol);
    const centerZ = rowToZ(row0 + 2);
    encRoot.position.set(pinX, BB_TOP_Y, centerZ);

    // 5 vertical gold pins + black shroud plugging into A:h<row0..row0+4> or B:c<row0..row0+4>
    const shroudSpan = ROW_STEP * 4 + 0.16;
    const shroud = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.13, 0.2, shroudSpan)),
      darkHeaderMat
    );
    shroud.position.set(0, 0.1, 0);
    encRoot.add(shroud);

    for (let p = 0; p < 5; p++) {
      const pz = (p - 2) * ROW_STEP;
      const pin = new THREE.Mesh(headerPinGeo, goldPinMat);
      pin.position.set(0, 0.14, pz);
      encRoot.add(pin);
    }

    // HW-040 dark-blue/black breakout PCB extending to the right of the 5-pin header
    const pcbW = 1.32;
    const pcbD = 1.24;
    const pcbCenterX = pcbW * 0.5 - 0.1;
    const hwPcb = new THREE.Mesh(
      track(new THREE.BoxGeometry(pcbW, 0.08, pcbD)),
      hw040PcbMat
    );
    hwPcb.position.set(pcbCenterX, 0.24, 0);
    hwPcb.castShadow = true;
    hwPcb.receiveShadow = true;
    encRoot.add(hwPcb);

    // Subtle colored PCB accent trim stripe matching docs (green Enc 1, blue Enc 2)
    const trimMat = track(
      new THREE.MeshStandardMaterial({
        color: accentHex,
        emissive: accentHex,
        emissiveIntensity: 0.35,
        roughness: 0.3,
      })
    );
    const trimStripe = new THREE.Mesh(
      track(new THREE.BoxGeometry(pcbW + 0.015, 0.025, 0.04)),
      trimMat
    );
    trimStripe.position.set(pcbCenterX, 0.285, pcbD * 0.5 - 0.02);
    encRoot.add(trimStripe);

    // 2 tiny SMD 10k pull-up resistors on the HW-040 breakout PCB
    const smdGeo = track(new THREE.BoxGeometry(0.12, 0.04, 0.06));
    for (const rz of [-0.34, 0.34]) {
      const smd = new THREE.Mesh(smdGeo, icSiliconMat);
      smd.position.set(0.22, 0.3, rz);
      encRoot.add(smd);
    }

    // EC11 rotary switch body centered on the right portion of the HW-040 PCB
    const shaftX = pcbCenterX + 0.16;

    // Blue plastic lower wafer
    const wafer = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.68, 0.12, 0.68)),
      ec11WaferMat
    );
    wafer.position.set(shaftX, 0.34, 0);
    encRoot.add(wafer);

    // Brushed silver EC11 metal body + 4 side crimp tabs
    const ecBody = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.7, 0.26, 0.7)),
      ec11BodyMat
    );
    ecBody.position.set(shaftX, 0.52, 0);
    ecBody.castShadow = true;
    encRoot.add(ecBody);

    const crimpGeo = track(new THREE.BoxGeometry(0.06, 0.22, 0.14));
    for (const cx of [-0.36, 0.36]) {
      for (const cz of [-0.18, 0.18]) {
        const crimp = new THREE.Mesh(crimpGeo, ec11BodyMat);
        crimp.position.set(shaftX + cx, 0.44, cz);
        encRoot.add(crimp);
      }
    }

    // Threaded brass M7 bushing + hex mounting nut
    const bushing = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.18, 0.19, 0.24, 16)),
      goldPinMat
    );
    bushing.position.set(shaftX, 0.74, 0);
    encRoot.add(bushing);

    const hexNut = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.28, 0.28, 0.08, 6)),
      silverMetalMat
    );
    hexNut.position.set(shaftX, 0.69, 0);
    encRoot.add(hexNut);

    // Machined knurled black/silver aluminum rotary cap (clickable for press!)
    const knobPivot = new THREE.Group();
    knobPivot.position.set(shaftX, 1.12, 0);

    const knobSkirt = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.43, 0.46, 0.56, 32, 1, true)),
      knurlSideMat
    );
    knobSkirt.castShadow = true;
    knobPivot.add(knobSkirt);

    // Chamfered brushed aluminum top cap with subtle machined silver bevel ring
    const knobTop = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.39, 0.43, 0.07, 32)),
      knobTopMat
    );
    knobTop.position.y = 0.31;
    knobTop.castShadow = true;
    knobPivot.add(knobTop);

    const silverBevelRing = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.41, 0.018, 8, 32)),
      silverMetalMat
    );
    silverBevelRing.rotation.x = Math.PI / 2;
    silverBevelRing.position.y = 0.32;
    knobPivot.add(silverBevelRing);

    // Anodized color accent collar at knob skirt base (green K1, blue K2)
    const accentCollar = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.455, 0.026, 8, 28)),
      track(
        new THREE.MeshStandardMaterial({
          color: accentHex,
          emissive: accentHex,
          emissiveIntensity: 0.75,
          roughness: 0.25,
          metalness: 0.4,
        })
      )
    );
    accentCollar.rotation.x = Math.PI / 2;
    accentCollar.position.y = -0.255;
    knobPivot.add(accentCollar);

    // Crisp high-contrast machined top indicator line
    const indicatorLine = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.065, 0.025, 0.26)),
      track(
        new THREE.MeshStandardMaterial({
          color: 0xf8fafc,
          emissive: accentHex,
          emissiveIntensity: 0.9,
          roughness: 0.2,
        })
      )
    );
    indicatorLine.position.set(0, 0.352, -0.17);
    knobPivot.add(indicatorLine);

    tagAction(knobPivot, 'hardware-deck', `${prefix}-press`);
    encRoot.add(knobPivot);

    // Sleek tactile CCW (left) and CW (right) clickable micro-pads flanking knob front
    const padGeo = track(new THREE.CylinderGeometry(0.15, 0.17, 0.09, 16));
    const padMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        emissive: accentHex,
        emissiveIntensity: 0.45,
        roughness: 0.32,
        metalness: 0.65,
      })
    );
    const ccwPad = new THREE.Mesh(padGeo, padMat);
    ccwPad.position.set(shaftX - 0.5, 0.33, 0.44);
    tagAction(ccwPad, 'hardware-deck', `${prefix}-ccw`);

    const cwPad = new THREE.Mesh(padGeo, padMat);
    cwPad.position.set(shaftX + 0.5, 0.33, 0.44);
    tagAction(cwPad, 'hardware-deck', `${prefix}-cw`);

    encRoot.add(ccwPad, cwPad);
    tagWheelEncoder(encRoot, prefix);
    deckGroup.add(encRoot);

    // Chapter 2+ floating callout sprite
    const lblTex = track(
      createMicroSprite(label, `#${accentHex.toString(16).padStart(6, '0')}`)
    );
    const lblSprite = new THREE.Sprite(
      track(new THREE.SpriteMaterial({ map: lblTex, transparent: true }))
    );
    lblSprite.scale.set(1.85, 0.45, 1);
    lblSprite.position.set(pinX + shaftX, 2.55, centerZ + 0.25);
    tagAction(lblSprite, 'hardware-deck', `${prefix}-press`);
    tagWheelEncoder(lblSprite, prefix);
    encoderSpritesGroup.add(lblSprite);

    return { root: encRoot, knobPivot, sprite: lblSprite };
  };

  const k1Rig = createHw040Encoder(
    'A',
    'h',
    BOARD_LAYOUTS.stm32f411ce_blackpill.enc1Row0,
    0x22c55e,
    'k1',
    'K1 · SEL / MODE'
  );
  const k2Rig = createHw040Encoder(
    'B',
    'c',
    BOARD_LAYOUTS.stm32f411ce_blackpill.enc2Row0,
    0x3b82f6,
    'k2',
    'K2 · VOL / MUTE'
  );

  // =========================================================================
  // 4. TINY 3-PIN USB-TTL DEBUG HEADER (`A:d27..d29`, hidden on ESP32-P4!)
  // =========================================================================
  const uartStubGroup = new THREE.Group();
  uartStubGroup.name = 'UsbTtlDebugHeader';
  {
    const stubX = colToX('A', 'd');
    const stubCenterZ = rowToZ(28);
    uartStubGroup.position.set(stubX, BB_TOP_Y, stubCenterZ);

    const stubPcb = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.42, 0.07, ROW_STEP * 3 + 0.08)),
      track(
        new THREE.MeshStandardMaterial({
          color: 0x161d29,
          roughness: 0.42,
          metalness: 0.24,
        })
      )
    );
    stubPcb.position.set(0.1, 0.22, 0);
    stubPcb.castShadow = true;
    uartStubGroup.add(stubPcb);

    // Crisp amber-yellow PCB border accent matching docs (`#fbbf24`)
    const stubRim = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.44, 0.025, ROW_STEP * 3 + 0.1)),
      track(
        new THREE.MeshStandardMaterial({
          color: 0xfbbf24,
          emissive: 0xfbbf24,
          emissiveIntensity: 0.35,
          roughness: 0.35,
        })
      )
    );
    stubRim.position.set(0.1, 0.255, 0);
    uartStubGroup.add(stubRim);

    const uartShroud = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.12, 0.19, ROW_STEP * 2 + 0.16)),
      darkHeaderMat
    );
    uartShroud.position.set(0, 0.095, 0);
    uartStubGroup.add(uartShroud);

    for (let i = -1; i <= 1; i++) {
      const pin = new THREE.Mesh(headerPinGeo, goldPinMat);
      pin.position.set(0, 0.15, i * ROW_STEP);
      uartStubGroup.add(pin);
    }
  }
  deckGroup.add(uartStubGroup);

  // =========================================================================
  // 5. AUTHENTIC 3D JUMPER WIRE BUILDERS (Solid-Core Flat & Dupont Gutter)
  // =========================================================================
  function addSolidCoreJumper(
    parent: THREE.Group,
    waypointsXZ: [number, number][],
    net: NetId,
    elevY: number,
    radius = 0.023
  ): void {
    if (waypointsXZ.length < 2) return;
    const pts: THREE.Vector3[] = [];
    const [sx, sz] = waypointsXZ[0];
    const [ex, ez] = waypointsXZ[waypointsXZ.length - 1];
    const runY = BB_TOP_Y + elevY;

    // Start inside breadboard hole, rise straight up, bend smoothly into run
    pts.push(new THREE.Vector3(sx, BB_TOP_Y - 0.03, sz));
    pts.push(new THREE.Vector3(sx, BB_TOP_Y + 0.035, sz));
    pts.push(new THREE.Vector3(sx, runY, sz));

    // Intermediate corners with gentle bevel waypoints so bends stay tight & orthogonal
    for (let i = 1; i < waypointsXZ.length - 1; i++) {
      const [px, pz] = waypointsXZ[i - 1];
      const [cx, cz] = waypointsXZ[i];
      const [nx, nz] = waypointsXZ[i + 1];

      const vIn = new THREE.Vector2(cx - px, cz - pz);
      const vOut = new THREE.Vector2(nx - cx, nz - cz);
      const lenIn = vIn.length();
      const lenOut = vOut.length();
      const bevel = Math.min(0.08, lenIn * 0.35, lenOut * 0.35);

      if (lenIn > 0.001 && bevel > 0.005) {
        vIn.normalize();
        pts.push(new THREE.Vector3(cx - vIn.x * bevel, runY, cz - vIn.y * bevel));
      }
      pts.push(new THREE.Vector3(cx, runY, cz));
      if (lenOut > 0.001 && bevel > 0.005) {
        vOut.normalize();
        pts.push(new THREE.Vector3(cx + vOut.x * bevel, runY, cz + vOut.y * bevel));
      }
    }

    pts.push(new THREE.Vector3(ex, runY, ez));
    pts.push(new THREE.Vector3(ex, BB_TOP_Y + 0.035, ez));
    pts.push(new THREE.Vector3(ex, BB_TOP_Y - 0.03, ez));

    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.2);
    const segs = Math.min(48, Math.max(14, pts.length * 4));
    const mesh = new THREE.Mesh(
      track(new THREE.TubeGeometry(curve, segs, radius, 7, false)),
      netMaterials[net]
    );
    mesh.castShadow = true;
    parent.add(mesh);

    // Tiny bare tinned-copper entry tips seated in both breadboard holes
    for (const [hx, hz] of [
      [sx, sz],
      [ex, ez],
    ]) {
      const lead = new THREE.Mesh(pinLeadGeo, tinnedLeadMat);
      lead.position.set(hx, BB_TOP_Y + 0.025, hz);
      parent.add(lead);
    }
  }

  function addDupontGutterJumper(
    parent: THREE.Group,
    startHole: THREE.Vector3,
    endHole: THREE.Vector3,
    midPoints: THREE.Vector3[],
    net: NetId,
    radius = 0.027
  ): void {
    // Glossy black square Dupont connector boots standing upright at both plugged holes
    for (const h of [startHole, endHole]) {
      const boot = new THREE.Mesh(dupontBootGeo, dupontBootMat);
      boot.position.set(h.x, BB_TOP_Y + 0.12, h.z);
      boot.castShadow = true;
      parent.add(boot);

      const pin = new THREE.Mesh(pinLeadGeo, tinnedLeadMat);
      pin.position.set(h.x, BB_TOP_Y + 0.01, h.z);
      parent.add(pin);
    }

    const pts: THREE.Vector3[] = [
      new THREE.Vector3(startHole.x, BB_TOP_Y + 0.23, startHole.z),
      new THREE.Vector3(startHole.x, BB_TOP_Y + 0.34, startHole.z),
      ...midPoints,
      new THREE.Vector3(endHole.x, BB_TOP_Y + 0.34, endHole.z),
      new THREE.Vector3(endHole.x, BB_TOP_Y + 0.23, endHole.z),
    ];

    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.35);
    const segs = Math.min(56, Math.max(20, pts.length * 5));
    const mesh = new THREE.Mesh(
      track(new THREE.TubeGeometry(curve, segs, radius, 8, false)),
      netMaterials[net]
    );
    mesh.castShadow = true;
    parent.add(mesh);
  }

  // =========================================================================
  // 6. PER-BOARD MCU ASSEMBLIES + EXACT MATCHING WIRE HARNESSES (All 6 Boards!)
  // =========================================================================
  interface BoardAssemblyRig {
    boardGroup: THREE.Group;
    ledMat: THREE.MeshStandardMaterial;
    usbMouthLocal: THREE.Vector3;
    usbKind: 'usb-c' | 'micro-usb';
  }

  const boardAssemblies = {} as Record<BoardId, BoardAssemblyRig>;

  const buildBoardAssembly = (boardId: BoardId): BoardAssemblyRig => {
    const layout = BOARD_LAYOUTS[boardId];
    const boardGroup = new THREE.Group();
    boardGroup.name = `BoardAssembly_${boardId}`;

    // --- A. MCU Board Physical Model straddling Breadboard A Center Trough ---
    const leftX = colToX('A', layout.leftCol);
    const rightX = colToX('A', layout.rightCol);
    const mcuCenterX = (leftX + rightX) * 0.5;
    const mcuW = rightX - leftX + 0.28;
    const topZ = rowToZ(1) - 0.14;
    const botZ = rowToZ(layout.leftRows) + 0.14;
    const mcuD = botZ - topZ;
    const mcuCenterZ = (topZ + botZ) * 0.5;

    const mcuPcbY = BB_TOP_Y + 0.26; // sits cleanly on 0.22 header shrouds (y=0.58..0.67)
    const mcuPcbH = 0.09;

    const pcbTex = track(createMcuPcbTexture(boardId, layout, maxAnisotropy));
    const pcbTopMat = track(
      new THREE.MeshStandardMaterial({
        map: pcbTex,
        roughness: 0.38,
        metalness: 0.24,
      })
    );
    const pcbEdgeMat = track(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(layout.pcbHex),
        roughness: 0.45,
        metalness: 0.2,
      })
    );

    const pcbMesh = new THREE.Mesh(
      track(new THREE.BoxGeometry(mcuW, mcuPcbH, mcuD)),
      [pcbEdgeMat, pcbEdgeMat, pcbTopMat, pcbEdgeMat, pcbEdgeMat, pcbEdgeMat]
    );
    pcbMesh.position.set(mcuCenterX, mcuPcbY, mcuCenterZ);
    pcbMesh.castShadow = true;
    pcbMesh.receiveShadow = true;
    boardGroup.add(pcbMesh);

    // Vertical black plastic header shrouds + gold square header pins seated in Breadboard A!
    const shroudHeight = 0.21;
    const leftShroudLen = (layout.leftRows - 1) * ROW_STEP + 0.18;
    const leftShroud = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.13, shroudHeight, leftShroudLen)),
      darkHeaderMat
    );
    leftShroud.position.set(
      leftX,
      BB_TOP_Y + shroudHeight * 0.5,
      (rowToZ(1) + rowToZ(layout.leftRows)) * 0.5
    );
    boardGroup.add(leftShroud);

    for (let r = 1; r <= layout.leftRows; r++) {
      const pin = new THREE.Mesh(headerPinGeo, goldPinMat);
      pin.position.set(leftX, BB_TOP_Y + 0.16, rowToZ(r));
      boardGroup.add(pin);
    }

    const rightShroudLen = (layout.rightRowEnd - layout.rightRowStart) * ROW_STEP + 0.18;
    const rightShroud = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.13, shroudHeight, rightShroudLen)),
      darkHeaderMat
    );
    rightShroud.position.set(
      rightX,
      BB_TOP_Y + shroudHeight * 0.5,
      (rowToZ(layout.rightRowStart) + rowToZ(layout.rightRowEnd)) * 0.5
    );
    boardGroup.add(rightShroud);

    for (let r = layout.rightRowStart; r <= layout.rightRowEnd; r++) {
      const pin = new THREE.Mesh(headerPinGeo, goldPinMat);
      pin.position.set(rightX, BB_TOP_Y + 0.16, rowToZ(r));
      boardGroup.add(pin);
    }

    const pcbSurfaceY = mcuPcbY + mcuPcbH * 0.5;

    // --- Top USB-C or Micro-USB Metal Receptacle centered at TOP edge (Row 1, facing -Z) ---
    const isMicro = layout.usbKind === 'micro-usb';
    const usbW = isMicro ? 0.44 : 0.56;
    const usbH = isMicro ? 0.14 : 0.17;
    const usbD = isMicro ? 0.34 : 0.44;
    const usbCenterY = pcbSurfaceY + usbH * 0.5 + 0.005; // ~0.75
    const usbCenterZ = topZ + 0.06; // overhangs top edge slightly!

    const usbShell = new THREE.Mesh(
      track(new THREE.BoxGeometry(usbW, usbH, usbD)),
      silverMetalMat
    );
    usbShell.position.set(mcuCenterX, usbCenterY, usbCenterZ);
    usbShell.castShadow = true;
    boardGroup.add(usbShell);

    // Dark recessed interior mouth of the USB receptacle
    const usbMouthRecess = new THREE.Mesh(
      track(new THREE.BoxGeometry(usbW * 0.78, usbH * 0.58, 0.04)),
      rubberMat
    );
    usbMouthRecess.position.set(mcuCenterX, usbCenterY, usbCenterZ - usbD * 0.5 + 0.01);
    boardGroup.add(usbMouthRecess);

    // Exact mouth coordinate where the USB-C / Micro-USB cable plug mates flush!
    const usbMouthLocal = new THREE.Vector3(
      mcuCenterX,
      usbCenterY,
      usbCenterZ - usbD * 0.5
    );

    // --- Board-specific IC silicon, crystals, buttons, shields & auxiliary headers ---
    if (layout.chipStyle === 'stm32-qfn') {
      // 45-degree rotated STM32 QFN-48 IC
      const qfn = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.54, 0.09, 0.54)),
        icSiliconMat
      );
      qfn.position.set(mcuCenterX, pcbSurfaceY + 0.045, mcuCenterZ - 0.38);
      qfn.rotation.y = Math.PI / 4;
      qfn.castShadow = true;
      boardGroup.add(qfn);

      // Silver 25 MHz crystal + tiny cylindrical 32.768 kHz RTC crystal
      const xtal25 = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.24, 0.06, 0.16)),
        silverMetalMat
      );
      xtal25.position.set(mcuCenterX - 0.24, pcbSurfaceY + 0.03, mcuCenterZ + 0.18);
      boardGroup.add(xtal25);

      const xtal32 = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.045, 0.045, 0.24, 10)),
        silverMetalMat
      );
      xtal32.rotation.x = Math.PI / 2;
      xtal32.position.set(mcuCenterX + 0.24, pcbSurfaceY + 0.045, mcuCenterZ + 0.18);
      boardGroup.add(xtal32);

      // Tiny tactile micro-switches (BOOT0, NRST, KEY)
      const btnBaseGeo = track(new THREE.BoxGeometry(0.16, 0.055, 0.13));
      const btnCapGeo = track(new THREE.CylinderGeometry(0.036, 0.04, 0.035, 10));
      for (const [bx, bz] of [
        [-0.25, -1.22],
        [0.25, -1.22],
        [-0.25, 0.55],
      ]) {
        const bBase = new THREE.Mesh(btnBaseGeo, silverMetalMat);
        bBase.position.set(mcuCenterX + bx, pcbSurfaceY + 0.028, mcuCenterZ + bz);
        const bCap = new THREE.Mesh(btnCapGeo, rubberMat);
        bCap.position.set(mcuCenterX + bx, pcbSurfaceY + 0.065, mcuCenterZ + bz);
        boardGroup.add(bBase, bCap);
      }

      // Bottom 4-pin SWD header
      const swdBlock = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.46, 0.11, 0.12)),
        darkHeaderMat
      );
      swdBlock.position.set(mcuCenterX, pcbSurfaceY + 0.055, botZ - 0.16);
      boardGroup.add(swdBlock);
    } else if (layout.chipStyle === 'pico-qfn') {
      // Square RP2350 QFN IC centered on emerald green PCB
      const rpChip = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.58, 0.085, 0.58)),
        icSiliconMat
      );
      rpChip.position.set(mcuCenterX, pcbSurfaceY + 0.042, mcuCenterZ - 0.18);
      rpChip.castShadow = true;
      boardGroup.add(rpChip);

      // Iconic white BOOTSEL push button near top-center
      const bootselBase = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.28, 0.06, 0.22)),
        silverMetalMat
      );
      bootselBase.position.set(mcuCenterX + 0.04, pcbSurfaceY + 0.03, topZ + 1.02);
      const bootselCap = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.085, 0.09, 0.06, 14)),
        whitePlasticMat
      );
      bootselCap.position.set(mcuCenterX + 0.04, pcbSurfaceY + 0.08, topZ + 1.02);
      boardGroup.add(bootselBase, bootselCap);

      // Small QSPI flash IC + crystal
      const flashIc = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.26, 0.06, 0.22)),
        icSiliconMat
      );
      flashIc.position.set(mcuCenterX, pcbSurfaceY + 0.03, topZ + 1.52);
      boardGroup.add(flashIc);

      // Bottom 3-pin DEBUG header
      const dbg = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.36, 0.09, 0.11)),
        darkHeaderMat
      );
      dbg.position.set(mcuCenterX, pcbSurfaceY + 0.045, botZ - 0.16);
      boardGroup.add(dbg);
    } else if (layout.chipStyle === 'esp32p4-shield') {
      // Metallic SoC shield can + ESP32-P4 markings
      const socShield = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.84, 0.14, 0.92)),
        silverMetalMat
      );
      socShield.position.set(mcuCenterX, pcbSurfaceY + 0.07, mcuCenterZ - 0.12);
      socShield.castShadow = true;
      boardGroup.add(socShield);

      // CH343P UART bridge IC near top USB-C
      const ch343 = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.28, 0.06, 0.28)),
        icSiliconMat
      );
      ch343.position.set(mcuCenterX + 0.24, pcbSurfaceY + 0.03, topZ + 0.72);
      boardGroup.add(ch343);

      // BOOT & RST micro switches
      for (const bx of [-0.26, 0.26]) {
        const sw = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.16, 0.06, 0.14)),
          silverMetalMat
        );
        sw.position.set(mcuCenterX + bx, pcbSurfaceY + 0.03, topZ + 1.12);
        boardGroup.add(sw);
      }

      // Bottom MX1.25 USB-HS OTG port
      const mxPort = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.48, 0.15, 0.22)),
        whitePlasticMat
      );
      mxPort.position.set(mcuCenterX, pcbSurfaceY + 0.075, botZ - 0.14);
      boardGroup.add(mxPort);
    } else {
      // Adafruit ESP32-S3 Feather: Silver ESP32-S3-MINI RF shield can + white JST battery jack
      const rfCan = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.92, 0.16, 1.05)),
        silverMetalMat
      );
      rfCan.position.set(mcuCenterX + 0.04, pcbSurfaceY + 0.08, mcuCenterZ + 0.15);
      rfCan.castShadow = true;
      boardGroup.add(rfCan);

      // White JST-PH LiPo battery jack on top-right edge (rows 1..4 open right side!)
      const jstJack = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.46, 0.22, 0.56)),
        whitePlasticMat
      );
      jstJack.position.set(rightX - 0.08, pcbSurfaceY + 0.11, rowToZ(2.6));
      jstJack.castShadow = true;
      boardGroup.add(jstJack);

      // BOOT & RST micro tactile switches
      for (const bz of [rowToZ(3.2), rowToZ(5.2)]) {
        const sw = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.17, 0.06, 0.14)),
          silverMetalMat
        );
        sw.position.set(leftX + 0.34, pcbSurfaceY + 0.03, bz);
        boardGroup.add(sw);
      }
    }

    // --- Onboard Physical Status LED (reactive to snap.linkState!) ---
    const ledMat = track(
      new THREE.MeshStandardMaterial({
        color: layout.ledPos.defaultColor,
        emissive: layout.ledPos.defaultColor,
        emissiveIntensity: 1.85,
        roughness: 0.15,
      })
    );
    const ledX = leftX + (rightX - leftX) * layout.ledPos.u;
    const ledZ = rowToZ(layout.ledPos.row);
    const ledBase = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.11, 0.04, 0.08)),
      whitePlasticMat
    );
    ledBase.position.set(ledX, pcbSurfaceY + 0.02, ledZ);
    const ledGlow = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.055, 12, 12)),
      ledMat
    );
    ledGlow.position.set(ledX, pcbSurfaceY + 0.055, ledZ);
    boardGroup.add(ledBase, ledGlow);

    // --- B. Exact Authentic Color-Coded Jumper Wire Harness for this Board ---
    const wiresGroup = new THREE.Group();
    wiresGroup.name = `Wires_${boardId}`;

    const tapCol = layout.rightTap;
    const tapX = colToX('A', tapCol);
    const bfX = colToX('B', 'f');
    const biX = colToX('B', 'i');
    const bg = layout.bridgeGndRow;
    const bv = layout.bridge3v3Row;
    const e1r = layout.enc1Row0;
    const e2r = layout.enc2Row0;

    // 1. MCU Right-side Power (GND & 3V3 -> A:R- & A:R+)
    if (layout.rightNets.gnd !== undefined) {
      const z = rowToZ(layout.rightNets.gnd);
      addSolidCoreJumper(
        wiresGroup,
        [
          [tapX, z],
          [colToX('A', 'R-'), z],
        ],
        'gnd',
        0.055
      );
    }
    if (layout.rightNets['3v3'] !== undefined) {
      const z = rowToZ(layout.rightNets['3v3']);
      addSolidCoreJumper(
        wiresGroup,
        [
          [tapX, z],
          [colToX('A', 'R+'), z],
        ],
        '3v3',
        0.075
      );
    }

    // 2. MCU Left-side Power (ESP32-S3 Feather: 3V at A:a2 -> A:L+2, GND at A:a4 -> A:L-4)
    if (layout.leftNets.gnd !== undefined) {
      const z = rowToZ(layout.leftNets.gnd);
      addSolidCoreJumper(
        wiresGroup,
        [
          [colToX('A', 'a'), z],
          [colToX('A', 'L-'), z],
        ],
        'gnd',
        0.06
      );
      addSolidCoreJumper(
        wiresGroup,
        [
          [colToX('A', 'L-'), rowToZ(bg)],
          [colToX('A', 'R-'), rowToZ(bg)],
        ],
        'gnd',
        0.06
      );
    }
    if (layout.leftNets['3v3'] !== undefined) {
      const z = rowToZ(layout.leftNets['3v3']);
      addSolidCoreJumper(
        wiresGroup,
        [
          [colToX('A', 'a'), z],
          [colToX('A', 'L+'), z],
        ],
        '3v3',
        0.08
      );
      addSolidCoreJumper(
        wiresGroup,
        [
          [colToX('A', 'L+'), rowToZ(bv)],
          [colToX('A', 'R+'), rowToZ(bv)],
        ],
        '3v3',
        0.08
      );
    }

    // 3. Bridge A:L- -> A:R- when UART uses A:L- and GND is on right header
    if (layout.rightNets.gnd !== undefined && layout.uartRow0 !== null) {
      addSolidCoreJumper(
        wiresGroup,
        [
          [colToX('A', 'L-'), rowToZ(bg)],
          [colToX('A', 'R-'), rowToZ(bg)],
        ],
        'gnd',
        0.06
      );
    }

    // 4. Flat Power Rail Bridges across A:R -> B:L -> B:R (rows 18/19 or 21/22)
    addSolidCoreJumper(
      wiresGroup,
      [
        [colToX('A', 'R-'), rowToZ(bg)],
        [colToX('B', 'L-'), rowToZ(bg)],
      ],
      'gnd',
      0.062
    );
    addSolidCoreJumper(
      wiresGroup,
      [
        [colToX('B', 'L-'), rowToZ(bg)],
        [colToX('B', 'R-'), rowToZ(bg)],
      ],
      'gnd',
      0.062
    );
    addSolidCoreJumper(
      wiresGroup,
      [
        [colToX('A', 'R+'), rowToZ(bv)],
        [colToX('B', 'L+'), rowToZ(bv)],
      ],
      '3v3',
      0.082
    );
    addSolidCoreJumper(
      wiresGroup,
      [
        [colToX('B', 'L+'), rowToZ(bv)],
        [colToX('B', 'R+'), rowToZ(bv)],
      ],
      '3v3',
      0.082
    );

    // 5. LCD Power Jumpers under LCD (B:i4 -> B:R-4, B:i5 -> B:R+5)
    addSolidCoreJumper(
      wiresGroup,
      [
        [biX, rowToZ(4)],
        [colToX('B', 'R-'), rowToZ(4)],
      ],
      'gnd',
      0.052
    );
    addSolidCoreJumper(
      wiresGroup,
      [
        [biX, rowToZ(5)],
        [colToX('B', 'R+'), rowToZ(5)],
      ],
      '3v3',
      0.072
    );

    // 6. 6 Flat Solid-Core Display SPI Jumpers (A:<tap><mcu_row> -> B:f<lcd_row>)
    // Routed neatly in staggered vertical lanes across B:a..e under the tilted LCD!
    const orderedLcd = [...LCD_SIGNAL_NETS].sort(
      (a, b) => (layout.rightNets[a] ?? 0) - (layout.rightNets[b] ?? 0)
    );
    orderedLcd.forEach((net, rank) => {
      const mcuRow = layout.rightNets[net];
      if (mcuRow === undefined) return;
      const z1 = rowToZ(mcuRow);
      const z2 = rowToZ(LCD_ROWS[net]);
      const laneX = colToX('B', 'a') + 0.08 + rank * 0.16;
      const elev = 0.05 + rank * 0.008;
      addSolidCoreJumper(
        wiresGroup,
        [
          [tapX, z1],
          [laneX, z1],
          [laneX, z2],
          [bfX, z2],
        ],
        net,
        elev
      );
    });

    // 7. Encoder 1 Power Jumpers (A:g<e1r> -> A:R-, A:f<e1r+1> -> A:R+)
    if (e1r >= 25) {
      addSolidCoreJumper(
        wiresGroup,
        [
          [colToX('A', 'g'), rowToZ(e1r)],
          [colToX('A', 'g'), rowToZ(30)],
          [colToX('A', 'R-'), rowToZ(30)],
        ],
        'gnd',
        0.055
      );
      addSolidCoreJumper(
        wiresGroup,
        [
          [colToX('A', 'f'), rowToZ(e1r + 1)],
          [colToX('A', 'f'), rowToZ(30)],
          [colToX('A', 'R+'), rowToZ(30)],
        ],
        '3v3',
        0.078
      );
    } else {
      addSolidCoreJumper(
        wiresGroup,
        [
          [colToX('A', 'g'), rowToZ(e1r)],
          [colToX('A', 'g'), rowToZ(e1r - 2)],
          [colToX('A', 'R-'), rowToZ(e1r - 2)],
        ],
        'gnd',
        0.055
      );
      addSolidCoreJumper(
        wiresGroup,
        [
          [colToX('A', 'f'), rowToZ(e1r + 1)],
          [colToX('A', 'f'), rowToZ(e1r - 1)],
          [colToX('A', 'R+'), rowToZ(e1r - 1)],
        ],
        '3v3',
        0.078
      );
    }

    // 8. Encoder 2 Power Jumpers (B:b<e2r> -> B:L-, B:a<e2r+1> -> B:L+)
    addSolidCoreJumper(
      wiresGroup,
      [
        [colToX('B', 'b'), rowToZ(e2r)],
        [colToX('B', 'b'), rowToZ(e2r - 2)],
        [colToX('B', 'L-'), rowToZ(e2r - 2)],
      ],
      'gnd',
      0.055
    );
    addSolidCoreJumper(
      wiresGroup,
      [
        [colToX('B', 'a'), rowToZ(e2r + 1)],
        [colToX('B', 'a'), rowToZ(e2r - 1)],
        [colToX('B', 'L+'), rowToZ(e2r - 1)],
      ],
      '3v3',
      0.078
    );

    // 9. Left Gutter Dupont Jumpers for Encoder 1 (A:a -> Left Gutter -> A:g<e1r+2..4>)
    const gutterBaseX = BB_CENTER_X.A - BB_WIDTH * 0.5 - 0.22; // -4.40
    const enc1Specs: { net: NetId; dstRow: number; lane: number }[] = [
      { net: 'e1sw', dstRow: e1r + 2, lane: 0 },
      { net: 'e1b', dstRow: e1r + 3, lane: 1 },
      { net: 'e1a', dstRow: e1r + 4, lane: 2 },
    ];
    for (const item of enc1Specs) {
      const srcRow = layout.leftNets[item.net];
      if (srcRow === undefined) continue;
      const startH = holePos('A', 'a', srcRow);
      const endH = holePos('A', 'g', item.dstRow);
      const gx = gutterBaseX - item.lane * 0.13;
      const gutterY = BB_BASE_Y + 0.06 + item.lane * 0.015;
      const crossY = BB_TOP_Y + 0.12 + item.lane * 0.025;
      addDupontGutterJumper(
        wiresGroup,
        startH,
        endH,
        [
          new THREE.Vector3(colToX('A', 'L+'), BB_TOP_Y + 0.24, startH.z),
          new THREE.Vector3(gx, gutterY + 0.06, startH.z + 0.08),
          new THREE.Vector3(gx, gutterY, (startH.z + endH.z) * 0.5),
          new THREE.Vector3(gx, gutterY + 0.06, endH.z - 0.06),
          new THREE.Vector3(colToX('A', 'L+'), crossY + 0.08, endH.z),
          new THREE.Vector3(colToX('A', 'e'), crossY + 0.12, endH.z),
        ],
        item.net
      );
    }

    // 10. Left Gutter + Bottom-Wrap Dupont Jumpers for Encoder 2 (A:a -> Left Gutter -> Around Board A Bottom -> B:a/b)
    const enc2Specs: {
      net: NetId;
      dstRow: number;
      dstCol: HoleCol;
      lane: number;
      busZ: number;
    }[] = [
      { net: 'e2b', dstRow: e2r + 3, dstCol: 'a', lane: 3, busZ: BB_DEPTH * 0.5 + 0.18 },
      { net: 'e2a', dstRow: e2r + 4, dstCol: 'a', lane: 4, busZ: BB_DEPTH * 0.5 + 0.31 },
      { net: 'e2sw', dstRow: e2r + 2, dstCol: 'b', lane: 5, busZ: BB_DEPTH * 0.5 + 0.44 },
    ];
    for (const item of enc2Specs) {
      const srcRow = layout.leftNets[item.net];
      if (srcRow === undefined) continue;
      const startH = holePos('A', 'a', srcRow);
      const endH = holePos('B', item.dstCol, item.dstRow);
      const gx = gutterBaseX - item.lane * 0.13;
      const matY = BB_BASE_Y + 0.055 + (item.lane - 3) * 0.016;
      const dropX = endH.x - (item.dstCol === 'a' ? 0.12 : 0.0);
      addDupontGutterJumper(
        wiresGroup,
        startH,
        endH,
        [
          new THREE.Vector3(colToX('A', 'L+'), BB_TOP_Y + 0.28, startH.z),
          new THREE.Vector3(gx, matY + 0.05, startH.z + 0.14),
          new THREE.Vector3(gx, matY, item.busZ - 0.2),
          new THREE.Vector3(gx + 0.25, matY, item.busZ),
          new THREE.Vector3(0.0, matY, item.busZ),
          new THREE.Vector3(dropX - 0.15, matY, item.busZ),
          new THREE.Vector3(dropX, BB_TOP_Y + 0.16, BB_DEPTH * 0.5 - 0.08),
          new THREE.Vector3(dropX, BB_TOP_Y + 0.26, endH.z + 0.18),
        ],
        item.net
      );
    }

    // 11. Debug UART Left Gutter Jumpers + USB-TTL GND (when external UART adapter present)
    if (layout.uartRow0 !== null) {
      const ur = layout.uartRow0;
      const uartSpecs: { net: NetId; dstRow: number; lane: number }[] = [
        { net: 'rx', dstRow: ur, lane: 6 },
        { net: 'tx', dstRow: ur + 1, lane: 7 },
      ];
      for (const item of uartSpecs) {
        const srcRow = layout.leftNets[item.net];
        if (srcRow === undefined) continue;
        const startH = holePos('A', 'a', srcRow);
        const endH = holePos('A', 'c', item.dstRow);
        const gx = gutterBaseX - item.lane * 0.13;
        const matY = BB_BASE_Y + 0.055 + (item.lane - 6) * 0.018;
        addDupontGutterJumper(
          wiresGroup,
          startH,
          endH,
          [
            new THREE.Vector3(colToX('A', 'L+'), BB_TOP_Y + 0.3, startH.z),
            new THREE.Vector3(gx, matY + 0.05, startH.z + 0.12),
            new THREE.Vector3(gx, matY, (startH.z + endH.z) * 0.5),
            new THREE.Vector3(gx, matY + 0.05, endH.z - 0.06),
            new THREE.Vector3(colToX('A', 'L+'), BB_TOP_Y + 0.24, endH.z),
          ],
          item.net
        );
      }

      // USB-TTL GND jumper (A:a<ur+2> -> A:L-<ur+2>)
      addSolidCoreJumper(
        wiresGroup,
        [
          [colToX('A', 'a'), rowToZ(ur + 2)],
          [colToX('A', 'L-'), rowToZ(ur + 2)],
        ],
        'gnd',
        0.055
      );
    }

    boardGroup.add(wiresGroup);
    boardGroup.visible = boardId === 'stm32f411ce_blackpill';
    deckGroup.add(boardGroup);

    return {
      boardGroup,
      ledMat,
      usbMouthLocal,
      usbKind: layout.usbKind,
    };
  };

  (Object.keys(BOARD_LAYOUTS) as BoardId[]).forEach((bid) => {
    boardAssemblies[bid] = buildBoardAssembly(bid);
  });

  // --- 4 Hovering FreeRTOS Task Orbs (Chapter 2+ overlay) ---
  const freertosOrbsGroup = new THREE.Group();
  freertosOrbsGroup.name = 'FreeRtosOrbsGroup';
  freertosOrbsGroup.visible = false;

  const rtosTasks = [
    { name: 'ProtocolTask', color: 0x38bdf8, hex: '#38bdf8', x: -3.45 },
    { name: 'InputTask', color: 0x22c55e, hex: '#22c55e', x: -1.15 },
    { name: 'DisplayTask', color: 0xa855f7, hex: '#a855f7', x: 1.15 },
    { name: 'HealthTask', color: 0xf59e0b, hex: '#f59e0b', x: 3.45 },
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
    const baseY = 4.1 + (i === 1 || i === 2 ? 0.55 : 0);
    pivot.position.set(task.x, baseY, -4.4);

    const core = new THREE.Mesh(
      track(new THREE.OctahedronGeometry(0.45, 0)),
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
      track(new THREE.TorusGeometry(0.72, 0.03, 8, 24)),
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
    taskSprite.scale.set(2.1, 0.5, 1);
    taskSprite.position.y = 1.05;
    pivot.add(taskSprite);

    freertosOrbsGroup.add(pivot);
    rtosOrbs.push({ pivot, core, ring, baseY, phase: i * 1.4 });
  }
  deckGroup.add(freertosOrbsGroup);

  // Tag deckGroup without overwriting encoder controlAction hotspots!
  deckGroup.userData.exhibitId = 'hardware-deck';
  deckGroup.traverse((child) => {
    if (!child.userData.exhibitId) {
      child.userData.exhibitId = 'hardware-deck';
    }
  });
  group.add(deckGroup);

  // =========================================================================
  // 7. REALISTIC BRAIDED USB-C CABLE CONNECTED FLUSH TO BOTH EXACT PORTS!
  //    Laptop right-side Thunderbolt/USB-C: (-6.244, 0.25, -6.363) along (+0.9713, 0, -0.2377)
  //    MCU top USB-C receptacle: dynamically computed via deckGroup.updateMatrixWorld(true)!
  // =========================================================================
  const usbGroup = new THREE.Group();
  usbGroup.name = 'UsbCableGroup';

  const braidTex = track(createBraidedCableTexture(maxAnisotropy));
  const braidMat = track(
    new THREE.MeshStandardMaterial({
      map: braidTex,
      roughness: 0.68,
      metalness: 0.14,
    })
  );
  const plugShellMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x333c4a,
      roughness: 0.26,
      metalness: 0.88,
    })
  );
  const bootRubberMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x13161d,
      roughness: 0.86,
      metalness: 0.08,
    })
  );

  // Helper to build a realistic anodized aluminum USB-C connector shell + ribbed rubber strain-relief boot
  // Oriented along local +Z from z=0 (port face) to z=0.65 (cable exit)
  const createUsbConnectorAssembly = (scaleWidth = 1.0): THREE.Group => {
    const conn = new THREE.Group();

    // Recessed metallic USB-C male tongue (tucks slightly inside port so zero seam gap!)
    const tongue = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.24 * scaleWidth, 0.09, 0.12)),
      silverMetalMat
    );
    tongue.position.set(0, 0, -0.04);
    conn.add(tongue);

    // Anodized aluminum housing shell (z = 0.0..0.41)
    const shell = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.32 * scaleWidth, 0.165, 0.41)),
      plugShellMat
    );
    shell.position.set(0, 0, 0.205);
    shell.castShadow = true;
    conn.add(shell);

    // Chamfered silver accent ring at plug shoulder
    const collar = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.33 * scaleWidth, 0.172, 0.035)),
      silverMetalMat
    );
    collar.position.set(0, 0, 0.39);
    conn.add(collar);

    // Dark matte ribbed rubber strain-relief boot (z = 0.41..0.65)
    const bootCore = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.115, 0.088, 0.24, 14)),
      bootRubberMat
    );
    bootCore.rotation.x = Math.PI / 2;
    bootCore.position.set(0, 0, 0.53);
    bootCore.castShadow = true;
    conn.add(bootCore);

    // 3 molded flex-relief ribs
    for (let r = 0; r < 3; r++) {
      const rad = 0.112 - r * 0.008;
      const rib = new THREE.Mesh(
        track(new THREE.TorusGeometry(rad, 0.014, 8, 16)),
        bootRubberMat
      );
      rib.position.set(0, 0, 0.45 + r * 0.06);
      conn.add(rib);
    }

    return conn;
  };

  // Laptop end connector — seated flush at (-6.244, 0.25, -6.363) exiting along (+0.9713, 0, -0.2377)
  const LAPTOP_PORT_POS = new THREE.Vector3(-6.244, 0.25, -6.363);
  const LAPTOP_PORT_DIR = new THREE.Vector3(0.9713, 0, -0.2377).normalize();
  const LAPTOP_PLUG_LEN = 0.65;

  const laptopPlug = createUsbConnectorAssembly(1.0);
  laptopPlug.position.copy(LAPTOP_PORT_POS);
  laptopPlug.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), LAPTOP_PORT_DIR);
  usbGroup.add(laptopPlug);

  // MCU end connector — dynamically aligned flush to active MCU's top USB receptacle!
  const mcuPlug = createUsbConnectorAssembly(1.0);
  usbGroup.add(mcuPlug);

  // Dynamic cable mesh & Chapter 2+ packet tunnel meshes (updated cleanly if active board shifts USB-C port X)
  let activeCableCurve = new THREE.CatmullRomCurve3([
    LAPTOP_PORT_POS.clone(),
    new THREE.Vector3(0, 0.15, -8.5),
    new THREE.Vector3(7.6, 0.74, -7.5),
  ]);
  let cableMesh: THREE.Mesh | null = null;
  let tunnelMesh: THREE.Mesh | null = null;
  const gateRings: THREE.Mesh[] = [];

  const packetTunnelGroup = new THREE.Group();
  packetTunnelGroup.name = 'PacketTunnelGroup';
  packetTunnelGroup.visible = false;

  const tunnelMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.22,
      roughness: 0.1,
      metalness: 0.05,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    })
  );
  const gateRingGeo = track(new THREE.TorusGeometry(0.46, 0.036, 10, 28));
  const gateRingMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.95,
      roughness: 0.2,
      metalness: 0.7,
    })
  );
  for (let i = 0; i < 4; i++) {
    const ring = new THREE.Mesh(gateRingGeo, gateRingMat);
    packetTunnelGroup.add(ring);
    gateRings.push(ring);
  }

  // Pool of animated COBS+CRC-16 packet pulses (Chapter 2+)
  const packetGeo = track(new THREE.CapsuleGeometry(0.11, 0.38, 6, 12));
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

  const rebuildUsbCableForBoard = (boardId: BoardId): void => {
    const rig = boardAssemblies[boardId];

    // Compute exact world position & outward -Z exit vector of MCU top USB receptacle!
    group.updateMatrixWorld(true);
    deckGroup.updateMatrixWorld(true);

    const mcuPortWorld = rig.usbMouthLocal.clone();
    deckGroup.localToWorld(mcuPortWorld);

    const mcuAheadLocal = rig.usbMouthLocal.clone().add(new THREE.Vector3(0, 0, -1));
    const mcuAheadWorld = deckGroup.localToWorld(mcuAheadLocal);
    const mcuPortDir = mcuAheadWorld.sub(mcuPortWorld).normalize();

    // Seat MCU-side USB plug + strain relief literally 100% flush inside the MCU top USB shroud!
    mcuPlug.position.copy(mcuPortWorld);
    mcuPlug.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), mcuPortDir);
    mcuPlug.scale.set(rig.usbKind === 'micro-usb' ? 0.82 : 1.0, 1.0, 1.0);

    const lapExit = LAPTOP_PORT_POS.clone().addScaledVector(LAPTOP_PORT_DIR, LAPTOP_PLUG_LEN);
    const lapLead = LAPTOP_PORT_POS.clone().addScaledVector(
      LAPTOP_PORT_DIR,
      LAPTOP_PLUG_LEN + 0.85
    );
    lapLead.y = 0.165;

    const mcuExit = mcuPortWorld.clone().addScaledVector(mcuPortDir, LAPTOP_PLUG_LEN);
    const mcuApproach = mcuPortWorld.clone().addScaledVector(
      mcuPortDir,
      LAPTOP_PLUG_LEN + 1.05
    );
    mcuApproach.y = 0.24;

    // Natural desk-drape CatmullRomCurve3 resting smoothly on the charcoal desk mat (y = 0.145)
    activeCableCurve = new THREE.CatmullRomCurve3(
      [
        lapExit,
        lapLead,
        new THREE.Vector3(-3.1, 0.145, -7.65),
        new THREE.Vector3(0.2, 0.145, -8.55),
        new THREE.Vector3(2.9, 0.15, -8.65),
        mcuApproach,
        mcuExit,
      ],
      false,
      'centripetal',
      0.5
    );

    if (cableMesh) {
      cableMesh.geometry.dispose();
      cableMesh.geometry = new THREE.TubeGeometry(activeCableCurve, 72, 0.085, 14, false);
    } else {
      cableMesh = new THREE.Mesh(
        new THREE.TubeGeometry(activeCableCurve, 72, 0.085, 14, false),
        braidMat
      );
      cableMesh.castShadow = true;
      cableMesh.receiveShadow = true;
      usbGroup.add(cableMesh);
    }

    // Chapter 2+ translucent glowing COBS+CRC-16 packet tunnel follows exact same realistic cable!
    const tunnelPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 8; i++) {
      tunnelPts.push(activeCableCurve.getPoint(0.08 + (i / 8) * 0.84));
    }
    const tunnelCurve = new THREE.CatmullRomCurve3(tunnelPts);

    if (tunnelMesh) {
      tunnelMesh.geometry.dispose();
      tunnelMesh.geometry = new THREE.TubeGeometry(tunnelCurve, 48, 0.39, 16, false);
    } else {
      tunnelMesh = new THREE.Mesh(
        new THREE.TubeGeometry(tunnelCurve, 48, 0.39, 16, false),
        tunnelMat
      );
      packetTunnelGroup.add(tunnelMesh);
    }

    const ringUs = [0.16, 0.39, 0.62, 0.84];
    for (let i = 0; i < gateRings.length; i++) {
      const pt = tunnelCurve.getPoint(ringUs[i]);
      const tan = tunnelCurve.getTangent(ringUs[i]);
      gateRings[i].position.copy(pt);
      gateRings[i].quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tan);
    }

    tagExhibit(usbGroup, 'usb-wire-bridge');
  };

  rebuildUsbCableForBoard('stm32f411ce_blackpill');
  group.add(usbGroup);

  // =========================================================================
  // 8. ED25519 BOOTLOADER VAULT (`bootloader-vault` at (25.0, 0, -5.0)) — CH 2+
  // =========================================================================
  const vaultBenchMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1b2230,
      roughness: 0.3,
      metalness: 0.84,
    })
  );
  const bootloaderVaultGroup = new THREE.Group();
  bootloaderVaultGroup.name = 'BootloaderVaultGroup';
  bootloaderVaultGroup.position.set(25.0, 0, -5.0);
  bootloaderVaultGroup.visible = false;

  const vaultBase = new THREE.Mesh(
    track(new THREE.CylinderGeometry(4.0, 4.4, 0.58, 6)),
    vaultBenchMat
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

  function applyActiveBoard(boardId: BoardId): void {
    currentBoardId = boardId;
    const layout = BOARD_LAYOUTS[boardId];

    // Toggle exact MCU + per-board jumper wire harness
    (Object.keys(boardAssemblies) as BoardId[]).forEach((id) => {
      boardAssemblies[id].boardGroup.visible = id === boardId;
    });

    // Reposition Encoders 1 & 2 to exact rows (23..27 vs 25..29 on G474)
    const e1Z = rowToZ(layout.enc1Row0 + 2);
    const e2Z = rowToZ(layout.enc2Row0 + 2);
    k1Rig.root.position.z = e1Z;
    k1Rig.sprite.position.z = e1Z + 0.25;
    k2Rig.root.position.z = e2Z;
    k2Rig.sprite.position.z = e2Z + 0.25;

    // Show/position or hide 3-pin USB-TTL debug header (hidden on ESP32-P4-Pico!)
    if (layout.uartRow0 !== null) {
      uartStubGroup.visible = true;
      uartStubGroup.position.z = rowToZ(layout.uartRow0 + 1);
    } else {
      uartStubGroup.visible = false;
    }

    // Re-seat MCU-side USB plug + braided cable flush into active MCU's top USB receptacle
    rebuildUsbCableForBoard(boardId);
  }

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

    // 2. Swappable 6-Board MCU + Exact Per-Board Breadboard Wiring + USB-C Alignment
    if (snap.activeBoard !== currentBoardId) {
      applyActiveBoard(snap.activeBoard);
    }

    // 3. Physically rotate K1 & K2 machined knurled aluminum knobs
    k1Rig.knobPivot.rotation.y = -snap.k1Angle;
    k2Rig.knobPivot.rotation.y = -snap.k2Angle;

    // 4. Onboard Physical Status LED behavior (PC13 / PC6 / GP25 / GPIO54 / D13)
    const activeLedMat = boardAssemblies[currentBoardId].ledMat;
    if (snap.linkState === 'READY') {
      activeLedMat.color.setHex(0x22c55e);
      activeLedMat.emissive.setHex(0x22c55e);
      activeLedMat.emissiveIntensity = 1.9;
    } else if (snap.linkState === 'HANDSHAKING' || snap.linkState === 'SYNCING') {
      const pulse = Math.sin(elapsed * Math.PI * 4) > 0 ? 2.4 : 0.18;
      activeLedMat.color.setHex(0x38bdf8);
      activeLedMat.emissive.setHex(0x38bdf8);
      activeLedMat.emissiveIntensity = pulse;
    } else if (snap.linkState === 'BOOTLOADER') {
      const pulse = 0.8 + Math.sin(elapsed * 8) * 0.8;
      activeLedMat.color.setHex(0xf59e0b);
      activeLedMat.emissive.setHex(0xf59e0b);
      activeLedMat.emissiveIntensity = pulse;
    } else {
      activeLedMat.color.setHex(0x8b5cf6);
      activeLedMat.emissive.setHex(0x8b5cf6);
      activeLedMat.emissiveIntensity = 0.45 + Math.sin(elapsed * 2) * 0.25;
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

    // 7. USB-C Highway Packets from snap.recentPackets following exact braided cable curve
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
      activeCableCurve.getPoint(pulse.t, pulse.mesh.position);
      activeCableCurve.getTangent(pulse.t, tmpTangent);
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
    if (cableMesh) {
      cableMesh.geometry.dispose();
    }
    if (tunnelMesh) {
      tunnelMesh.geometry.dispose();
    }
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
