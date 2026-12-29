export type AchievementCategory =
  | 'Desk & UI'
  | 'Hardware & Wire'
  | 'Architecture & Tests'
  | 'Security & Verification';

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  hint: string;
  icon: string;
  category: AchievementCategory;
}

export const ACHIEVEMENT_CATEGORIES: readonly AchievementCategory[] = [
  'Desk & UI',
  'Hardware & Wire',
  'Architecture & Tests',
  'Security & Verification',
] as const;

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'dj-soundcheck',
    title: 'Studio Soundcheck',
    description: 'Enable Live Web Audio and mix 5 running apps in real time.',
    hint: 'Click "Start Live Audio" in the top HUD bar to synthesize all 5 desktop app audio stems.',
    icon: '🎧',
    category: 'Desk & UI',
  },
  {
    id: 'cross-os-switcher',
    title: 'Bilingual Desktop',
    description:
      'Switch between the MacBook Pro (macOS SwiftUI) and Dell XPS (Windows 11 WinUI 3).',
    hint: 'Toggle between macOS and Windows in the Host OS selector on the Desk HUD or Laptop Inspector.',
    icon: '💻',
    category: 'Desk & UI',
  },
  {
    id: 'screen-slider-pro',
    title: 'Direct-Touch Mixer',
    description:
      'Adjust a volume directly on the 3D Laptop or 3D Phone screen with mouse or scroll wheel.',
    hint: 'Aim at a volume slider right on the 3D Laptop or 3D Phone display and drag or scroll your mouse wheel.',
    icon: '🎚️',
    category: 'Desk & UI',
  },
  {
    id: 'pocket-mixer',
    title: 'Pocket Control',
    description:
      'Control host audio from the Mobile Web Mixer (vmxdeck_web_client.wasm).',
    hint: 'Adjust a slider or mute button via the 3D Smartphone Web Mixer or its Inspector panel.',
    icon: '📱',
    category: 'Desk & UI',
  },
  {
    id: 'qr-trust-anchor',
    title: 'Host-Key Pinned',
    description:
      'Inspect the 6-digit X25519 Pairing screen on the Mobile Web Mixer.',
    hint: 'Click "Show Pairing QR" on the Mobile Web Mixer exhibit or HUD to inspect the X25519 host key.',
    icon: '🔐',
    category: 'Security & Verification',
  },
  {
    id: 'knob-jockey',
    title: 'Tactile Encoder Pro',
    description:
      'Turn the 3D Hardware Deck K2 volume knob directly with the scroll wheel or click.',
    hint: 'Hover over the K2 rotary encoder on the 3D VMX Deck hardware and scroll or click to adjust volume.',
    icon: '🎛️',
    category: 'Hardware & Wire',
  },
  {
    id: 'screen-tour',
    title: '5-Screen Firmware Master',
    description:
      'Cycle through all 5 GMT020-02 TFT screens (MIXER_LIST, FOCUS_VU, FADER_BANK, SETTINGS, DIAGNOSTICS).',
    hint: 'Short-press K1 on the Hardware Deck (or HUD mini-console) to visit all 5 firmware display modes.',
    icon: '🖥️',
    category: 'Hardware & Wire',
  },
  {
    id: 'sleep-whisperer',
    title: 'Display Sleep Saver',
    description:
      'Put the Hardware Deck TFT into sleep mode via K1 long-press (700 ms).',
    hint: 'Use the K1 Long (700ms) control on the Hardware Deck or mini-console to sleep the ST7789V3 TFT.',
    icon: '🌙',
    category: 'Hardware & Wire',
  },
  {
    id: 'packet-spotter',
    title: 'COBS Wire Tap',
    description:
      'Inspect the glowing USB-C UQ1.15 packet highway between Laptop and Deck.',
    hint: 'Enter Chapter 2 and click the glowing USB-C Wire Bridge connecting the Laptop to the VMX Deck.',
    icon: '⚡',
    category: 'Hardware & Wire',
  },
  {
    id: 'linux-150-boost',
    title: 'Crank It to 150%',
    description:
      'Switch to Linux PipeWire (dlopen("libpulse.so.0")) and boost a channel above 100%.',
    hint: 'Switch Host OS to Linux, then push any audio channel past 100% (up to 150% boost).',
    icon: '🚀',
    category: 'Desk & UI',
  },
  {
    id: 'silicon-swapper',
    title: 'Six-Board Polyglot',
    description:
      'Hot-swap across at least 3 different MCU boards (STM32, RP2350, ESP32).',
    hint: 'Use the MCU Board selector in the HUD or Hardware Deck Inspector to test 3 distinct target boards.',
    icon: '🔌',
    category: 'Hardware & Wire',
  },
  {
    id: 'module-surgeon',
    title: 'Humble Object Surgeon',
    description:
      'Pull out a Composable Module onto the Isolated Test Pedestal and run its unit tests.',
    hint: 'In Chapter 3, click any module block in the Composable Stack and click "Run Isolated Unit Tests".',
    icon: '🧪',
    category: 'Architecture & Tests',
  },
  {
    id: 'embr-explorer',
    title: 'Embr Foundation Builder',
    description:
      'Run isolated tests on an embr core module (embr::hal, embr::os, embr::drv, embr::link, or embr::boot).',
    hint: 'Select any purple embr foundation layer module in Chapter 3 and run its unit test suite.',
    icon: '🧱',
    category: 'Architecture & Tests',
  },
  {
    id: 'sig-defender',
    title: 'Ed25519 Gatekeeper',
    description:
      'Defend the Bootloader Vault against a Forged Signature attack (E14).',
    hint: 'Open the Bootloader Vault or Harness Lab and trigger "Forged Sig (E14)" to watch Ed25519 reject it.',
    icon: '🛡️',
    category: 'Security & Verification',
  },
  {
    id: 'unbrickable',
    title: 'Unbrickable Rollback',
    description:
      'Survive a Mid-Upload Power Cut or Watchdog Crash-Loop Rollback.',
    hint: 'Trigger "Power Cut" or "Crash-Loop Rollback" on the Bootloader Vault to verify A/B slot recovery.',
    icon: '🔄',
    category: 'Security & Verification',
  },
  {
    id: 'renode-pilot',
    title: 'Zero-Hardware HIL Pilot',
    description:
      'Run an automated Renode Digital Twin harness scenario in Chapter 4.',
    hint: 'Switch to Chapter 4 Harness Lab and launch any automated Renode or bootloader verification scenario.',
    icon: '🤖',
    category: 'Security & Verification',
  },
  {
    id: 'library-scholar',
    title: 'Scholar of the Stack',
    description:
      'Ask Aria the Librarian a technical question in the Grand Documentation Library.',
    hint: 'Press [L] or visit the Grand Documentation Library and ask Aria a question about the stack.',
    icon: '📚',
    category: 'Architecture & Tests',
  },
  {
    id: 'day-one-grad',
    title: 'VMX Deck Systems Architect',
    description:
      'Complete all 12 Day-One onboarding missions from desk to silicon.',
    hint: 'Finish all 12 missions across Acts I–V of the Day-One Onboarding Story to graduate.',
    icon: '🏆',
    category: 'Architecture & Tests',
  },
];

export const ACHIEVEMENT_MAP: Readonly<Record<string, AchievementDef>> =
  Object.fromEntries(ACHIEVEMENTS.map((ach) => [ach.id, ach]));
