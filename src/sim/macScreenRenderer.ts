import type { BoardId, VirtualDeckSnapshot, WorldMode } from '../types';
import type { ScreenHitAction } from './phoneScreenRenderer.ts';

const MAC_WIDTH = 1280;
const MAC_HEIGHT = 800;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function computeLaptopSliderValue(u: number, snap: VirtualDeckSnapshot): number {
  const px = clamp(u, 0, 1) * MAC_WIDTH;
  if (snap.hostPlatform === 'Windows') {
    return clamp((px - 878) / 360, 0, 1) * snap.maxVolume;
  }
  if (snap.hostPlatform === 'Linux') {
    return clamp((px - 786) / 348, 0, 1) * snap.maxVolume;
  }
  return clamp((px - 882) / 352, 0, 1) * snap.maxVolume;
}

export function hitTestLaptopScreen(
  u: number,
  v: number,
  snap: VirtualDeckSnapshot,
  mode: WorldMode,
): ScreenHitAction {
  if (mode !== 'studio' || u < 0 || u > 1 || v < 0 || v > 1) {
    return { kind: 'none', label: '' };
  }

  const px = u * MAC_WIDTH;
  const py = (1 - v) * MAC_HEIGHT;
  const dev = snap.devices.find((d) => d.isDefault) ?? snap.devices[0];
  const sessions = snap.sessions.slice(0, 5);

  if (snap.hostPlatform === 'Windows') {
    // WinUI 3 FlyoutWindow.xaml: x=824, y=38, w=434, h=696, pad=18
    const x = 824;
    const y = 38;
    const w = 434;
    const h = 696;
    const pad = 18;
    const rx = x + pad; // 842
    const rw = w - pad * 2; // 398
    const sx = rx + 36; // 878
    const sw = rw - 38; // 360

    // Bottom Fluent HyperlinkButton: "Add Device…" at x+pad+82=924, footY=y+h-30=704
    const footY = y + h - 30;
    if (px >= rx + 74 && px <= rx + 180 && py >= footY - 18 && py <= footY + 20) {
      return {
        kind: 'toggle-pairing',
        label: 'Click · Add Device… (Toggle Phone Pairing)',
      };
    }

    if (px >= rx && px <= rx + rw) {
      // MasterRow (y+58 = 96, height ~72)
      const masterY = y + 58;
      if (dev && py >= masterY - 2 && py < masterY + 72) {
        if (px < sx) {
          return {
            kind: 'device-mute',
            targetId: dev.id,
            label: 'Click · Toggle Mute · Scroll · Adjust Volume',
          };
        }
        const val = clamp((px - sx) / sw, 0, 1) * snap.maxVolume;
        const pct = Math.round(dev.volume * 100);
        return {
          kind: 'device-slider',
          targetId: dev.id,
          value: val,
          label: `Scroll / Click · Master Volume (${pct}%)`,
        };
      }

      // 5 AppRows (y+134 + idx*72)
      for (let idx = 0; idx < sessions.length; idx++) {
        const sess = sessions[idx];
        const ry = y + 134 + idx * 72;
        if (py >= ry && py < ry + 72) {
          if (px < sx) {
            return {
              kind: 'session-mute',
              targetId: sess.id,
              label: 'Click · Toggle Mute · Scroll · Adjust Volume',
            };
          }
          const val = clamp((px - sx) / sw, 0, 1) * snap.maxVolume;
          const pct = Math.round(sess.volume * 100);
          return {
            kind: 'session-slider',
            targetId: sess.id,
            value: val,
            label: `Scroll / Click · ${sess.name} (${pct}%)`,
          };
        }
      }
    }
    return { kind: 'none', label: '' };
  }

  if (snap.hostPlatform === 'Linux') {
    // Desktop Browser Web Mixer card: bx=754, by=56, bw=492, bh=708
    const bx = 754;
    const by = 56;
    const bw = 492;

    // Header "Connected" pill (bx+bw-110..bx+bw-20, by+60..by+84)
    if (px >= bx + bw - 116 && px <= bx + bw - 14 && py >= by + 56 && py <= by + 88) {
      return {
        kind: 'toggle-pairing',
        label: 'Click · Toggle Phone Pairing Preview',
      };
    }

    const cardLeft = bx + 16; // 770
    const cardRight = bx + bw - 16; // 1230
    const sx = bx + 32; // 786
    const sw = bw - 144; // 348
    const muteSplitX = bx + bw - 104; // 1142 (button starts at 1150)

    if (px >= cardLeft && px <= cardRight) {
      // Master row (i=0 -> ry=by+148=204, row height=86)
      const masterY = by + 148;
      if (dev && py >= masterY && py < masterY + 86) {
        if (px >= muteSplitX) {
          return {
            kind: 'device-mute',
            targetId: dev.id,
            label: 'Click · Toggle Mute · Scroll · Adjust Volume',
          };
        }
        const val = clamp((px - sx) / sw, 0, 1) * snap.maxVolume;
        const pct = Math.round(dev.volume * 100);
        return {
          kind: 'device-slider',
          targetId: dev.id,
          value: val,
          label: `Scroll / Click · Master (${pct}%)`,
        };
      }

      // 5 App channels (i=1..5 -> ry=by+148 + (idx+1)*86)
      for (let idx = 0; idx < sessions.length; idx++) {
        const sess = sessions[idx];
        const ry = by + 148 + (idx + 1) * 86;
        if (py >= ry && py < ry + 86) {
          if (px >= muteSplitX) {
            return {
              kind: 'session-mute',
              targetId: sess.id,
              label: 'Click · Toggle Mute · Scroll · Adjust Volume',
            };
          }
          const val = clamp((px - sx) / sw, 0, 1) * snap.maxVolume;
          const pct = Math.round(sess.volume * 100);
          return {
            kind: 'session-slider',
            targetId: sess.id,
            value: val,
            label: `Scroll / Click · ${sess.name} (${pct}%)`,
          };
        }
      }
    }
    return { kind: 'none', label: '' };
  }

  // macOS MixerPanel.swift Popover: x=834, y=42, w=418, h=720, pad=16
  const x = 834;
  const y = 42;
  const w = 418;
  const pad = 16;
  const rx = x + pad; // 850
  const rw = w - pad * 2; // 386
  const sx = rx + 32; // 882
  const sw = rw - 34; // 352

  // "Add Device…" menu row (menuDivY = y+596 = 638, i=1 -> my = 638+24+32 = 694)
  const addDeviceCenterY = y + 596 + 24 + 32;
  if (
    px >= x + 8 &&
    px <= x + w - 8 &&
    py >= addDeviceCenterY - 16 &&
    py <= addDeviceCenterY + 16
  ) {
    return {
      kind: 'toggle-pairing',
      label: 'Click · Add Device… (Toggle Phone Pairing)',
    };
  }

  if (px >= rx && px <= rx + rw) {
    // Master DeviceRow (y+54 = 96, divider at y+124 = 166)
    const masterY = y + 54;
    if (dev && py >= masterY - 2 && py < y + 124) {
      if (px < sx) {
        return {
          kind: 'device-mute',
          targetId: dev.id,
          label: 'Click · Toggle Mute · Scroll · Adjust Volume',
        };
      }
      const val = clamp((px - sx) / sw, 0, 1) * snap.maxVolume;
      const pct = Math.round(dev.volume * 100);
      return {
        kind: 'device-slider',
        targetId: dev.id,
        value: val,
        label: `Scroll / Click · Master Output (${pct}%)`,
      };
    }

    // 5 SessionRow items (y+136 + idx*72)
    for (let idx = 0; idx < sessions.length; idx++) {
      const sess = sessions[idx];
      const ry = y + 136 + idx * 72;
      if (py >= ry && py < ry + 72) {
        if (px < sx) {
          return {
            kind: 'session-mute',
            targetId: sess.id,
            label: 'Click · Toggle Mute · Scroll · Adjust Volume',
          };
        }
        const val = clamp((px - sx) / sw, 0, 1) * snap.maxVolume;
        const pct = Math.round(sess.volume * 100);
        return {
          kind: 'session-slider',
          targetId: sess.id,
          value: val,
          label: `Scroll / Click · ${sess.name} (${pct}%)`,
        };
      }
    }
  }

  return { kind: 'none', label: '' };
}

