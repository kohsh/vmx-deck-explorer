import type { VirtualDeckSnapshot } from '../types';

export interface ScreenHitAction {
  kind:
    | 'device-slider'
    | 'device-mute'
    | 'session-slider'
    | 'session-mute'
    | 'toggle-pairing'
    | 'none';
  targetId?: string;
  value?: number; // 0..maxVolume if clicked on slider
  label: string;
}

const PHONE_WIDTH = 390;
const PHONE_HEIGHT = 780;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function computePhoneSliderValue(u: number, maxVolume: number): number {
  const px = clamp(u, 0, 1) * PHONE_WIDTH;
  const sliderX0 = 26;
  const sliderW = 256;
  return clamp((px - sliderX0) / sliderW, 0, 1) * maxVolume;
}

export function hitTestPhoneScreen(
  u: number,
  v: number,
  snap: VirtualDeckSnapshot,
  showingPairing: boolean,
): ScreenHitAction {
  if (u < 0 || u > 1 || v < 0 || v > 1) {
    return { kind: 'none', label: '' };
  }

  const px = u * PHONE_WIDTH;
  const py = (1 - v) * PHONE_HEIGHT;

  // 1. Sticky header right-side pill (y: 76..128, right half)
  if (py >= 76 && py <= 128 && px >= 208 && px <= 382) {
    return {
      kind: 'toggle-pairing',
      label: showingPairing
        ? 'Click · Back to Web Mixer'
        : 'Click · Preview 6-Digit Pairing',
    };
  }

  // 2. Pairing card view (cx: 16..374, cy: 152..568)
  if (showingPairing) {
    if (px >= 16 && px <= 374 && py >= 152 && py <= 568) {
      return {
        kind: 'toggle-pairing',
        label: 'Click · Toggle Pairing View',
      };
    }
    return { kind: 'none', label: '' };
  }

  // 3. Live Web Mixer device card rows (cardX=12, cardY=140, cardW=366)
  const cardX = 12;
  const cardY = 140;
  const cardW = PHONE_WIDTH - 24;
  const deviceHeaderH = 38;
  const rowH = 87;
  const padX = 14;
  const muteW = 70;
  const colGap = 12;
  const sliderX0 = cardX + padX; // 26
  const sliderW = cardW - padX * 2 - muteW - colGap; // 256

  if (px < cardX || px > cardX + cardW) {
    return { kind: 'none', label: '' };
  }

  const dev = snap.devices.find((d) => d.isDefault) ?? snap.devices[0];
  const masterY0 = cardY + deviceHeaderH; // 178

  if (dev && py >= masterY0 && py < masterY0 + rowH) {
    if (px >= 285) {
      return {
        kind: 'device-mute',
        targetId: dev.id,
        label: 'Click · Toggle Mute · Scroll · Adjust Volume',
      };
    }
    const val = clamp((px - sliderX0) / sliderW, 0, 1) * snap.maxVolume;
    const pct = Math.round(dev.volume * 100);
    return {
      kind: 'device-slider',
      targetId: dev.id,
      value: val,
      label: `Scroll / Click · Master (${pct}%)`,
    };
  }

  const sessions = snap.sessions.slice(0, 5);
  for (let idx = 0; idx < sessions.length; idx++) {
    const sess = sessions[idx];
    const ry = masterY0 + (idx + 1) * rowH;
    if (py >= ry && py < ry + rowH) {
      if (px >= 285) {
        return {
          kind: 'session-mute',
          targetId: sess.id,
          label: 'Click · Toggle Mute · Scroll · Adjust Volume',
        };
      }
      const val = clamp((px - sliderX0) / sliderW, 0, 1) * snap.maxVolume;
      const pct = Math.round(sess.volume * 100);
      return {
        kind: 'session-slider',
        targetId: sess.id,
        value: val,
        label: `Scroll / Click · ${sess.name} (${pct}%)`,
      };
    }
  }

  return { kind: 'none', label: '' };
}

