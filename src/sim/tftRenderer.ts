import type {
  AudioDeviceState,
  AudioSessionState,
  BoardId,
  VirtualDeckSnapshot,
} from '../types';
import { VirtualDeckSim } from './virtualDeck';

// Exact 320x240 pixel geometry from D:\dev\vmx-deck\src\client_core\client_ui.c
const TFT_WIDTH = 320;
const TFT_HEIGHT = 240;
const UI_HEADER_H = 24;
const UI_FOOTER_H = 24;
const UI_BODY_Y = UI_HEADER_H; // 24
const UI_BODY_H = TFT_HEIGHT - UI_HEADER_H - UI_FOOTER_H; // 192
const UI_FOOTER_Y = TFT_HEIGHT - UI_FOOTER_H; // 216

const UI_LIST_TOP_PAD = 4;
const UI_LIST_PITCH = 37;
const UI_LIST_CARD_H = 34;

const UI_FADER_X0 = 8;
const UI_FADER_PITCH = 78;
const UI_FADER_CARD_W = 72;

const UI_FOCUS_CARD_H = 180;

// Authentic RGB565-inspired palette matching VMXDECK_COL_* in client_ui.c
const COL = {
  bg: '#080d16',
  header: '#0e1625',
  card: '#111b2c',
  cardSel: '#172942',
  border: '#24354f',
  track: '#0b1220',
  cyan: '#22d3ee',
  indigo: '#818cf8',
  green: '#22c55e',
  greenDark: '#0b3822',
  amber: '#f59e0b',
  amberDark: '#4a2b06',
  red: '#ef4444',
  redDark: '#471015',
  text: '#e2e8f0',
  textDim: '#8899b0',
  white: '#ffffff',
};

const BOARD_SHORT_TAGS: Record<BoardId, string> = {
  stm32f411ce_blackpill: 'F411',
  stm32g474ce_weact: 'G474',
  rp2350_pico2_arm: 'RP23A',
  rp2350_pico2_riscv: 'RP23R',
  esp32p4_pico: 'ESP4',
  esp32s3_feather: 'ESPS3',
};

type FlattenedItem =
  | { kind: 'device'; item: AudioDeviceState }
  | { kind: 'session'; item: AudioSessionState };

