import { describe, expect, it, vi } from 'vitest';
import { COMPOSABLE_MODULES } from '../src/data/composableModules';
import { EXHIBIT_MAP } from '../src/data/knowledgeGraph';
import {
  STORY_MISSIONS,
  STORY_MISSION_MAP,
  TOTAL_CAMPAIGN_MINUTES,
} from '../src/data/storyCampaign';
import { StoryEngine } from '../src/sim/storyEngine';

describe('Story Campaign data integrity', () => {
  it('defines exactly 12 missions across Acts 1–5 totaling ~20 minutes', () => {
    expect(STORY_MISSIONS).toHaveLength(12);
    expect(TOTAL_CAMPAIGN_MINUTES).toBeGreaterThanOrEqual(18);
    expect(TOTAL_CAMPAIGN_MINUTES).toBeLessThanOrEqual(24);

    const actsSeen = new Set<number>();
    const idsSeen = new Set<string>();

    STORY_MISSIONS.forEach((mission, idx) => {
      expect(mission.number).toBe(idx + 1);
      expect(idsSeen.has(mission.id)).toBe(false);
      idsSeen.add(mission.id);
      expect(STORY_MISSION_MAP[mission.id]).toBe(mission);

      actsSeen.add(mission.actNumber);
      expect(mission.briefingBeats.length).toBeGreaterThanOrEqual(2);
      expect(mission.objectives.length).toBeGreaterThanOrEqual(1);
      expect(mission.takeaway.length).toBeGreaterThan(20);
    });

    expect(Array.from(actsSeen).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5]);
  });

  it('resolves every mission waypointExhibitId in EXHIBIT_MAP and valid module IDs', () => {
    const moduleIds = new Set(COMPOSABLE_MODULES.map((m) => m.id));

    for (const mission of STORY_MISSIONS) {
      expect(EXHIBIT_MAP[mission.waypointExhibitId]).toBeDefined();

      for (const obj of mission.objectives) {
        if (obj.eventType === 'exhibit-inspected' && obj.matchValue) {
          expect(EXHIBIT_MAP[obj.matchValue]).toBeDefined();
        }
        if (obj.eventType === 'module-tested' && obj.matchValue) {
          if (obj.matchValue.endsWith('-')) {
            expect(
              Array.from(moduleIds).some((id) => id.startsWith(obj.matchValue!)),
            ).toBe(true);
          } else {
            expect(moduleIds.has(obj.matchValue)).toBe(true);
          }
        }
      }
    }
  });
});

