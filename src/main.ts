import './styles/main.css';
import { ACHIEVEMENTS, type AchievementDef } from './data/achievements.ts';
import {
  COMPOSABLE_MODULE_MAP,
  COMPOSABLE_MODULES,
} from './data/composableModules.ts';
import { DOCS_INDEX } from './data/docsIndex.ts';
import { HARNESS_SCENARIOS } from './data/harnessScenarios.ts';
import {
  BOARDS,
  DEPENDENCY_EDGES,
  DEPENDENCY_NODES,
  EXHIBIT_MAP,
  EXHIBITS,
  LEARNING_TRACKS,
} from './data/knowledgeGraph.ts';
import { STORY_MISSIONS, type StoryEventType } from './data/storyCampaign.ts';
import { AchievementEngine } from './sim/achievementEngine.ts';
import { StudioAudioEngine } from './sim/audioEngine.ts';
import { LibrarianEngine } from './sim/librarian.ts';
import {
  computeLaptopSliderValue,
  hitTestLaptopScreen,
  MacScreenRenderer,
} from './sim/macScreenRenderer.ts';
import {
  computePhoneSliderValue,
  hitTestPhoneScreen,
  PhoneScreenRenderer,
} from './sim/phoneScreenRenderer.ts';
import { StoryEngine, type StorySnapshot } from './sim/storyEngine.ts';
import { TftScreenRenderer } from './sim/tftRenderer.ts';
import { VirtualDeckSim } from './sim/virtualDeck.ts';
import type {
  BoardId,
  ChapterId,
  HarnessScenario,
  LearningTrack,
  WorldMode,
} from './types.ts';
import { HarnessOverlay } from './ui/HarnessOverlay.ts';
import { HudController } from './ui/HudController.ts';
import { InspectorPanel } from './ui/InspectorPanel.ts';
import { LibraryModal } from './ui/LibraryModal.ts';
import { ModuleInspector } from './ui/ModuleInspector.ts';
import { StoryOverlay } from './ui/StoryOverlay.ts';
import { WorldEngine } from './world/WorldEngine.ts';

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

