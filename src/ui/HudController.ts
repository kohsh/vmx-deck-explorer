import type {
  BoardId,
  BoardSpec,
  ExhibitNode,
  LearningTrack,
  VirtualDeckSnapshot,
  WirePacketEvent,
  WorldMode,
} from '../types.ts';

export interface HudCallbacks {
  onModeChange: (mode: WorldMode) => void;
  onToggleAudio: () => void;
  onOpenLibrary: () => void;
  onFlyToExhibit: (exhibitId: string) => void;
  onStartTrack: (trackId: string) => void;
  onStopTrack: () => void;
  onAdvanceTrack: (delta: number) => void;
  onK1: (action: 'cw' | 'ccw' | 'press' | 'long') => void;
  onK2: (action: 'cw' | 'ccw' | 'press') => void;
  onSelectBoard: (boardId: BoardId) => void;
  onSelectPlatform: (platform: 'macOS' | 'Windows' | 'Linux') => void;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function shortZoneLabel(exhibit: ExhibitNode): string {
  const map: Record<string, string> = {
    'macbook-host': 'MacBook',
    'audio-apps-stage': 'Audio Apps',
    'usb-wire-bridge': 'USB Wire',
    'usb-bridge': 'USB Wire',
    'hardware-deck': 'Hardware Deck',
    'bootloader-vault': 'Bootloader',
    'web-mixer-island': 'Web Mixer',
    'web-mixer': 'Web Mixer',
    'vmx-pavilion': 'VMX',
    'embr-pavilion': 'Embr',
    'grand-library': 'Library',
    'harness-citadel': 'Citadel',
  };
  if (map[exhibit.id]) return map[exhibit.id];
  return exhibit.title.length > 16 ? `${exhibit.title.slice(0, 15)}…` : exhibit.title;
}

export class HudController {
  private readonly container: HTMLElement;
  private readonly exhibits: ExhibitNode[];
  private readonly exhibitMap: Map<string, ExhibitNode>;
  private readonly boards: BoardSpec[];
  private readonly tracks: LearningTrack[];
  private readonly callbacks: HudCallbacks;

  // Cached dynamic DOM references for zero-thrash 60fps updates
  private modeButtons: HTMLButtonElement[] = [];
  private audioBtn!: HTMLButtonElement;
  private audioLabel!: HTMLSpanElement;
  private tourSelect!: HTMLSelectElement;

  private tourBanner!: HTMLDivElement;
  private tourPill!: HTMLSpanElement;
  private tourTitle!: HTMLSpanElement;
  private tourNarration!: HTMLDivElement;

  private deckWidget!: HTMLDivElement;
  private deckCollapseBtn!: HTMLButtonElement;
  private linkBadge!: HTMLSpanElement;
  private boardSelect!: HTMLSelectElement;
  private platformButtons: HTMLButtonElement[] = [];
  private tftBox!: HTMLDivElement;
  private tftMode!: HTMLSpanElement;
  private tftMeta!: HTMLSpanElement;
  private tftItemName!: HTMLSpanElement;
  private tftItemVol!: HTMLSpanElement;
  private tftPeakFill!: HTMLDivElement;
  private tftPeakHold!: HTMLDivElement;
  private packetList!: HTMLDivElement;

  private hoverTooltip!: HTMLDivElement;
  private nearPrompt!: HTMLDivElement;
  private toastEl!: HTMLDivElement;

  private lastPacketSig = '';
  private lastMode: WorldMode | null = null;
  private lastBoard: BoardId | null = null;
  private lastPlatform: 'macOS' | 'Windows' | 'Linux' | null = null;
  private toastTimer: number | null = null;

  constructor(
    container: HTMLElement,
    exhibits: ExhibitNode[],
    boards: BoardSpec[],
    tracks: LearningTrack[],
    callbacks: HudCallbacks,
  ) {
    this.container = container;
    this.exhibits = exhibits;
    this.exhibitMap = new Map(exhibits.map((e) => [e.id, e]));
    this.boards = boards;
    this.tracks = tracks;
    this.callbacks = callbacks;

    this.renderShell();
    this.bindEvents();
  }