function drawRoundRect(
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

function truncateText(text: string, maxChars: number): string {
  return text.length <= maxChars ? text : `${text.slice(0, maxChars - 1)}…`;
}

function vuSegmentColor(frac: number): string {
  if (frac > 0.85) return COL.red;
  if (frac > 0.65) return COL.amber;
  return COL.green;
}

export class TftScreenRenderer {
  public readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = TFT_WIDTH;
    this.canvas.height = TFT_HEIGHT;
    this.ctx = this.canvas.getContext('2d');
  }

  render(snap: VirtualDeckSnapshot, timeSec: number, showStripOverlay = false): void {
    const ctx = this.ctx;
    if (!ctx) return;

    ctx.save();
    ctx.textBaseline = 'middle';

    // Base ST7789 IPS backdrop (VMXDECK_COL_BG)
    ctx.fillStyle = COL.bg;
    ctx.fillRect(0, 0, TFT_WIDTH, TFT_HEIGHT);

    if (snap.displaySleeping) {
      this.renderSleepScreen(ctx, timeSec);
      ctx.restore();
      return;
    }

    if (snap.bootloaderState !== 'APP_CONFIRMED') {
      this.renderBootloaderScreen(ctx, snap, timeSec);
    } else {
      // Exact 24px header band (y = 0..24)
      this.renderHeaderBand(ctx, snap);

      // Exact 192px body band (y = 24..216)
      switch (snap.screenMode) {
        case 'MIXER_LIST':
          this.renderMixerList(ctx, snap);
          break;
        case 'FOCUS_VU':
          this.renderFocusVu(ctx, snap);
          break;
        case 'FADER_BANK':
          this.renderFaderBank(ctx, snap);
          break;
        case 'SETTINGS':
          this.renderSettings(ctx, snap);
          break;
        case 'DIAGNOSTICS':
          this.renderDiagnostics(ctx, snap, timeSec);
          break;
      }

      // Exact 24px footer band (y = 216..240)
      this.renderFooterBand(ctx, snap);
    }

    // Backlight dimming overlay
    if (snap.backlightPct < 100) {
      const dimAlpha = ((100 - snap.backlightPct) / 100) * 0.78;
      ctx.fillStyle = `rgba(0, 0, 0, ${dimAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, TFT_WIDTH, TFT_HEIGHT);
    }

    // Optional Renode 10x24px DMA strip diff overlay
    if (showStripOverlay) {
      this.renderStripDiffOverlay(ctx, timeSec);
    }

    ctx.restore();
  }

  private renderSleepScreen(ctx: CanvasRenderingContext2D, timeSec: number): void {
    ctx.fillStyle = '#030508';
    ctx.fillRect(0, 0, TFT_WIDTH, TFT_HEIGHT);

    const pulse = 0.25 + 0.2 * Math.sin(timeSec * 1.8);
    ctx.fillStyle = `rgba(245, 158, 11, ${pulse.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(TFT_WIDTH / 2, 92, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('DISPLAY SLEEP', TFT_WIDTH / 2, 116);

    ctx.fillStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.font = '11px monospace';
    ctx.fillText('Hold K1 to wake', TFT_WIDTH / 2, 136);
    ctx.textAlign = 'left';
  }

  private renderBootloaderScreen(
    ctx: CanvasRenderingContext2D,
    snap: VirtualDeckSnapshot,
    timeSec: number,
  ): void {
    const isRejected = snap.bootloaderState === 'SIGNATURE_REJECTED';
    const isRollback = snap.bootloaderState === 'ROLLBACK_RECOVERY';
    const accent = isRejected ? COL.red : isRollback ? COL.amber : COL.cyan;

    // 24px Bootloader Header
    ctx.fillStyle = isRejected ? '#3b0b12' : isRollback ? '#362206' : '#0c1f35';
    ctx.fillRect(0, 0, TFT_WIDTH, UI_HEADER_H - 1);
    ctx.fillStyle = accent;
    ctx.fillRect(0, UI_HEADER_H - 1, TFT_WIDTH, 1);

    ctx.fillStyle = COL.white;
    ctx.font = 'bold 12px monospace';
    ctx.fillText('VMXD BOOTLOADER', 8, 12);

    drawRoundRect(ctx, TFT_WIDTH - 62, 4, 54, 16, 3);
    ctx.fillStyle = isRejected ? COL.redDark : COL.amberDark;
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('BOOT', TFT_WIDTH - 35, 12);
    ctx.textAlign = 'left';

    // Security / Ed25519 badge panel
    drawRoundRect(ctx, 12, 36, TFT_WIDTH - 24, 52, 4);
    ctx.fillStyle = COL.card;
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    const sx = 34;
    const sy = 62;
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 13);
    ctx.lineTo(sx + 11, sy - 8);
    ctx.lineTo(sx + 9, sy + 5);
    ctx.lineTo(sx, sy + 13);
    ctx.lineTo(sx - 9, sy + 5);
    ctx.lineTo(sx - 11, sy - 8);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#070b12';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(isRejected ? 'X' : isRollback ? '!' : 'OK', sx, sy + 1);
    ctx.textAlign = 'left';

    ctx.fillStyle = COL.white;
    ctx.font = 'bold 11.5px monospace';
    const title = isRejected
      ? 'SIGNATURE REJECTED'
      : isRollback
        ? 'ROLLBACK RECOVERY'
        : `STATE: ${snap.bootloaderState}`;
    ctx.fillText(title, 54, 53);

    ctx.fillStyle = COL.textDim;
    ctx.font = '10px monospace';
    ctx.fillText(`EMBR v2 • Ed25519 • ${BOARD_SHORT_TAGS[snap.activeBoard]}`, 54, 71);

    // Progress bar
    const barX = 14;
    const barY = 102;
    const barW = TFT_WIDTH - 28;
    const barH = 22;

    ctx.fillStyle = COL.track;
    ctx.fillRect(barX, barY, barW, barH);
    ctx.strokeStyle = COL.border;
    ctx.lineWidth = 1;
    ctx.strokeRect(barX, barY, barW, barH);

    const fillW = Math.round(((barW - 4) * Math.max(0, Math.min(100, snap.bootloaderProgress))) / 100);
    ctx.fillStyle = accent;
    ctx.fillRect(barX + 2, barY + 2, fillW, barH - 4);

    if (
      snap.bootloaderState === 'ERASING' ||
      snap.bootloaderState === 'UPLOADING' ||
      snap.bootloaderState === 'VERIFYING_ED25519' ||
      snap.bootloaderState === 'TRIAL_10S'
    ) {
      const shimmerX = barX + 2 + ((timeSec * 120) % Math.max(20, fillW || 20));
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillRect(Math.min(barX + fillW - 8, shimmerX), barY + 2, 10, barH - 4);
    }

    ctx.fillStyle = COL.white;
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${Math.round(snap.bootloaderProgress)}%`, TFT_WIDTH / 2, barY + barH / 2);
    ctx.textAlign = 'left';

    // Bootloader message
    ctx.fillStyle = isRejected ? '#fca5a5' : isRollback ? '#fde68a' : COL.text;
    ctx.font = '10px monospace';
    const words = snap.bootloaderMessage.split(' ');
    let line = '';
    let y = 142;
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (test.length > 42) {
        ctx.fillText(line, 14, y);
        line = word;
        y += 15;
      } else {
        line = test;
      }
    }
    if (line) {
      ctx.fillText(line, 14, y);
    }

    // Exact 24px footer band
    ctx.fillStyle = COL.border;
    ctx.fillRect(0, UI_FOOTER_Y, TFT_WIDTH, 1);
    ctx.fillStyle = COL.header;
    ctx.fillRect(0, UI_FOOTER_Y + 1, TFT_WIDTH, UI_FOOTER_H - 1);
    ctx.fillStyle = COL.textDim;
    ctx.font = '9.5px monospace';
    ctx.fillText(`BOARD:${snap.activeBoard}`, 8, UI_FOOTER_Y + 12);
  }

  // Exact 24px header band (23px dark slate fill + 1px divider)
  private renderHeaderBand(ctx: CanvasRenderingContext2D, snap: VirtualDeckSnapshot): void {
    ctx.fillStyle = COL.header;
    ctx.fillRect(0, 0, TFT_WIDTH, UI_HEADER_H - 1);
    ctx.fillStyle = COL.border;
    ctx.fillRect(0, UI_HEADER_H - 1, TFT_WIDTH, 1);

    // Title left: "VMX"
    ctx.fillStyle = COL.cyan;
    ctx.font = 'bold 14px monospace';
    ctx.fillText('VMX', 8, 12);

    // Mode pill (matching client_ui.c x=54..140, y=4..20)
    const modeInfo: Record<VirtualDeckSnapshot['screenMode'], { name: string; idx: number }> = {
      MIXER_LIST: { name: 'MIXER LIST', idx: 1 },
      FOCUS_VU: { name: 'FOCUS VU', idx: 2 },
      FADER_BANK: { name: 'FADER BANK', idx: 3 },
      SETTINGS: { name: 'SETTINGS', idx: 4 },
      DIAGNOSTICS: { name: 'DIAGNOSTICS', idx: 5 },
    };
    const info = modeInfo[snap.screenMode];

    drawRoundRect(ctx, 50, 4, 92, 16, 3);
    ctx.fillStyle = COL.card;
    ctx.fill();
    ctx.strokeStyle = COL.cyan;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = COL.text;
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(info.name, 96, 12.5);
    ctx.textAlign = 'left';

    // Mode index badge (1/5 .. 5/5) + Board tag
    ctx.fillStyle = COL.textDim;
    ctx.font = '10px monospace';
    ctx.fillText(`${info.idx}/5`, 148, 12.5);
    ctx.fillText(BOARD_SHORT_TAGS[snap.activeBoard], 180, 12.5);

    // Right-aligned link pill: READY / SYNC / BOOT
    const linkLabel =
      snap.linkState === 'READY'
        ? 'READY'
        : snap.linkState === 'BOOTLOADER'
          ? 'BOOT'
          : snap.linkState === 'SYNCING'
            ? 'SYNC'
            : snap.linkState === 'HANDSHAKING'
              ? 'HELLO'
              : 'SUSP';
    const pillBg =
      snap.linkState === 'READY'
        ? COL.greenDark
        : snap.linkState === 'SUSPENDED'
          ? COL.redDark
          : COL.amberDark;
    const pillFg =
      snap.linkState === 'READY'
        ? COL.green
        : snap.linkState === 'SUSPENDED'
          ? COL.red
          : COL.amber;

    drawRoundRect(ctx, TFT_WIDTH - 64, 4, 56, 16, 3);
    ctx.fillStyle = pillBg;
    ctx.fill();
    ctx.fillStyle = pillFg;
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(linkLabel, TFT_WIDTH - 36, 12.5);
    ctx.textAlign = 'left';
  }

  // Exact 24px footer band (1px border + 23px fill)
  private renderFooterBand(ctx: CanvasRenderingContext2D, snap: VirtualDeckSnapshot): void {
    ctx.fillStyle = COL.border;
    ctx.fillRect(0, UI_FOOTER_Y, TFT_WIDTH, 1);
    ctx.fillStyle = COL.header;
    ctx.fillRect(0, UI_FOOTER_Y + 1, TFT_WIDTH, UI_FOOTER_H - 1);

    let hint = 'K1:NAV/MODE   K2:VOL/MUTE   HOLD K1:SLEEP';
    if (snap.screenMode === 'SETTINGS') {
      hint = 'K1:ROW/MODE   K2:ADJUST/APPLY';
    } else if (snap.screenMode === 'DIAGNOSTICS') {
      hint = 'K1:PAGE/MODE  K2:PING';
    }

    ctx.fillStyle = COL.textDim;
    ctx.font = '9.5px monospace';
    ctx.fillText(hint, 8, UI_FOOTER_Y + 12.5);
  }

  private getFlattenedItems(snap: VirtualDeckSnapshot): FlattenedItem[] {
    return [
      ...snap.devices.map((item) => ({ kind: 'device' as const, item })),
      ...snap.sessions.map((item) => ({ kind: 'session' as const, item })),
    ];
  }

  private drawPercent(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    volume: number,
    normalColor: string,
    font: string,
    align: CanvasTextAlign = 'right',
  ): void {
    const pct = Math.round(volume * 100);
    const label = `${pct}%`;
    ctx.font = font;

    if (pct > 100) {
      const tw = ctx.measureText(label).width;
      const boxW = tw + 8;
      const boxH = 13;
      const bx = align === 'right' ? x - boxW + 3 : align === 'center' ? x - boxW / 2 : x - 4;
      ctx.fillStyle = COL.redDark;
      ctx.fillRect(bx, y - boxH / 2, boxW, boxH);
      ctx.fillStyle = COL.red;
    } else {
      ctx.fillStyle = normalColor;
    }
    ctx.textAlign = align;
    ctx.fillText(label, x, y);
    ctx.textAlign = 'left';
  }

  private drawVuBarH(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    peak: number,
    peakHold: number,
    muted: boolean,
  ): void {
    ctx.fillStyle = COL.track;
    ctx.fillRect(x, y, w, h);

    if (!muted && peak > 0.005) {
      const fillW = Math.round(w * Math.min(1, peak));
      const gW = Math.min(fillW, Math.round(w * 0.65));
      const aW = Math.min(fillW, Math.round(w * 0.85)) - gW;
      const rW = fillW - gW - Math.max(0, aW);

      if (gW > 0) {
        ctx.fillStyle = COL.green;
        ctx.fillRect(x, y, gW, h);
      }
      if (aW > 0) {
        ctx.fillStyle = COL.amber;
        ctx.fillRect(x + gW, y, aW, h);
      }
      if (rW > 0) {
        ctx.fillStyle = COL.red;
        ctx.fillRect(x + gW + aW, y, rW, h);
      }
    }

    if (!muted && peakHold > 0.02) {
      const holdX = x + Math.min(w - 2, Math.round(w * Math.min(1, peakHold)));
      ctx.fillStyle = COL.white;
      ctx.fillRect(holdX, y, 2, h);
    }
  }

  // MODE 1: MIXER_LIST — 5 crisp rounded cards (34px tall, 37px pitch, y = 28..213)
  private renderMixerList(ctx: CanvasRenderingContext2D, snap: VirtualDeckSnapshot): void {
    const items = this.getFlattenedItems(snap);
    const visibleRows = 5;
    const listTop = UI_BODY_Y + UI_LIST_TOP_PAD; // 28
    const cardW = TFT_WIDTH - 18; // 302

    const maxOffset = Math.max(0, items.length - visibleRows);
    const scrollOffset = Math.max(0, Math.min(maxOffset, snap.selectedIndex - 2));

    for (let row = 0; row < visibleRows; row++) {
      const idx = scrollOffset + row;
      if (idx >= items.length) break;

      const entry = items[idx];
      const ry = listTop + row * UI_LIST_PITCH;
      const selected = idx === snap.selectedIndex;

      drawRoundRect(ctx, 6, ry, cardW, UI_LIST_CARD_H, 4);
      ctx.fillStyle = selected ? COL.cardSel : COL.card;
      ctx.fill();
      ctx.strokeStyle = selected ? COL.cyan : COL.border;
      ctx.lineWidth = 1;
      ctx.stroke();

      // Tag: D* / D / S
      const isDev = entry.kind === 'device';
      const tag = isDev ? (entry.item.isDefault ? 'D*' : 'D ') : 'S ';
      ctx.fillStyle = isDev ? COL.cyan : COL.indigo;
      ctx.font = 'bold 9.5px monospace';
      ctx.fillText(tag, 12, ry + 9);

      // Name
      ctx.fillStyle = selected ? COL.white : COL.text;
      ctx.font = selected ? 'bold 10.5px monospace' : '10.5px monospace';
      ctx.fillText(truncateText(entry.item.name, 26), 30, ry + 9);

      // Right value: MUTE or % (red pill above 100%)
      if (entry.item.muted) {
        ctx.fillStyle = COL.red;
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'right';
        ctx.fillText('MUTE', 6 + cardW - 6, ry + 9);
        ctx.textAlign = 'left';
      } else {
        this.drawPercent(
          ctx,
          6 + cardW - 6,
          ry + 9,
          entry.item.volume,
          COL.text,
          'bold 10px monospace',
          'right',
        );
      }

      // Volume bar (7px)
      const barX = 12;
      const barW = TFT_WIDTH - 32; // 288
      const volW = Math.round(barW * Math.min(1, entry.item.volume / snap.maxVolume));
      ctx.fillStyle = COL.track;
      ctx.fillRect(barX, ry + 16, barW, 7);
      if (volW > 0) {
        ctx.fillStyle = entry.item.muted
          ? COL.red
          : entry.item.volume > 1.0
            ? COL.red
            : isDev
              ? COL.cyan
              : COL.indigo;
        ctx.fillRect(barX, ry + 16, volW, 7);
      }

      // Live peak bar + hold pip (5px)
      this.drawVuBarH(
        ctx,
        barX,
        ry + 25,
        barW,
        5,
        entry.item.peak,
        entry.item.peakHold,
        entry.item.muted,
      );
    }

    // Right-edge scrollbar when items.length > 5
    if (items.length > visibleRows) {
      const trackX = TFT_WIDTH - 8;
      const trackH = visibleRows * UI_LIST_PITCH - (UI_LIST_PITCH - UI_LIST_CARD_H);
      ctx.fillStyle = COL.track;
      ctx.fillRect(trackX, listTop, 4, trackH);
      const thumbH = Math.max(16, Math.round((trackH * visibleRows) / items.length));
      const thumbY = listTop + Math.round(((trackH - thumbH) * scrollOffset) / maxOffset);
      ctx.fillStyle = COL.cyan;
      ctx.fillRect(trackX, thumbY, 4, thumbH);
    }
  }

  // MODE 2: FOCUS_VU — 180px tall studio focus card centered in 192px body
  private renderFocusVu(ctx: CanvasRenderingContext2D, snap: VirtualDeckSnapshot): void {
    const items = this.getFlattenedItems(snap);
    const entry = items[Math.min(snap.selectedIndex, items.length - 1)];
    if (!entry) return;

    const isDev = entry.kind === 'device';
    const accent = isDev ? COL.cyan : COL.indigo;
    const cy = UI_BODY_Y + Math.floor((UI_BODY_H - UI_FOCUS_CARD_H) / 2); // 30
    const uqHex = `0x${VirtualDeckSim.floatToUq115(entry.item.volume).toString(16).toUpperCase().padStart(4, '0')}`;

    drawRoundRect(ctx, 10, cy, TFT_WIDTH - 20, UI_FOCUS_CARD_H, 5);
    ctx.fillStyle = COL.card;
    ctx.fill();
    ctx.strokeStyle = entry.item.muted ? COL.red : accent;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Subtitle
    const subtitle = isDev
      ? entry.item.isDefault
        ? 'DEFAULT OUTPUT DEVICE'
        : 'AUDIO OUTPUT DEVICE'
      : `AUDIO SESSION • PID ${entry.item.pid}`;
    ctx.fillStyle = accent;
    ctx.font = 'bold 9.5px monospace';
    ctx.fillText(subtitle, 20, cy + 12);

    // Large channel title
    ctx.fillStyle = COL.white;
    ctx.font = 'bold 14px monospace';
    ctx.fillText(truncateText(entry.item.name, 26), 20, cy + 30);

    // Giant percentage readout + UQ1.15 hex + MUTE badge
    if (entry.item.muted) {
      ctx.fillStyle = COL.textDim;
      ctx.font = 'bold 28px monospace';
      ctx.fillText(`${Math.round(entry.item.volume * 100)}%`, 20, cy + 60);

      drawRoundRect(ctx, TFT_WIDTH - 116, cy + 47, 94, 24, 4);
      ctx.fillStyle = COL.redDark;
      ctx.fill();
      ctx.strokeStyle = COL.red;
      ctx.stroke();
      ctx.fillStyle = COL.red;
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('MUTED', TFT_WIDTH - 69, cy + 59.5);
      ctx.textAlign = 'left';
    } else {
      const pct = Math.round(entry.item.volume * 100);
      if (pct > 100) {
        drawRoundRect(ctx, 18, cy + 44, 86, 30, 4);
        ctx.fillStyle = COL.redDark;
        ctx.fill();
        ctx.fillStyle = COL.red;
      } else {
        ctx.fillStyle = COL.white;
      }
      ctx.font = 'bold 28px monospace';
      ctx.fillText(`${pct}%`, 22, cy + 60);

      ctx.fillStyle = COL.textDim;
      ctx.font = 'bold 10.5px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`UQ1.15 ${uqHex}`, TFT_WIDTH - 20, cy + 58);
      ctx.textAlign = 'left';
    }

    // Thick volume bar
    const barW = TFT_WIDTH - 40; // 280
    ctx.fillStyle = COL.textDim;
    ctx.font = '9px monospace';
    ctx.fillText('VOLUME', 20, cy + 84);

    ctx.fillStyle = COL.track;
    ctx.fillRect(20, cy + 92, barW, 18);
    const volW = Math.round(barW * Math.min(1, entry.item.volume / snap.maxVolume));
    if (volW > 0) {
      ctx.fillStyle = entry.item.muted ? COL.red : accent;
      ctx.fillRect(20, cy + 92, volW, 18);
    }
    ctx.strokeStyle = COL.border;
    ctx.lineWidth = 1;
    ctx.strokeRect(20, cy + 92, barW, 18);

    // Segmented green/amber/red VU meter with white hold marker
    ctx.fillStyle = COL.textDim;
    ctx.font = '9px monospace';
    ctx.fillText('PEAK METER', 20, cy + 120);

    const segY = cy + 128;
    const segH = 26;
    ctx.fillStyle = COL.track;
    ctx.fillRect(20, segY, barW, segH);

    const segCount = 28;
    const gap = 2;
    const segW = Math.floor((barW - 4 - gap * (segCount - 1)) / segCount);
    const lit = entry.item.muted ? 0 : Math.round(Math.min(1, entry.item.peak) * segCount);
    const holdIdx = entry.item.muted
      ? -1
      : Math.min(segCount - 1, Math.floor(Math.min(1, entry.item.peakHold) * segCount));

    for (let i = 0; i < segCount; i++) {
      const sx = 22 + i * (segW + gap);
      const frac = (i + 1) / segCount;
      ctx.fillStyle = i < lit ? vuSegmentColor(frac) : '#131f33';
      ctx.fillRect(sx, segY + 2, segW, segH - 4);
      if (i === holdIdx && entry.item.peakHold > 0.03) {
        ctx.fillStyle = COL.white;
        ctx.fillRect(sx, segY + 2, segW, segH - 4);
      }
    }
    ctx.strokeStyle = COL.border;
    ctx.strokeRect(20, segY, barW, segH);

    // Scale markings matching client_ui.c
    const scaleY = cy + 165;
    ctx.fillStyle = COL.textDim;
    ctx.font = '9px monospace';
    ctx.fillText('-inf', 20, scaleY);
    ctx.fillText('-12dB', 20 + Math.round((barW * 90) / 280), scaleY);
    ctx.fillStyle = COL.amber;
    ctx.fillText('-6dB', 20 + Math.round((barW * 184) / 280), scaleY);
    ctx.fillStyle = COL.red;
    ctx.textAlign = 'right';
    ctx.fillText('0dB', 20 + barW, scaleY);
    ctx.textAlign = 'left';
  }

  // MODE 3: FADER_BANK — 4 vertical fader cards (72px wide, 78px pitch = UI_FADER_CARD_W)
  private renderFaderBank(ctx: CanvasRenderingContext2D, snap: VirtualDeckSnapshot): void {
    const items = this.getFlattenedItems(snap);
    const cols = 4;
    const cardY = UI_BODY_Y + 4; // 28
    const cardH = UI_BODY_H - 8; // 184
    const maxOffset = Math.max(0, items.length - cols);
    const scrollLeft = Math.max(0, Math.min(maxOffset, snap.selectedIndex - 1));

    for (let c = 0; c < cols; c++) {
      const idx = scrollLeft + c;
      if (idx >= items.length) break;

      const entry = items[idx];
      const isDev = entry.kind === 'device';
      const selected = idx === snap.selectedIndex;
      const cx = UI_FADER_X0 + c * UI_FADER_PITCH;

      drawRoundRect(ctx, cx, cardY, UI_FADER_CARD_W, cardH, 4);
      ctx.fillStyle = selected ? COL.cardSel : COL.card;
      ctx.fill();
      ctx.strokeStyle = selected ? COL.cyan : COL.border;
      ctx.lineWidth = 1;
      ctx.stroke();

      // Top value / mute lamp
      if (entry.item.muted) {
        ctx.fillStyle = COL.redDark;
        ctx.fillRect(cx + 10, cardY + 5, 52, 13);
        ctx.fillStyle = COL.red;
        ctx.font = 'bold 9.5px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('MUTE', cx + UI_FADER_CARD_W / 2, cardY + 12);
        ctx.textAlign = 'left';
      } else {
        this.drawPercent(
          ctx,
          cx + UI_FADER_CARD_W / 2,
          cardY + 12,
          entry.item.volume,
          COL.text,
          'bold 9.5px monospace',
          'center',
        );
      }

      // Vertical fader track (left: cx+14, w=20) + vertical VU meter (right: cx+44, w=14)
      const trkY = cardY + 24;
      const trkH = cardH - 60; // 124
      const volFrac = Math.min(1, entry.item.volume / snap.maxVolume);
      const fillH = Math.round(trkH * volFrac);
      const fillCol = entry.item.muted ? COL.red : isDev ? COL.cyan : COL.indigo;

      ctx.fillStyle = COL.track;
      ctx.fillRect(cx + 14, trkY, 20, trkH);
      if (fillH > 0) {
        ctx.fillStyle = fillCol;
        ctx.fillRect(cx + 14, trkY + trkH - fillH, 20, fillH);
      }

      // Fader cap thumb (26x6 white)
      const thumbY = Math.max(trkY, Math.min(trkY + trkH - 6, trkY + trkH - fillH - 3));
      ctx.fillStyle = COL.white;
      ctx.fillRect(cx + 11, thumbY, 26, 6);

      // Vertical peak meter
      ctx.fillStyle = COL.track;
      ctx.fillRect(cx + 44, trkY, 14, trkH);
      if (!entry.item.muted && entry.item.peak > 0.01) {
        const vuH = Math.round(trkH * Math.min(1, entry.item.peak));
        ctx.fillStyle = vuSegmentColor(entry.item.peak);
        ctx.fillRect(cx + 44, trkY + trkH - vuH, 14, vuH);
      }
      if (!entry.item.muted && entry.item.peakHold > 0.02) {
        const holdY = trkY + trkH - Math.round(trkH * Math.min(1, entry.item.peakHold));
        ctx.fillStyle = COL.white;
        ctx.fillRect(cx + 44, holdY, 14, 2);
      }

      // Bottom tag (DEV / APP) + short name
      const cardBottom = cardY + cardH;
      ctx.fillStyle = isDev ? COL.cyan : COL.indigo;
      ctx.font = 'bold 9px monospace';
      ctx.fillText(isDev ? 'DEV' : 'APP', cx + 6, cardBottom - 24);

      ctx.fillStyle = COL.text;
      ctx.font = '9.5px monospace';
      ctx.fillText(truncateText(entry.item.name, 10), cx + 6, cardBottom - 11);
    }
  }

  // MODE 4: SETTINGS — 4 crisp setting cards (38px tall, 44px pitch)
  private renderSettings(ctx: CanvasRenderingContext2D, snap: VirtualDeckSnapshot): void {
    const rows = [
      {
        label: 'Peak Rate',
        value: snap.peakRateMs === 0 ? '<  OFF  >' : `< ${String(snap.peakRateMs).padStart(3, ' ')} ms >`,
        color: COL.cyan,
      },
      {
        label: 'Volume Step',
        value: `<  ${snap.volumeStepPct}%  >`,
        color: COL.cyan,
      },
      {
        label: 'Backlight',
        value: `${String(snap.backlightPct).padStart(3, ' ')}%`,
        barFrac: snap.backlightPct / 100,
        color: COL.amber,
      },
      {
        label: 'Resync Now',
        value: '[PUSH K2 SYNC]',
        color: COL.green,
      },
    ];

    rows.forEach((row, i) => {
      const ry = UI_BODY_Y + 8 + i * 44;
      const selected = i === snap.settingsIndex;

      drawRoundRect(ctx, 12, ry, TFT_WIDTH - 24, 38, 4);
      ctx.fillStyle = selected ? COL.cardSel : COL.card;
      ctx.fill();
      ctx.strokeStyle = selected ? COL.cyan : COL.border;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = selected ? COL.white : COL.text;
      ctx.font = selected ? 'bold 11px monospace' : '11px monospace';
      ctx.fillText(row.label, 22, ry + 19);

      if (row.barFrac !== undefined) {
        const bx = TFT_WIDTH - 154;
        ctx.fillStyle = COL.track;
        ctx.fillRect(bx, ry + 14, 64, 10);
        ctx.fillStyle = COL.amber;
        ctx.fillRect(bx, ry + 14, Math.round(64 * row.barFrac), 10);
      }

      ctx.fillStyle = row.color;
      ctx.font = 'bold 10.5px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(row.value, TFT_WIDTH - 20, ry + 19);
      ctx.textAlign = 'left';
    });
  }

  // MODE 5: DIAGNOSTICS — Exact 5 pages from client_ui.c (1/5 LINK, 2/5 SYSTEM, 3/5 BOOT, 4/5 CPU, 5/5 PERF)
  private renderDiagnostics(
    ctx: CanvasRenderingContext2D,
    snap: VirtualDeckSnapshot,
    timeSec: number,
  ): void {
    const cardY = UI_BODY_Y + 4; // 28
    const cardH = UI_BODY_H - 10; // 182

    drawRoundRect(ctx, 10, cardY, TFT_WIDTH - 20, cardH, 4);
    ctx.fillStyle = COL.card;
    ctx.fill();
    ctx.strokeStyle = COL.border;
    ctx.lineWidth = 1;
    ctx.stroke();

    const page = ((snap.diagnosticsPage % 5) + 5) % 5;

    const drawRow = (row: number, key: string, val: string, valCol: string): void => {
      const y = UI_BODY_Y + 16 + row * 21;
      ctx.fillStyle = COL.textDim;
      ctx.font = '9.5px monospace';
      ctx.fillText(key, 20, y);
      ctx.fillStyle = valCol;
      ctx.font = 'bold 9.5px monospace';
      ctx.fillText(val, 148, y);
    };

    if (page === 0) {
      // 1/5 LINK
      const lastSeq = snap.recentPackets[snap.recentPackets.length - 1]?.seq ?? 0;
      const linkCol = snap.linkState === 'READY' ? COL.green : COL.amber;
      drawRow(0, 'LINK STATE', snap.linkState === 'READY' ? 'SYNCED' : snap.linkState, linkCol);
      drawRow(1, 'SESSION EPOCH', '#1', COL.text);
      drawRow(2, 'PEAK PERIOD', snap.peakRateMs === 0 ? 'OFF' : `${snap.peakRateMs} ms`, COL.cyan);
      drawRow(3, 'PING RTT', '2 ms', COL.green);
      drawRow(4, 'RX / TX FRAMES', `${lastSeq + 42} / ${lastSeq + 19}`, COL.text);
      drawRow(5, 'WIRE ERRORS', '0 (CRC:0)', COL.green);
      drawRow(6, 'ACKS / NACKS', `${lastSeq + 12} / 0`, COL.text);
      drawRow(7, 'RECONNECTS', '0   [1/5 LINK]', COL.textDim);
    } else if (page === 1) {
      // 2/5 SYSTEM
      drawRow(0, 'RTOS FREE HEAP', '22480 B', COL.green);
      drawRow(1, 'MIN FREE HEAP', '18432 B', COL.cyan);
      drawRow(2, 'PROTO STACK HWM', '412 words', COL.text);
      drawRow(3, 'INPUT STACK HWM', '296 words', COL.text);
      drawRow(4, 'DISP STACK HWM', '540 words', COL.text);
      drawRow(5, 'AUDIO ITEMS', `${snap.devices.length} dev / ${snap.sessions.length} sess`, COL.text);
      drawRow(6, 'SNAPSHOTS', '1', COL.text);
      drawRow(7, 'BOARD', `${BOARD_SHORT_TAGS[snap.activeBoard]}  [2/5 SYSTEM]`, COL.textDim);
    } else if (page === 2) {
      // 3/5 BOOT
      drawRow(0, 'BOOTLOADER', 'v2.0.0 (EMBR)', COL.green);
      drawRow(
        1,
        'IMAGE',
        snap.bootloaderState === 'APP_CONFIRMED' ? 'confirmed' : 'on trial',
        snap.bootloaderState === 'APP_CONFIRMED' ? COL.text : COL.amber,
      );
      drawRow(2, 'SIGNATURE', 'Ed25519 OK', COL.cyan);
      drawRow(3, 'LAST RESET', 'power-on', COL.text);
      drawRow(4, 'HEALTH STACK HWM', '224 words', COL.text);
      drawRow(5, 'SLOT POLICY', '10s trial rollback', COL.text);
      drawRow(6, 'BOARD TARGET', BOARD_SHORT_TAGS[snap.activeBoard], COL.text);
      drawRow(7, 'DIAG PAGE', '[3/5 BOOT]', COL.textDim);
    } else if (page === 3) {
      // 4/5 CPU (exact column layout from s_drawDiagPageCpu)
      const top = UI_BODY_Y + 16;
      const rowH = 21;
      ctx.fillStyle = COL.textDim;
      ctx.font = '9px monospace';
      ctx.fillText('CPU %', 18, top);
      ctx.fillText(' 4 s', 84, top);
      ctx.fillText('1 min', 122, top);
      ctx.fillText('STACK B', 256, top);

      const jitter = Math.sin(timeSec * 2.1) * 0.4;
      const rows = [
        { name: 'Display', s: 11.4 + jitter, l: 11.2, stack: '2160' },
        { name: 'Protocol', s: 4.2 - jitter * 0.3, l: 4.0, stack: '1648' },
        { name: 'Input', s: 1.1, l: 1.1, stack: '1184' },
        { name: 'Health', s: 0.6, l: 0.6, stack: '896' },
        { name: 'Tmr Svc', s: 0.3, l: 0.3, stack: '640' },
      ];

      rows.forEach((r, i) => {
        const y = top + rowH * (i + 1);
        ctx.fillStyle = COL.text;
        ctx.font = '9px monospace';
        ctx.fillText(r.name, 18, y);

        ctx.fillStyle = COL.cyan;
        ctx.fillText(r.s.toFixed(1).padStart(4, ' '), 84, y);
        ctx.fillStyle = COL.text;
        ctx.fillText(r.l.toFixed(1).padStart(4, ' '), 122, y);

        // Bar (short) + white tick (long)
        const bx = 160;
        const bw = 88;
        ctx.fillStyle = COL.border;
        ctx.fillRect(bx, y - 3, bw, 7);
        ctx.fillStyle = COL.cyan;
        ctx.fillRect(bx, y - 3, Math.round((bw * r.s) / 100), 7);
        ctx.fillStyle = COL.white;
        ctx.fillRect(bx + Math.round(((bw - 1) * r.l) / 100), y - 3, 1, 7);

        ctx.fillStyle = COL.textDim;
        ctx.textAlign = 'right';
        ctx.fillText(r.stack, 300, y);
        ctx.textAlign = 'left';
      });

      // Summary CPU LOAD row at bottom
      const sumY = top + rowH * 7;
      const sumS = 17.6 + jitter * 0.7;
      const sumL = 17.2;
      ctx.fillStyle = COL.text;
      ctx.font = 'bold 9px monospace';
      ctx.fillText('CPU LOAD', 18, sumY);
      ctx.fillStyle = COL.green;
      ctx.fillText(sumS.toFixed(1).padStart(4, ' '), 84, sumY);
      ctx.fillStyle = COL.text;
      ctx.fillText(sumL.toFixed(1).padStart(4, ' '), 122, sumY);

      ctx.fillStyle = COL.border;
      ctx.fillRect(160, sumY - 3, 88, 7);
      ctx.fillStyle = COL.green;
      ctx.fillRect(160, sumY - 3, Math.round((88 * sumS) / 100), 7);
      ctx.fillStyle = COL.textDim;
      ctx.textAlign = 'right';
      ctx.fillText('[4/5 CPU]', 302, sumY);
      ctx.textAlign = 'left';
    } else {
      // 5/5 PERF (exact rows from s_drawDiagPagePerf)
      drawRow(0, 'KNOB TO SCREEN', '14 ms (max 19)', COL.green);
      drawRow(1, 'SLOWEST KNOB', '22 ms since start', COL.text);
      drawRow(2, 'MIXER FRAME', '14 ms (max 18)', COL.cyan);
      drawRow(3, 'MIXER FRAMES / s', '19.8, last 10 s', COL.cyan);
      drawRow(4, 'CPU IDLE', '82.4%, 1 min 82.8%', COL.text);
      drawRow(5, 'CORE ASLEEP', `${snap.stripDiffSavingsPct.toFixed(1)}% (WFI)`, COL.text);
      drawRow(6, 'WAKE-UPS / s', '118', COL.text);
      drawRow(7, 'TIME PER SLEEP', '6940 us [5/5 PERF]', COL.textDim);
    }
  }

  private renderStripDiffOverlay(ctx: CanvasRenderingContext2D, timeSec: number): void {
    const stripHeight = 24;
    const dirtyA = Math.floor(timeSec * 6) % 10;
    const dirtyB = (dirtyA + 4) % 10;

    for (let i = 0; i < 10; i++) {
      const y = i * stripHeight;
      if (i === dirtyA || i === dirtyB) {
        ctx.fillStyle = 'rgba(34, 211, 238, 0.16)';
        ctx.fillRect(0, y, TFT_WIDTH, stripHeight);
      }

      ctx.strokeStyle = 'rgba(34, 211, 238, 0.42)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(TFT_WIDTH, y + 0.5);
      ctx.stroke();

      ctx.fillStyle = 'rgba(103, 232, 249, 0.72)';
      ctx.font = '8px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`S${i}`, TFT_WIDTH - 3, y + 12);
    }
    ctx.textAlign = 'left';
  }
}
