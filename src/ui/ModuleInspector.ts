import type { ComposableModuleSpec } from '../types.ts';

export interface ModuleInspectorCallbacks {
  onClose: () => void;
  onSelectModule: (moduleId: string | null) => void;
  onRunModuleTests: (moduleId: string) => void;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const DEFAULT_TIER_LABELS: Record<0 | 1 | 2 | 3 | 4, string> = {
  4: 'UI Layer',
  3: 'Host Services',
  2: 'Audio & Shared C11',
  1: 'Embr Subsystems',
  0: 'Embr Foundations',
};

const TIER_ORDER: readonly (0 | 1 | 2 | 3 | 4)[] = [4, 3, 2, 1, 0];

function classifyLogLine(line: string): 'pass' | 'fail' | 'cmd' | 'info' | 'plain' {
  const upper = line.toUpperCase();
  if (upper.includes('[PASS]') || upper.includes('✓') || upper.startsWith('PASS')) {
    return 'pass';
  }
  if (upper.includes('[FAIL]') || upper.includes('ERROR') || upper.startsWith('FAIL')) {
    return 'fail';
  }
  if (line.trimStart().startsWith('$ ') || line.trimStart().startsWith('ctest') || line.trimStart().startsWith('cmake')) {
    return 'cmd';
  }
  if (
    upper.includes('[ISOLATE]') ||
    upper.includes('[MOCK]') ||
    upper.includes('[FAKE]') ||
    upper.includes('[INFO]') ||
    upper.includes('[FUZZ]') ||
    upper.includes('[STEP]')
  ) {
    return 'info';
  }
  return 'plain';
}

export class ModuleInspector {
  private readonly container: HTMLElement;
  private readonly modules: ComposableModuleSpec[];
  private readonly moduleMap: Map<string, ComposableModuleSpec>;
  private readonly usedByMap: Map<string, ComposableModuleSpec[]>;
  private readonly callbacks: ModuleInspectorCallbacks;

  private overviewEl!: HTMLElement;
  private detailEl!: HTMLElement;

  private visible = false;
  private selectedModuleId: string | null = null;
  private overviewCollapsed =
    typeof window !== 'undefined' && window.innerWidth <= 768;
  private readonly testLogsByModule = new Map<string, string[]>();
  private readonly passedModules = new Set<string>();

  constructor(
    container: HTMLElement,
    modules: ComposableModuleSpec[],
    callbacks: ModuleInspectorCallbacks,
  ) {
    this.container = container;
    this.modules = modules;
    this.moduleMap = new Map(modules.map((m) => [m.id, m]));
    this.usedByMap = new Map();
    for (const mod of modules) {
      this.usedByMap.set(mod.id, []);
    }
    for (const mod of modules) {
      for (const depId of mod.dependsOn) {
        const list = this.usedByMap.get(depId);
        if (list) {
          list.push(mod);
        }
      }
    }
    this.callbacks = callbacks;

    this.renderShell();
  }

  private renderShell(): void {
    this.container.innerHTML = `
      <aside class="mod-overview-drawer" data-ref="mod-overview" aria-label="Composable Modules Overview"></aside>
      <aside class="mod-detail-drawer" data-ref="mod-detail" aria-label="Isolated Module & Test Bench Inspector"></aside>
    `;
    this.overviewEl = this.container.querySelector<HTMLElement>('[data-ref="mod-overview"]')!;
    this.detailEl = this.container.querySelector<HTMLElement>('[data-ref="mod-detail"]')!;
    this.overviewEl.classList.toggle('collapsed', this.overviewCollapsed);
    this.renderOverview();
  }

  public setVisible(visible: boolean): void {
    this.visible = visible;
    this.overviewEl.classList.toggle('visible', this.visible);
    if (!this.visible) {
      this.detailEl.classList.remove('open');
    } else if (this.selectedModuleId) {
      this.detailEl.classList.add('open');
    }
  }

  public selectModule(moduleId: string | null): void {
    if (moduleId !== null && !this.moduleMap.has(moduleId)) {
      this.selectedModuleId = null;
      this.detailEl.classList.remove('open');
      this.updateOverviewActivePills();
      return;
    }

    this.selectedModuleId = moduleId;
    this.updateOverviewActivePills();

    if (!moduleId) {
      this.detailEl.classList.remove('open');
      return;
    }

    const mod = this.moduleMap.get(moduleId)!;
    this.renderDetail(mod);
    if (this.visible) {
      this.detailEl.classList.add('open');
    }
  }