describe('StoryEngine state machine', () => {
  it('completes Mission 1 objectives via recordEvent and transitions missionComplete to true', () => {
    const engine = new StoryEngine({ persist: false });
    const listener = vi.fn();
    const unsubscribe = engine.subscribe(listener);

    expect(engine.getSnapshot().mode).toBe('title');
    // Events ignored before campaign starts
    expect(engine.recordEvent('audio-started')).toBe(false);

    engine.startCampaign();
    expect(engine.getSnapshot().mode).toBe('story');
    expect(engine.getSnapshot().mission.number).toBe(1);
    expect(engine.getSnapshot().missionComplete).toBe(false);

    // Beat navigation
    engine.advanceBeat();
    expect(engine.getSnapshot().beatIndex).toBe(1);
    engine.prevBeat();
    expect(engine.getSnapshot().beatIndex).toBe(0);

    // Wrong platform should not satisfy m1-os (expects 'Windows')
    expect(engine.recordEvent('platform-switched', 'Linux')).toBe(false);

    expect(engine.recordEvent('audio-started')).toBe(true);
    // Duplicate event returns false
    expect(engine.recordEvent('audio-started')).toBe(false);
    expect(engine.recordEvent('mixer-changed')).toBe(true);
    expect(engine.getSnapshot().missionComplete).toBe(false);

    expect(engine.recordEvent('platform-switched', 'Windows')).toBe(true);

    const snap = engine.getSnapshot();
    expect(snap.completedObjectives).toEqual(['m1-audio', 'm1-mac', 'm1-os']);
    expect(snap.missionComplete).toBe(true);
    expect(snap.completedMissions).toContain(0);
    expect(snap.elapsedMinutes).toBe(2);
    expect(listener).toHaveBeenCalled();

    unsubscribe();
  });

  it('supports prefix matching for Mission 9 embr modules (matchValue: "mod-embr-")', () => {
    const engine = new StoryEngine({ persist: false });
    engine.jumpToMission(8); // Mission 9 (0-based index 8)

    expect(engine.getSnapshot().mission.number).toBe(9);
    // Non-embr module should not match
    expect(engine.recordEvent('module-tested', 'mod-server-core')).toBe(false);
    expect(engine.getSnapshot().missionComplete).toBe(false);

    // Prefix 'mod-embr-' matches 'mod-embr-os'
    expect(engine.recordEvent('module-tested', 'mod-embr-os')).toBe(true);
    expect(engine.getSnapshot().completedObjectives).toContain('m9-embr');
    expect(engine.getSnapshot().missionComplete).toBe(true);
  });

  it('handles knowledge check wrong and correct answers accurately', () => {
    const engine = new StoryEngine({ persist: false });
    engine.jumpToMission(3); // Mission 4 has a knowledgeCheck

    expect(engine.getSnapshot().mission.number).toBe(4);
    expect(engine.getSnapshot().mission.knowledgeCheck).toBeDefined();

    // Complete both physical objectives first
    expect(engine.recordEvent('exhibit-inspected', 'usb-wire-bridge')).toBe(true);
    expect(engine.recordEvent('k2-used')).toBe(true);
    // Still incomplete until knowledge check is answered correctly
    expect(engine.getSnapshot().missionComplete).toBe(false);

    // Wrong answer
    expect(engine.answerQuiz(2)).toBe(false);
    expect(engine.getSnapshot().quizSelected).toBe(2);
    expect(engine.getSnapshot().quizCorrect).toBe(false);
    expect(engine.getSnapshot().missionComplete).toBe(false);

    // Correct answer (index 0)
    expect(engine.answerQuiz(0)).toBe(true);
    expect(engine.getSnapshot().quizSelected).toBe(0);
    expect(engine.getSnapshot().quizCorrect).toBe(true);
    expect(engine.getSnapshot().missionComplete).toBe(true);
    expect(engine.getSnapshot().completedMissions).toContain(3);
  });

  it('advances cleanly through all 12 missions and sets allMissionsComplete = true', () => {
    const engine = new StoryEngine({ persist: false });
    engine.startCampaign();

    for (let i = 0; i < 12; i += 1) {
      expect(engine.getSnapshot().missionIndex).toBe(i);
      expect(engine.getSnapshot().mission.number).toBe(i + 1);
      expect(engine.getSnapshot().allMissionsComplete).toBe(false);
      engine.nextMission();
    }

    const finalSnap = engine.getSnapshot();
    expect(finalSnap.missionIndex).toBe(11);
    expect(finalSnap.completedMissions).toHaveLength(12);
    expect(finalSnap.allMissionsComplete).toBe(true);
    expect(finalSnap.elapsedMinutes).toBe(TOTAL_CAMPAIGN_MINUTES);

    // Sandbox toggle & restart
    engine.enterSandbox();
    expect(engine.getSnapshot().mode).toBe('sandbox');
    expect(engine.recordEvent('library-opened')).toBe(false);

    engine.returnToStory();
    expect(engine.getSnapshot().mode).toBe('story');

    engine.restartCampaign();
    const resetSnap = engine.getSnapshot();
    expect(resetSnap.mode).toBe('story');
    expect(resetSnap.missionIndex).toBe(0);
    expect(resetSnap.completedMissions).toHaveLength(0);
    expect(resetSnap.completedObjectives).toHaveLength(0);
    expect(resetSnap.allMissionsComplete).toBe(false);
  });

  it('supports completeCurrentMissionForDemo() for missions with and without quizzes', () => {
    const engine = new StoryEngine({ persist: false });
    engine.jumpToMission(6); // Mission 7 has objectives + knowledgeCheck

    engine.completeCurrentMissionForDemo();
    const snap = engine.getSnapshot();
    expect(snap.missionComplete).toBe(true);
    expect(snap.quizCorrect).toBe(true);
    expect(snap.completedObjectives).toEqual(['m7-select', 'm7-test']);
    expect(snap.completedMissions).toContain(6);
  });
});
