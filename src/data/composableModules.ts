import type { ComposableModuleSpec } from '../types';

export const COMPOSABLE_MODULES: ComposableModuleSpec[] = [
  // =========================================================================
  // TIER 4 — User Interfaces & Delivery
  // =========================================================================
  {
    id: 'mod-desktop-ui',
    cmakeTarget: 'VmxDeckMenuBar / VmxDeckMixer',
    displayName: 'Native Desktop UIs (macOS SwiftUI + Windows WinUI 3)',
    repo: 'vmx-deck',
    tier: 4,
    tierLabel: 'Tier 4 · User Interfaces & Delivery',
    language: 'Swift 6 (SwiftUI) + C# .NET 10 (WinUI 3)',
    color: '#38bdf8',
    summary:
      'Thin native menu-bar popover on macOS and dark Mica system-tray flyout on Windows. Zero direct OS audio API calls — both shells bind exclusively to vmxdeck::app_core through C-ABI bridges.',
    publicContract: [
      'SwiftUI MixerPanel.swift menu-bar popover + Settings/Add-Device sheets',
      'WinUI 3 FlyoutWindow.xaml tray flyout + Fluent ComboBox device picker',
      'Deterministic --mock & headless --snapshot PNG visual verification CLI',
      'Strict thin-shell rule: delegates all audio, pairing & firmware logic to app_core',
    ],
    privateHidden: [
      'Zero direct WASAPI, CoreAudio, Crow HTTP, or serial port imports',
      'Swift/C# view models never parse wire frames or touch Ed25519 keys',
      'Platform tray/popover lifecycle isolated from cross-platform mixer state',
    ],
    dependsOn: ['mod-app-core'],
    testDoubles: [
      'vmx::mock::MockVolumeMixer (--mock)',
      'Headless --snapshot PNG',
    ],
    unitSuites: [
      'VmxDeckModelTests',
      'SettingsStoreTests',
      'VmxDeckKit.Tests',
      'Windows.Snapshot.* (5 PNGs)',
    ],
    fuzzTargets: [],
    sampleAssertions: [
      {
        suite: 'VmxDeckModelTests',
        caseName: 'testSessionSliderCoalescesAndSyncsPeakMeters',
        detail: 'PASS (1.4 ms) — SwiftUI popover mirrors app_core delta without stutter',
      },
      {
        suite: 'VmxDeckKit.Tests',
        caseName: 'FlyoutViewModel_MuteToggle_InvokesNoexceptBridge',
        detail: 'PASS (0.9 ms) — C# WinUI 3 command marshals handle & mute bit cleanly',
      },
      {
        suite: 'Windows.Snapshot.*',
        caseName: 'RenderDarkMicaFlyout_5GoldenPngs',
        detail: 'PASS (142 ms) — 5 headless WinUI 3 snapshots match reference geometry',
      },
    ],
    sourcePath: 'apps/macos/ & apps/windows/',
  },
  {
    id: 'mod-web-client',
    cmakeTarget: 'vmxdeck_web_client.wasm',
    displayName: 'Browser & Phone E2EE Web Mixer (WASM)',
    repo: 'vmx-deck',
    tier: 4,
    tierLabel: 'Tier 4 · User Interfaces & Delivery',
    language: 'C11 + Emscripten WASM (~60 KB) + HTML/CSS/JS',
    color: '#a855f7',
    summary:
      'Compiles the exact same C11 wire_protocol, client_core state machine, and embr::link X25519/XChaCha20-Poly1305 crypto to a ~60 KB WASM module embedded inside the host executable.',
    publicContract: [
      'Exports C11 WASM ABI for E2EE handshake, pairing code verification & UQ1.15 fader commands',
      'Responsive dark/light mobile web page (index.html + style.css + app.js) with zero CDN deps',
      'Persists paired client identity & pinned host public key in browser storage',
      'Renders live peak meters, mute toggles, and Linux >100% loud warning pills',
    ],
    privateHidden: [
      'No JavaScript crypto re-implementation — XChaCha20-Poly1305 lives strictly in C11 WASM',
      'DOM view code never touches raw COBS bytes or wire opcodes directly',
      'Private keys stay inside linear WASM memory and are scrubbed on teardown',
    ],
    dependsOn: ['mod-client-core', 'mod-wire-protocol', 'mod-embr-link'],
    testDoubles: [
      'Node 22 headless WS client',
      'vmx::mock server',
    ],
    unitSuites: [
      'vmxdeck_wasm_tests (FrameTest/CodecTest/ClientUiGoldenTest in WASM)',
      'web_client_smoke.mjs',
      'Integration.WebMixer',
    ],
    fuzzTargets: ['df13_web_client'],
    sampleAssertions: [
      {
        suite: 'vmxdeck_wasm_tests',
        caseName: 'ClientUiGoldenTest_18Screens_Wasm32Parity',
        detail: 'PASS (6.2 ms) — wasm32 FNV-1a hashes match native x64 & ARM Cortex-M',
      },
      {
        suite: 'web_client_smoke.mjs',
        caseName: 'PairWith6DigitCodeAndDriveSessionVolume',
        detail: 'PASS (18.7 ms) — Node 22 WebSocket E2EE handshake + SET_SESSION_VOLUME ACK',
      },
      {
        suite: 'Integration.WebMixer',
        caseName: 'ConcurrentDeckAndPhoneConvergence',
        detail: 'PASS (24.1 ms) — Hardware deck and phone browser converge on identical UQ1.15 state',
      },
    ],
    sourcePath: 'src/web_client/',
  },
  {
    id: 'mod-deck-firmware',
    cmakeTarget: 'client.elf (4 FreeRTOS Tasks)',
    displayName: 'Embedded Hardware Deck Firmware (6 MCU Boards)',
    repo: 'vmx-deck',
    tier: 4,
    tierLabel: 'Tier 4 · User Interfaces & Delivery',
    language: 'C11 + FreeRTOS (ARM Cortex-M / RISC-V / Xtensa)',
    color: '#f59e0b',
    summary:
      'Production bare-metal/RTOS firmware running 4 deterministic FreeRTOS tasks (ProtocolTask, InputTask, DisplayTask, HealthTask) across 6 physical MCU boards with zero simulator #ifdefs.',
    publicContract: [
      '4-task FreeRTOS architecture with static stacks and zero post-init dynamic allocation',
      'Board-agnostic wiring via embr::drv_* (ST7789 SPI DMA, 2× quadrature encoders, USB CDC, PWM backlight)',
      '10×24 px RGB565 strip-diff rendering cuts SPI transfer time from 73 ms to ~14 ms',
      'Signed Ed25519 app image header with automatic 10-second trial-boot confirmation',
    ],
    privateHidden: [
      'Zero #ifdef SIMULATOR or #ifdef RENODE branches — identical ELF runs on silicon & Renode',
      'No raw CMSIS/ESP-IDF/Pico-SDK register accesses inside application tasks',
      'Task stacks, queues, and strip buffers remain statically enclosed per translation unit',
    ],
    dependsOn: ['mod-client-core', 'mod-embr-drv', 'mod-embr-os', 'mod-embr-boot'],
    testDoubles: [
      'Renode 6-board digital twins (zero #ifdef SIMULATOR)',
      'client_front_panel_sim SDL2',
    ],
    unitSuites: [
      'Renode 10-Check E2E × 6 boards',
      'Renode Bootloader E1-E14 × 6 boards',
    ],
    fuzzTargets: [],
    sampleAssertions: [
      {
        suite: 'Renode 10-Check E2E',
        caseName: 'STM32F411CE_EncoderTurnUpdatesHostAndTftStripDiff',
        detail: 'PASS (2.8 s) — K2 detent emits 0x32 COBS frame; ST7789 DMA skips 81% unchanged strips',
      },
      {
        suite: 'Renode Bootloader E1-E14',
        caseName: 'RP2350_RV32_ForgedSignatureRejectedAndRollbackSafe',
        detail: 'PASS (3.4 s) — Invalid Ed25519 tag rejected; previous confirmed slot boots cleanly',
      },
      {
        suite: 'Renode 10-Check E2E',
        caseName: 'ESP32P4_LongK1SleepAndUsbSuspendRecovery',
        detail: 'PASS (2.1 s) — Backlight PWM drops to 0% and resumes cleanly on wake',
      },
    ],
    sourcePath: 'src/client/',
  },

  // =========================================================================
  // TIER 3 — Host Application & Service Composition
  // =========================================================================
  {
    id: 'mod-app-core',
    cmakeTarget: 'vmxdeck::app_core',
    displayName: 'Host App Facade (noexcept C++20 + C ABI)',
    repo: 'vmx-deck',
    tier: 3,
    tierLabel: 'Tier 3 · Host Application & Service Composition',
    language: 'C++20 (noexcept facade + C ABI)',
    color: '#0ea5e9',
    summary:
      'Single noexcept composition root that unifies local desktop mixer state (mixer_model), hardware/web hosting (host_service), and platform audio backends (vmx::core) for Swift and C#.',
    publicContract: [
      'Flat noexcept C++20 / C-ABI API for devices, sessions, volume, mute, pairing & firmware updates',
      'Single pull-based event drain so macOS MainActor and Windows DispatcherQueue never deadlock',
      'Consistent JSON/struct snapshots of connected hardware decks, paired phones, and update progress',
      'Supports instant dependency injection of FakeVolumeMixer & InMemoryTransport for headless testing',
    ],
    privateHidden: [
      'Hides Crow HTTP threads, serial port watcher loops, and CoreAudio/WASAPI callbacks behind opaque handles',
      'No C++ exceptions or STL containers cross the Swift/C# FFI boundary',
      'Internal lock ordering between mixer_model and host_service is strictly encapsulated',
    ],
    dependsOn: ['mod-mixer-model', 'mod-host-service', 'mod-vmx-core'],
    testDoubles: [
      'vmx::mock::FakeVolumeMixer',
      'InMemoryTransport',
    ],
    unitSuites: [
      'AppCoreTest',
      'VmxDeckBridge.Tests',
    ],
    fuzzTargets: ['df17_app_core'],
    sampleAssertions: [
      {
        suite: 'AppCoreTest',
        caseName: 'NoexceptFacade_SurvivesBackendDisconnectAndHotplug',
        detail: 'PASS (2.1 ms) — Device removal & re-enumeration cleanly emit pull events',
      },
      {
        suite: 'AppCoreTest',
        caseName: 'ApproveWebPairing_PropagatesToHostServiceAndUiSnapshot',
        detail: 'PASS (1.6 ms) — 6-digit code approval persists key and flips status pill to READY',
      },
      {
        suite: 'VmxDeckBridge.Tests',
        caseName: 'CAbiStringLifetimeAndNullHandleGuards',
        detail: 'PASS (0.8 ms) — Defensive C ABI rejects stale/null handles without UB',
      },
    ],
    sourcePath: 'src/app_core/',
  },
  {
    id: 'mod-mixer-model',
    cmakeTarget: 'vmxdeck::mixer_model',
    displayName: 'Pull-Based Desktop Mixer State Model',
    repo: 'vmx-deck',
    tier: 3,
    tierLabel: 'Tier 3 · Host Application & Service Composition',
    language: 'C++20',
    color: '#22d3ee',
    summary:
      'Maintains an ordered, coalesced desktop UI projection of audio devices, app sessions, and peak meters with deterministic main-thread event draining.',
    publicContract: [
      'Pull-based event queue decouples OS audio callback threads from UI rendering threads',
      'Coalesces rapid slider drags and 50 Hz peak updates to prevent UI queue starvation',
      'Deterministic flushDispatcher() hook enables synchronous, flake-free unit tests',
      'Tracks default output selection, per-app control capabilities, and Linux >100% boost range',
    ],
    privateHidden: [
      'Internal ring buffers, mutexes, and vmx callback adapter structs stay PRIVATE',
      'Never depends on networking, USB serial, or platform GUI toolkits',
    ],
    dependsOn: ['mod-vmx-core'],
    testDoubles: [
      'vmx::mock::FakeVolumeMixer',
      'Deterministic flushDispatcher()',
    ],
    unitSuites: ['MixerModelTest'],
    fuzzTargets: [],
    sampleAssertions: [
      {
        suite: 'MixerModelTest',
        caseName: 'CoalescesBurstOf100PeakCallbacksIntoLatestSample',
        detail: 'PASS (0.5 ms) — Single drained snapshot reflects latest peak with zero dropped sessions',
      },
      {
        suite: 'MixerModelTest',
        caseName: 'OrdersSystemSoundsAndDefaultDeviceDeterministically',
        detail: 'PASS (0.4 ms) — Stable UI row order preserved across device switch',
      },
      {
        suite: 'MixerModelTest',
        caseName: 'ClampsVolumeToPlatformMax100Or150Percent',
        detail: 'PASS (0.3 ms) — Respects macOS/Windows 1.0 cap and Linux PipeWire 1.5 boost',
      },
    ],
    sourcePath: 'src/mixer_model/',
  },
  {
    id: 'mod-host-service',
    cmakeTarget: 'vmxdeck::host_service',
    displayName: 'Multi-Client Host Service & Firmware Updater',
    repo: 'vmx-deck',
    tier: 3,
    tierLabel: 'Tier 3 · Host Application & Service Composition',
    language: 'C++20',
    color: '#6366f1',
    summary:
      'Coordinates hot-plugged USB serial decks, encrypted LAN/WebSocket clients, 6-digit pairing approvals, and signed Ed25519 firmware updates via embr::boot.',
    publicContract: [
      'ClientHost manages concurrent serial, TCP, and WebSocket sessions over shared VmxBridge',
      'PairingLink implements 6-digit verification codes, QR payloads, and persistent trust store',
      'DeckFirmwareUpdate drives enter-bootloader, erase, chunked upload, verify, and 10s trial confirmation',
      'Emits structured connection and firmware progress callbacks to app_core or headless CLI',
    ],
    privateHidden: [
      'Serial port auto-discovery polling threads and retry backoff timers',
      'Bootloader handoff state machine between runtime COBS protocol and embr::boot frames',
      'Raw Crow socket pointers and private X25519 identity key material',
    ],
    dependsOn: ['mod-server-core', 'mod-web-service', 'mod-embr-link', 'mod-embr-boot'],
    testDoubles: [
      'FakeVolumeMixer',
      'InMemoryTransport',
      'Simulated boot deck',
    ],
    unitSuites: [
      'ClientHostTest',
      'DeckFirmwareUpdateTest',
      'ClientHostFirmwareUpdate',
    ],
    fuzzTargets: ['df09_client_host', 'df16_host_helpers'],
    sampleAssertions: [
      {
        suite: 'ClientHostTest',
        caseName: 'AutoReconnectsUsbDeckAfterHotUnplugWithoutLeakingSession',
        detail: 'PASS (4.3 ms) — Clean teardown & immediate snapshot resync on new serial port',
      },
      {
        suite: 'DeckFirmwareUpdateTest',
        caseName: 'FullSignedOtaFlashAndTrialConfirmOverSimulatedDeck',
        detail: 'PASS (11.8 ms) — Erased slot, uploaded 48 KB image, verified Ed25519, confirmed app',
      },
      {
        suite: 'ClientHostFirmwareUpdate',
        caseName: 'RejectsMismatchedBoardIdBeforeErasingFlash',
        detail: 'PASS (3.1 ms) — Board hex ID mismatch aborts safely prior to sector erase',
      },
    ],
    sourcePath: 'src/host_service/',
  },
  {
    id: 'mod-web-service',
    cmakeTarget: 'vmxdeck::web_service',
    displayName: 'Embedded HTTP / WebSocket Server & Origin Policy',
    repo: 'vmx-deck',
    tier: 3,
    tierLabel: 'Tier 3 · Host Application & Service Composition',
    language: 'C++20 + Crow v1.3.5',
    color: '#8b5cf6',
    summary:
      'Serves the embedded ~60 KB WASM Web Mixer bundle and upgrades authenticated WebSocket streams while strictly enforcing DNS-rebinding and Origin/Host security policies.',
    publicContract: [
      'WebOriginPolicy validates HTTP Host and WebSocket Origin headers against local/LAN allowlists',
      'WebListener exposes compiled-in static assets (index.html, style.css, app.js, .wasm) with CSP headers',
      'Bridges binary WebSocket frames into embr::link transport adapters with backpressure limits',
    ],
    privateHidden: [
      'Crow/Asio io_context internals and socket thread pools stay strictly PRIVATE',
      'Compressed asset byte arrays generated at build time never leak into public headers',
    ],
    dependsOn: ['mod-embr-link'],
    testDoubles: [
      'WebSocketTestClient (loopback)',
      'Synthetic HTTP Host/Origin vectors',
    ],
    unitSuites: [
      'WebOriginPolicyTest',
      'WebListenerTest',
      'WebAssetsTest',
    ],
    fuzzTargets: ['df07_web_origin', 'df08_ws_transport'],
    sampleAssertions: [
      {
        suite: 'WebOriginPolicyTest',
        caseName: 'BlocksDnsRebindingAndCrossOriginWebSocketHijack',
        detail: 'PASS (0.6 ms) — Rejects evil.example Origin and mismatched IPv6/Host headers (403)',
      },
      {
        suite: 'WebListenerTest',
        caseName: 'LoopbackWebSocketRoundTripBinaryFrames',
        detail: 'PASS (7.9 ms) — 64 binary frames echoed without fragmentation loss',
      },
      {
        suite: 'WebAssetsTest',
        caseName: 'EmbeddedWasmAndCspHeadersServedCorrectly',
        detail: 'PASS (1.1 ms) — application/wasm MIME + strict script-src self verified',
      },
    ],
    sourcePath: 'src/web_service/',
  },
  {
    id: 'mod-server-core',
    cmakeTarget: 'vmxdeck::server_core',
    displayName: 'Host Protocol Server & Audio Bridge FSM',
    repo: 'vmx-deck',
    tier: 3,
    tierLabel: 'Tier 3 · Host Application & Service Composition',
    language: 'C++20',
    color: '#14b8a6',
    summary:
      'Pure, transport-agnostic C++20 protocol engine translating between vmx::IVolumeMixer events and binary COBS/UQ1.15 wire sessions across USB serial, TCP, and WebSockets.',
    publicContract: [
      'VmxBridge subscribes once to vmx::IVolumeMixer and fans out deltas to N connected sessions',
      'ServerSession FSM enforces HELLO -> AUTH/SYNC -> READY lifecycle, epoch numbers & ping timeouts',
      'Injected deterministic Clock enables sub-millisecond unit testing of peak throttling & keepalives',
      'Supports both locked (E2EE required) and direct USB serial trust policies',
    ],
    privateHidden: [
      'Zero direct OS serial/socket syscalls — operates solely on embr::link ITransport',
      'Internal handle-to-UUID translation tables and rate-limit buckets are PRIVATE',
    ],
    dependsOn: ['mod-vmx-core', 'mod-wire-protocol', 'mod-embr-link'],
    testDoubles: [
      'vmx::mock::FakeVolumeMixer',
      'InMemoryTransport (1-byte chunking)',
      'Injected deterministic Clock',
    ],
    unitSuites: [
      'ServerSessionTest',
      'ServerWireGoldenTest',
      'VmxBridgeSharingTest',
      'Integration.TwoProcessTcpLifecycle',
      'Integration.TwoProcessSerialPty',
    ],
    fuzzTargets: [
      'df04_session_locked',
      'df05_session_open',
      'df06_vmx_bridge',
      'df14_convergence',
    ],
    sampleAssertions: [
      {
        suite: 'ServerSessionTest',
        caseName: 'Handles1ByteChunkedCobsFramesWithoutDesync',
        detail: 'PASS (1.9 ms) — Reassembles fragmented SET_SESSION_VOLUME and emits exact ACK',
      },
      {
        suite: 'ServerWireGoldenTest',
        caseName: 'SnapshotStartAndEndMatchPinnedWireBytes',
        detail: 'PASS (0.7 ms) — Byte-for-byte parity with wire_protocol v2 specification',
      },
      {
        suite: 'Integration.TwoProcessSerialPty',
        caseName: 'HostServerAndDeckClientConvergeOverLinuxPty',
        detail: 'PASS (42.5 ms) — Full handshake, peak stream & mute round-trip over PTY',
      },
    ],
    sourcePath: 'src/server/',
  },

  // =========================================================================
  // TIER 2 — Cross-Platform Audio & Shared Protocol/UI Cores
  // =========================================================================
  {
    id: 'mod-vmx-core',
    cmakeTarget: 'vmx::core & vmx::mock',
    displayName: 'Cross-Platform Per-App Audio Engine (vmx)',
    repo: 'vmx',
    tier: 2,
    tierLabel: 'Tier 2 · Audio & Shared Protocol/UI Cores',
    language: 'Zero-dep C++20 (WASAPI / CoreAudio / PipeWire)',
    color: '#22c55e',
    summary:
      'Standalone zero-dependency C++20 audio library exposing a unified IVolumeMixer interface across Windows WASAPI, macOS CoreAudio Process Taps, and Linux PipeWire/PulseAudio, paired with Humble Object test doubles.',
    publicContract: [
      'IVolumeMixer unified C++20 contract: enumerate devices/sessions, set volume/mute, stream peak meters',
      'Platform backends: Windows WASAPI Session2, macOS CoreAudio Process Taps (14.2+), Linux PipeWire/Pulse (>100% boost)',
      'vmx::mock ships FakeVolumeMixer (in-memory test double) and MockVolumeMixer (synthetic live peaks)',
      'FindPackage-installable CMake package verified by standalone consumer smoke tests',
    ],
    privateHidden: [
      'COM apartment threads, CoreAudio AudioObjectPropertyListeners, and libpulse dlopen symbols stay strictly PRIVATE',
      'Pure DSP math, peak-rate limiters, and PID responsibility trackers are isolated from OS handles',
    ],
    dependsOn: [],
    testDoubles: [
      'vmx::mock::FakeVolumeMixer',
      'MockVolumeMixer',
      'Private dbus-run-session PipeWire/PulseAudio',
    ],
    unitSuites: [
      '20 unit suites (AudioDspTest, PeakRateTest, ProcessDeviceTrackerTest, PulseBackendLogicTest, ConcurrencyStressTest under ASan/TSan)',
      'LinuxBackend.{pipewire,pulseaudio} ×8',
      'Packaging.FindPackageConsumerSmoke',
    ],
    fuzzTargets: ['15 libFuzzer targets (vf01_audio_dsp .. vf16_pulse_tracker)'],
    sampleAssertions: [
      {
        suite: 'AudioDspTest',
        caseName: 'RmsAndPeakEnvelopeClampNaNAndDenormals',
        detail: 'PASS (0.4 ms) — Zero NaN propagation across 100k fuzz-seeded PCM frames',
      },
      {
        suite: 'ConcurrencyStressTest',
        caseName: '16ThreadsChurnSessionsDuringPeakCallbacks_TSanClean',
        detail: 'PASS (38.2 ms) — 0 data races under ThreadSanitizer & AddressSanitizer',
      },
      {
        suite: 'LinuxBackend.pipewire',
        caseName: 'Allows150PercentSoftwareGainBoostOnActiveStream',
        detail: 'PASS (64.0 ms) — Verified against private dbus-run-session PipeWire daemon',
      },
    ],
    sourcePath: 'D:/dev/vmx/src/',
  },
  {
    id: 'mod-wire-protocol',
    cmakeTarget: 'vmxdeck::wire_protocol',
    displayName: 'Zero-Malloc C11 Binary Wire Protocol (UQ1.15)',
    repo: 'vmx-deck',
    tier: 2,
    tierLabel: 'Tier 2 · Audio & Shared Protocol/UI Cores',
    language: 'Zero-malloc C11',
    color: '#06b6d4',
    summary:
      'Endian-safe, fixed-point UQ1.15 binary codec and framing contract shared identically by host C++20 server, 6 bare-metal MCUs (ARM/RISC-V/Xtensa), and the 60 KB WASM browser client.',
    publicContract: [
      'Strict C11 headers defining all message opcodes (HELLO, SNAPSHOT, SET_VOLUME, PEAKS, ACK/NACK)',
      'Fixed-point UQ1.15 volume encoding (0x8000 = 100%, 0xC000 = 150%) avoids float ABI drift',
      'Zero heap allocation — encodes/decodes directly into caller-owned stack slices',
      'Shared USB VID/PID and bootloader identity constants for host auto-discovery',
    ],
    privateHidden: [
      'No transport assumptions (runs identically over USB CDC, UART, TCP, or E2EE WebSocket)',
      'Internal packing helpers enforce bounds checking before every byte read',
    ],
    dependsOn: ['mod-embr-hal'],
    testDoubles: [
      'Static stack buffers (tested on x64, ARM, RISC-V & WASM)',
    ],
    unitSuites: [
      'FrameTest',
      'CodecTest',
      'BootloaderUsbIdentity',
    ],
    fuzzTargets: ['df01_decode', 'df02_encode', 'df03_frame'],
    sampleAssertions: [
      {
        suite: 'CodecTest',
        caseName: 'RoundTripAll24MessageTypesWithZeroAllocation',
        detail: 'PASS (0.3 ms) — Bit-exact encode/decode across boundary lengths & UTF-8 names',
      },
      {
        suite: 'FrameTest',
        caseName: 'RejectsTruncatedAndCorruptedCrc16CobsFrames',
        detail: 'PASS (0.5 ms) — Single-bit flip in payload or header cleanly returns CRC_MISMATCH',
      },
      {
        suite: 'BootloaderUsbIdentity',
        caseName: 'All6BoardHexIdsMapToUniqueReleaseTags',
        detail: 'PASS (0.2 ms) — Verified F411/G474/RP2350-ARM/RP2350-RV/ESP32-P4/ESP32-S3 tags',
      },
    ],
    sourcePath: 'src/wire_protocol/',
  },
  {
    id: 'mod-client-core',
    cmakeTarget: 'vmxdeck::client_core',
    displayName: 'Portable C11 Client State, App & Strip-Diff UI',
    repo: 'vmx-deck',
    tier: 2,
    tierLabel: 'Tier 2 · Audio & Shared Protocol/UI Cores',
    language: 'Zero-malloc C11',
    color: '#3b82f6',
    summary:
      'Hardware-independent C11 client brain containing the mixer state table, protocol handler, 5-mode UI layout engine, CPU/perf telemetry, and 10×24 px strip-diff checksum renderer.',
    publicContract: [
      'Fixed-capacity state store for devices, sessions, peak hold decay & selection cursors',
      '5 UI modes (Mixer List, Focus VU, Fader Bank, Settings, 5-page Diagnostics) adapting to 240×240..800×480',
      'Strip-diff renderer computes per-block checksums and flushes only dirty horizontal spans to SPI DMA',
      'Pure C11 CPU share (4s / 1m) and knob-to-screen latency telemetry (CpuStats & PerfStats)',
    ],
    privateHidden: [
      'Zero FreeRTOS, ST7789, GPIO, or Emscripten headers inside client_core',
      'Font bitmaps, RGB565 palettes, and strip-checksum caches remain file-static',
    ],
    dependsOn: ['mod-wire-protocol'],
    testDoubles: [
      'Virtual display target (240×240..800×480)',
      'FNV-1a framebuffer golden oracle',
    ],
    unitSuites: [
      'ClientCoreTest',
      'ClientUiTest (7 sizes)',
      'ClientUiGoldenTest (18 exact FNV-1a screens)',
      'CpuStatsTest',
      'PerfStatsTest',
    ],
    fuzzTargets: ['df10_client_proto', 'df11_client_state', 'df12_client_ui'],
    sampleAssertions: [
      {
        suite: 'ClientUiGoldenTest',
        caseName: 'All18ReferenceScreensMatchPinnedFnv1aHashes',
        detail: 'PASS (4.8 ms) — Pixel-identical 320×240 RGB565 output across Mixer/Focus/Fader/Settings/Diag',
      },
      {
        suite: 'ClientUiTest',
        caseName: 'LayoutScalesCleanlyAcross7PanelGeometries',
        detail: 'PASS (3.1 ms) — 240×240, 320×240, 480×320, 800×480 render with zero out-of-bounds writes',
      },
      {
        suite: 'PerfStatsTest',
        caseName: 'TracksKnobToScreenLatencyAndSleepDutyCycle',
        detail: 'PASS (0.4 ms) — Rolling 10s frame rate & worst-case knob latency verified',
      },
    ],
    sourcePath: 'src/client_core/',
  },

  // =========================================================================
  // TIER 1 — Embr Secure Networking, Bootloader & Drivers
  // =========================================================================
  {
    id: 'mod-embr-link',
    cmakeTarget: 'embr::link_*',
    displayName: 'E2EE Secure Channel, Pairing & Transports (embr)',
    repo: 'embr',
    tier: 1,
    tierLabel: 'Tier 1 · Secure Networking, Bootloader & Drivers',
    language: 'C11 + C++20 (X25519 / XChaCha20-Poly1305)',
    color: '#ec4899',
    summary:
      'Reusable encrypted link layer providing X25519 ephemeral key exchange, XChaCha20-Poly1305 AEAD framing, persistent pairing stores, and pluggable Serial/TCP/InMemory transports.',
    publicContract: [
      'C11 SecureChannel (X25519 + XChaCha20-Poly1305) compiles for host C++, MCUs, and Emscripten WASM',
      'PairingStore manages trusted device keys, revocation, and constant-time MAC verification',
      'Unified ITransport abstraction covering USB serial, TCP listeners, and fault-injectable memory pipes',
      'SerialPortWatcher emits cross-platform USB VID/PID hotplug notifications',
    ],
    privateHidden: [
      'Monocypher primitives, nonce counters, and OS termios/Win32 OVERLAPPED handles stay PRIVATE',
      'Automatic zeroization of ephemeral DH secrets on handshake completion or error',
    ],
    dependsOn: [],
    testDoubles: [
      'InMemoryTransport (fault-injectable)',
      'PseudoTerminal PTY',
      'TestSocket',
    ],
    unitSuites: [
      'SecureChannelTest',
      'PairingTest',
      'TransportTest',
      'TcpListenerTest',
      'SerialPortWatcherTest',
    ],
    fuzzTargets: ['5 libFuzzer targets (f18..f22)'],
    sampleAssertions: [
      {
        suite: 'SecureChannelTest',
        caseName: 'RejectsReplayedAndTamperedXChaCha20Poly1305Frames',
        detail: 'PASS (1.3 ms) — Nonce replay & 1-bit ciphertext mutation fail AEAD tag check',
      },
      {
        suite: 'PairingTest',
        caseName: 'RevokedPeerCannotReconnectAfterKeyRemoval',
        detail: 'PASS (0.9 ms) — PairingStore persists JSON atomically and blocks revoked pubkey',
      },
      {
        suite: 'TransportTest',
        caseName: 'HandlesPartialWritesAndFaultInjectedDisconnects',
        detail: 'PASS (2.2 ms) — Graceful EOF propagation across PTY and InMemoryTransport',
      },
    ],
    sourcePath: 'D:/dev/embr/src/link/',
  },
  {
    id: 'mod-embr-boot',
    cmakeTarget: 'embr::boot_*',
    displayName: 'Signed Ed25519 Bootloader & OTA Updater (embr)',
    repo: 'embr',
    tier: 1,
    tierLabel: 'Tier 1 · Secure Networking, Bootloader & Drivers',
    language: 'C11 + C++20 (Ed25519 + Dual-Slot / Rollback)',
    color: '#fb7185',
    summary:
      'Power-cut-resilient embedded bootloader and host DeviceUpdater with pinned Ed25519 signatures, hardware rollback protection, 10-second trial boot, and 100% LLVM branch coverage.',
    publicContract: [
      'Deterministic boot decision engine: verifies Ed25519 signature, board ID, anti-rollback version & trial flag',
      'Power-cut-safe metadata state machine tested across 1,000,000+ randomized flash write interruptions',
      'Host C++20 DeviceUpdater + boot_bench CLI orchestrate chunked flashing over USB/UART',
      'Zero dynamic memory allocation inside MCU bootloader image (<16 KB footprint)',
    ],
    privateHidden: [
      'Flash geometry quirks (STM32F4 variable sectors, STM32G4 64-bit ECC double-words, QSPI XIP) stay behind FlashOps',
      'Internal trailer magic formats and scratch-swap mechanics never leak to callers',
    ],
    dependsOn: ['mod-embr-hal', 'mod-embr-link'],
    testDoubles: [
      'FakeFlash (STM32F4/G4 ECC/QSPI)',
      'SimDevice',
      'FaultyTransport',
    ],
    unitSuites: [
      'BootDecisionTest (B01-B12)',
      'UpdateFlowTest (H01-H15)',
      'SessionTest (M01-M13)',
      'PowerCutTest (1M+ random cuts)',
      '100% LLVM branch coverage',
    ],
    fuzzTargets: ['12 libFuzzer targets (f01..f12)'],
    sampleAssertions: [
      {
        suite: 'BootDecisionTest',
        caseName: 'B07_UnconfirmedTrialImageRollsBackAfterWatchdogReset',
        detail: 'PASS (0.6 ms) — Unconfirmed trial slot automatically reverts to last confirmed image',
      },
      {
        suite: 'PowerCutTest',
        caseName: 'Survives1MillionRandomizedMidEraseAndMidProgramPowerCuts',
        detail: 'PASS (184 ms) — 0 bricked states across STM32F4, STM32G4 ECC & QSPI flash models',
      },
      {
        suite: 'UpdateFlowTest',
        caseName: 'H11_ForgedEd25519SignatureAbortedWithAuditCode',
        detail: 'PASS (1.4 ms) — Bootloader refuses activation and preserves active slot',
      },
    ],
    sourcePath: 'D:/dev/embr/src/boot/',
  },
  {
    id: 'mod-embr-drv',
    cmakeTarget: 'embr::drv_*',
    displayName: 'Stateless Caller-Owned Peripheral Drivers (embr)',
    repo: 'embr',
    tier: 1,
    tierLabel: 'Tier 1 · Secure Networking, Bootloader & Drivers',
    language: 'Zero-malloc C11 (8 drivers)',
    color: '#f97316',
    summary:
      'Eight clean, stateless, caller-owned C11 hardware drivers (ST7789 display, quadrature encoder, USB CDC serial, PWM backlight, status LED, BME280, SPI NOR) matched 1:1 with Renode C# peripheral models.',
    publicContract: [
      'Caller allocates driver state structs statically — zero hidden globals or malloc calls',
      '8 modular CMake targets: st7789, encoder, serial_usb, backlight, led, bme280, spi_nor, button',
      'Pure HAL injection allows running every driver natively on host via DriverFakes.h',
      '1:1 C# Renode digital twin models (EmbrSt7789, EmbrQuadEncoder) validate exact bus timings',
    ],
    privateHidden: [
      'ST7789 init command sequences, MADCTL orientation tables, and quadrature debounce state machines',
      'SPI DMA completion callbacks and USB CDC ring-buffer pointer arithmetic',
    ],
    dependsOn: ['mod-embr-hal', 'mod-embr-os'],
    testDoubles: [
      'DriverFakes.h',
      '1:1 C# Renode models (EmbrSt7789, EmbrQuadEncoder...)',
    ],
    unitSuites: [
      'DriversTest',
      'Bme280Test',
      'SpiNorTest',
    ],
    fuzzTargets: ['4 libFuzzer targets (f14..f17)'],
    sampleAssertions: [
      {
        suite: 'DriversTest',
        caseName: 'St7789_PartialWindowFlushEmitsExactCasetRasetRamwr',
        detail: 'PASS (0.5 ms) — Verified SPI command bytes & DMA byte count for 10×24 px strip',
      },
      {
        suite: 'DriversTest',
        caseName: 'QuadEncoder_FiltersContactBounceAndDetectsLongPress700ms',
        detail: 'PASS (0.4 ms) — Gray-code transitions reject glitch pulses without losing detents',
      },
      {
        suite: 'SpiNorTest',
        caseName: 'PageProgramWrapsAndPollsWipRegisterCorrectly',
        detail: 'PASS (0.6 ms) — Cross-page write splits into 256-byte transactions safely',
      },
    ],
    sourcePath: 'D:/dev/embr/src/drv/',
  },

  // =========================================================================
  // TIER 0 — Embr Core Foundations
  // =========================================================================
  {
    id: 'mod-embr-os',
    cmakeTarget: 'embr::os & embr::os_hal',
    displayName: 'Zero-Heap RTOS Abstraction & Shared Kernel Core',
    repo: 'embr',
    tier: 0,
    tierLabel: 'Tier 0 · Embedded HAL, Codec & RTOS Foundations',
    language: 'Zero-heap C11 / C++20',
    color: '#eab308',
    summary:
      'Portable RTOS primitive layer unifying FreeRTOS (6 Renode/silicon boards), Zephyr 4.4.3 (QEMU), and host threads (embr::os_host under TSan) over a shared src/os/common/ kernel core.',
    publicContract: [
      'Static tasks, mutexes, binary/counting waiters, monotonic clocks, and deferred timers (later)',
      'Identical contract test suite passes on Host (pthreads/Win32), FreeRTOS, and Zephyr 4.4.3',
      'Zero heap allocation — all kernel control blocks live in caller-provided static storage',
      'Deterministic test clock mode accelerates multi-second timeout tests into microseconds',
    ],
    privateHidden: [
      'FreeRTOS StaticTask_t, Zephyr k_thread, and POSIX pthread_cond_t structs stay opaque',
      'ISR-safe critical section nesting counters and priority-inheritance hooks',
    ],
    dependsOn: ['mod-embr-hal'],
    testDoubles: [
      'embr::os_host (real threads + test clock under TSan)',
      'FreeRTOS 6 boards in Renode',
      'Zephyr 4.4.3 in QEMU',
    ],
    unitSuites: [
      'ContractTest (task/mutex/object/time/later)',
      'CppTest',
      'WaiterTest',
      'SharedObjectTest',
    ],
    fuzzTargets: [],
    sampleAssertions: [
      {
        suite: 'ContractTest',
        caseName: 'WaiterAndLaterTimer_NoLostWakeupsUnderTSan',
        detail: 'PASS (3.4 ms) — Verified concurrent signal/wait handoffs with zero race reports',
      },
      {
        suite: 'SharedObjectTest',
        caseName: 'ReferenceCountedPoolReturnsZeroLeaksOnTeardown',
        detail: 'PASS (0.5 ms) — Static object slots reclaimed deterministically',
      },
      {
        suite: 'ContractTest',
        caseName: 'Zephyr443_QemuAndFreeRtos_PassIdenticalSuite',
        detail: 'PASS (1.9 s) — 100% behavioral parity across Host, FreeRTOS & Zephyr',
      },
    ],
    sourcePath: 'D:/dev/embr/src/os/',
  },
  {
    id: 'mod-embr-hal',
    cmakeTarget: 'embr::hal & embr::codec',
    displayName: 'Multi-MCU HAL (17 Peripherals) + COBS/CRC-16 Codec',
    repo: 'embr',
    tier: 0,
    tierLabel: 'Tier 0 · Embedded HAL, Codec & RTOS Foundations',
    language: 'Zero-malloc C11 (STM32F4/G4, RP2350, ESP32-P4/S3)',
    color: '#94a3b8',
    summary:
      'Bedrock hardware abstraction spanning 17 selectable MCU peripherals across 4 silicon families alongside the zero-allocation COBS framing and CRC-16/CCITT codec used by every link in the stack.',
    publicContract: [
      '17 selectable HAL interfaces (GPIO, SPI DMA, UART, USB DWC2/OTG, Flash, PWM, ADC, I2C, Watchdog, Power)',
      'Zero-allocation COBS encoder/decoder and CRC-16/CCITT-FALSE verifier (embr::codec)',
      '4 MCU family backends (STM32F4, STM32G4, RP2350 ARM+RISC-V, ESP32-P4/S3) behind identical headers',
      'Pin-level and IRQ-sweep hardware verification via EmbrPinProbe & EmbrIrqSweep in Renode',
    ],
    privateHidden: [
      'Raw silicon MMIO registers, NVIC/PLIC interrupt vectors, clock trees, and DMA channel muxes',
      'Vendor SDK quirks (STM32 LL, Pico-SDK PIO, ESP-IDF GDMA) are walled off behind PRIVATE CMake targets',
    ],
    dependsOn: [],
    testDoubles: [
      'FakeChip.h',
      'FakeTick',
      'EmbrPinProbe & EmbrIrqSweep in Renode',
    ],
    unitSuites: [
      '16 HAL unit suites (Adc/Spi/Flash/Power/TimerQueue/UartEngine)',
      'CobsTest',
      'Crc16Test',
      '28 Renode firmware examples',
    ],
    fuzzTargets: [
      'f13_codec_frame',
      'f23_dwc2',
      'f24_sealed_blocks',
    ],
    sampleAssertions: [
      {
        suite: 'CobsTest',
        caseName: 'EncodeDecodeZeroOverheadAnd254ByteRunEdgeCases',
        detail: 'PASS (0.3 ms) — Verified 0x00 framing invariants across all lengths 0..512 bytes',
      },
      {
        suite: 'UartEngineTest',
        caseName: 'DmaRingBufferHandlesRxIdleAndOverrunGracefully',
        detail: 'PASS (0.8 ms) — FakeChip.h confirms zero lost frames under burst traffic',
      },
      {
        suite: 'Renode Examples',
        caseName: '28PeripheralExamplesPassEmbrPinProbeAndIrqSweep',
        detail: 'PASS (6.4 s) — Verified GPIO, SPI DMA, PWM, Flash & USB across all 4 MCU families',
      },
    ],
    sourcePath: 'D:/dev/embr/src/hal/ & src/codec/',
  },
];

export const COMPOSABLE_MODULE_MAP: Record<string, ComposableModuleSpec> =
  Object.fromEntries(COMPOSABLE_MODULES.map((m) => [m.id, m]));