  public appendTestRun(moduleId: string, lines: string[]): void {
    if (!lines.length) return;
    const prev = this.testLogsByModule.get(moduleId) ?? [];
    const next = [...prev, ...lines].slice(-120);
    this.testLogsByModule.set(moduleId, next);

    if (lines.some((l) => classifyLogLine(l) === 'pass')) {
      this.passedModules.add(moduleId);
      this.updateOverviewTestedBadges();
    }

    if (this.selectedModuleId === moduleId) {
      this.renderTestConsole(moduleId);
    }
  }

  public isOpen(): boolean {
    return this.visible && this.selectedModuleId !== null;
  }

  private renderOverview(): void {
    const tierSectionsHtml = TIER_ORDER.map((tier) => {
      const tierMods = this.modules.filter((m) => m.tier === tier);
      if (tierMods.length === 0) return '';
      const heading = tierMods[0]?.tierLabel || DEFAULT_TIER_LABELS[tier];
      const pillsHtml = tierMods
        .map((m) => {
          const isActive = m.id === this.selectedModuleId;
          const hasPassed = this.passedModules.has(m.id);
          return `
            <button
              class="mod-tier-pill ${isActive ? 'active' : ''} ${hasPassed ? 'tested' : ''}"
              data-mod-pick="${escapeHtml(m.id)}"
              title="${escapeHtml(m.cmakeTarget)} — ${escapeHtml(m.summary)}"
            >
              <span class="mod-pill-dot" style="background:${escapeHtml(m.color)}"></span>
              <span class="mod-pill-text">
                <span class="mod-pill-name">${escapeHtml(m.displayName)}</span>
                <span class="mod-pill-target">${escapeHtml(m.cmakeTarget)}</span>
              </span>
              <span class="mod-pill-check" data-mod-check="${escapeHtml(m.id)}" aria-hidden="true">${hasPassed ? '✓' : ''}</span>
            </button>`;
        })
        .join('');

      return `
        <div class="mod-tier-group">
          <div class="mod-tier-header">
            <span class="mod-tier-title">${escapeHtml(heading)}</span>
            <span class="mod-tier-count">${tierMods.length}</span>
          </div>
          <div class="mod-tier-list">${pillsHtml}</div>
        </div>`;
    }).join('');

    this.overviewEl.innerHTML = `
      <header class="mod-overview-header">
        <div class="mod-overview-heading">
          <span class="mod-eyebrow">CHAPTER 3 · ARCHITECTURE</span>
          <div class="mod-overview-title-row">
            <h2 class="mod-overview-title">Composable Modules</h2>
            <span class="mod-count-pill">${this.modules.length} CMake targets</span>
          </div>
        </div>
        <button class="hud-deck-collapse" data-action="toggle-overview-collapse" title="Collapse / Expand">${this.overviewCollapsed ? '+' : '−'}</button>
      </header>
      <div class="mod-overview-body">
        <p class="mod-overview-blurb">
          <strong>vmx-deck</strong> splits into independently testable CMake libraries with strict
          <code>PUBLIC</code> / <code>PRIVATE</code> walls—zero OS, SDK, or hardware header leakage.
        </p>
        <div class="mod-overview-hint">
          Click any 3D block above the desk—or pick a target below—to pull it onto the isolated test pedestal.
        </div>
        <div class="mod-tiers-scroll">
          ${tierSectionsHtml}
        </div>
      </div>
    `;

    this.overviewEl.classList.toggle('collapsed', this.overviewCollapsed);

    this.overviewEl
      .querySelector<HTMLButtonElement>('[data-action="toggle-overview-collapse"]')
      ?.addEventListener('click', () => {
        this.overviewCollapsed = !this.overviewCollapsed;
        this.overviewEl.classList.toggle('collapsed', this.overviewCollapsed);
        const btn = this.overviewEl.querySelector<HTMLButtonElement>(
          '[data-action="toggle-overview-collapse"]',
        );
        if (btn) btn.textContent = this.overviewCollapsed ? '+' : '−';
      });

    for (const btn of this.overviewEl.querySelectorAll<HTMLButtonElement>('[data-mod-pick]')) {
      btn.addEventListener('click', () => {
        const id = btn.dataset.modPick;
        if (id) {
          this.callbacks.onSelectModule(id);
        }
      });
    }
  }

  private updateOverviewActivePills(): void {
    for (const btn of this.overviewEl.querySelectorAll<HTMLButtonElement>('[data-mod-pick]')) {
      btn.classList.toggle('active', btn.dataset.modPick === this.selectedModuleId);
    }
  }

