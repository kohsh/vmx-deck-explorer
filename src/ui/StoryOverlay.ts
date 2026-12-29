import {
  ACHIEVEMENT_CATEGORIES,
  ACHIEVEMENTS,
  type AchievementCategory,
  type AchievementDef,
} from '../data/achievements.ts';
import type { StoryMission } from '../data/storyCampaign.ts';
import type { AchievementSnapshot } from '../sim/achievementEngine.ts';
import type { StorySnapshot } from '../sim/storyEngine.ts';

export interface StoryOverlayCallbacks {
  onStartCampaign: () => void;
  onRestartCampaign: () => void;
  onEnterSandbox: () => void;
  onReturnToStory: () => void;
  onAdvanceBeat: () => void;
  onPrevBeat: () => void;
  onAnswerQuiz: (optionIndex: number) => void;
  onNextMission: () => void;
  onJumpToMission: (index: number) => void;
  onFlyToWaypoint: () => void;
  onOpenLibrary: () => void;
  onResetAll?: () => void;
}

type ModalTab = 'missions' | 'achievements';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function actToRoman(actNumber: number): string {
  const map = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
  return map[actNumber - 1] ?? String(actNumber);
}

function formatDistanceLabel(distanceMeters: number | undefined): {
  text: string;
  atTarget: boolean;
  visible: boolean;
} {
  if (distanceMeters === undefined || !Number.isFinite(distanceMeters)) {
    return { text: '', atTarget: false, visible: false };
  }
  if (distanceMeters < 2.5) {
    return { text: 'At Waypoint', atTarget: true, visible: true };
  }
  return { text: `${Math.round(distanceMeters)}m away`, atTarget: false, visible: true };
}

interface ActGroup {
  actNumber: number;
  actTitle: string;
  items: { mission: StoryMission; index: number }[];
}

function groupMissionsByAct(missions: StoryMission[]): ActGroup[] {
  const groups: ActGroup[] = [];
  const byAct = new Map<number, ActGroup>();

  for (let i = 0; i < missions.length; i++) {
    const mission = missions[i];
    let group = byAct.get(mission.actNumber);
    if (!group) {
      group = {
        actNumber: mission.actNumber,
        actTitle: mission.actTitle,
        items: [],
      };
      byAct.set(mission.actNumber, group);
      groups.push(group);
    }
    group.items.push({ mission, index: i });
  }
  return groups;
}

interface AchievementGroup {
  category: AchievementCategory;
  items: AchievementDef[];
}

function groupAchievementsByCategory(
  achievements: AchievementDef[],
): AchievementGroup[] {
  const byCategory = new Map<AchievementCategory, AchievementDef[]>();
  for (const cat of ACHIEVEMENT_CATEGORIES) {
    byCategory.set(cat, []);
  }
  for (const ach of achievements) {
    const list = byCategory.get(ach.category);
    if (list) {
      list.push(ach);
    } else {
      byCategory.set(ach.category, [ach]);
    }
  }
  const groups: AchievementGroup[] = [];
  for (const [category, items] of byCategory.entries()) {
    if (items.length > 0) {
      groups.push({ category, items });
    }
  }
  return groups;
}

export class StoryOverlay {
  private readonly container: HTMLElement;
  private readonly uiLayer: HTMLElement;
  private readonly toastLayer: HTMLElement;
  private readonly missions: StoryMission[];
  private readonly actGroups: ActGroup[];
  private readonly achievements: AchievementDef[];
  private readonly achievementGroups: AchievementGroup[];
  private readonly callbacks: StoryOverlayCallbacks;

  private missionLogOpen = false;
  private modalTab: ModalTab = 'missions';
  private dialogueCollapsed = false;
  private trackerCollapsed =
    typeof window !== 'undefined' &&
    (window.innerWidth <= 768 || window.innerHeight <= 480);
  private lastSig = '';
  private lastDistanceText = '';
  private lastDistanceAtTarget = false;
  private lastSnapshot: StorySnapshot | null = null;
  private lastDistanceMeters: number | undefined = undefined;
  private distanceEl: HTMLElement | null = null;
  private achievementSnap: AchievementSnapshot;

  private readonly toastQueue: AchievementDef[] = [];
  private toastActive = false;
  private toastHideTimer: number | null = null;
  private toastRemoveTimer: number | null = null;

  constructor(
    container: HTMLElement,
    missions: StoryMission[],
    callbacks: StoryOverlayCallbacks,
    achievements: AchievementDef[] = ACHIEVEMENTS,
  ) {
    this.container = container;
    this.missions = missions;
    this.actGroups = groupMissionsByAct(missions);
    this.achievements = achievements;
    this.achievementGroups = groupAchievementsByCategory(achievements);
    this.callbacks = callbacks;
    this.achievementSnap = {
      unlockedIds: [],
      totalCount: achievements.length,
      unlockedCount: 0,
      recentUnlock: null,
    };

    this.container.innerHTML = '';
    this.uiLayer = document.createElement('div');
    this.uiLayer.className = 'story-ui-layer';
    this.toastLayer = document.createElement('div');
    this.toastLayer.className = 'story-toast-layer';
    this.container.appendChild(this.uiLayer);
    this.container.appendChild(this.toastLayer);

    this.container.addEventListener('click', this.handleClick);
  }

