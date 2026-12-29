import type { BoardId, VirtualDeckSnapshot, WorldMode } from '../types';

const MAC_WIDTH = 1024;
const MAC_HEIGHT = 640;

const BOARD_LABELS: Record<BoardId, { name: string; mcu: string; isa: string }> = {
  stm32f411ce_blackpill: { name: 'STM32F411CE BlackPill', mcu: 'STM32F411', isa: 'Cortex-M4F' },
  stm32g474ce_weact: { name: 'STM32G474CE WeAct', mcu: 'STM32G474', isa: 'Cortex-M4F' },
  rp2350_pico2_arm: { name: 'RP2350 Pico 2 (ARM)', mcu: 'RP2350', isa: 'Cortex-M33' },
  rp2350_pico2_riscv: { name: 'RP2350 Pico 2 (RV)', mcu: 'RP2350', isa: 'Hazard3 RV32' },
  esp32p4_pico: { name: 'ESP32-P4 Pico', mcu: 'ESP32-P4', isa: 'RV32IMFC' },
  esp32s3_feather: { name: 'ESP32-S3 Feather', mcu: 'ESP32-S3', isa: 'Xtensa LX7' },
};

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawTrafficLights(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  const colors = ['#ef4444', '#f59e0b', '#22c55e'];
  colors.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(x + i * 14, y, 4.5, 0, Math.PI * 2);
    ctx.fill();
  });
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
      this.renderStudioDesktop(ctx, snap, timeSec);
    } else if (mode === 'harness') {
      this.renderHarnessConsole(ctx, snap, timeSec);
    } else {
      this.renderFoundryWorkbench(ctx, snap, timeSec);
    }

    ctx.restore();
  }

  private renderStudioDesktop(
    ctx: CanvasRenderingContext2D,
    snap: VirtualDeckSnapshot,
    timeSec: number,
  ): void {
    // Aurora studio wallpaper
    const bg = ctx.createLinearGradient(0, 0, MAC_WIDTH, MAC_HEIGHT);
    bg.addColorStop(0, '#0a1024');
    bg.addColorStop(0.5, '#131b38');
    bg.addColorStop(1, '#0b1c2e');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, MAC_WIDTH, MAC_HEIGHT);

    const glowA = ctx.createRadialGradient(220, 190, 20, 220, 190, 340);
    glowA.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
    glowA.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = glowA;
    ctx.fillRect(0, 0, MAC_WIDTH, MAC_HEIGHT);

    const glowB = ctx.createRadialGradient(780, 460, 20, 780, 460, 320);
    glowB.addColorStop(0, 'rgba(168, 85, 247, 0.2)');
    glowB.addColorStop(1, 'rgba(168, 85, 247, 0)');
    ctx.fillStyle = glowB;
    ctx.fillRect(0, 0, MAC_WIDTH, MAC_HEIGHT);

    // macOS Top Menu Bar
    ctx.fillStyle = 'rgba(12, 18, 32, 0.88)';
    ctx.fillRect(0, 0, MAC_WIDTH, 30);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.fillRect(0, 29, MAC_WIDTH, 1);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 13px system-ui, -apple-system, sans-serif';
    ctx.fillText('   VMX Deck', 16, 15);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '12px system-ui, -apple-system, sans-serif';
    ctx.fillText('Audio   Devices   Web Bridge   Firmware   Window', 124, 15);

    // Highlighted VMX Deck Menu Bar Icon
    drawRoundedRect(ctx, 784, 4, 88, 22, 6);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#e0f2fe';
    ctx.font = 'bold 11px monospace';
    ctx.fillText('● VMX', 796, 15);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '11px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${snap.hostPlatform}  •  100%  •  14:28`, MAC_WIDTH - 14, 15);
    ctx.textAlign = 'left';

    // 4 App Windows on Left (2x2)
    this.renderMusicWindow(ctx, snap, timeSec, 22, 48, 306, 268);
    this.renderSafariWindow(ctx, snap, timeSec, 344, 48, 306, 268);
    this.renderCallWindow(ctx, snap, timeSec, 22, 334, 306, 282);
    this.renderTerminalWindow(ctx, snap, 344, 334, 306, 282);

    // Floating macOS VMX Deck Menu Bar Popover on Right
    this.renderVmxPopover(ctx, snap, 668, 42, 336, 576);
  }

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
    ctx.fillStyle = 'rgba(13, 21, 35, 0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(34, 197, 94, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();

    drawTrafficLights(ctx, x + 16, y + 16);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.fillText('Spotify — Lo-Fi Synth', x + 64, y + 16);

    ctx.fillStyle = '#22c55e';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText('Midnight Studio Rhodes', x + 18, y + 54);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '11px monospace';
    ctx.fillText(`PID ${sess?.pid ?? 4102} • Fmaj7–Em7–Dm7–Cmaj7`, x + 18, y + 74);

    // Animated waveform
    const waveY = y + 148;
    const amp = sess && !sess.muted ? 14 + sess.peak * 42 : 2;
    ctx.strokeStyle = sess?.muted ? '#475569' : '#22c55e';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let px = 0; px < w - 36; px += 4) {
      const norm = px / (w - 36);
      const env = Math.sin(norm * Math.PI);
      const wy =
        waveY +
        Math.sin(norm * 20 + timeSec * 5.2) * amp * env +
        Math.cos(norm * 9 - timeSec * 3.1) * (amp * 0.4) * env;
      if (px === 0) ctx.moveTo(x + 18 + px, wy);
      else ctx.lineTo(x + 18 + px, wy);
    }
    ctx.stroke();

    // Progress bar
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x + 18, y + h - 42, w - 36, 6);
    const prog = ((timeSec * 0.04) % 1) * (w - 36);
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(x + 18, y + h - 42, prog, 6);

    ctx.fillStyle = '#64748b';
    ctx.font = '10px monospace';
    ctx.fillText(sess?.muted ? 'MUTED BY DECK' : `VOL ${Math.round((sess?.volume ?? 0) * 100)}%`, x + 18, y + h - 20);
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
    ctx.fillStyle = 'rgba(13, 21, 35, 0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();

    drawTrafficLights(ctx, x + 16, y + 16);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.fillText('Safari — Synthwave Radio', x + 64, y + 16);

    // URL pill
    drawRoundedRect(ctx, x + 16, y + 34, w - 32, 22, 6);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.font = '10px monospace';
    ctx.fillText('https://synthwave.studio/live', x + 26, y + 45);

    // 16-bar spectrum visualizer
    const barCount = 16;
    const barW = Math.floor((w - 48) / barCount) - 3;
    const baseLine = y + 206;
    const level = sess && !sess.muted ? Math.max(0.08, sess.peak) : 0.03;

    for (let i = 0; i < barCount; i++) {
      const wave = 0.45 + 0.55 * Math.abs(Math.sin(timeSec * 4.5 + i * 0.65));
      const bh = Math.round(110 * level * wave);
      const bx = x + 24 + i * (barW + 3);
      ctx.fillStyle = sess?.muted ? '#334155' : i > 11 ? '#a855f7' : '#38bdf8';
      ctx.fillRect(bx, baseLine - bh, barW, bh);
    }

    ctx.fillStyle = '#94a3b8';
    ctx.font = '9px monospace';
    ctx.fillText('WebKit PID attribution -> Safari.app', x + 18, y + h - 22);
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
    ctx.fillStyle = 'rgba(13, 21, 35, 0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(168, 85, 247, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();

    drawTrafficLights(ctx, x + 16, y + 16);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.fillText('Meet — Studio Standup', x + 64, y + 16);

    // Avatar ring pulsing with voice peak
    const cx = x + w / 2;
    const cy = y + 116;
    const peak = sess && !sess.muted ? sess.peak : 0;

    ctx.strokeStyle = `rgba(168, 85, 247, ${(0.25 + peak * 0.65).toFixed(2)})`;
    ctx.lineWidth = 3 + peak * 8;
    ctx.beginPath();
    ctx.arc(cx, cy, 42 + peak * 12, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#1e1b4b';
    ctx.beginPath();
    ctx.arc(cx, cy, 38, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#e9d5ff';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('VMX', cx, cy);
    ctx.textAlign = 'left';

    // Voice-band oscilloscope
    const oy = y + 210;
    ctx.strokeStyle = sess?.muted ? '#475569' : '#a855f7';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let px = 0; px < w - 36; px += 4) {
      const norm = px / (w - 36);
      const val = Math.sin(norm * 30 + timeSec * 12) * peak * 24 * Math.sin(norm * Math.PI);
      if (px === 0) ctx.moveTo(x + 18 + px, oy + val);
      else ctx.lineTo(x + 18 + px, oy + val);
    }
    ctx.stroke();

    ctx.fillStyle = '#c084fc';
    ctx.font = '10px monospace';
    ctx.fillText('CoreAudio Process Tap • Voice Band', x + 18, y + h - 22);
  }

  private renderTerminalWindow(
    ctx: CanvasRenderingContext2D,
    snap: VirtualDeckSnapshot,
    x: number,
    y: number,
    w: number,
    h: number,
  ): void {
    drawRoundedRect(ctx, x, y, w, h, 12);
    ctx.fillStyle = 'rgba(7, 11, 20, 0.96)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = 1;
    ctx.stroke();

    drawTrafficLights(ctx, x + 16, y + 16);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 11px monospace';
    ctx.fillText('Terminal — vmx-deck --trace', x + 64, y + 16);

    ctx.fillStyle = '#22c55e';
    ctx.font = '10px monospace';
    ctx.fillText(`$ vmx-deck --cobs-trace (${snap.linkState})`, x + 14, y + 42);

    const packets = snap.recentPackets.slice(-11);
    packets.forEach((pkt, idx) => {
      const py = y + 64 + idx * 19;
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
      ctx.font = 'bold 9px monospace';
      ctx.fillText(`${dirTag} ${pkt.msgHex}`, x + 14, py);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '9px monospace';
      const label = `${pkt.msgType} ${pkt.summary}`;
      ctx.fillText(label.length > 36 ? `${label.slice(0, 35)}…` : label, x + 68, py);
    });
  }

  private renderVmxPopover(
    ctx: CanvasRenderingContext2D,
    snap: VirtualDeckSnapshot,
    x: number,
    y: number,
    w: number,
    h: number,
  ): void {
    // Glassmorphic popover shell
    drawRoundedRect(ctx, x, y, w, h, 16);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Header
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText('VMX Deck Mixer', x + 16, y + 26);

    const boardInfo = BOARD_LABELS[snap.activeBoard];
    drawRoundedRect(ctx, x + 16, y + 42, w - 32, 26, 7);
    ctx.fillStyle = '#111c32';
    ctx.fill();
    ctx.fillStyle = snap.linkState === 'READY' ? '#22c55e' : '#f59e0b';
    ctx.beginPath();
    ctx.arc(x + 28, y + 55, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 10px monospace';
    ctx.fillText(`${boardInfo.mcu} • ${snap.linkState}`, x + 38, y + 55);

    // Default Output Device Card
    const dev = snap.devices.find((d) => d.isDefault) ?? snap.devices[0];
    if (dev) {
      drawRoundedRect(ctx, x + 16, y + 80, w - 32, 64, 10);
      ctx.fillStyle = '#132038';
      ctx.fill();
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 9px monospace';
      ctx.fillText('DEFAULT OUTPUT', x + 28, y + 96);

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.fillText(dev.name, x + 28, y + 114);

      const devPct = Math.round(dev.volume * 100);
      ctx.fillStyle = dev.muted ? '#ef4444' : devPct > 100 ? '#e879f9' : '#38bdf8';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(dev.muted ? 'MUTE' : `${devPct}%`, x + w - 28, y + 114);
      ctx.textAlign = 'left';

      // Slider + VU
      const sx = x + 28;
      const sw = w - 56;
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(sx, y + 127, sw, 6);
      ctx.fillStyle = dev.muted ? '#475569' : '#38bdf8';
      ctx.fillRect(sx, y + 127, Math.round(sw * Math.min(1, dev.volume / snap.maxVolume)), 6);

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(sx, y + 136, sw, 3);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(sx, y + 136, Math.round(sw * Math.min(1, dev.peak)), 3);
    }

    // Applications Header
    ctx.fillStyle = '#64748b';
    ctx.font = 'bold 10px monospace';
    ctx.fillText('APPLICATIONS (5 ACTIVE)', x + 18, y + 164);

    // 5 Application rows
    snap.sessions.forEach((sess, idx) => {
      const ry = y + 180 + idx * 58;
      drawRoundedRect(ctx, x + 16, ry, w - 32, 50, 8);
      ctx.fillStyle = '#0d1526';
      ctx.fill();

      ctx.fillStyle = sess.synthColor;
      ctx.beginPath();
      ctx.arc(x + 29, ry + 17, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 11px system-ui, sans-serif';
      const shortName = sess.name.length > 24 ? `${sess.name.slice(0, 23)}…` : sess.name;
      ctx.fillText(shortName, x + 40, ry + 17);

      const pct = Math.round(sess.volume * 100);
      ctx.fillStyle = sess.muted ? '#ef4444' : pct > 100 ? '#e879f9' : '#e2e8f0';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(sess.muted ? 'MUTE' : `${pct}%`, x + w - 26, ry + 17);
      ctx.textAlign = 'left';

      // Slider bar
      const bx = x + 28;
      const bw = w - 56;
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(bx, ry + 30, bw, 5);
      ctx.fillStyle = sess.muted ? '#475569' : pct > 100 ? '#e879f9' : sess.synthColor;
      ctx.fillRect(bx, ry + 30, Math.round(bw * Math.min(1, sess.volume / snap.maxVolume)), 5);

      // Live VU bar + hold tick
      ctx.fillStyle = '#090e17';
      ctx.fillRect(bx, ry + 38, bw, 4);
      ctx.fillStyle = sess.peak > 0.85 ? '#ef4444' : sess.peak > 0.65 ? '#f59e0b' : '#22c55e';
      ctx.fillRect(bx, ry + 38, Math.round(bw * Math.min(1, sess.peak)), 4);
      if (sess.peakHold > 0.02) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(bx + Math.round(bw * Math.min(1, sess.peakHold)), ry + 38, 2, 4);
      }
    });

    // Footer: Web Pairing 6-digit code
    const fy = y + h - 94;
    drawRoundedRect(ctx, x + 16, fy, w - 32, 78, 10);
    ctx.fillStyle = '#121933';
    ctx.fill();
    ctx.strokeStyle = 'rgba(168, 85, 247, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#c084fc';
    ctx.font = 'bold 10px monospace';
    ctx.fillText('WEB MIXER PAIRING (X25519 + E2EE)', x + 28, fy + 18);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 22px monospace';
    ctx.fillText(snap.pairingCode, x + 28, fy + 44);

    ctx.fillStyle = '#22c55e';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${snap.webClientsConnected} CLIENT ONLINE`, x + w - 28, fy + 44);
    ctx.textAlign = 'left';

    ctx.fillStyle = '#94a3b8';
    ctx.font = '9px monospace';
    ctx.fillText(snap.hostKeyFingerprint, x + 28, fy + 66);
  }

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
    for (let gx = 0; gx < MAC_WIDTH; gx += 32) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, MAC_HEIGHT);
      ctx.stroke();
    }
    for (let gy = 0; gy < MAC_HEIGHT; gy += 32) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(MAC_WIDTH, gy);
      ctx.stroke();
    }

    // Top console bar
    ctx.fillStyle = '#0c1627';
    ctx.fillRect(0, 0, MAC_WIDTH, 42);
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(0, 41, MAC_WIDTH, 2);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 15px monospace';
    ctx.fillText('RENODE HIL + 5-TIER CI & LIBFUZZER CONSOLE', 20, 21);

    ctx.fillStyle = '#22d3ee';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(
      `TARGET: ${snap.activeBoard}  |  DMA DIFF: ${snap.stripDiffSavingsPct.toFixed(1)}%`,
      MAC_WIDTH - 20,
      21,
    );
    ctx.textAlign = 'left';

    // Left top: 6-Board Renode E2E Matrix
    drawRoundedRect(ctx, 20, 58, 490, 276, 10);
    ctx.fillStyle = '#0a1220';
    ctx.fill();
    ctx.strokeStyle = '#1e3a5f';
    ctx.stroke();

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('6-BOARD RENODE E2E MATRIX (22 ROBOT / PTY ASSERTIONS)', 36, 80);

    const boardIds = Object.keys(BOARD_LABELS) as BoardId[];
    boardIds.forEach((id, idx) => {
      const by = 104 + idx * 36;
      const active = id === snap.activeBoard;
      const info = BOARD_LABELS[id];

      ctx.fillStyle = active ? '#132842' : '#0d1729';
      ctx.fillRect(34, by, 462, 30);
      if (active) {
        ctx.fillStyle = '#22d3ee';
        ctx.fillRect(34, by, 4, 30);
      }

      ctx.fillStyle = active ? '#f8fafc' : '#cbd5e1';
      ctx.font = active ? 'bold 11px monospace' : '11px monospace';
      ctx.fillText(info.name, 46, by + 15);

      ctx.fillStyle = '#94a3b8';
      ctx.font = '10px monospace';
      ctx.fillText(info.isa, 270, by + 15);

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
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(status, 486, by + 15);
      ctx.textAlign = 'left';
    });

    // Right top: LibFuzzer & 5-Tier CI
    drawRoundedRect(ctx, 528, 58, 476, 276, 10);
    ctx.fillStyle = '#0a1220';
    ctx.fill();
    ctx.strokeStyle = '#3b245c';
    ctx.stroke();

    ctx.fillStyle = '#c084fc';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('LIBFUZZER & 5-TIER CI ENGINE (0 CRASHES)', 544, 80);

    const fuzzers = [
      { name: 'fuzz_cobs_decode', baseExec: 48200, cov: 96.4, color: '#22c55e' },
      { name: 'fuzz_protocol_frame', baseExec: 39400, cov: 94.1, color: '#38bdf8' },
      { name: 'fuzz_embr_tlv_ed25519', baseExec: 12800, cov: 91.8, color: '#f59e0b' },
      { name: 'fuzz_web_e2ee_chacha', baseExec: 27900, cov: 95.2, color: '#c084fc' },
    ];

    fuzzers.forEach((f, idx) => {
      const fy = 110 + idx * 54;
      const jitter = Math.round(Math.sin(timeSec * 3.7 + idx * 1.4) * 1450);
      const execPerSec = f.baseExec + jitter;

      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 11px monospace';
      ctx.fillText(f.name, 544, fy);

      ctx.fillStyle = f.color;
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`${execPerSec.toLocaleString()} exec/s  •  ${f.cov}% cov`, 986, fy);
      ctx.textAlign = 'left';

      ctx.fillStyle = '#1e293b';
      ctx.fillRect(544, fy + 14, 442, 10);
      const pulseW = Math.round(442 * (f.cov / 100));
      ctx.fillStyle = f.color;
      ctx.fillRect(544, fy + 14, pulseW, 10);
    });

    // Bottom: Live UART Packet & Bootloader Log
    drawRoundedRect(ctx, 20, 350, 984, 270, 10);
    ctx.fillStyle = '#070c16';
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.stroke();

    ctx.fillStyle = '#f59e0b';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(
      `EMBR BOOTLOADER: ${snap.bootloaderState} (${Math.round(snap.bootloaderProgress)}%) — ${snap.bootloaderMessage}`,
      36,
      374,
    );

    const packets = snap.recentPackets.slice(-10);
    packets.forEach((pkt, idx) => {
      const py = 404 + idx * 20;
      ctx.fillStyle = '#64748b';
      ctx.font = '10px monospace';
      ctx.fillText(`[${String(pkt.timestampMs).padStart(6, '0')}ms]`, 36, py);

      ctx.fillStyle = pkt.direction.includes('deck-to-host') ? '#38bdf8' : '#22c55e';
      ctx.font = 'bold 10px monospace';
      ctx.fillText(pkt.direction.padEnd(13), 130, py);

      ctx.fillStyle = '#f8fafc';
      ctx.fillText(`${pkt.msgHex} ${pkt.msgType.padEnd(20)}`, 250, py);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '10px monospace';
      ctx.fillText(pkt.summary, 460, py);
    });
  }

  private renderFoundryWorkbench(
    ctx: CanvasRenderingContext2D,
    snap: VirtualDeckSnapshot,
    timeSec: number,
  ): void {
    ctx.fillStyle = '#080c15';
    ctx.fillRect(0, 0, MAC_WIDTH, MAC_HEIGHT);

    // Header
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, MAC_WIDTH, 44);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 43, MAC_WIDTH, 2);

    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 15px monospace';
    ctx.fillText('VMX-DECK FOUNDRY  •  CMake Triple-Toolchain & vmxdeck.py TUI', 20, 22);

    ctx.fillStyle = '#34d399';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'right';
    ctx.fillText('SPDX 2.3 SBOM: VERIFIED', MAC_WIDTH - 20, 22);
    ctx.textAlign = 'left';

    // Left panel: CMake Target Dependency Graph
    drawRoundedRect(ctx, 20, 62, 484, 556, 10);
    ctx.fillStyle = '#0c1322';
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.stroke();

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('ACTIVE PRESET & TARGET GRAPH (vmxdeck.py)', 38, 86);

    const nodes = [
      { x: 140, y: 120, w: 244, h: 64, title: 'vmx-deck (Orchestrator)', sub: 'host + firmware + web', color: '#38bdf8' },
      { x: 44, y: 248, w: 196, h: 72, title: 'host (vmx C++23)', sub: `${snap.hostPlatform} audio engine`, color: '#22c55e' },
      { x: 280, y: 248, w: 196, h: 72, title: 'firmware (embr C11)', sub: BOARD_LABELS[snap.activeBoard].mcu, color: '#f59e0b' },
      { x: 44, y: 382, w: 196, h: 68, title: 'web (TypeScript)', sub: 'X25519 + ChaCha20 UI', color: '#a855f7' },
      { x: 280, y: 382, w: 196, h: 68, title: 'bootloader (embr)', sub: 'Ed25519 + Trial Slot', color: '#fb7185' },
    ];

    // Graph connectors
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2;
    const drawEdge = (x1: number, y1: number, x2: number, y2: number): void => {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    };
    drawEdge(262, 184, 142, 248);
    drawEdge(262, 184, 378, 248);
    drawEdge(142, 320, 142, 382);
    drawEdge(378, 320, 378, 382);

    const activePulse = Math.floor(timeSec * 1.4) % nodes.length;
    nodes.forEach((n, i) => {
      drawRoundedRect(ctx, n.x, n.y, n.w, n.h, 8);
      ctx.fillStyle = i === activePulse ? '#16243d' : '#0f172a';
      ctx.fill();
      ctx.strokeStyle = n.color;
      ctx.lineWidth = i === activePulse ? 2.5 : 1.5;
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 11px monospace';
      ctx.fillText(n.title, n.x + 12, n.y + 24);
      ctx.fillStyle = n.color;
      ctx.font = '10px monospace';
      ctx.fillText(n.sub, n.x + 12, n.y + 46);
    });

    // CLI invocation preview
    drawRoundedRect(ctx, 38, 482, 448, 114, 8);
    ctx.fillStyle = '#060a12';
    ctx.fill();
    ctx.fillStyle = '#22c55e';
    ctx.font = '11px monospace';
    ctx.fillText('$ python3 tools/vmxdeck.py build --all', 52, 506);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(`  [1/3] cmake --preset host-${snap.hostPlatform.toLowerCase()}   OK`, 52, 530);
    ctx.fillText(`  [2/3] cmake --preset fw-${BOARD_LABELS[snap.activeBoard].mcu.toLowerCase()}    OK`, 52, 552);
    ctx.fillText('  [3/3] npm --prefix web run build      OK', 52, 574);

    // Right Top: Triple-Toolchain Matrix
    drawRoundedRect(ctx, 522, 62, 482, 290, 10);
    ctx.fillStyle = '#0c1322';
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.stroke();

    ctx.fillStyle = '#f59e0b';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('TRIPLE-TOOLCHAIN MATRIX', 540, 86);

    const toolchains = [
      { lane: 'HOST C++23', compiler: 'AppleClang 16 / MSVC 19 / GCC 14', target: snap.hostPlatform, color: '#22c55e' },
      { lane: 'ARM CORTEX-M', compiler: 'arm-none-eabi-gcc 13.3 (Newlib)', target: 'STM32F4/G4 + RP2350', color: '#38bdf8' },
      { lane: 'RISC-V / ESP', compiler: 'riscv32-esp-elf + ESP-IDF 5.4', target: 'RP2350-RV + ESP32-P4/S3', color: '#f59e0b' },
      { lane: 'WEB / TS', compiler: 'Vite 6 + TypeScript 5.8 strict', target: 'E2EE Browser Companion', color: '#a855f7' },
    ];

    toolchains.forEach((tc, idx) => {
      const ty = 114 + idx * 56;
      drawRoundedRect(ctx, 538, ty, 450, 46, 7);
      ctx.fillStyle = '#111b2e';
      ctx.fill();
      ctx.fillStyle = tc.color;
      ctx.fillRect(538, ty, 4, 46);

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 11px monospace';
      ctx.fillText(tc.lane, 552, ty + 15);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '10px monospace';
      ctx.fillText(tc.compiler, 552, ty + 33);

      ctx.fillStyle = tc.color;
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(tc.target, 976, ty + 15);
      ctx.textAlign = 'left';
    });

    // Right Bottom: SPDX 2.3 SBOM & Signing Provenance
    drawRoundedRect(ctx, 522, 368, 482, 250, 10);
    ctx.fillStyle = '#0c1322';
    ctx.fill();
    ctx.strokeStyle = '#1f4d3f';
    ctx.stroke();

    ctx.fillStyle = '#34d399';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('SUPPLY CHAIN & SPDX 2.3 SBOM STATUS', 540, 392);

    const sbomLines = [
      ['SBOM Format', 'SPDX-2.3 JSON (host + fw + web)'],
      ['Firmware Signing', 'Ed25519 (offline release key)'],
      ['Host Key ID', snap.hostKeyFingerprint],
      ['Reproducible ELF', 'SOURCE_DATE_EPOCH pinned'],
      ['Active Board Tag', snap.activeBoard],
      ['Boot Policy', snap.bootloaderState],
    ];

    sbomLines.forEach(([k, v], idx) => {
      const sy = 424 + idx * 30;
      ctx.fillStyle = '#94a3b8';
      ctx.font = '11px monospace';
      ctx.fillText(k, 540, sy);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(v, 986, sy);
      ctx.textAlign = 'left';
    });
  }
}
