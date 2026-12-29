import type {
  BoardId,
  BoardSpec,
  ChapterId,
  ExhibitNode,
  LearningTrack,
  VirtualDeckSnapshot,
  WirePacketEvent,
  WorldMode,
} from '../types.ts';

export interface HudCallbacks {
  onChapterChange: (chapter: ChapterId) => void;
  onTogglePhonePairing?: () => void;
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

interface ChapterStepMeta {
  id: ChapterId;
  shortLabel: string;
}

const CHAPTER_STEPS: readonly ChapterStepMeta[] = [
  { id: 1, shortLabel: 'The Desk' },
  { id: 2, shortLabel: 'Inside the Wire' },
  { id: 3, shortLabel: 'Modules & Tests' },
  { id: 4, shortLabel: 'Full Lab & Library' },
];

export class HudController {
  private readonly container: HTMLElement;
  private readonly exhibits: ExhibitNode[];
  private readonly exhibitMap: Map<string, ExhibitNode>;
  private readonly boards: BoardSpec[];
  private readonly tracks: LearningTrack[];
  private readonly callbacks: HudCallbacks;

  // Cached dynamic DOM references for zero-thrash 60fps updates
  private chapterButtons: HTMLButtonElement[] = [];
  private chapterProgressFill!: HTMLDivElement;
  private ch4ControlsWrap!: HTMLDivElement;
  private modeButtons: HTMLButtonElement[] = [];
  private audioBtn!: HTMLButtonElement;
  private audioLabel!: HTMLSpanElement;
  private tourSelect!: HTMLSelectElement;

  private tourBanner!: HTMLDivElement;
  private tourPill!: HTMLSpanElement;
  private tourTitle!: HTMLSpanElement;
  private tourNarration!: HTMLDivElement;

  private chapterGuideCard!: HTMLElement;
  private chapterGuideToggle!: HTMLButtonElement;
  private chapterGuideEyebrow!: HTMLSpanElement;
  private chapterGuideTitle!: HTMLHeadingElement;
  private chapterGuideBody!: HTMLDivElement;
  private chapterGuideHint!: HTMLDivElement;

  private zoneDockWrap!: HTMLDivElement;

  private deckWidget!: HTMLDivElement;
  private deckTitleEl!: HTMLSpanElement;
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
  private lastChapter: ChapterId | null = null;
  private storyModeActive = false;
  private lastBoard: BoardId | null = null;
  private lastPlatform: 'macOS' | 'Windows' | 'Linux' | null = null;
  private lastAudioRunning: boolean | null = null;
  private guideCollapsed = false;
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
    const chapterStepsHtml = CHAPTER_STEPS.map(
      (step) => `
        <button class="hud-chapter-step ${step.id === 1 ? 'active' : ''}" data-chapter="${step.id}">
          <span class="hud-chapter-num">${step.id}</span>
          <span class="hud-chapter-label">${escapeHtml(step.shortLabel)}</span>
        </button>`,
    ).join('');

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
            <span class="hud-brand-sub">4-Chapter Architecture Walkthrough</span>
          </div>
        </div>

        <nav class="hud-chapter-stepper" aria-label="Learning Chapters">
          <div class="hud-chapter-track" aria-hidden="true">
            <div class="hud-chapter-progress" data-ref="chapter-progress"></div>
          </div>
          <div class="hud-chapter-steps">
            ${chapterStepsHtml}
          </div>
        </nav>

        <div class="hud-actions">
          <div class="hud-ch4-controls" data-ref="ch4-controls">
            <div class="hud-mode-group compact" role="group" aria-label="Lab Modes">
              <button class="hud-mode-btn active" data-mode="studio" title="Studio Desk Mode (1)">Studio</button>
              <button class="hud-mode-btn" data-mode="harness" title="Renode &amp; Automation Harness Lab (2)">Renode Lab</button>
              <button class="hud-mode-btn" data-mode="foundry" title="CMake Build Foundry (3)">Build Foundry</button>
            </div>
            <select class="hud-tour-select" data-ref="tour-select" aria-label="Guided Learning Tour">
              <option value="">Guided Tours…</option>
              ${trackOptions}
            </select>
          </div>

