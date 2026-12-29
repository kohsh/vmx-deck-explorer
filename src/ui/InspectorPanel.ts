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
  onTogglePhonePairing?: () => void;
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
type PhoneTab = 'mixer' | 'pair';

export class InspectorPanel {
  private readonly container: HTMLElement;
  private readonly exhibitMap: Record<string, ExhibitNode>;
  private readonly docMap: Map<string, DocEntry>;
  private readonly boards: BoardSpec[];
  private readonly callbacks: InspectorCallbacks;

  private panelEl!: HTMLElement;
  private currentExhibitId: string | null = null;
  private activeWidgetKind: WidgetKind = 'none';
  private phoneTab: PhoneTab = 'mixer';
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
        return this.buildPhoneWebMixerWidget(snap);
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

  private buildPhoneWebMixerWidget(snap: VirtualDeckSnapshot): string {
    const maxPct = Math.round(snap.maxVolume * 100);
    const primaryDev = snap.devices.find((d) => d.isDefault) ?? snap.devices[0];
    const extraDevices = snap.devices.filter((d) => primaryDev && d.id !== primaryDev.id);

    const renderDeviceCard = (
      dev: VirtualDeckSnapshot['devices'][number],
      sessions: VirtualDeckSnapshot['sessions'],
    ): string => {
      const devPct = Math.round(dev.volume * 100);
      const devFill = maxPct > 0 ? Math.max(0, Math.min(100, (devPct / maxPct) * 100)) : 0;
      const devScale = Math.max(0.001, Math.min(1, dev.peak));

      const sessionRowsHtml = sessions
        .map((sess) => {
          const pct = Math.round(sess.volume * 100);
          const fill = maxPct > 0 ? Math.max(0, Math.min(100, (pct / maxPct) * 100)) : 0;
          const scale = Math.max(0.001, Math.min(1, sess.peak));
          return `
            <div class="phone-sim-channel ${sess.muted ? 'muted' : ''}" data-phone-sess-row="${escapeHtml(sess.id)}">
              <div class="phone-sim-name">
                <span>${escapeHtml(sess.name)}</span>
                <span class="phone-sim-value ${pct > 100 ? 'loud' : ''}" data-phone-sess-vol="${escapeHtml(sess.id)}">${pct}%</span>
              </div>
              <input
                class="phone-sim-fader"
                type="range"
                min="0"
                max="${maxPct}"
                step="1"
                value="${pct}"
                style="--fill:${fill.toFixed(1)}%"
                data-phone-sess-slider="${escapeHtml(sess.id)}"
                aria-label="${escapeHtml(sess.name)} volume"
              />
              <div class="phone-sim-meter">
                <span
                  data-phone-sess-peak="${escapeHtml(sess.id)}"
                  style="transform:scaleX(${scale.toFixed(3)});--scale:${scale.toFixed(3)}"
                ></span>
              </div>
              <button
                class="phone-sim-mute"
                aria-pressed="${sess.muted ? 'true' : 'false'}"
                data-phone-sess-mute="${escapeHtml(sess.id)}"
              >${sess.muted ? 'Muted' : 'Mute'}</button>
            </div>`;
        })
        .join('');

      return `
        <section class="phone-sim-device">
          <h2>
            <span class="phone-sim-device-title">${escapeHtml(dev.name)}</span>
            ${dev.isDefault ? '<span class="phone-sim-badge">Default</span>' : ''}
          </h2>
          <div class="phone-sim-channel master ${dev.muted ? 'muted' : ''}" data-phone-dev-row="${escapeHtml(dev.id)}">
            <div class="phone-sim-name">
              <span>Master</span>
              <span class="phone-sim-value ${devPct > 100 ? 'loud' : ''}" data-phone-dev-vol="${escapeHtml(dev.id)}">${devPct}%</span>
            </div>
            <input
              class="phone-sim-fader"
              type="range"
              min="0"
              max="${maxPct}"
              step="1"
              value="${devPct}"
              style="--fill:${devFill.toFixed(1)}%"
              data-phone-dev-slider="${escapeHtml(dev.id)}"
              aria-label="${escapeHtml(dev.name)} master volume"
            />
            <div class="phone-sim-meter">
              <span
                data-phone-dev-peak="${escapeHtml(dev.id)}"
                style="transform:scaleX(${devScale.toFixed(3)});--scale:${devScale.toFixed(3)}"
              ></span>
            </div>
            <button
              class="phone-sim-mute"
              aria-pressed="${dev.muted ? 'true' : 'false'}"
              data-phone-dev-mute="${escapeHtml(dev.id)}"
            >${dev.muted ? 'Muted' : 'Mute'}</button>
          </div>
          ${sessionRowsHtml}
        </section>`;
    };

    const primaryCardHtml = primaryDev ? renderDeviceCard(primaryDev, snap.sessions) : '';
    const extraCardsHtml = extraDevices.map((d) => renderDeviceCard(d, [])).join('');

    return `
      <div class="insp-widget phone-sim-widget" data-widget="web-mixer">
        <div class="insp-widget-header">
          <span class="insp-widget-title">Mobile Web Mixer Simulator</span>
          <span class="insp-widget-sub" data-ref="web-clients-sub">${snap.webClientsConnected} client(s) · 60 KB WASM</span>
        </div>

        <div class="phone-sim-tabs" role="tablist" aria-label="Phone Preview Mode">
          <button class="phone-sim-tab ${this.phoneTab === 'mixer' ? 'active' : ''}" data-phone-tab="mixer" role="tab" aria-selected="${this.phoneTab === 'mixer' ? 'true' : 'false'}">
            Live Web Mixer
          </button>
          <button class="phone-sim-tab ${this.phoneTab === 'pair' ? 'active' : ''}" data-phone-tab="pair" role="tab" aria-selected="${this.phoneTab === 'pair' ? 'true' : 'false'}">
            Pair This Device (6-Digit)
          </button>
        </div>

        <div class="phone-sim-bezel">
          <div class="phone-sim-notch" aria-hidden="true"></div>
          <div class="phone-sim-screen">
            <div class="phone-sim-header">
              <span class="phone-sim-brand">VMX Deck</span>
              <span class="phone-sim-link" data-state="ready" data-ref="phone-link-pill">Connected</span>
            </div>

            <div class="phone-sim-mixer-view ${this.phoneTab === 'mixer' ? '' : 'hidden'}" data-ref="phone-mixer-view">
              ${primaryCardHtml}
              ${extraCardsHtml}
            </div>

            <div class="phone-sim-pair-view ${this.phoneTab === 'pair' ? '' : 'hidden'}" data-ref="phone-pair-view">
              <div class="phone-sim-pair-card">
                <h3>Pair this device</h3>
                <p>
                  On the computer, open VMX Deck from the menu bar or tray and choose
                  <strong>Add Device</strong>, then scan the QR code or enter the 6-digit code shown below.
                </p>
                <div class="phone-sim-pair-code-banner">
                  <span class="phone-sim-pair-code-label">Host 6-Digit Pairing Code</span>
                  <span class="phone-sim-pair-code-digits" data-ref="web-pairing-code">${escapeHtml(snap.pairingCode)}</span>
                </div>
                <form class="phone-sim-pair-form" data-ref="phone-pair-form" autocomplete="off">
                  <input
                    class="phone-sim-pair-input"
                    type="text"
                    inputmode="numeric"
                    maxlength="7"
                    value="${escapeHtml(snap.pairingCode)}"
                    aria-label="6-digit pairing code"
                    data-ref="phone-pair-input"
                  />
                  <button class="phone-sim-pair-submit" type="submit">Pair</button>
                </form>
                <div class="phone-sim-pair-status" data-ref="phone-pair-status">
                  Pinned Host X25519 Key: <code data-ref="web-fingerprint">${escapeHtml(snap.hostKeyFingerprint)}</code>
                </div>
                <p class="phone-sim-pair-crypto">
                  <code>vmxdeck_web_client.wasm</code> runs a 60 KB libsodium-free X25519 handshake,
                  pins the host identity key in browser storage, and encrypts every slider &amp; peak
                  frame with <strong>XChaCha20-Poly1305</strong>.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>`;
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

    // Desktop Mixer sliders & mute buttons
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

    // Phone Web Mixer simulator tabs, sliders, mute buttons & pairing form
    for (const tabBtn of this.panelEl.querySelectorAll<HTMLButtonElement>('[data-phone-tab]')) {
      tabBtn.addEventListener('click', () => {
        const nextTab = tabBtn.dataset.phoneTab as PhoneTab | undefined;
        if (!nextTab || nextTab === this.phoneTab) return;
        this.phoneTab = nextTab;

        for (const t of this.panelEl.querySelectorAll<HTMLButtonElement>('[data-phone-tab]')) {
          const active = t.dataset.phoneTab === this.phoneTab;
          t.classList.toggle('active', active);
          t.setAttribute('aria-selected', active ? 'true' : 'false');
        }
        this.panelEl
          .querySelector<HTMLDivElement>('[data-ref="phone-mixer-view"]')
          ?.classList.toggle('hidden', this.phoneTab !== 'mixer');
        this.panelEl
          .querySelector<HTMLDivElement>('[data-ref="phone-pair-view"]')
          ?.classList.toggle('hidden', this.phoneTab !== 'pair');

        this.callbacks.onTogglePhonePairing?.();
      });
    }

    for (const slider of this.panelEl.querySelectorAll<HTMLInputElement>('[data-phone-dev-slider]')) {
      slider.addEventListener('input', () => {
        const id = slider.dataset.phoneDevSlider;
        const max = Number(slider.max) || 100;
        const val = Number(slider.value);
        slider.style.setProperty('--fill', `${Math.max(0, Math.min(100, (val / max) * 100)).toFixed(1)}%`);
        if (id) this.callbacks.onSetDeviceVolume(id, val / 100);
      });
    }
    for (const btn of this.panelEl.querySelectorAll<HTMLButtonElement>('[data-phone-dev-mute]')) {
      btn.addEventListener('click', () => {
        const id = btn.dataset.phoneDevMute;
        if (id) this.callbacks.onToggleDeviceMute(id);
      });
    }
    for (const slider of this.panelEl.querySelectorAll<HTMLInputElement>('[data-phone-sess-slider]')) {
      slider.addEventListener('input', () => {
        const id = slider.dataset.phoneSessSlider;
        const max = Number(slider.max) || 100;
        const val = Number(slider.value);
        slider.style.setProperty('--fill', `${Math.max(0, Math.min(100, (val / max) * 100)).toFixed(1)}%`);
        if (id) this.callbacks.onSetSessionVolume(id, val / 100);
      });
    }
    for (const btn of this.panelEl.querySelectorAll<HTMLButtonElement>('[data-phone-sess-mute]')) {
      btn.addEventListener('click', () => {
        const id = btn.dataset.phoneSessMute;
        if (id) this.callbacks.onToggleSessionMute(id);
      });
    }

    const pairForm = this.panelEl.querySelector<HTMLFormElement>('[data-ref="phone-pair-form"]');
    pairForm?.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const input = this.panelEl.querySelector<HTMLInputElement>('[data-ref="phone-pair-input"]');
      const expected = this.panelEl
        .querySelector<HTMLSpanElement>('[data-ref="web-pairing-code"]')
        ?.textContent?.replace(/\s+/g, '');
      const entered = (input?.value ?? '').replace(/\s+/g, '');
      const status = this.panelEl.querySelector<HTMLDivElement>('[data-ref="phone-pair-status"]');
      if (status) {
        if (expected && entered === expected) {
          status.innerHTML = `<span class="phone-pair-ok">✓ Paired &amp; pinned X25519 session key! Switch back to Live Web Mixer.</span>`;
        } else {
          status.innerHTML = `<span class="phone-pair-err">Code mismatch — enter <strong>${escapeHtml(expected ?? '')}</strong> shown on the host.</span>`;
        }
      }
    });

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
        const maxNum = Math.round(snap.maxVolume * 100);
        const maxStr = String(maxNum);
        const clients = this.panelEl.querySelector<HTMLSpanElement>('[data-ref="web-clients-sub"]');
        const code = this.panelEl.querySelector<HTMLSpanElement>('[data-ref="web-pairing-code"]');
        const fp = this.panelEl.querySelector<HTMLElement>('[data-ref="web-fingerprint"]');
        if (clients) clients.textContent = `${snap.webClientsConnected} client(s) · 60 KB WASM`;
        if (code) code.textContent = snap.pairingCode;
        if (fp) fp.textContent = snap.hostKeyFingerprint;

        for (const dev of snap.devices) {
          const esc = CSS.escape(dev.id);
          const row = this.panelEl.querySelector<HTMLDivElement>(`[data-phone-dev-row="${esc}"]`);
          const slider = this.panelEl.querySelector<HTMLInputElement>(`[data-phone-dev-slider="${esc}"]`);
          const volEl = this.panelEl.querySelector<HTMLSpanElement>(`[data-phone-dev-vol="${esc}"]`);
          const muteBtn = this.panelEl.querySelector<HTMLButtonElement>(`[data-phone-dev-mute="${esc}"]`);
          const peakEl = this.panelEl.querySelector<HTMLSpanElement>(`[data-phone-dev-peak="${esc}"]`);

          const pct = Math.round(dev.volume * 100);
          const fill = maxNum > 0 ? Math.max(0, Math.min(100, (pct / maxNum) * 100)) : 0;
          const scale = Math.max(0.001, Math.min(1, dev.peak));

          if (row) row.classList.toggle('muted', dev.muted);
          if (slider) {
            if (slider.max !== maxStr) slider.max = maxStr;
            if (document.activeElement !== slider) {
              slider.value = String(pct);
              slider.style.setProperty('--fill', `${fill.toFixed(1)}%`);
            }
          }
          if (volEl) {
            volEl.textContent = `${pct}%`;
            volEl.classList.toggle('loud', pct > 100);
          }
          if (muteBtn) {
            muteBtn.setAttribute('aria-pressed', dev.muted ? 'true' : 'false');
            muteBtn.textContent = dev.muted ? 'Muted' : 'Mute';
          }
          if (peakEl) {
            peakEl.style.transform = `scaleX(${scale.toFixed(3)})`;
            peakEl.style.setProperty('--scale', scale.toFixed(3));
          }
        }

        for (const sess of snap.sessions) {
          const esc = CSS.escape(sess.id);
          const row = this.panelEl.querySelector<HTMLDivElement>(`[data-phone-sess-row="${esc}"]`);
          const slider = this.panelEl.querySelector<HTMLInputElement>(`[data-phone-sess-slider="${esc}"]`);
          const volEl = this.panelEl.querySelector<HTMLSpanElement>(`[data-phone-sess-vol="${esc}"]`);
          const muteBtn = this.panelEl.querySelector<HTMLButtonElement>(`[data-phone-sess-mute="${esc}"]`);
          const peakEl = this.panelEl.querySelector<HTMLSpanElement>(`[data-phone-sess-peak="${esc}"]`);

          const pct = Math.round(sess.volume * 100);
          const fill = maxNum > 0 ? Math.max(0, Math.min(100, (pct / maxNum) * 100)) : 0;
          const scale = Math.max(0.001, Math.min(1, sess.peak));

          if (row) row.classList.toggle('muted', sess.muted);
          if (slider) {
            if (slider.max !== maxStr) slider.max = maxStr;
            if (document.activeElement !== slider) {
              slider.value = String(pct);
              slider.style.setProperty('--fill', `${fill.toFixed(1)}%`);
            }
          }
          if (volEl) {
            volEl.textContent = `${pct}%`;
            volEl.classList.toggle('loud', pct > 100);
          }
          if (muteBtn) {
            muteBtn.setAttribute('aria-pressed', sess.muted ? 'true' : 'false');
            muteBtn.textContent = sess.muted ? 'Muted' : 'Mute';
          }
          if (peakEl) {
            peakEl.style.transform = `scaleX(${scale.toFixed(3)})`;
            peakEl.style.setProperty('--scale', scale.toFixed(3));
          }
        }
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