  public render(snap: StorySnapshot, distanceMeters?: number): void {
    this.lastSnapshot = snap;
    this.lastDistanceMeters = distanceMeters;

    const sig = [
      snap.mode,
      snap.missionIndex,
      snap.beatIndex,
      snap.completedObjectives.join(','),
      snap.completedMissions.length,
      snap.completedMissions.join(','),
      snap.quizSelected === null ? 'null' : String(snap.quizSelected),
      snap.quizCorrect ? '1' : '0',
      snap.missionComplete ? '1' : '0',
      snap.allMissionsComplete ? '1' : '0',
      this.missionLogOpen ? '1' : '0',
      this.modalTab,
      this.dialogueCollapsed ? '1' : '0',
      this.trackerCollapsed ? '1' : '0',
      this.achievementSnap.unlockedCount,
      this.achievementSnap.unlockedIds.join(','),
    ].join('|');

    if (sig !== this.lastSig) {
      this.lastSig = sig;
      this.rebuildDom(snap, distanceMeters);
      return;
    }

    // Fast path: only update the live distance badge in-place
    this.updateDistanceInPlace(distanceMeters);
  }

  public updateAchievements(achSnap: AchievementSnapshot): void {
    this.achievementSnap = achSnap;
    if (this.lastSnapshot) {
      this.render(this.lastSnapshot, this.lastDistanceMeters);
    }
  }

  public showAchievementToast(ach: AchievementDef): void {
    this.toastQueue.push(ach);
    this.pumpToastQueue();
  }

  public toggleMissionLog(): void {
    if (this.missionLogOpen) {
      this.missionLogOpen = false;
    } else {
      this.modalTab = 'missions';
      this.missionLogOpen = true;
    }
    if (this.lastSnapshot) {
      this.render(this.lastSnapshot, this.lastDistanceMeters);
    }
  }

  public openAchievementsModal(): void {
    this.modalTab = 'achievements';
    this.missionLogOpen = true;
    if (this.lastSnapshot) {
      this.render(this.lastSnapshot, this.lastDistanceMeters);
    }
  }

  public isMissionLogOpen(): boolean {
    return this.missionLogOpen;
  }

  public closeMissionLog(): void {
    if (!this.missionLogOpen) return;
    this.missionLogOpen = false;
    if (this.lastSnapshot) {
      this.render(this.lastSnapshot, this.lastDistanceMeters);
    }
  }

  private pumpToastQueue(): void {
    if (this.toastActive) return;
    const nextAch = this.toastQueue.shift();
    if (!nextAch) return;

    this.toastActive = true;
    if (this.toastHideTimer !== null) {
      window.clearTimeout(this.toastHideTimer);
      this.toastHideTimer = null;
    }
    if (this.toastRemoveTimer !== null) {
      window.clearTimeout(this.toastRemoveTimer);
      this.toastRemoveTimer = null;
    }

    this.toastLayer.innerHTML = `
      <button
        type="button"
        class="story-ach-toast"
        data-story-action="open-achievements"
        aria-live="polite"
        title="Click to inspect all achievements"
      >
        <div class="story-ach-toast-icon" aria-hidden="true">${escapeHtml(nextAch.icon)}</div>
        <div class="story-ach-toast-body">
          <div class="story-ach-toast-eyebrow">
            <span>🏆 ACHIEVEMENT UNLOCKED</span>
            <span class="story-ach-toast-cat">${escapeHtml(nextAch.category)}</span>
          </div>
          <div class="story-ach-toast-title">${escapeHtml(nextAch.title)}</div>
          <div class="story-ach-toast-desc">${escapeHtml(nextAch.description)}</div>
        </div>
        <div class="story-ach-toast-bar" aria-hidden="true"></div>
      </button>
    `;

    this.toastHideTimer = window.setTimeout(() => {
      const toastEl = this.toastLayer.querySelector<HTMLElement>('.story-ach-toast');
      if (toastEl) {
        toastEl.classList.add('leaving');
      }
      this.toastRemoveTimer = window.setTimeout(() => {
        this.toastLayer.innerHTML = '';
        this.toastActive = false;
        this.toastHideTimer = null;
        this.toastRemoveTimer = null;
        this.pumpToastQueue();
      }, 320);
    }, 4200);
  }