  private updateOverviewTestedBadges(): void {
    for (const btn of this.overviewEl.querySelectorAll<HTMLButtonElement>('[data-mod-pick]')) {
      const id = btn.dataset.modPick;
      if (!id) continue;
      const passed = this.passedModules.has(id);
      btn.classList.toggle('tested', passed);
      const chk = btn.querySelector<HTMLSpanElement>('[data-mod-check]');
      if (chk) chk.textContent = passed ? '✓' : '';
    }
  }

  private renderDetail(mod: ComposableModuleSpec): void {
    const publicItemsHtml = mod.publicContract.length
      ? mod.publicContract
          .map((item) => `<li>${escapeHtml(item)}</li>`)
          .join('')
      : '<li>Self-contained leaf utility target.</li>';

    const privateItemsHtml = mod.privateHidden.length
      ? mod.privateHidden
          .map((item) => `<li>${escapeHtml(item)}</li>`)
          .join('')
      : '<li>No hidden external SDK dependencies.</li>';

    const testDoublesHtml = mod.testDoubles.length
      ? mod.testDoubles
          .map((seam) => `<span class="mod-seam-chip">${escapeHtml(seam)}</span>`)
          .join('')
      : `<span class="mod-empty-note">Pure deterministic logic — no mocks required</span>`;

    const unitSuitesHtml = mod.unitSuites
      .map(
        (suite) => `
          <button class="mod-suite-chip" data-run-suite="${escapeHtml(suite)}" title="Run ${escapeHtml(suite)} on isolated pedestal">
            <span class="mod-chip-tag">UNIT</span>
            <span>${escapeHtml(suite)}</span>
          </button>`,
      )
      .join('');

    const fuzzTargetsHtml = mod.fuzzTargets
      .map(
        (fuzz) => `
          <button class="mod-fuzz-chip" data-run-suite="${escapeHtml(fuzz)}" title="Replay libFuzzer corpus for ${escapeHtml(fuzz)}">
            <span class="mod-chip-tag">FUZZ</span>
            <span>${escapeHtml(fuzz)}</span>
          </button>`,
      )
      .join('');

    const dependsOnHtml = mod.dependsOn.length
      ? mod.dependsOn
          .map((depId) => {
            const target = this.moduleMap.get(depId);
            if (target) {
              return `
                <button class="mod-graph-pill" data-walk-mod="${escapeHtml(target.id)}" title="Inspect ${escapeHtml(target.cmakeTarget)}">
                  <span class="mod-pill-dot" style="background:${escapeHtml(target.color)}"></span>
                  <span>${escapeHtml(target.cmakeTarget)}</span>
                </button>`;
            }
            return `<span class="mod-graph-pill external">${escapeHtml(depId)}</span>`;
          })
          .join('')
      : `<span class="mod-empty-note">Zero internal dependencies (foundation leaf)</span>`;

    const callers = this.usedByMap.get(mod.id) ?? [];
    const usedByHtml = callers.length
      ? callers
          .map(
            (caller) => `
              <button class="mod-graph-pill" data-walk-mod="${escapeHtml(caller.id)}" title="Inspect ${escapeHtml(caller.cmakeTarget)}">
                <span class="mod-pill-dot" style="background:${escapeHtml(caller.color)}"></span>
                <span>${escapeHtml(caller.cmakeTarget)}</span>
              </button>`,
          )
          .join('')
      : `<span class="mod-empty-note">Top-level application / entry target</span>`;

    this.detailEl.innerHTML = `
      <header class="mod-detail-header">
        <div class="mod-detail-meta">
          <div class="mod-detail-badges">
            <span class="repo-badge repo-${escapeHtml(mod.repo)}">${escapeHtml(mod.repo)}</span>
            <span class="mod-lang-badge">${escapeHtml(mod.language)}</span>
            <span class="mod-tier-badge">${escapeHtml(mod.tierLabel || DEFAULT_TIER_LABELS[mod.tier])}</span>
          </div>
          <h2 class="mod-detail-title">${escapeHtml(mod.displayName)}</h2>
          <div class="mod-target-row">
            <span class="mod-cmake-pill" style="border-color:${escapeHtml(mod.color)}">${escapeHtml(mod.cmakeTarget)}</span>
          </div>
          <div class="mod-source-path">${escapeHtml(mod.sourcePath)}</div>
        </div>
        <button class="insp-close" data-action="close-module" title="Return module to stack (Esc)">×</button>
      </header>

      <div class="mod-detail-scroll">
        <p class="mod-detail-summary">${escapeHtml(mod.summary)}</p>

        <section class="mod-runner-card">
          <div class="mod-runner-top">
            <button class="mod-run-btn" data-action="run-module-tests">
              <span class="mod-run-icon">▶</span>
              <span>Isolate &amp; Run Unit Tests</span>
            </button>
            <button class="mod-clear-btn" data-action="clear-module-logs" title="Clear test console">Clear</button>
          </div>
          <div class="mod-test-console" data-ref="mod-test-console"></div>
        </section>

        <section class="mod-boundary-card public">
          <div class="mod-boundary-header">
            <span class="mod-boundary-title">Public API Contract</span>
            <span class="mod-boundary-pill public">CMake PUBLIC</span>
          </div>
          <ul class="mod-boundary-list">${publicItemsHtml}</ul>
        </section>

        <section class="mod-boundary-card private">
          <div class="mod-boundary-header">
            <span class="mod-boundary-title">🔒 Hidden Private Boundary</span>
            <span class="mod-boundary-pill private">CMake PRIVATE Wall</span>
          </div>
          <ul class="mod-boundary-list">${privateItemsHtml}</ul>
        </section>

        <section class="mod-section">
          <div class="mod-section-heading">Mock / Fake Test Seams</div>
          <div class="mod-chips-row">${testDoublesHtml}</div>
        </section>

        <section class="mod-section">
          <div class="mod-section-heading">Unit Test Suites &amp; LibFuzzer Targets</div>
          <div class="mod-chips-row">
            ${unitSuitesHtml}
            ${fuzzTargetsHtml}
            ${!unitSuitesHtml && !fuzzTargetsHtml ? '<span class="mod-empty-note">Verified via integration harness</span>' : ''}
          </div>
        </section>

        <section class="mod-section">
          <div class="mod-graph-grid">
            <div class="mod-graph-col">
              <div class="mod-section-heading">Depends On (${mod.dependsOn.length})</div>
              <div class="mod-chips-row">${dependsOnHtml}</div>
            </div>
            <div class="mod-graph-col">
              <div class="mod-section-heading">Used By (${callers.length})</div>
              <div class="mod-chips-row">${usedByHtml}</div>
            </div>
          </div>
        </section>
      </div>
    `;

    this.renderTestConsole(mod.id);
    this.bindDetailEvents(mod.id);
  }

