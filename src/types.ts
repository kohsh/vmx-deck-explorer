export type WorldMode = 'studio' | 'harness' | 'foundry';

export type ChapterId = 1 | 2 | 3 | 4;

export interface ComposableModuleSpec {
  id: string;
  cmakeTarget: string;
  displayName: string;
  repo: RepoId;
  tier: 0 | 1 | 2 | 3 | 4; // 4 = top UI, 0 = bottom HAL/codec foundation
  tierLabel: string;
  language: string;
  color: string;
  summary: string;
  publicContract: string[];
  privateHidden: string[];
  dependsOn: string[];
  testDoubles: string[];
  unitSuites: string[];
  fuzzTargets: string[];
  sampleAssertions: {
    suite: string;
    caseName: string;
    detail: string;
  }[];
  sourcePath: string;
}

export type RepoId = 'vmx-deck' | 'vmx' | 'embr' | 'third-party';

export type BoardId =
  | 'stm32f411ce_blackpill'
  | 'stm32g474ce_weact'
  | 'rp2350_pico2_arm'
  | 'rp2350_pico2_riscv'
  | 'esp32p4_pico'
  | 'esp32s3_feather';

export type FirmwareScreenMode =
  | 'MIXER_LIST'
  | 'FOCUS_VU'
  | 'FADER_BANK'
  | 'SETTINGS'
  | 'DIAGNOSTICS';

export type BootloaderState =
  | 'APP_CONFIRMED'
  | 'BOOTLOADER_READY'
  | 'ERASING'
  | 'UPLOADING'
  | 'VERIFYING_ED25519'
  | 'TRIAL_10S'
  | 'ROLLBACK_RECOVERY'
  | 'SIGNATURE_REJECTED';

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface BoardSpec {
  id: BoardId;
  name: string;
  shortName: string;
  mcu: string;
  isa: string;
  clockMHz: number;
  flash: string;
  ram: string;
  boardHexId: string;
  releaseTag: string;
  pcbColor: number;
  accentColor: number;
  usbKind: string;
  flashMethod: string;
  displayPins: string;
  encoder1Pins: string;
  encoder2Pins: string;
  ledPin: string;
  uartPins: string;
  bootLayout: string;
  physicalVerified: boolean;
  notes: string;
}

export interface AudioSessionState {
  id: string;
  handle: number;
  name: string;
  appCategory: 'music' | 'browser' | 'call' | 'game' | 'system';
  deviceId: string;
  volume: number; // 0.0 to maxVolume (1.0 or 1.5)
  muted: boolean;
  peak: number; // 0.0 to 1.0
  peakHold: number; // 0.0 to 1.0
  pid: number;
  isSystemSounds: boolean;
  controlCapability: 'Full' | 'PendingAuthorization' | 'Unsupported';
  synthColor: string;
  description: string;
}

export interface AudioDeviceState {
  id: string;
  handle: number;
  name: string;
  isDefault: boolean;
  volume: number;
  muted: boolean;
  peak: number;
  peakHold: number;
  state: 'Active' | 'Disabled' | 'Unplugged';
}

export interface WirePacketEvent {
  id: number;
  timestampMs: number;
  direction: 'host-to-deck' | 'deck-to-host' | 'web-to-host' | 'host-to-web';
  msgType: string;
  msgHex: string;
  seq: number;
  summary: string;
  bytes: number;
  encrypted: boolean;
}

export interface VirtualDeckSnapshot {
  devices: AudioDeviceState[];
  sessions: AudioSessionState[];
  selectedIndex: number; // index into flattened [devices + sessions]
  screenMode: FirmwareScreenMode;
  diagnosticsPage: number; // 0..4 (5 pages)
  settingsIndex: number; // 0..3
  peakRateMs: number; // 20, 50, 100, or 0 (Off)
  volumeStepPct: number; // 1, 2, or 5
  backlightPct: number; // 10..100
  displaySleeping: boolean;
  maxVolume: number; // 1.0 (macOS/Win) or 1.5 (Linux PipeWire boost)
  hostPlatform: 'macOS' | 'Windows' | 'Linux';
  activeBoard: BoardId;
  linkState: 'READY' | 'SYNCING' | 'HANDSHAKING' | 'BOOTLOADER' | 'SUSPENDED';
  bootloaderState: BootloaderState;
  bootloaderProgress: number; // 0..100
  bootloaderMessage: string;
  pairingCode: string;
  hostKeyFingerprint: string;
  webClientsConnected: number;
  audioRunning: boolean;
  stripDiffSavingsPct: number;
  recentPackets: WirePacketEvent[];
  k1Angle: number;
  k2Angle: number;
}

export interface ExhibitSection {
  heading: string;
  body: string;
  bullets?: string[];
  codeSnippet?: string;
}

export interface ExhibitNode {
  id: string;
  title: string;
  subtitle: string;
  repo: RepoId;
  zone:
    | 'macbook'
    | 'hardware-deck'
    | 'usb-bridge'
    | 'web-mixer'
    | 'vmx-pavilion'
    | 'embr-pavilion'
    | 'library'
    | 'harness-lab';
  position: Vec3Tuple;
  cameraOffset: Vec3Tuple;
  color: string;
  tags: string[];
  summary: string;
  keyPaths: string[];
  sections: ExhibitSection[];
  relatedExhibitIds: string[];
  relatedDocIds: string[];
  modes?: WorldMode[];
}

export interface DocEntry {
  id: string;
  title: string;
  repo: RepoId;
  category:
    | 'Overview'
    | 'Architecture'
    | 'Hardware & Boards'
    | 'Platform Backends'
    | 'Protocol & Security'
    | 'Bootloader'
    | 'Testing & Fuzzing'
    | 'Emulation & Twins'
    | 'Build & Tooling'
    | 'Modules & API';
  filePath: string;
  summary: string;
  highlights: string[];
  tags: string[];
  relatedExhibitId?: string;
}

export interface LearningTrack {
  id: string;
  title: string;
  description: string;
  estimatedMinutes: number;
  stops: {
    exhibitId: string;
    worldMode: WorldMode;
    narration: string;
  }[];
}

export interface DependencyEdge {
  from: string;
  to: string;
  visibility: 'PUBLIC' | 'PRIVATE' | 'RUNTIME' | 'TOOLCHAIN';
  note: string;
}

export interface HarnessScenario {
  id: string;
  title: string;
  category: 'renode-e2e' | 'bootloader' | 'fuzzing' | 'integration';
  repo: RepoId;
  command: string;
  summary: string;
  steps: {
    label: string;
    detail: string;
    durationMs: number;
    effect?:
      | 'boot-check'
      | 'uart-sync'
      | 'vol-up'
      | 'mute-toggle'
      | 'dim-backlight'
      | 'cycle-screens'
      | 'sleep-wake'
      | 'usb-suspend'
      | 'enter-bl'
      | 'upload-good'
      | 'upload-forged'
      | 'power-cut'
      | 'crash-rollback'
      | 'confirm-trial'
      | 'fuzz-burst'
      | 'linux-boost';
  }[];
}

export interface LibrarianResponse {
  answer: string;
  matchedDocs: DocEntry[];
  matchedExhibits: ExhibitNode[];
  suggestedQuestions: string[];
}
