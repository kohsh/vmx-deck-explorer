import type { LibrarianEngine } from '../sim/librarian.ts';
import type {
  DocEntry,
  LearningTrack,
  LibrarianResponse,
  RepoId,
} from '../types.ts';

export interface LibraryCallbacks {
  onClose: () => void;
  onFlyToExhibit: (exhibitId: string) => void;
  onStartTrack: (trackId: string) => void;
  onAskLibrarian?: (question: string) => void;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const QUICK_ASK_PROMPTS = [
  'How does macOS per-app volume work?',
  'Explain the 6 MCU boards & pinouts',
  'How does Ed25519 bootloader rollback work?',
  "What are Embr's 51 modules?",
  'How does Renode emulate unmodified firmware?',
  'How does Web Mixer X25519 pairing work?',
];

export class LibraryModal {
  private readonly container: HTMLElement;
  private readonly librarian: LibrarianEngine;
  private readonly docs: DocEntry[];
  private readonly tracks: LearningTrack[];
  private readonly callbacks: LibraryCallbacks;

  private backdropEl!: HTMLDivElement;
  private openState = false;
  private activeTab: 'library' | 'tracks' = 'library';

  private selectedRepo: RepoId | 'all' = 'all';
  private selectedCategory: DocEntry['category'] | 'all' = 'all';
  private searchQuery = '';
  private expandedDocId: string | null = null;
  private currentAnswer: LibrarianResponse | null = null;

  constructor(
    container: HTMLElement,
    librarian: LibrarianEngine,
    docs: DocEntry[],
    tracks: LearningTrack[],
    callbacks: LibraryCallbacks,
  ) {
    this.container = container;
    this.librarian = librarian;
    this.docs = docs;
    this.tracks = tracks;
    this.callbacks = callbacks;

    this.renderShell();
    this.bindStaticEvents();
    this.renderDocsIndex();
  }

  private renderShell(): void {
    const repoCounts: Record<RepoId, number> = {
      'vmx-deck': 0,
      vmx: 0,
      embr: 0,
      'third-party': 0,
    };
    for (const d of this.docs) {
      repoCounts[d.repo] += 1;
    }

    const categories = this.librarian.getCategories();
    const catOptions = categories
      .map((cat: string) => `<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`)
      .join('');

    const quickChips = QUICK_ASK_PROMPTS.map(
      (q) => `<button type="button" class="lib-prompt-chip" data-quick-ask="${escapeHtml(q)}">${escapeHtml(q)}</button>`,
    ).join('');

    const tracksHtml = this.tracks
      .map((track) => {
        const stopsHtml = track.stops
          .map(
            (st, idx) => `
            <div class="lib-track-stop">
              <span class="lib-track-stop-num">${idx + 1}.</span>
              <span><strong>${escapeHtml(st.exhibitId)}</strong> <span class="mono" style="color:var(--text-muted);font-size:10px">[${escapeHtml(st.worldMode)}]</span> — ${escapeHtml(st.narration)}</span>
            </div>`,
          )
          .join('');

        return `
          <article class="lib-track-card">
            <div class="lib-track-header">
              <h3 class="lib-track-title">${escapeHtml(track.title)}</h3>
              <span class="lib-track-time">~${track.estimatedMinutes} min · ${track.stops.length} stops</span>
            </div>
            <p class="lib-doc-summary">${escapeHtml(track.description)}</p>
            <div class="lib-track-stops">${stopsHtml}</div>
            <button type="button" class="lib-ask-btn" data-start-track="${escapeHtml(track.id)}">Start Guided 3D Tour</button>
          </article>`;
      })
      .join('');

    this.container.innerHTML = `
      <div class="lib-backdrop" data-ref="lib-backdrop">
        <div class="lib-modal" role="dialog" aria-modal="true" aria-label="Grand Architecture Library">
          <header class="lib-header">
            <div class="lib-title-block">
              <div class="lib-avatar">A</div>
              <div>
                <h2 class="lib-title">Grand Library — Aria, Architecture Librarian</h2>
                <div class="lib-subtitle">
                  <span><strong>${this.docs.length}</strong> indexed docs</span>
                  <span class="repo-badge repo-vmx-deck">vmx-deck ${repoCounts['vmx-deck']}</span>
                  <span class="repo-badge repo-vmx">vmx ${repoCounts.vmx}</span>
                  <span class="repo-badge repo-embr">embr ${repoCounts.embr}</span>
                  <span class="repo-badge repo-third-party">third-party ${repoCounts['third-party']}</span>
                </div>
              </div>
            </div>

            <div class="lib-tabs">
              <button type="button" class="lib-tab-btn active" data-lib-tab="library">Ask Aria &amp; Doc Index</button>
              <button type="button" class="lib-tab-btn" data-lib-tab="tracks">Guided Learning Tracks (${this.tracks.length})</button>
              <button type="button" class="insp-close" data-action="close-library" title="Close Library (Esc)">×</button>
            </div>
          </header>

          <div class="lib-body">
            <div class="lib-split" data-ref="tab-library">
              <section class="lib-aria-col" aria-label="Ask Librarian Aria">
                <div class="lib-aria-greeting">
                  <strong>Aria:</strong> Welcome to the Grand Library. Ask me anything across <code>vmx-deck</code>, <code>vmx</code>, and <code>embr</code> — from CoreAudio ProcessTap internals and COBS framing to Ed25519 rollback slots and Renode twins.
                </div>

                <form class="lib-ask-form" data-ref="ask-form">
                  <input class="lib-input" type="text" data-ref="ask-input" placeholder="Ask Aria an architecture question…" />
                  <button type="submit" class="lib-ask-btn">Ask</button>
                </form>

                <div class="lib-chips-wrap">
                  ${quickChips}
                </div>

                <div data-ref="aria-answer-slot"></div>
              </section>

              <section class="lib-index-col" aria-label="Searchable Documentation Index">
                <div class="lib-filters">
                  <div class="lib-filter-row">
                    <div class="lib-repo-pills">
                      <button type="button" class="lib-repo-filter active" data-repo-filter="all">All</button>
                      <button type="button" class="lib-repo-filter" data-repo-filter="vmx-deck">vmx-deck</button>
                      <button type="button" class="lib-repo-filter" data-repo-filter="vmx">vmx</button>
                      <button type="button" class="lib-repo-filter" data-repo-filter="embr">embr</button>
                      <button type="button" class="lib-repo-filter" data-repo-filter="third-party">third-party</button>
                    </div>
                  </div>

                  <div class="lib-filter-row">
                    <input class="lib-input" type="search" data-ref="doc-search" placeholder="Filter docs by keyword, file path, or tag…" />
                    <select class="lib-cat-select" data-ref="doc-category" aria-label="Filter by Category">
                      <option value="all">All Categories</option>
                      ${catOptions}
                    </select>
                  </div>
                </div>

                <div class="lib-answer-subhead" data-ref="doc-count"></div>
                <div class="lib-docs-list" data-ref="docs-list"></div>
              </section>
            </div>

            <div class="lib-tracks-view" data-ref="tab-tracks" style="display:none">
              ${tracksHtml}
            </div>
          </div>
        </div>
      </div>
    `;

    this.backdropEl = this.container.querySelector<HTMLDivElement>('[data-ref="lib-backdrop"]')!;
  }

