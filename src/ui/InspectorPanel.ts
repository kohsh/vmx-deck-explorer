import type {
  BoardId,
  BoardSpec,
  DocEntry,
  ExhibitNode,
  VirtualDeckSnapshot,
} from '../types.ts';

export interface InspectorCallbacks {
  onClose: () => void;
  onSelectExhibit: (exhibitId: string) => void;
  onOpenDocInLibrary: (docId: string) => void;
  onSetSessionVolume: (sessionId: string, volume: number) => void;
  onToggleSessionMute: (sessionId: string) => void;
  onSetDeviceVolume: (deviceId: string, volume: number) => void;
  onToggleDeviceMute: (deviceId: string) => void;
  onSelectBoard: (boardId: BoardId) => void;
  onSelectPlatform: (platform: 'macOS' | 'Windows' | 'Linux') => void;
  onTriggerBootloader: (
    action:
      | 'enter-bl'
      | 'upload-good'
      | 'upload-forged'
      | 'power-cut'
      | 'crash-rollback'
      | 'confirm-trial',
  ) => void;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

type WidgetKind = 'mixer' | 'board' | 'bootloader' | 'platform' | 'web-mixer' | 'usb-bridge' | 'none';

export class InspectorPanel {
  private readonly container: HTMLElement;
  private readonly exhibitMap: Record<string, ExhibitNode>;
  private readonly docMap: Map<string, DocEntry>;
  private readonly boards: BoardSpec[];
  private readonly callbacks: InspectorCallbacks;

  private panelEl!: HTMLElement;
  private currentExhibitId: string | null = null;
  private activeWidgetKind: WidgetKind = 'none';
  private lastBoardRendered: BoardId | null = null;
  private lastPlatformRendered: 'macOS' | 'Windows' | 'Linux' | null = null;

  constructor(
    container: HTMLElement,
    exhibitMap: Record<string, ExhibitNode>,
    docs: DocEntry[],
    boards: BoardSpec[],
    callbacks: InspectorCallbacks,
  ) {
    this.container = container;
    this.exhibitMap = exhibitMap;
    this.docMap = new Map(docs.map((d) => [d.id, d]));
    this.boards = boards;
    this.callbacks = callbacks;

    this.container.innerHTML = `<aside class="insp-panel" aria-label="Architecture Inspector"></aside>`;
    this.panelEl = this.container.querySelector<HTMLElement>('.insp-panel')!;
  }

  private getWidgetKind(exhibit: ExhibitNode): WidgetKind {
    if (exhibit.id === 'macbook-host' || exhibit.id === 'audio-apps-stage' || exhibit.zone === 'macbook') {
      return 'mixer';
    }
    if (exhibit.id === 'hardware-deck') {
      return 'board';
    }
    if (exhibit.id === 'bootloader-vault' || exhibit.id.includes('bootloader')) {
      return 'bootloader';
    }
    if (exhibit.id === 'vmx-pavilion' || exhibit.zone === 'vmx-pavilion') {
      return 'platform';
    }
    if (exhibit.id === 'web-mixer-island' || exhibit.id === 'web-mixer' || exhibit.zone === 'web-mixer') {
      return 'web-mixer';
    }
    if (exhibit.id === 'usb-wire-bridge' || exhibit.id === 'usb-bridge' || exhibit.zone === 'usb-bridge') {
      return 'usb-bridge';
    }
    return 'none';
  }