// Exact palette from D:\dev\vmx-deck\src\web_client\page\style.css (dark mode)
const COL = {
  bg: '#16181d',
  card: '#20232a',
  text: '#eef0f4',
  muted: '#9aa1ad',
  line: '#2e323b',
  accent: '#4f8cff',
  meter: '#22a559',
  meterHot: '#e0a100',
  danger: '#d93a3a',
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

function truncateText(text: string, maxChars: number): string {
  return text.length <= maxChars ? text : `${text.slice(0, maxChars - 1)}…`;
}

export class PhoneScreenRenderer {
  public readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private showPairing = false;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = PHONE_WIDTH;
    this.canvas.height = PHONE_HEIGHT;
    this.ctx = this.canvas.getContext('2d');
  }

  setShowPairing(show: boolean): void {
    this.showPairing = show;
  }

  getShowPairing(): boolean {
    return this.showPairing;
  }

  render(snap: VirtualDeckSnapshot, timeSec: number): void {
    const ctx = this.ctx;
    if (!ctx) return;

    ctx.save();
    ctx.textBaseline = 'middle';

    // Page background (--bg: #16181d)
    ctx.fillStyle = COL.bg;
    ctx.fillRect(0, 0, PHONE_WIDTH, PHONE_HEIGHT);

    // 1. Mobile Status Bar + Browser URL Pill
    this.renderBrowserChrome(ctx);

    // 2. Sticky Header: "VMX Deck" + Connected / Disconnected pill
    this.renderHeader(ctx, snap);

    // 3. Body: Either Pairing card (.pair) or Live Mixer (.device)
    if (this.showPairing) {
      this.renderPairingCard(ctx, snap, timeSec);
    } else {
      this.renderDeviceMixer(ctx, snap);
    }

    // 4. Subtle bottom security/WASM footer
    this.renderFooterBadge(ctx, timeSec);

    ctx.restore();
  }

  private renderBrowserChrome(ctx: CanvasRenderingContext2D): void {
    // Status bar (y: 0..34)
    ctx.fillStyle = '#111318';
    ctx.fillRect(0, 0, PHONE_WIDTH, 76);

    // Time on left
    ctx.fillStyle = '#eef0f4';
    ctx.font = '600 13px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillText('9:41', 20, 18);

    // Dynamic Island / notch hint
    drawRoundedRect(ctx, 148, 8, 94, 20, 10);
    ctx.fillStyle = '#06070a';
    ctx.fill();

    // Signal bars, Wi-Fi arc, Battery on right
    const rx = 310;
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i < 3 ? '#eef0f4' : '#6b7280';
      ctx.fillRect(rx + i * 4, 21 - (i + 1) * 2.5, 2.5, (i + 1) * 2.5);
    }
    // Wi-Fi dot + arcs
    ctx.strokeStyle = '#eef0f4';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(336, 21, 5.5, Math.PI * 1.22, Math.PI * 1.78);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(336, 21, 2.8, Math.PI * 1.22, Math.PI * 1.78);
    ctx.stroke();
    ctx.fillStyle = '#eef0f4';
    ctx.beginPath();
    ctx.arc(336, 21, 1.1, 0, Math.PI * 2);
    ctx.fill();

    // Battery outline + fill
    drawRoundedRect(ctx, 349, 13, 21, 10, 2.5);
    ctx.strokeStyle = '#9aa1ad';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    drawRoundedRect(ctx, 351, 15, 16, 6, 1.2);
    ctx.fillStyle = '#22a559';
    ctx.fill();
    ctx.fillStyle = '#9aa1ad';
    ctx.fillRect(371, 16, 2, 4);

    // Browser URL pill (y: 38..68)
    drawRoundedRect(ctx, 16, 38, PHONE_WIDTH - 32, 30, 15);
    ctx.fillStyle = '#1e2129';
    ctx.fill();
    ctx.strokeStyle = '#2e323b';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#9aa1ad';
    ctx.font = '500 12px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🔒  192.168.1.42:8765 — 60 KB WASM', PHONE_WIDTH / 2, 53);
    ctx.textAlign = 'left';

    ctx.fillStyle = COL.line;
    ctx.fillRect(0, 75, PHONE_WIDTH, 1);
  }

  private renderHeader(ctx: CanvasRenderingContext2D, snap: VirtualDeckSnapshot): void {
    const hy = 76;
    const hh = 52;
    ctx.fillStyle = COL.bg;
    ctx.fillRect(0, hy, PHONE_WIDTH, hh);
    ctx.fillStyle = COL.line;
    ctx.fillRect(0, hy + hh - 1, PHONE_WIDTH, 1);

    // <h1>VMX Deck</h1>
    ctx.fillStyle = COL.text;
    ctx.font = '700 19px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillText('VMX Deck', 16, hy + hh / 2);

    // Status pill (.link) with subtle click-to-pair discoverability hint
    const isReady = snap.linkState === 'READY';
    const label = this.showPairing
      ? 'Pairing ⇄ Mixer'
      : isReady
        ? 'Connected ⇄ Pair'
        : 'Offline ⇄ Pair';
    const pillBg = this.showPairing
      ? 'rgba(79, 140, 255, 0.22)'
      : isReady
        ? 'rgba(34, 165, 89, 0.22)'
        : 'rgba(217, 58, 58, 0.20)';
    const pillStroke = this.showPairing
      ? 'rgba(79, 140, 255, 0.45)'
      : isReady
        ? 'rgba(34, 165, 89, 0.42)'
        : 'rgba(217, 58, 58, 0.42)';
    const pillFg = this.showPairing
      ? COL.accent
      : isReady
        ? COL.meter
        : COL.danger;

    ctx.font = '600 12px system-ui, -apple-system, "Segoe UI", sans-serif';
    const textW = ctx.measureText(label).width;
    const pillW = Math.max(108, Math.ceil(textW + 22));
    const pillH = 26;
    const pillX = PHONE_WIDTH - 16 - pillW;
    const pillY = hy + (hh - pillH) / 2;

    drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 13);
    ctx.fillStyle = pillBg;
    ctx.fill();
    ctx.strokeStyle = pillStroke;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = pillFg;
    ctx.textAlign = 'center';
    ctx.fillText(label, pillX + pillW / 2, pillY + pillH / 2 + 0.5);
    ctx.textAlign = 'left';
  }

  private renderPairingCard(
    ctx: CanvasRenderingContext2D,
    snap: VirtualDeckSnapshot,
    timeSec: number,
  ): void {
    const cx = 16;
    const cy = 152;
    const cw = PHONE_WIDTH - 32;
    const ch = 416;

    drawRoundedRect(ctx, cx, cy, cw, ch, 14);
    ctx.fillStyle = COL.card;
    ctx.fill();
    ctx.strokeStyle = COL.line;
    ctx.lineWidth = 1;
    ctx.stroke();

    // <h2>Pair this device</h2>
    ctx.fillStyle = COL.text;
    ctx.font = '700 18px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillText('Pair this device', cx + 20, cy + 32);

    // Paragraph 1
    ctx.fillStyle = COL.muted;
    ctx.font = '400 13px system-ui, -apple-system, "Segoe UI", sans-serif';
    const p1 = [
      'On the computer, open VMX Deck from',
      'the menu bar or tray: this device is listed',
      'as iPhone Safari. Choose Approve.',
    ];
    p1.forEach((line, i) => {
      ctx.fillText(line, cx + 20, cy + 64 + i * 20);
    });

    // Paragraph 2
    const p2 = [
      'Or choose Add Device there, and scan its',
      'QR code with this device\'s camera or',
      'enter the 6-digit code it shows.',
    ];
    p2.forEach((line, i) => {
      ctx.fillText(line, cx + 20, cy + 140 + i * 20);
    });

    // Form row: 6-digit numeric input + blue Pair button
    const formY = cy + 218;
    const btnW = 92;
    const inputW = cw - 40 - btnW - 10;

    drawRoundedRect(ctx, cx + 20, formY, inputW, 50, 12);
    ctx.fillStyle = COL.bg;
    ctx.fill();
    ctx.strokeStyle = COL.accent;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Numeric code with tabular spacing
    const cleanCode = snap.pairingCode.replace('-', ' ');
    ctx.fillStyle = COL.text;
    ctx.font = '600 23px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillText(cleanCode, cx + 36, formY + 26);

    // Blinking cursor
    if (Math.floor(timeSec * 2) % 2 === 0) {
      const codeW = ctx.measureText(cleanCode).width;
      ctx.fillStyle = COL.accent;
      ctx.fillRect(cx + 39 + codeW, formY + 13, 2, 24);
    }

    // Blue Pair button
    const btnX = cx + 20 + inputW + 10;
    drawRoundedRect(ctx, btnX, formY, btnW, 50, 12);
    ctx.fillStyle = COL.accent;
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = '600 15px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Pair', btnX + btnW / 2, formY + 26);
    ctx.textAlign = 'left';

    // X25519 Host Key Fingerprint Badge
    const fpY = cy + 294;
    drawRoundedRect(ctx, cx + 20, fpY, cw - 40, 96, 12);
    ctx.fillStyle = '#181b21';
    ctx.fill();
    ctx.strokeStyle = COL.line;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = COL.accent;
    ctx.font = '700 11px ui-monospace, Menlo, monospace';
    ctx.fillText('X25519 HOST KEY FINGERPRINT', cx + 34, fpY + 22);

    ctx.fillStyle = COL.text;
    ctx.font = '600 12.5px ui-monospace, Menlo, monospace';
    ctx.fillText(snap.hostKeyFingerprint, cx + 34, fpY + 46);

    ctx.fillStyle = COL.meter;
    ctx.font = '500 11px system-ui, -apple-system, sans-serif';
    ctx.fillText('✓ Verified in C11 WASM · XChaCha20-Poly1305 AEAD', cx + 34, fpY + 72);
  }

  private renderDeviceMixer(ctx: CanvasRenderingContext2D, snap: VirtualDeckSnapshot): void {
    const dev = snap.devices.find((d) => d.isDefault) ?? snap.devices[0];
    const cardX = 12;
    const cardY = 140;
    const cardW = PHONE_WIDTH - 24;

    const deviceHeaderH = 38;
    const rowH = 87;
    const rowCount = 1 + Math.min(5, snap.sessions.length);
    const cardH = deviceHeaderH + rowCount * rowH;

    // .device card container
    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 14);
    ctx.fillStyle = COL.card;
    ctx.fill();
    ctx.strokeStyle = COL.line;
    ctx.lineWidth = 1;
    ctx.stroke();

    // Device <h2> header (uppercase device name + blue "Default" badge)
    const deviceLabel =
      snap.hostPlatform === 'Windows'
        ? 'WINDOWS SPEAKERS'
        : snap.hostPlatform === 'Linux'
          ? 'PIPEWIRE BUILT-IN AUDIO'
          : (dev?.name ?? 'MACBOOK PRO SPEAKERS').toUpperCase();

    ctx.fillStyle = COL.muted;
    ctx.font = '600 12px system-ui, -apple-system, "Segoe UI", sans-serif';
    const truncDev = truncateText(deviceLabel, 24);
    ctx.fillText(truncDev, cardX + 14, cardY + 21);

    const devTextW = ctx.measureText(truncDev).width;
    const badgeX = cardX + 14 + devTextW + 8;
    const badgeW = 54;
    const badgeH = 19;
    drawRoundedRect(ctx, badgeX, cardY + 11.5, badgeW, badgeH, 9.5);
    ctx.fillStyle = 'rgba(79, 140, 255, 0.18)';
    ctx.fill();
    ctx.fillStyle = COL.accent;
    ctx.font = '600 11px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Default', badgeX + badgeW / 2, cardY + 21);
    ctx.textAlign = 'left';

    // Master channel row
    if (dev) {
      this.renderChannelRow(
        ctx,
        cardX,
        cardY + deviceHeaderH,
        cardW,
        rowH,
        'Master',
        dev.volume,
        dev.peak,
        dev.muted,
        snap.maxVolume,
        true,
        false,
      );
    }

    // 5 Application channel rows
    snap.sessions.slice(0, 5).forEach((sess, idx) => {
      const ry = cardY + deviceHeaderH + (idx + 1) * rowH;
      this.renderChannelRow(
        ctx,
        cardX,
        ry,
        cardW,
        rowH,
        sess.name,
        sess.volume,
        sess.peak,
        sess.muted,
        snap.maxVolume,
        false,
        true,
      );
    });
  }

  private renderChannelRow(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    name: string,
    volume: number,
    peak: number,
    muted: boolean,
    maxVolume: number,
    isMaster: boolean,
    drawTopHairline: boolean,
  ): void {
    if (drawTopHairline) {
      ctx.fillStyle = COL.line;
      ctx.fillRect(x + 1, y, w - 2, 1);
    }

    const padX = 14;
    const muteW = 70;
    const muteH = 42;
    const colGap = 12;
    const leftW = w - padX * 2 - muteW - colGap;
    const lx = x + padX;

    // 1. Name (left) + tabular % (right)
    const nameY = y + 20;
    ctx.fillStyle = COL.text;
    ctx.font = isMaster
      ? '650 14.5px system-ui, -apple-system, "Segoe UI", sans-serif'
      : '500 14px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillText(truncateText(name, 22), lx, nameY);

    const pct = Math.round(volume * 100);
    const pctStr = `${pct}%`;
    const isLoud = pct > 100;

    ctx.font = isLoud
      ? '700 13px ui-monospace, "SF Mono", Menlo, monospace'
      : '500 13px ui-monospace, "SF Mono", Menlo, monospace';
    const pctW = ctx.measureText(pctStr).width;

    if (isLoud) {
      // Crimson .loud pill when >100% on Linux
      const pillW = pctW + 10;
      const pillX = lx + leftW - pillW;
      drawRoundedRect(ctx, pillX, nameY - 9, pillW, 18, 4);
      ctx.fillStyle = 'rgba(217, 58, 58, 0.22)';
      ctx.fill();
      ctx.fillStyle = COL.danger;
      ctx.textAlign = 'center';
      ctx.fillText(pctStr, pillX + pillW / 2, nameY + 0.5);
      ctx.textAlign = 'left';
    } else {
      ctx.fillStyle = COL.muted;
      ctx.textAlign = 'right';
      ctx.fillText(pctStr, lx + leftW, nameY);
      ctx.textAlign = 'left';
    }

    // 2. Full-width 8px fader track + 22px circular white thumb (dimmed grayscale when muted)
    const trackY = y + 44;
    const trackH = 8;
    const fillFrac = Math.max(0, Math.min(1, volume / maxVolume));
    const fillW = Math.round(leftW * fillFrac);

    ctx.save();
    if (muted) {
      ctx.globalAlpha = 0.58;
    }

    // Track background
    drawRoundedRect(ctx, lx, trackY, leftW, trackH, 4);
    ctx.fillStyle = COL.line;
    ctx.fill();

    // Filled portion
    if (fillW > 0) {
      drawRoundedRect(ctx, lx, trackY, Math.max(8, fillW), trackH, 4);
      ctx.fillStyle = muted ? '#7b8290' : COL.accent;
      ctx.fill();
    }

    // Crisp 22px white circular thumb
    const thumbR = 11;
    const thumbCx = Math.max(lx + thumbR, Math.min(lx + leftW - thumbR, lx + fillW));
    const thumbCy = trackY + trackH / 2;

    ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 1.5;
    ctx.fillStyle = muted ? '#cfd4dc' : '#ffffff';
    ctx.beginPath();
    ctx.arc(thumbCx, thumbCy, thumbR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 3. 4px peak meter bar right underneath (#22a559 -> #e0a100 gradient)
    const meterY = y + 68;
    const meterH = 4;
    drawRoundedRect(ctx, lx, meterY, leftW, meterH, 2);
    ctx.fillStyle = COL.line;
    ctx.fill();

    const activePeak = muted ? 0 : Math.max(0, Math.min(1, peak));
    const meterW = Math.round(leftW * activePeak);
    if (meterW > 1) {
      const grad = ctx.createLinearGradient(lx, meterY, lx + leftW, meterY);
      grad.addColorStop(0, COL.meter);
      grad.addColorStop(0.75, COL.meter);
      grad.addColorStop(1, COL.meterHot);
      drawRoundedRect(ctx, lx, meterY, meterW, meterH, 2);
      ctx.fillStyle = grad;
      ctx.fill();
    }

    // 4. Right-hand rounded Mute / Muted button
    const btnX = lx + leftW + colGap;
    const btnY = y + (h - muteH) / 2;

    drawRoundedRect(ctx, btnX, btnY, muteW, muteH, 12);
    if (muted) {
      ctx.fillStyle = COL.danger;
      ctx.fill();
      ctx.strokeStyle = COL.danger;
      ctx.lineWidth = 1;
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.02)';
      ctx.fill();
      ctx.strokeStyle = COL.line;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    ctx.fillStyle = muted ? '#ffffff' : COL.text;
    ctx.font = muted
      ? '600 13px system-ui, -apple-system, "Segoe UI", sans-serif'
      : '500 13px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(muted ? 'Muted' : 'Mute', btnX + muteW / 2, btnY + muteH / 2 + 0.5);
    ctx.textAlign = 'left';
  }

  private renderFooterBadge(ctx: CanvasRenderingContext2D, timeSec: number): void {
    const fy = PHONE_HEIGHT - 44;
    drawRoundedRect(ctx, 20, fy, PHONE_WIDTH - 40, 26, 13);
    ctx.fillStyle = 'rgba(32, 35, 42, 0.92)';
    ctx.fill();
    ctx.strokeStyle = COL.line;
    ctx.lineWidth = 1;
    ctx.stroke();

    const pulse = 0.65 + 0.35 * Math.sin(timeSec * 3.0);
    ctx.fillStyle = `rgba(34, 165, 89, ${pulse.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(36, fy + 13, 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = COL.muted;
    ctx.font = '500 10.5px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('E2EE XChaCha20-Poly1305 · vmxdeck_web_client.wasm', PHONE_WIDTH / 2 + 6, fy + 13.5);
    ctx.textAlign = 'left';

    // Home indicator bar
    drawRoundedRect(ctx, (PHONE_WIDTH - 120) / 2, PHONE_HEIGHT - 10, 120, 4, 2);
    ctx.fillStyle = 'rgba(238, 240, 244, 0.28)';
    ctx.fill();
  }
}