  private renderShell(): void {
    const trackOptions = this.tracks
      .map(
        (t) =>
          `<option value="${escapeHtml(t.id)}">${escapeHtml(t.title)} (${t.estimatedMinutes}m)</option>`,
      )
      .join('');

    const zonePills = this.exhibits
      .map(
        (ex) => `
        <button class="hud-zone-pill" data-exhibit-id="${escapeHtml(ex.id)}" title="${escapeHtml(ex.title)}">
          <span class="hud-zone-dot" style="background:${escapeHtml(ex.color)}"></span>
          <span>${escapeHtml(shortZoneLabel(ex))}</span>
        </button>`,
      )
      .join('');

    const boardOptions = this.boards
      .map(
        (b) =>
          `<option value="${escapeHtml(b.id)}">${escapeHtml(b.shortName)} · ${escapeHtml(b.mcu)} (${b.clockMHz}MHz)</option>`,
      )
      .join('');

    this.container.innerHTML = `
      <header class="hud-topbar">
        <div class="hud-brand">
          <div class="hud-brand-mark">VMX</div>
          <div class="hud-brand-text">
            <span class="hud-brand-title">VMX DECK EXPLORER</span>
            <span class="hud-brand-sub">vmx-deck 0.8 · vmx 0.6 · embr 4.1</span>
          </div>
        </div>

        <nav class="hud-mode-group" aria-label="Environment Modes">
          <button class="hud-mode-btn active" data-mode="studio"><span class="kbd-chip">1</span> Studio Desk</button>
          <button class="hud-mode-btn" data-mode="harness"><span class="kbd-chip">2</span> Renode &amp; Harness Lab</button>
          <button class="hud-mode-btn" data-mode="foundry"><span class="kbd-chip">3</span> Build Foundry</button>
        </nav>

        <div class="hud-actions">
          <button class="hud-btn hud-btn-audio" data-action="toggle-audio" title="Toggle live 5-app Web Audio synthesizer">
            <span class="hud-audio-dot"></span>
            <span data-ref="audio-label">Start Audio</span>
          </button>

          <select class="hud-tour-select" data-ref="tour-select" aria-label="Guided Learning Tour">
            <option value="">Guided Tours…</option>
            ${trackOptions}
          </select>

          <button class="hud-btn hud-btn-library" data-action="open-library" title="Open Grand Library &amp; Librarian Aria (L)">
            <span>Library</span>
            <span class="kbd-chip">L</span>
          </button>
        </div>
      </header>

      <div class="hud-tour-banner" data-ref="tour-banner">
        <div class="hud-tour-header">
          <div class="hud-tour-meta">
            <span class="hud-tour-pill" data-ref="tour-pill">STOP 1/1</span>
            <span class="hud-tour-title" data-ref="tour-title"></span>
          </div>
          <div class="hud-tour-controls">
            <button class="hud-btn" data-action="tour-prev">◀ Prev</button>
            <button class="hud-btn" data-action="tour-next">Next ▶</button>
            <button class="hud-btn" data-action="tour-exit">Exit</button>
          </div>
        </div>
        <div class="hud-tour-narration" data-ref="tour-narration"></div>
      </div>

      <div class="hud-bottom-left">
        <div class="hud-zone-dock" aria-label="Fast Travel Exhibits">
          ${zonePills}
        </div>
        <div class="hud-controls-hint">
          <span><span class="kbd-chip">WASD</span> Move</span>
          <span><span class="kbd-chip">Q</span>/<span class="kbd-chip">E</span> Fly</span>
          <span>Drag Look</span>
          <span>Click Inspect</span>
          <span><span class="kbd-chip">L</span> Library</span>
          <span><span class="kbd-chip">1</span><span class="kbd-chip">2</span><span class="kbd-chip">3</span> Modes</span>
        </div>
      </div>

      <aside class="hud-deck-widget" data-ref="deck-widget" aria-label="Live VMX Deck Control Widget">
        <div class="hud-deck-header">
          <div class="hud-deck-title-wrap">
            <span class="hud-deck-title">LIVE VMX DECK</span>
            <span class="hud-link-badge hud-link-READY" data-ref="link-badge">READY</span>
          </div>
          <button class="hud-deck-collapse" data-action="toggle-deck-collapse" title="Collapse / Expand">−</button>
        </div>

        <div class="hud-deck-body">
          <div class="hud-deck-selectors">
            <select class="hud-board-select" data-ref="board-select" aria-label="Active Hardware Board">
              ${boardOptions}
            </select>
            <div class="hud-platform-tabs">
              <button class="hud-platform-btn active" data-platform="macOS">macOS</button>
              <button class="hud-platform-btn" data-platform="Windows">Windows</button>
              <button class="hud-platform-btn" data-platform="Linux">Linux 150%</button>
            </div>
          </div>

          <div class="hud-tft-readout" data-ref="tft-box">
            <div class="hud-tft-top">
              <span class="hud-tft-mode" data-ref="tft-mode">MIXER_LIST</span>
              <span class="hud-tft-meta" data-ref="tft-meta">BL 80% · Diff -0%</span>
            </div>
            <div class="hud-tft-item-row">
              <span class="hud-tft-item-name" data-ref="tft-item-name">Default Output</span>
              <span class="hud-tft-item-vol" data-ref="tft-item-vol">75%</span>
            </div>
            <div class="peak-bar-track">
              <div class="peak-bar-fill" data-ref="tft-peak-fill"></div>
              <div class="peak-bar-hold" data-ref="tft-peak-hold"></div>
            </div>
          </div>

          <div class="hud-knobs-row">
            <div class="hud-knob-group">
              <div class="hud-knob-label"><span>K1 · NAV</span><span>MODE</span></div>
              <div class="hud-knob-btns">
                <button class="hud-knob-btn" data-k1="ccw" title="K1 Counter-Clockwise">◀</button>
                <button class="hud-knob-btn" data-k1="press" title="K1 Press: Switch Mode">Mode</button>
                <button class="hud-knob-btn" data-k1="cw" title="K1 Clockwise">▶</button>
                <button class="hud-knob-btn sleep-btn" data-k1="long" title="K1 Long Press: Sleep/Wake">Slp</button>
              </div>
            </div>
            <div class="hud-knob-group">
              <div class="hud-knob-label"><span>K2 · VOL</span><span>MUTE</span></div>
              <div class="hud-knob-btns">
                <button class="hud-knob-btn" data-k2="ccw" title="Volume Down">−</button>
                <button class="hud-knob-btn" data-k2="press" title="Toggle Mute">Mute</button>
                <button class="hud-knob-btn" data-k2="cw" title="Volume Up">+</button>
              </div>
            </div>
          </div>

          <div class="hud-packet-box">
            <div class="hud-packet-header">
              <span>COBS WIRE STREAM</span>
              <span>CRC16 · 0x00 DELIM</span>
            </div>
            <div class="hud-packet-list" data-ref="packet-list"></div>
          </div>
        </div>
      </aside>

      <div class="hud-hover-tooltip" data-ref="hover-tooltip"></div>
      <div class="hud-near-prompt" data-ref="near-prompt"></div>
      <div class="hud-toast" data-ref="toast"></div>
    `;

    // Cache refs
    this.modeButtons = Array.from(this.container.querySelectorAll<HTMLButtonElement>('.hud-mode-btn'));
    this.audioBtn = this.container.querySelector<HTMLButtonElement>('[data-action="toggle-audio"]')!;
    this.audioLabel = this.container.querySelector<HTMLSpanElement>('[data-ref="audio-label"]')!;
    this.tourSelect = this.container.querySelector<HTMLSelectElement>('[data-ref="tour-select"]')!;

    this.tourBanner = this.container.querySelector<HTMLDivElement>('[data-ref="tour-banner"]')!;
    this.tourPill = this.container.querySelector<HTMLSpanElement>('[data-ref="tour-pill"]')!;
    this.tourTitle = this.container.querySelector<HTMLSpanElement>('[data-ref="tour-title"]')!;
    this.tourNarration = this.container.querySelector<HTMLDivElement>('[data-ref="tour-narration"]')!;

    this.deckWidget = this.container.querySelector<HTMLDivElement>('[data-ref="deck-widget"]')!;
    this.deckCollapseBtn = this.container.querySelector<HTMLButtonElement>('[data-action="toggle-deck-collapse"]')!;
    this.linkBadge = this.container.querySelector<HTMLSpanElement>('[data-ref="link-badge"]')!;
    this.boardSelect = this.container.querySelector<HTMLSelectElement>('[data-ref="board-select"]')!;
    this.platformButtons = Array.from(this.container.querySelectorAll<HTMLButtonElement>('.hud-platform-btn'));
    this.tftBox = this.container.querySelector<HTMLDivElement>('[data-ref="tft-box"]')!;
    this.tftMode = this.container.querySelector<HTMLSpanElement>('[data-ref="tft-mode"]')!;
    this.tftMeta = this.container.querySelector<HTMLSpanElement>('[data-ref="tft-meta"]')!;
    this.tftItemName = this.container.querySelector<HTMLSpanElement>('[data-ref="tft-item-name"]')!;
    this.tftItemVol = this.container.querySelector<HTMLSpanElement>('[data-ref="tft-item-vol"]')!;
    this.tftPeakFill = this.container.querySelector<HTMLDivElement>('[data-ref="tft-peak-fill"]')!;
    this.tftPeakHold = this.container.querySelector<HTMLDivElement>('[data-ref="tft-peak-hold"]')!;
    this.packetList = this.container.querySelector<HTMLDivElement>('[data-ref="packet-list"]')!;

    this.hoverTooltip = this.container.querySelector<HTMLDivElement>('[data-ref="hover-tooltip"]')!;
    this.nearPrompt = this.container.querySelector<HTMLDivElement>('[data-ref="near-prompt"]')!;
    this.toastEl = this.container.querySelector<HTMLDivElement>('[data-ref="toast"]')!;
  }