  public open(exhibitId: string, snap: VirtualDeckSnapshot): void {
    const exhibit = this.exhibitMap[exhibitId];
    if (!exhibit) return;

    this.currentExhibitId = exhibitId;
    this.activeWidgetKind = this.getWidgetKind(exhibit);
    this.lastBoardRendered = snap.activeBoard;
    this.lastPlatformRendered = snap.hostPlatform;

    const liveWidgetHtml = this.buildLiveWidgetHtml(this.activeWidgetKind, snap);

    const sectionsHtml = exhibit.sections
      .map((sec) => {
        const bulletsHtml = sec.bullets?.length
          ? `<ul class="insp-bullets">${sec.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>`
          : '';
        const codeHtml = sec.codeSnippet
          ? `<pre class="insp-code"><code>${escapeHtml(sec.codeSnippet)}</code></pre>`
          : '';
        return `
          <section class="insp-section">
            <h3 class="insp-section-heading">${escapeHtml(sec.heading)}</h3>
            <p class="insp-section-body">${escapeHtml(sec.body)}</p>
            ${bulletsHtml}
            ${codeHtml}
          </section>`;
      })
      .join('');

    const keyPathsHtml = exhibit.keyPaths.length
      ? `
        <section class="insp-section">
          <h3 class="insp-section-heading">Key Source Paths</h3>
          <div class="insp-paths-list">
            ${exhibit.keyPaths.map((p) => `<span class="insp-path-chip">${escapeHtml(p)}</span>`).join('')}
          </div>
        </section>`
      : '';

    const relatedExhibits = exhibit.relatedExhibitIds
      .map((id) => this.exhibitMap[id])
      .filter((e): e is ExhibitNode => Boolean(e));

    const relatedExhibitsHtml = relatedExhibits.length
      ? `
        <section class="insp-section">
          <h3 class="insp-section-heading">Related 3D Exhibits</h3>
          <div class="insp-link-list">
            ${relatedExhibits
              .map(
                (rel) => `
                <button class="insp-pill-link" data-fly-exhibit="${escapeHtml(rel.id)}">
                  <span class="hud-zone-dot" style="background:${escapeHtml(rel.color)}"></span>
                  <span>Fly to ${escapeHtml(rel.title)}</span>
                </button>`,
              )
              .join('')}
          </div>
        </section>`
      : '';

    const relatedDocs = exhibit.relatedDocIds
      .map((id) => this.docMap.get(id))
      .filter((d): d is DocEntry => Boolean(d));

    const relatedDocsHtml = relatedDocs.length
      ? `
        <section class="insp-section">
          <h3 class="insp-section-heading">Documentation in Grand Library</h3>
          <div class="insp-link-list">
            ${relatedDocs
              .map(
                (doc) => `
                <button class="insp-pill-link doc-link" data-open-doc="${escapeHtml(doc.id)}">
                  <span class="repo-badge repo-${escapeHtml(doc.repo)}">${escapeHtml(doc.repo)}</span>
                  <span>${escapeHtml(doc.title)}</span>
                </button>`,
              )
              .join('')}
          </div>
        </section>`
      : '';

    this.panelEl.innerHTML = `
      <header class="insp-header">
        <div class="insp-header-meta">
          <div><span class="repo-badge repo-${escapeHtml(exhibit.repo)}">${escapeHtml(exhibit.repo)}</span></div>
          <h2 class="insp-title">${escapeHtml(exhibit.title)}</h2>
          <div class="insp-subtitle">${escapeHtml(exhibit.subtitle)}</div>
        </div>
        <button class="insp-close" data-action="close-inspector" title="Close Inspector (Esc)">×</button>
      </header>
      <div class="insp-scroll">
        ${liveWidgetHtml}
        <p class="insp-summary">${escapeHtml(exhibit.summary)}</p>
        ${sectionsHtml}
        ${keyPathsHtml}
        ${relatedExhibitsHtml}
        ${relatedDocsHtml}
      </div>
    `;

    this.bindPanelEvents();
    this.panelEl.classList.add('open');
  }

