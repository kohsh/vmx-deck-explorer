import { describe, expect, it, vi } from 'vitest';
import {
  ACHIEVEMENT_MAP,
  ACHIEVEMENTS,
  type AchievementCategory,
} from '../src/data/achievements';
import { AchievementEngine } from '../src/sim/achievementEngine';
import type { BoardId, FirmwareScreenMode } from '../src/types';

const EXPECTED_IDS = [
  'dj-soundcheck',
  'cross-os-switcher',
  'screen-slider-pro',
  'pocket-mixer',
  'qr-trust-anchor',
  'knob-jockey',
  'screen-tour',
  'sleep-whisperer',
  'packet-spotter',
  'linux-150-boost',
  'silicon-swapper',
  'module-surgeon',
  'embr-explorer',
  'sig-defender',
  'unbrickable',
  'renode-pilot',
  'library-scholar',
  'day-one-grad',
] as const;

const VALID_CATEGORIES = new Set<AchievementCategory>([
  'Desk & UI',
  'Hardware & Wire',
  'Architecture & Tests',
  'Security & Verification',
]);

describe('Achievements data catalog', () => {
  it('defines all 18 expected achievements with valid metadata and unique IDs', () => {
    expect(ACHIEVEMENTS).toHaveLength(18);

    const seen = new Set<string>();
    for (const ach of ACHIEVEMENTS) {
      expect(seen.has(ach.id)).toBe(false);
      seen.add(ach.id);
      expect(ACHIEVEMENT_MAP[ach.id]).toBe(ach);
      expect(ach.title.length).toBeGreaterThan(2);
      expect(ach.description.length).toBeGreaterThan(10);
      expect(ach.hint.length).toBeGreaterThan(10);
      expect(ach.icon.length).toBeGreaterThan(0);
      expect(VALID_CATEGORIES.has(ach.category)).toBe(true);
    }

    for (const expectedId of EXPECTED_IDS) {
      expect(ACHIEVEMENT_MAP[expectedId]).toBeDefined();
    }
  });
});