  private readonly handleClick = (event: MouseEvent): void => {
    const rawTarget = event.target as HTMLElement | null;
    if (!rawTarget) return;

    // Backdrop click closes Mission Log modal
    if (rawTarget.dataset.storyBackdrop === 'mission-log') {
      this.closeMissionLog();
      return;
    }

    const tabBtn = rawTarget.closest<HTMLElement>('[data-story-tab]');
    if (tabBtn) {
      const nextTab = tabBtn.dataset.storyTab;
      if (nextTab === 'missions' || nextTab === 'achievements') {
        this.modalTab = nextTab;
        if (this.lastSnapshot) {
          this.render(this.lastSnapshot, this.lastDistanceMeters);
        }
      }
      return;
    }

    const quizBtn = rawTarget.closest<HTMLElement>('[data-quiz-option]');
    if (quizBtn) {
      const optionIndex = Number(quizBtn.dataset.quizOption);
      if (!Number.isNaN(optionIndex)) {
        this.callbacks.onAnswerQuiz(optionIndex);
      }
      return;
    }

    const jumpBtn = rawTarget.closest<HTMLElement>('[data-jump-mission]');
    if (jumpBtn) {
      const index = Number(jumpBtn.dataset.jumpMission);
      if (!Number.isNaN(index)) {
        this.missionLogOpen = false;
        if (typeof window !== 'undefined' && (window.innerWidth <= 768 || window.innerHeight <= 480)) {
          this.trackerCollapsed = true;
        }
        this.callbacks.onJumpToMission(index);
      }
      return;
    }

    const actionEl = rawTarget.closest<HTMLElement>('[data-story-action]');
    if (!actionEl) return;

    switch (actionEl.dataset.storyAction) {
      case 'start-campaign':
        this.callbacks.onStartCampaign();
        break;
      case 'restart-campaign':
        this.missionLogOpen = false;
        this.callbacks.onRestartCampaign();
        break;
      case 'reset-all':
        this.missionLogOpen = false;
        this.callbacks.onResetAll?.();
        break;
      case 'enter-sandbox':
        this.missionLogOpen = false;
        this.callbacks.onEnterSandbox();
        break;
      case 'return-to-story':
        this.missionLogOpen = false;
        this.callbacks.onReturnToStory();
        break;
      case 'prev-beat':
        this.callbacks.onPrevBeat();
        break;
      case 'next-beat':
        this.callbacks.onAdvanceBeat();
        break;
      case 'next-mission':
        this.callbacks.onNextMission();
        break;
      case 'fly-to-waypoint':
        this.callbacks.onFlyToWaypoint();
        break;
      case 'open-library':
        this.missionLogOpen = false;
        this.callbacks.onOpenLibrary();
        break;
      case 'toggle-mission-log':
        this.toggleMissionLog();
        break;
      case 'open-achievements':
        this.openAchievementsModal();
        break;
      case 'close-mission-log':
        this.closeMissionLog();
        break;
      case 'toggle-dialogue':
        this.dialogueCollapsed = !this.dialogueCollapsed;
        if (this.lastSnapshot) {
          this.render(this.lastSnapshot, this.lastDistanceMeters);
        }
        break;
      case 'toggle-tracker':
        this.trackerCollapsed = !this.trackerCollapsed;
        if (this.lastSnapshot) {
          this.render(this.lastSnapshot, this.lastDistanceMeters);
        }
        break;
      default:
        break;
    }
  };

  private rebuildDom(snap: StorySnapshot, distanceMeters?: number): void {
    const parts: string[] = [];

    if (snap.mode === 'title') {
      parts.push(this.renderTitleScreen());
    } else if (snap.mode === 'story' && snap.allMissionsComplete) {
      parts.push(this.renderGraduationModal(snap));
    } else if (snap.mode === 'story') {
      parts.push(this.renderMissionTracker(snap, distanceMeters));
      parts.push(this.renderDialogueCard(snap));
    } else if (snap.mode === 'sandbox') {
      parts.push(this.renderSandboxPill(snap));
    }

    if (this.missionLogOpen) {
      parts.push(this.renderMissionLogModal(snap));
    }

    this.uiLayer.innerHTML = parts.join('');
    this.distanceEl = this.uiLayer.querySelector<HTMLElement>('[data-story-distance]');

    const distInfo = formatDistanceLabel(distanceMeters);
    this.lastDistanceText = distInfo.text;
    this.lastDistanceAtTarget = distInfo.atTarget;
  }

  private updateDistanceInPlace(distanceMeters?: number): void {
    if (!this.distanceEl) return;
    const info = formatDistanceLabel(distanceMeters);
    if (!info.visible) {
      if (!this.distanceEl.hidden) {
        this.distanceEl.hidden = true;
      }
      return;
    }
    if (this.distanceEl.hidden) {
      this.distanceEl.hidden = false;
    }
    if (info.text !== this.lastDistanceText) {
      this.distanceEl.textContent = info.text;
      this.lastDistanceText = info.text;
    }
    if (info.atTarget !== this.lastDistanceAtTarget) {
      this.distanceEl.classList.toggle('at-target', info.atTarget);
      this.lastDistanceAtTarget = info.atTarget;
    }
  }

  private renderTrophyPill(): string {
    const unlocked = this.achievementSnap.unlockedCount;
    const total = this.achievementSnap.totalCount || this.achievements.length;
    return `
      <button
        type="button"
        class="story-trophy-pill ${unlocked > 0 ? 'has-unlocks' : ''}"
        data-story-action="open-achievements"
        title="Open Achievements (${unlocked} / ${total})"
      >
        <span class="story-trophy-icon" aria-hidden="true">🏆</span>
        <span class="mono">${unlocked} / ${total}</span>
      </button>
    `;
  }