  private bindStaticEvents(): void {
    // Backdrop click closes modal
    this.backdropEl.addEventListener('click', (ev) => {
      if (ev.target === this.backdropEl) {
        this.callbacks.onClose();
      }
    });

    this.container.querySelector('[data-action="close-library"]')?.addEventListener('click', () => {
      this.callbacks.onClose();
    });

    // Tab switching
    for (const btn of this.container.querySelectorAll<HTMLButtonElement>('[data-lib-tab]')) {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.libTab as 'library' | 'tracks' | undefined;
        if (tab) this.setTab(tab);
      });
    }

    // Ask Aria form
    const askForm = this.container.querySelector<HTMLFormElement>('[data-ref="ask-form"]');
    const askInput = this.container.querySelector<HTMLInputElement>('[data-ref="ask-input"]');
    askForm?.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const q = askInput?.value.trim() ?? '';
      if (q) this.askAria(q);
    });

    // Quick-ask chips
    for (const chip of this.container.querySelectorAll<HTMLButtonElement>('[data-quick-ask]')) {
      chip.addEventListener('click', () => {
        const q = chip.dataset.quickAsk;
        if (q) {
          if (askInput) askInput.value = q;
          this.askAria(q);
        }
      });
    }

    // Repo filters
    for (const btn of this.container.querySelectorAll<HTMLButtonElement>('[data-repo-filter]')) {
      btn.addEventListener('click', () => {
        const repo = btn.dataset.repoFilter as RepoId | 'all' | undefined;
        if (!repo) return;
        this.selectedRepo = repo;
        for (const b of this.container.querySelectorAll<HTMLButtonElement>('[data-repo-filter]')) {
          b.classList.toggle('active', b.dataset.repoFilter === repo);
        }
        this.renderDocsIndex();
      });
    }

    // Category filter
    const catSelect = this.container.querySelector<HTMLSelectElement>('[data-ref="doc-category"]');
    catSelect?.addEventListener('change', () => {
      this.selectedCategory = catSelect.value as DocEntry['category'] | 'all';
      this.renderDocsIndex();
    });

    // Keyword search
    const docSearch = this.container.querySelector<HTMLInputElement>('[data-ref="doc-search"]');
    docSearch?.addEventListener('input', () => {
      this.searchQuery = docSearch.value.trim();
      this.renderDocsIndex();
    });

    // Start Guided Track buttons
    for (const btn of this.container.querySelectorAll<HTMLButtonElement>('[data-start-track]')) {
      btn.addEventListener('click', () => {
        const trackId = btn.dataset.startTrack;
        if (trackId) {
          this.close();
          this.callbacks.onStartTrack(trackId);
        }
      });
    }
  }

  private setTab(tab: 'library' | 'tracks'): void {
    this.activeTab = tab;
    for (const btn of this.container.querySelectorAll<HTMLButtonElement>('[data-lib-tab]')) {
      btn.classList.toggle('active', btn.dataset.libTab === tab);
    }
    const libPane = this.container.querySelector<HTMLElement>('[data-ref="tab-library"]');
    const tracksPane = this.container.querySelector<HTMLElement>('[data-ref="tab-tracks"]');
    if (libPane) libPane.style.display = tab === 'library' ? 'grid' : 'none';
    if (tracksPane) tracksPane.style.display = tab === 'tracks' ? 'grid' : 'none';
  }

  private askAria(question: string): void {
    this.currentAnswer = this.librarian.ask(question);
    this.renderAriaAnswer();
    this.callbacks.onAskLibrarian?.(question);
  }

  private renderAriaAnswer(): void {
    const slot = this.container.querySelector<HTMLDivElement>('[data-ref="aria-answer-slot"]');
    if (!slot || !this.currentAnswer) return;

    const res = this.currentAnswer;
    const docsHtml = res.matchedDocs.length
      ? `
        <div>
          <div class="lib-answer-subhead">Matched Docs (${res.matchedDocs.length})</div>
          <div class="insp-link-list" style="margin-top:5px">
            ${res.matchedDocs
              .slice(0, 5)
              .map(
                (doc) => `
                <button type="button" class="insp-pill-link doc-link" data-focus-doc="${escapeHtml(doc.id)}">
                  <span class="repo-badge repo-${escapeHtml(doc.repo)}">${escapeHtml(doc.repo)}</span>
                  <span>${escapeHtml(doc.title)}</span>
                </button>`,
              )
              .join('')}
          </div>
        </div>`
      : '';

    const exhibitsHtml = res.matchedExhibits.length
      ? `
        <div>
          <div class="lib-answer-subhead">Related 3D Exhibits</div>
          <div class="insp-link-list" style="margin-top:5px">
            ${res.matchedExhibits
              .slice(0, 4)
              .map(
                (ex) => `
                <button type="button" class="insp-pill-link" data-lib-fly="${escapeHtml(ex.id)}">
                  <span class="hud-zone-dot" style="background:${escapeHtml(ex.color)}"></span>
                  <span>Fly to ${escapeHtml(ex.title)}</span>
                </button>`,
              )
              .join('')}
          </div>
        </div>`
      : '';

    const followUpsHtml = res.suggestedQuestions.length
      ? `
        <div>
          <div class="lib-answer-subhead">Follow-Up Questions</div>
          <div class="lib-chips-wrap" style="margin-top:5px">
            ${res.suggestedQuestions
              .slice(0, 4)
              .map(
                (q) =>
                  `<button type="button" class="lib-prompt-chip" data-followup-q="${escapeHtml(q)}">${escapeHtml(q)}</button>`,
              )
              .join('')}
          </div>
        </div>`
      : '';

    slot.innerHTML = `
      <div class="lib-answer-card">
        <div class="lib-answer-text">${escapeHtml(res.answer)}</div>
        ${docsHtml}
        ${exhibitsHtml}
        ${followUpsHtml}
      </div>
    `;

    for (const btn of slot.querySelectorAll<HTMLButtonElement>('[data-focus-doc]')) {
      btn.addEventListener('click', () => {
        const docId = btn.dataset.focusDoc;
        if (docId) this.focusDocInIndex(docId);
      });
    }

    for (const btn of slot.querySelectorAll<HTMLButtonElement>('[data-lib-fly]')) {
      btn.addEventListener('click', () => {
        const exhibitId = btn.dataset.libFly;
        if (exhibitId) {
          this.close();
          this.callbacks.onFlyToExhibit(exhibitId);
        }
      });
    }

    for (const btn of slot.querySelectorAll<HTMLButtonElement>('[data-followup-q]')) {
      btn.addEventListener('click', () => {
        const q = btn.dataset.followupQ;
        if (q) {
          const askInput = this.container.querySelector<HTMLInputElement>('[data-ref="ask-input"]');
          if (askInput) askInput.value = q;
          this.askAria(q);
        }
      });
    }
  }

  private renderDocsIndex(): void {
    const repoArg = this.selectedRepo === 'all' ? undefined : this.selectedRepo;
    const catArg = this.selectedCategory === 'all' ? undefined : this.selectedCategory;
    const results = this.librarian.searchDocs(this.searchQuery, repoArg, catArg);

    const countEl = this.container.querySelector<HTMLDivElement>('[data-ref="doc-count"]');
    if (countEl) {
      countEl.textContent = `Showing ${results.length} of ${this.docs.length} documentation entries`;
    }

    const listEl = this.container.querySelector<HTMLDivElement>('[data-ref="docs-list"]');
    if (!listEl) return;

    if (results.length === 0) {
      listEl.innerHTML = `<div class="lib-doc-card"><p class="lib-doc-summary">No documentation entries match your current filter. Try clearing the search box or switching repo filters.</p></div>`;
      return;
    }

    listEl.innerHTML = results
      .map((doc: DocEntry) => {
        const isExpanded = this.expandedDocId === doc.id;
        const highlightsHtml = doc.highlights.length
          ? `<ul class="insp-bullets">${doc.highlights.map((h: string) => `<li>${escapeHtml(h)}</li>`).join('')}</ul>`
          : '';
        const tagsHtml = doc.tags.length
          ? `<div class="lib-doc-tags">${doc.tags.map((t: string) => `<span class="lib-doc-tag">#${escapeHtml(t)}</span>`).join('')}</div>`
          : '';
        const teleportHtml = doc.relatedExhibitId
          ? `<div><button type="button" class="insp-pill-link" data-doc-teleport="${escapeHtml(doc.relatedExhibitId)}">Teleport to Exhibit →</button></div>`
          : '';

        return `
          <article class="lib-doc-card ${isExpanded ? 'expanded' : ''}" data-doc-card="${escapeHtml(doc.id)}">
            <div class="lib-doc-top" data-toggle-doc="${escapeHtml(doc.id)}">
              <div>
                <div class="lib-doc-title">${escapeHtml(doc.title)}</div>
                <div class="lib-doc-path">${escapeHtml(doc.filePath)}</div>
              </div>
              <div class="lib-doc-badges">
                <span class="lib-cat-badge">${escapeHtml(doc.category)}</span>
                <span class="repo-badge repo-${escapeHtml(doc.repo)}">${escapeHtml(doc.repo)}</span>
              </div>
            </div>
            <p class="lib-doc-summary">${escapeHtml(doc.summary)}</p>
            <div class="lib-doc-details">
              ${highlightsHtml}
              ${tagsHtml}
              ${teleportHtml}
            </div>
          </article>`;
      })
      .join('');

    for (const toggle of listEl.querySelectorAll<HTMLElement>('[data-toggle-doc]')) {
      toggle.addEventListener('click', () => {
        const id = toggle.dataset.toggleDoc;
        if (!id) return;
        this.expandedDocId = this.expandedDocId === id ? null : id;
        this.renderDocsIndex();
      });
    }

    for (const btn of listEl.querySelectorAll<HTMLButtonElement>('[data-doc-teleport]')) {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const exhibitId = btn.dataset.docTeleport;
        if (exhibitId) {
          this.close();
          this.callbacks.onFlyToExhibit(exhibitId);
        }
      });
    }
  }

  private focusDocInIndex(docId: string): void {
    this.setTab('library');
    this.selectedRepo = 'all';
    this.selectedCategory = 'all';
    this.searchQuery = '';
    this.expandedDocId = docId;

    // Reset filter UI controls
    for (const b of this.container.querySelectorAll<HTMLButtonElement>('[data-repo-filter]')) {
      b.classList.toggle('active', b.dataset.repoFilter === 'all');
    }
    const catSelect = this.container.querySelector<HTMLSelectElement>('[data-ref="doc-category"]');
    if (catSelect) catSelect.value = 'all';
    const docSearch = this.container.querySelector<HTMLInputElement>('[data-ref="doc-search"]');
    if (docSearch) docSearch.value = '';

    this.renderDocsIndex();

    const card = this.container.querySelector<HTMLElement>(`[data-doc-card="${CSS.escape(docId)}"]`);
    card?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  public open(initialDocId?: string): void {
    this.openState = true;
    this.backdropEl.classList.add('open');

    if (initialDocId) {
      this.focusDocInIndex(initialDocId);
    } else if (this.activeTab === 'library') {
      this.renderDocsIndex();
    }
  }

  public close(): void {
    this.openState = false;
    this.backdropEl.classList.remove('open');
  }

  public isOpen(): boolean {
    return this.openState;
  }
}