const BOARD_LABELS: Record<BoardId, { name: string; shortName: string; mcu: string; isa: string; port: string }> = {
  stm32f411ce_blackpill: { name: 'STM32F411CE BlackPill', shortName: 'Black Pill F411', mcu: 'STM32F411', isa: 'Cortex-M4F', port: 'COM4' },
  stm32g474ce_weact: { name: 'STM32G474CE WeAct', shortName: 'WeAct G474', mcu: 'STM32G474', isa: 'Cortex-M4F', port: 'COM5' },
  rp2350_pico2_arm: { name: 'RP2350 Pico 2 (ARM)', shortName: 'Pico 2 ARM', mcu: 'RP2350', isa: 'Cortex-M33', port: 'COM6' },
  rp2350_pico2_riscv: { name: 'RP2350 Pico 2 (RV)', shortName: 'Pico 2 RV32', mcu: 'RP2350', isa: 'Hazard3 RV32', port: 'COM7' },
  esp32p4_pico: { name: 'ESP32-P4 Pico', shortName: 'ESP32-P4 Pico', mcu: 'ESP32-P4', isa: 'RV32IMFC', port: 'COM8' },
  esp32s3_feather: { name: 'ESP32-S3 Feather', shortName: 'ESP32-S3 Feather', mcu: 'ESP32-S3', isa: 'Xtensa LX7', port: 'COM9' },
};