  private renderTitleScreen(): string {
    const hasProgress =
      this.achievementSnap.unlockedCount > 0 ||
      (this.lastSnapshot?.completedMissions.length ?? 0) > 0;
    const resetTitleBtn = hasProgress
      ? `<button type="button" class="story-btn story-btn-subtle" data-story-action="reset-all" title="Clear all saved missions and achievements">
           ↺ Start Fresh (${this.achievementSnap.unlockedCount} 🏆)
         </button>`
      : '';
    return `
      <div class="story-title-backdrop" role="dialog" aria-modal="true" aria-label="VMX Deck Day One Onboarding">
        <div class="story-title-card">
          <div class="story-title-badge">
            <span class="story-pulse-dot" aria-hidden="true"></span>
            <span>INTERACTIVE 3D ONBOARDING · 5 ACTS · 12 MISSIONS · ~20 MIN</span>
          </div>

          <h1 class="story-title-heading">VMX DECK: DAY ONE</h1>

          <p class="story-title-subtitle">
            Walk into a live studio desk and peel back the entire
            <code>vmx-deck</code>, <code>vmx</code>, and <code>embr</code>
            ecosystem from top to bottom—desktop apps, USB protocols, OS audio engines,
            composable modules, 6 MCUs, Ed25519 bootloaders, and Renode digital twins.
          </p>

          <div class="story-title-actions">
            <button type="button" class="story-btn story-btn-primary" data-story-action="start-campaign">
              <span class="story-play-icon" aria-hidden="true">▶</span>
              <span>Start Onboarding Story (~20 min)</span>
            </button>
            <button type="button" class="story-btn story-btn-glass" data-story-action="enter-sandbox">
              Explore Freely (Sandbox)
            </button>
            ${resetTitleBtn}
          </div>

          <div class="story-title-legend story-title-legend-desktop">
            <span><span class="kbd-chip">WASD</span> Move</span>
            <span class="story-legend-sep">·</span>
            <span>Click Scene / <span class="kbd-chip">F</span> for FPS Mouse Look</span>
            <span class="story-legend-sep">·</span>
            <span><span class="kbd-chip">Esc</span> Release Cursor</span>
            <span class="story-legend-sep">·</span>
            <span><span class="kbd-chip">J</span> Mission Log &amp; Achievements</span>
          </div>

          <div class="story-title-legend story-title-legend-mobile" aria-label="Touch controls">
            <span>Drag to Look</span>
            <span class="story-legend-sep">·</span>
            <span>Pinch to Zoom</span>
            <span class="story-legend-sep">·</span>
            <span>Tap to Interact</span>
          </div>
        </div>
      </div>
    `;
  }

  private renderSandboxPill(snap: StorySnapshot): string {
    const done = snap.completedMissions.length;
    const total = snap.totalMissions || this.missions.length;
    return `
      <div class="story-sandbox-bar">
        <span class="story-sandbox-dot" aria-hidden="true"></span>
        <span class="story-sandbox-label">Sandbox Mode</span>
        <button type="button" class="story-mini-btn story-mini-accent" data-story-action="return-to-story">
          Resume Story (${done}/${total})
        </button>
        ${this.renderTrophyPill()}
        <button type="button" class="story-mini-btn" data-story-action="toggle-mission-log" title="Open Mission Roadmap (J)">
          <span class="kbd-chip">J</span> Map
        </button>
      </div>
    `;
  }