  private bindEvents(): void {
    for (const btn of this.modeButtons) {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.mode as WorldMode | undefined;
        if (mode) this.callbacks.onModeChange(mode);
      });
    }

    this.audioBtn.addEventListener('click', () => {
      this.callbacks.onToggleAudio();
    });

    const libBtn = this.container.querySelector<HTMLButtonElement>('[data-action="open-library"]');
    libBtn?.addEventListener('click', () => {
      this.callbacks.onOpenLibrary();
    });

    this.tourSelect.addEventListener('change', () => {
      const val = this.tourSelect.value;
      if (val) {
        this.callbacks.onStartTrack(val);
      } else {
        this.callbacks.onStopTrack();
      }
    });

    this.container.querySelector('[data-action="tour-prev"]')?.addEventListener('click', () => {
      this.callbacks.onAdvanceTrack(-1);
    });
    this.container.querySelector('[data-action="tour-next"]')?.addEventListener('click', () => {
      this.callbacks.onAdvanceTrack(1);
    });
    this.container.querySelector('[data-action="tour-exit"]')?.addEventListener('click', () => {
      this.callbacks.onStopTrack();
    });

    const zoneButtons = this.container.querySelectorAll<HTMLButtonElement>('.hud-zone-pill');
    for (const btn of zoneButtons) {
      btn.addEventListener('click', () => {
        const id = btn.dataset.exhibitId;
        if (id) this.callbacks.onFlyToExhibit(id);
      });
    }

