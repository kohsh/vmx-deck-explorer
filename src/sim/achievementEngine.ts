import {
  ACHIEVEMENT_MAP,
  ACHIEVEMENTS,
  type AchievementDef,
} from '../data/achievements';
import type { BoardId, FirmwareScreenMode } from '../types';

export interface AchievementSnapshot {
  unlockedIds: string[];
  totalCount: number;
  unlockedCount: number;
  recentUnlock: AchievementDef | null;
}

export interface AchievementEngineOptions {
  /** Enable localStorage persistence when available (default: true). */
  persist?: boolean;
  /** Custom localStorage key (default: 'vmx-deck-explorer-achievements-v1'). */
  storageKey?: string;
}

interface PersistedAchievementState {
  unlockedIds: string[];
  visitedScreens: FirmwareScreenMode[];
  visitedBoards: BoardId[];
  visitedPlatforms: string[];
}

const DEFAULT_STORAGE_KEY = 'vmx-deck-explorer-achievements-v1';

const ALL_FIRMWARE_SCREENS: readonly FirmwareScreenMode[] = [
  'MIXER_LIST',
  'FOCUS_VU',
  'FADER_BANK',
  'SETTINGS',
  'DIAGNOSTICS',
] as const;

const VALID_BOARD_IDS = new Set<string>([
  'stm32f411ce_blackpill',
  'stm32g474ce_weact',
  'rp2350_pico2_arm',
  'rp2350_pico2_riscv',
  'esp32p4_pico',
  'esp32s3_feather',
]);

const VALID_SCREEN_MODES = new Set<string>(ALL_FIRMWARE_SCREENS);

export class AchievementEngine {
  private readonly unlockedIds = new Set<string>();
  private readonly visitedScreens = new Set<FirmwareScreenMode>();
  private readonly visitedBoards = new Set<BoardId>();
  private readonly visitedPlatforms = new Set<string>();
  private recentUnlock: AchievementDef | null = null;
  private readonly listeners = new Set<(snap: AchievementSnapshot) => void>();

  private readonly persistEnabled: boolean;
  private readonly storageKey: string;

  constructor(options: AchievementEngineOptions = {}) {
    this.persistEnabled = options.persist ?? true;
    this.storageKey = options.storageKey ?? DEFAULT_STORAGE_KEY;
    if (this.persistEnabled) {
      this.loadFromStorage();
    }
  }

  public unlock(id: string): AchievementDef | null {
    const def = ACHIEVEMENT_MAP[id];
    if (!def) {
      return null;
    }
    if (this.unlockedIds.has(id)) {
      return null;
    }
    this.unlockedIds.add(id);
    this.recentUnlock = def;
    this.saveToStorage();
    this.emit();
    return def;
  }

  public recordScreenMode(mode: FirmwareScreenMode): AchievementDef | null {
    const isNew = !this.visitedScreens.has(mode);
    if (isNew) {
      this.visitedScreens.add(mode);
    }

    const seenAllScreens = ALL_FIRMWARE_SCREENS.every((s) =>
      this.visitedScreens.has(s),
    );
    if (seenAllScreens) {
      return this.unlock('screen-tour');
    }

    if (isNew) {
      this.saveToStorage();
    }
    return null;
  }

  public recordBoard(board: BoardId): AchievementDef | null {
    const isNew = !this.visitedBoards.has(board);
    if (isNew) {
      this.visitedBoards.add(board);
    }

    if (this.visitedBoards.size >= 3) {
      return this.unlock('silicon-swapper');
    }

    if (isNew) {
      this.saveToStorage();
    }
    return null;
  }

  public recordPlatform(
    platform: 'macOS' | 'Windows' | 'Linux',
  ): AchievementDef | null {
    const isNew = !this.visitedPlatforms.has(platform);
    if (isNew) {
      this.visitedPlatforms.add(platform);
    }

    if (
      this.visitedPlatforms.has('macOS') &&
      this.visitedPlatforms.has('Windows')
    ) {
      return this.unlock('cross-os-switcher');
    }

    if (isNew) {
      this.saveToStorage();
    }
    return null;
  }

  public getSnapshot(): AchievementSnapshot {
    return {
      unlockedIds: Array.from(this.unlockedIds),
      totalCount: ACHIEVEMENTS.length,
      unlockedCount: this.unlockedIds.size,
      recentUnlock: this.recentUnlock,
    };
  }

  public subscribe(fn: (snap: AchievementSnapshot) => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  public reset(): void {
    this.unlockedIds.clear();
    this.visitedScreens.clear();
    this.visitedBoards.clear();
    this.visitedPlatforms.clear();
    this.recentUnlock = null;

    if (this.persistEnabled) {
      try {
        const storage = globalThis.localStorage;
        if (storage) {
          storage.removeItem(this.storageKey);
        }
      } catch {
        // Ignore storage errors in Node/Vitest or restricted browsers.
      }
    }

    this.emit();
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
      const payload: PersistedAchievementState = {
        unlockedIds: Array.from(this.unlockedIds),
        visitedScreens: Array.from(this.visitedScreens),
        visitedBoards: Array.from(this.visitedBoards),
        visitedPlatforms: Array.from(this.visitedPlatforms),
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
      const parsed = JSON.parse(raw) as Partial<PersistedAchievementState>;

      if (Array.isArray(parsed.unlockedIds)) {
        for (const id of parsed.unlockedIds) {
          if (typeof id === 'string' && ACHIEVEMENT_MAP[id]) {
            this.unlockedIds.add(id);
          }
        }
      }

      if (Array.isArray(parsed.visitedScreens)) {
        for (const screen of parsed.visitedScreens) {
          if (typeof screen === 'string' && VALID_SCREEN_MODES.has(screen)) {
            this.visitedScreens.add(screen as FirmwareScreenMode);
          }
        }
      }

      if (Array.isArray(parsed.visitedBoards)) {
        for (const board of parsed.visitedBoards) {
          if (typeof board === 'string' && VALID_BOARD_IDS.has(board)) {
            this.visitedBoards.add(board as BoardId);
          }
        }
      }

      if (Array.isArray(parsed.visitedPlatforms)) {
        for (const platform of parsed.visitedPlatforms) {
          if (
            platform === 'macOS' ||
            platform === 'Windows' ||
            platform === 'Linux'
          ) {
            this.visitedPlatforms.add(platform);
          }
        }
      }
    } catch {
      // Ignore corrupt or unavailable storage.
    }
  }
}