  private renderMissionTracker(snap: StorySnapshot, distanceMeters?: number): string {
    const mission = snap.mission ?? this.missions[snap.missionIndex];
    if (!mission) return '';

    const completedObjSet = new Set(snap.completedObjectives);
    const totalMissions = snap.totalMissions || this.missions.length || 12;
    const completedCount = snap.completedMissions.length;
    const progressPct = Math.min(100, Math.round((completedCount / totalMissions) * 100));
    const distInfo = formatDistanceLabel(distanceMeters);
    const doneObjCount = mission.objectives.filter((obj) => completedObjSet.has(obj.id)).length;

    if (this.trackerCollapsed) {
      return `
        <aside class="story-tracker story-tracker-collapsed" aria-label="Active Mission Tracker">
          <button
            type="button"
            class="story-tracker-pill-toggle"
            data-story-action="toggle-tracker"
            aria-expanded="false"
            title="Expand mission objectives"
          >
            <span class="story-tracker-pill-code mono">M${mission.number}/${totalMissions}</span>
            <span class="story-tracker-pill-sep" aria-hidden="true">·</span>
            <span class="story-tracker-pill-title">${escapeHtml(mission.title)}</span>
            <span class="story-tracker-pill-count mono">${doneObjCount}/${mission.objectives.length}</span>
            <span class="story-tracker-pill-caret" aria-hidden="true">▾</span>
          </button>
          <div class="story-tracker-pill-right">
            <button
              type="button"
              class="story-mini-btn"
              data-story-action="toggle-mission-log"
              title="Open Mission Roadmap & Achievements (J)"
            >Map</button>
            <button
              type="button"
              class="story-mini-btn story-mini-accent"
              data-story-action="fly-to-waypoint"
              title="Smoothly guide camera to active waypoint"
            >Guide</button>
          </div>
        </aside>
      `;
    }

    const objectivesHtml = mission.objectives
      .map((obj) => {
        const done = completedObjSet.has(obj.id);
        return `
          <li class="story-obj-item ${done ? 'done' : ''}">
            <span class="story-obj-check" aria-hidden="true">${done ? '✓' : ''}</span>
            <div class="story-obj-copy">
              <div class="story-obj-label">${escapeHtml(obj.label)}</div>
              <div class="story-obj-hint">${escapeHtml(obj.hint)}</div>
            </div>
          </li>
        `;
      })
      .join('');

    return `
      <aside class="story-tracker" aria-label="Active Mission Tracker">
        <div class="story-tracker-top">
          <span class="story-tracker-eyebrow">
            ACT ${escapeHtml(actToRoman(mission.actNumber))} · MISSION ${mission.number}/${totalMissions}
          </span>
          <div class="story-tracker-top-right">
            ${this.renderTrophyPill()}
            <span
              class="story-distance-pill ${distInfo.atTarget ? 'at-target' : ''}"
              data-story-distance
              ${distInfo.visible ? '' : 'hidden'}
            >${escapeHtml(distInfo.text)}</span>
            <button
              type="button"
              class="story-collapse-btn story-tracker-collapse-btn"
              data-story-action="toggle-tracker"
              aria-expanded="true"
              aria-label="Collapse Mission Tracker"
              title="Collapse Mission Tracker"
            >▴</button>
          </div>
        </div>

        <div class="story-tracker-header">
          <h2 class="story-tracker-title">${escapeHtml(mission.title)}</h2>
          <div class="story-tracker-actions">
            <button type="button" class="story-mini-btn" data-story-action="toggle-mission-log" title="Open 5-Act Mission Map (J)">
              <span class="kbd-chip">J</span> Map
            </button>
            <button type="button" class="story-mini-btn story-mini-accent" data-story-action="fly-to-waypoint" title="Smoothly guide camera to active waypoint">
              Guide Me
            </button>
          </div>
        </div>

        <ul class="story-obj-list">
          ${objectivesHtml}
        </ul>

        <div class="story-tracker-progress">
          <div class="story-progress-meta">
            <span>Campaign Progress</span>
            <span class="mono">${completedCount} / ${totalMissions}</span>
          </div>
          <div class="story-progress-track">
            <div class="story-progress-fill" style="width:${progressPct}%"></div>
          </div>
        </div>
      </aside>
    `;
  }