  private renderTestConsole(moduleId: string): void {
    const consoleEl = this.detailEl.querySelector<HTMLDivElement>('[data-ref="mod-test-console"]');
    if (!consoleEl) return;

    const logs = this.testLogsByModule.get(moduleId) ?? [];
    if (logs.length === 0) {
      const mod = this.moduleMap.get(moduleId);
      const previewLines =
        mod && mod.sampleAssertions.length > 0
          ? mod.sampleAssertions
              .map(
                (a) =>
                  `<div class="mod-log-line muted">  ○ ${escapeHtml(a.suite)}::${escapeHtml(a.caseName)} — ${escapeHtml(a.detail)}</div>`,
              )
              .join('')
          : `<div class="mod-log-line muted">  ○ Ready to execute isolated unit harness on pedestal.</div>`;

      consoleEl.innerHTML = `
        <div class="mod-log-line info">[READY] Click "Isolate &amp; Run Unit Tests" to verify ${escapeHtml(mod?.cmakeTarget ?? moduleId)} in isolation:</div>
        ${previewLines}
      `;
      return;
    }

    consoleEl.innerHTML = logs
      .map((line) => {
        const cls = classifyLogLine(line);
        return `<div class="mod-log-line ${cls}">${escapeHtml(line)}</div>`;
      })
      .join('');
    consoleEl.scrollTop = consoleEl.scrollHeight;
  }

  private bindDetailEvents(moduleId: string): void {
    this.detailEl
      .querySelector<HTMLButtonElement>('[data-action="close-module"]')
      ?.addEventListener('click', () => {
        this.callbacks.onClose();
      });

    this.detailEl
      .querySelector<HTMLButtonElement>('[data-action="run-module-tests"]')
      ?.addEventListener('click', () => {
        this.callbacks.onRunModuleTests(moduleId);
      });

    this.detailEl
      .querySelector<HTMLButtonElement>('[data-action="clear-module-logs"]')
      ?.addEventListener('click', () => {
        this.testLogsByModule.set(moduleId, []);
        this.renderTestConsole(moduleId);
      });

    for (const btn of this.detailEl.querySelectorAll<HTMLButtonElement>('[data-run-suite]')) {
      btn.addEventListener('click', () => {
        this.callbacks.onRunModuleTests(moduleId);
      });
    }

    for (const btn of this.detailEl.querySelectorAll<HTMLButtonElement>('[data-walk-mod]')) {
      btn.addEventListener('click', () => {
        const targetId = btn.dataset.walkMod;
        if (targetId) {
          this.callbacks.onSelectModule(targetId);
        }
      });
    }
  }
}
