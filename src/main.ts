import './styles/main.css';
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
import { StudioAudioEngine } from './sim/audioEngine.ts';
import { LibrarianEngine } from './sim/librarian.ts';
import { MacScreenRenderer } from './sim/macScreenRenderer.ts';
import { TftScreenRenderer } from './sim/tftRenderer.ts';
import { VirtualDeckSim } from './sim/virtualDeck.ts';
import type {
  BoardId,
  HarnessScenario,
  LearningTrack,
  WorldMode,
} from './types.ts';
import { HarnessOverlay } from './ui/HarnessOverlay.ts';
import { HudController } from './ui/HudController.ts';
import { InspectorPanel } from './ui/InspectorPanel.ts';
import { LibraryModal } from './ui/LibraryModal.ts';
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
  const hudRoot = document.getElementById('hud-root');
  const inspectorRoot = document.getElementById('inspector-root');
  const libraryRoot = document.getElementById('library-root');
  const harnessRoot = document.getElementById('harness-root');

  if (!canvas || !hudRoot || !inspectorRoot || !libraryRoot || !harnessRoot) {
    throw new Error('VMX Deck Explorer mount roots are missing from index.html');
  }

  // ── Core Simulation, Audio & Renderers ────────────────────────────────────
  const deck = new VirtualDeckSim();
  const audio = new StudioAudioEngine();
  const tftRenderer = new TftScreenRenderer();
  const macRenderer = new MacScreenRenderer();
  const librarian = new LibrarianEngine();

  let currentMode: WorldMode = 'studio';
  let nearExhibitId: string | null = null;
  let lastPointerPos = { x: window.innerWidth * 0.5, y: window.innerHeight * 0.5 };

  // Guided Tour state
  let activeTrack: LearningTrack | null = null;
  let activeStopIndex = 0;

  // Automation Harness Scenario Runner state
  let activeScenarioTimer: number | null = null;
  let runningScenario: HarnessScenario | null = null;
  let runningStepIndex = 0;
  let scenarioLogs: string[] = [];

  window.addEventListener('pointermove', (ev) => {
    lastPointerPos = { x: ev.clientX, y: ev.clientY };
  });

  // ── Helpers for Mode, Audio, Tracks & Scenarios ───────────────────────────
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

  const applyMode = (mode: WorldMode, announce = true): void => {
    currentMode = mode;
    world.setMode(mode);
    harnessOverlay.setMode(mode);
    hud.update(deck.getSnapshot(), currentMode);
    if (announce) {
      const label =
        mode === 'studio'
          ? 'Studio Desk Mode — Live Hardware, MacBook & Spatial Audio'
          : mode === 'harness'
            ? 'Renode & Automation Harness Lab — Digital Twins, Bootloader & Fuzzers'
            : 'CMake Build Foundry — Triple-Toolchain & Dependency Graph';
      hud.showToast(label);
    }
  };

  const toggleAudio = (): void => {
    if (audio.isRunning()) {
      audio.stop();
      deck.setAudioRunning(false);
      hud.showToast('Studio Audio paused (synthetic visual peaks remain active)');
    } else {
      audio.start();
      audio.syncFromSnapshot(deck.getSnapshot());
      deck.setAudioRunning(audio.isRunning());
      audio.playUiClick('chime');
      hud.showToast('Live Web Audio running — turn K2 or move MacBook sliders to mix!');
    }
  };

  const focusExhibit = (exhibitId: string, openInspector = true): void => {
    const ex = EXHIBIT_MAP[exhibitId];
    if (!ex) return;
    world.flyToExhibit(exhibitId);
    if (openInspector) {
      inspector.open(exhibitId, deck.getSnapshot());
    }
  };

  const applyTrackStop = (): void => {
    if (!activeTrack) return;
    const stop = activeTrack.stops[activeStopIndex];
    if (!stop) return;
    if (stop.worldMode !== currentMode) {
      applyMode(stop.worldMode, false);
    }
    world.flyToExhibit(stop.exhibitId);
    hud.setActiveTrack(activeTrack, activeStopIndex);
    inspector.open(stop.exhibitId, deck.getSnapshot());
  };

  const startTrack = (trackId: string): void => {
    const track = LEARNING_TRACKS.find((t) => t.id === trackId) ?? null;
    if (!track) return;
    activeTrack = track;
    activeStopIndex = 0;
    library.close();
    applyTrackStop();
    hud.showToast(`Started tour: ${track.title}`);
  };

  const stopTrack = (): void => {
    activeTrack = null;
    activeStopIndex = 0;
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
    } else if (action === 'ccw') {
      deck.turnK1(-1);
      audio.playUiClick('encoder');
    } else if (action === 'press') {
      deck.pressK1Short();
      audio.playUiClick('button');
    } else {
      deck.pressK1Long();
      audio.playUiClick('button');
    }
  };

  const handleK2 = (action: 'cw' | 'ccw' | 'press'): void => {
    if (action === 'cw') {
      deck.turnK2(1);
      audio.playUiClick('encoder');
    } else if (action === 'ccw') {
      deck.turnK2(-1);
      audio.playUiClick('encoder');
    } else {
      deck.pressK2Short();
      audio.playUiClick('button');
    }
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
    if (action === 'upload-forged' || action === 'power-cut' || action === 'crash-rollback') {
      audio.playUiClick('alert');
    } else {
      audio.playUiClick('chime');
    }
    hud.showToast(`Boot/Link Action: ${action}`);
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

  // ── 3D World Engine ───────────────────────────────────────────────────────
  const world = new WorldEngine(
    canvas,
    tftRenderer.canvas,
    macRenderer.canvas,
    {
      onSelectExhibit: (exhibitId) => {
        if (exhibitId === 'grand-library') {
          library.open();
          return;
        }
        focusExhibit(exhibitId, true);
      },
      onHoverExhibit: (exhibitId) => {
        const ex = exhibitId ? EXHIBIT_MAP[exhibitId] ?? null : null;
        hud.setHoverExhibit(ex, ex ? lastPointerPos : null);
      },
      onNearZoneChange: (exhibitId) => {
        nearExhibitId = exhibitId;
        const ex = exhibitId ? EXHIBIT_MAP[exhibitId] ?? null : null;
        hud.setNearExhibit(ex);
      },
      onInteractK1: (action) => handleK1(action),
      onInteractK2: (action) => handleK2(action),
      onOpenLibrary: () => library.open(),
    },
  );

  // ── UI Controllers ────────────────────────────────────────────────────────
  const hud = new HudController(hudRoot, EXHIBITS, BOARDS, LEARNING_TRACKS, {
    onModeChange: (mode) => applyMode(mode, true),
    onToggleAudio: () => toggleAudio(),
    onOpenLibrary: () => library.open(),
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
    },
    onSelectPlatform: (platform) => {
      deck.setHostPlatform(platform);
      audio.playUiClick('button');
      hud.showToast(
        platform === 'Linux'
          ? 'Host OS: Linux PipeWire/PulseAudio (150% volume boost enabled!)'
          : `Host OS: ${platform} (0–100% volume range)`,
      );
    },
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
        library.open(docId);
      },
      onSetSessionVolume: (sessionId, vol) => {
        deck.setSessionVolume(sessionId, vol, 'mac');
      },
      onToggleSessionMute: (sessionId) => {
        deck.toggleSessionMute(sessionId, 'mac');
        audio.playUiClick('button');
      },
      onSetDeviceVolume: (deviceId, vol) => {
        deck.setDeviceVolume(deviceId, vol, 'mac');
      },
      onToggleDeviceMute: (deviceId) => {
        deck.toggleDeviceMute(deviceId, 'mac');
        audio.playUiClick('button');
      },
      onSelectBoard: (boardId) => {
        deck.selectBoard(boardId);
        audio.playUiClick('chime');
      },
      onSelectPlatform: (platform) => {
        deck.setHostPlatform(platform);
        audio.playUiClick('button');
      },
      onTriggerBootloader: (action) => handleBootAction(action),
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

  // ── Global Keyboard Shortcuts ─────────────────────────────────────────────
  window.addEventListener('keydown', (ev) => {
    if (isEditableTarget(ev.target)) return;

    if (ev.key === 'Escape') {
      if (library.isOpen()) {
        library.close();
      } else if (inspector.isOpen()) {
        inspector.close();
      }
      return;
    }

    if (library.isOpen()) return;

    switch (ev.key.toLowerCase()) {
      case '1':
        applyMode('studio', true);
        break;
      case '2':
        applyMode('harness', true);
        break;
      case '3':
        applyMode('foundry', true);
        break;
      case 'l':
        ev.preventDefault();
        library.open();
        break;
      case 'm':
        toggleAudio();
        break;
      case 'e':
        if (nearExhibitId) {
          if (nearExhibitId === 'grand-library') {
            library.open();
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

  // Initial draw
  const initialSnap = deck.getSnapshot();
  tftRenderer.render(initialSnap, 0, false);
  macRenderer.render(initialSnap, currentMode, 0);
  hud.update(initialSnap, currentMode);
  hud.showToast(
    'Welcome to VMX Deck Explorer! Click any exhibit, press [L] for the Library, or turn on Live Audio.',
  );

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

    // Render live canvas textures at ~30fps cadence for crisp performance
    uiAccum += dt;
    if (uiAccum >= 0.033) {
      uiAccum = 0;
      tftRenderer.render(snap, elapsedSec, currentMode === 'harness');
      macRenderer.render(snap, currentMode, elapsedSec);
      hud.update(snap, currentMode);
      if (inspector.isOpen()) {
        inspector.updateLive(snap);
      }
    }

    world.update(dt, snap);
    window.requestAnimationFrame(frame);
  };

  window.requestAnimationFrame(frame);
}

bootstrap();