  private renderDialogueCard(snap: StorySnapshot): string {
    const mission = snap.mission ?? this.missions[snap.missionIndex];
    if (!mission) return '';

    const beats = mission.briefingBeats;
    const totalBeats = Math.max(1, beats.length);
    const safeBeatIndex = Math.max(0, Math.min(snap.beatIndex, totalBeats - 1));
    const beat = beats[safeBeatIndex] ?? {
      speaker: 'Aria',
      role: 'Staff Systems Architect',
      text: mission.subtitle,
    };
    const isFirstBeat = safeBeatIndex === 0;
    const isLastBeat = safeBeatIndex >= totalBeats - 1;
    const isFinalMission = snap.missionIndex >= (snap.totalMissions || this.missions.length) - 1;

    if (this.dialogueCollapsed) {
      return `
        <section class="story-dialogue story-dialogue-collapsed" aria-label="Aria Story Guide">
          <div class="story-dialogue-strip">
            <div class="story-speaker-wrap">
              <div class="story-aria-orb" aria-hidden="true"><span>A</span></div>
              <div class="story-speaker-meta">
                <span class="story-speaker-name">${escapeHtml(beat.speaker)}</span>
                <span class="story-speaker-sep">·</span>
                <span class="story-speaker-role">${escapeHtml(mission.title)}</span>
              </div>
            </div>
            <div class="story-strip-right">
              ${snap.missionComplete ? '<span class="story-complete-chip">Mission Complete!</span>' : ''}
              <button
                type="button"
                class="story-collapse-btn"
                data-story-action="toggle-dialogue"
                aria-label="Expand Aria Dialogue"
                title="Expand Aria Dialogue"
              >+</button>
            </div>
          </div>
        </section>
      `;
    }

    const dotsHtml = beats
      .map(
        (_, i) =>
          `<span class="story-beat-dot ${i === safeBeatIndex ? 'active' : i < safeBeatIndex ? 'seen' : ''}"></span>`,
      )
      .join('');

    const calloutHtml = beat.callout
      ? `<div class="story-callout-pill"><code>${escapeHtml(beat.callout)}</code></div>`
      : '';

    const quizHtml =
      isLastBeat && mission.knowledgeCheck ? this.renderKnowledgeCheck(snap, mission) : '';

    const completeBannerHtml = snap.missionComplete
      ? `
        <div class="story-complete-banner">
          <div class="story-complete-copy">
            <div class="story-complete-title">✓ Mission Complete!</div>
            <div class="story-complete-takeaway">${escapeHtml(mission.takeaway)}</div>
          </div>
        </div>
      `
      : '';

    // Single continuous primary right-hand button:
    // - Advances through beats with "Next ›"
    // - On final beat advances to next mission ("Next Mission →" / "Finish Onboarding →")
    // - Glows emerald ("Mission Complete · Next →") when objectives are complete
    let primaryAction: 'next-beat' | 'next-mission' = 'next-beat';
    let primaryLabel = 'Next ›';
    let primaryClass = 'story-nav-btn story-nav-primary';

    if (isLastBeat) {
      primaryAction = 'next-mission';
      if (snap.missionComplete) {
        primaryLabel = isFinalMission
          ? 'Mission Complete · Finish →'
          : 'Mission Complete · Next →';
        primaryClass = 'story-nav-btn story-nav-emerald';
      } else {
        primaryLabel = isFinalMission ? 'Finish Onboarding →' : 'Next Mission →';
        primaryClass = 'story-nav-btn story-nav-primary';
      }
    }

    return `
      <section class="story-dialogue" aria-label="Aria Story Dialogue">
        <div class="story-dialogue-strip">
          <div class="story-speaker-wrap">
            <div class="story-aria-orb" aria-hidden="true"><span>A</span></div>
            <div class="story-speaker-meta">
              <span class="story-speaker-name">${escapeHtml(beat.speaker)}</span>
              <span class="story-speaker-sep">·</span>
              <span class="story-speaker-role">${escapeHtml(beat.role)}</span>
            </div>
          </div>

          <div class="story-strip-right">
            <div class="story-beat-indicator" aria-label="Dialogue step ${safeBeatIndex + 1} of ${totalBeats}">
              <div class="story-beat-dots">${dotsHtml}</div>
              <span class="story-beat-count mono">${safeBeatIndex + 1} / ${totalBeats}</span>
            </div>
            <button
              type="button"
              class="story-collapse-btn"
              data-story-action="toggle-dialogue"
              aria-label="Collapse Aria Dialogue"
              title="Collapse Aria Dialogue"
            >−</button>
          </div>
        </div>

        <div class="story-dialogue-body">
          <p class="story-dialogue-text">${escapeHtml(beat.text)}</p>
          ${calloutHtml}
          ${quizHtml}
          ${completeBannerHtml}
        </div>

        <div class="story-dialogue-footer">
          <div class="story-beat-nav">
            <button
              type="button"
              class="story-nav-btn"
              data-story-action="prev-beat"
              ${isFirstBeat ? 'disabled' : ''}
            >‹ Back</button>
            <button
              type="button"
              class="story-mini-btn"
              data-story-action="enter-sandbox"
              title="Switch to free-roam sandbox mode"
            >Sandbox</button>
          </div>

          <div class="story-footer-right">
            <button
              type="button"
              class="${primaryClass}"
              data-story-action="${primaryAction}"
            >${primaryLabel}</button>
          </div>
        </div>
      </section>
    `;
  }

  private renderKnowledgeCheck(snap: StorySnapshot, mission: StoryMission): string {
    const check = mission.knowledgeCheck;
    if (!check) return '';

    const hasAnswered = snap.quizSelected !== null;

    const optionsHtml = check.options
      .map((opt, idx) => {
        const isSelected = snap.quizSelected === idx;
        const isCorrectOption = idx === check.correctIndex;
        let stateClass = '';
        if (hasAnswered) {
          if (isSelected && isCorrectOption) {
            stateClass = 'correct';
          } else if (isSelected && !isCorrectOption) {
            stateClass = 'wrong';
          } else if (isCorrectOption && !snap.quizCorrect) {
            stateClass = 'reveal-correct';
          }
        }

        const letter = String.fromCharCode(65 + idx);
        return `
          <button
            type="button"
            class="story-quiz-option ${stateClass}"
            data-quiz-option="${idx}"
          >
            <span class="story-quiz-letter">${letter}</span>
            <span class="story-quiz-opt-text">${escapeHtml(opt)}</span>
          </button>
        `;
      })
      .join('');

    const explanationHtml = hasAnswered
      ? `
        <div class="story-quiz-feedback ${snap.quizCorrect ? 'correct' : 'hint'}">
          <strong>${snap.quizCorrect ? 'Spot on!' : 'Good try — here is the architecture detail:'}</strong>
          <span>${escapeHtml(check.explanation)}</span>
        </div>
      `
      : '';

    return `
      <div class="story-quiz-box">
        <div class="story-quiz-header">
          <span class="story-quiz-badge">QUICK ARCHITECTURE CHECK</span>
        </div>
        <div class="story-quiz-question">${escapeHtml(check.question)}</div>
        <div class="story-quiz-options">
          ${optionsHtml}
        </div>
        ${explanationHtml}
      </div>
    `;
  }

