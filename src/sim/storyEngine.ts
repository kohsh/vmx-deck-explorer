import {
  STORY_MISSIONS,
  type StoryEventType,
  type StoryMission,
  type StoryObjective,
} from '../data/storyCampaign';

export type StoryMode = 'title' | 'story' | 'sandbox';

export interface StorySnapshot {
  mode: StoryMode;
  missionIndex: number;
  mission: StoryMission;
  beatIndex: number;
  completedObjectives: string[];
  completedMissions: number[];
  quizSelected: number | null;
  quizCorrect: boolean;
  missionComplete: boolean;
  allMissionsComplete: boolean;
  totalMissions: number;
  elapsedMinutes: number;
}

export interface StoryEngineOptions {
  /** Enable localStorage persistence when available (default: true). */
  persist?: boolean;
  /** Custom localStorage key (default: 'vmx-deck-explorer-story-v1'). */
  storageKey?: string;
}

interface PersistedStoryState {
  missionIndex: number;
  completedMissions: number[];
  completedObjectivesByMission: Record<string, string[]>;
  quizSelectedByMission: Record<string, number>;
  graduated: boolean;
}

const DEFAULT_STORAGE_KEY = 'vmx-deck-explorer-story-v1';

export class StoryEngine {
  private mode: StoryMode = 'title';
  private missionIndex = 0;
  private beatIndex = 0;
  private completedObjectivesByMission = new Map<string, Set<string>>();
  private completedMissions = new Set<number>();
  private quizSelectedByMission = new Map<string, number>();
  private graduated = false;
  private listeners = new Set<(snap: StorySnapshot) => void>();

  private readonly persistEnabled: boolean;
  private readonly storageKey: string;

  constructor(options: StoryEngineOptions = {}) {
    this.persistEnabled = options.persist ?? true;
    this.storageKey = options.storageKey ?? DEFAULT_STORAGE_KEY;
    if (this.persistEnabled) {
      this.loadFromStorage();
    }
  }

  private get currentMission(): StoryMission {
    return STORY_MISSIONS[this.missionIndex] ?? STORY_MISSIONS[0];
  }

  private getMissionObjectiveSet(missionId: string): Set<string> {
    let set = this.completedObjectivesByMission.get(missionId);
    if (!set) {
      set = new Set<string>();
      this.completedObjectivesByMission.set(missionId, set);
    }
    return set;
  }

  private isMissionComplete(mission: StoryMission): boolean {
    const objSet = this.completedObjectivesByMission.get(mission.id);
    const allObjectivesDone = mission.objectives.every((obj) =>
      objSet ? objSet.has(obj.id) : false,
    );
    if (!allObjectivesDone) {
      return false;
    }
    if (mission.knowledgeCheck) {
      const selected = this.quizSelectedByMission.get(mission.id);
      return selected === mission.knowledgeCheck.correctIndex;
    }
    return true;
  }

  private matchesObjective(
    obj: StoryObjective,
    type: StoryEventType,
    value?: string,
  ): boolean {
    if (obj.eventType !== type) {
      return false;
    }
    if (obj.matchValue === undefined) {
      return true;
    }
    if (value === undefined) {
      return false;
    }
    if (obj.matchValue.endsWith('-')) {
      return value.startsWith(obj.matchValue);
    }
    if (obj.matchValue.endsWith('*')) {
      return value.startsWith(obj.matchValue.slice(0, -1));
    }
    return value === obj.matchValue;
  }

  private computeElapsedMinutes(): number {
    let total = 0;
    for (const idx of this.completedMissions) {
      const mission = STORY_MISSIONS[idx];
      if (mission) {
        total += mission.estimatedMinutes;
      }
    }
    return Math.round(total * 10) / 10;
  }

  public getSnapshot(): StorySnapshot {
    const mission = this.currentMission;
    const completedObjectives = Array.from(
      this.completedObjectivesByMission.get(mission.id) ?? [],
    );
    const quizSelected = this.quizSelectedByMission.get(mission.id) ?? null;
    const quizCorrect = mission.knowledgeCheck
      ? quizSelected === mission.knowledgeCheck.correctIndex
      : false;
    const missionComplete = this.isMissionComplete(mission);
    const completedMissions = Array.from(this.completedMissions).sort(
      (a, b) => a - b,
    );
    const allMissionsComplete =
      this.graduated || this.completedMissions.size >= STORY_MISSIONS.length;

    return {
      mode: this.mode,
      missionIndex: this.missionIndex,
      mission,
      beatIndex: this.beatIndex,
      completedObjectives,
      completedMissions,
      quizSelected,
      quizCorrect,
      missionComplete,
      allMissionsComplete,
      totalMissions: STORY_MISSIONS.length,
      elapsedMinutes: this.computeElapsedMinutes(),
    };
  }