  private buildLiveWidgetHtml(kind: WidgetKind, snap: VirtualDeckSnapshot): string {
    switch (kind) {
      case 'mixer': {
        const maxPct = Math.round(snap.maxVolume * 100);
        const devicesHtml = snap.devices
          .map((dev) => {
            const pct = Math.round(dev.volume * 100);
            return `
              <div class="mixer-channel device-channel" data-device-row="${escapeHtml(dev.id)}">
                <div class="mixer-channel-top">
                  <div class="mixer-channel-name">
                    <span class="mixer-color-dot" style="background:#22d3ee"></span>
                    <span>${escapeHtml(dev.name)}</span>
                    <span class="mixer-pid">${dev.isDefault ? 'DEFAULT OUT' : escapeHtml(dev.state)}</span>
                  </div>
                  <button class="mixer-mute-btn ${dev.muted ? 'muted' : ''}" data-dev-mute="${escapeHtml(dev.id)}">${dev.muted ? 'MUTED' : 'MUTE'}</button>
                </div>
                <div class="mixer-controls">
                  <input class="mixer-slider" type="range" min="0" max="${maxPct}" step="1" value="${pct}" data-dev-slider="${escapeHtml(dev.id)}" />
                  <span class="mixer-vol-label" data-dev-vol="${escapeHtml(dev.id)}">${pct}%</span>
                </div>
                <div class="peak-bar-track">
                  <div class="peak-bar-fill" data-dev-peak="${escapeHtml(dev.id)}" style="width:${(dev.peak * 100).toFixed(1)}%"></div>
                  <div class="peak-bar-hold" data-dev-hold="${escapeHtml(dev.id)}" style="left:${(dev.peakHold * 100).toFixed(1)}%"></div>
                </div>
              </div>`;
          })
          .join('');

        const sessionsHtml = snap.sessions
          .map((sess) => {
            const pct = Math.round(sess.volume * 100);
            return `
              <div class="mixer-channel" data-session-row="${escapeHtml(sess.id)}">
                <div class="mixer-channel-top">
                  <div class="mixer-channel-name">
                    <span class="mixer-color-dot" style="background:${escapeHtml(sess.synthColor)}"></span>
                    <span>${escapeHtml(sess.name)}</span>
                    <span class="mixer-pid">PID ${sess.pid}</span>
                  </div>
                  <button class="mixer-mute-btn ${sess.muted ? 'muted' : ''}" data-sess-mute="${escapeHtml(sess.id)}">${sess.muted ? 'MUTED' : 'MUTE'}</button>
                </div>
                <div class="mixer-controls">
                  <input class="mixer-slider" type="range" min="0" max="${maxPct}" step="1" value="${pct}" data-sess-slider="${escapeHtml(sess.id)}" />
                  <span class="mixer-vol-label" data-sess-vol="${escapeHtml(sess.id)}">${pct}%</span>
                </div>
                <div class="peak-bar-track">
                  <div class="peak-bar-fill" data-sess-peak="${escapeHtml(sess.id)}" style="width:${(sess.peak * 100).toFixed(1)}%"></div>
                  <div class="peak-bar-hold" data-sess-hold="${escapeHtml(sess.id)}" style="left:${(sess.peakHold * 100).toFixed(1)}%"></div>
                </div>
              </div>`;
          })
          .join('');

        return `
          <div class="insp-widget" data-widget="mixer">
            <div class="insp-widget-header">
              <span class="insp-widget-title">Live Interactive Audio Mixer</span>
              <span class="insp-widget-sub" data-ref="mixer-plat-meta">${escapeHtml(snap.hostPlatform)} · 0–${maxPct}%</span>
            </div>
            ${devicesHtml}
            ${sessionsHtml}
          </div>`;
      }

      case 'board': {
        const activeBoard = this.boards.find((b) => b.id === snap.activeBoard) ?? this.boards[0];
        const pillsHtml = this.boards
          .map(
            (b) => `
            <button class="board-pill ${b.id === snap.activeBoard ? 'active' : ''}" data-select-board="${escapeHtml(b.id)}">
              <span class="board-pill-name">
                <span>${escapeHtml(b.shortName)}</span>
                ${b.physicalVerified ? '<span class="board-verified" title="Verified on physical hardware">✓ HW</span>' : ''}
              </span>
              <span class="board-pill-mcu">${escapeHtml(b.mcu)} · ${b.clockMHz}MHz</span>
            </button>`,
          )
          .join('');

        const specGrid = activeBoard ? this.renderBoardSpecGrid(activeBoard) : '';
        return `
          <div class="insp-widget" data-widget="board">
            <div class="insp-widget-header">
              <span class="insp-widget-title">6-Board Pinout &amp; Hardware Switcher</span>
              <span class="insp-widget-sub">${activeBoard ? escapeHtml(activeBoard.boardHexId) : ''}</span>
            </div>
            <div class="board-pills">${pillsHtml}</div>
            <div class="pinout-grid" data-ref="board-pinout-grid">${specGrid}</div>
          </div>`;
      }

      case 'bootloader': {
        return `
          <div class="insp-widget" data-widget="bootloader">
            <div class="insp-widget-header">
              <span class="insp-widget-title">Live Bootloader Control Panel</span>
              <span class="bl-state-pill bl-state-${escapeHtml(snap.bootloaderState)}" data-ref="bl-state-pill">${escapeHtml(snap.bootloaderState)}</span>
            </div>
            <div class="bl-progress-track">
              <div class="bl-progress-fill" data-ref="bl-progress-fill" style="width:${snap.bootloaderProgress}%"></div>
            </div>
            <div class="bl-msg" data-ref="bl-msg">${escapeHtml(snap.bootloaderMessage)}</div>
            <div class="bl-actions-grid">
              <button class="action-chip-btn" data-bl-action="enter-bl">1200-Baud Enter</button>
              <button class="action-chip-btn good" data-bl-action="upload-good">Signed OTA</button>
              <button class="action-chip-btn danger" data-bl-action="upload-forged">Forged Sig Test</button>
              <button class="action-chip-btn danger" data-bl-action="power-cut">Power Cut</button>
              <button class="action-chip-btn danger" data-bl-action="crash-rollback">Crash Rollback</button>
              <button class="action-chip-btn good" data-bl-action="confirm-trial">Confirm Trial</button>
            </div>
          </div>`;
      }

      case 'platform': {
        const platforms: { id: 'macOS' | 'Windows' | 'Linux'; backend: string; range: string }[] = [
          { id: 'macOS', backend: 'CoreAudio + ProcessTap', range: '0–100%' },
          { id: 'Windows', backend: 'WASAPI COM', range: '0–100%' },
          { id: 'Linux', backend: 'PipeWire SPA', range: '0–150% Boost' },
        ];
        return `
          <div class="insp-widget" data-widget="platform">
            <div class="insp-widget-header">
              <span class="insp-widget-title">Host OS Backend Switcher</span>
              <span class="insp-widget-sub" data-ref="plat-live-sub">Max ${Math.round(snap.maxVolume * 100)}%</span>
            </div>
            <div class="platform-cards">
              ${platforms
                .map(
                  (p) => `
                  <button class="platform-card ${snap.hostPlatform === p.id ? 'active' : ''}" data-select-platform="${p.id}">
                    <strong>${p.id}</strong>
                    <span>${p.backend}</span>
                    <span>${p.range}</span>
                  </button>`,
                )
                .join('')}
            </div>
          </div>`;
      }

      case 'web-mixer': {
        return `
          <div class="insp-widget" data-widget="web-mixer">
            <div class="insp-widget-header">
              <span class="insp-widget-title">X25519 + ChaCha20-Poly1305 Live Pairing</span>
              <span class="insp-widget-sub" data-ref="web-clients-sub">${snap.webClientsConnected} client(s)</span>
            </div>
            <div class="pinout-grid">
              <div class="pinout-cell">
                <span class="pinout-key">6-Digit Pairing Code</span>
                <span class="pinout-val" style="color:var(--accent-violet);font-weight:700" data-ref="web-pairing-code">${escapeHtml(snap.pairingCode)}</span>
              </div>
              <div class="pinout-cell">
                <span class="pinout-key">Host Ed25519 Fingerprint</span>
                <span class="pinout-val" data-ref="web-fingerprint">${escapeHtml(snap.hostKeyFingerprint)}</span>
              </div>
            </div>
          </div>`;
      }

      case 'usb-bridge': {
        return `
          <div class="insp-widget" data-widget="usb-bridge">
            <div class="insp-widget-header">
              <span class="insp-widget-title">Live USB CDC COBS Telemetry</span>
              <span class="insp-widget-sub" data-ref="usb-link-sub">${escapeHtml(snap.linkState)}</span>
            </div>
            <div class="pinout-grid">
              <div class="pinout-cell">
                <span class="pinout-key">Strip-Diff Savings</span>
                <span class="pinout-val" data-ref="usb-diff-val">${Math.round(snap.stripDiffSavingsPct)}% fewer bytes</span>
              </div>
              <div class="pinout-cell">
                <span class="pinout-key">Peak Stream Cadence</span>
                <span class="pinout-val" data-ref="usb-peak-rate">${snap.peakRateMs === 0 ? 'Paused' : `${snap.peakRateMs} ms (${Math.round(1000 / snap.peakRateMs)} Hz)`}</span>
              </div>
            </div>
          </div>`;
      }

      case 'none':
        return '';
    }
  }