  private renderGraduationModal(snap: StorySnapshot): string {
    const totalMissions = snap.totalMissions || this.missions.length || 12;
    const elapsedText =
      snap.elapsedMinutes > 0
        ? `Completed in ~${Math.max(1, Math.round(snap.elapsedMinutes))} min`
        : 'All 5 Acts Mastered';
    const achUnlocked = this.achievementSnap.unlockedCount;
    const achTotal = this.achievementSnap.totalCount || this.achievements.length;

    const actsHtml = this.actGroups
      .map(
        (group) => `
          <div class="story-grad-act">
            <div class="story-grad-act-top">
              <span class="story-grad-act-num">ACT ${escapeHtml(actToRoman(group.actNumber))}</span>
              <span class="story-grad-check">✓ ${group.items.length}/${group.items.length}</span>
            </div>
            <div class="story-grad-act-title">${escapeHtml(group.actTitle)}</div>
          </div>
        `,
      )
      .join('');

    return `
      <div class="story-modal-backdrop" role="dialog" aria-modal="true" aria-label="VMX Deck Systems Architect Graduation">
        <div class="story-grad-card">
          <div class="story-grad-crest" aria-hidden="true">★</div>
          <div class="story-grad-eyebrow">
            ONBOARDING COMPLETE · ${totalMissions}/${totalMissions} MISSIONS · 🏆 ${achUnlocked}/${achTotal} ACHIEVEMENTS · ${escapeHtml(elapsedText)}
          </div>
          <h2 class="story-grad-title">VMX Deck Systems Architect</h2>
          <p class="story-grad-sub">
            You have traced the full stack from the sunlit studio desk through desktop apps,
            COBS + CRC16 wire framing, OS audio backends, composable CMake modules,
            6 MCU targets, Ed25519 bootloaders, and Renode digital twins.
          </p>

          <div class="story-grad-acts">
            ${actsHtml}
          </div>

          <div class="story-grad-actions">
            <button type="button" class="story-btn story-btn-primary" data-story-action="enter-sandbox">
              Enter Free-Roam Sandbox
            </button>
            <button type="button" class="story-btn story-btn-glass" data-story-action="open-achievements">
              🏆 Achievements (${achUnlocked}/${achTotal})
            </button>
            <button type="button" class="story-btn story-btn-glass" data-story-action="open-library">
              Browse Aria's Library <span class="kbd-chip">L</span>
            </button>
            <button type="button" class="story-btn story-btn-subtle" data-story-action="restart-campaign">
              Replay Campaign
            </button>
          </div>
        </div>
      </div>
    `;
  }

  private renderMissionsTabContent(snap: StorySnapshot): string {
    const completedSet = new Set(snap.completedMissions);

    const actsHtml = this.actGroups
      .map((group) => {
        const doneInAct = group.items.filter((item) => completedSet.has(item.index)).length;
        const rowsHtml = group.items
          .map(({ mission, index }) => {
            const isDone = completedSet.has(index);
            const isCurrent =
              snap.mode === 'story' &&
              snap.missionIndex === index &&
              !snap.allMissionsComplete;
            const statusClass = isCurrent ? 'current' : isDone ? 'done' : '';
            const numLabel = String(mission.number).padStart(2, '0');
            return `
              <button
                type="button"
                class="story-log-mission ${statusClass}"
                data-jump-mission="${index}"
              >
                <span class="story-log-num">${isDone ? '✓' : numLabel}</span>
                <div class="story-log-meta">
                  <div class="story-log-mtitle">${escapeHtml(mission.title)}</div>
                  <div class="story-log-msub">${escapeHtml(mission.subtitle)}</div>
                </div>
                <div class="story-log-right">
                  <span class="story-log-time">~${mission.estimatedMinutes}m</span>
                  <span class="story-log-status">
                    ${isCurrent ? 'ACTIVE' : isDone ? 'DONE' : 'JUMP →'}
                  </span>
                </div>
              </button>
            `;
          })
          .join('');

        return `
          <div class="story-log-act">
            <div class="story-log-act-head">
              <div class="story-log-act-label">
                <span class="story-log-act-roman">ACT ${escapeHtml(actToRoman(group.actNumber))}</span>
                <span class="story-log-act-title">${escapeHtml(group.actTitle)}</span>
              </div>
              <span class="story-log-act-count mono">${doneInAct}/${group.items.length}</span>
            </div>
            <div class="story-log-missions">
              ${rowsHtml}
            </div>
          </div>
        `;
      })
      .join('');

    return `<div class="story-log-grid">${actsHtml}</div>`;
  }

