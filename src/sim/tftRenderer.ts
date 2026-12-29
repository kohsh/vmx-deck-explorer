import type {
  AudioDeviceState,
  AudioSessionState,
  BoardId,
  VirtualDeckSnapshot,
} from '../types';
import { VirtualDeckSim } from './virtualDeck';

const TFT_WIDTH = 320;
const TFT_HEIGHT = 240;

const BOARD_SHORT_TAGS: Record<BoardId, string> = {
  stm32f411ce_blackpill: 'F411',
  stm32g474ce_weact: 'G474',
  rp2350_pico2_arm: 'RP23A',
  rp2350_pico2_riscv: 'RP23R',
  esp32p4_pico: 'ESP4',
  esp32s3_feather: 'ESPS3',
};

const FADER_LABELS: Record<string, string> = {
  'sess-music': 'SPOT',
  'sess-browser': 'SAFA',
  'sess-call': 'MEET',
  'sess-game': 'GAME',
  'sess-system': 'SYS',
};

type FlattenedItem =
  | { kind: 'device'; item: AudioDeviceState }
  | { kind: 'session'; item: AudioSessionState };

function truncateText(text: string, maxChars: number): string {
  return text.length <= maxChars ? text : `${text.slice(0, maxChars - 1)}…`;
}

function vuSegmentColor(frac: number): string {
  if (frac > 0.85) return '#ef4444';
  if (frac > 0.65) return '#f59e0b';
  return '#22c55e';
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

    // Base ST7789 IPS obsidian backdrop
    ctx.fillStyle = '#070b12';
    ctx.fillRect(0, 0, TFT_WIDTH, TFT_HEIGHT);

    if (snap.displaySleeping) {
      this.renderSleepScreen(ctx, timeSec);
      ctx.restore();
      return;
    }

    if (snap.bootloaderState !== 'APP_CONFIRMED') {
      this.renderBootloaderScreen(ctx, snap, timeSec);
    } else {
      this.renderStatusBar(ctx, snap);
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
    const accent = isRejected ? '#ef4444' : isRollback ? '#f59e0b' : '#38bdf8';

    // Top bootloader header
    ctx.fillStyle = isRejected ? '#3b0b12' : isRollback ? '#362206' : '#0c1f35';
    ctx.fillRect(0, 0, TFT_WIDTH, 28);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 27, TFT_WIDTH, 2);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('VMXD BOOTLOADER', 10, 14);

    ctx.fillStyle = accent;
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`VXB- ${BOARD_SHORT_TAGS[snap.activeBoard]}`, TFT_WIDTH - 10, 14);
    ctx.textAlign = 'left';

    // Security / Ed25519 badge panel
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5;
    ctx.fillRect(12, 40, TFT_WIDTH - 24, 52);
    ctx.strokeRect(12, 40, TFT_WIDTH - 24, 52);

    // Shield icon
    const sx = 34;
    const sy = 66;
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 14);
    ctx.lineTo(sx + 12, sy - 9);
    ctx.lineTo(sx + 10, sy + 5);
    ctx.lineTo(sx, sy + 14);
    ctx.lineTo(sx - 10, sy + 5);
    ctx.lineTo(sx - 12, sy - 9);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#070b12';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(isRejected ? 'X' : isRollback ? '!' : 'OK', sx, sy + 1);
    ctx.textAlign = 'left';

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 12px monospace';
    const title = isRejected
      ? 'SIGNATURE REJECTED'
      : isRollback
        ? 'ROLLBACK RECOVERY'
        : `STATE: ${snap.bootloaderState}`;
    ctx.fillText(title, 56, 57);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '10px monospace';
    ctx.fillText('EMBR v2 • Ed25519 PubKey Pinned', 56, 75);

    // Progress bar
    const barX = 14;
    const barY = 108;
    const barW = TFT_WIDTH - 28;
    const barH = 22;

    ctx.fillStyle = '#111c2d';
    ctx.fillRect(barX, barY, barW, barH);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;
    ctx.strokeRect(barX, barY, barW, barH);

    const fillW = Math.round(((barW - 4) * Math.max(0, Math.min(100, snap.bootloaderProgress))) / 100);
    ctx.fillStyle = accent;
    ctx.fillRect(barX + 2, barY + 2, fillW, barH - 4);

    // Shimmer pulse while busy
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

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${Math.round(snap.bootloaderProgress)}%`, TFT_WIDTH / 2, barY + barH / 2);
    ctx.textAlign = 'left';

    // Wrapped bootloader message
    ctx.fillStyle = isRejected ? '#fca5a5' : isRollback ? '#fde68a' : '#cbd5e1';
    ctx.font = '10px monospace';
    const words = snap.bootloaderMessage.split(' ');
    let line = '';
    let y = 148;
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

    // Bottom footer
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, TFT_HEIGHT - 22, TFT_WIDTH, 22);
    ctx.fillStyle = '#64748b';
    ctx.font = '10px monospace';
    ctx.fillText(`Board: ${snap.activeBoard}`, 10, TFT_HEIGHT - 11);
  }

  private renderStatusBar(ctx: CanvasRenderingContext2D, snap: VirtualDeckSnapshot): void {
    ctx.fillStyle = '#0e1624';
    ctx.fillRect(0, 0, TFT_WIDTH, 24);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 23, TFT_WIDTH, 1);

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 11px monospace';
    ctx.fillText('VMX DECK', 8, 12);

    // Mode pill
    const modeLabel =
      snap.screenMode === 'DIAGNOSTICS'
        ? `DIAG ${snap.diagnosticsPage + 1}/5`
        : snap.screenMode === 'MIXER_LIST'
          ? 'MIXER'
          : snap.screenMode === 'FOCUS_VU'
            ? 'FOCUS'
            : snap.screenMode === 'FADER_BANK'
              ? 'FADERS'
              : 'SETTINGS';

    ctx.fillStyle = '#172554';
    ctx.fillRect(114, 4, 84, 16);
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 1;
    ctx.strokeRect(114, 4, 84, 16);

    ctx.fillStyle = '#dbeafe';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(modeLabel, 156, 12);
    ctx.textAlign = 'left';

    // Board tag + link status LED
    const boardTag = BOARD_SHORT_TAGS[snap.activeBoard];
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(boardTag, TFT_WIDTH - 22, 12);
    ctx.textAlign = 'left';

    const linkColor =
      snap.linkState === 'READY'
        ? '#22c55e'
        : snap.linkState === 'SUSPENDED'
          ? '#f59e0b'
          : '#38bdf8';
    ctx.fillStyle = linkColor;
    ctx.beginPath();
    ctx.arc(TFT_WIDTH - 11, 12, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  private getFlattenedItems(snap: VirtualDeckSnapshot): FlattenedItem[] {
    return [
      ...snap.devices.map((item) => ({ kind: 'device' as const, item })),
      ...snap.sessions.map((item) => ({ kind: 'session' as const, item })),
    ];
  }

  private renderMixerList(ctx: CanvasRenderingContext2D, snap: VirtualDeckSnapshot): void {
    const items = this.getFlattenedItems(snap);
    const visibleRows = 6;
    const rowH = 35;
    const startY = 26;

    const maxOffset = Math.max(0, items.length - visibleRows);
    const scrollOffset = Math.max(0, Math.min(maxOffset, snap.selectedIndex - 2));

    for (let row = 0; row < visibleRows; row++) {
      const idx = scrollOffset + row;
      if (idx >= items.length) break;

      const entry = items[idx];
      const y = startY + row * rowH;
      const selected = idx === snap.selectedIndex;

      ctx.fillStyle = selected ? '#132238' : row % 2 === 0 ? '#090e17' : '#0b121e';
      ctx.fillRect(4, y, TFT_WIDTH - 8, rowH - 2);

      if (selected) {
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(4, y, 3, rowH - 2);
      }

      // Badge / dot
      if (entry.kind === 'device') {
        ctx.fillStyle = entry.item.isDefault ? '#38bdf8' : '#64748b';
        ctx.font = 'bold 9px monospace';
        ctx.fillText(entry.item.isDefault ? 'OUT*' : 'OUT ', 12, y + 10);
      } else {
        ctx.fillStyle = entry.item.synthColor;
        ctx.beginPath();
        ctx.arc(17, y + 10, 4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Name
      ctx.fillStyle = selected ? '#f8fafc' : '#cbd5e1';
      ctx.font = selected ? 'bold 11px monospace' : '11px monospace';
      ctx.fillText(truncateText(entry.item.name, 22), 38, y + 10);

      // Mute badge + % text
      const pct = Math.round(entry.item.volume * 100);
      if (entry.item.muted) {
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(TFT_WIDTH - 72, y + 3, 22, 13);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 9px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('M', TFT_WIDTH - 61, y + 10);
        ctx.textAlign = 'left';
      }

      ctx.fillStyle = pct > 100 ? '#e879f9' : entry.item.muted ? '#64748b' : '#f8fafc';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`${pct}%`, TFT_WIDTH - 10, y + 10);
      ctx.textAlign = 'left';

      // Volume bar (with >100% magenta Linux PipeWire boost zone)
      const barX = 12;
      const barW = TFT_WIDTH - 24;
      const volY = y + 19;
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(barX, volY, barW, 5);

      const maxScale = snap.maxVolume;
      const normalRatio = Math.min(1, entry.item.volume) / maxScale;
      ctx.fillStyle = entry.item.muted
        ? '#475569'
        : entry.kind === 'session'
          ? entry.item.synthColor
          : '#38bdf8';
      ctx.fillRect(barX, volY, Math.round(barW * normalRatio), 5);

      if (entry.item.volume > 1.0 && maxScale > 1.0) {
        const startBoostX = barX + Math.round((barW * 1.0) / maxScale);
        const boostW = Math.round((barW * (entry.item.volume - 1.0)) / maxScale);
        ctx.fillStyle = '#e879f9';
        ctx.fillRect(startBoostX, volY, boostW, 5);
      }

      // Live VU meter + peak hold tick
      const vuY = y + 26;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(barX, vuY, barW, 4);
      const vuW = Math.round(barW * Math.min(1, entry.item.peak));
      if (vuW > 0) {
        ctx.fillStyle = vuSegmentColor(entry.item.peak);
        ctx.fillRect(barX, vuY, vuW, 4);
      }
      if (entry.item.peakHold > 0.02) {
        const holdX = barX + Math.min(barW - 2, Math.round(barW * entry.item.peakHold));
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(holdX, vuY, 2, 4);
      }
    }
  }

  private renderFocusVu(ctx: CanvasRenderingContext2D, snap: VirtualDeckSnapshot): void {
    const items = this.getFlattenedItems(snap);
    const entry = items[Math.min(snap.selectedIndex, items.length - 1)];
    if (!entry) return;

    const accent = entry.kind === 'session' ? entry.item.synthColor : '#38bdf8';
    const pct = Math.round(entry.item.volume * 100);
    const uqHex = `0x${VirtualDeckSim.floatToUq115(entry.item.volume).toString(16).toUpperCase().padStart(4, '0')}`;

    // Title & subtitle
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(truncateText(entry.item.name, 26), 12, 42);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '10px monospace';
    const subtitle =
      entry.kind === 'device'
        ? `OUTPUT HANDLE #${entry.item.handle} • ${entry.item.isDefault ? 'DEFAULT' : 'AUX'}`
        : `PID ${entry.item.pid} • HANDLE #${entry.item.handle} • ${snap.hostPlatform}`;
    ctx.fillText(subtitle, 12, 58);

    // Radial VU gauge on left
    const cx = 78;
    const cy = 128;
    const r = 44;
    const startAngle = Math.PI * 0.78;
    const sweepAngle = Math.PI * 1.44;

    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, r, startAngle, startAngle + sweepAngle);
    ctx.stroke();

    const peakAngle = startAngle + sweepAngle * Math.min(1, entry.item.peak);
    ctx.strokeStyle = entry.item.muted ? '#475569' : vuSegmentColor(entry.item.peak);
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, r, startAngle, peakAngle);
    ctx.stroke();

    // White peak-hold marker on arc
    const holdAngle = startAngle + sweepAngle * Math.min(1, entry.item.peakHold);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(holdAngle) * (r - 8), cy + Math.sin(holdAngle) * (r - 8));
    ctx.lineTo(cx + Math.cos(holdAngle) * (r + 8), cy + Math.sin(holdAngle) * (r + 8));
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('PEAK', cx, cy - 6);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 13px monospace';
    ctx.fillText(`${Math.round(entry.item.peak * 100)}%`, cx, cy + 10);
    ctx.textAlign = 'left';

    // Big percentage & UQ1.15 on right
    ctx.fillStyle = pct > 100 ? '#e879f9' : entry.item.muted ? '#64748b' : '#f8fafc';
    ctx.font = 'bold 38px monospace';
    ctx.fillText(`${pct}%`, 154, 108);

    ctx.fillStyle = accent;
    ctx.font = 'bold 11px monospace';
    ctx.fillText(`UQ1.15: ${uqHex}`, 156, 136);

    // Mute status pill
    ctx.fillStyle = entry.item.muted ? '#dc2626' : '#065f46';
    ctx.fillRect(156, 148, 86, 20);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(entry.item.muted ? 'MUTED' : 'ACTIVE', 199, 158);
    ctx.textAlign = 'left';

    // Bottom 24-segment horizontal LED VU meter
    const segCount = 24;
    const segGap = 3;
    const totalW = TFT_WIDTH - 24;
    const segW = Math.floor((totalW - segGap * (segCount - 1)) / segCount);
    const segY = 192;
    const segH = 22;

    const litCount = Math.round(entry.item.peak * segCount);
    const holdIdx = Math.min(segCount - 1, Math.floor(entry.item.peakHold * segCount));

    for (let i = 0; i < segCount; i++) {
      const sx = 12 + i * (segW + segGap);
      const frac = (i + 1) / segCount;
      if (i < litCount && !entry.item.muted) {
        ctx.fillStyle = vuSegmentColor(frac);
      } else {
        ctx.fillStyle = '#141e30';
      }
      ctx.fillRect(sx, segY, segW, segH);

      if (i === holdIdx && entry.item.peakHold > 0.03) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sx, segY - 3, segW, 3);
      }
    }

    ctx.fillStyle = '#64748b';
    ctx.font = '9px monospace';
    ctx.fillText('-inf', 12, 226);
    ctx.textAlign = 'center';
    ctx.fillText('-12dB', TFT_WIDTH / 2, 226);
    ctx.textAlign = 'right';
    ctx.fillText('0dBFS', TFT_WIDTH - 12, 226);
    ctx.textAlign = 'left';
  }

  private renderFaderBank(ctx: CanvasRenderingContext2D, snap: VirtualDeckSnapshot): void {
    const sessions = snap.sessions;
    const colCount = sessions.length;
    const colW = Math.floor((TFT_WIDTH - 16) / colCount);
    const selectedSessIdx = snap.selectedIndex - snap.devices.length;

    for (let i = 0; i < colCount; i++) {
      const sess = sessions[i];
      const x = 8 + i * colW;
      const isSelected = i === selectedSessIdx;

      ctx.fillStyle = isSelected ? '#132238' : '#0b111c';
      ctx.fillRect(x + 2, 30, colW - 4, 202);
      if (isSelected) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x + 2, 30, colW - 4, 202);
      }

      // Label
      ctx.fillStyle = isSelected ? '#f8fafc' : sess.synthColor;
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(FADER_LABELS[sess.id] ?? `CH${i + 1}`, x + colW / 2, 43);

      // Fader track + live vertical VU column
      const trackTop = 56;
      const trackH = 138;
      const faderX = x + 14;
      const vuX = x + colW - 22;

      // Boost region indicator on Linux
      if (snap.maxVolume > 1.0) {
        const boostH = Math.round(trackH * (0.5 / 1.5));
        ctx.fillStyle = 'rgba(232, 121, 249, 0.16)';
        ctx.fillRect(faderX - 4, trackTop, 14, boostH);
      }

      // Fader slot
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(faderX, trackTop, 6, trackH);

      const volFrac = Math.min(1, sess.volume / snap.maxVolume);
      const fillH = Math.round(trackH * volFrac);
      ctx.fillStyle = sess.muted ? '#475569' : sess.volume > 1.0 ? '#e879f9' : sess.synthColor;
      ctx.fillRect(faderX, trackTop + trackH - fillH, 6, fillH);

      // Fader knob cap
      const capY = trackTop + trackH - fillH;
      ctx.fillStyle = isSelected ? '#f8fafc' : '#cbd5e1';
      ctx.fillRect(faderX - 5, capY - 4, 16, 8);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(faderX - 4, capY - 1, 14, 2);

      // Live vertical VU column
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(vuX, trackTop, 10, trackH);
      const vuH = Math.round(trackH * Math.min(1, sess.peak));
      if (vuH > 0 && !sess.muted) {
        ctx.fillStyle = vuSegmentColor(sess.peak);
        ctx.fillRect(vuX, trackTop + trackH - vuH, 10, vuH);
      }
      if (sess.peakHold > 0.02) {
        const holdY = trackTop + trackH - Math.round(trackH * Math.min(1, sess.peakHold));
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(vuX - 1, holdY, 12, 2);
      }

      // Bottom percentage or MUTE
      const pct = Math.round(sess.volume * 100);
      ctx.fillStyle = sess.muted ? '#ef4444' : pct > 100 ? '#e879f9' : '#e2e8f0';
      ctx.font = 'bold 10px monospace';
      ctx.fillText(sess.muted ? 'MUTE' : `${pct}%`, x + colW / 2, 214);
      ctx.textAlign = 'left';
    }
  }

  private renderSettings(ctx: CanvasRenderingContext2D, snap: VirtualDeckSnapshot): void {
    const rows: { label: string; value: string; barFrac?: number }[] = [
      {
        label: 'Peak Rate',
        value:
          snap.peakRateMs === 0
            ? 'OFF'
            : `${snap.peakRateMs}ms (${Math.round(1000 / snap.peakRateMs)}Hz)`,
      },
      {
        label: 'Volume Step',
        value: `${snap.volumeStepPct}% / detent`,
      },
      {
        label: 'Backlight',
        value: `${snap.backlightPct}%`,
        barFrac: snap.backlightPct / 100,
      },
      {
        label: 'Resync Now',
        value: '[K2 -> SNAPSHOT]',
      },
    ];

    for (let i = 0; i < rows.length; i++) {
      const y = 36 + i * 42;
      const active = i === snap.settingsIndex;
      const row = rows[i];

      ctx.fillStyle = active ? '#132238' : '#0b121e';
      ctx.fillRect(10, y, TFT_WIDTH - 20, 34);
      if (active) {
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(10, y, 4, 34);
      }

      ctx.fillStyle = active ? '#f8fafc' : '#cbd5e1';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(row.label, 22, y + 17);

      ctx.fillStyle = active ? '#38bdf8' : '#94a3b8';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(row.value, TFT_WIDTH - 18, y + 17);
      ctx.textAlign = 'left';

      if (row.barFrac !== undefined) {
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(140, y + 26, 120, 4);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(140, y + 26, Math.round(120 * row.barFrac), 4);
      }
    }

    ctx.fillStyle = '#64748b';
    ctx.font = '10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('K1: Move  •  K2: Change  •  Hold K1: Sleep', TFT_WIDTH / 2, 224);
    ctx.textAlign = 'left';
  }

  private renderDiagnostics(
    ctx: CanvasRenderingContext2D,
    snap: VirtualDeckSnapshot,
    timeSec: number,
  ): void {
    const titles = [
      '1/5 TASKS & CPU',
      '2/5 STACK HWM',
      '3/5 DMA STRIP DIFF',
      '4/5 COBS LINK',
      '5/5 SLEEP & BOOT',
    ];
    const page = snap.diagnosticsPage % 5;

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(titles[page], 12, 40);

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(12, 50, TFT_WIDTH - 24, 1);

    if (page === 0) {
      const tasks = [
        { name: 'ProtocolTask', pct: 4.2, color: '#38bdf8' },
        { name: 'InputTask', pct: 1.1, color: '#22c55e' },
        { name: 'DisplayTask', pct: 11.4, color: '#f59e0b' },
        { name: 'HealthTask', pct: 0.6, color: '#a855f7' },
        { name: 'IDLE', pct: 82.7, color: '#64748b' },
      ];
      tasks.forEach((t, idx) => {
        const y = 68 + idx * 30;
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '11px monospace';
        ctx.fillText(t.name, 14, y);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(128, y - 5, 120, 10);
        ctx.fillStyle = t.color;
        ctx.fillRect(128, y - 5, Math.round(120 * (t.pct / 100)), 10);
        ctx.fillStyle = '#94a3b8';
        ctx.textAlign = 'right';
        ctx.fillText(`${t.pct.toFixed(1)}%`, TFT_WIDTH - 14, y);
        ctx.textAlign = 'left';
      });
    } else if (page === 1) {
      const lines = [
        ['ProtocolTask HWM', '412 words free'],
        ['InputTask HWM', '296 words free'],
        ['DisplayTask HWM', '540 words free'],
        ['HealthTask HWM', '224 words free'],
        ['Heap Min Ever', '18,432 bytes'],
      ];
      lines.forEach(([k, v], idx) => {
        const y = 70 + idx * 29;
        ctx.fillStyle = '#94a3b8';
        ctx.font = '11px monospace';
        ctx.fillText(k, 14, y);
        ctx.fillStyle = '#22c55e';
        ctx.font = 'bold 11px monospace';
        ctx.textAlign = 'right';
        ctx.fillText(v, TFT_WIDTH - 14, y);
        ctx.textAlign = 'left';
      });
    } else if (page === 2) {
      const lines = [
        ['Strip Geometry', '10 x 24px RGB565'],
        ['Full vs Diff SPI', '73ms -> 14ms'],
        ['DMA Savings', `${snap.stripDiffSavingsPct.toFixed(1)}% skipped`],
      ];
      lines.forEach(([k, v], idx) => {
        const y = 68 + idx * 26;
        ctx.fillStyle = '#94a3b8';
        ctx.font = '11px monospace';
        ctx.fillText(k, 14, y);
        ctx.fillStyle = '#38bdf8';
        ctx.font = 'bold 11px monospace';
        ctx.textAlign = 'right';
        ctx.fillText(v, TFT_WIDTH - 14, y);
        ctx.textAlign = 'left';
      });

      // Live 10-strip dirty bitmap preview
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '10px monospace';
      ctx.fillText('Active Dirty Strips (S0..S9):', 14, 152);
      const activeIdx = Math.floor(timeSec * 5) % 10;
      for (let s = 0; s < 10; s++) {
        const sx = 14 + s * 29;
        const dirty = s === activeIdx || s === (activeIdx + 3) % 10;
        ctx.fillStyle = dirty ? '#06b6d4' : '#1e293b';
        ctx.fillRect(sx, 166, 24, 34);
        ctx.fillStyle = dirty ? '#04121d' : '#64748b';
        ctx.font = 'bold 9px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`S${s}`, sx + 12, 183);
      }
      ctx.textAlign = 'left';
    } else if (page === 3) {
      const lastSeq = snap.recentPackets[snap.recentPackets.length - 1]?.seq ?? 0;
      const lines = [
        ['Link State', snap.linkState],
        ['Host Platform', `${snap.hostPlatform} (${Math.round(snap.maxVolume * 100)}%)`],
        ['COBS + CRC16', `seq=${lastSeq} • 0 err`],
        ['Peak Stream', snap.peakRateMs === 0 ? 'OFF' : `${snap.peakRateMs}ms`],
        ['Web E2EE Clients', `${snap.webClientsConnected} connected`],
      ];
      lines.forEach(([k, v], idx) => {
        const y = 70 + idx * 29;
        ctx.fillStyle = '#94a3b8';
        ctx.font = '11px monospace';
        ctx.fillText(k, 14, y);
        ctx.fillStyle = '#e2e8f0';
        ctx.font = 'bold 11px monospace';
        ctx.textAlign = 'right';
        ctx.fillText(v, TFT_WIDTH - 14, y);
        ctx.textAlign = 'left';
      });
    } else {
      const lines = [
        ['Boot State', snap.bootloaderState],
        ['Board Target', BOARD_SHORT_TAGS[snap.activeBoard]],
        ['Backlight PWM', `${snap.backlightPct}%`],
        ['Sleep Trigger', 'Long K1 (700ms)'],
        ['Signature', 'Ed25519 Verified'],
      ];
      lines.forEach(([k, v], idx) => {
        const y = 70 + idx * 29;
        ctx.fillStyle = '#94a3b8';
        ctx.font = '11px monospace';
        ctx.fillText(k, 14, y);
        ctx.fillStyle = '#a855f7';
        ctx.font = 'bold 11px monospace';
        ctx.textAlign = 'right';
        ctx.fillText(v, TFT_WIDTH - 14, y);
        ctx.textAlign = 'left';
      });
    }

    ctx.fillStyle = '#64748b';
    ctx.font = '9px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('Turn K1 to flip diagnostics pages (1-5)', TFT_WIDTH / 2, 224);
    ctx.textAlign = 'left';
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