describe('AchievementEngine state machine', () => {
  it('enforces single-unlock semantics and notifies subscribers once per unlock', () => {
    const engine = new AchievementEngine({ persist: false });
    const listener = vi.fn();
    const unsubscribe = engine.subscribe(listener);

    const initial = engine.getSnapshot();
    expect(initial.totalCount).toBe(18);
    expect(initial.unlockedCount).toBe(0);
    expect(initial.unlockedIds).toEqual([]);
    expect(initial.recentUnlock).toBeNull();

    // Unknown ID returns null and does not emit
    expect(engine.unlock('non-existent-id')).toBeNull();
    expect(listener).not.toHaveBeenCalled();

    // First unlock returns AchievementDef
    const first = engine.unlock('dj-soundcheck');
    expect(first).not.toBeNull();
    expect(first?.id).toBe('dj-soundcheck');
    expect(first?.title).toBe('Studio Soundcheck');
    expect(listener).toHaveBeenCalledTimes(1);

    const afterFirst = engine.getSnapshot();
    expect(afterFirst.unlockedCount).toBe(1);
    expect(afterFirst.unlockedIds).toEqual(['dj-soundcheck']);
    expect(afterFirst.recentUnlock?.id).toBe('dj-soundcheck');

    // Second unlock of same ID returns null and does not emit again
    const second = engine.unlock('dj-soundcheck');
    expect(second).toBeNull();
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
  });

  it('unlocks screen-tour only on the 5th distinct FirmwareScreenMode', () => {
    const engine = new AchievementEngine({ persist: false });
    const screens: FirmwareScreenMode[] = [
      'MIXER_LIST',
      'FOCUS_VU',
      'FADER_BANK',
      'SETTINGS',
      'DIAGNOSTICS',
    ];

    // Duplicate visits do not unlock early
    expect(engine.recordScreenMode('MIXER_LIST')).toBeNull();
    expect(engine.recordScreenMode('MIXER_LIST')).toBeNull();
    expect(engine.recordScreenMode(screens[1])).toBeNull();
    expect(engine.recordScreenMode(screens[2])).toBeNull();
    expect(engine.recordScreenMode(screens[3])).toBeNull();
    expect(engine.getSnapshot().unlockedCount).toBe(0);

    // 5th distinct screen unlocks screen-tour
    const unlocked = engine.recordScreenMode(screens[4]);
    expect(unlocked?.id).toBe('screen-tour');
    expect(unlocked?.title).toBe('5-Screen Firmware Master');
    expect(engine.getSnapshot().unlockedIds).toContain('screen-tour');

    // Subsequent screen visits return null
    expect(engine.recordScreenMode('MIXER_LIST')).toBeNull();
    expect(engine.recordScreenMode('DIAGNOSTICS')).toBeNull();
  });

  it('unlocks silicon-swapper on the 3rd distinct BoardId', () => {
    const engine = new AchievementEngine({ persist: false });
    const boards: BoardId[] = [
      'stm32f411ce_blackpill',
      'rp2350_pico2_arm',
      'esp32s3_feather',
      'stm32g474ce_weact',
    ];

    expect(engine.recordBoard(boards[0])).toBeNull();
    // Duplicate board does not count
    expect(engine.recordBoard(boards[0])).toBeNull();
    expect(engine.recordBoard(boards[1])).toBeNull();
    expect(engine.getSnapshot().unlockedCount).toBe(0);

    // 3rd distinct board unlocks silicon-swapper
    const unlocked = engine.recordBoard(boards[2]);
    expect(unlocked?.id).toBe('silicon-swapper');
    expect(unlocked?.title).toBe('Six-Board Polyglot');
    expect(engine.getSnapshot().unlockedIds).toContain('silicon-swapper');

    // 4th distinct board returns null (already unlocked)
    expect(engine.recordBoard(boards[3])).toBeNull();
  });

  it('unlocks cross-os-switcher when switching between macOS and Windows', () => {
    const engine = new AchievementEngine({ persist: false });

    // macOS + Linux alone should not unlock cross-os-switcher
    expect(engine.recordPlatform('macOS')).toBeNull();
    expect(engine.recordPlatform('Linux')).toBeNull();
    expect(engine.getSnapshot().unlockedCount).toBe(0);

    // Switching to Windows unlocks cross-os-switcher
    const unlocked = engine.recordPlatform('Windows');
    expect(unlocked?.id).toBe('cross-os-switcher');
    expect(unlocked?.title).toBe('Bilingual Desktop');
    expect(engine.getSnapshot().unlockedIds).toContain('cross-os-switcher');

    // Switching back returns null (already unlocked)
    expect(engine.recordPlatform('macOS')).toBeNull();
  });

  it('resets unlocked achievements and progressive counters cleanly', () => {
    const engine = new AchievementEngine({ persist: false });
    const listener = vi.fn();
    engine.subscribe(listener);

    expect(engine.unlock('sig-defender')?.id).toBe('sig-defender');
    expect(engine.recordPlatform('macOS')).toBeNull();
    expect(engine.recordPlatform('Windows')?.id).toBe('cross-os-switcher');
    expect(engine.recordBoard('stm32f411ce_blackpill')).toBeNull();
    expect(engine.recordBoard('rp2350_pico2_arm')).toBeNull();
    expect(engine.getSnapshot().unlockedCount).toBe(2);

    engine.reset();

    const afterReset = engine.getSnapshot();
    expect(afterReset.unlockedCount).toBe(0);
    expect(afterReset.unlockedIds).toEqual([]);
    expect(afterReset.recentUnlock).toBeNull();

    // Progressive counters were cleared, so 1 more board is NOT enough for silicon-swapper
    expect(engine.recordBoard('esp32p4_pico')).toBeNull();
    expect(engine.recordBoard('esp32s3_feather')).toBeNull();
    expect(engine.recordBoard('stm32f411ce_blackpill')?.id).toBe('silicon-swapper');

    // Previously unlocked achievement can be unlocked again after reset
    expect(engine.unlock('sig-defender')?.id).toBe('sig-defender');
    expect(listener).toHaveBeenCalled();
  });
});