  private renderAchievementsTabContent(): string {
    const unlockedSet = new Set(this.achievementSnap.unlockedIds);
    const unlockedCount = this.achievementSnap.unlockedCount;
    const totalCount = this.achievementSnap.totalCount || this.achievements.length;
    const pct = totalCount > 0 ? Math.min(100, Math.round((unlockedCount / totalCount) * 100)) : 0;

    const categoriesHtml = this.achievementGroups
      .map((group) => {
        const catUnlocked = group.items.filter((a) => unlockedSet.has(a.id)).length;
        const cardsHtml = group.items
          .map((ach) => {
            const isUnlocked = unlockedSet.has(ach.id);
            return `
              <div class="story-ach-card ${isUnlocked ? 'unlocked' : 'locked'}">
                <div class="story-ach-icon" aria-hidden="true">${escapeHtml(ach.icon)}</div>
                <div class="story-ach-info">
                  <div class="story-ach-head">
                    <span class="story-ach-title">${escapeHtml(ach.title)}</span>
                    ${
                      isUnlocked
                        ? '<span class="story-ach-badge unlocked">✓ UNLOCKED</span>'
                        : '<span class="story-ach-badge locked">LOCKED</span>'
                    }
                  </div>
                  <p class="story-ach-desc">${escapeHtml(ach.description)}</p>
                  ${
                    isUnlocked
                      ? ''
                      : `<div class="story-ach-hint"><strong>Hint:</strong> ${escapeHtml(ach.hint)}</div>`
                  }
                </div>
              </div>
            `;
          })
          .join('');

        return `
          <div class="story-ach-category">
            <div class="story-ach-cat-head">
              <span class="story-ach-cat-title">${escapeHtml(group.category)}</span>
              <span class="story-ach-cat-count mono">${catUnlocked} / ${group.items.length}</span>
            </div>
            <div class="story-ach-grid">
              ${cardsHtml}
            </div>
          </div>
        `;
      })
      .join('');

    return `
      <div class="story-ach-summary">
        <div class="story-ach-summary-row">
          <span class="story-ach-summary-label">🏆 Interactive Touch-Point Mastery</span>
          <span class="story-ach-summary-val mono">${unlockedCount} / ${totalCount} (${pct}%)</span>
        </div>
        <div class="story-ach-progress-track">
          <div class="story-ach-progress-fill" style="width:${pct}%"></div>
        </div>
      </div>
      <div class="story-ach-categories">
        ${categoriesHtml}
      </div>
    `;
  }

  private renderMissionLogModal(snap: StorySnapshot): string {
    const totalMissions = snap.totalMissions || this.missions.length;
    const achUnlocked = this.achievementSnap.unlockedCount;
    const achTotal = this.achievementSnap.totalCount || this.achievements.length;

    const modeButtonHtml =
      snap.mode === 'sandbox'
        ? `<button type="button" class="story-btn story-btn-primary story-btn-sm" data-story-action="return-to-story">Resume Story Mode</button>`
        : `<button type="button" class="story-btn story-btn-glass story-btn-sm" data-story-action="enter-sandbox">Switch to Sandbox</button>`;

    const heading =
      this.modalTab === 'achievements'
        ? 'Achievements & Interactive Challenges'
        : '5-Act Onboarding Roadmap';

    const bodyHtml =
      this.modalTab === 'achievements'
        ? this.renderAchievementsTabContent()
        : this.renderMissionsTabContent(snap);

    return `
      <div
        class="story-modal-backdrop"
        data-story-backdrop="mission-log"
        role="dialog"
        aria-modal="true"
        aria-label="Mission Map and Achievements"
      >
        <div class="story-log-modal">
          <div class="story-log-header">
            <div>
              <div class="story-log-eyebrow">
                VMX DECK: DAY ONE · ${snap.completedMissions.length} / ${totalMissions} MISSIONS · 🏆 ${achUnlocked} / ${achTotal} ACHIEVEMENTS
              </div>
              <h2 class="story-log-heading">${heading}</h2>
            </div>
            <button
              type="button"
              class="insp-close"
              data-story-action="close-mission-log"
              aria-label="Close Mission Log"
            >×</button>
          </div>

          <div class="story-modal-tabs" role="tablist" aria-label="Mission Log Sections">
            <button
              type="button"
              role="tab"
              aria-selected="${this.modalTab === 'missions' ? 'true' : 'false'}"
              class="story-modal-tab ${this.modalTab === 'missions' ? 'active' : ''}"
              data-story-tab="missions"
            >
              5-Act Mission Map (${totalMissions})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected="${this.modalTab === 'achievements' ? 'true' : 'false'}"
              class="story-modal-tab ${this.modalTab === 'achievements' ? 'active' : ''}"
              data-story-tab="achievements"
            >
              🏆 Achievements (${achUnlocked} / ${achTotal})
            </button>
          </div>

          <div class="story-log-scroll">
            ${bodyHtml}
          </div>

          <div class="story-log-footer">
            <div class="story-log-footer-left">
              ${modeButtonHtml}
              <button type="button" class="story-btn story-btn-subtle story-btn-sm" data-story-action="restart-campaign">
                Restart Story
              </button>
              <button type="button" class="story-btn story-btn-subtle story-btn-sm" data-story-action="reset-all" title="Clear all mission progress and achievements">
                ↺ Reset All &amp; Achievements
              </button>
            </div>
            <button type="button" class="story-btn story-btn-glass story-btn-sm" data-story-action="open-library">
              Aria's Library <span class="kbd-chip">L</span>
            </button>
          </div>
        </div>
      </div>
    `;
  }
}
