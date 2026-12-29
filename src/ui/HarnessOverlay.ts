import type {
  DependencyEdge,
  HarnessScenario,
  RepoId,
  Vec3Tuple,
  WorldMode,
} from '../types.ts';

export interface HarnessOverlayCallbacks {
  onRunScenario: (scenario: HarnessScenario) => void;
  onStopScenario: () => void;
  onTriggerBootAction: (
    action:
      | 'enter-bl'
      | 'upload-good'
      | 'upload-forged'
      | 'power-cut'
      | 'crash-rollback'
      | 'confirm-trial'
      | 'usb-suspend'
      | 'resync',
  ) => void;
  onSelectDependencyNode: (nodeId: string | null) => void;
  onFlyToExhibit: (exhibitId: string) => void;
}

export interface DependencyNodeInfo {
  id: string;
  label: string;
  repo: RepoId;
  layer: string | number;
  position: Vec3Tuple;
  summary: string;
}

const LAYER_ORDER: Record<string, number> = {
  app: 1,
  core: 2,
  firmware: 3,
  library: 4,
  'third-party': 5,
  toolchain: 6,
};

function layerSortKey(layer: string | number): number {
  if (typeof layer === 'number') return layer;
  return LAYER_ORDER[layer] ?? 99;
}

function layerBadge(layer: string | number): string {
  return typeof layer === 'number' ? `L${layer}` : layer.toUpperCase();
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const FAULT_BUTTONS: {
  label: string;
  action:
    | 'enter-bl'
    | 'upload-good'
    | 'upload-forged'
    | 'power-cut'
    | 'crash-rollback'
    | 'confirm-trial'
    | 'usb-suspend'
    | 'resync';
  tone: 'neutral' | 'good' | 'danger';
}[] = [
  { label: '1200-Baud Touch', action: 'enter-bl', tone: 'neutral' },
  { label: 'Signed OTA', action: 'upload-good', tone: 'good' },
  { label: 'Forged Ed25519 Sig', action: 'upload-forged', tone: 'danger' },
  { label: 'Mid-Upload Power Cut', action: 'power-cut', tone: 'danger' },
  { label: 'Crash Rollback', action: 'crash-rollback', tone: 'danger' },
  { label: 'Confirm Trial', action: 'confirm-trial', tone: 'good' },
  { label: 'USB Suspend/Wake', action: 'usb-suspend', tone: 'neutral' },
  { label: 'Host Resync', action: 'resync', tone: 'neutral' },
];

export class HarnessOverlay {
  private readonly container: HTMLElement;
  private readonly scenarios: HarnessScenario[];
  private readonly depNodes: DependencyNodeInfo[];
  private readonly depNodeMap: Map<string, DependencyNodeInfo>;
  private readonly depEdges: DependencyEdge[];
  private readonly callbacks: HarnessOverlayCallbacks;

  private panelEl!: HTMLElement;
  private mode: WorldMode = 'studio';

  private runningScenarioId: string | null = null;
  private runningStepIndex = 0;
  private logs: string[] = [];

  private selectedDepNodeId: string | null = null;
  private foundryRepoFilter: RepoId | 'all' = 'all';
  private mobileCollapsed =
    typeof window !== 'undefined' && window.innerWidth <= 768;

  constructor(
    container: HTMLElement,
    scenarios: HarnessScenario[],
    depNodes: DependencyNodeInfo[],
    depEdges: DependencyEdge[],
    callbacks: HarnessOverlayCallbacks,
  ) {
    this.container = container;
    this.scenarios = scenarios;
    this.depNodes = depNodes;
    this.depNodeMap = new Map(depNodes.map((n) => [n.id, n]));
    this.depEdges = depEdges;
    this.callbacks = callbacks;

    this.container.innerHTML = `<aside class="har-panel" aria-label="Harness &amp; Build Foundry Console"></aside>`;
    this.panelEl = this.container.querySelector<HTMLElement>('.har-panel')!;
  }

  public setMode(mode: WorldMode): void {
    this.mode = mode;
    if (mode === 'studio') {
      this.panelEl.className = 'har-panel';
      return;
    }

    const collapseCls = this.mobileCollapsed ? ' mobile-collapsed' : '';
    this.panelEl.className = `har-panel visible mode-${mode}${collapseCls}`;
    this.render();
  }

  public setRunningState(scenarioId: string | null, stepIndex: number, logs: string[]): void {
    this.runningScenarioId = scenarioId;
    this.runningStepIndex = stepIndex;
    this.logs = logs;
    if (this.mode === 'harness') {
      this.render();
    }
  }

  public setSelectedDepNode(nodeId: string | null): void {
    this.selectedDepNodeId = nodeId;
    if (this.mode === 'foundry') {
      this.render();
    }
  }

  private render(): void {
    if (this.mode === 'harness') {
      this.renderHarnessMode();
    } else if (this.mode === 'foundry') {
      this.renderFoundryMode();
    }
  }

  private renderHarnessMode(): void {
    const scenariosHtml = this.scenarios
      .map((sc) => {
        const isRunning = this.runningScenarioId === sc.id;
        const pct = isRunning
          ? Math.min(100, Math.round(((this.runningStepIndex + 1) / Math.max(1, sc.steps.length)) * 100))
          : 0;
        const stepInfo = isRunning
          ? `Step ${Math.min(this.runningStepIndex + 1, sc.steps.length)}/${sc.steps.length}: ${sc.steps[this.runningStepIndex]?.label ?? 'Completing…'}`
          : `${sc.steps.length} automated verification steps`;

        return `
          <div class="har-scenario-card ${isRunning ? 'running' : ''}">
            <div class="har-scenario-top">
              <div>
                <div style="display:flex;align-items:center;gap:5px;margin-bottom:4px">
                  <span class="repo-badge repo-${escapeHtml(sc.repo)}">${escapeHtml(sc.repo)}</span>
                  <span class="lib-cat-badge">${escapeHtml(sc.category)}</span>
                </div>
                <div class="har-scenario-title">${escapeHtml(sc.title)}</div>
              </div>
              <button type="button" class="har-run-btn ${isRunning ? 'stop' : ''}" data-scenario-btn="${escapeHtml(sc.id)}">
                ${isRunning ? '■ Stop' : '▶ Run'}
              </button>
            </div>
            <div class="dep-edge-note">${escapeHtml(sc.summary)}</div>
            <div class="har-scenario-cmd" title="${escapeHtml(sc.command)}">$ ${escapeHtml(sc.command)}</div>
            <div style="font-family:var(--font-mono);font-size:10px;color:var(--text-secondary)">${escapeHtml(stepInfo)}</div>
            ${
              isRunning
                ? `<div class="bl-progress-track"><div class="bl-progress-fill" style="width:${pct}%"></div></div>`
                : ''
            }
          </div>`;
      })
      .join('');

    const logLinesHtml =
      this.logs.length > 0
        ? this.logs
            .map((line) => {
              let cls = '';
              if (/\b(PASS|OK|CONFIRMED|VERIFIED|READY)\b/i.test(line)) cls = 'pass';
              else if (/\b(FAIL|REJECT|FAULT|ABORT|POWER CUT|ROLLBACK)\b/i.test(line)) cls = 'fail';
              else if (/^\[|STEP|RUN/i.test(line)) cls = 'step';
              return `<div class="har-log-line ${cls}">${escapeHtml(line)}</div>`;
            })
            .join('')
        : `<div class="har-log-line" style="color:var(--text-muted)">Idle. Launch a Renode E2E, Bootloader, or Fuzz scenario above or inject a fault below.</div>`;

    const faultBtnsHtml = FAULT_BUTTONS.map(
      (b) => `
        <button type="button" class="action-chip-btn ${b.tone === 'neutral' ? '' : b.tone}" data-fault-action="${b.action}">
          ${escapeHtml(b.label)}
        </button>`,
    ).join('');

    this.panelEl.innerHTML = `
      <header class="har-header">
        <h2 class="har-title">
          <span>Renode &amp; Automation Harness</span>
          <span style="display:inline-flex;align-items:center;gap:6px">
            <span class="repo-badge repo-embr">boot_bench</span>
            <button type="button" class="hud-deck-collapse har-mobile-toggle" data-har-toggle title="Collapse / Expand">${this.mobileCollapsed ? '+' : '−'}</button>
          </span>
        </h2>
        <div class="har-sub">Execute unmodified firmware E2E suites, Ed25519 fault tests &amp; LibFuzzer loops.</div>
      </header>

      <div class="har-scroll">
        <div class="har-section-label">Executable Test Scenarios (${this.scenarios.length})</div>
        ${scenariosHtml}

        <div class="har-section-label">Live Harness Execution Log</div>
        <div class="har-terminal" data-ref="har-terminal">${logLinesHtml}</div>

        <div class="har-section-label">Fault Injection Bench (embr::boot_bench)</div>
        <div class="har-fault-grid">${faultBtnsHtml}</div>
      </div>
    `;

    const term = this.panelEl.querySelector<HTMLDivElement>('[data-ref="har-terminal"]');
    if (term) term.scrollTop = term.scrollHeight;

    this.panelEl.querySelector('[data-har-toggle]')?.addEventListener('click', () => {
      this.mobileCollapsed = !this.mobileCollapsed;
      this.panelEl.classList.toggle('mobile-collapsed', this.mobileCollapsed);
      const btn = this.panelEl.querySelector<HTMLButtonElement>('[data-har-toggle]');
      if (btn) btn.textContent = this.mobileCollapsed ? '+' : '−';
    });

    for (const btn of this.panelEl.querySelectorAll<HTMLButtonElement>('[data-scenario-btn]')) {
      btn.addEventListener('click', () => {
        const id = btn.dataset.scenarioBtn;
        if (!id) return;
        if (this.runningScenarioId === id) {
          this.callbacks.onStopScenario();
        } else {
          const scenario = this.scenarios.find((s) => s.id === id);
          if (scenario) this.callbacks.onRunScenario(scenario);
        }
      });
    }

    for (const btn of this.panelEl.querySelectorAll<HTMLButtonElement>('[data-fault-action]')) {
      btn.addEventListener('click', () => {
        const act = btn.dataset.faultAction as
          | 'enter-bl'
          | 'upload-good'
          | 'upload-forged'
          | 'power-cut'
          | 'crash-rollback'
          | 'confirm-trial'
          | 'usb-suspend'
          | 'resync'
          | undefined;
        if (act) this.callbacks.onTriggerBootAction(act);
      });
    }
  }

  private renderFoundryMode(): void {
    const filteredNodes = this.depNodes
      .filter((n) => this.foundryRepoFilter === 'all' || n.repo === this.foundryRepoFilter)
      .slice()
      .sort(
        (a, b) => layerSortKey(a.layer) - layerSortKey(b.layer) || a.label.localeCompare(b.label),
      );

    const nodesHtml = filteredNodes
      .map(
        (node) => `
        <button type="button" class="dep-node-btn ${this.selectedDepNodeId === node.id ? 'selected' : ''}" data-dep-node="${escapeHtml(node.id)}">
          <span>
            <span class="mono" style="color:var(--text-muted);font-size:10px;margin-right:6px">${escapeHtml(layerBadge(node.layer))}</span>
            <span>${escapeHtml(node.label)}</span>
          </span>
          <span class="repo-badge repo-${escapeHtml(node.repo)}">${escapeHtml(node.repo)}</span>
        </button>`,
      )
      .join('');

    const selectedNode = this.selectedDepNodeId ? this.depNodeMap.get(this.selectedDepNodeId) ?? null : null;
    let detailHtml = '';
    if (selectedNode) {
      const outgoing = this.depEdges.filter((e) => e.from === selectedNode.id);
      const incoming = this.depEdges.filter((e) => e.to === selectedNode.id);

      const outHtml = outgoing.length
        ? outgoing
            .map((e) => {
              const target = this.depNodeMap.get(e.to);
              return `
                <div class="dep-edge-item">
                  <div class="dep-edge-top">
                    <button type="button" class="dep-edge-target" data-jump-node="${escapeHtml(e.to)}">→ ${escapeHtml(target?.label ?? e.to)}</button>
                    <span class="vis-badge vis-${escapeHtml(e.visibility)}">${escapeHtml(e.visibility)}</span>
                  </div>
                  <div class="dep-edge-note">${escapeHtml(e.note)}</div>
                </div>`;
            })
            .join('')
        : `<div class="dep-edge-note">No outgoing dependency edges (leaf foundation target).</div>`;

      const inHtml = incoming.length
        ? incoming
            .map((e) => {
              const src = this.depNodeMap.get(e.from);
              return `
                <div class="dep-edge-item">
                  <div class="dep-edge-top">
                    <button type="button" class="dep-edge-target" data-jump-node="${escapeHtml(e.from)}">← ${escapeHtml(src?.label ?? e.from)}</button>
                    <span class="vis-badge vis-${escapeHtml(e.visibility)}">${escapeHtml(e.visibility)}</span>
                  </div>
                  <div class="dep-edge-note">${escapeHtml(e.note)}</div>
                </div>`;
            })
            .join('')
        : `<div class="dep-edge-note">Top-level binary / deliverable target.</div>`;

      detailHtml = `
        <div class="dep-detail-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
            <strong style="font-size:13px">${escapeHtml(selectedNode.label)}</strong>
            <span class="repo-badge repo-${escapeHtml(selectedNode.repo)}">${escapeHtml(selectedNode.repo)} · ${escapeHtml(layerBadge(selectedNode.layer))}</span>
          </div>
          <div class="dep-edge-note">${escapeHtml(selectedNode.summary)}</div>

          <div class="har-section-label">Depends On (${outgoing.length})</div>
          ${outHtml}

          <div class="har-section-label">Used By (${incoming.length})</div>
          ${inHtml}

          <div style="display:flex;gap:6px;margin-top:4px">
            <button type="button" class="action-chip-btn" style="flex:1" data-clear-dep="1">Clear 3D Highlight</button>
            <button type="button" class="action-chip-btn" style="flex:1" data-foundry-fly="foundry">Center Foundry</button>
          </div>
        </div>`;
    }

    this.panelEl.innerHTML = `
      <header class="har-header">
        <h2 class="har-title">
          <span>CMake Build &amp; Dependency Foundry</span>
          <span style="display:inline-flex;align-items:center;gap:6px">
            <span class="repo-badge repo-vmx-deck">3 toolchains</span>
            <button type="button" class="hud-deck-collapse har-mobile-toggle" data-har-toggle title="Collapse / Expand">${this.mobileCollapsed ? '+' : '−'}</button>
          </span>
        </h2>
        <div class="har-sub">Click any target node to illuminate its PUBLIC / PRIVATE / RUNTIME / TOOLCHAIN beams in 3D.</div>
      </header>

      <div class="har-scroll">
        <div class="foundry-toolchains">
          <div class="foundry-tc-pill"><strong>HOST</strong><span>C++20 · Ninja</span></div>
          <div class="foundry-tc-pill"><strong>FIRMWARE</strong><span>ARM · RISC-V</span></div>
          <div class="foundry-tc-pill"><strong>WEB</strong><span>WASM · Vite TS</span></div>
        </div>

        <div class="vis-legend">
          <span class="vis-badge vis-PUBLIC">PUBLIC</span>
          <span class="vis-badge vis-PRIVATE">PRIVATE</span>
          <span class="vis-badge vis-RUNTIME">RUNTIME</span>
          <span class="vis-badge vis-TOOLCHAIN">TOOLCHAIN</span>
        </div>

        <div class="lib-repo-pills">
          <button type="button" class="lib-repo-filter ${this.foundryRepoFilter === 'all' ? 'active' : ''}" data-foundry-repo="all">All</button>
          <button type="button" class="lib-repo-filter ${this.foundryRepoFilter === 'vmx-deck' ? 'active' : ''}" data-foundry-repo="vmx-deck">vmx-deck</button>
          <button type="button" class="lib-repo-filter ${this.foundryRepoFilter === 'vmx' ? 'active' : ''}" data-foundry-repo="vmx">vmx</button>
          <button type="button" class="lib-repo-filter ${this.foundryRepoFilter === 'embr' ? 'active' : ''}" data-foundry-repo="embr">embr</button>
          <button type="button" class="lib-repo-filter ${this.foundryRepoFilter === 'third-party' ? 'active' : ''}" data-foundry-repo="third-party">3rd-party</button>
        </div>

        ${detailHtml}

        <div class="har-section-label">Target Dependency Nodes (${filteredNodes.length})</div>
        <div class="dep-node-list">${nodesHtml}</div>
      </div>
    `;

    this.panelEl.querySelector('[data-har-toggle]')?.addEventListener('click', () => {
      this.mobileCollapsed = !this.mobileCollapsed;
      this.panelEl.classList.toggle('mobile-collapsed', this.mobileCollapsed);
      const btn = this.panelEl.querySelector<HTMLButtonElement>('[data-har-toggle]');
      if (btn) btn.textContent = this.mobileCollapsed ? '+' : '−';
    });

    for (const btn of this.panelEl.querySelectorAll<HTMLButtonElement>('[data-foundry-repo]')) {
      btn.addEventListener('click', () => {
        const repo = btn.dataset.foundryRepo as RepoId | 'all' | undefined;
        if (!repo) return;
        this.foundryRepoFilter = repo;
        this.renderFoundryMode();
      });
    }

    for (const btn of this.panelEl.querySelectorAll<HTMLButtonElement>('[data-dep-node]')) {
      btn.addEventListener('click', () => {
        const id = btn.dataset.depNode;
        if (!id) return;
        const next = this.selectedDepNodeId === id ? null : id;
        this.selectedDepNodeId = next;
        this.callbacks.onSelectDependencyNode(next);
        this.renderFoundryMode();
      });
    }

    for (const btn of this.panelEl.querySelectorAll<HTMLButtonElement>('[data-jump-node]')) {
      btn.addEventListener('click', () => {
        const id = btn.dataset.jumpNode;
        if (!id) return;
        this.selectedDepNodeId = id;
        this.callbacks.onSelectDependencyNode(id);
        this.renderFoundryMode();
      });
    }

    this.panelEl.querySelector('[data-clear-dep]')?.addEventListener('click', () => {
      this.selectedDepNodeId = null;
      this.callbacks.onSelectDependencyNode(null);
      this.renderFoundryMode();
    });

    this.panelEl.querySelector('[data-foundry-fly]')?.addEventListener('click', () => {
      this.callbacks.onFlyToExhibit('harness-citadel');
    });
  }
}