  public subscribe(fn: (snap: StorySnapshot) => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const fn of this.listeners) {
      fn(snap);
    }
  }

  private saveToStorage(): void {
    if (!this.persistEnabled) {
      return;
    }
    try {
      const storage = globalThis.localStorage;
      if (!storage) {
        return;
      }
      const completedObjectivesByMission: Record<string, string[]> = {};
      for (const [missionId, set] of this.completedObjectivesByMission.entries()) {
        if (set.size > 0) {
          completedObjectivesByMission[missionId] = Array.from(set);
        }
      }
      const quizSelectedByMission: Record<string, number> = {};
      for (const [missionId, idx] of this.quizSelectedByMission.entries()) {
        quizSelectedByMission[missionId] = idx;
      }
      const payload: PersistedStoryState = {
        missionIndex: this.missionIndex,
        completedMissions: Array.from(this.completedMissions).sort((a, b) => a - b),
        completedObjectivesByMission,
        quizSelectedByMission,
        graduated: this.graduated,
      };
      storage.setItem(this.storageKey, JSON.stringify(payload));
    } catch {
      // Ignore storage errors in Node/Vitest or restricted browsers.
    }
  }

  private loadFromStorage(): void {
    try {
      const storage = globalThis.localStorage;
      if (!storage) {
        return;
      }
      const raw = storage.getItem(this.storageKey);
      if (!raw) {
        return;
      }
      const parsed = JSON.parse(raw) as Partial<PersistedStoryState>;
      if (
        typeof parsed.missionIndex === 'number' &&
        Number.isInteger(parsed.missionIndex) &&
        parsed.missionIndex >= 0 &&
        parsed.missionIndex < STORY_MISSIONS.length
      ) {
        this.missionIndex = parsed.missionIndex;
      }
      if (Array.isArray(parsed.completedMissions)) {
        for (const idx of parsed.completedMissions) {
          if (
            typeof idx === 'number' &&
            Number.isInteger(idx) &&
            idx >= 0 &&
            idx < STORY_MISSIONS.length
          ) {
            this.completedMissions.add(idx);
          }
        }
      }
      if (
        parsed.completedObjectivesByMission &&
        typeof parsed.completedObjectivesByMission === 'object'
      ) {
        for (const [missionId, ids] of Object.entries(
          parsed.completedObjectivesByMission,
        )) {
          if (Array.isArray(ids)) {
            const set = new Set<string>();
            for (const id of ids) {
              if (typeof id === 'string') {
                set.add(id);
              }
            }
            if (set.size > 0) {
              this.completedObjectivesByMission.set(missionId, set);
            }
          }
        }
      }
      if (
        parsed.quizSelectedByMission &&
        typeof parsed.quizSelectedByMission === 'object'
      ) {
        for (const [missionId, selected] of Object.entries(
          parsed.quizSelectedByMission,
        )) {
          if (typeof selected === 'number' && Number.isInteger(selected)) {
            this.quizSelectedByMission.set(missionId, selected);
          }
        }
      }
      if (typeof parsed.graduated === 'boolean') {
        this.graduated = parsed.graduated;
      }
    } catch {
      // Ignore corrupt or unavailable storage.
    }
  }

  public startCampaign(): void {
    this.mode = 'story';
    this.missionIndex = 0;
    this.beatIndex = 0;
    this.graduated = false;
    this.saveToStorage();
    this.emit();
  }

  public restartCampaign(): void {
    this.mode = 'story';
    this.missionIndex = 0;
    this.beatIndex = 0;
    this.completedObjectivesByMission.clear();
    this.completedMissions.clear();
    this.quizSelectedByMission.clear();
    this.graduated = false;
    this.saveToStorage();
    this.emit();
  }

  public enterSandbox(): void {
    this.mode = 'sandbox';
    this.emit();
  }

  public returnToStory(): void {
    this.mode = 'story';
    this.emit();
  }

  public advanceBeat(): void {
    const maxBeat = this.currentMission.briefingBeats.length - 1;
    if (this.beatIndex < maxBeat) {
      this.beatIndex += 1;
      this.emit();
    }
  }

  public prevBeat(): void {
    if (this.beatIndex > 0) {
      this.beatIndex -= 1;
      this.emit();
    }
  }

  public recordEvent(type: StoryEventType, value?: string): boolean {
    if (this.mode !== 'story') {
      return false;
    }

    const mission = this.currentMission;
    const objSet = this.getMissionObjectiveSet(mission.id);
    let newlyCompleted = false;

    for (const obj of mission.objectives) {
      if (!objSet.has(obj.id) && this.matchesObjective(obj, type, value)) {
        objSet.add(obj.id);
        newlyCompleted = true;
      }
    }

    if (!newlyCompleted) {
      return false;
    }

    if (this.isMissionComplete(mission)) {
      this.completedMissions.add(this.missionIndex);
    }

    this.saveToStorage();
    this.emit();
    return true;
  }

  public answerQuiz(optionIndex: number): boolean {
    const mission = this.currentMission;
    const kc = mission.knowledgeCheck;
    if (!kc) {
      return false;
    }
    if (optionIndex < 0 || optionIndex >= kc.options.length) {
      return false;
    }

    this.quizSelectedByMission.set(mission.id, optionIndex);
    const isCorrect = optionIndex === kc.correctIndex;

    if (this.isMissionComplete(mission)) {
      this.completedMissions.add(this.missionIndex);
    }

    this.saveToStorage();
    this.emit();
    return isCorrect;
  }

  public nextMission(): void {
    this.completedMissions.add(this.missionIndex);
    if (this.missionIndex < STORY_MISSIONS.length - 1) {
      this.missionIndex += 1;
      this.beatIndex = 0;
    } else {
      this.graduated = true;
    }
    this.saveToStorage();
    this.emit();
  }

  public jumpToMission(index: number): void {
    const clamped = Math.max(0, Math.min(STORY_MISSIONS.length - 1, Math.trunc(index)));
    this.missionIndex = clamped;
    this.beatIndex = 0;
    this.mode = 'story';
    this.saveToStorage();
    this.emit();
  }

  public completeCurrentMissionForDemo(): void {
    const mission = this.currentMission;
    const objSet = this.getMissionObjectiveSet(mission.id);
    for (const obj of mission.objectives) {
      objSet.add(obj.id);
    }
    if (mission.knowledgeCheck) {
      this.quizSelectedByMission.set(mission.id, mission.knowledgeCheck.correctIndex);
    }
    this.completedMissions.add(this.missionIndex);
    this.beatIndex = Math.max(0, mission.briefingBeats.length - 1);
    this.saveToStorage();
    this.emit();
  }
}
