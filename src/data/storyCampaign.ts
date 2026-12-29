import type { ChapterId, Vec3Tuple, WorldMode } from '../types';

export type StoryEventType =
  | 'audio-started'
  | 'mixer-changed'
  | 'platform-switched'
  | 'k1-used'
  | 'k2-used'
  | 'screen-cycled'
  | 'exhibit-inspected'
  | 'phone-pairing-toggled'
  | 'board-swapped'
  | 'module-selected'
  | 'module-tested'
  | 'bootloader-tested'
  | 'harness-run'
  | 'library-opened'
  | 'librarian-asked';

export interface StoryDialogueBeat {
  speaker: string;
  role: string;
  text: string;
  callout?: string;
}

export interface StoryObjective {
  id: string;
  label: string;
  hint: string;
  eventType: StoryEventType;
  /** Optional match value (e.g. 'macbook-host', 'Linux', 'mod-server-core', or prefix/wildcard) */
  matchValue?: string;
}

export interface StoryKnowledgeCheck {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface StoryMission {
  id: string;
  number: number; // 1..12
  actNumber: 1 | 2 | 3 | 4 | 5;
  actTitle: string;
  title: string;
  subtitle: string;
  estimatedMinutes: number;
  chapter: ChapterId;
  worldMode: WorldMode;
  waypointExhibitId: string;
  waypointPosition: Vec3Tuple;
  cameraPos: Vec3Tuple;
  cameraLookAt: Vec3Tuple;
  briefingBeats: StoryDialogueBeat[];
  objectives: StoryObjective[];
  knowledgeCheck?: StoryKnowledgeCheck;
  takeaway: string;
}

const ARIA = {
  speaker: 'Aria',
  role: 'Staff Systems Architect',
} as const;

export const STORY_MISSIONS: StoryMission[] = [
  // =========================================================================
  // ACT I — THE USER EXPERIENCE (Top of the Stack)
  // =========================================================================
  {
    id: 'mission-01-first-soundcheck',
    number: 1,
    actNumber: 1,
    actTitle: 'Act I · The User Experience',
    title: 'First Soundcheck',
    subtitle: 'Control every OS audio device & running app from one native desktop hub',
    estimatedMinutes: 2,
    chapter: 1,
    worldMode: 'studio',
    waypointExhibitId: 'macbook-host',
    waypointPosition: { x: 0, y: 6.8, z: -3.5 },
    cameraPos: { x: 0.0, y: 8.6, z: 16.5 },
    cameraLookAt: { x: 0.0, y: 2.5, z: -2.8 },
    briefingBeats: [
      {
        ...ARIA,
        text: 'Welcome to the VMX Deck Studio! Before we touch a single line of C++20 or embedded C11, let us start where a user starts—at the top of the desk.',
        callout: 'Top-to-Bottom Architecture Tour · ~20 min',
      },
      {
        ...ARIA,
        text: 'vmx-deck solves a daily irritation: adjusting music, browser tabs, voice chat, and games simultaneously without alt-tabbing out of your work or diving into nested OS sound menus.',
        callout: 'Real-time per-app volume, mute & peak metering',
      },
      {
        ...ARIA,
        text: 'On the desktop, vmx-deck ships genuinely native thin shells: a Swift 6 / SwiftUI Menu Bar popover on macOS (MixerPanel.swift) and a C# / .NET 10 WinUI 3 Tray flyout on Windows 11 (FlyoutWindow.xaml)—both calling into one shared C++20 core.',
        callout: 'apps/macos/ · apps/windows/ · vmxdeck::app_core',
      },
    ],
    objectives: [
      {
        id: 'm1-audio',
        label: 'Start Live Studio Audio',
        hint: 'Press [M] or click Live Audio in the top bar',
        eventType: 'audio-started',
      },
      {
        id: 'm1-mac',
        label: 'Inspect the Laptop & adjust a volume slider',
        hint: 'Click the MacBook Pro and drag any app volume slider',
        eventType: 'mixer-changed',
      },
      {
        id: 'm1-os',
        label: 'Switch Laptop OS to Windows 11 to compare WinUI 3',
        hint: 'Click Windows 11 in the inspector or guide card',
        eventType: 'platform-switched',
        matchValue: 'Windows',
      },
    ],
    takeaway:
      'vmx-deck ships native desktop hubs (SwiftUI on macOS, WinUI 3 on Windows, systemd daemon on Linux) backed by one shared C++20 engine.',
  },
  {
    id: 'mission-02-hands-on-hardware',
    number: 2,
    actNumber: 1,
    actTitle: 'Act I · The User Experience',
    title: 'Hands on the Hardware',
    subtitle: 'Tactile dual-encoder mixing on a 320×240 IPS TFT desk controller',
    estimatedMinutes: 2,
    chapter: 1,
    worldMode: 'studio',
    waypointExhibitId: 'hardware-deck',
    waypointPosition: { x: 13.0, y: 2.0, z: -2.6 },
    cameraPos: { x: 11.5, y: 6.4, z: 8.0 },
    cameraLookAt: { x: 13.0, y: 1.6, z: -2.6 },
    briefingBeats: [
      {
        ...ARIA,
        text: 'Now look right across the desk to the dedicated Hardware Deck: a crisp GMT020-02 2.0" 320×240 IPS TFT driven by an ST7789VW controller, paired with two push-button quadrature rotary encoders.',
        callout: 'GMT020-02 320×240 IPS · ST7789VW SPI+DMA',
      },
      {
        ...ARIA,
        text: 'K1 is your navigation and mode encoder (turn to select channels, short-press to cycle screens, hold 700 ms to sleep the display). K2 is pure muscle memory: turn for instant volume and click to mute.',
        callout: 'K1: Nav / Mode / 700ms Sleep · K2: Volume / Mute',
      },
      {
        ...ARIA,
        text: 'Give K2 a twist and notice there is zero visible lag: the deck updates its own screen locally while syncing both the MacBook UI and the live Web Audio synth over USB-C.',
        callout: '5 Firmware Screens · src/client/ui/client_ui.c',
      },
    ],
    objectives: [
      {
        id: 'm2-k2',
        label: 'Turn K2 to adjust volume',
        hint: 'Click K2 on the 3D Hardware Deck or the bottom-right K2 +/- buttons',
        eventType: 'k2-used',
      },
      {
        id: 'm2-k1',
        label: 'Press K1 to cycle the 5 firmware screens',
        hint: 'Click the center of K1 or press Mode to cycle MIXER_LIST → FOCUS_VU → FADER_BANK → SETTINGS → DIAGNOSTICS',
        eventType: 'screen-cycled',
      },
    ],
    takeaway:
      'The hardware deck runs a 5-screen C11 UI (client_ui.c) driven by two push-button quadrature encoders and synced live over USB-C.',
  },
  {
    id: 'mission-03-control-from-phone',
    number: 3,
    actNumber: 1,
    actTitle: 'Act I · The User Experience',
    title: 'Control From Your Phone',
    subtitle: 'Browser & mobile mixing powered by a ~60 KB C11 WebAssembly engine',
    estimatedMinutes: 1.5,
    chapter: 1,
    worldMode: 'studio',
    waypointExhibitId: 'web-mixer-island',
    waypointPosition: { x: -13.4, y: 5.2, z: 0.4 },
    cameraPos: { x: -9.8, y: 5.0, z: 9.2 },
    cameraLookAt: { x: -13.4, y: 2.2, z: 0.4 },
    briefingBeats: [
      {
        ...ARIA,
        text: 'No microcontroller on your desk yet? Pick up the smartphone on the stand! The laptop embeds a lightweight Crow HTTP and WebSocket server that serves a zero-CDN mobile web mixer straight from the host binary.',
        callout: 'src/web_client/page/ · Embedded Crow HTTP/WS',
      },
      {
        ...ARIA,
        text: 'Here is the clever part: instead of rewriting protocol framing and crypto in JavaScript, the browser downloads vmxdeck_web_client.wasm (~60 KB)—compiled via Emscripten from the exact same C11 protocol, client state machine, and Monocypher crypto that runs on the MCU!',
        callout: 'vmxdeck_web_client.wasm (~60 KB) · 100% C11 parity',
      },
      {
        ...ARIA,
        text: 'To keep strangers on your Wi-Fi off your speakers, phones pair using a short-lived 6-digit code or a QR URL carrying a pinned host public-key fingerprint.',
        callout: '6-Digit Pairing Code · QR Host-Key Pinning',
      },
    ],
    objectives: [
      {
        id: 'm3-phone',
        label: 'Inspect the Smartphone on the desk stand',
        hint: 'Click the Smartphone to open the interactive Mobile Web Mixer',
        eventType: 'exhibit-inspected',
        matchValue: 'web-mixer-island',
      },
      {
        id: 'm3-pair',
        label: 'Preview the 6-Digit Pairing view',
        hint: 'Toggle "Pair This Device (6-Digit)" inside the Phone Inspector',
        eventType: 'phone-pairing-toggled',
      },
    ],
    takeaway:
      'Phones & tablets control the exact same host mixer through a ~60 KB Emscripten WASM client paired via 6-digit code or QR.',
  },

  // =========================================================================
  // ACT II — CROSSING THE WIRE (Transport, Protocol & Crypto)
  // =========================================================================
  {
    id: 'mission-04-usb-wire-protocol',
    number: 4,
    actNumber: 2,
    actTitle: 'Act II · Crossing the Wire',
    title: 'Follow a Knob Twist Down the USB-C Cable',
    subtitle: 'COBS framing, CRC-16/CCITT-FALSE, UQ1.15 fixed-point & anti-jitter UX',
    estimatedMinutes: 2,
    chapter: 2,
    worldMode: 'studio',
    waypointExhibitId: 'usb-wire-bridge',
    waypointPosition: { x: 8.2, y: 1.2, z: -6.2 },
    cameraPos: { x: 7.5, y: 6.8, z: 7.2 },
    cameraLookAt: { x: 8.0, y: 1.2, z: -5.5 },
    briefingBeats: [
      {
        ...ARIA,
        text: 'Flip on X-Ray Wire Vision! Every time you twist K2, vmxdeck::wire_protocol packs a binary frame built on embr::codec: a 6-byte header, up to 256 bytes of payload, and a CRC-16/CCITT-FALSE trailer—COBS-stuffed and terminated by a single 0x00 delimiter.',
        callout: '[6B hdr][<=256B payload][CRC-16] → COBS → 0x00',
      },
      {
        ...ARIA,
        text: 'Volumes travel as deterministic 16-bit fixed-point UQ1.15 integers (0x8000 = 100%, 0xC000 = 150% Linux boost), while PEAK_BATCH packs up to 50 live meter channels into a single frame with zero heap allocation.',
        callout: 'UQ1.15 Fixed-Point · PEAK_BATCH (<=50 ch/frame)',
      },
      {
        ...ARIA,
        text: 'Smooth physical feel is protocol-engineered: 40 ms TX coalescing prevents encoder floods, and a 500 ms local echo hold ensures stale host packets never yank the fader back against your fingers.',
        callout: '40 ms TX Coalescing · 500 ms Local Echo Hold',
      },
    ],
    objectives: [
      {
        id: 'm4-wire',
        label: 'Inspect the USB-C Wire Protocol Highway',
        hint: 'Walk or click on the glowing USB-C packet tunnel between the Laptop and Deck',
        eventType: 'exhibit-inspected',
        matchValue: 'usb-wire-bridge',
      },
      {
        id: 'm4-pkt',
        label: 'Send a live volume packet across the wire',
        hint: 'Turn K2 to watch SET_SESSION_VOLUME (0x32) and ACK (0x08) race across the cable',
        eventType: 'k2-used',
      },
    ],
    knowledgeCheck: {
      question:
        'Why does vmxdeck::wire_protocol encode volume as 16-bit fixed-point UQ1.15 (0x8000 = 100%, 0xC000 = 150%) instead of IEEE-754 float?',
      options: [
        'Deterministic byte layout across ARM/RISC-V/Xtensa/x64 without float ABI quirks & compact 2-byte payloads',
        'Because C11 does not support float variables',
        'To encrypt the volume level',
        'Because USB CDC can only send 16-bit integers',
      ],
      correctIndex: 0,
      explanation:
        'UQ1.15 uses just 2 deterministic little-endian bytes, avoids floating-point NaN/rounding/ABI discrepancies across 4 MCU ISAs + x64 + wasm32, and cleanly represents 0%..200% headroom.',
    },
    takeaway:
      'COBS + CRC-16 framing over UQ1.15 fixed-point keeps wire frames tiny (<=267B), deterministic across every ISA, and zero-malloc.',
  },
  {
    id: 'mission-05-zero-trust-wifi',
    number: 5,
    actNumber: 2,
    actTitle: 'Act II · Crossing the Wire',
    title: 'Zero-Trust Over Wi-Fi: X25519 & Crow Firewall',
    subtitle: 'End-to-end VXSC01 tunnels, SHA-256 paired tokens & anti-DNS-rebinding',
    estimatedMinutes: 1.5,
    chapter: 2,
    worldMode: 'studio',
    waypointExhibitId: 'web-mixer-island',
    waypointPosition: { x: -13.4, y: 3.0, z: 0.4 },
    cameraPos: { x: -7.5, y: 7.2, z: 12.2 },
    cameraLookAt: { x: -13.4, y: 2.5, z: 0.4 },
    briefingBeats: [
      {
        ...ARIA,
        text: 'USB cables and localhost sockets are physically scoped to your machine, so they are locally trusted. The moment a frame leaves over Wi-Fi or LAN, vmx-deck switches to zero-trust mode.',
        callout: 'Local USB/Loopback Trusted ⟂ Network Zero-Trust',
      },
      {
        ...ARIA,
        text: 'Look at that violet laser beam linking the phone and laptop: every WebSocket or TCP frame rides inside an embr::link_channel session (VXSC01 magic) authenticated with X25519 key exchange and XChaCha20-Poly1305 AEAD via Monocypher.',
        callout: 'VXSC01 · X25519 + XChaCha20-Poly1305 (Monocypher)',
      },
      {
        ...ARIA,
        text: 'Paired devices store 256-bit tokens hashed with SHA-256 in paired-clients.txt, QR codes pin the host key via #pair=<code>&key=<fp>, and Crow enforces WebOriginPolicy so malicious browser tabs cannot DNS-rebind your mixer.',
        callout: 'paired-clients.txt (SHA-256) · Crow WebOriginPolicy',
      },
    ],
    objectives: [
      {
        id: 'm5-web-mix',
        label: 'Adjust a volume slider from the Phone Web Mixer',
        hint: 'Click the Phone and drag a slider to send an encrypted WebSocket command',
        eventType: 'mixer-changed',
        matchValue: 'web',
      },
    ],
    takeaway:
      'USB & loopback are locally trusted, while every network TCP/WebSocket client requires X25519 + XChaCha20-Poly1305 encryption, pairing, and Origin checks.',
  },

  // =========================================================================
  // ACT III — INSIDE THE HOST & vmx AUDIO ENGINE
  // =========================================================================
  {
    id: 'mission-06-three-oses-vmx',
    number: 6,
    actNumber: 3,
    actTitle: 'Act III · Inside the Host & vmx Audio Engine',
    title: 'Three Operating Systems, Zero Leaked Headers',
    subtitle: 'Inside vmx v0.6.1: CoreAudio Process Taps, WASAPI/COM & dlopen(libpulse)',
    estimatedMinutes: 2,
    chapter: 2,
    worldMode: 'studio',
    waypointExhibitId: 'audio-apps-stage',
    waypointPosition: { x: -21, y: 2.2, z: 6 },
    cameraPos: { x: -12.5, y: 8.0, z: 15.5 },
    cameraLookAt: { x: -21, y: 2.2, z: 6 },
    briefingBeats: [
      {
        ...ARIA,
        text: 'Follow those glowing audio conduits left of the laptop into the Audio Apps Stage—powered by vmx (v0.6.1), our standalone zero-dependency C++20 cross-platform audio library.',
        callout: 'vmx v0.6.1 · Standalone C++20 Audio Engine',
      },
      {
        ...ARIA,
        text: 'On macOS 14.2+, vmx pioneers CoreAudio Process Taps with passive-to-active TCC promotion, WebKit helper-to-browser host attribution, ProcessDeviceTracker routing, and a lock-free real-time AudioDsp callback.',
        callout: 'macOS: CoreAudio Process Taps + RT AudioDsp',
      },
      {
        ...ARIA,
        text: 'On Windows, WASAPI/COM uses two-phase dormant teardown so re-entrant COM callbacks never deadlock. On Linux, PipeWire/PulseAudio loads libpulse.so.0 at runtime via dlopen (zero LGPL link dependency!) and unlocks 150% software amplification!',
        callout: 'Windows: WASAPI/COM · Linux: dlopen(libpulse) + 150%',
      },
    ],
    objectives: [
      {
        id: 'm6-booths',
        label: 'Inspect the Live Audio Apps & CoreAudio Process Taps',
        hint: 'Click the glowing Audio App Booths to the left of the Laptop',
        eventType: 'exhibit-inspected',
        matchValue: 'audio-apps-stage',
      },
      {
        id: 'm6-linux',
        label: 'Switch Host OS to Linux 150% to enable PipeWire amplification',
        hint: 'Click "Linux 150%" in the OS switcher and watch the volume ceiling expand to 150%!',
        eventType: 'platform-switched',
        matchValue: 'Linux',
      },
    ],
    takeaway:
      'vmx::core hides WASAPI, CoreAudio Process Taps, and dlopen(libpulse) behind one thread-safe C++20 hierarchy (VolumeMixer → AudioDevice → AudioSession).',
  },
  {
    id: 'mission-07-composable-host-stack',
    number: 7,
    actNumber: 3,
    actTitle: 'Act III · Inside the Host & vmx Audio Engine',
    title: 'Pull Apart the Host Stack (Composable Modules)',
    subtitle: 'CMake PUBLIC/PRIVATE visibility walls, humble objects & deterministic fakes',
    estimatedMinutes: 2,
    chapter: 3,
    worldMode: 'studio',
    waypointExhibitId: 'embr-pavilion',
    waypointPosition: { x: 0, y: 7.5, z: -16 },
    cameraPos: { x: 0, y: 8.2, z: 4.5 },
    cameraLookAt: { x: 0, y: 6.8, z: -16 },
    briefingBeats: [
      {
        ...ARIA,
        text: 'Watch the rear plaza rise into our 3D Composable Module Stack! vmx-deck refuses monolithic spaghetti: every subsystem is an independent CMake library guarded by strict PUBLIC and PRIVATE visibility walls.',
        callout: 'app_core · mixer_model · host_service · web_service · server_core',
      },
      {
        ...ARIA,
        text: 'Think of each block as a humble-object boundary: desktop UIs talk only to app_core, Crow HTTP stays inside web_service, serial/TCP I/O lives in host_service, and pure protocol state lives in server_core.',
        callout: 'Humble-Object Architecture · Zero Leaked OS/SDK Headers',
      },
      {
        ...ARIA,
        text: 'Because every seam accepts fakes—like vmx::mock::FakeVolumeMixer and a 1-byte-chunked InMemoryTransport—we can pull any module onto the test pedestal and hammer it under ASan and TSan with zero physical hardware.',
        callout: 'FakeVolumeMixer · 1-Byte InMemoryTransport · Deterministic Clock',
      },
    ],
    objectives: [
      {
        id: 'm7-select',
        label: 'Pull out vmxdeck::server_core or vmx::core in the 3D Module Stack',
        hint: 'Click any Tier 2 or Tier 3 block in the glowing 3D stack (or the left Module drawer)',
        eventType: 'module-selected',
      },
      {
        id: 'm7-test',
        label: 'Run its isolated unit tests on the test pedestal',
        hint: 'Click "Isolate & Run Unit Tests" inside the Module Inspector',
        eventType: 'module-tested',
      },
    ],
    knowledgeCheck: {
      question:
        'How does ServerSessionTest verify framing, pairing, and state sync without opening a real sound card or USB port?',
      options: [
        'By injecting vmx::mock::FakeVolumeMixer, 1-byte-chunked InMemoryTransport, and a deterministic Clock',
        'By launching a virtual machine in Docker',
        'By mocking the Linux kernel with eBPF',
        'It only runs on physical hardware',
      ],
      correctIndex: 0,
      explanation:
        'server_core depends only on abstract mixer, transport, and clock interfaces—so unit tests inject deterministic fakes and split every frame into 1-byte chunks to catch partial-read bugs.',
    },
    takeaway:
      'Humble-object extraction + fake seams (FakeVolumeMixer, InMemoryTransport) let 100% of host protocol logic run deterministically under ASan & TSan.',
  },

  // =========================================================================
  // ACT IV — INSIDE THE HARDWARE & embr FOUNDATIONS
  // =========================================================================
  {
    id: 'mission-08-one-firmware-six-mcus',
    number: 8,
    actNumber: 4,
    actTitle: 'Act IV · Inside the Hardware & embr Foundations',
    title: 'One Firmware, Six Microcontrollers',
    subtitle: '4 FreeRTOS tasks, 32px block diffing (73 ms → 14 ms) & 4 CPU ISAs',
    estimatedMinutes: 1.5,
    chapter: 3,
    worldMode: 'studio',
    waypointExhibitId: 'hardware-deck',
    waypointPosition: { x: 13.0, y: 2.2, z: -2.6 },
    cameraPos: { x: 10.2, y: 6.8, z: 9.0 },
    cameraLookAt: { x: 13.0, y: 1.8, z: -2.6 },
    briefingBeats: [
      {
        ...ARIA,
        text: 'Now crack open the Hardware Deck itself. Unmodified src/client/ firmware runs four clean tasks—ProtocolTask, InputTask, DisplayTask, and HealthTask—powered by zero-malloc vmxdeck::client_core.',
        callout: 'ProtocolTask · InputTask · DisplayTask · HealthTask',
      },
      {
        ...ARIA,
        text: 'To keep a 320×240 RGB565 IPS screen buttery on a 96 MHz Black Pill, client_core uses 10-strip ping-pong DMA plus 32 px block checksum diffing—slashing full-frame SPI flush time from 73 ms down to 14 ms!',
        callout: '10-Strip Ping-Pong DMA + 32px Diff: 73 ms → 14 ms',
      },
      {
        ...ARIA,
        text: 'Even better: that exact firmware builds untouched across 6 first-class boards spanning 4 MCU families and 4 ISAs—Cortex-M4F, Cortex-M33, Hazard3 RISC-V, ESP32-P4 RISC-V, and Xtensa LX7. Try hot-swapping the board!',
        callout: '6 First-Class Boards · 4 MCU Families · 4 CPU ISAs',
      },
    ],
    objectives: [
      {
        id: 'm8-board',
        label: 'Hot-swap the Hardware Deck to a different MCU board',
        hint: 'Use the Board selector in the bottom-right Deck controls or Hardware Deck inspector',
        eventType: 'board-swapped',
      },
      {
        id: 'm8-clientcore',
        label: 'Isolate & test vmxdeck::client_core in the Module Stack',
        hint: 'Select vmxdeck::client_core (Tier 2) and click "Isolate & Run Unit Tests"',
        eventType: 'module-tested',
        matchValue: 'mod-client-core',
      },
    ],
    takeaway:
      'Zero vendor SDK or FreeRTOS headers leak into client_core or tasks/; 32px block diffing keeps 320×240 SPI updates silky at 14 ms.',
  },
  {
    id: 'mission-09-meet-embr',
    number: 9,
    actNumber: 4,
    actTitle: 'Act IV · Inside the Hardware & embr Foundations',
    title: 'Meet embr: The 51-Module Reuse Engine',
    subtitle: 'Zero-heap OS, 17 HAL peripherals, 8 stateless drivers & "No product in Embr"',
    estimatedMinutes: 1.5,
    chapter: 3,
    worldMode: 'studio',
    waypointExhibitId: 'embr-pavilion',
    waypointPosition: { x: 0, y: 3.0, z: -16 },
    cameraPos: { x: 0, y: 5.5, z: 3.5 },
    cameraLookAt: { x: 0, y: 3.0, z: -16 },
    briefingBeats: [
      {
        ...ARIA,
        text: 'Drop your gaze to Tiers 0 and 1—the bedrock beneath everything we just saw. This is embr (v4.1.1), a standalone repository of 51 independently semantically versioned embedded modules.',
        callout: 'embr v4.1.1 · 51 Independently Versioned Modules',
      },
      {
        ...ARIA,
        text: 'Embr cleanly separates codec, hal (17 peripheral traits), zero-heap os (one shared src/os/common/ kernel verified identically on Host TSan, FreeRTOS across 6 boards, and Zephyr QEMU), os_hal, 8 stateless caller-owned drv drivers, link, boot, sim, and embr.workbench.',
        callout: 'HAL ⟂ OS ⟂ Drivers ⟂ Link ⟂ Boot ⟂ Sim',
      },
      {
        ...ARIA,
        text: 'Embr lives by one golden rule: "No product in Embr." Selective EMBR_MODULES compilation pulls in only what a product needs, and every hardware trait ships a 1:1 C# Renode twin.',
        callout: 'Golden Rule: "No product in Embr"',
      },
    ],
    objectives: [
      {
        id: 'm9-embr',
        label: 'Isolate & run tests on an embr foundation module',
        hint: 'Select embr::os, embr::hal, embr::drv, or embr::boot in Tiers 0–1 and run its tests',
        eventType: 'module-tested',
        matchValue: 'mod-embr-',
      },
    ],
    takeaway:
      'Embr separates HAL ⟂ OS ⟂ drivers ⟂ app with zero-heap allocation, selective EMBR_MODULES compilation, and 1:1 C# Renode twins.',
  },
  {
    id: 'mission-10-ed25519-bootloader',
    number: 10,
    actNumber: 4,
    actTitle: 'Act IV · Inside the Hardware & embr Foundations',
    title: 'Unbrickable Updates: The Ed25519 Bootloader',
    subtitle: 'Dual trust keys, 1200-baud touch, RAM-resident flashing & 10s trial watchdog',
    estimatedMinutes: 2,
    chapter: 2,
    worldMode: 'studio',
    waypointExhibitId: 'bootloader-vault',
    waypointPosition: { x: 24.5, y: 2.5, z: -4.8 },
    cameraPos: { x: 17.8, y: 7.0, z: 6.5 },
    cameraLookAt: { x: 24.5, y: 2.4, z: -4.8 },
    briefingBeats: [
      {
        ...ARIA,
        text: 'Step right to the armored hexagonal Bootloader Vault powered by embr::boot_*. Field firmware updates over USB are notorious for bricking devices—unless every failure mode is engineered out.',
        callout: 'embr::boot_* · Dual Ed25519 Trust Keys',
      },
      {
        ...ARIA,
        text: 'Two Ed25519 public keys live in flash: Key ID 0 for DIY test builds (requiring physical K2 button consent!) and Key ID 1 for offline-signed releases. A 1200-baud touch flips USB serial IDs from VXD- to VXB-, entering a RAM-resident updater so flash erases never stall USB.',
        callout: '1200-baud VXD- → VXB- · RAM-Resident Updater',
      },
      {
        ...ARIA,
        text: 'After verification, the new image boots into a 10-second trial window. Only when HealthTask proves the app is alive does it confirm the slot—validated across 1,000,000+ randomized power-cut simulations!',
        callout: '10s Trial Watchdog · 1,000,000+ Power-Cut Tests',
      },
    ],
    objectives: [
      {
        id: 'm10-vault',
        label: 'Inspect the Ed25519 Bootloader Vault',
        hint: 'Click the hexagonal Bootloader Vault to the right of the Hardware Deck',
        eventType: 'exhibit-inspected',
        matchValue: 'bootloader-vault',
      },
      {
        id: 'm10-attack',
        label: 'Trigger a Forged Signature or Crash Rollback test',
        hint: 'Click "Forged Sig Test" or "Crash Rollback" inside the Bootloader Vault panel',
        eventType: 'bootloader-tested',
      },
    ],
    knowledgeCheck: {
      question:
        'What happens if a newly flashed firmware update hangs before running stably for 10 seconds?',
      options: [
        'HealthTask stops feeding the bootloader watchdog, the device resets, and Embr Boot automatically rolls back / enters safe recovery',
        'The board is permanently bricked and requires an SWD programmer',
        'The host computer silently ignores it',
        'The TFT display catches fire',
      ],
      correctIndex: 0,
      explanation:
        'New firmware boots in unconfirmed trial state; if HealthTask fails to survive and confirm within 10 s (or trips a crash loop), the watchdog resets the MCU and Embr Boot refuses the bad slot.',
    },
    takeaway:
      'Ed25519 signatures, RAM-resident flashing, 10s trial confirmation, and crash-loop recovery make USB firmware updates unbrickable.',
  },

  // =========================================================================
  // ACT V — VERIFICATION, AUTOMATION & THE GRAND LIBRARY
  // =========================================================================
  {
    id: 'mission-11-renode-and-fuzzers',
    number: 11,
    actNumber: 5,
    actTitle: 'Act V · Verification, Automation & The Grand Library',
    title: 'Testing Without Hardware: Renode Twins & 56 Fuzzers',
    subtitle: '5-Tier Verification Pyramid, unmodified ELFs in Renode & Triple-Toolchain CI',
    estimatedMinutes: 2,
    chapter: 4,
    worldMode: 'harness',
    waypointExhibitId: 'harness-citadel',
    waypointPosition: { x: 0, y: 5.0, z: -40 },
    cameraPos: { x: 0, y: 14.0, z: -14.0 },
    cameraLookAt: { x: 0, y: 4.5, z: -40 },
    briefingBeats: [
      {
        ...ARIA,
        text: 'Welcome to Chapter 4—the Renode & Automation Harness Lab! Here stands our 5-Tier Verification Pyramid and the holographic Renode Digital Twin Cage wrapping the Hardware Deck.',
        callout: '5-Tier Verification Pyramid · Zero #ifdef SIMULATOR',
      },
      {
        ...ARIA,
        text: 'Renode executes the exact unmodified firmware ELFs against 60+ C# peripheral twins—EmbrSt7789, EmbrQuadEncoder, EmbrUsbHostServer, and EmbrFlash—driving real knob twists, screen checksums, and bootloader power-cuts in CI.',
        callout: 'EmbrSt7789 · EmbrQuadEncoder · EmbrUsbHostServer · EmbrFlash',
      },
      {
        ...ARIA,
        text: 'Beside the cage burn 56 LibFuzzer Furnaces (17 vmx-deck + 15 vmx + 24 embr) plus our CMake Triple-Toolchain Foundry (host / firmware / web) and SPDX 2.3 SBOM compliance gates. Launch a live harness scenario!',
        callout: '56 LibFuzzer Targets · Host/Firmware/Web + SPDX 2.3 SBOM',
      },
    ],
    objectives: [
      {
        id: 'm11-harness',
        label: 'Run an automated Renode or Bootloader Harness Scenario',
        hint: 'Click "Run" on any scenario in the left Renode & Automation Harness Console',
        eventType: 'harness-run',
      },
    ],
    takeaway:
      '60+ C# Renode peripheral twins, 56 libFuzzer targets, and 5 verification tiers let CI prove all 6 boards + 3 host OSes before touching silicon.',
  },
  {
    id: 'mission-12-graduation-library',
    number: 12,
    actNumber: 5,
    actTitle: 'Act V · Verification, Automation & The Grand Library',
    title: 'Graduation at the Grand Library',
    subtitle: 'Explore the 52-doc cross-repo index with Aria & claim your Architect badge',
    estimatedMinutes: 1,
    chapter: 4,
    worldMode: 'studio',
    waypointExhibitId: 'grand-library',
    waypointPosition: { x: -10, y: 3.0, z: 24 },
    cameraPos: { x: -10, y: 7.5, z: 9.5 },
    cameraLookAt: { x: -10, y: 2.8, z: 24 },
    briefingBeats: [
      {
        ...ARIA,
        text: 'One final stop: step across the studio to the warm mahogany-and-brass Grand Documentation Library. Every architecture decision, wire opcode, board pinout, and test harness we toured is indexed here.',
        callout: 'Grand Library · 52 Indexed Docs Across 3 Repos',
      },
      {
        ...ARIA,
        text: 'Open the Library (or press [L]) and ask me anything about vmx-deck, vmx, or embr—from CoreAudio Process Taps to Ed25519 key slots—to earn your VMX Deck Systems Architect graduation badge!',
        callout: 'Final Step · Earn VMX Deck Systems Architect Badge',
      },
    ],
    objectives: [
      {
        id: 'm12-open',
        label: 'Visit the Grand Documentation Library',
        hint: 'Walk up and click Aria the Librarian, or press [L]',
        eventType: 'library-opened',
      },
      {
        id: 'm12-ask',
        label: 'Ask Aria a technical question',
        hint: 'Type a question or click any quick-ask prompt in the Ask Aria panel',
        eventType: 'librarian-asked',
      },
    ],
    takeaway:
      "You've toured the entire vmx-deck + vmx + embr stack from desk to silicon—use Aria's Library or Free-Roam Sandbox anytime to dig even deeper!",
  },
];

export const STORY_MISSION_MAP: Record<string, StoryMission> = Object.fromEntries(
  STORY_MISSIONS.map((mission) => [mission.id, mission]),
);

export const TOTAL_CAMPAIGN_MINUTES: number = STORY_MISSIONS.reduce(
  (sum, mission) => sum + mission.estimatedMinutes,
  0,
);