          <button class="hud-btn hud-btn-audio" data-action="toggle-audio" title="Toggle live 5-app Web Audio synthesizer (M)" aria-label="Toggle Live Audio">
            <span class="hud-audio-dot"></span>
            <svg class="hud-audio-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
              <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
              <path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>
            </svg>
            <span data-ref="audio-label">Live Audio</span>
          </button>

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
        <section class="hud-chapter-guide visible" data-ref="chapter-guide" aria-label="Chapter Guide">
          <div class="hud-guide-header">
            <div class="hud-guide-title-block">
              <span class="hud-guide-eyebrow" data-ref="guide-eyebrow">CHAPTER 1 OF 4</span>
              <h2 class="hud-guide-title" data-ref="guide-title">The Desk — What You Actually Use</h2>
            </div>
            <button class="hud-guide-toggle" data-action="toggle-guide" title="Hide / Show Chapter Guide" aria-label="Toggle chapter guide">▾</button>
          </div>
          <div class="hud-guide-body" data-ref="guide-body"></div>
        </section>

        <div class="hud-controls-hint hud-guide-hint" data-ref="guide-hint">
          <span>Drag to look</span>
          <span>Scroll to zoom</span>
          <span>Click any object to inspect</span>
        </div>

        <div class="hud-ch4-dock" data-ref="ch4-dock">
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
      </div>

      <aside class="hud-deck-widget chapter-1" data-ref="deck-widget" aria-label="Hardware Deck Controls">
        <div class="hud-deck-header">
          <div class="hud-deck-title-wrap">
            <span class="hud-deck-title" data-ref="deck-title">HARDWARE DECK</span>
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
              <span>COBS / X25519 WIRE STREAM</span>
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
    this.chapterButtons = Array.from(
      this.container.querySelectorAll<HTMLButtonElement>('.hud-chapter-step'),
    );
    this.chapterProgressFill = this.container.querySelector<HTMLDivElement>(
      '[data-ref="chapter-progress"]',
    )!;
    this.ch4ControlsWrap = this.container.querySelector<HTMLDivElement>('[data-ref="ch4-controls"]')!;
    this.modeButtons = Array.from(
      this.container.querySelectorAll<HTMLButtonElement>('.hud-mode-btn'),
    );
    this.audioBtn = this.container.querySelector<HTMLButtonElement>('[data-action="toggle-audio"]')!;
    this.audioLabel = this.container.querySelector<HTMLSpanElement>('[data-ref="audio-label"]')!;
    this.tourSelect = this.container.querySelector<HTMLSelectElement>('[data-ref="tour-select"]')!;

    this.tourBanner = this.container.querySelector<HTMLDivElement>('[data-ref="tour-banner"]')!;
    this.tourPill = this.container.querySelector<HTMLSpanElement>('[data-ref="tour-pill"]')!;
    this.tourTitle = this.container.querySelector<HTMLSpanElement>('[data-ref="tour-title"]')!;
    this.tourNarration = this.container.querySelector<HTMLDivElement>(
      '[data-ref="tour-narration"]',
    )!;

    this.chapterGuideCard = this.container.querySelector<HTMLElement>('[data-ref="chapter-guide"]')!;
    this.chapterGuideToggle = this.container.querySelector<HTMLButtonElement>(
      '[data-action="toggle-guide"]',
    )!;
    this.chapterGuideEyebrow = this.container.querySelector<HTMLSpanElement>(
      '[data-ref="guide-eyebrow"]',
    )!;
    this.chapterGuideTitle = this.container.querySelector<HTMLHeadingElement>(
      '[data-ref="guide-title"]',
    )!;
    this.chapterGuideBody = this.container.querySelector<HTMLDivElement>('[data-ref="guide-body"]')!;
    this.chapterGuideHint = this.container.querySelector<HTMLDivElement>('[data-ref="guide-hint"]')!;
    this.zoneDockWrap = this.container.querySelector<HTMLDivElement>('[data-ref="ch4-dock"]')!;

    this.deckWidget = this.container.querySelector<HTMLDivElement>('[data-ref="deck-widget"]')!;
    this.deckTitleEl = this.container.querySelector<HTMLSpanElement>('[data-ref="deck-title"]')!;
    this.deckCollapseBtn = this.container.querySelector<HTMLButtonElement>(
      '[data-action="toggle-deck-collapse"]',
    )!;
    this.linkBadge = this.container.querySelector<HTMLSpanElement>('[data-ref="link-badge"]')!;
    this.boardSelect = this.container.querySelector<HTMLSelectElement>('[data-ref="board-select"]')!;
    this.platformButtons = Array.from(
      this.container.querySelectorAll<HTMLButtonElement>('.hud-platform-btn'),
    );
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

    if (typeof window !== 'undefined' && window.innerWidth <= 768) {
      this.deckWidget.classList.add('collapsed');
      this.deckCollapseBtn.textContent = '+';
    }
  }

