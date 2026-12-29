import type { DocEntry } from '../types';

export const DOCS_INDEX: DocEntry[] = [
  // =========================================================================
  // vmx-deck (20 docs)
  // =========================================================================
  {
    id: 'deck-readme',
    title: 'VMX Deck Overview & Quickstart',
    repo: 'vmx-deck',
    category: 'Overview',
    filePath: 'README.md',
    summary:
      'Top-level introduction to VMX Deck: physical USB-C per-app audio mixer, desktop host apps for macOS/Windows/Linux, encrypted Web Mixer, and 6 supported MCU boards.',
    highlights: [
      'Hardware mixer built around GMT020-02 320x240 ST7789VW IPS display and K1/K2 quadrature encoders.',
      'Unified C++20 AppCore powering SwiftUI macOS, WinUI 3 Windows, and systemd Linux hosts.',
      'Zero-hardware verification with Renode digital twins and SDL2 front-panel simulator.',
    ],
    tags: ['overview', 'quickstart', 'vmx-deck', 'macos', 'windows', 'linux', 'boards'],
    relatedExhibitId: 'macbook-host',
  },
  {
    id: 'deck-agents',
    title: 'VMX Deck AGENTS.md Engineering Guide',
    repo: 'vmx-deck',
    category: 'Build & Tooling',
    filePath: 'AGENTS.md',
    summary:
      'Operational contract for engineers and AI agents covering vmxdeck.py workflows, CMake presets, mandatory test gates, layering boundaries, and REUSE/SPDX hygiene.',
    highlights: [
      'Always build and verify via vmxdeck.py and CMakePresets.json across host, firmware, and web.',
      'Enforces zero product logic leaking into embr and zero OS headers leaking out of vmx.',
      'Documents required Tier 1-4 checks before merging protocol or bootloader changes.',
    ],
    tags: ['agents', 'workflow', 'vmxdeck.py', 'presets', 'ci', 'invariants'],
    relatedExhibitId: 'harness-citadel',
  },
  {
    id: 'deck-architecture',
    title: 'VMX Deck C4 System Architecture',
    repo: 'vmx-deck',
    category: 'Architecture',
    filePath: 'docs/topics/architecture.md',
    summary:
      'C4 Context, Container, and Component diagrams tracing audio control from physical knobs and browser sliders through AppCore, VmxBridge, and OS audio backends.',
    highlights: [
      'Details MixerModel canonical ordering, handle allocation, and delta propagation.',
      'Explains simultaneous USB deck + remote Web Mixer synchronization via ClientHost and ServerSession.',
      'Maps thread ownership across audio callbacks, serial I/O, and UI rendering.',
    ],
    tags: ['architecture', 'c4', 'AppCore', 'MixerModel', 'ClientHost', 'VmxBridge', 'ServerSession'],
    relatedExhibitId: 'macbook-host',
  },
  {
    id: 'deck-build-architecture',
    title: 'Triple-Toolchain CMake Build Architecture',
    repo: 'vmx-deck',
    category: 'Build & Tooling',
    filePath: 'docs/topics/build_architecture.md',
    summary:
      'How one CMake tree cleanly builds native host apps, cross-compiled firmware for 6 MCU boards, and the 60 KB Emscripten WebAssembly web client across 20 presets.',
    highlights: [
      'Host (Clang/GCC/MSVC), Firmware (arm-none-eabi / riscv32 / ESP-IDF), and Web (Emscripten) toolchains.',
      '20 CMakePresets.json configurations orchestrated by tools/vmxdeck.py.',
      'REUSE 3.0 compliance and automated SPDX 2.3 SBOM generation in CI.',
    ],
    tags: ['cmake', 'presets', 'toolchain', 'emscripten', 'esp-idf', 'spdx', 'sbom', 'reuse'],
    relatedExhibitId: 'harness-citadel',
  },
  {
    id: 'deck-hardware',
    title: 'Hardware Wiring, Pinouts & 6 Supported Boards',
    repo: 'vmx-deck',
    category: 'Hardware & Boards',
    filePath: 'docs/topics/hardware.md',
    summary:
      'Complete dual-breadboard schematics, BOM, GMT020-02 ST7789VW display wiring, K1/K2 encoder hookups, and exact pin maps for all 6 first-class MCU boards.',
    highlights: [
      'Pinout matrices for Black Pill F411, WeAct G474, Pico 2 ARM/RISC-V, ESP32-P4-Pico, and ESP32-S3 Feather.',
      'Explains STM32G474CE PB8=BOOT0 shift to PB9 and RP2350 PIO0 SM0/SM1 encoder decoding.',
      'Documents SPI DMA, PWM/LEDC backlight dimming, and SWD/UF2/esptool flashing.',
    ],
    tags: ['hardware', 'pinout', 'blackpill', 'stm32', 'rp2350', 'esp32', 'st7789', 'encoders', 'bom'],
    relatedExhibitId: 'hardware-deck',
  },
  {
    id: 'deck-emulation',
    title: 'Renode Digital Twins & SDL2 Front-Panel Simulation',
    repo: 'vmx-deck',
    category: 'Emulation & Twins',
    filePath: 'docs/topics/emulation.md',
    summary:
      'Guide to running unmodified firmware ELFs inside Renode with 60+ C# peripheral models and iterating on firmware UI screens at 60 FPS using SDL2 client_front_panel_sim.',
    highlights: [
      '10-check Renode HIL E2E verifies boot, UART sync, volume, mute, backlight, screens, sleep, and USB suspend.',
      'Bootloader E2E validates signed OTA, E14 forged signatures, power cuts, and crash rollback.',
      'SDL2 front-panel simulator mirrors the exact 320x240 pixel buffer and K1/K2 controls on desktop.',
    ],
    tags: ['emulation', 'renode', 'digital-twins', 'sdl2', 'front-panel', 'e2e', 'hil'],
    relatedExhibitId: 'harness-citadel',
  },
  {
    id: 'deck-security',
    title: 'VMX Deck Security & Threat Model',
    repo: 'vmx-deck',
    category: 'Protocol & Security',
    filePath: 'docs/topics/security.md',
    summary:
      'End-to-end security analysis covering X25519 + XChaCha20-Poly1305 WebSocket encryption, QR pairing fragments, WebOriginPolicy anti-DNS-rebinding, SHA-256 tokens, and Ed25519 OTA.',
    highlights: [
      'VXSC01 AEAD channel protects LAN remote control without browser TLS certificate warnings.',
      'Pairing URL #pair=<code>&key=<fp> keeps secrets inside the client-only URL fragment.',
      '256-bit persistent tokens stored strictly as SHA-256 hashes; dual-key Ed25519 gates firmware flashes.',
    ],
    tags: ['security', 'threat-model', 'x25519', 'xchacha20', 'ed25519', 'pairing', 'csp', 'dns-rebinding'],
    relatedExhibitId: 'web-mixer-island',
  },
  {
    id: 'deck-testing-strategy',
    title: 'Five-Tier Verification Pyramid & Fuzzing Strategy',
    repo: 'vmx-deck',
    category: 'Testing & Fuzzing',
    filePath: 'docs/topics/testing_strategy.md',
    summary:
      'Structured verification pyramid from fast GoogleTest unit suites and 56 libFuzzer targets through SDL2/boot_bench, Renode HIL E2E, and physical board qualification.',
    highlights: [
      'Tier 1-2: Host unit/integration suites with vmx::mock and deterministic clocks.',
      'Tier 3: 56 libFuzzer harnesses (17 vmx-deck, 15 vmx, 24 embr) with CI corpus replay + ASan/UBSan.',
      'Tier 4-5: Automated Renode E2E across boards plus physical WeAct Black Pill verification.',
    ],
    tags: ['testing', 'pyramid', 'libfuzzer', 'fuzzing', 'asan', 'ubsan', 'ci', 'renode'],
    relatedExhibitId: 'harness-citadel',
  },
  {
    id: 'deck-development',
    title: 'Local Development Setup & Workbench Guide',
    repo: 'vmx-deck',
    category: 'Build & Tooling',
    filePath: 'docs/topics/development.md',
    summary:
      'Day-to-day developer handbook for bootstrapping toolchains, running vmxdeck.py build/test/sim commands, debugging via SWD OpenOCD, and inspecting live wire traces.',
    highlights: [
      'Step-by-step setup on macOS, Windows, and Linux including ARM/RISC-V/ESP-IDF/Emscripten SDKs.',
      'How to launch the FTXUI TUI, SDL2 simulator, and local Crow Web Mixer together.',
      'Tips for capturing USB CDC wire dumps and SWD RTT/UART diagnostic logs.',
    ],
    tags: ['development', 'setup', 'openocd', 'swd', 'ftxui', 'workbench', 'debugging'],
    relatedExhibitId: 'grand-library',
  },
  {
    id: 'deck-releasing',
    title: 'Release Engineering, Signing & Firmware Packaging',
    repo: 'vmx-deck',
    category: 'Build & Tooling',
    filePath: 'docs/topics/releasing.md',
    summary:
      'How release artifacts are built, Ed25519-signed with Release Key ID 1, packaged per board tag (-full.hex, UF2, -full.bin), and bundled with SPDX 2.3 SBOMs.',
    highlights: [
      'Board release tags: blackpill-f411, weact-g474, pico2-rp2350-arm/riscv, esp32p4-pico, esp32s3-feather.',
      'Separates factory combined images (-full.hex / -full.bin) from signed OTA slot payloads.',
      'Documents reproducible builds, notarization hooks, and Key ID 1 key-handling procedures.',
    ],
    tags: ['releasing', 'signing', 'ed25519', 'uf2', 'hex', 'esptool', 'sbom', 'packaging'],
    relatedExhibitId: 'bootloader-vault',
  },
  {
    id: 'deck-coding-style',
    title: 'Coding Style & Zero-Allocation Embedded Rules',
    repo: 'vmx-deck',
    category: 'Overview',
    filePath: 'docs/topics/coding_style.md',
    summary:
      'C11, C++20, Swift 6, C#, and Python style guidelines enforcing warnings-as-errors, deterministic static allocation in firmware, and strict module boundaries.',
    highlights: [
      'Zero dynamic heap allocations in client_core, wire_protocol, firmware, and bootloader.',
      'Strict compiler flags (-Wall -Wextra -Werror) with clang-format and clang-tidy gates.',
      'Clear naming conventions separating C11 ABI symbols from C++20 namespaces.',
    ],
    tags: ['coding-style', 'c11', 'cpp20', 'zero-heap', 'clang-tidy', 'formatting'],
    relatedExhibitId: 'grand-library',
  },
  {
    id: 'deck-documentation',
    title: 'Documentation Architecture & Doxygen Publishing',
    repo: 'vmx-deck',
    category: 'Overview',
    filePath: 'docs/topics/documentation.md',
    summary:
      'How markdown topic guides, module READMEs, C4 diagrams, and Doxygen API references are authored, link-checked, and published cohesively across the ecosystem.',
    highlights: [
      'Defines the Diataxis-inspired split between tutorials, topic guides, and API references.',
      'Automated broken-link checking and Doxygen warning-free CI gates.',
      'Cross-repo navigation unifying vmx-deck, vmx, and embr documentation sites.',
    ],
    tags: ['documentation', 'doxygen', 'markdown', 'diataxis', 'links', 'library'],
    relatedExhibitId: 'grand-library',
  },
  {
    id: 'deck-macos-app',
    title: 'macOS Menu Bar App (Swift 6 / SwiftUI)',
    repo: 'vmx-deck',
    category: 'Platform Backends',
    filePath: 'apps/macos/README.md',
    summary:
      'Architecture of the native macOS host shell: CVmxDeckAppCore C bridge, VmxDeckKit Swift package, VmxDeckMenuBar SwiftUI popover, and TCC System Audio Recording onboarding.',
    highlights: [
      'Swift 6 strict concurrency wrapping CVmxDeckAppCore snapshots with zero raw CoreAudio logic in Swift.',
      'Menu bar icon indicates USB deck link state, web clients, and available OTA firmware updates.',
      'Guides users smoothly through macOS 14.2+ Process Tap authorization.',
    ],
    tags: ['macos', 'swift', 'swiftui', 'CVmxDeckAppCore', 'VmxDeckKit', 'VmxDeckMenuBar', 'tcc'],
    relatedExhibitId: 'macbook-host',
  },
  {
    id: 'deck-windows-app',
    title: 'Windows Tray App (C# / .NET 10 / WinUI 3)',
    repo: 'vmx-deck',
    category: 'Platform Backends',
    filePath: 'apps/windows/README.md',
    summary:
      'Design of the native Windows 11 tray application combining WinUI 3 XAML views with the C++/CLI VmxDeckBridge interop layer over vmxdeck::app_core.',
    highlights: [
      'VmxDeckBridge marshals AppCore snapshots and commands cleanly into .NET 10 view models.',
      'Integrates with Windows notification area, startup registration, and USB COM port discovery.',
      'Shares identical DeviceUpdater OTA and QR web pairing UI patterns with macOS.',
    ],
    tags: ['windows', 'winui3', 'dotnet', 'csharp', 'cpp-cli', 'VmxDeckBridge', 'tray'],
    relatedExhibitId: 'macbook-host',
  },
  {
    id: 'deck-wire-protocol',
    title: 'Wire Protocol Specification (COBS / CRC-16 / UQ1.15)',
    repo: 'vmx-deck',
    category: 'Protocol & Security',
    filePath: 'src/wire_protocol/README.md',
    summary:
      'Byte-level binary specification for vmxdeck::wire_protocol: 6-byte header, <=256-byte payload, CRC-16/CCITT-FALSE, COBS framing, UQ1.15 volumes, and PEAK_BATCH.',
    highlights: [
      'UQ1.15 fixed-point gain representation (0x8000 = 100%, 0xC000 = 150% Linux boost).',
      'PEAK_BATCH compresses up to 50 meter updates into a single USB or WebSocket frame.',
      'Documents 40 ms TX coalescing, 500 ms local echo hold, and 1200-baud bootloader touch.',
    ],
    tags: ['wire-protocol', 'cobs', 'crc16', 'uq1.15', 'peak-batch', 'cdc-acm', 'framing'],
    relatedExhibitId: 'usb-wire-bridge',
  },
  {
    id: 'deck-client',
    title: 'MCU Firmware Client Architecture (4 FreeRTOS Tasks)',
    repo: 'vmx-deck',
    category: 'Hardware & Boards',
    filePath: 'src/client/README.md',
    summary:
      'Firmware composition on the 6 supported boards: ProtocolTask, InputTask, DisplayTask, and HealthTask running over embr::os and embr::hal.',
    highlights: [
      '10-strip ping-pong DMA + 32px block checksum diffing achieves 14 ms ST7789VW refreshes on Black Pill.',
      'HealthTask supervises hardware watchdogs and confirms 10-second OTA trials.',
      'Enumerates USB CDC as VXD-<UID> and handles display sleep/wake and USB suspend cleanly.',
    ],
    tags: ['firmware', 'freertos', 'ProtocolTask', 'InputTask', 'DisplayTask', 'HealthTask', 'dma'],
    relatedExhibitId: 'hardware-deck',
  },
  {
    id: 'deck-client-core',
    title: 'Portable C11 Client Core & 5-Screen UI State',
    repo: 'vmx-deck',
    category: 'Modules & API',
    filePath: 'src/client_core/README.md',
    summary:
      'Hardware-independent C11 mixer model and renderer powering MIXER_LIST, FOCUS_VU, FADER_BANK, SETTINGS, and 5-page DIAGNOSTICS across MCUs, SDL2, and WASM.',
    highlights: [
      'Zero dynamic allocations and zero OS/HAL dependencies for effortless portability and fuzzing.',
      'K1/K2 encoder state machine with short-press, long-press, and backlight/rate settings.',
      'Dirty-block checksum tracking eliminates redundant SPI transfers on static pixels.',
    ],
    tags: ['client_core', 'c11', 'screens', 'MIXER_LIST', 'FOCUS_VU', 'FADER_BANK', 'DIAGNOSTICS'],
    relatedExhibitId: 'hardware-deck',
  },
  {
    id: 'deck-bootloader',
    title: 'VMX Deck Signed USB Bootloader',
    repo: 'vmx-deck',
    category: 'Bootloader',
    filePath: 'src/bootloader/README.md',
    summary:
      'Board-level bootloader integration over embr::boot_*: VXB-<UID> USB mode, dual Ed25519 keys, RAM-resident STM32/RP2350 updater, ESP-IDF factory app, and rollback.',
    highlights: [
      'Key ID 1 (release) auto-accepts OTA from DeviceUpdater; Key ID 0 (test) requires physical K2 consent.',
      'Rejects forged signatures and cross-board images via boardHexId validation (E14).',
      'Automatic crash-loop and watchdog rollback if HealthTask fails to confirm within 10 seconds.',
    ],
    tags: ['bootloader', 'ed25519', 'vxb', 'ota', 'rollback', 'DeviceUpdater', 'k2-consent'],
    relatedExhibitId: 'bootloader-vault',
  },
  {
    id: 'deck-web-client',
    title: '60 KB Emscripten WebAssembly Mixer Client',
    repo: 'vmx-deck',
    category: 'Protocol & Security',
    filePath: 'src/web_client/README.md',
    summary:
      'Browser remote-control frontend compiling C11 wire_protocol, client_core, and embr::link_channel into standalone vmxdeck_web_client.wasm.',
    highlights: [
      '~60 KB total WASM footprint with zero external JS frameworks or CDN requests.',
      'Terminates X25519 + XChaCha20-Poly1305 AEAD (VXSC01) directly inside WebAssembly memory.',
      'Supports QR fragment pairing (#pair=<code>&key=<fp>) and persistent SHA-256 token reconnect.',
    ],
    tags: ['web-client', 'wasm', 'emscripten', 'vxsc01', 'qr', 'pairing', 'websocket'],
    relatedExhibitId: 'web-mixer-island',
  },
  {
    id: 'deck-app-core',
    title: 'vmxdeck::app_core Shared Host Runtime',
    repo: 'vmx-deck',
    category: 'Architecture',
    filePath: 'src/app_core/README.md',
    summary:
      'Internal architecture of AppCore, MixerModel, ClientHost, VmxBridge, ServerSession, and DeviceUpdater—the single C++20 brain behind every host platform.',
    highlights: [
      'Thread-safe immutable snapshots feed SwiftUI, WinUI 3, FTXUI, and WebSocket clients alike.',
      'DeviceUpdater automates 1200-baud touch, VXB-<UID> re-enumeration, chunked upload, and trial wait.',
      'Exposes clean C ABI (CVmxDeckAppCore) for non-C++ shells.',
    ],
    tags: ['app_core', 'AppCore', 'MixerModel', 'ClientHost', 'VmxBridge', 'ServerSession', 'DeviceUpdater'],
    relatedExhibitId: 'macbook-host',
  },

  // =========================================================================
  // vmx (13 docs)
  // =========================================================================
  {
    id: 'vmx-readme',
    title: 'VMX v0.6.1 Cross-Platform Audio Library README',
    repo: 'vmx',
    category: 'Overview',
    filePath: 'README.md',
    summary:
      'Overview of vmx v0.6.1: a zero-dependency C++20 library for discovering and controlling per-application volume, mute, and live peak meters across Windows, macOS, and Linux.',
    highlights: [
      'Clean OS-leak-free public API: VolumeMixer -> AudioDevice -> AudioSession.',
      'Supports Windows WASAPI, macOS 14.2+ CoreAudio Process Taps, and Linux PipeWire/PulseAudio.',
      'Ships vmx::mock for deterministic host testing without physical audio hardware.',
    ],
    tags: ['vmx', 'v0.6.1', 'audio', 'cpp20', 'VolumeMixer', 'AudioDevice', 'AudioSession'],
    relatedExhibitId: 'vmx-pavilion',
  },
  {
    id: 'vmx-architecture',
    title: 'VMX Core Architecture & Concurrency Model',
    repo: 'vmx',
    category: 'Architecture',
    filePath: 'docs/architecture.md',
    summary:
      'Internal architecture of vmx: PIMPL ABI isolation, async FIFO NotificationDispatcher, PeakRouter adaptive rate ladder (2.5-40 Hz), and platform backend contract.',
    highlights: [
      'NotificationDispatcher decouples OS audio callbacks onto an async FIFO worker to eliminate deadlocks.',
      'PeakRouter dynamically steps metering cadence between 2.5 Hz and 40 Hz based on subscriber demand.',
      'Strict zero-OS-header leakage across all public headers in include/vmx/.',
    ],
    tags: ['vmx', 'architecture', 'NotificationDispatcher', 'PeakRouter', 'abi', 'concurrency'],
    relatedExhibitId: 'vmx-pavilion',
  },
  {
    id: 'vmx-macos-arch',
    title: 'macOS CoreAudio Process Taps Architecture',
    repo: 'vmx',
    category: 'Platform Backends',
    filePath: 'docs/macos-architecture.md',
    summary:
      'Deep dive into macOS 14.2+ AudioHardwareCreateProcessTap, passive-to-active TCC promotion, WebKit host attribution, ProcessDeviceTracker pause retention, VolumeMemory, and lock-free AudioDsp.',
    highlights: [
      'Promotes CATapUnmuted -> CATapMutedWhenTapped cleanly as System Audio Recording TCC is granted.',
      'Resolves WebKit/Chromium helper PIDs via responsibility_get_pid_responsible_for_pid.',
      'Real-time AudioDsp ramps gain without locks or allocations inside the CoreAudio IOProc.',
    ],
    tags: ['macos', 'coreaudio', 'process-tap', 'tcc', 'webkit', 'AudioDsp', 'ProcessDeviceTracker', 'VolumeMemory'],
    relatedExhibitId: 'audio-apps-stage',
  },
  {
    id: 'vmx-windows-arch',
    title: 'Windows WASAPI & COM Two-Phase Teardown Architecture',
    repo: 'vmx',
    category: 'Platform Backends',
    filePath: 'docs/windows-architecture.md',
    summary:
      'How vmx tames Windows WASAPI and COM apartments using QueuedWorkThread and two-phase dormant teardown for rock-solid device hot-plug and shutdown.',
    highlights: [
      'All COM/WASAPI interface calls serialize safely on QueuedWorkThread.',
      'Two-phase dormant teardown unregisters notification sinks before releasing COM references.',
      'Maps Windows IAudioSessionControl2, IAudioMeterInformation, and System Sounds cleanly.',
    ],
    tags: ['windows', 'wasapi', 'com', 'QueuedWorkThread', 'teardown', 'sessions'],
    relatedExhibitId: 'vmx-pavilion',
  },
  {
    id: 'vmx-linux-arch',
    title: 'Linux PipeWire / PulseAudio Architecture & 150% Boost',
    repo: 'vmx',
    category: 'Platform Backends',
    filePath: 'docs/linux-architecture.md',
    summary:
      'Runtime dlopen("libpulse.so.0") integration for PipeWire and PulseAudio, PulseMeterBuffer monitor stream metering, and native 150% volume boost.',
    highlights: [
      'Zero build-time libpulse link dependency via runtime dlopen("libpulse.so.0").',
      'PulseMeterBuffer reads real-time sink-input monitor peaks with minimal CPU overhead.',
      'Supports 0% to 150% software amplification (maxVolume = 1.5) transparently.',
    ],
    tags: ['linux', 'pipewire', 'pulseaudio', 'dlopen', 'PulseMeterBuffer', '150%', 'boost'],
    relatedExhibitId: 'vmx-pavilion',
  },
  {
    id: 'vmx-testing-ci',
    title: 'VMX Testing, Mock Backend & 15 Fuzz Harnesses',
    repo: 'vmx',
    category: 'Testing & Fuzzing',
    filePath: 'docs/testing-and-ci.md',
    summary:
      'Continuous integration matrix covering unit suites, vmx::mock behavioral tests, ASan/TSan/UBSan sanitizers, and 15 libFuzzer harnesses across OS parsers and routers.',
    highlights: [
      'vmx::mock simulates hot-plug storms, session churn, and synthetic peak waveforms deterministically.',
      '15 libFuzzer targets replay committed corpora in CI under AddressSanitizer and UBSan.',
      'Cross-OS GitHub Actions matrix verifies macOS, Windows, and Linux builds on every PR.',
    ],
    tags: ['testing', 'ci', 'vmx::mock', 'fuzzing', 'sanitizers', 'libfuzzer'],
    relatedExhibitId: 'harness-citadel',
  },
  {
    id: 'vmx-mainpage-public',
    title: 'VMX Public C++20 API Reference Mainpage',
    repo: 'vmx',
    category: 'Modules & API',
    filePath: 'docs/mainpage-public.md',
    summary:
      'Doxygen landing page for consumers integrating vmx::VolumeMixer, AudioDevice, AudioSession, ControlCapability, and event listeners.',
    highlights: [
      'Quickstart C++20 examples for enumerating devices, setting volume/mute, and subscribing to peaks.',
      'Documents thread-safety guarantees and lifetime rules for session handles.',
      'Explains ControlCapability states (Full, PendingAuthorization, Unsupported).',
    ],
    tags: ['api', 'doxygen', 'public', 'VolumeMixer', 'ControlCapability'],
    relatedExhibitId: 'vmx-pavilion',
  },
  {
    id: 'vmx-mainpage-internal',
    title: 'VMX Internal Maintainer Reference Mainpage',
    repo: 'vmx',
    category: 'Architecture',
    filePath: 'docs/mainpage-internal.md',
    summary:
      'Internal Doxygen portal documenting platform adapters, dispatcher queues, lock ordering invariants, and memory models inside vmx.',
    highlights: [
      'Lock hierarchy rules preventing inversion between OS audio threads and user callbacks.',
      'Internal adapter traits shared across macOS, Windows, Linux, and Mock backends.',
      'Diagnostic logging hooks for tracing device topology changes.',
    ],
    tags: ['internal', 'doxygen', 'lock-ordering', 'backends', 'maintainers'],
    relatedExhibitId: 'vmx-pavilion',
  },
  {
    id: 'vmx-security',
    title: 'VMX Security Policy & Reporting',
    repo: 'vmx',
    category: 'Protocol & Security',
    filePath: 'SECURITY.md',
    summary:
      'Vulnerability disclosure guidelines, attack surface boundaries for OS IPC/audio parsing, and fuzzing assurance for vmx releases.',
    highlights: [
      'Hardens process metadata parsing and dynamic library loading against untrusted names.',
      'Documents supported release branches and coordinated disclosure timelines.',
    ],
    tags: ['security', 'disclosure', 'fuzzing', 'vmx'],
    relatedExhibitId: 'vmx-pavilion',
  },
  {
    id: 'vmx-third-party',
    title: 'VMX Third-Party Notices & Zero-Runtime Policy',
    repo: 'vmx',
    category: 'Overview',
    filePath: 'THIRD_PARTY_NOTICES.md',
    summary:
      'License and attribution ledger confirming zero runtime third-party dependencies in the shipped vmx library alongside test-only tooling notices.',
    highlights: [
      'Production vmx binary links only standard OS audio frameworks (or dlopen libpulse on Linux).',
      'Test builds use GoogleTest with clear SPDX license attribution.',
    ],
    tags: ['third-party', 'licenses', 'notices', 'spdx', 'zero-dependency'],
    relatedExhibitId: 'grand-library',
  },
  {
    id: 'vmx-contributing',
    title: 'Contributing to VMX',
    repo: 'vmx',
    category: 'Build & Tooling',
    filePath: 'CONTRIBUTING.md',
    summary:
      'Contribution workflow, coding conventions, sanitizer verification, and pull request checklist for adding platform features or fixes to vmx.',
    highlights: [
      'Requires clean clang-format, zero compiler warnings, and unit/mock test coverage.',
      'Explains how to add new regression cases to the libFuzzer corpus.',
    ],
    tags: ['contributing', 'pr', 'guidelines', 'vmx'],
    relatedExhibitId: 'grand-library',
  },
  {
    id: 'vmx-agent-archive',
    title: 'VMX Historical Design & Investigation Archive',
    repo: 'vmx',
    category: 'Overview',
    filePath: 'docs/agent_archive/README.md',
    summary:
      'Curated archive of past root-cause analyses, CoreAudio tap experiments, and WASAPI teardown investigations preserved for architectural context.',
    highlights: [
      'Records why passive-to-active TCC promotion and two-phase COM teardown were adopted.',
      'Prevents repeating historical OS audio pitfalls during refactors.',
    ],
    tags: ['archive', 'adr', 'postmortem', 'history', 'vmx'],
    relatedExhibitId: 'grand-library',
  },
  {
    id: 'vmx-agents',
    title: 'VMX AGENTS.md Operational Specification',
    repo: 'vmx',
    category: 'Build & Tooling',
    filePath: 'AGENTS.md',
    summary:
      'Engineering guardrails for vmx: ABI purity rules, real-time audio thread constraints, CMake preset commands, and mock/fuzzer verification.',
    highlights: [
      'Forbids locks, allocations, or logging inside real-time CoreAudio IOProcs.',
      'Enforces strict separation between public headers and OS SDK includes.',
    ],
    tags: ['agents', 'vmx', 'realtime', 'abi', 'presets'],
    relatedExhibitId: 'vmx-pavilion',
  },

  // =========================================================================
  // embr (15 docs)
  // =========================================================================
  {
    id: 'embr-readme',
    title: 'Embr v4.1.1 Embedded Reuse Platform README',
    repo: 'embr',
    category: 'Overview',
    filePath: 'README.md',
    summary:
      'Introduction to Embr v4.1.1: 51 independently versioned embedded C/C++ modules spanning HAL, zero-heap OS, stateless drivers, codecs, encrypted links, signed bootloaders, and digital twins.',
    highlights: [
      'Zero product coupling—designed to power any embedded product across 4 MCU families.',
      'Strict HAL ⟂ OS ⟂ drv ⟂ app layering verified at build time.',
      'Includes 60+ Renode C# peripheral twins and 24 libFuzzer targets.',
    ],
    tags: ['embr', 'v4.1.1', '51-modules', 'embedded', 'platform', 'layering'],
    relatedExhibitId: 'embr-pavilion',
  },
  {
    id: 'embr-agents',
    title: 'Embr AGENTS.md Layering & Quality Contract',
    repo: 'embr',
    category: 'Build & Tooling',
    filePath: 'AGENTS.md',
    summary:
      'Core architectural rules for Embr maintainers: zero product references, strict HAL/OS separation, per-module versioning, and embr.py CI gates.',
    highlights: [
      'Prohibits HAL modules from including OS headers or drivers from storing hidden global state.',
      'Requires REUSE headers, Doxygen comments, and host/Renode test passes per module.',
    ],
    tags: ['agents', 'embr', 'embr.py', 'layering', 'reuse', 'ci'],
    relatedExhibitId: 'embr-pavilion',
  },
  {
    id: 'embr-digital-twins',
    title: 'Digital Twins & Renode Peripheral Modeling Guide',
    repo: 'embr',
    category: 'Emulation & Twins',
    filePath: 'docs/topics/digital_twins.md',
    summary:
      'Philosophy and implementation guide for Embr’s 60+ C# Renode peripheral twins enabling hardware-free deterministic execution of unmodified firmware ELFs.',
    highlights: [
      'Models ST7789VW TFTs, quadrature encoders, SPI+DMA engines, USB CDC, and internal flash ECC.',
      'Explains virtual time determinism for timing-sensitive tests like 10-second watchdog rollbacks.',
      'Integrates cleanly into headless CI pipelines across Linux and macOS.',
    ],
    tags: ['digital-twins', 'renode', 'csharp', 'peripherals', 'elf', 'simulation'],
    relatedExhibitId: 'harness-citadel',
  },
  {
    id: 'embr-versioning',
    title: 'Independent Semantic Versioning of 51 Modules',
    repo: 'embr',
    category: 'Build & Tooling',
    filePath: 'docs/topics/versioning.md',
    summary:
      'How Embr versions all 51 modules independently within a cohesive platform release (v4.1.1) so downstream consumers track API compatibility precisely.',
    highlights: [
      'Each module declares its own SemVer manifest and CMake version metadata.',
      'Automated compatibility checks catch breaking header changes before release.',
    ],
    tags: ['versioning', 'semver', '51-modules', 'cmake', 'compatibility'],
    relatedExhibitId: 'embr-pavilion',
  },
  {
    id: 'embr-low-power',
    title: 'Low-Power Sleep, USB Suspend & Tickless Design',
    repo: 'embr',
    category: 'Hardware & Boards',
    filePath: 'docs/topics/low_power.md',
    summary:
      'Patterns for display dimming, idle sleep/wake, USB suspend/resume callbacks, and low-power MCU wait states using embr::hal and embr::os.',
    highlights: [
      'Coordinates backlight PWM shutdown with display sleep and instant encoder wake interrupts.',
      'Handles USB bus suspend/resume without dropping session state or corrupting DMA.',
    ],
    tags: ['low-power', 'sleep', 'usb-suspend', 'pwm', 'wakeup', 'hal'],
    relatedExhibitId: 'embr-pavilion',
  },
  {
    id: 'embr-first-program',
    title: 'Your First Embr Multi-MCU Program',
    repo: 'embr',
    category: 'Overview',
    filePath: 'docs/topics/first_program.md',
    summary:
      'Hands-on tutorial walking through building a portable Embr app from scratch and running the exact same binary logic on Host, Renode, STM32, and RP2350.',
    highlights: [
      'Demonstrates wiring embr::hal, embr::os, and embr::drv with zero board-specific ifdefs in app code.',
      'Shows how to run the program immediately in Renode before flashing real silicon.',
    ],
    tags: ['tutorial', 'first-program', 'getting-started', 'embr', 'multi-mcu'],
    relatedExhibitId: 'embr-pavilion',
  },
  {
    id: 'embr-os-from-others',
    title: 'Migrating to embr::os from FreeRTOS, Zephyr & ESP-IDF',
    repo: 'embr',
    category: 'Modules & API',
    filePath: 'docs/topics/os_from_others.md',
    summary:
      'Side-by-side translation guide comparing raw FreeRTOS, ESP-IDF, Zephyr, and POSIX APIs against Embr’s zero-heap static embr::os primitives.',
    highlights: [
      'Maps tasks, queues, mutexes, semaphores, timers, and ISR notifications to static storage wrappers.',
      'Shows how os_hal bridges ISR wakeups cleanly without leaking RTOS headers into HAL.',
    ],
    tags: ['os', 'freertos', 'zephyr', 'esp-idf', 'migration', 'zero-heap'],
    relatedExhibitId: 'embr-pavilion',
  },
  {
    id: 'embr-boot-design',
    title: 'embr::boot Cryptographic & Power-Cut Design Record',
    repo: 'embr',
    category: 'Bootloader',
    filePath: 'docs/design/embr_boot_design.md',
    summary:
      'Authoritative design specification for Embr’s Ed25519 signed bootloader: slot state machine, dual keys, trial confirmation, crash-loop rollback, and atomic flash journal.',
    highlights: [
      'Formal state transitions across APP_CONFIRMED, TRIAL_10S, ROLLBACK_RECOVERY, and UPDATE_MODE.',
      'Proven across 1,000,000+ randomized mid-write power-cut tests in embr::boot_bench.',
      'Defines STM32/RP2350 RAM-resident flasher layout and ESP-IDF factory+ota_0 parity.',
    ],
    tags: ['boot', 'design', 'ed25519', 'power-cut', 'rollback', 'trial', 'boot_bench'],
    relatedExhibitId: 'bootloader-vault',
  },
  {
    id: 'embr-multi-mcu-plan',
    title: 'Multi-MCU Extension Plan (STM32, RP2350, ESP32-P4/S3)',
    repo: 'embr',
    category: 'Hardware & Boards',
    filePath: 'docs/design/multi_mcu_extension_plan.md',
    summary:
      'Architectural blueprint detailing how Embr scales cleanly across ARM Cortex-M4F/M33, Hazard3 RISC-V, and Xtensa LX7 while preserving uniform board descriptors.',
    highlights: [
      'Unifies timer encoders (STM32 TIM3/4), PIO state machines (RP2350), and PCNT counters (ESP32).',
      'Standardizes flash geometry differences (STM32F4 variable sectors, G4 2KB ECC, RP2350 QSPI, ESP-IDF OTA).',
    ],
    tags: ['multi-mcu', 'stm32', 'rp2350', 'riscv', 'esp32p4', 'esp32s3', 'pio', 'pcnt'],
    relatedExhibitId: 'hardware-deck',
  },
  {
    id: 'embr-hal-readme',
    title: 'embr::hal — 17 Peripheral Abstractions Across 4 MCU Families',
    repo: 'embr',
    category: 'Modules & API',
    filePath: 'src/hal/README.md',
    summary:
      'API reference for Embr’s 17 bare-metal peripheral interfaces (SPI, DMA, GPIO, PWM, Timer, Quadrature, UART, USB, Flash, Watchdog, Clock, etc.) with zero RTOS dependencies.',
    highlights: [
      'Strict HAL ⟂ OS isolation allows bare-metal bootloaders and RTOS apps to share one HAL.',
      'Supports STM32F4, STM32G4, RP2350 (ARM + RISC-V), ESP32-P4, ESP32-S3, and Host fakes.',
    ],
    tags: ['hal', 'peripherals', 'spi', 'dma', 'flash', 'usb', 'bare-metal'],
    relatedExhibitId: 'embr-pavilion',
  },
  {
    id: 'embr-os-readme',
    title: 'embr::os & embr::os_hal — Zero-Heap RTOS Abstraction',
    repo: 'embr',
    category: 'Modules & API',
    filePath: 'src/os/README.md',
    summary:
      'Documentation for static-allocation task, queue, mutex, event-group, and timer abstractions across FreeRTOS, ESP-IDF, Zephyr, and Host simulations.',
    highlights: [
      'Eliminates pvPortMalloc fragmentation by requiring caller-owned static control blocks.',
      'os_hal supplies deterministic ISR-to-task handoff for DMA and USB completion events.',
    ],
    tags: ['os', 'os_hal', 'freertos', 'zephyr', 'esp-idf', 'static-allocation'],
    relatedExhibitId: 'embr-pavilion',
  },
  {
    id: 'embr-link-readme',
    title: 'embr::codec & embr::link_channel — Framing & AEAD Transport',
    repo: 'embr',
    category: 'Protocol & Security',
    filePath: 'src/link/README.md',
    summary:
      'Specification of COBS framing, CRC-16/CCITT-FALSE, reliable sequence tracking, and the Monocypher-backed X25519 + XChaCha20-Poly1305 encrypted link_channel.',
    highlights: [
      'Compiles identically for bare-metal MCUs, C++20 desktop servers, and Emscripten WASM.',
      'Covered by dedicated libFuzzer targets validating malformed frames and nonce replays.',
    ],
    tags: ['codec', 'link', 'link_channel', 'cobs', 'crc16', 'x25519', 'xchacha20'],
    relatedExhibitId: 'usb-wire-bridge',
  },
  {
    id: 'embr-boot-readme',
    title: 'embr::boot_* — Signed Bootloader & boot_bench Module',
    repo: 'embr',
    category: 'Bootloader',
    filePath: 'src/boot/README.md',
    summary:
      'Module guide for embr::boot_core, embr::boot_proto, embr::boot_crypto, and the embr::boot_bench 1M+ power-cut fuzzing harness.',
    highlights: [
      'Modular split lets host DeviceUpdater reuse exact protocol framing and header verification.',
      'Supports dual Ed25519 key slots, boardHexId matching, and atomic state journals.',
    ],
    tags: ['boot', 'boot_bench', 'ed25519', 'flash', 'power-cut', 'ota'],
    relatedExhibitId: 'bootloader-vault',
  },
  {
    id: 'embr-renode-readme',
    title: 'Embr Renode Twin Library & Platform Scripts',
    repo: 'embr',
    category: 'Emulation & Twins',
    filePath: 'renode/README.md',
    summary:
      'Catalog of Embr’s 60+ C# Renode peripheral models, .repl board descriptions, and Python test harness helpers.',
    highlights: [
      'Provides reusable STM32, RP2350, ESP32, ST7789VW, and rotary encoder Renode twins.',
      'Captures framebuffer PNGs, UART logs, and USB CDC streams directly from emulated MCUs.',
    ],
    tags: ['renode', 'repl', 'csharp', 'twins', 'st7789', 'emulation'],
    relatedExhibitId: 'harness-citadel',
  },
  {
    id: 'embr-python-readme',
    title: 'Embr Python Workbench Framework (embr.py)',
    repo: 'embr',
    category: 'Build & Tooling',
    filePath: 'python/README.md',
    summary:
      'Reusable Python workbench package powering embr.py and downstream product CLIs like vmxdeck.py for unified builds, fuzzing, Renode runs, and SBOM audits.',
    highlights: [
      'Standardizes CMake preset invocation, toolchain discovery, and colored CI summaries.',
      'Provides shared firmware signing, UF2/HEX packaging, and Renode orchestration APIs.',
    ],
    tags: ['python', 'workbench', 'embr.py', 'vmxdeck.py', 'cli', 'automation'],
    relatedExhibitId: 'harness-citadel',
  },

  // =========================================================================
  // third-party (4 docs)
  // =========================================================================
  {
    id: 'tp-monocypher',
    title: 'Monocypher Cryptographic Library Notice & Role',
    repo: 'third-party',
    category: 'Protocol & Security',
    filePath: 'third_party/monocypher/README.md',
    summary:
      'Audited, small-footprint C cryptographic library providing Ed25519 bootloader signatures, X25519 key exchange, XChaCha20-Poly1305 AEAD, and SHA-256 token hashing.',
    highlights: [
      'Single C translation unit fits comfortably inside 48 KB STM32 bootloaders and 60 KB WASM.',
      'Dual-licensed CC0-1.0 / BSD-2-Clause, tracked in REUSE and SPDX 2.3 SBOM.',
    ],
    tags: ['monocypher', 'ed25519', 'x25519', 'xchacha20', 'sha256', 'crypto', 'third-party'],
    relatedExhibitId: 'web-mixer-island',
  },
  {
    id: 'tp-crow-asio-nayuki',
    title: 'Crow v1.3.5, Standalone Asio & Nayuki QR Notices',
    repo: 'third-party',
    category: 'Protocol & Security',
    filePath: 'third_party/crow_asio_nayuki/NOTICES.md',
    summary:
      'Third-party networking and QR pairing dependencies powering the embedded Web Mixer server without Boost or external runtime services.',
    highlights: [
      'Crow v1.3.5 serves static WASM assets and the /ws encrypted WebSocket endpoint.',
      'Standalone Asio delivers cross-platform async networking and serial port I/O.',
      'Nayuki QR Code Generator renders compact #pair=<code>&key=<fp> pairing codes locally.',
    ],
    tags: ['crow', 'asio', 'nayuki', 'qr', 'http', 'websocket', 'third-party'],
    relatedExhibitId: 'web-mixer-island',
  },
  {
    id: 'tp-rtos-vendor-sdks',
    title: 'FreeRTOS, Pico SDK, STM32 CMSIS & ESP-IDF Notices',
    repo: 'third-party',
    category: 'Hardware & Boards',
    filePath: 'third_party/rtos_vendor_sdks/NOTICES.md',
    summary:
      'Underlying RTOS kernels and silicon vendor SDKs encapsulated cleanly behind embr::hal and embr::os across all 6 first-class boards.',
    highlights: [
      'FreeRTOS provides deterministic static task scheduling for STM32 and RP2350 firmware.',
      'Pico SDK powers RP2350 ARM Cortex-M33 and Hazard3 RISC-V PIO/USB/UF2 builds.',
      'ESP-IDF powers ESP32-P4 and ESP32-S3 GDMA, PCNT, and factory+ota_0 partitioning.',
    ],
    tags: ['freertos', 'pico-sdk', 'esp-idf', 'cmsis', 'sdk', 'rtos', 'third-party'],
    relatedExhibitId: 'embr-pavilion',
  },
  {
    id: 'tp-test-ui-wasm',
    title: 'GoogleTest, FTXUI, SDL2, CLI11, fmt & Emscripten Notices',
    repo: 'third-party',
    category: 'Build & Tooling',
    filePath: 'third_party/test_ui_wasm/NOTICES.md',
    summary:
      'Developer experience, UI, testing, and WebAssembly toolchain dependencies used across host simulators, terminal mixers, and CI gates.',
    highlights: [
      'GoogleTest drives Tier 1-2 unit and mock verification; Emscripten compiles 60 KB WASM.',
      'FTXUI renders the terminal mixer UI; SDL2 powers the interactive 320x240 front-panel simulator.',
      'CLI11 and fmt provide ergonomic command-line parsing and type-safe formatting.',
    ],
    tags: ['googletest', 'ftxui', 'sdl2', 'cli11', 'fmt', 'emscripten', 'third-party'],
    relatedExhibitId: 'harness-citadel',
  },
];