  private renderBoardSpecGrid(board: BoardSpec): string {
    return `
      <div class="pinout-cell">
        <span class="pinout-key">MCU &amp; ISA</span>
        <span class="pinout-val">${escapeHtml(board.mcu)} · ${escapeHtml(board.isa)}</span>
      </div>
      <div class="pinout-cell">
        <span class="pinout-key">Clock / Flash / RAM</span>
        <span class="pinout-val">${board.clockMHz} MHz · ${escapeHtml(board.flash)} / ${escapeHtml(board.ram)}</span>
      </div>
      <div class="pinout-cell">
        <span class="pinout-key">USB &amp; Flash Method</span>
        <span class="pinout-val">${escapeHtml(board.usbKind)} · ${escapeHtml(board.flashMethod)}</span>
      </div>
      <div class="pinout-cell">
        <span class="pinout-key">Board ID / Release Tag</span>
        <span class="pinout-val">${escapeHtml(board.boardHexId)} · ${escapeHtml(board.releaseTag)}</span>
      </div>
      <div class="pinout-cell full">
        <span class="pinout-key">Display SPI Pins (ST7735S 160×80)</span>
        <span class="pinout-val">${escapeHtml(board.displayPins)}</span>
      </div>
      <div class="pinout-cell">
        <span class="pinout-key">Encoder K1 (Nav)</span>
        <span class="pinout-val">${escapeHtml(board.encoder1Pins)}</span>
      </div>
      <div class="pinout-cell">
        <span class="pinout-key">Encoder K2 (Vol)</span>
        <span class="pinout-val">${escapeHtml(board.encoder2Pins)}</span>
      </div>
      <div class="pinout-cell">
        <span class="pinout-key">LED &amp; UART Debug</span>
        <span class="pinout-val">${escapeHtml(board.ledPin)} · ${escapeHtml(board.uartPins)}</span>
      </div>
      <div class="pinout-cell">
        <span class="pinout-key">Hardware Status</span>
        <span class="pinout-val">${board.physicalVerified ? 'Physically Verified' : 'Emulated / Bench Target'}</span>
      </div>
      <div class="pinout-cell full">
        <span class="pinout-key">Bootloader Flash Map</span>
        <span class="pinout-val">${escapeHtml(board.bootLayout)}</span>
      </div>
      <div class="pinout-cell full">
        <span class="pinout-key">Notes</span>
        <span class="pinout-val" style="font-family:var(--font-sans);color:#cbd5e1">${escapeHtml(board.notes)}</span>
      </div>
    `;
  }