const APP_GLYPHS: Record<string, { letter: string; bg: string }> = {
  'sess-music': { letter: '♫', bg: '#1db954' },
  'sess-browser': { letter: '◎', bg: '#0ea5e9' },
  'sess-call': { letter: '◈', bg: '#9333ea' },
  'sess-game': { letter: '▲', bg: '#f59e0b' },
  'sess-system': { letter: '⚙', bg: '#e11d48' },
};

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawTrafficLights(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  const colors = ['#ff5f57', '#febc2e', '#28c840'];
  colors.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(x + i * 16, y, 5, 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawThreeFaderIcon(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.6;
  const xs = [x, x + 6, x + 12];
  const knobs = [y + 5, y + 10, y + 3];
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(xs[i], y);
    ctx.lineTo(xs[i], y + 14);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(xs[i], knobs[i], 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSpeakerIcon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  muted: boolean,
  color: string,
): void {
  ctx.save();
  ctx.fillStyle = muted ? '#ef4444' : color;
  ctx.strokeStyle = muted ? '#ef4444' : color;
  ctx.lineWidth = 1.5;

  // Speaker cone
  ctx.beginPath();
  ctx.moveTo(x - 6, y - 3);
  ctx.lineTo(x - 2, y - 3);
  ctx.lineTo(x + 2, y - 6.5);
  ctx.lineTo(x + 2, y + 6.5);
  ctx.lineTo(x - 2, y + 3);
  ctx.lineTo(x - 6, y + 3);
  ctx.closePath();
  ctx.fill();

  if (muted) {
    // Red slash across speaker
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 7, y - 7);
    ctx.lineTo(x + 7, y + 7);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(x + 3.5, y, 4, -Math.PI * 0.35, Math.PI * 0.35);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + 4, y, 7, -Math.PI * 0.35, Math.PI * 0.35);
    ctx.stroke();
  }
  ctx.restore();
}

function truncateText(text: string, maxChars: number): string {
  return text.length <= maxChars ? text : `${text.slice(0, maxChars - 1)}…`;
}

export class MacScreenRenderer {
  public readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = MAC_WIDTH;
    this.canvas.height = MAC_HEIGHT;
    this.ctx = this.canvas.getContext('2d');
  }

  render(snap: VirtualDeckSnapshot, mode: WorldMode, timeSec: number): void {
    const ctx = this.ctx;
    if (!ctx) return;

    ctx.save();
    ctx.textBaseline = 'middle';

    if (mode === 'studio') {
      if (snap.hostPlatform === 'Windows') {
        this.renderWindows11Desktop(ctx, snap, timeSec);
      } else if (snap.hostPlatform === 'Linux') {
        this.renderLinuxGnomeDesktop(ctx, snap, timeSec);
      } else {
        this.renderMacOsDesktop(ctx, snap, timeSec);
      }
    } else if (mode === 'harness') {
      this.renderHarnessConsole(ctx, snap, timeSec);
    } else {
      this.renderFoundryWorkbench(ctx, snap, timeSec);
    }

    ctx.restore();
  }

  // =========================================================================
  // 1. AUTHENTIC macOS SEQUOIA/SONOMA DESKTOP + MixerPanel.swift POPOVER
  // =========================================================================
  private renderMacOsDesktop(
    ctx: CanvasRenderingContext2D,
    snap: VirtualDeckSnapshot,
    timeSec: number,
  ): void {
    // Rich dark architectural Sequoia-inspired wallpaper
    const bg = ctx.createLinearGradient(0, 0, MAC_WIDTH, MAC_HEIGHT);
    bg.addColorStop(0, '#09111f');
    bg.addColorStop(0.45, '#121b30');
    bg.addColorStop(0.8, '#0f1c2e');
    bg.addColorStop(1, '#080e1a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, MAC_WIDTH, MAC_HEIGHT);

    // Architectural light ribbons
    const ribA = ctx.createRadialGradient(290, 260, 20, 290, 260, 480);
    ribA.addColorStop(0, 'rgba(37, 99, 235, 0.22)');
    ribA.addColorStop(0.6, 'rgba(14, 165, 233, 0.08)');
    ribA.addColorStop(1, 'rgba(14, 165, 233, 0)');
    ctx.fillStyle = ribA;
    ctx.fillRect(0, 0, MAC_WIDTH, MAC_HEIGHT);

    const ribB = ctx.createRadialGradient(920, 560, 30, 920, 560, 440);
    ribB.addColorStop(0, 'rgba(16, 185, 129, 0.14)');
    ribB.addColorStop(0.55, 'rgba(99, 102, 241, 0.11)');
    ribB.addColorStop(1, 'rgba(99, 102, 241, 0)');
    ctx.fillStyle = ribB;
    ctx.fillRect(0, 0, MAC_WIDTH, MAC_HEIGHT);

    // Subtle dark mountain silhouette bands
    ctx.fillStyle = 'rgba(7, 12, 22, 0.45)';
    ctx.beginPath();
    ctx.moveTo(0, 620);
    ctx.quadraticCurveTo(320, 520, 660, 595);
    ctx.quadraticCurveTo(980, 665, MAC_WIDTH, 540);
    ctx.lineTo(MAC_WIDTH, MAC_HEIGHT);
    ctx.lineTo(0, MAC_HEIGHT);
    ctx.closePath();
    ctx.fill();

    // Translucent macOS Top Menu Bar (32px)
    ctx.fillStyle = 'rgba(20, 23, 30, 0.80)';
    ctx.fillRect(0, 0, MAC_WIDTH, 32);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
    ctx.fillRect(0, 31, MAC_WIDTH, 1);

    // Left menu items (Apple-style symbol + app menus)
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 15px system-ui, -apple-system, sans-serif';
    ctx.fillText('', 18, 16);
    ctx.font = '700 13.5px system-ui, -apple-system, sans-serif';
    ctx.fillText('Finder', 46, 16);
    ctx.fillStyle = '#d1d5db';
    ctx.font = '400 13px system-ui, -apple-system, sans-serif';
    ctx.fillText('File    Edit    View    Go    Window    Help', 108, 16);

    // Right status icons + highlighted 3-fader VMX Deck icon
    const iconBoxX = 1008;
    drawRoundedRect(ctx, iconBoxX, 4, 34, 24, 6);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.fill();
    drawThreeFaderIcon(ctx, iconBoxX + 11, 9, '#ffffff');

    // Wi-Fi + Battery + Clock
    ctx.fillStyle = '#e5e7eb';
    ctx.font = '500 12.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('Wi-Fi   100%   Tue 2:28 PM', MAC_WIDTH - 16, 16);
    ctx.textAlign = 'left';

    // Background audio app windows on the left
    this.renderMusicWindow(ctx, snap, timeSec, 34, 62, 372, 304);
    this.renderSafariWindow(ctx, snap, timeSec, 424, 62, 372, 304);
    this.renderCallWindow(ctx, snap, timeSec, 34, 388, 372, 318);
    this.renderTerminalWindow(ctx, snap, 424, 388, 372, 318, 'Terminal — vmx-deck --trace');

    // Subtle macOS Dock hint at bottom-left
    drawRoundedRect(ctx, 210, MAC_HEIGHT - 64, 412, 50, 16);
    ctx.fillStyle = 'rgba(30, 34, 44, 0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();
    const dockColors = ['#3b82f6', '#0ea5e9', '#1db954', '#9333ea', '#f59e0b', '#10b981', '#64748b'];
    dockColors.forEach((c, i) => {
      drawRoundedRect(ctx, 232 + i * 54, MAC_HEIGHT - 55, 34, 32, 9);
      ctx.fillStyle = c;
      ctx.fill();
    });

    // Anchored MixerPanel.swift Popover on Top-Right under Menu Bar icon
    this.renderMacMixerPopover(ctx, snap, 834, 42, 418, 720, iconBoxX + 17);
  }

  private renderMacMixerPopover(
    ctx: CanvasRenderingContext2D,
    snap: VirtualDeckSnapshot,
    x: number,
    y: number,
    w: number,
    h: number,
    caretX: number,
  ): void {
    // Little pointer triangle under menu bar icon
    ctx.fillStyle = 'rgba(30, 32, 38, 0.96)';
    ctx.beginPath();
    ctx.moveTo(caretX - 9, y);
    ctx.lineTo(caretX, y - 9);
    ctx.lineTo(caretX + 9, y);
    ctx.closePath();
    ctx.fill();

    // Frosted dark popover shell
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 12;
    drawRoundedRect(ctx, x, y, w, h, 12);
    ctx.fillStyle = 'rgba(30, 32, 38, 0.94)';
    ctx.fill();
    ctx.restore();

    drawRoundedRect(ctx, x, y, w, h, 12);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Header: "VMX Deck" + macOS output picker pill
    const pad = 16;
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 15px system-ui, -apple-system, sans-serif';
    ctx.fillText('VMX Deck', x + pad, y + 26);

    const dev = snap.devices.find((d) => d.isDefault) ?? snap.devices[0];
    const pickerW = 242;
    const pickerX = x + w - pad - pickerW;
    drawRoundedRect(ctx, pickerX, y + 13, pickerW, 26, 7);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#e5e7eb';
    ctx.font = '500 12px system-ui, -apple-system, sans-serif';
    ctx.fillText(truncateText(`${dev?.name ?? 'MacBook Pro Speakers'} (Default)`, 30), pickerX + 10, y + 26);
    ctx.fillStyle = '#9ca3af';
    ctx.textAlign = 'right';
    ctx.fillText('▾', pickerX + pickerW - 9, y + 26);
    ctx.textAlign = 'left';

    // Master DeviceRow (y + 52)
    if (dev) {
      this.renderMacMixerRow(
        ctx,
        x + pad,
        y + 54,
        w - pad * 2,
        'Master Output',
        dev.volume,
        dev.peak,
        dev.muted,
        snap.maxVolume,
        { letter: '♪', bg: '#2563eb' },
        true,
      );
    }

    // Subtle divider under Master
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(x + pad, y + 124, w - pad * 2, 1);

    // 5 SessionRow items
    snap.sessions.slice(0, 5).forEach((sess, idx) => {
      const ry = y + 136 + idx * 72;
      const glyph = APP_GLYPHS[sess.id] ?? { letter: '●', bg: sess.synthColor };
      this.renderMacMixerRow(
        ctx,
        x + pad,
        ry,
        w - pad * 2,
        sess.name,
        sess.volume,
        sess.peak,
        sess.muted,
        snap.maxVolume,
        glyph,
        false,
      );
    });

    // Divider -> Connections section
    const connDivY = y + 506;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
    ctx.fillRect(x + pad, connDivY, w - pad * 2, 1);

    ctx.fillStyle = '#9ca3af';
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.fillText('Connections', x + pad, connDivY + 18);

    const board = BOARD_LABELS[snap.activeBoard];
    // Hardware Deck connection row
    ctx.fillStyle = snap.linkState === 'READY' ? '#22c55e' : '#f59e0b';
    ctx.beginPath();
    ctx.arc(x + pad + 6, connDivY + 42, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#eef0f4';
    ctx.font = '500 12.5px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${board.shortName} · USB`, x + pad + 18, connDivY + 42);
    ctx.fillStyle = '#9ca3af';
    ctx.font = '500 11px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(snap.linkState, x + w - pad, connDivY + 42);
    ctx.textAlign = 'left';

    // Paired Phone Web Mixer connection row
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(x + pad + 6, connDivY + 66, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#eef0f4';
    ctx.font = '500 12.5px system-ui, -apple-system, sans-serif';
    ctx.fillText('iPhone Web Mixer · E2EE', x + pad + 18, connDivY + 66);
    ctx.fillStyle = '#a78bfa';
    ctx.font = '500 11px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`Code ${snap.pairingCode}`, x + w - pad, connDivY + 66);
    ctx.textAlign = 'left';

    // Divider -> Native macOS menu rows
    const menuDivY = y + 596;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
    ctx.fillRect(x + pad, menuDivY, w - pad * 2, 1);

    const menuItems: [string, string][] = [
      ['Settings…', '⌘,'],
      ['Add Device…', ''],
      ['Quit VMX Deck', '⌘Q'],
    ];
    menuItems.forEach(([label, shortcut], i) => {
      const my = menuDivY + 24 + i * 32;
      if (i === 0) {
        drawRoundedRect(ctx, x + 8, my - 13, w - 16, 26, 6);
        ctx.fillStyle = 'rgba(59, 130, 246, 0.24)';
        ctx.fill();
      }
      ctx.fillStyle = '#f3f4f6';
      ctx.font = '500 13px system-ui, -apple-system, sans-serif';
      ctx.fillText(label, x + pad + 4, my);
      if (shortcut) {
        ctx.fillStyle = '#9ca3af';
        ctx.font = '500 12px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(shortcut, x + w - pad - 4, my);
        ctx.textAlign = 'left';
      }
    });
  }

  private renderMacMixerRow(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    name: string,
    volume: number,
    peak: number,
    muted: boolean,
    maxVolume: number,
    icon: { letter: string; bg: string },
    isMaster: boolean,
  ): void {
    // 24px rounded app icon
    drawRoundedRect(ctx, x, y + 4, 24, 24, 6);
    ctx.fillStyle = icon.bg;
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 13px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(icon.letter, x + 12, y + 16.5);
    ctx.textAlign = 'left';

    // App name
    ctx.fillStyle = isMaster ? '#ffffff' : '#eef0f4';
    ctx.font = isMaster
      ? '600 13px system-ui, -apple-system, sans-serif'
      : '500 12.5px system-ui, -apple-system, sans-serif';
    ctx.fillText(truncateText(name, 26), x + 32, y + 16);

    // Percentage on far right
    const pct = Math.round(volume * 100);
    ctx.fillStyle = muted ? '#ef4444' : '#9ca3af';
    ctx.font = '500 12px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${pct}%`, x + w, y + 16);
    ctx.textAlign = 'left';

    // Speaker mute icon + macOS blue slider + 3px thin PeakMeter capsule right below
    const speakerX = x + 12;
    const sliderY = y + 42;
    drawSpeakerIcon(ctx, speakerX, sliderY, muted, '#9ca3af');

    const sx = x + 32;
    const sw = w - 34;
    const fillFrac = Math.max(0, Math.min(1, volume / maxVolume));
    const fillW = Math.round(sw * fillFrac);

    // macOS track (4px)
    drawRoundedRect(ctx, sx, sliderY - 2, sw, 4, 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fill();

    if (fillW > 0) {
      drawRoundedRect(ctx, sx, sliderY - 2, Math.max(4, fillW), 4, 2);
      ctx.fillStyle = muted ? '#6b7280' : '#0a84ff';
      ctx.fill();
    }

    // Crisp macOS circular white slider thumb
    const thumbX = Math.max(sx + 7, Math.min(sx + sw - 7, sx + fillW));
    ctx.fillStyle = muted ? '#d1d5db' : '#ffffff';
    ctx.beginPath();
    ctx.arc(thumbX, sliderY, 7, 0, Math.PI * 2);
    ctx.fill();

    // 3px thin blue/orange PeakMeter capsule right below slider
    const meterY = sliderY + 12;
    drawRoundedRect(ctx, sx, meterY, sw, 3, 1.5);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fill();

    const activePeak = muted ? 0 : Math.max(0, Math.min(1, peak));
    const meterW = Math.round(sw * activePeak);
    if (meterW > 1) {
      const pGrad = ctx.createLinearGradient(sx, meterY, sx + sw, meterY);
      pGrad.addColorStop(0, '#0a84ff');
      pGrad.addColorStop(0.75, '#38bdf8');
      pGrad.addColorStop(1, '#f97316');
      drawRoundedRect(ctx, sx, meterY, meterW, 3, 1.5);
      ctx.fillStyle = pGrad;
      ctx.fill();
    }
  }

  // =========================================================================
  // 2. AUTHENTIC WINDOWS 11 DESKTOP + WINUI 3 FlyoutWindow.xaml DARK MICA
  // =========================================================================
  private renderWindows11Desktop(
    ctx: CanvasRenderingContext2D,
    snap: VirtualDeckSnapshot,
    timeSec: number,
  ): void {
    // Deep blue-indigo Windows 11 Bloom abstract wallpaper
    const bg = ctx.createLinearGradient(0, 0, MAC_WIDTH, MAC_HEIGHT);
    bg.addColorStop(0, '#060c1f');
    bg.addColorStop(0.5, '#0b1838');
    bg.addColorStop(1, '#050b1c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, MAC_WIDTH, MAC_HEIGHT);

    // Layered abstract Bloom petals
    const petals: [number, number, number, string][] = [
      [430, 390, 320, 'rgba(37, 99, 235, 0.34)'],
      [540, 310, 260, 'rgba(56, 189, 248, 0.24)'],
      [340, 440, 240, 'rgba(99, 102, 241, 0.26)'],
      [490, 460, 210, 'rgba(14, 165, 233, 0.18)'],
    ];
    petals.forEach(([px, py, pr, col]) => {
      const g = ctx.createRadialGradient(px, py, 10, px, py, pr);
      g.addColorStop(0, col);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, MAC_WIDTH, MAC_HEIGHT);
    });

    // Subtle background audio windows on the left
    this.renderMusicWindow(ctx, snap, timeSec, 34, 46, 370, 312);
    this.renderSafariWindow(ctx, snap, timeSec, 422, 46, 370, 312);
    this.renderTerminalWindow(ctx, snap, 34, 378, 758, 342, 'Windows Terminal — vmx-deck-host.exe --trace');

    // Bottom Windows 11 Taskbar (52px tall)
    const tbY = MAC_HEIGHT - 52;
    ctx.fillStyle = 'rgba(24, 27, 34, 0.90)';
    ctx.fillRect(0, tbY, MAC_WIDTH, 52);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(0, tbY, MAC_WIDTH, 1);

    // Centered Start + pinned icons
    const centerStart = 510;
    // Windows 11 4-pane Start button
    const drawStartPane = (ox: number, oy: number) => {
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(ox, oy, 9, 9);
      ctx.fillStyle = '#60a5fa';
      ctx.fillRect(ox + 11, oy, 9, 9);
      ctx.fillStyle = '#2563eb';
      ctx.fillRect(ox, oy + 11, 9, 9);
      ctx.fillStyle = '#3b82f6';
      ctx.fillRect(ox + 11, oy + 11, 9, 9);
    };
    drawStartPane(centerStart, tbY + 16);

    const pinnedCols = ['#60a5fa', '#22c55e', '#f59e0b', '#a855f7', '#06b6d4'];
    pinnedCols.forEach((c, i) => {
      drawRoundedRect(ctx, centerStart + 42 + i * 42, tbY + 13, 26, 26, 6);
      ctx.fillStyle = c;
      ctx.fill();
    });

    // Bottom-right System Tray with highlighted VMX Deck tray icon + clock
    const trayIconX = 1114;
    drawRoundedRect(ctx, trayIconX, tbY + 10, 34, 32, 6);
    ctx.fillStyle = 'rgba(96, 205, 255, 0.22)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(96, 205, 255, 0.55)';
    ctx.lineWidth = 1;
    ctx.stroke();
    drawThreeFaderIcon(ctx, trayIconX + 11, tbY + 19, '#60cdff');

    ctx.fillStyle = '#e5e7eb';
    ctx.font = '500 12px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('2:28 PM', MAC_WIDTH - 18, tbY + 19);
    ctx.fillStyle = '#9ca3af';
    ctx.font = '400 11px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('12/29/2026', MAC_WIDTH - 18, tbY + 35);
    ctx.textAlign = 'left';

    // Anchored WinUI 3 FlyoutWindow.xaml Dark Mica Flyout right above System Tray
    this.renderWin11Flyout(ctx, snap, 824, 38, 434, 696);
  }

  private renderWin11Flyout(
    ctx: CanvasRenderingContext2D,
    snap: VirtualDeckSnapshot,
    x: number,
    y: number,
    w: number,
    h: number,
  ): void {
    // Dark Mica/Acrylic container (#202228 + subtle top white highlight)
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
    ctx.shadowBlur = 26;
    ctx.shadowOffsetY = 10;
    drawRoundedRect(ctx, x, y, w, h, 10);
    ctx.fillStyle = '#202228';
    ctx.fill();
    ctx.restore();

    drawRoundedRect(ctx, x, y, w, h, 10);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
    ctx.lineWidth = 1;
    ctx.stroke();
    // Subtle Mica top sheen
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.fillRect(x + 12, y + 1, w - 24, 1);

    const pad = 18;
    // Header: "VMX Deck" + stretched Fluent ComboBox
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 15px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('VMX Deck', x + pad, y + 28);

    const comboX = x + pad + 92;
    const comboW = w - pad * 2 - 92;
    drawRoundedRect(ctx, comboX, y + 13, comboW, 30, 5);
    ctx.fillStyle = '#2b2e36';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();
    // Bottom Fluent accent focus line
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.fillRect(comboX + 1, y + 42, comboW - 2, 1);

    ctx.fillStyle = '#f3f4f6';
    ctx.font = '400 12.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('Speakers (Realtek Audio)', comboX + 11, y + 28);
    ctx.fillStyle = '#9ca3af';
    ctx.textAlign = 'right';
    ctx.fillText('▾', comboX + comboW - 10, y + 28);
    ctx.textAlign = 'left';

    // MasterRow
    const dev = snap.devices.find((d) => d.isDefault) ?? snap.devices[0];
    if (dev) {
      this.renderWin11MixerRow(
        ctx,
        x + pad,
        y + 58,
        w - pad * 2,
        'Master Volume',
        dev.volume,
        dev.peak,
        dev.muted,
        snap.maxVolume,
        true,
      );
    }

    // 5 AppRows
    snap.sessions.slice(0, 5).forEach((sess, idx) => {
      const ry = y + 134 + idx * 72;
      this.renderWin11MixerRow(
        ctx,
        x + pad,
        ry,
        w - pad * 2,
        sess.name,
        sess.volume,
        sess.peak,
        sess.muted,
        snap.maxVolume,
        false,
      );
    });

    // Divider -> Connections stack
    const divY = y + 506;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
    ctx.fillRect(x + pad, divY, w - pad * 2, 1);

    ctx.fillStyle = '#9ca3af';
    ctx.font = '600 11.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('Connections', x + pad, divY + 20);

    const board = BOARD_LABELS[snap.activeBoard];
    // Connection 1: Hardware deck COM port
    drawRoundedRect(ctx, x + pad, divY + 36, w - pad * 2, 34, 6);
    ctx.fillStyle = '#272a32';
    ctx.fill();
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(x + pad + 14, divY + 53, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f3f4f6';
    ctx.font = '500 12.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`${board.shortName} · ${board.port}`, x + pad + 26, divY + 53);
    ctx.fillStyle = '#60cdff';
    ctx.font = '600 11px Consolas, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(snap.linkState, x + w - pad - 12, divY + 53);
    ctx.textAlign = 'left';

    // Connection 2: Phone WebSocket E2EE
    drawRoundedRect(ctx, x + pad, divY + 78, w - pad * 2, 34, 6);
    ctx.fillStyle = '#272a32';
    ctx.fill();
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(x + pad + 14, divY + 95, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f3f4f6';
    ctx.font = '500 12.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('Phone · WebSocket E2EE', x + pad + 26, divY + 95);
    ctx.fillStyle = '#c084fc';
    ctx.font = '600 11px Consolas, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(snap.pairingCode, x + w - pad - 12, divY + 95);
    ctx.textAlign = 'left';

    // Bottom Fluent HyperlinkButton footer: Settings…  Add Device…  |  Quit
    const footY = y + h - 30;
    ctx.fillStyle = '#60cdff';
    ctx.font = '500 13px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('Settings…', x + pad, footY);
    ctx.fillText('Add Device…', x + pad + 82, footY);
    ctx.textAlign = 'right';
    ctx.fillText('Quit', x + w - pad, footY);
    ctx.textAlign = 'left';
  }

  private renderWin11MixerRow(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    name: string,
    volume: number,
    peak: number,
    muted: boolean,
    maxVolume: number,
    isMaster: boolean,
  ): void {
    // Row title + percentage
    ctx.fillStyle = isMaster ? '#ffffff' : '#e5e7eb';
    ctx.font = isMaster
      ? '600 13px "Segoe UI", system-ui, sans-serif'
      : '400 12.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(truncateText(name, 30), x + 36, y + 14);

    const pct = Math.round(volume * 100);
    ctx.fillStyle = muted ? '#f87171' : '#d1d5db';
    ctx.font = '500 12px Consolas, "Segoe UI", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${pct}%`, x + w, y + 14);
    ctx.textAlign = 'left';

    // Fluent mute button box on left
    drawRoundedRect(ctx, x, y + 22, 28, 28, 5);
    ctx.fillStyle = muted ? 'rgba(239, 68, 68, 0.22)' : 'rgba(255, 255, 255, 0.05)';
    ctx.fill();
    drawSpeakerIcon(ctx, x + 14, y + 36, muted, '#e5e7eb');

    // Fluent cyan-blue slider (#60cdff)
    const sx = x + 36;
    const sw = w - 38;
    const sy = y + 36;
    const fillFrac = Math.max(0, Math.min(1, volume / maxVolume));
    const fillW = Math.round(sw * fillFrac);

    drawRoundedRect(ctx, sx, sy - 2, sw, 4, 2);
    ctx.fillStyle = '#3c404b';
    ctx.fill();

    if (fillW > 0) {
      drawRoundedRect(ctx, sx, sy - 2, Math.max(4, fillW), 4, 2);
      ctx.fillStyle = muted ? '#6b7280' : '#60cdff';
      ctx.fill();
    }

    // Windows 11 dual-ring thumb (outer dark circle + inner cyan dot)
    const tx = Math.max(sx + 8, Math.min(sx + sw - 8, sx + fillW));
    ctx.fillStyle = '#454954';
    ctx.beginPath();
    ctx.arc(tx, sy, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = muted ? '#9ca3af' : '#60cdff';
    ctx.beginPath();
    ctx.arc(tx, sy, 5, 0, Math.PI * 2);
    ctx.fill();

    // Thin Fluent peak meter directly beneath slider
    const my = sy + 14;
    drawRoundedRect(ctx, sx, my, sw, 3, 1.5);
    ctx.fillStyle = '#2d313a';
    ctx.fill();
    const activePeak = muted ? 0 : Math.max(0, Math.min(1, peak));
    const mw = Math.round(sw * activePeak);
    if (mw > 1) {
      ctx.fillStyle = activePeak > 0.8 ? '#f59e0b' : '#60cdff';
      drawRoundedRect(ctx, sx, my, mw, 3, 1.5);
      ctx.fill();
    }
  }

  // =========================================================================
  // 3. AUTHENTIC UBUNTU / GNOME DESKTOP (PIPEWIRE + >100% BOOST WEB MIXER)
  // =========================================================================
  private renderLinuxGnomeDesktop(
    ctx: CanvasRenderingContext2D,
    snap: VirtualDeckSnapshot,
    timeSec: number,
  ): void {
    // Ubuntu aubergine/dark-slate gradient wallpaper
    const bg = ctx.createLinearGradient(0, 0, MAC_WIDTH, MAC_HEIGHT);
    bg.addColorStop(0, '#1a0c1e');
    bg.addColorStop(0.5, '#25102b');
    bg.addColorStop(1, '#0e1320');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, MAC_WIDTH, MAC_HEIGHT);

    const glow = ctx.createRadialGradient(480, 380, 20, 480, 380, 500);
    glow.addColorStop(0, 'rgba(233, 84, 32, 0.24)');
    glow.addColorStop(0.6, 'rgba(119, 33, 111, 0.16)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, MAC_WIDTH, MAC_HEIGHT);

    // Top GNOME Shell black panel (30px)
    ctx.fillStyle = '#0d0e12';
    ctx.fillRect(0, 0, MAC_WIDTH, 30);
    ctx.fillStyle = '#f3f4f6';
    ctx.font = '600 12.5px system-ui, sans-serif';
    ctx.fillText('Activities', 16, 15);
    ctx.textAlign = 'center';
    ctx.fillText('Dec 29   14:28', MAC_WIDTH / 2, 15);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#d1d5db';
    ctx.fillText('PipeWire 1.2  •  150% Boost  •  en', MAC_WIDTH - 16, 15);
    ctx.textAlign = 'left';

    // Left Window: GNOME Terminal running vmx-deck server --max-volume 150
    const tx = 34;
    const ty = 56;
    const tw = 696;
    const th = 708;
    drawRoundedRect(ctx, tx, ty, tw, th, 12);
    ctx.fillStyle = '#141118';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // GNOME titlebar
    ctx.fillStyle = '#241f29';
    drawRoundedRect(ctx, tx, ty, tw, 36, 12);
    ctx.fill();
    ctx.fillRect(tx, ty + 24, tw, 12);
    ctx.fillStyle = '#e5e7eb';
    ctx.font = '600 12.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('kyle@ubuntu-studio: ~/vmx-deck', tx + tw / 2, ty + 18);
    ctx.textAlign = 'left';

    const logs = [
      { c: '#4ade80', t: '$ vmx-deck server --max-volume 150 --web-port 8765' },
      { c: '#94a3b8', t: '[vmx::linux] dlopen("libpulse.so.0") -> PipeWire pulse-compat OK' },
      { c: '#38bdf8', t: '[vmx::linux] max_volume=1.50 (UQ1.15 0xC000 software boost enabled)' },
      { c: '#a78bfa', t: `[web_service] listening http://0.0.0.0:8765 (WASM 60 KB, E2EE XChaCha20)` },
      { c: '#22c55e', t: `[host_service] USB deck ${BOARD_LABELS[snap.activeBoard].shortName} linked (COBS+CRC16)` },
      { c: '#f59e0b', t: `[server_core] SERVER_HELLO maxVol=150% (0xC000) devices=${snap.devices.length} sessions=${snap.sessions.length}` },
    ];
    logs.forEach((l, i) => {
      ctx.fillStyle = l.c;
      ctx.font = '500 12.5px ui-monospace, "Ubuntu Mono", monospace';
      ctx.fillText(l.t, tx + 18, ty + 62 + i * 24);
    });

    // Live packet tail in terminal
    ctx.fillStyle = '#e95420';
    ctx.font = '700 11.5px ui-monospace, monospace';
    ctx.fillText('── LIVE WIRE & PIPEWIRE STREAM LOG ──────────────────────────────────', tx + 18, ty + 220);

    const pkts = snap.recentPackets.slice(-16);
    pkts.forEach((p, idx) => {
      const py = ty + 246 + idx * 27;
      ctx.fillStyle = '#64748b';
      ctx.font = '400 11.5px ui-monospace, monospace';
      ctx.fillText(`[${String(p.timestampMs).padStart(6, '0')}ms]`, tx + 18, py);
      ctx.fillStyle = p.encrypted ? '#c084fc' : '#38bdf8';
      ctx.font = '700 11.5px ui-monospace, monospace';
      ctx.fillText(`${p.msgHex} ${p.msgType.padEnd(20)}`, tx + 104, py);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '400 11.5px ui-monospace, monospace';
      ctx.fillText(truncateText(p.summary, 42), tx + 318, py);
    });

    // Right Window: Desktop Browser Preview of Web Mixer showing crimson >100% boost!
    const bx = 754;
    const by = 56;
    const bw = 492;
    const bh = 708;
    drawRoundedRect(ctx, bx, by, bw, bh, 12);
    ctx.fillStyle = '#16181d';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Browser bar
    ctx.fillStyle = '#20232a';
    ctx.fillRect(bx + 1, by + 1, bw - 2, 44);
    drawRoundedRect(ctx, bx + 16, by + 9, bw - 32, 26, 13);
    ctx.fillStyle = '#16181d';
    ctx.fill();
    ctx.fillStyle = '#9aa1ad';
    ctx.font = '500 12px system-ui, sans-serif';
    ctx.fillText('🔒  http://localhost:8765 — VMX Deck Web Mixer (Linux 150%)', bx + 30, by + 22);

    // Web Mixer Header
    ctx.fillStyle = '#eef0f4';
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.fillText('VMX Deck', bx + 20, by + 72);
    drawRoundedRect(ctx, bx + bw - 110, by + 60, 90, 24, 12);
    ctx.fillStyle = 'rgba(34, 165, 89, 0.22)';
    ctx.fill();
    ctx.fillStyle = '#22a559';
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Connected', bx + bw - 65, by + 72);
    ctx.textAlign = 'left';

    // Device Card with crimson >100% loud pill demo
    drawRoundedRect(ctx, bx + 16, by + 100, bw - 32, bh - 120, 14);
    ctx.fillStyle = '#20232a';
    ctx.fill();
    ctx.strokeStyle = '#2e323b';
    ctx.stroke();

    ctx.fillStyle = '#9aa1ad';
    ctx.font = '600 11.5px system-ui, sans-serif';
    ctx.fillText('PIPEWIRE BUILT-IN AUDIO', bx + 32, by + 124);

    const rows = [
      {
        name: 'Master',
        vol: snap.devices[0]?.volume ?? 1.15,
        peak: snap.devices[0]?.peak ?? 0.45,
        muted: snap.devices[0]?.muted ?? false,
      },
      ...snap.sessions.slice(0, 5).map((s, idx) => ({
        name: s.name,
        // Ensure at least one session visually highlights the Linux >100% boost badge if boosted
        vol: idx === 0 && s.volume <= 1.0 ? Math.min(1.5, 1.25 + 0.05 * Math.sin(timeSec)) : s.volume,
        peak: s.peak,
        muted: s.muted,
      })),
    ];

    rows.forEach((r, i) => {
      const ry = by + 148 + i * 86;
      if (i > 0) {
        ctx.fillStyle = '#2e323b';
        ctx.fillRect(bx + 17, ry - 4, bw - 34, 1);
      }
      ctx.fillStyle = '#eef0f4';
      ctx.font = i === 0 ? '650 14px system-ui, sans-serif' : '500 13.5px system-ui, sans-serif';
      ctx.fillText(truncateText(r.name, 26), bx + 32, ry + 16);

      const pct = Math.round(r.vol * 100);
      const isLoud = pct > 100;
      if (isLoud) {
        drawRoundedRect(ctx, bx + bw - 144, ry + 6, 52, 20, 4);
        ctx.fillStyle = 'rgba(217, 58, 58, 0.24)';
        ctx.fill();
        ctx.fillStyle = '#d93a3a';
        ctx.font = '700 12px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${pct}%`, bx + bw - 118, ry + 16.5);
        ctx.textAlign = 'left';
      } else {
        ctx.fillStyle = '#9aa1ad';
        ctx.font = '500 12px ui-monospace, monospace';
        ctx.textAlign = 'right';
        ctx.fillText(`${pct}%`, bx + bw - 96, ry + 16);
        ctx.textAlign = 'left';
      }

      // Slider
      const sx = bx + 32;
      const sw = bw - 144;
      const fillW = Math.round(sw * Math.min(1, r.vol / 1.5));
      drawRoundedRect(ctx, sx, ry + 38, sw, 8, 4);
      ctx.fillStyle = '#2e323b';
      ctx.fill();
      drawRoundedRect(ctx, sx, ry + 38, Math.max(8, fillW), 8, 4);
      ctx.fillStyle = r.muted ? '#6b7280' : isLoud ? '#d93a3a' : '#4f8cff';
      ctx.fill();

      // 100% tick mark on 150% scale
      const tick100 = sx + Math.round((sw * 1.0) / 1.5);
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(tick100, ry + 36, 2, 12);

      // Thumb
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(Math.max(sx + 10, Math.min(sx + sw - 10, sx + fillW)), ry + 42, 9.5, 0, Math.PI * 2);
      ctx.fill();

      // Peak bar
      drawRoundedRect(ctx, sx, ry + 58, sw, 4, 2);
      ctx.fillStyle = '#2e323b';
      ctx.fill();
      if (!r.muted && r.peak > 0.01) {
        drawRoundedRect(ctx, sx, ry + 58, Math.round(sw * Math.min(1, r.peak)), 4, 2);
        ctx.fillStyle = r.peak > 0.8 ? '#e0a100' : '#22a559';
        ctx.fill();
      }

      // Mute button
      const mbx = bx + bw - 96;
      drawRoundedRect(ctx, mbx, ry + 20, 62, 38, 10);
      ctx.fillStyle = r.muted ? '#d93a3a' : 'transparent';
      ctx.fill();
      ctx.strokeStyle = r.muted ? '#d93a3a' : '#2e323b';
      ctx.stroke();
      ctx.fillStyle = r.muted ? '#ffffff' : '#eef0f4';
      ctx.font = '500 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(r.muted ? 'Muted' : 'Mute', mbx + 31, ry + 39);
      ctx.textAlign = 'left';
    });
  }

  // =========================================================================
  // SUB-WINDOWS FOR STUDIO DESKTOPS
  // =========================================================================
  private renderMusicWindow(
    ctx: CanvasRenderingContext2D,
    snap: VirtualDeckSnapshot,
    timeSec: number,
    x: number,
    y: number,
    w: number,
    h: number,
  ): void {
    const sess = snap.sessions.find((s) => s.id === 'sess-music');
    drawRoundedRect(ctx, x, y, w, h, 12);
    ctx.fillStyle = 'rgba(15, 22, 34, 0.90)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(34, 197, 94, 0.30)';
    ctx.lineWidth = 1;
    ctx.stroke();

    drawTrafficLights(ctx, x + 18, y + 18);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.fillText('Music — Lo-Fi Synth', x + 74, y + 18);

    ctx.fillStyle = '#22c55e';
    ctx.font = '700 15px system-ui, -apple-system, sans-serif';
    ctx.fillText('Midnight Studio Rhodes', x + 20, y + 60);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 11.5px ui-monospace, Menlo, monospace';
    ctx.fillText(`PID ${sess?.pid ?? 4102} • Fmaj7–Em7–Dm7–Cmaj7`, x + 20, y + 82);

    const waveY = y + 170;
    const amp = sess && !sess.muted ? 16 + sess.peak * 48 : 2;
    ctx.strokeStyle = sess?.muted ? '#475569' : '#22c55e';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let px = 0; px < w - 40; px += 4) {
      const norm = px / (w - 40);
      const env = Math.sin(norm * Math.PI);
      const wy =
        waveY +
        Math.sin(norm * 20 + timeSec * 5.2) * amp * env +
        Math.cos(norm * 9 - timeSec * 3.1) * (amp * 0.4) * env;
      if (px === 0) ctx.moveTo(x + 20 + px, wy);
      else ctx.lineTo(x + 20 + px, wy);
    }
    ctx.stroke();

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x + 20, y + h - 46, w - 40, 6);
    const prog = ((timeSec * 0.04) % 1) * (w - 40);
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(x + 20, y + h - 46, prog, 6);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 11px ui-monospace, Menlo, monospace';
    ctx.fillText(
      sess?.muted ? 'MUTED BY DECK' : `LEVEL ${Math.round((sess?.volume ?? 0) * 100)}%`,
      x + 20,
      y + h - 22,
    );
  }

  private renderSafariWindow(
    ctx: CanvasRenderingContext2D,
    snap: VirtualDeckSnapshot,
    timeSec: number,
    x: number,
    y: number,
    w: number,
    h: number,
  ): void {
    const sess = snap.sessions.find((s) => s.id === 'sess-browser');
    drawRoundedRect(ctx, x, y, w, h, 12);
    ctx.fillStyle = 'rgba(15, 22, 34, 0.90)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.30)';
    ctx.lineWidth = 1;
    ctx.stroke();

    drawTrafficLights(ctx, x + 18, y + 18);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.fillText('Safari — Synthwave Radio', x + 74, y + 18);

    drawRoundedRect(ctx, x + 18, y + 38, w - 36, 24, 7);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.font = '500 11px ui-monospace, Menlo, monospace';
    ctx.fillText('https://synthwave.studio/live', x + 30, y + 50);

    const barCount = 18;
    const barW = Math.floor((w - 52) / barCount) - 3;
    const baseLine = y + 236;
    const level = sess && !sess.muted ? Math.max(0.08, sess.peak) : 0.03;

    for (let i = 0; i < barCount; i++) {
      const wave = 0.45 + 0.55 * Math.abs(Math.sin(timeSec * 4.5 + i * 0.65));
      const bh = Math.round(132 * level * wave);
      const bx = x + 26 + i * (barW + 3);
      ctx.fillStyle = sess?.muted ? '#334155' : i > 12 ? '#a855f7' : '#38bdf8';
      ctx.fillRect(bx, baseLine - bh, barW, bh);
    }

    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 10.5px ui-monospace, Menlo, monospace';
    ctx.fillText('WebKit PID attribution -> Safari.app', x + 20, y + h - 22);
  }

  private renderCallWindow(
    ctx: CanvasRenderingContext2D,
    snap: VirtualDeckSnapshot,
    timeSec: number,
    x: number,
    y: number,
    w: number,
    h: number,
  ): void {
    const sess = snap.sessions.find((s) => s.id === 'sess-call');
    drawRoundedRect(ctx, x, y, w, h, 12);
    ctx.fillStyle = 'rgba(15, 22, 34, 0.90)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(168, 85, 247, 0.30)';
    ctx.lineWidth = 1;
    ctx.stroke();

    drawTrafficLights(ctx, x + 18, y + 18);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.fillText('Meet — Studio Standup', x + 74, y + 18);

    const cx = x + w / 2;
    const cy = y + 132;
    const peak = sess && !sess.muted ? sess.peak : 0;

    ctx.strokeStyle = `rgba(168, 85, 247, ${(0.25 + peak * 0.65).toFixed(2)})`;
    ctx.lineWidth = 3 + peak * 9;
    ctx.beginPath();
    ctx.arc(cx, cy, 48 + peak * 14, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#1e1b4b';
    ctx.beginPath();
    ctx.arc(cx, cy, 44, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#e9d5ff';
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('VMX', cx, cy);
    ctx.textAlign = 'left';

    const oy = y + 236;
    ctx.strokeStyle = sess?.muted ? '#475569' : '#a855f7';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let px = 0; px < w - 40; px += 4) {
      const norm = px / (w - 40);
      const val = Math.sin(norm * 30 + timeSec * 12) * peak * 28 * Math.sin(norm * Math.PI);
      if (px === 0) ctx.moveTo(x + 20 + px, oy + val);
      else ctx.lineTo(x + 20 + px, oy + val);
    }
    ctx.stroke();

    ctx.fillStyle = '#c084fc';
    ctx.font = '500 10.5px ui-monospace, Menlo, monospace';
    ctx.fillText('CoreAudio Process Tap • Voice Band', x + 20, y + h - 22);
  }

  private renderTerminalWindow(
    ctx: CanvasRenderingContext2D,
    snap: VirtualDeckSnapshot,
    x: number,
    y: number,
    w: number,
    h: number,
    title: string,
  ): void {
    drawRoundedRect(ctx, x, y, w, h, 12);
    ctx.fillStyle = 'rgba(8, 12, 22, 0.94)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
    ctx.lineWidth = 1;
    ctx.stroke();

    drawTrafficLights(ctx, x + 18, y + 18);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 11.5px ui-monospace, Menlo, monospace';
    ctx.fillText(title, x + 74, y + 18);

    ctx.fillStyle = '#22c55e';
    ctx.font = '600 11px ui-monospace, Menlo, monospace';
    ctx.fillText(`$ vmx-deck --cobs-trace (${snap.linkState})`, x + 16, y + 48);

    const maxRows = Math.floor((h - 76) / 22);
    const packets = snap.recentPackets.slice(-maxRows);
    packets.forEach((pkt, idx) => {
      const py = y + 74 + idx * 22;
      const dirTag =
        pkt.direction === 'deck-to-host'
          ? 'RX'
          : pkt.direction === 'host-to-deck'
            ? 'TX'
            : 'WB';
      ctx.fillStyle = pkt.encrypted
        ? '#c084fc'
        : dirTag === 'RX'
          ? '#38bdf8'
          : '#34d399';
      ctx.font = '700 10.5px ui-monospace, Menlo, monospace';
      ctx.fillText(`${dirTag} ${pkt.msgHex}`, x + 16, py);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '400 10.5px ui-monospace, Menlo, monospace';
      const maxChars = Math.floor((w - 92) / 6.5);
      const label = `${pkt.msgType} ${pkt.summary}`;
      ctx.fillText(truncateText(label, maxChars), x + 78, py);
    });
  }

  // =========================================================================
  // 4. HARNESS CONSOLE (SCALED CLEANLY TO 1280 x 800)
  // =========================================================================
  private renderHarnessConsole(
    ctx: CanvasRenderingContext2D,
    snap: VirtualDeckSnapshot,
    timeSec: number,
  ): void {
    ctx.fillStyle = '#060b14';
    ctx.fillRect(0, 0, MAC_WIDTH, MAC_HEIGHT);

    // Subtle engineering grid
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.06)';
    ctx.lineWidth = 1;
    for (let gx = 0; gx < MAC_WIDTH; gx += 40) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, MAC_HEIGHT);
      ctx.stroke();
    }
    for (let gy = 0; gy < MAC_HEIGHT; gy += 40) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(MAC_WIDTH, gy);
      ctx.stroke();
    }

    // Top console bar
    ctx.fillStyle = '#0c1627';
    ctx.fillRect(0, 0, MAC_WIDTH, 52);
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(0, 51, MAC_WIDTH, 2);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 18px ui-monospace, Menlo, monospace';
    ctx.fillText('RENODE HIL + 5-TIER CI & LIBFUZZER CONSOLE', 24, 26);

    ctx.fillStyle = '#22d3ee';
    ctx.font = '700 14px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(
      `TARGET: ${snap.activeBoard}  |  DMA DIFF: ${snap.stripDiffSavingsPct.toFixed(1)}%`,
      MAC_WIDTH - 24,
      26,
    );
    ctx.textAlign = 'left';

    // Left top: 6-Board Renode E2E Matrix
    drawRoundedRect(ctx, 24, 72, 614, 344, 12);
    ctx.fillStyle = '#0a1220';
    ctx.fill();
    ctx.strokeStyle = '#1e3a5f';
    ctx.stroke();

    ctx.fillStyle = '#38bdf8';
    ctx.font = '700 14px ui-monospace, Menlo, monospace';
    ctx.fillText('6-BOARD RENODE E2E MATRIX (10-CHECK + BOOT E1-E14)', 44, 100);

    const boardIds = Object.keys(BOARD_LABELS) as BoardId[];
    boardIds.forEach((id, idx) => {
      const by = 130 + idx * 45;
      const active = id === snap.activeBoard;
      const info = BOARD_LABELS[id];

      ctx.fillStyle = active ? '#132842' : '#0d1729';
      ctx.fillRect(42, by, 578, 37);
      if (active) {
        ctx.fillStyle = '#22d3ee';
        ctx.fillRect(42, by, 5, 37);
      }

      ctx.fillStyle = active ? '#f8fafc' : '#cbd5e1';
      ctx.font = active ? '700 13.5px ui-monospace, Menlo, monospace' : '400 13.5px ui-monospace, Menlo, monospace';
      ctx.fillText(info.name, 58, by + 18.5);

      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 12.5px ui-monospace, Menlo, monospace';
      ctx.fillText(info.isa, 336, by + 18.5);

      const status = active
        ? snap.bootloaderState === 'APP_CONFIRMED'
          ? 'ACTIVE • PASS'
          : snap.bootloaderState
        : 'VERIFIED';
      ctx.fillStyle =
        active && snap.bootloaderState === 'SIGNATURE_REJECTED'
          ? '#ef4444'
          : active
            ? '#22d3ee'
            : '#22c55e';
      ctx.font = '700 12.5px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(status, 608, by + 18.5);
      ctx.textAlign = 'left';
    });

    // Right top: LibFuzzer & 5-Tier CI
    drawRoundedRect(ctx, 660, 72, 596, 344, 12);
    ctx.fillStyle = '#0a1220';
    ctx.fill();
    ctx.strokeStyle = '#3b245c';
    ctx.stroke();

    ctx.fillStyle = '#c084fc';
    ctx.font = '700 14px ui-monospace, Menlo, monospace';
    ctx.fillText('LIBFUZZER & 5-TIER CI ENGINE (56 TARGETS · 0 CRASHES)', 680, 100);

    const fuzzers = [
      { name: 'df01_decode / df03_frame (COBS+CRC16)', baseExec: 48200, cov: 96.4, color: '#22c55e' },
      { name: 'df04..df06 server_core + convergence', baseExec: 39400, cov: 94.8, color: '#38bdf8' },
      { name: 'embr f01..f12 boot Ed25519 + 1M cuts', baseExec: 14800, cov: 100.0, color: '#f59e0b' },
      { name: 'df13_web_client + embr f18..f22 E2EE', baseExec: 27900, cov: 95.2, color: '#c084fc' },
    ];

    fuzzers.forEach((f, idx) => {
      const fy = 138 + idx * 66;
      const jitter = Math.round(Math.sin(timeSec * 3.7 + idx * 1.4) * 1450);
      const execPerSec = f.baseExec + jitter;

      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 13px ui-monospace, Menlo, monospace';
      ctx.fillText(f.name, 680, fy);

      ctx.fillStyle = f.color;
      ctx.font = '700 12.5px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`${execPerSec.toLocaleString()} exec/s  •  ${f.cov.toFixed(1)}% cov`, 1236, fy);
      ctx.textAlign = 'left';

      ctx.fillStyle = '#1e293b';
      ctx.fillRect(680, fy + 18, 556, 12);
      const pulseW = Math.round(556 * (f.cov / 100));
      ctx.fillStyle = f.color;
      ctx.fillRect(680, fy + 18, pulseW, 12);
    });

    // Bottom: Live UART Packet & Bootloader Log
    drawRoundedRect(ctx, 24, 436, 1232, 340, 12);
    ctx.fillStyle = '#070c16';
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.stroke();

    ctx.fillStyle = '#f59e0b';
    ctx.font = '700 14.5px ui-monospace, Menlo, monospace';
    ctx.fillText(
      `EMBR BOOTLOADER: ${snap.bootloaderState} (${Math.round(snap.bootloaderProgress)}%) — ${snap.bootloaderMessage}`,
      44,
      466,
    );

    const packets = snap.recentPackets.slice(-11);
    packets.forEach((pkt, idx) => {
      const py = 502 + idx * 24;
      ctx.fillStyle = '#64748b';
      ctx.font = '400 12.5px ui-monospace, Menlo, monospace';
      ctx.fillText(`[${String(pkt.timestampMs).padStart(6, '0')}ms]`, 44, py);

      ctx.fillStyle = pkt.direction.includes('deck-to-host') ? '#38bdf8' : '#22c55e';
      ctx.font = '700 12.5px ui-monospace, Menlo, monospace';
      ctx.fillText(pkt.direction.padEnd(13), 160, py);

      ctx.fillStyle = '#f8fafc';
      ctx.fillText(`${pkt.msgHex} ${pkt.msgType.padEnd(21)}`, 306, py);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '400 12.5px ui-monospace, Menlo, monospace';
      ctx.fillText(pkt.summary, 576, py);
    });
  }

  // =========================================================================
  // 5. FOUNDRY WORKBENCH (SCALED CLEANLY TO 1280 x 800)
  // =========================================================================
  private renderFoundryWorkbench(
    ctx: CanvasRenderingContext2D,
    snap: VirtualDeckSnapshot,
    timeSec: number,
  ): void {
    ctx.fillStyle = '#080c15';
    ctx.fillRect(0, 0, MAC_WIDTH, MAC_HEIGHT);

    // Header
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, MAC_WIDTH, 54);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 53, MAC_WIDTH, 2);

    ctx.fillStyle = '#fef3c7';
    ctx.font = '700 18px ui-monospace, Menlo, monospace';
    ctx.fillText('VMX-DECK FOUNDRY  •  16 Composable CMake Targets & vmxdeck.py TUI', 24, 27);

    ctx.fillStyle = '#34d399';
    ctx.font = '700 13.5px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'right';
    ctx.fillText('SPDX 2.3 SBOM: VERIFIED', MAC_WIDTH - 24, 27);
    ctx.textAlign = 'left';

    // Left panel: CMake Target Dependency Graph
    drawRoundedRect(ctx, 24, 76, 608, 698, 12);
    ctx.fillStyle = '#0c1322';
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.stroke();

    ctx.fillStyle = '#38bdf8';
    ctx.font = '700 14.5px ui-monospace, Menlo, monospace';
    ctx.fillText('ACTIVE PRESET & 5-TIER TARGET GRAPH (vmxdeck.py)', 46, 106);

    const nodes = [
      { x: 176, y: 146, w: 304, h: 78, title: 'Tier 4: Desktop / WASM / Firmware', sub: 'SwiftUI + WinUI3 + 60KB WASM + 6 MCUs', color: '#38bdf8' },
      { x: 52, y: 298, w: 248, h: 88, title: 'Tier 3: app_core / host_service', sub: `${snap.hostPlatform} + Crow WS + server_core`, color: '#22c55e' },
      { x: 350, y: 298, w: 248, h: 88, title: 'Tier 2: vmx::core + client_core', sub: 'WASAPI/CoreAudio/PipeWire + UQ1.15', color: '#f59e0b' },
      { x: 52, y: 462, w: 248, h: 84, title: 'Tier 1: embr::link + boot + drv', sub: 'X25519/XChaCha20 + Ed25519 + 8 drv', color: '#a855f7' },
      { x: 350, y: 462, w: 248, h: 84, title: 'Tier 0: embr::os + hal + codec', sub: `17 HALs (${BOARD_LABELS[snap.activeBoard].mcu}) + COBS`, color: '#fb7185' },
    ];

    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2.4;
    const drawEdge = (x1: number, y1: number, x2: number, y2: number): void => {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    };
    drawEdge(328, 224, 176, 298);
    drawEdge(328, 224, 474, 298);
    drawEdge(176, 386, 176, 462);
    drawEdge(474, 386, 474, 462);

    const activePulse = Math.floor(timeSec * 1.4) % nodes.length;
    nodes.forEach((n, i) => {
      drawRoundedRect(ctx, n.x, n.y, n.w, n.h, 10);
      ctx.fillStyle = i === activePulse ? '#16243d' : '#0f172a';
      ctx.fill();
      ctx.strokeStyle = n.color;
      ctx.lineWidth = i === activePulse ? 2.8 : 1.6;
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 13px ui-monospace, Menlo, monospace';
      ctx.fillText(n.title, n.x + 14, n.y + 30);
      ctx.fillStyle = n.color;
      ctx.font = '500 11.5px ui-monospace, Menlo, monospace';
      ctx.fillText(n.sub, n.x + 14, n.y + 56);
    });

    // CLI invocation preview
    drawRoundedRect(ctx, 46, 594, 564, 152, 10);
    ctx.fillStyle = '#060a12';
    ctx.fill();
    ctx.fillStyle = '#22c55e';
    ctx.font = '700 13.5px ui-monospace, Menlo, monospace';
    ctx.fillText('$ python3 tools/vmxdeck.py build --all', 64, 624);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '400 13px ui-monospace, Menlo, monospace';
    ctx.fillText(`  [1/3] cmake --preset host-${snap.hostPlatform.toLowerCase().padEnd(10)} OK`, 64, 656);
    ctx.fillText(`  [2/3] cmake --preset fw-${BOARD_LABELS[snap.activeBoard].mcu.toLowerCase().padEnd(12)} OK`, 64, 686);
    ctx.fillText('  [3/3] emcmake web_client (60 KB wasm)  OK', 64, 716);

    // Right Top: Triple-Toolchain Matrix
    drawRoundedRect(ctx, 654, 76, 602, 364, 12);
    ctx.fillStyle = '#0c1322';
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.stroke();

    ctx.fillStyle = '#f59e0b';
    ctx.font = '700 14.5px ui-monospace, Menlo, monospace';
    ctx.fillText('TRIPLE-TOOLCHAIN MATRIX', 676, 106);

    const toolchains = [
      { lane: 'HOST C++20 / UI', compiler: 'AppleClang 16 / MSVC 19 / Swift 6 / .NET 10', target: snap.hostPlatform, color: '#22c55e' },
      { lane: 'ARM CORTEX-M', compiler: 'arm-none-eabi-gcc 13.3 (Zero-Heap C11)', target: 'STM32F4/G4 + RP2350', color: '#38bdf8' },
      { lane: 'RISC-V / ESP32', compiler: 'riscv32-esp-elf + ESP-IDF 5.4', target: 'RP2350-RV + ESP32-P4/S3', color: '#f59e0b' },
      { lane: 'WASM32 / WEB', compiler: 'Emscripten C11 (~60 KB embedded bundle)', target: 'Phone & Browser E2EE', color: '#a855f7' },
    ];

    toolchains.forEach((tc, idx) => {
      const ty = 140 + idx * 70;
      drawRoundedRect(ctx, 674, ty, 562, 58, 9);
      ctx.fillStyle = '#111b2e';
      ctx.fill();
      ctx.fillStyle = tc.color;
      ctx.fillRect(674, ty, 5, 58);

      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 13.5px ui-monospace, Menlo, monospace';
      ctx.fillText(tc.lane, 692, ty + 20);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '400 12px ui-monospace, Menlo, monospace';
      ctx.fillText(tc.compiler, 692, ty + 42);

      ctx.fillStyle = tc.color;
      ctx.font = '700 12px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(tc.target, 1220, ty + 20);
      ctx.textAlign = 'left';
    });

    // Right Bottom: SPDX 2.3 SBOM & Signing Provenance
    drawRoundedRect(ctx, 654, 460, 602, 314, 12);
    ctx.fillStyle = '#0c1322';
    ctx.fill();
    ctx.strokeStyle = '#1f4d3f';
    ctx.stroke();

    ctx.fillStyle = '#34d399';
    ctx.font = '700 14.5px ui-monospace, Menlo, monospace';
    ctx.fillText('SUPPLY CHAIN & SPDX 2.3 SBOM STATUS', 676, 490);

    const sbomLines = [
      ['SBOM Format', 'SPDX-2.3 JSON (host + fw + wasm)'],
      ['Firmware Signing', 'Ed25519 (offline release key)'],
      ['Host Key ID', snap.hostKeyFingerprint],
      ['Reproducible ELF', 'SOURCE_DATE_EPOCH pinned'],
      ['Active Board Tag', snap.activeBoard],
      ['Boot Policy', snap.bootloaderState],
    ];

    sbomLines.forEach(([k, v], idx) => {
      const sy = 532 + idx * 38;
      ctx.fillStyle = '#94a3b8';
      ctx.font = '400 13.5px ui-monospace, Menlo, monospace';
      ctx.fillText(k, 676, sy);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 13.5px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(v, 1236, sy);
      ctx.textAlign = 'left';
    });
  }
}