function bootstrap(): void {
  const canvas = document.getElementById('world-canvas') as HTMLCanvasElement | null;
  const crosshairRoot = document.getElementById('crosshair-root');
  const hudRoot = document.getElementById('hud-root');
  const moduleRoot = document.getElementById('module-root');
  const inspectorRoot = document.getElementById('inspector-root');
  const storyRoot = document.getElementById('story-root');
  const libraryRoot = document.getElementById('library-root');
  const harnessRoot = document.getElementById('harness-root');

  if (
    !canvas ||
    !crosshairRoot ||
    !hudRoot ||
    !moduleRoot ||
    !inspectorRoot ||
    !storyRoot ||
    !libraryRoot ||
    !harnessRoot
  ) {
    throw new Error('VMX Deck Explorer mount roots are missing from index.html');
  }

  // ── FPS Reticle, Direct-Hover Cursor Pill & Look Mode Pill ────────────────
  crosshairRoot.innerHTML = `
    <div class="fps-reticle" id="fps-reticle"></div>
    <div class="fps-target-label" id="fps-target-label"></div>
    <div class="fps-target-label" id="direct-hover-tip" style="top:0;left:0;transform:translate(16px, 16px);"></div>
    <button type="button" class="fps-mode-pill" id="fps-mode-pill" title="Click or press F for Counter-Strike style mouse look">
      <span class="fps-dot"></span>
      <span id="fps-pill-text">Click scene or press [F] for FPS Mouse Look · Scroll over knobs &amp; screens</span>
    </button>
  `;
  const reticleEl = document.getElementById('fps-reticle')!;
  const targetLabelEl = document.getElementById('fps-target-label')!;
  const directHoverTipEl = document.getElementById('direct-hover-tip')!;
  const fpsPillBtn = document.getElementById('fps-mode-pill') as HTMLButtonElement;
  const fpsPillText = document.getElementById('fps-pill-text')!;

  // ── Core Simulation, Audio, Story, Achievements & Renderers ───────────────
  const deck = new VirtualDeckSim();
  const audio = new StudioAudioEngine();
  const tftRenderer = new TftScreenRenderer();
  const macRenderer = new MacScreenRenderer();
  const phoneRenderer = new PhoneScreenRenderer();
  const librarian = new LibrarianEngine();
  const story = new StoryEngine();
  const achievements = new AchievementEngine();

  // Seed initial state into multi-step achievement trackers (silently, no toast)
  achievements.recordScreenMode(deck.getSnapshot().screenMode);
  achievements.recordBoard(deck.getSnapshot().activeBoard);
  achievements.recordPlatform(deck.getSnapshot().hostPlatform);

  let currentChapter: ChapterId = 1;
  let currentMode: WorldMode = 'studio';
  let nearExhibitId: string | null = null;
  let lastPointerPos = { x: window.innerWidth * 0.5, y: window.innerHeight * 0.5 };
  let lastStagedMissionId: string | null = null;

  // Guided Tour state
  let activeTrack: LearningTrack | null = null;
  let activeStopIndex = 0;

  // Automation Harness Scenario Runner state
  let activeScenarioTimer: number | null = null;
  let runningScenario: HarnessScenario | null = null;
  let runningStepIndex = 0;
  let scenarioLogs: string[] = [];

  // Module Test Runner timers
  let moduleTestTimers: number[] = [];

  window.addEventListener('pointermove', (ev) => {
    lastPointerPos = { x: ev.clientX, y: ev.clientY };
    if (directHoverTipEl.classList.contains('visible')) {
      const clampedX = Math.min(window.innerWidth - 280, Math.max(8, ev.clientX));
      const clampedY = Math.min(window.innerHeight - 48, Math.max(8, ev.clientY));
      directHoverTipEl.style.left = `${clampedX}px`;
      directHoverTipEl.style.top = `${clampedY}px`;
    }
  });

  // ── Achievement Unlock Helper ─────────────────────────────────────────────
  const announceAchievement = (unlocked: AchievementDef | null): void => {
    if (!unlocked) return;
    audio.playUiClick('chime');
    storyOverlay.showAchievementToast(unlocked);
  };

  const unlockAchievement = (id: string): void => {
    announceAchievement(achievements.unlock(id));
  };

  // ── Helpers for Chapter, Mode, Story, Audio, Tracks, Modules & Scenarios ──
  const stopScenario = (): void => {
    if (activeScenarioTimer !== null) {
      window.clearTimeout(activeScenarioTimer);
      activeScenarioTimer = null;
    }
    if (runningScenario) {
      scenarioLogs = [...scenarioLogs, '[STOP] Scenario halted by user.'];
      runningScenario = null;
      harnessOverlay.setRunningState(null, 0, scenarioLogs);
    }
  };

  const clearModuleTestTimers = (): void => {
    for (const id of moduleTestTimers) {
      window.clearTimeout(id);
    }
    moduleTestTimers = [];
  };

  const recordStoryEvent = (type: StoryEventType, value?: string): void => {
    const snap = story.getSnapshot();
    if (snap.mode !== 'story') return;
    const prevComplete = snap.missionComplete;
    const completedNew = story.recordEvent(type, value);
    if (completedNew) {
      const nextSnap = story.getSnapshot();
      audio.playUiClick('chime');
      if (!prevComplete && nextSnap.missionComplete) {
        hud.showToast(`Mission ${nextSnap.mission.number} Complete — ${nextSnap.mission.title}!`);
      } else {
        hud.showToast('Objective completed!');
      }
    }
  };

  const setPhonePairing = (show: boolean): void => {
    phoneRenderer.setShowPairing(show);
    world.setPhoneShowingPairing(show);
    if (show) {
      unlockAchievement('qr-trust-anchor');
    }
    recordStoryEvent('phone-pairing-toggled');
  };

  const checkLinuxBoostAchievement = (volume: number): void => {
    if (deck.getSnapshot().hostPlatform === 'Linux' && volume > 1.01) {
      unlockAchievement('linux-150-boost');
    }
  };

  const applyMode = (mode: WorldMode, announce = true): void => {
    currentMode = mode;
    if (mode !== 'studio' && currentChapter < 4) {
      currentChapter = 4;
      world.setChapter(4);
      moduleInspector.setVisible(false);
    }
    world.setMode(mode);
    harnessOverlay.setMode(currentChapter === 4 ? mode : 'studio');
    hud.update(deck.getSnapshot(), currentMode, currentChapter);
    if (announce) {
      const label =
        mode === 'studio'
          ? 'Studio View — Full Architecture Campus'
          : mode === 'harness'
            ? 'Renode & Automation Harness Lab — Digital Twins, Bootloader & Fuzzers'
            : 'CMake Build Foundry — Triple-Toolchain & Dependency Graph';
      hud.showToast(label);
    }
  };

  const applyChapter = (chapter: ChapterId, announce = true): void => {
    currentChapter = chapter;
    if (chapter < 4 && currentMode !== 'studio') {
      currentMode = 'studio';
      world.setMode('studio');
    }
    world.setChapter(chapter);
    moduleInspector.setVisible(chapter === 3);
    if (chapter !== 3) {
      world.selectModule(null);
      moduleInspector.selectModule(null);
    } else {
      inspector.close();
    }
    harnessOverlay.setMode(chapter === 4 ? currentMode : 'studio');
    hud.update(deck.getSnapshot(), currentMode, currentChapter);

    if (announce) {
      const labels: Record<ChapterId, string> = {
        1: 'Chapter 1: The Desk — Laptop, VMX Deck hardware, and Mobile Web Mixer',
        2: 'Chapter 2: Inside the Wire — Live COBS USB packets, Audio Taps & X25519 E2EE',
        3: 'Chapter 3: Composable Modules — Click any block to isolate & run its unit tests',
        4: 'Chapter 4: Full Ecosystem — Renode HIL Lab, Build Foundry & Grand Library',
      };
      hud.showToast(labels[chapter]);
    }
  };

  const shouldCloseLidForExhibit = (exhibitId: string, chapter: ChapterId): boolean => {
    if (exhibitId === 'macbook-host') return false;
    if (chapter >= 3) return true;
    return (
      exhibitId === 'usb-wire-bridge' ||
      exhibitId === 'vmx-pavilion' ||
      exhibitId === 'embr-pavilion' ||
      exhibitId === 'harness-citadel'
    );
  };

  const stageMission = (snap: StorySnapshot, forceCamera = false): void => {
    const isStoryOrTitle = snap.mode !== 'sandbox';
    hud.setStoryModeActive(isStoryOrTitle);

    if (snap.allMissionsComplete) {
      unlockAchievement('day-one-grad');
    }

    if (snap.mode === 'title') {
      world.setTourLaptopClosed(false);
      world.setStoryWaypoint(null);
      lastStagedMissionId = null;
      return;
    }

    if (snap.mode === 'sandbox' || snap.allMissionsComplete) {
      if (!activeTrack) {
        world.setTourLaptopClosed(false);
      }
      world.setStoryWaypoint(null);
      lastStagedMissionId = null;
      return;
    }

    const m = snap.mission;
    const isNewMission = lastStagedMissionId !== m.id;
    world.setTourLaptopClosed(shouldCloseLidForExhibit(m.waypointExhibitId, m.chapter));
    if (isNewMission || forceCamera) {
      lastStagedMissionId = m.id;
      applyChapter(m.chapter, false);
      if (m.worldMode !== currentMode) {
        currentMode = m.worldMode;
        world.setMode(m.worldMode);
        harnessOverlay.setMode(m.chapter === 4 ? m.worldMode : 'studio');
      }
      world.flyToPosition(m.cameraPos, m.cameraLookAt, 1.35);
      world.setStoryWaypoint(m.waypointPosition, m.actNumber === 5 ? 0xf59e0b : 0x38bdf8);
      hud.update(deck.getSnapshot(), currentMode, currentChapter);
    } else {
      world.setStoryWaypoint(m.waypointPosition, m.actNumber === 5 ? 0xf59e0b : 0x38bdf8);
    }
  };

  const toggleAudio = (): void => {
    if (audio.isRunning()) {
      audio.stop();
      deck.setAudioRunning(false);
      hud.showToast('Studio Audio paused (visual peak meters stay active)');
    } else {
      audio.start();
      audio.syncFromSnapshot(deck.getSnapshot());
      deck.setAudioRunning(audio.isRunning());
      audio.playUiClick('chime');
      hud.showToast('Live Web Audio running — scroll over the knobs, Laptop, or Phone to mix!');
      unlockAchievement('dj-soundcheck');
      recordStoryEvent('audio-started');
    }
  };

  const focusExhibit = (exhibitId: string, openInspector = true): void => {
    const ex = EXHIBIT_MAP[exhibitId];
    if (!ex) return;
    if (
      (exhibitId === 'vmx-pavilion' ||
        exhibitId === 'embr-pavilion' ||
        exhibitId === 'grand-library' ||
        exhibitId === 'harness-citadel') &&
      currentChapter < 4
    ) {
      applyChapter(4, false);
    } else if (
      (exhibitId === 'audio-apps-stage' ||
        exhibitId === 'usb-wire-bridge' ||
        exhibitId === 'bootloader-vault') &&
      currentChapter < 2
    ) {
      applyChapter(2, false);
    }
    world.flyToExhibit(exhibitId);
    if (openInspector) {
      moduleInspector.selectModule(null);
      world.selectModule(null);
      inspector.open(exhibitId, deck.getSnapshot());
      if (exhibitId === 'usb-wire-bridge') {
        unlockAchievement('packet-spotter');
      }
      recordStoryEvent('exhibit-inspected', exhibitId);
    }
  };

  const runModuleUnitTests = (moduleId: string): void => {
    const mod = COMPOSABLE_MODULE_MAP[moduleId];
    if (!mod) return;
    clearModuleTestTimers();
    world.selectModule(moduleId);
    world.triggerModuleTestPulse(moduleId);
    audio.playUiClick('button');

    const headerLines = [
      `$ ctest --preset host-asan -R "${mod.cmakeTarget}"`,
      `[INFO] Isolating ${mod.cmakeTarget} with seam: ${mod.testDoubles[0] ?? 'zero-dep pure unit'}`,
    ];
    moduleInspector.appendTestRun(moduleId, headerLines);

    let accum = 320;
    const accumulated = [...headerLines];
    for (const assertion of mod.sampleAssertions) {
      const tid = window.setTimeout(() => {
        accumulated.push(
          `[PASS] ${assertion.suite}::${assertion.caseName} — ${assertion.detail}`,
        );
        moduleInspector.appendTestRun(moduleId, [...accumulated]);
        audio.playUiClick('encoder');
      }, accum);
      moduleTestTimers.push(tid);
      accum += 460;
    }

    const doneTid = window.setTimeout(() => {
      const fuzzInfo =
        mod.fuzzTargets.length > 0
          ? ` + ${mod.fuzzTargets.length} fuzz corpus replays OK`
          : '';
      accumulated.push(
        `[PASS] All ${mod.sampleAssertions.length}/${mod.sampleAssertions.length} isolated assertions passed (0 leaks, 0 warnings${fuzzInfo}).`,
      );
      moduleInspector.appendTestRun(moduleId, [...accumulated]);
      audio.playUiClick('chime');
      hud.showToast(`PASS: ${mod.cmakeTarget} isolated tests green!`);
      unlockAchievement('module-surgeon');
      if (moduleId.startsWith('mod-embr-')) {
        unlockAchievement('embr-explorer');
      }
      recordStoryEvent('module-tested', moduleId);
    }, accum + 180);
    moduleTestTimers.push(doneTid);
  };

  const applyTrackStop = (): void => {
    if (!activeTrack) return;
    const stop = activeTrack.stops[activeStopIndex];
    if (!stop) return;
    if (currentChapter < 4) {
      applyChapter(4, false);
    }
    if (stop.worldMode !== currentMode) {
      applyMode(stop.worldMode, false);
    }
    world.setTourLaptopClosed(stop.exhibitId !== 'macbook-host');
    world.flyToExhibit(stop.exhibitId);
    hud.setActiveTrack(activeTrack, activeStopIndex);
    inspector.open(stop.exhibitId, deck.getSnapshot());
  };

  const startTrack = (trackId: string): void => {
    const track = LEARNING_TRACKS.find((t) => t.id === trackId) ?? null;
    if (!track) return;
    story.enterSandbox();
    activeTrack = track;
    activeStopIndex = 0;
    library.close();
    applyTrackStop();
    hud.showToast(`Started tour: ${track.title}`);
  };

  const stopTrack = (): void => {
    activeTrack = null;
    activeStopIndex = 0;
    world.setTourLaptopClosed(false);
    hud.setActiveTrack(null, 0);
  };

  const advanceTrack = (delta: number): void => {
    if (!activeTrack) return;
    const next = activeStopIndex + delta;
    if (next < 0) return;
    if (next >= activeTrack.stops.length) {
      hud.showToast(`Completed tour: ${activeTrack.title}`);
      stopTrack();
      return;
    }
    activeStopIndex = next;
    applyTrackStop();
  };

  const handleK1 = (action: 'cw' | 'ccw' | 'press' | 'long'): void => {
    if (action === 'cw') {
      deck.turnK1(1);
      audio.playUiClick('encoder');
      recordStoryEvent('k1-used');
    } else if (action === 'ccw') {
      deck.turnK1(-1);
      audio.playUiClick('encoder');
      recordStoryEvent('k1-used');
    } else if (action === 'press') {
      deck.pressK1Short();
      audio.playUiClick('button');
      announceAchievement(achievements.recordScreenMode(deck.getSnapshot().screenMode));
      recordStoryEvent('k1-used');
      recordStoryEvent('screen-cycled');
    } else {
      deck.pressK1Long();
      audio.playUiClick('button');
      if (deck.getSnapshot().displaySleeping) {
        unlockAchievement('sleep-whisperer');
      }
      recordStoryEvent('k1-used');
    }
  };

  const handleK2 = (action: 'cw' | 'ccw' | 'press'): void => {
    if (action === 'cw') {
      deck.turnK2(1);
      audio.playUiClick('encoder');
      unlockAchievement('knob-jockey');
      const snap = deck.getSnapshot();
      const allVols = [...snap.devices.map((d) => d.volume), ...snap.sessions.map((s) => s.volume)];
      if (allVols.some((v) => v > 1.01)) {
        checkLinuxBoostAchievement(1.1);
      }
      recordStoryEvent('k2-used');
    } else if (action === 'ccw') {
      deck.turnK2(-1);
      audio.playUiClick('encoder');
      unlockAchievement('knob-jockey');
      recordStoryEvent('k2-used');
    } else {
      deck.pressK2Short();
      audio.playUiClick('button');
      unlockAchievement('knob-jockey');
      recordStoryEvent('k2-used');
    }
  };

  let lastDragSoundMs = 0;

  const handleDirectScreenAction = (
    screen: 'laptop' | 'phone',
    action: 'click' | 'wheel' | 'drag',
    uv: { u: number; v: number },
    wheelDeltaY?: number,
    lockedTarget?: { kind: 'device-slider' | 'session-slider'; targetId: string },
  ): boolean => {
    const snap = deck.getSnapshot();
    const src = screen === 'phone' ? 'web' : 'mac';

    if (action === 'drag' && lockedTarget) {
      const nextVol =
        screen === 'phone'
          ? computePhoneSliderValue(uv.u, snap.maxVolume)
          : computeLaptopSliderValue(uv.u, snap);

      if (lockedTarget.kind === 'device-slider') {
        deck.setDeviceVolume(lockedTarget.targetId, nextVol, src);
      } else {
        deck.setSessionVolume(lockedTarget.targetId, nextVol, src);
      }
      const nowMs = performance.now();
      if (nowMs - lastDragSoundMs > 55) {
        lastDragSoundMs = nowMs;
        audio.playUiClick('encoder');
      }
      unlockAchievement('screen-slider-pro');
      if (src === 'web') unlockAchievement('pocket-mixer');
      checkLinuxBoostAchievement(nextVol);
      recordStoryEvent('mixer-changed', src);
      return true;
    }

    const hit =
      screen === 'phone'
        ? hitTestPhoneScreen(uv.u, uv.v, snap, phoneRenderer.getShowPairing())
        : hitTestLaptopScreen(
            uv.u,
            uv.v,
            snap,
            currentChapter === 4 ? currentMode : 'studio',
          );

    if (hit.kind === 'none') return false;

    const wheelStep = wheelDeltaY !== undefined ? (wheelDeltaY < 0 ? 0.05 : -0.05) : 0;

    if (hit.kind === 'toggle-pairing') {
      if (action === 'click') {
        setPhonePairing(!phoneRenderer.getShowPairing());
        audio.playUiClick('button');
        return true;
      }
      return false;
    }

    if (hit.kind === 'device-mute' && hit.targetId) {
      if (action === 'click') {
        deck.toggleDeviceMute(hit.targetId, src);
        audio.playUiClick('button');
        unlockAchievement('screen-slider-pro');
        if (src === 'web') unlockAchievement('pocket-mixer');
        recordStoryEvent('mixer-changed', src);
        return true;
      }
      if (action === 'wheel') {
        const dev = snap.devices.find((d) => d.id === hit.targetId);
        if (!dev) return false;
        const nextVol = Math.max(0, Math.min(snap.maxVolume, dev.volume + wheelStep));
        deck.setDeviceVolume(dev.id, nextVol, src);
        audio.playUiClick('encoder');
        unlockAchievement('screen-slider-pro');
        if (src === 'web') unlockAchievement('pocket-mixer');
        checkLinuxBoostAchievement(nextVol);
        recordStoryEvent('mixer-changed', src);
        return true;
      }
    }

    if (hit.kind === 'session-mute' && hit.targetId) {
      if (action === 'click') {
        deck.toggleSessionMute(hit.targetId, src);
        audio.playUiClick('button');
        unlockAchievement('screen-slider-pro');
        if (src === 'web') unlockAchievement('pocket-mixer');
        recordStoryEvent('mixer-changed', src);
        return true;
      }
      if (action === 'wheel') {
        const sess = snap.sessions.find((s) => s.id === hit.targetId);
        if (!sess) return false;
        const nextVol = Math.max(0, Math.min(snap.maxVolume, sess.volume + wheelStep));
        deck.setSessionVolume(sess.id, nextVol, src);
        audio.playUiClick('encoder');
        unlockAchievement('screen-slider-pro');
        if (src === 'web') unlockAchievement('pocket-mixer');
        checkLinuxBoostAchievement(nextVol);
        recordStoryEvent('mixer-changed', src);
        return true;
      }
    }

    if (hit.kind === 'device-slider' && hit.targetId) {
      const dev = snap.devices.find((d) => d.id === hit.targetId);
      if (!dev) return false;
      const nextVol =
        action === 'wheel'
          ? Math.max(0, Math.min(snap.maxVolume, dev.volume + wheelStep))
          : Math.max(0, Math.min(snap.maxVolume, hit.value ?? dev.volume));
      deck.setDeviceVolume(dev.id, nextVol, src);
      audio.playUiClick('encoder');
      unlockAchievement('screen-slider-pro');
      if (src === 'web') unlockAchievement('pocket-mixer');
      checkLinuxBoostAchievement(nextVol);
      recordStoryEvent('mixer-changed', src);
      return true;
    }

    if (hit.kind === 'session-slider' && hit.targetId) {
      const sess = snap.sessions.find((s) => s.id === hit.targetId);
      if (!sess) return false;
      const nextVol =
        action === 'wheel'
          ? Math.max(0, Math.min(snap.maxVolume, sess.volume + wheelStep))
          : Math.max(0, Math.min(snap.maxVolume, hit.value ?? sess.volume));
      deck.setSessionVolume(sess.id, nextVol, src);
      audio.playUiClick('encoder');
      unlockAchievement('screen-slider-pro');
      if (src === 'web') unlockAchievement('pocket-mixer');
      checkLinuxBoostAchievement(nextVol);
      recordStoryEvent('mixer-changed', src);
      return true;
    }

    return false;
  };

  const handleBootAction = (
    action:
      | 'enter-bl'
      | 'upload-good'
      | 'upload-forged'
      | 'power-cut'
      | 'crash-rollback'
      | 'confirm-trial'
      | 'usb-suspend'
      | 'resync',
  ): void => {
    deck.triggerBootloaderAction(action);
    world.triggerHarnessVisual(action);
    if (action === 'upload-forged') {
      audio.playUiClick('alert');
      unlockAchievement('sig-defender');
    } else if (action === 'power-cut' || action === 'crash-rollback') {
      audio.playUiClick('alert');
      unlockAchievement('unbrickable');
    } else {
      audio.playUiClick('chime');
    }
    hud.showToast(`Boot/Link Action: ${action}`);
    recordStoryEvent('bootloader-tested', action);
  };

  const executeStepEffect = (effect: string | undefined): void => {
    if (!effect) return;
    world.triggerHarnessVisual(effect);
    switch (effect) {
      case 'boot-check':
        deck.setScreenMode('MIXER_LIST');
        deck.triggerBootloaderAction('confirm-trial');
        break;
      case 'uart-sync':
        deck.triggerBootloaderAction('resync');
        break;
      case 'vol-up':
        deck.turnK2(5);
        audio.playUiClick('encoder');
        break;
      case 'mute-toggle':
        deck.pressK2Short();
        audio.playUiClick('button');
        break;
      case 'dim-backlight':
        deck.setScreenMode('SETTINGS');
        deck.turnK1(2);
        deck.turnK2(-3);
        break;
      case 'cycle-screens':
        deck.pressK1Short();
        audio.playUiClick('button');
        break;
      case 'sleep-wake':
        deck.pressK1Long();
        window.setTimeout(() => deck.pressK1Long(), 850);
        break;
      case 'usb-suspend':
        deck.triggerBootloaderAction('usb-suspend');
        break;
      case 'enter-bl':
        deck.triggerBootloaderAction('enter-bl');
        break;
      case 'upload-good':
        deck.triggerBootloaderAction('upload-good');
        break;
      case 'upload-forged':
        deck.triggerBootloaderAction('upload-forged');
        audio.playUiClick('alert');
        break;
      case 'power-cut':
        deck.triggerBootloaderAction('power-cut');
        audio.playUiClick('alert');
        break;
      case 'crash-rollback':
        deck.triggerBootloaderAction('crash-rollback');
        audio.playUiClick('alert');
        break;
      case 'confirm-trial':
        deck.triggerBootloaderAction('confirm-trial');
        audio.playUiClick('chime');
        break;
      case 'fuzz-burst':
        deck.pushPacket(
          'host-to-deck',
          'FUZZ_CORPUS',
          '0xDF',
          '56 libFuzzer targets replaying seeds (0 crashes)',
          256,
          false,
        );
        break;
      case 'linux-boost':
        deck.setHostPlatform('Linux');
        deck.setSessionVolume('sess-music', 1.35, 'mac');
        break;
    }
  };

  const runScenario = (scenario: HarnessScenario): void => {
    stopScenario();
    if (currentChapter < 4) {
      applyChapter(4, false);
    }
    if (currentMode !== 'harness') {
      applyMode('harness', false);
    }
    runningScenario = scenario;
    runningStepIndex = 0;
    scenarioLogs = [
      `$ ${scenario.command}`,
      `[INFO] Starting "${scenario.title}" (${scenario.steps.length} steps)...`,
    ];
    harnessOverlay.setRunningState(scenario.id, 0, scenarioLogs);
    unlockAchievement('renode-pilot');
    recordStoryEvent('harness-run', scenario.id);

    if (scenario.category === 'bootloader') {
      world.flyToExhibit('bootloader-vault');
    } else if (scenario.category === 'renode-e2e') {
      world.flyToExhibit('hardware-deck');
    } else {
      world.flyToExhibit('harness-citadel');
    }

    const advanceStep = (): void => {
      if (!runningScenario || runningScenario.id !== scenario.id) return;
      const step = scenario.steps[runningStepIndex];
      if (!step) {
        scenarioLogs = [
          ...scenarioLogs,
          `[PASS] "${scenario.title}" completed with 0 failures.`,
        ];
        runningScenario = null;
        harnessOverlay.setRunningState(null, scenario.steps.length, scenarioLogs);
        audio.playUiClick('chime');
        hud.showToast(`PASS: ${scenario.title}`);
        return;
      }

      scenarioLogs = [
        ...scenarioLogs,
        `[${runningStepIndex + 1}/${scenario.steps.length}] ${step.label} — ${step.detail}`,
      ];
      harnessOverlay.setRunningState(scenario.id, runningStepIndex, scenarioLogs);
      executeStepEffect(step.effect);

      runningStepIndex += 1;
      activeScenarioTimer = window.setTimeout(advanceStep, step.durationMs);
    };

    advanceStep();
  };

  const openLibrary = (docId?: string): void => {
    world.exitPointerLock();
    library.open(docId);
    recordStoryEvent('library-opened');
  };

  // ── 3D World Engine ───────────────────────────────────────────────────────
  const world = new WorldEngine(
    canvas,
    tftRenderer.canvas,
    macRenderer.canvas,
    phoneRenderer.canvas,
    {
      onSelectExhibit: (exhibitId) => {
        if (story.getSnapshot().mode === 'title') return;
        if (exhibitId === 'grand-library') {
          openLibrary();
          return;
        }
        focusExhibit(exhibitId, true);
      },
      onSelectModule: (moduleId) => {
        if (story.getSnapshot().mode === 'title') return;
        if (currentChapter !== 3) {
          applyChapter(3, false);
        }
        inspector.close();
        world.selectModule(moduleId);
        moduleInspector.selectModule(moduleId);
        audio.playUiClick('button');
        recordStoryEvent('module-selected', moduleId);
      },
      onHoverExhibit: (exhibitId) => {
        const ex = exhibitId ? EXHIBIT_MAP[exhibitId] ?? null : null;
        hud.setHoverExhibit(ex, ex ? lastPointerPos : null);
      },
      onNearZoneChange: (exhibitId) => {
        nearExhibitId = exhibitId;
        const ex = exhibitId ? EXHIBIT_MAP[exhibitId] ?? null : null;
        hud.setNearExhibit(currentChapter >= 2 ? ex : null);
      },
      onInteractK1: (action) => handleK1(action),
      onInteractK2: (action) => handleK2(action),
      onDirectScreenAction: (screen, action, uv, wheelDeltaY, lockedTarget) => {
        if (story.getSnapshot().mode === 'title') return false;
        return handleDirectScreenAction(screen, action, uv, wheelDeltaY, lockedTarget);
      },
      onDirectHoverLabel: (label) => {
        if (label && story.getSnapshot().mode !== 'title') {
          directHoverTipEl.textContent = label;
          const clampedX = Math.min(window.innerWidth - 280, Math.max(8, lastPointerPos.x));
          const clampedY = Math.min(window.innerHeight - 48, Math.max(8, lastPointerPos.y));
          directHoverTipEl.style.left = `${clampedX}px`;
          directHoverTipEl.style.top = `${clampedY}px`;
          directHoverTipEl.classList.add('visible');
        } else {
          directHoverTipEl.classList.remove('visible');
        }
      },
      onOpenLibrary: () => openLibrary(),
      onPointerLockChange: (locked) => {
        reticleEl.classList.toggle('active', locked);
        fpsPillBtn.classList.toggle('locked', locked);
        directHoverTipEl.classList.remove('visible');
        fpsPillText.textContent = locked
          ? 'FPS Mouse Look Active · Scroll over Knobs/Screens to Mix · [Esc] Release Cursor'
          : 'Click scene or press [F] for FPS Mouse Look · Scroll over knobs & screens';
        if (!locked) {
          targetLabelEl.classList.remove('visible');
          reticleEl.classList.remove('has-target');
        }
      },
      onCrosshairTargetChange: (label) => {
        if (label) {
          targetLabelEl.textContent = label;
          targetLabelEl.classList.add('visible');
          reticleEl.classList.add('has-target');
        } else {
          targetLabelEl.classList.remove('visible');
          reticleEl.classList.remove('has-target');
        }
      },
    },
  );

  fpsPillBtn.addEventListener('click', () => {
    world.requestPointerLock();
  });

  // ── UI Controllers ────────────────────────────────────────────────────────
  const hud = new HudController(hudRoot, EXHIBITS, BOARDS, LEARNING_TRACKS, {
    onChapterChange: (chapter) => applyChapter(chapter, true),
    onModeChange: (mode) => applyMode(mode, true),
    onToggleAudio: () => toggleAudio(),
    onOpenLibrary: () => openLibrary(),
    onFlyToExhibit: (exhibitId) => focusExhibit(exhibitId, true),
    onStartTrack: (trackId) => startTrack(trackId),
    onStopTrack: () => stopTrack(),
    onAdvanceTrack: (delta) => advanceTrack(delta),
    onK1: (action) => handleK1(action),
    onK2: (action) => handleK2(action),
    onSelectBoard: (boardId: BoardId) => {
      deck.selectBoard(boardId);
      audio.playUiClick('chime');
      hud.showToast(`Swapped MCU board to ${boardId}`);
      announceAchievement(achievements.recordBoard(boardId));
      recordStoryEvent('board-swapped', boardId);
    },
    onSelectPlatform: (platform) => {
      deck.setHostPlatform(platform);
      audio.playUiClick('button');
      hud.showToast(
        platform === 'Linux'
          ? 'Host OS: Linux PipeWire/PulseAudio on Dell XPS (150% boost enabled!)'
          : platform === 'Windows'
            ? 'Host OS: Windows 11 WinUI 3 on Dell XPS 14/16'
            : 'Host OS: macOS SwiftUI on MacBook Pro 16"',
      );
      announceAchievement(achievements.recordPlatform(platform));
      recordStoryEvent('platform-switched', platform);
    },
    onTogglePhonePairing: () => {
      setPhonePairing(!phoneRenderer.getShowPairing());
      audio.playUiClick('button');
    },
  });

  const moduleInspector = new ModuleInspector(moduleRoot, COMPOSABLE_MODULES, {
    onClose: () => {
      world.selectModule(null);
      moduleInspector.selectModule(null);
    },
    onSelectModule: (moduleId) => {
      world.selectModule(moduleId);
      moduleInspector.selectModule(moduleId);
      if (moduleId) {
        audio.playUiClick('button');
        recordStoryEvent('module-selected', moduleId);
      }
    },
    onRunModuleTests: (moduleId) => runModuleUnitTests(moduleId),
  });

  const inspector = new InspectorPanel(
    inspectorRoot,
    EXHIBIT_MAP,
    DOCS_INDEX,
    BOARDS,
    {
      onClose: () => inspector.close(),
      onSelectExhibit: (exhibitId) => focusExhibit(exhibitId, true),
      onOpenDocInLibrary: (docId) => {
        inspector.close();
        openLibrary(docId);
      },
      onSetSessionVolume: (sessionId, vol) => {
        const src =
          inspector.getCurrentExhibitId() === 'web-mixer-island' ? 'web' : 'mac';
        deck.setSessionVolume(sessionId, vol, src);
        if (src === 'web') unlockAchievement('pocket-mixer');
        checkLinuxBoostAchievement(vol);
        recordStoryEvent('mixer-changed', src);
      },
      onToggleSessionMute: (sessionId) => {
        const src =
          inspector.getCurrentExhibitId() === 'web-mixer-island' ? 'web' : 'mac';
        deck.toggleSessionMute(sessionId, src);
        audio.playUiClick('button');
        if (src === 'web') unlockAchievement('pocket-mixer');
        recordStoryEvent('mixer-changed', src);
      },
      onSetDeviceVolume: (deviceId, vol) => {
        const src =
          inspector.getCurrentExhibitId() === 'web-mixer-island' ? 'web' : 'mac';
        deck.setDeviceVolume(deviceId, vol, src);
        if (src === 'web') unlockAchievement('pocket-mixer');
        checkLinuxBoostAchievement(vol);
        recordStoryEvent('mixer-changed', src);
      },
      onToggleDeviceMute: (deviceId) => {
        const src =
          inspector.getCurrentExhibitId() === 'web-mixer-island' ? 'web' : 'mac';
        deck.toggleDeviceMute(deviceId, src);
        audio.playUiClick('button');
        if (src === 'web') unlockAchievement('pocket-mixer');
        recordStoryEvent('mixer-changed', src);
      },
      onSelectBoard: (boardId) => {
        deck.selectBoard(boardId);
        audio.playUiClick('chime');
        announceAchievement(achievements.recordBoard(boardId));
        recordStoryEvent('board-swapped', boardId);
      },
      onSelectPlatform: (platform) => {
        deck.setHostPlatform(platform);
        audio.playUiClick('button');
        announceAchievement(achievements.recordPlatform(platform));
        recordStoryEvent('platform-switched', platform);
      },
      onTriggerBootloader: (action) => handleBootAction(action),
      onTogglePhonePairing: () => {
        setPhonePairing(!phoneRenderer.getShowPairing());
        audio.playUiClick('button');
      },
    },
  );

  const library = new LibraryModal(
    libraryRoot,
    librarian,
    DOCS_INDEX,
    LEARNING_TRACKS,
    {
      onClose: () => library.close(),
      onFlyToExhibit: (exhibitId) => {
        library.close();
        focusExhibit(exhibitId, true);
      },
      onStartTrack: (trackId) => startTrack(trackId),
      onAskLibrarian: () => {
        unlockAchievement('library-scholar');
        recordStoryEvent('librarian-asked');
      },
    },
  );

  const harnessOverlay = new HarnessOverlay(
    harnessRoot,
    HARNESS_SCENARIOS,
    DEPENDENCY_NODES,
    DEPENDENCY_EDGES,
    {
      onRunScenario: (scenario) => runScenario(scenario),
      onStopScenario: () => stopScenario(),
      onTriggerBootAction: (action) => handleBootAction(action),
      onSelectDependencyNode: (nodeId) => {
        world.highlightDependencyNode(nodeId);
        harnessOverlay.setSelectedDepNode(nodeId);
      },
      onFlyToExhibit: (exhibitId) => focusExhibit(exhibitId, true),
    },
  );

  const storyOverlay = new StoryOverlay(
    storyRoot,
    STORY_MISSIONS,
    {
      onStartCampaign: () => {
        story.startCampaign();
        audio.playUiClick('chime');
      },
      onRestartCampaign: () => {
        story.restartCampaign();
        audio.playUiClick('chime');
      },
      onEnterSandbox: () => {
        story.enterSandbox();
        hud.showToast('Sandbox Mode — explore freely or press [J] to return to the Story!');
      },
      onReturnToStory: () => {
        story.returnToStory();
      },
      onAdvanceBeat: () => {
        story.advanceBeat();
        audio.playUiClick('encoder');
      },
      onPrevBeat: () => {
        story.prevBeat();
        audio.playUiClick('encoder');
      },
      onAnswerQuiz: (optionIndex) => {
        const correct = story.answerQuiz(optionIndex);
        audio.playUiClick(correct ? 'chime' : 'alert');
      },
      onNextMission: () => {
        inspector.close();
        story.nextMission();
        audio.playUiClick('chime');
      },
      onJumpToMission: (index) => {
        inspector.close();
        story.jumpToMission(index);
        audio.playUiClick('button');
      },
      onFlyToWaypoint: () => {
        const m = story.getSnapshot().mission;
        world.flyToPosition(m.cameraPos, m.cameraLookAt, 1.15);
      },
      onOpenLibrary: () => openLibrary(),
      onResetAll: () => {
        stopScenario();
        clearModuleTestTimers();
        inspector.close();
        library.close();
        world.selectModule(null);
        moduleInspector.selectModule(null);
        phoneRenderer.setShowPairing(false);
        world.setPhoneShowingPairing(false);
        deck.setHostPlatform('macOS');
        deck.selectBoard('stm32f411ce_blackpill');
        deck.setScreenMode('MIXER_LIST');
        deck.triggerBootloaderAction('confirm-trial');
        achievements.reset();
        achievements.recordScreenMode(deck.getSnapshot().screenMode);
        achievements.recordBoard(deck.getSnapshot().activeBoard);
        achievements.recordPlatform(deck.getSnapshot().hostPlatform);
        lastStagedMissionId = null;
        story.restartCampaign();
        audio.playUiClick('chime');
        hud.showToast('Started fresh — all missions and achievements cleared!');
      },
    },
    ACHIEVEMENTS,
  );

  storyOverlay.updateAchievements(achievements.getSnapshot());
  achievements.subscribe((achSnap) => {
    storyOverlay.updateAchievements(achSnap);
  });

  const computeDistanceToWaypoint = (snap: StorySnapshot): number | undefined => {
    if (snap.mode !== 'story' || snap.allMissionsComplete) return undefined;
    const p = world.getPlayerPosition();
    const wp = snap.mission.waypointPosition;
    return Math.hypot(p.x - wp.x, p.z - wp.z);
  };

  story.subscribe((snap) => {
    stageMission(snap);
    storyOverlay.render(snap, computeDistanceToWaypoint(snap));
  });

  // ── Global Keyboard Shortcuts ─────────────────────────────────────────────
  window.addEventListener('keydown', (ev) => {
    if (isEditableTarget(ev.target)) return;

    if (ev.key === 'Escape') {
      if (storyOverlay.isMissionLogOpen()) {
        storyOverlay.closeMissionLog();
      } else if (library.isOpen()) {
        library.close();
      } else if (inspector.isOpen()) {
        inspector.close();
      } else if (moduleInspector.isOpen()) {
        world.selectModule(null);
        moduleInspector.selectModule(null);
      }
      return;
    }

    if (library.isOpen() || story.getSnapshot().mode === 'title') return;

    switch (ev.key.toLowerCase()) {
      case 'j':
        ev.preventDefault();
        world.exitPointerLock();
        storyOverlay.toggleMissionLog();
        break;
      case '1':
        applyChapter(1, true);
        break;
      case '2':
        applyChapter(2, true);
        break;
      case '3':
        applyChapter(3, true);
        break;
      case '4':
        applyChapter(4, true);
        break;
      case 'f':
        if (world.isPointerLocked()) {
          world.exitPointerLock();
        } else {
          world.requestPointerLock();
        }
        break;
      case 'l':
        ev.preventDefault();
        openLibrary();
        break;
      case 'm':
        toggleAudio();
        break;
      case 'e':
        if (nearExhibitId && currentChapter >= 2) {
          world.exitPointerLock();
          if (nearExhibitId === 'grand-library') {
            openLibrary();
          } else {
            focusExhibit(nearExhibitId, true);
          }
        }
        break;
    }
  });

  window.addEventListener('resize', () => world.resize());

  // ── Main Frame Loop ───────────────────────────────────────────────────────
  let prevTime = performance.now();
  let uiAccum = 0;

  world.setChapter(1);
  moduleInspector.setVisible(false);
  harnessOverlay.setMode('studio');

  const initialStorySnap = story.getSnapshot();
  stageMission(initialStorySnap);
  storyOverlay.render(initialStorySnap, computeDistanceToWaypoint(initialStorySnap));

  const initialSnap = deck.getSnapshot();
  tftRenderer.render(initialSnap, 0, false);
  macRenderer.render(initialSnap, currentMode, 0);
  phoneRenderer.render(initialSnap, 0);
  hud.update(initialSnap, currentMode, currentChapter);

  const frame = (now: number): void => {
    const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
    prevTime = now;
    const elapsedSec = now / 1000;

    const livePeaks = audio.isRunning() ? audio.samplePeaks() : undefined;
    deck.tick(dt, livePeaks);
    const snap = deck.getSnapshot();

    if (audio.isRunning()) {
      audio.syncFromSnapshot(snap);
    }

    // Render live canvas textures & HUD at ~30fps cadence
    uiAccum += dt;
    if (uiAccum >= 0.033) {
      uiAccum = 0;
      tftRenderer.render(snap, elapsedSec, currentChapter === 4 && currentMode === 'harness');
      macRenderer.render(snap, currentChapter === 4 ? currentMode : 'studio', elapsedSec);
      phoneRenderer.render(snap, elapsedSec);
      hud.update(snap, currentMode, currentChapter);
      if (inspector.isOpen()) {
        inspector.updateLive(snap);
      }
      const sSnap = story.getSnapshot();
      if (sSnap.mode === 'story' && !sSnap.allMissionsComplete) {
        storyOverlay.render(sSnap, computeDistanceToWaypoint(sSnap));
      }
    }

    world.update(dt, snap);
    window.requestAnimationFrame(frame);
  };

  window.requestAnimationFrame(frame);
}

bootstrap();