  private bindPanelEvents(): void {
    this.panelEl.querySelector('[data-action="close-inspector"]')?.addEventListener('click', () => {
      this.callbacks.onClose();
    });

    for (const btn of this.panelEl.querySelectorAll<HTMLButtonElement>('[data-fly-exhibit]')) {
      btn.addEventListener('click', () => {
        const id = btn.dataset.flyExhibit;
        if (id) this.callbacks.onSelectExhibit(id);
      });
    }

    for (const btn of this.panelEl.querySelectorAll<HTMLButtonElement>('[data-open-doc]')) {
      btn.addEventListener('click', () => {
        const id = btn.dataset.openDoc;
        if (id) this.callbacks.onOpenDocInLibrary(id);
      });
    }

    // Mixer sliders & mute buttons
    for (const slider of this.panelEl.querySelectorAll<HTMLInputElement>('[data-dev-slider]')) {
      slider.addEventListener('input', () => {
        const id = slider.dataset.devSlider;
        if (id) this.callbacks.onSetDeviceVolume(id, Number(slider.value) / 100);
      });
    }
    for (const btn of this.panelEl.querySelectorAll<HTMLButtonElement>('[data-dev-mute]')) {
      btn.addEventListener('click', () => {
        const id = btn.dataset.devMute;
        if (id) this.callbacks.onToggleDeviceMute(id);
      });
    }
    for (const slider of this.panelEl.querySelectorAll<HTMLInputElement>('[data-sess-slider]')) {
      slider.addEventListener('input', () => {
        const id = slider.dataset.sessSlider;
        if (id) this.callbacks.onSetSessionVolume(id, Number(slider.value) / 100);
      });
    }
    for (const btn of this.panelEl.querySelectorAll<HTMLButtonElement>('[data-sess-mute]')) {
      btn.addEventListener('click', () => {
        const id = btn.dataset.sessMute;
        if (id) this.callbacks.onToggleSessionMute(id);
      });
    }

    // Board switcher buttons
    for (const btn of this.panelEl.querySelectorAll<HTMLButtonElement>('[data-select-board]')) {
      btn.addEventListener('click', () => {
        const id = btn.dataset.selectBoard as BoardId | undefined;
        if (id) this.callbacks.onSelectBoard(id);
      });
    }

    // Platform switcher buttons
    for (const btn of this.panelEl.querySelectorAll<HTMLButtonElement>('[data-select-platform]')) {
      btn.addEventListener('click', () => {
        const plat = btn.dataset.selectPlatform as 'macOS' | 'Windows' | 'Linux' | undefined;
        if (plat) this.callbacks.onSelectPlatform(plat);
      });
    }

    // Bootloader actions
    for (const btn of this.panelEl.querySelectorAll<HTMLButtonElement>('[data-bl-action]')) {
      btn.addEventListener('click', () => {
        const act = btn.dataset.blAction as
          | 'enter-bl'
          | 'upload-good'
          | 'upload-forged'
          | 'power-cut'
          | 'crash-rollback'
          | 'confirm-trial'
          | undefined;
        if (act) this.callbacks.onTriggerBootloader(act);
      });
    }
  }