  private bindEvents(): void {
    for (const btn of this.chapterButtons) {
      btn.addEventListener('click', () => {
        const ch = Number(btn.dataset.chapter) as ChapterId;
        if (ch === 1 || ch === 2 || ch === 3 || ch === 4) {
          this.callbacks.onChapterChange(ch);
        }
      });
    }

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

    this.chapterGuideToggle.addEventListener('click', () => {
      this.guideCollapsed = !this.guideCollapsed;
      this.chapterGuideCard.classList.toggle('collapsed', this.guideCollapsed);
      this.chapterGuideToggle.textContent = this.guideCollapsed ? '▸' : '▾';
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

  private renderChapterGuide(chapter: ChapterId, snap: VirtualDeckSnapshot): void {
    const showGuide = chapter <= 3 && !this.storyModeActive;
    this.chapterGuideCard.classList.toggle('visible', showGuide);
    this.chapterGuideHint.classList.toggle('visible', showGuide);
    this.zoneDockWrap.classList.toggle('visible', chapter === 4 && !this.storyModeActive);

    if (!showGuide) return;

    this.chapterGuideEyebrow.textContent = `CHAPTER ${chapter} OF 4`;

    if (chapter === 1) {
      this.chapterGuideTitle.textContent = 'The Desk — What You Actually Use';
      this.chapterGuideBody.innerHTML = `
        <p class="hud-guide-copy">
          You're looking at a real VMX Deck setup: a Mac or Windows laptop playing 5 audio apps,
          a USB-C hardware deck with dual knobs &amp; TFT screen, and a phone running the browser Web Mixer.
        </p>
        <div class="hud-guide-os-row" role="group" aria-label="Host Operating System">
          <button class="hud-guide-os-btn ${snap.hostPlatform === 'macOS' ? 'active' : ''}" data-guide-platform="macOS">macOS</button>
          <button class="hud-guide-os-btn ${snap.hostPlatform === 'Windows' ? 'active' : ''}" data-guide-platform="Windows">Windows 11</button>
          <button class="hud-guide-os-btn ${snap.hostPlatform === 'Linux' ? 'active' : ''}" data-guide-platform="Linux">Linux 150%</button>
        </div>
        <div class="hud-guide-actions">
          <button class="hud-guide-secondary-btn ${snap.audioRunning ? 'active' : ''}" data-guide-action="toggle-audio">
            <span class="hud-audio-dot"></span>
            <span data-ref="guide-audio-label">${snap.audioRunning ? 'Live Audio On' : 'Turn On Live Audio'}</span>
          </button>
          <button class="hud-guide-next-btn" data-guide-next="2">Next: Inside the Wire →</button>
        </div>
      `;
    } else if (chapter === 2) {
      this.chapterGuideTitle.textContent = 'Inside the Wire — How They Talk & Mix';
      const pairingBtnHtml = this.callbacks.onTogglePhonePairing
        ? `<button class="hud-guide-secondary-btn" data-guide-action="toggle-pairing">Toggle Phone Pairing</button>`
        : '';
      this.chapterGuideBody.innerHTML = `
        <p class="hud-guide-copy">
          See how turning one knob travels as a COBS+CRC-16 UQ1.15 frame over USB, mixes per-app
          audio via CoreAudio/WASAPI/PipeWire, and syncs over X25519-encrypted WebSockets to your
          phone's 60 KB WASM client.
        </p>
        <div class="hud-guide-actions">
          ${pairingBtnHtml}
          <button class="hud-guide-next-btn" data-guide-next="3">Next: Composable Modules &amp; Tests →</button>
        </div>
      `;
    } else {
      this.chapterGuideTitle.textContent = 'Composable Modules — Tested in Isolation';
      this.chapterGuideBody.innerHTML = `
        <p class="hud-guide-copy">
          Every box above the desk is an independent CMake library with strict PUBLIC/PRIVATE walls.
          Click any module to pull it onto the test pedestal, inspect its fake/mock seams, and run
          its unit tests.
        </p>
        <div class="hud-guide-actions">
          <button class="hud-guide-next-btn" data-guide-next="4">Next: Full Verification Lab &amp; Library →</button>
        </div>
      `;
    }

    // Bind dynamic guide card actions
    for (const btn of this.chapterGuideBody.querySelectorAll<HTMLButtonElement>(
      '[data-guide-platform]',
    )) {
      btn.addEventListener('click', () => {
        const plat = btn.dataset.guidePlatform as 'macOS' | 'Windows' | 'Linux' | undefined;
        if (plat) this.callbacks.onSelectPlatform(plat);
      });
    }

    this.chapterGuideBody
      .querySelector<HTMLButtonElement>('[data-guide-action="toggle-audio"]')
      ?.addEventListener('click', () => {
        this.callbacks.onToggleAudio();
      });

    this.chapterGuideBody
      .querySelector<HTMLButtonElement>('[data-guide-action="toggle-pairing"]')
      ?.addEventListener('click', () => {
        this.callbacks.onTogglePhonePairing?.();
      });

    this.chapterGuideBody
      .querySelector<HTMLButtonElement>('[data-guide-next]')
      ?.addEventListener('click', (ev) => {
        const target = ev.currentTarget as HTMLButtonElement;
        const nextCh = Number(target.dataset.guideNext) as ChapterId;
        if (nextCh === 1 || nextCh === 2 || nextCh === 3 || nextCh === 4) {
          this.callbacks.onChapterChange(nextCh);
        }
      });
  }

  public update(snap: VirtualDeckSnapshot, mode: WorldMode, chapter: ChapterId = 1): void {
    // 1. Progressive chapter transitions (only re-render guide when chapter changes)
    if (this.lastChapter !== chapter) {
      this.lastChapter = chapter;

      for (const btn of this.chapterButtons) {
        const stepNum = Number(btn.dataset.chapter) as ChapterId;
        btn.classList.toggle('active', stepNum === chapter);
        btn.classList.toggle('completed', stepNum < chapter);
      }

      const progressPct = ((chapter - 1) / (CHAPTER_STEPS.length - 1)) * 100;
      this.chapterProgressFill.style.width = `${progressPct}%`;

      this.ch4ControlsWrap.classList.toggle('visible', chapter === 4);
      this.deckWidget.classList.toggle('chapter-1', chapter === 1);
      this.deckTitleEl.textContent = chapter === 1 ? 'HARDWARE DECK' : 'LIVE VMX DECK';

      this.renderChapterGuide(chapter, snap);
    }

    // 2. Mode buttons (visible in Chapter 4)
    if (this.lastMode !== mode) {
      this.lastMode = mode;
      for (const btn of this.modeButtons) {
        btn.classList.toggle('active', btn.dataset.mode === mode);
      }
    }

    // 3. Audio live pulse (topbar + Chapter 1 guide card)
    if (this.lastAudioRunning !== snap.audioRunning) {
      this.lastAudioRunning = snap.audioRunning;
      this.audioBtn.classList.toggle('active', snap.audioRunning);
      this.audioLabel.textContent = snap.audioRunning ? 'Audio Live' : 'Live Audio';

      const guideAudioBtn = this.chapterGuideBody.querySelector<HTMLButtonElement>(
        '[data-guide-action="toggle-audio"]',
      );
      const guideAudioLabel = this.chapterGuideBody.querySelector<HTMLSpanElement>(
        '[data-ref="guide-audio-label"]',
      );
      if (guideAudioBtn) {
        guideAudioBtn.classList.toggle('active', snap.audioRunning);
      }
      if (guideAudioLabel) {
        guideAudioLabel.textContent = snap.audioRunning ? 'Live Audio On' : 'Turn On Live Audio';
      }
    }

    // 4. Link state badge
    this.linkBadge.textContent = snap.linkState;
    this.linkBadge.className = `hud-link-badge hud-link-${snap.linkState}`;

    // 5. Active board & platform selectors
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
      for (const btn of this.chapterGuideBody.querySelectorAll<HTMLButtonElement>(
        '[data-guide-platform]',
      )) {
        btn.classList.toggle('active', btn.dataset.guidePlatform === snap.hostPlatform);
      }
    }

    // 6. Mini TFT readout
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

    // 7. Live 3-line COBS / X25519 packet ticker (revealed in Chapter 2+)
    if (chapter >= 2) {
      const top3 = snap.recentPackets.slice(0, 3);
      const sig = top3.map((p) => p.id).join(',');
      if (sig !== this.lastPacketSig) {
        this.lastPacketSig = sig;
        this.renderPackets(top3);
      }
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
      <div class="hud-hover-cta">Click to inspect</div>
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

  public setStoryModeActive(active: boolean): void {
    this.container.classList.toggle('story-mode-active', active);
    this.deckWidget.classList.toggle('story-mode-active', active);
    if (this.storyModeActive === active) return;
    this.storyModeActive = active;
    if (active) {
      this.chapterGuideCard.classList.remove('visible');
      this.chapterGuideHint.classList.remove('visible');
      this.zoneDockWrap.classList.remove('visible');
    } else {
      const ch = this.lastChapter ?? 1;
      this.chapterGuideCard.classList.toggle('visible', ch <= 3);
      this.chapterGuideHint.classList.toggle('visible', ch <= 3);
      this.zoneDockWrap.classList.toggle('visible', ch === 4);
    }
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