    this.deckCollapseBtn.addEventListener('click', () => {
      const collapsed = this.deckWidget.classList.toggle('collapsed');
      this.deckCollapseBtn.textContent = collapsed ? '+' : '−';
    });

    this.boardSelect.addEventListener('change', () => {
      this.callbacks.onSelectBoard(this.boardSelect.value as BoardId);
    });

    for (const btn of this.platformButtons) {
      btn.addEventListener('click', () => {
        const plat = btn.dataset.platform as 'macOS' | 'Windows' | 'Linux' | undefined;
        if (plat) this.callbacks.onSelectPlatform(plat);
      });
    }

    const k1Buttons = this.container.querySelectorAll<HTMLButtonElement>('[data-k1]');
    for (const btn of k1Buttons) {
      btn.addEventListener('click', () => {
        const action = btn.dataset.k1 as 'cw' | 'ccw' | 'press' | 'long';
        this.callbacks.onK1(action);
      });
    }

    const k2Buttons = this.container.querySelectorAll<HTMLButtonElement>('[data-k2]');
    for (const btn of k2Buttons) {
      btn.addEventListener('click', () => {
        const action = btn.dataset.k2 as 'cw' | 'ccw' | 'press';
        this.callbacks.onK2(action);
      });
    }
  }

  public update(snap: VirtualDeckSnapshot, mode: WorldMode): void {
    // 1. Mode buttons
    if (this.lastMode !== mode) {
      this.lastMode = mode;
      for (const btn of this.modeButtons) {
        btn.classList.toggle('active', btn.dataset.mode === mode);
      }
    }

    // 2. Audio live pulse
    this.audioBtn.classList.toggle('active', snap.audioRunning);
    this.audioLabel.textContent = snap.audioRunning ? 'Audio Live' : 'Start Audio';

    // 3. Link state badge
    this.linkBadge.textContent = snap.linkState;
    this.linkBadge.className = `hud-link-badge hud-link-${snap.linkState}`;

    // 4. Active board & platform selectors
    if (this.lastBoard !== snap.activeBoard) {
      this.lastBoard = snap.activeBoard;
      if (this.boardSelect.value !== snap.activeBoard) {
        this.boardSelect.value = snap.activeBoard;
      }
    }

    if (this.lastPlatform !== snap.hostPlatform) {
      this.lastPlatform = snap.hostPlatform;
      for (const btn of this.platformButtons) {
        btn.classList.toggle('active', btn.dataset.platform === snap.hostPlatform);
      }
    }

    // 5. Mini TFT readout
    this.tftBox.classList.toggle('sleeping', snap.displaySleeping);
    this.tftMode.textContent = snap.displaySleeping
      ? 'DISPLAY SLEEPING'
      : snap.screenMode === 'DIAGNOSTICS'
        ? `DIAGNOSTICS ${snap.diagnosticsPage + 1}/5`
        : snap.screenMode;
    this.tftMeta.textContent = `BL ${snap.backlightPct}% · Diff -${Math.round(snap.stripDiffSavingsPct)}%`;

    const allItems = [...snap.devices, ...snap.sessions];
    const selected = allItems[Math.max(0, Math.min(snap.selectedIndex, allItems.length - 1))];
    if (selected) {
      this.tftItemName.textContent = selected.name;
      const pct = Math.round(selected.volume * 100);
      this.tftItemVol.textContent = selected.muted ? 'MUTED' : `${pct}%`;
      this.tftItemVol.classList.toggle('muted', selected.muted);
      const peakPct = Math.max(0, Math.min(100, selected.peak * 100));
      const holdPct = Math.max(0, Math.min(100, selected.peakHold * 100));
      this.tftPeakFill.style.width = `${peakPct.toFixed(1)}%`;
      this.tftPeakHold.style.left = `${holdPct.toFixed(1)}%`;
    }

    // 6. Live 3-line COBS packet ticker (only update when head packet changes)
    const top3 = snap.recentPackets.slice(0, 3);
    const sig = top3.map((p) => p.id).join(',');
    if (sig !== this.lastPacketSig) {
      this.lastPacketSig = sig;
      this.renderPackets(top3);
    }
  }

  private renderPackets(packets: WirePacketEvent[]): void {
    if (packets.length === 0) {
      this.packetList.innerHTML = `<div class="hud-packet-row"><span class="hud-packet-dir">·</span><span class="hud-packet-hex">--</span><span class="hud-packet-sum">Awaiting COBS frames…</span></div>`;
      return;
    }

    this.packetList.innerHTML = packets
      .map((pkt) => {
        let arrow = '→';
        let dirClass = 'dir-h2d';
        if (pkt.direction === 'deck-to-host') {
          arrow = '←';
          dirClass = 'dir-d2h';
        } else if (pkt.direction === 'web-to-host') {
          arrow = '⇢';
          dirClass = 'dir-web';
        } else if (pkt.direction === 'host-to-web') {
          arrow = '⇠';
          dirClass = 'dir-web';
        }
        const encMark = pkt.encrypted ? '🔒 ' : '';
        return `
          <div class="hud-packet-row" title="${escapeHtml(pkt.msgType)} (${pkt.bytes}B) — ${escapeHtml(pkt.summary)}">
            <span class="hud-packet-dir ${dirClass}">${arrow}</span>
            <span class="hud-packet-hex">${escapeHtml(pkt.msgHex)}</span>
            <span class="hud-packet-sum">${encMark}${escapeHtml(pkt.summary)}</span>
          </div>`;
      })
      .join('');
  }

  public setHoverExhibit(exhibit: ExhibitNode | null, screenPos: { x: number; y: number } | null): void {
    if (!exhibit || !screenPos) {
      this.hoverTooltip.classList.remove('visible');
      return;
    }

    this.hoverTooltip.innerHTML = `
      <div><span class="repo-badge repo-${escapeHtml(exhibit.repo)}">${escapeHtml(exhibit.repo)}</span></div>
      <div class="hud-hover-title">${escapeHtml(exhibit.title)}</div>
      <div class="hud-hover-sub">${escapeHtml(exhibit.subtitle)}</div>
      <div class="hud-hover-cta">Click to inspect architecture</div>
    `;

    const pad = 16;
    const estW = 270;
    const estH = 100;
    let x = screenPos.x + 18;
    let y = screenPos.y - 14;
    if (x + estW > window.innerWidth - pad) {
      x = Math.max(pad, screenPos.x - estW - 16);
    }
    if (y + estH > window.innerHeight - pad) {
      y = Math.max(pad, window.innerHeight - estH - pad);
    }
    if (y < 64) y = 64;

    this.hoverTooltip.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
    this.hoverTooltip.classList.add('visible');
  }

  public setNearExhibit(exhibit: ExhibitNode | null): void {
    if (!exhibit) {
      this.nearPrompt.classList.remove('visible');
      return;
    }
    this.nearPrompt.innerHTML = `
      <span class="kbd-chip">E</span>
      <span>Inspect <strong>${escapeHtml(exhibit.title)}</strong></span>
    `;
    this.nearPrompt.classList.add('visible');
  }

  public setActiveTrack(track: LearningTrack | null, stopIndex: number): void {
    if (!track) {
      this.tourBanner.classList.remove('visible');
      this.tourSelect.value = '';
      return;
    }

    const clampedIdx = Math.max(0, Math.min(stopIndex, track.stops.length - 1));
    const stop = track.stops[clampedIdx];
    const ex = stop ? this.exhibitMap.get(stop.exhibitId) : undefined;

    this.tourSelect.value = track.id;
    this.tourPill.textContent = `STOP ${clampedIdx + 1}/${track.stops.length}`;
    this.tourTitle.textContent = ex ? `${track.title} — ${ex.title}` : track.title;
    this.tourNarration.textContent = stop ? stop.narration : track.description;
    this.tourBanner.classList.add('visible');
  }

  public showToast(message: string): void {
    this.toastEl.textContent = message;
    this.toastEl.classList.add('visible');
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.remove('visible');
      this.toastTimer = null;
    }, 3200);
  }
}