  public updateLive(snap: VirtualDeckSnapshot): void {
    if (!this.isOpen()) return;

    switch (this.activeWidgetKind) {
      case 'mixer': {
        const maxPct = String(Math.round(snap.maxVolume * 100));
        const meta = this.panelEl.querySelector<HTMLSpanElement>('[data-ref="mixer-plat-meta"]');
        if (meta) meta.textContent = `${snap.hostPlatform} · 0–${maxPct}%`;

        for (const dev of snap.devices) {
          const slider = this.panelEl.querySelector<HTMLInputElement>(`[data-dev-slider="${CSS.escape(dev.id)}"]`);
          const volEl = this.panelEl.querySelector<HTMLSpanElement>(`[data-dev-vol="${CSS.escape(dev.id)}"]`);
          const muteBtn = this.panelEl.querySelector<HTMLButtonElement>(`[data-dev-mute="${CSS.escape(dev.id)}"]`);
          const peakEl = this.panelEl.querySelector<HTMLDivElement>(`[data-dev-peak="${CSS.escape(dev.id)}"]`);
          const holdEl = this.panelEl.querySelector<HTMLDivElement>(`[data-dev-hold="${CSS.escape(dev.id)}"]`);

          const pct = Math.round(dev.volume * 100);
          if (slider) {
            if (slider.max !== maxPct) slider.max = maxPct;
            if (document.activeElement !== slider) slider.value = String(pct);
          }
          if (volEl) volEl.textContent = `${pct}%`;
          if (muteBtn) {
            muteBtn.classList.toggle('muted', dev.muted);
            muteBtn.textContent = dev.muted ? 'MUTED' : 'MUTE';
          }
          if (peakEl) peakEl.style.width = `${(dev.peak * 100).toFixed(1)}%`;
          if (holdEl) holdEl.style.left = `${(dev.peakHold * 100).toFixed(1)}%`;
        }

        for (const sess of snap.sessions) {
          const slider = this.panelEl.querySelector<HTMLInputElement>(`[data-sess-slider="${CSS.escape(sess.id)}"]`);
          const volEl = this.panelEl.querySelector<HTMLSpanElement>(`[data-sess-vol="${CSS.escape(sess.id)}"]`);
          const muteBtn = this.panelEl.querySelector<HTMLButtonElement>(`[data-sess-mute="${CSS.escape(sess.id)}"]`);
          const peakEl = this.panelEl.querySelector<HTMLDivElement>(`[data-sess-peak="${CSS.escape(sess.id)}"]`);
          const holdEl = this.panelEl.querySelector<HTMLDivElement>(`[data-sess-hold="${CSS.escape(sess.id)}"]`);

          const pct = Math.round(sess.volume * 100);
          if (slider) {
            if (slider.max !== maxPct) slider.max = maxPct;
            if (document.activeElement !== slider) slider.value = String(pct);
          }
          if (volEl) volEl.textContent = `${pct}%`;
          if (muteBtn) {
            muteBtn.classList.toggle('muted', sess.muted);
            muteBtn.textContent = sess.muted ? 'MUTED' : 'MUTE';
          }
          if (peakEl) peakEl.style.width = `${(sess.peak * 100).toFixed(1)}%`;
          if (holdEl) holdEl.style.left = `${(sess.peakHold * 100).toFixed(1)}%`;
        }
        break;
      }

      case 'board': {
        if (this.lastBoardRendered !== snap.activeBoard) {
          this.lastBoardRendered = snap.activeBoard;
          for (const btn of this.panelEl.querySelectorAll<HTMLButtonElement>('[data-select-board]')) {
            btn.classList.toggle('active', btn.dataset.selectBoard === snap.activeBoard);
          }
          const board = this.boards.find((b) => b.id === snap.activeBoard);
          const grid = this.panelEl.querySelector<HTMLDivElement>('[data-ref="board-pinout-grid"]');
          if (board && grid) {
            grid.innerHTML = this.renderBoardSpecGrid(board);
          }
        }
        break;
      }

      case 'bootloader': {
        const pill = this.panelEl.querySelector<HTMLSpanElement>('[data-ref="bl-state-pill"]');
        const fill = this.panelEl.querySelector<HTMLDivElement>('[data-ref="bl-progress-fill"]');
        const msg = this.panelEl.querySelector<HTMLDivElement>('[data-ref="bl-msg"]');
        if (pill) {
          pill.textContent = snap.bootloaderState;
          pill.className = `bl-state-pill bl-state-${snap.bootloaderState}`;
        }
        if (fill) fill.style.width = `${snap.bootloaderProgress}%`;
        if (msg) msg.textContent = snap.bootloaderMessage;
        break;
      }

      case 'platform': {
        if (this.lastPlatformRendered !== snap.hostPlatform) {
          this.lastPlatformRendered = snap.hostPlatform;
          for (const btn of this.panelEl.querySelectorAll<HTMLButtonElement>('[data-select-platform]')) {
            btn.classList.toggle('active', btn.dataset.selectPlatform === snap.hostPlatform);
          }
          const sub = this.panelEl.querySelector<HTMLSpanElement>('[data-ref="plat-live-sub"]');
          if (sub) sub.textContent = `Max ${Math.round(snap.maxVolume * 100)}%`;
        }
        break;
      }

      case 'web-mixer': {
        const clients = this.panelEl.querySelector<HTMLSpanElement>('[data-ref="web-clients-sub"]');
        const code = this.panelEl.querySelector<HTMLSpanElement>('[data-ref="web-pairing-code"]');
        const fp = this.panelEl.querySelector<HTMLSpanElement>('[data-ref="web-fingerprint"]');
        if (clients) clients.textContent = `${snap.webClientsConnected} client(s)`;
        if (code) code.textContent = snap.pairingCode;
        if (fp) fp.textContent = snap.hostKeyFingerprint;
        break;
      }

      case 'usb-bridge': {
        const link = this.panelEl.querySelector<HTMLSpanElement>('[data-ref="usb-link-sub"]');
        const diff = this.panelEl.querySelector<HTMLSpanElement>('[data-ref="usb-diff-val"]');
        const rate = this.panelEl.querySelector<HTMLSpanElement>('[data-ref="usb-peak-rate"]');
        if (link) link.textContent = snap.linkState;
        if (diff) diff.textContent = `${Math.round(snap.stripDiffSavingsPct)}% fewer bytes`;
        if (rate) {
          rate.textContent =
            snap.peakRateMs === 0 ? 'Paused' : `${snap.peakRateMs} ms (${Math.round(1000 / snap.peakRateMs)} Hz)`;
        }
        break;
      }

      case 'none':
        break;
    }
  }

  public close(): void {
    this.currentExhibitId = null;
    this.activeWidgetKind = 'none';
    this.panelEl.classList.remove('open');
  }

  public isOpen(): boolean {
    return this.currentExhibitId !== null;
  }

  public getCurrentExhibitId(): string | null {
    return this.currentExhibitId;
  }
}
