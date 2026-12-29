import { DOCS_INDEX } from '../data/docsIndex';
import { BOARDS, EXHIBIT_MAP, EXHIBITS } from '../data/knowledgeGraph';
import type {
  DocEntry,
  ExhibitNode,
  LibrarianResponse,
  RepoId,
} from '../types';

export interface DocSearchFilters {
  repo?: RepoId | 'all';
  category?: DocEntry['category'] | 'all';
}

interface IntentRule {
  id: string;
  patterns: RegExp[];
  boostDocIds: string[];
  boostExhibitIds: string[];
  answer: string;
  suggestedQuestions: string[];
}

const STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'are',
  'as',
  'at',
  'be',
  'by',
  'can',
  'do',
  'does',
  'for',
  'from',
  'how',
  'in',
  'is',
  'it',
  'me',
  'of',
  'on',
  'or',
  'tell',
  'that',
  'the',
  'this',
  'to',
  'what',
  'when',
  'where',
  'which',
  'who',
  'why',
  'with',
  'work',
  'works',
]);

const DEFAULT_SUGGESTIONS: string[] = [
  'How do macOS CoreAudio Process Taps handle TCC and WebKit?',
  'How does the Ed25519 bootloader handle rollback and power cuts?',
  'Explain the COBS wire protocol and UQ1.15 volume encoding.',
  'How does Embr organize its 51 modules across 6 MCU boards?',
  'How do Renode digital twins and the 56 libFuzzer harnesses work?',
  'How does WebAssembly QR pairing encrypt traffic with X25519?',
];

const INTENT_RULES: IntentRule[] = [
  {
    id: 'macos-coreaudio',
    patterns: [
      /coreaudio/i,
      /process\s*tap/i,
      /audiohardwarecreateprocesstap/i,
      /\btcc\b/i,
      /catap(unmuted|mutedwhentapped)/i,
      /webkit/i,
      /responsibility_get_pid/i,
      /audiodsp/i,
      /processdevicetracker/i,
      /volumememory/i,
    ],
    boostDocIds: ['vmx-macos-arch', 'deck-macos-app', 'vmx-architecture'],
    boostExhibitIds: ['audio-apps-stage', 'vmx-pavilion', 'macbook-host'],
    answer:
      'On macOS 14.2+, vmx creates per-app AudioHardwareCreateProcessTap streams using passive-to-active TCC promotion: taps begin as CATapUnmuted for safe peak metering and promote to CATapMutedWhenTapped once System Audio Recording permission is granted. Helper processes like WebKit GPU/Audio are merged under their parent browser via responsibility_get_pid_responsible_for_pid, ProcessDeviceTracker retains paused sessions, VolumeMemory restores saved gains, and lock-free AudioDsp ramps volume smoothly inside the real-time IOProc.',
    suggestedQuestions: [
      'How does the macOS SwiftUI menu bar app connect to AppCore?',
      'How does Windows WASAPI handle COM teardown?',
      'How does PeakRouter adjust metering rates?',
    ],
  },
  {
    id: 'bootloader-ed25519',
    patterns: [
      /bootloader/i,
      /ed25519/i,
      /rollback/i,
      /power[\s-]*cut/i,
      /forged/i,
      /\be14\b/i,
      /trial/i,
      /10s|10[\s-]*second/i,
      /deviceupdater/i,
      /embr::boot/i,
      /vxb-/i,
      /1200[\s-]*baud/i,
      /boot_bench/i,
      /key\s*id\s*[01]/i,
    ],
    boostDocIds: ['deck-bootloader', 'embr-boot-design', 'embr-boot-readme', 'deck-releasing'],
    boostExhibitIds: ['bootloader-vault', 'hardware-deck', 'harness-citadel'],
    answer:
      'The signed USB bootloader (embr::boot_* + Monocypher Ed25519) protects all 6 boards with dual trust keys: Release Key ID 1 accepts seamless DeviceUpdater OTA updates, while Test Key ID 0 requires physical K2 button consent. Every image is bound to its 32-bit boardHexId to block cross-board flashes (E14 rejection). STM32 and RP2350 run updates from RAM-resident code while ESP32-P4/S3 use an ESP-IDF factory partition. New images enter a 10-second trial confirmed by HealthTask—otherwise watchdog/crash-loop detection triggers automatic rollback, backed by 1M+ randomized power-cut simulations in embr::boot_bench.',
    suggestedQuestions: [
      'What are the boot flash layouts for all 6 supported boards?',
      'How does Renode test forged signatures and power cuts?',
      'How does 1200-baud touch switch VXD- to VXB-?',
    ],
  },
  {
    id: 'wire-protocol-cobs',
    patterns: [
      /cobs/i,
      /crc[\s-]*16/i,
      /ccitt/i,
      /uq1\.?15/i,
      /wire[\s_]*protocol/i,
      /peak[\s_]*batch/i,
      /0x8000|0xc000/i,
      /coalesc/i,
      /echo\s*hold/i,
      /cdc\s*acm/i,
      /vxd-/i,
    ],
    boostDocIds: ['deck-wire-protocol', 'embr-link-readme', 'deck-client-core'],
    boostExhibitIds: ['usb-wire-bridge', 'hardware-deck', 'web-mixer-island'],
    answer:
      'vmxdeck::wire_protocol builds on embr::codec using a 6-byte header, up to 256 bytes of payload, CRC-16/CCITT-FALSE, COBS byte stuffing, and a 0x00 frame delimiter—compiled identically for MCU firmware, desktop hosts, and 60 KB WASM. Volumes use UQ1.15 fixed point (0x8000 = 100%, 0xC000 = 150% Linux boost), PEAK_BATCH packs up to 50 meters per frame, and encoder twists use 40 ms TX coalescing with a 500 ms local echo hold to keep faders silky smooth. Normal firmware enumerates over USB CDC ACM as VXD-<UID>, while bootloader mode uses VXB-<UID>.',
    suggestedQuestions: [
      'How is the same C11 wire protocol compiled to 60 KB WebAssembly?',
      'Why does Linux support 150% boost (0xC000)?',
      'How does the deck avoid flicker during rapid encoder turns?',
    ],
  },
  {
    id: 'web-wasm-security',
    patterns: [
      /wasm/i,
      /webassembly/i,
      /emscripten/i,
      /x25519/i,
      /xchacha20/i,
      /poly1305/i,
      /vxsc01/i,
      /pairing/i,
      /\bqr\b/i,
      /nayuki/i,
      /weboriginpolicy/i,
      /dns[\s-]*rebinding/i,
      /crow/i,
      /sha[\s-]*256/i,
      /web\s*mixer/i,
    ],
    boostDocIds: ['deck-web-client', 'deck-security', 'tp-monocypher', 'tp-crow-asio-nayuki'],
    boostExhibitIds: ['web-mixer-island', 'usb-wire-bridge', 'macbook-host'],
    answer:
      'The Encrypted Web Mixer compiles the exact same C11 wire_protocol, client_core, and embr::link_channel into a ~60 KB standalone Emscripten WASM bundle (vmxdeck_web_client.wasm), served locally by Crow v1.3.5 with strict CSP and WebOriginPolicy anti-DNS-rebinding checks. Browser clients pair via a 6-digit code or Nayuki QR fragment (#pair=<code>&key=<fp>) that stays client-side, establish an end-to-end encrypted X25519 + XChaCha20-Poly1305 (VXSC01) channel over /ws, and store 256-bit persistent tokens strictly as SHA-256 digests on the host.',
    suggestedQuestions: [
      'What third-party libraries power crypto and networking?',
      'How does ServerSession coordinate web clients inside AppCore?',
      'How is the Ed25519 bootloader threat model designed?',
    ],
  },
  {
    id: 'renode-twins',
    patterns: [
      /renode/i,
      /digital\s*twin/i,
      /10[\s-]*check/i,
      /\bhil\b/i,
      /front[\s_]*panel[\s_]*sim/i,
      /sdl2/i,
      /unmodified\s*elf/i,
      /emulat/i,
    ],
    boostDocIds: ['deck-emulation', 'embr-digital-twins', 'embr-renode-readme', 'deck-testing-strategy'],
    boostExhibitIds: ['harness-citadel', 'bootloader-vault', 'hardware-deck'],
    answer:
      'Embr and VMX Deck verify firmware without physical hardware using 60+ C# Renode peripheral digital twins (ST7789VW TFT, SPI/DMA, TIM/PIO/PCNT encoders, USB CDC, Flash) that execute unmodified cross-compiled firmware ELFs. Tier 4 CI runs a 10-check HIL E2E suite (boot, sync, volume, mute, backlight, 5 screens, sleep/wake, USB suspend) plus full bootloader OTA/forged/power-cut/rollback suites, while Tier 3 adds interactive 60 FPS desktop iteration via SDL2 client_front_panel_sim.',
    suggestedQuestions: [
      'How many libFuzzer harnesses exist across all three repos?',
      'What are all five tiers of the verification pyramid?',
      'How do CMake presets and vmxdeck.py orchestrate builds?',
    ],
  },
  {
    id: 'fuzzing-testing',
    patterns: [
      /fuzz/i,
      /libfuzzer/i,
      /\b56\b/i,
      /corpus/i,
      /pyramid/i,
      /five[\s-]*tier/i,
      /asan|ubsan|tsan/i,
      /vmx::mock/i,
    ],
    boostDocIds: ['deck-testing-strategy', 'vmx-testing-ci', 'deck-emulation'],
    boostExhibitIds: ['harness-citadel', 'vmx-pavilion', 'bootloader-vault'],
    answer:
      'Verification follows a five-tier pyramid: Tier 1-2 host GoogleTest unit & contract suites (with deterministic vmx::mock and embr::sim), Tier 3 SDL2 front-panel sim + 1M-iteration embr::boot_bench + 56 libFuzzer harnesses (17 vmx-deck, 15 vmx, 24 embr) with deterministic CI corpus replay under ASan/UBSan, Tier 4 Renode digital twin HIL E2E, and Tier 5 physical Black Pill hardware verification.',
    suggestedQuestions: [
      'How do Renode digital twins run unmodified ELFs?',
      'How does embr::boot_bench test 1M+ power cuts?',
      'What CI compliance checks enforce REUSE and SPDX 2.3?',
    ],
  },
  {
    id: 'embr-modules',
    patterns: [
      /\bembr\b/i,
      /51\s*modules/i,
      /4\.1\.1/i,
      /hal\s*[⟂|]\s*os/i,
      /os_hal/i,
      /stateless\s*dr/i,
      /zero[\s-]*heap/i,
      /zero[\s-]*product/i,
      /layering/i,
    ],
    boostDocIds: ['embr-readme', 'embr-hal-readme', 'embr-os-readme', 'embr-versioning', 'embr-os-from-others'],
    boostExhibitIds: ['embr-pavilion', 'hardware-deck', 'bootloader-vault'],
    answer:
      'Embr v4.1.1 is a zero-product-coupling embedded reuse platform containing 51 independently versioned modules enforcing strict HAL ⟂ OS ⟂ drv ⟂ app walls. It provides 17 bare-metal HAL peripherals across 4 MCU families (STM32F4, STM32G4, RP2350, ESP32), zero-heap OS abstractions (FreeRTOS, ESP-IDF, Zephyr, Host), os_hal ISR bridges, 8 stateless drivers, codec, encrypted link_channel, signed boot_*, sim, and the Python workbench.',
    suggestedQuestions: [
      'Compare all 6 first-class MCU boards and their pinouts.',
      'How does embr::boot_* verify Ed25519 signatures?',
      'Which 3rd-party libraries are used across the ecosystem?',
    ],
  },
  {
    id: 'hardware-boards-pinouts',
    patterns: [
      /board/i,
      /pinout|pins/i,
      /black\s*pill|f411/i,
      /g474/i,
      /rp2350|pico\s*2|hazard3|risc[\s-]*v/i,
      /esp32[\s-]*p4|esp32[\s-]*s3|feather|xtensa/i,
      /st7789|gmt020/i,
      /ping[\s-]*pong|strip|dma|73\s*ms|14\s*ms/i,
      /encoder|k1|k2|pio0|pcnt/i,
      /freertos\s*task|protocoltask|inputtask|displaytask|healthtask/i,
    ],
    boostDocIds: ['deck-hardware', 'deck-client', 'deck-client-core', 'embr-multi-mcu-plan'],
    boostExhibitIds: ['hardware-deck', 'embr-pavilion', 'bootloader-vault'],
    answer:
      'VMX Deck supports 6 first-class boards behind one firmware codebase: WeAct Black Pill STM32F411CE (96 MHz Cortex-M4F, physically verified, 0x0F411B01), WeAct STM32G474CE (170 MHz, 2KB ECC, Enc1 btn PB9 because PB8=BOOT0), Raspberry Pi Pico 2 ARM Cortex-M33 & Hazard3 RISC-V (150 MHz, PIO0 SM0/SM1 encoders, UF2 0xE48BFF59/5A), Waveshare ESP32-P4-Pico (360 MHz Dual RISC-V, PCNT, SPI2+GDMA), and Adafruit ESP32-S3 Feather (240 MHz Dual Xtensa LX7). Firmware runs 4 FreeRTOS tasks (ProtocolTask, InputTask, DisplayTask, HealthTask) across 5 screens using 10-strip ping-pong DMA + 32px block checksum diffing (73 ms -> 14 ms on Black Pill).',
    suggestedQuestions: [
      'Why did STM32G474CE move Encoder 1 switch from PB8 to PB9?',
      'How does the Ed25519 bootloader prevent flashing Pico 2 ARM images onto RISC-V?',
      'How do the 5 firmware screens work on the 320x240 display?',
    ],
  },
  {
    id: 'windows-wasapi',
    patterns: [
      /wasapi/i,
      /winui/i,
      /\bcom\b/i,
      /queuedworkthread/i,
      /dormant\s*teardown/i,
      /two[\s-]*phase/i,
      /vmxdeckbridge/i,
      /windows/i,
    ],
    boostDocIds: ['vmx-windows-arch', 'deck-windows-app', 'vmx-architecture'],
    boostExhibitIds: ['vmx-pavilion', 'macbook-host'],
    answer:
      'On Windows, vmx isolates all WASAPI/COM apartment operations on a dedicated QueuedWorkThread and shuts down using two-phase dormant teardown—detaching notification callbacks first, draining queued work, and then releasing COM interfaces safely across device hot-unplug storms. The desktop UI is a C#/.NET 10 WinUI 3 tray app bridging into shared C++20 AppCore through the thin C++/CLI VmxDeckBridge assembly.',
    suggestedQuestions: [
      'How does macOS CoreAudio Process Taps differ from Windows WASAPI?',
      'How does Linux PipeWire achieve 150% boost with dlopen?',
      'What components live inside vmxdeck::app_core?',
    ],
  },
  {
    id: 'linux-pipewire',
    patterns: [
      /linux/i,
      /pipewire/i,
      /pulseaudio/i,
      /libpulse/i,
      /dlopen/i,
      /pulsemeterbuffer/i,
      /150%|boost/i,
      /systemd/i,
    ],
    boostDocIds: ['vmx-linux-arch', 'deck-app-core', 'vmx-architecture'],
    boostExhibitIds: ['vmx-pavilion', 'macbook-host', 'usb-wire-bridge'],
    answer:
      'On Linux, vmx resolves libpulse.so.0 dynamically via dlopen at runtime—working cleanly with both PipeWire-Pulse and PulseAudio with zero build-time link coupling. PulseMeterBuffer extracts low-latency peak telemetry from monitor streams, and Linux unlocks 150% software volume boost (maxVolume = 1.5, wire UQ1.15 0xC000). The VMX Deck host installs cleanly as a headless user daemon via `server --install` with systemd integration.',
    suggestedQuestions: [
      'How does UQ1.15 encode 100% vs 150% over USB?',
      'How does vmx avoid leaking OS headers in its public C++20 API?',
      'How does AppCore unify macOS, Windows, and Linux hosts?',
    ],
  },
  {
    id: 'vmx-library',
    patterns: [
      /\bvmx\b(?!.*deck)/i,
      /0\.6\.1/i,
      /volumemixer/i,
      /audiodevice/i,
      /audiosession/i,
      /notificationdispatcher/i,
      /peakrouter/i,
      /rate\s*ladder/i,
    ],
    boostDocIds: ['vmx-readme', 'vmx-architecture', 'vmx-mainpage-public', 'vmx-mainpage-internal'],
    boostExhibitIds: ['vmx-pavilion', 'audio-apps-stage', 'macbook-host'],
    answer:
      'VMX v0.6.1 is a zero-dependency C++20 cross-platform audio library exposing an OS-leak-free ABI (VolumeMixer -> AudioDevice -> AudioSession). Events dispatch asynchronously on a FIFO NotificationDispatcher thread to eliminate callback deadlocks, PeakRouter adapts telemetry rates along a 2.5-40 Hz ladder, and vmx::mock provides a deterministic in-memory mixer for CI testing.',
    suggestedQuestions: [
      'How do macOS CoreAudio Process Taps handle TCC and WebKit?',
      'How does Windows WASAPI perform two-phase dormant teardown?',
      'How does Linux PipeWire support 150% boost via dlopen?',
    ],
  },
  {
    id: 'cmake-build-workbench',
    patterns: [
      /cmake/i,
      /preset/i,
      /triple[\s-]*toolchain/i,
      /vmxdeck\.py|embr\.py/i,
      /workbench/i,
      /\breuse\b/i,
      /spdx|sbom/i,
    ],
    boostDocIds: ['deck-build-architecture', 'deck-agents', 'embr-python-readme', 'deck-development'],
    boostExhibitIds: ['harness-citadel', 'embr-pavilion', 'grand-library'],
    answer:
      'VMX Deck uses a triple-toolchain CMake build (host C++20, firmware ARM/RISC-V/ESP-IDF, and web Emscripten WASM) organized into 20 CMake presets and orchestrated by the vmxdeck.py and embr.py Python workbenches. CI enforces REUSE 3.0 copyright/license annotations and generates an SPDX 2.3 Software Bill of Materials (SBOM) on every release.',
    suggestedQuestions: [
      'How do the 5 tiers of verification run inside CI?',
      'Which 3rd-party libraries are tracked in the SPDX SBOM?',
      'How are firmware releases signed and packaged per board?',
    ],
  },
  {
    id: 'host-app-core',
    patterns: [
      /app[\s_]*core/i,
      /mixermodel/i,
      /clienthost/i,
      /vmxbridge/i,
      /serversession/i,
      /swift\s*6|swiftui|cvmxdeckappcore|vmxdeckkit/i,
      /macbook/i,
    ],
    boostDocIds: ['deck-app-core', 'deck-architecture', 'deck-macos-app', 'deck-windows-app'],
    boostExhibitIds: ['macbook-host', 'audio-apps-stage', 'usb-wire-bridge'],
    answer:
      'vmxdeck::app_core is the unified C++20 host engine shared by macOS (Swift 6 / SwiftUI via CVmxDeckAppCore + VmxDeckKit), Windows (C#/.NET 10 WinUI 3 via C++/CLI VmxDeckBridge), and Linux (systemd daemon + FTXUI TUI). Inside AppCore, MixerModel maintains canonical device/session ordering, VmxBridge tracks vmx::VolumeMixer, ClientHost manages USB CDC decks, ServerSession handles encrypted web clients, and DeviceUpdater orchestrates signed OTA flashes.',
    suggestedQuestions: [
      'How does ClientHost talk over USB-C CDC ACM?',
      'How does ServerSession pair with browser clients using QR codes?',
      'How does VmxBridge use vmx::VolumeMixer under the hood?',
    ],
  },
  {
    id: 'third-party-libs',
    patterns: [
      /third[\s-]*party|3rd[\s-]*party/i,
      /monocypher/i,
      /asio/i,
      /ftxui/i,
      /googletest|gtest/i,
      /cli11/i,
      /\bfmt\b/i,
      /pico\s*sdk/i,
      /esp[\s-]*idf/i,
      /license|notice/i,
    ],
    boostDocIds: ['tp-monocypher', 'tp-crow-asio-nayuki', 'tp-rtos-vendor-sdks', 'tp-test-ui-wasm', 'vmx-third-party'],
    boostExhibitIds: ['embr-pavilion', 'web-mixer-island', 'harness-citadel'],
    answer:
      'Every external dependency is tightly scoped and tracked under REUSE + SPDX 2.3: Monocypher powers Ed25519, X25519, XChaCha20-Poly1305, and SHA-256 across bootloader, host, and WASM; Crow v1.3.5 + standalone Asio + Nayuki QR drive the encrypted Web Mixer; FreeRTOS, Pico SDK, STM32 CMSIS, and ESP-IDF sit strictly behind embr::hal and embr::os; and FTXUI, SDL2, Emscripten, GoogleTest, CLI11, and fmt power UI, simulation, and tests (while vmx itself ships with zero runtime third-party dependencies).',
    suggestedQuestions: [
      'How does Monocypher fit inside both the 48 KB bootloader and 60 KB WASM?',
      'How does Embr isolate FreeRTOS, Pico SDK, and ESP-IDF behind HAL/OS walls?',
      'How does Crow prevent DNS rebinding on the Web Mixer?',
    ],
  },
];

function tokenize(text: string): string[] {
  const cleaned = text
    .toLowerCase()
    .replace(/[^a-z0-9._:/+-]+/g, ' ')
    .trim();
  if (!cleaned) {
    return [];
  }
  const raw = cleaned.split(/\s+/);
  const filtered = raw.filter((token) => token.length >= 2 && !STOP_WORDS.has(token));
  return filtered.length > 0 ? filtered : raw;
}

function fieldMatchScore(haystack: string, tokens: string[], fullQuery: string, weight: number): number {
  const lower = haystack.toLowerCase();
  let score = 0;
  if (fullQuery.length >= 3 && lower.includes(fullQuery)) {
    score += weight * 2.5;
  }
  for (const token of tokens) {
    if (lower === token) {
      score += weight * 2.0;
    } else if (lower.includes(token)) {
      score += weight;
    }
  }
  return score;
}

export class LibrarianEngine {
  private readonly docs: DocEntry[];
  private readonly exhibits: ExhibitNode[];

  constructor(docs: DocEntry[] = DOCS_INDEX, exhibits: ExhibitNode[] = EXHIBITS) {
    this.docs = docs;
    this.exhibits = exhibits;
  }

  public getDefaultSuggestions(): string[] {
    return [...DEFAULT_SUGGESTIONS];
  }

  public getCategories(): DocEntry['category'][] {
    const seen = new Set<DocEntry['category']>();
    for (const doc of this.docs) {
      seen.add(doc.category);
    }
    return Array.from(seen);
  }

  public getAllCategories(): DocEntry['category'][] {
    return this.getCategories();
  }

  public searchDocs(query: string, filters?: DocSearchFilters): DocEntry[];
  public searchDocs(
    query: string,
    repo?: RepoId | 'all',
    category?: DocEntry['category'] | 'all',
  ): DocEntry[];
  public searchDocs(
    query: string,
    filtersOrRepo?: DocSearchFilters | RepoId | 'all',
    category?: DocEntry['category'] | 'all',
  ): DocEntry[] {
    let repoFilter: RepoId | 'all' = 'all';
    let categoryFilter: DocEntry['category'] | 'all' = 'all';

    if (typeof filtersOrRepo === 'string') {
      repoFilter = filtersOrRepo;
      categoryFilter = category ?? 'all';
    } else if (filtersOrRepo && typeof filtersOrRepo === 'object') {
      repoFilter = filtersOrRepo.repo ?? 'all';
      categoryFilter = filtersOrRepo.category ?? 'all';
    } else if (category) {
      categoryFilter = category;
    }

    const pool = this.docs.filter((doc) => {
      if (repoFilter !== 'all' && doc.repo !== repoFilter) {
        return false;
      }
      if (categoryFilter !== 'all' && doc.category !== categoryFilter) {
        return false;
      }
      return true;
    });

    const trimmed = query.trim().toLowerCase();
    if (!trimmed) {
      return pool;
    }

    const tokens = tokenize(trimmed);
    const scored = pool
      .map((doc) => ({
        doc,
        score: this.scoreDoc(doc, tokens, trimmed),
      }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score || a.doc.title.localeCompare(b.doc.title));

    return scored.map((entry) => entry.doc);
  }

  public searchExhibits(query: string): ExhibitNode[] {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) {
      return [...this.exhibits];
    }

    const tokens = tokenize(trimmed);
    const scored = this.exhibits
      .map((exhibit) => ({
        exhibit,
        score: this.scoreExhibit(exhibit, tokens, trimmed),
      }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score || a.exhibit.title.localeCompare(b.exhibit.title));

    return scored.map((entry) => entry.exhibit);
  }

  public ask(question: string): LibrarianResponse {
    const trimmed = question.trim();
    if (!trimmed) {
      return {
        answer:
          'Welcome to the Grand Documentation Library! I am Aria, indexing 52 documents across vmx-deck, vmx v0.6.1, embr v4.1.1, and audited 3rd-party libraries. Ask me about any board pinout, OS audio backend, wire frame, bootloader safety guarantee, or Renode test harness.',
        matchedDocs: this.docs.slice(0, 5),
        matchedExhibits: this.exhibits.slice(0, 4),
        suggestedQuestions: [...DEFAULT_SUGGESTIONS],
      };
    }

    const lower = trimmed.toLowerCase();
    const tokens = tokenize(lower);

    // Evaluate intent rules
    const matchedIntents = INTENT_RULES.map((rule) => {
      let hits = 0;
      for (const pattern of rule.patterns) {
        if (pattern.test(trimmed)) {
          hits += 1;
        }
      }
      return { rule, hits };
    })
      .filter((entry) => entry.hits > 0)
      .sort((a, b) => b.hits - a.hits);

    const primaryIntent = matchedIntents[0]?.rule;

    const docBoosts = new Map<string, number>();
    const exhibitBoosts = new Map<string, number>();
    for (const { rule, hits } of matchedIntents.slice(0, 2)) {
      rule.boostDocIds.forEach((id, idx) => {
        const boost = hits * 18 + Math.max(4, 12 - idx * 2);
        docBoosts.set(id, (docBoosts.get(id) ?? 0) + boost);
      });
      rule.boostExhibitIds.forEach((id, idx) => {
        const boost = hits * 20 + Math.max(5, 14 - idx * 3);
        exhibitBoosts.set(id, (exhibitBoosts.get(id) ?? 0) + boost);
      });
    }

    const rankedDocs = this.docs
      .map((doc) => ({
        doc,
        score: this.scoreDoc(doc, tokens, lower) + (docBoosts.get(doc.id) ?? 0),
      }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score || a.doc.title.localeCompare(b.doc.title));

    const rankedExhibits = this.exhibits
      .map((exhibit) => ({
        exhibit,
        score: this.scoreExhibit(exhibit, tokens, lower) + (exhibitBoosts.get(exhibit.id) ?? 0),
      }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score || a.exhibit.title.localeCompare(b.exhibit.title));

    const matchedDocs = rankedDocs.slice(0, 6).map((entry) => entry.doc);

    // Ensure exhibits referenced by top docs also surface cleanly
    const exhibitSet = new Set<string>();
    const matchedExhibits: ExhibitNode[] = [];
    for (const { exhibit } of rankedExhibits) {
      if (!exhibitSet.has(exhibit.id)) {
        exhibitSet.add(exhibit.id);
        matchedExhibits.push(exhibit);
      }
      if (matchedExhibits.length >= 4) {
        break;
      }
    }
    if (matchedExhibits.length < 3) {
      for (const doc of matchedDocs) {
        if (doc.relatedExhibitId && !exhibitSet.has(doc.relatedExhibitId)) {
          const ex = EXHIBIT_MAP[doc.relatedExhibitId];
          if (ex) {
            exhibitSet.add(ex.id);
            matchedExhibits.push(ex);
          }
        }
        if (matchedExhibits.length >= 4) {
          break;
        }
      }
    }

    // Check if the user asked about a specific board by name or hex ID
    const matchedBoard = BOARDS.find(
      (board) =>
        lower.includes(board.id.toLowerCase()) ||
        lower.includes(board.mcu.toLowerCase()) ||
        lower.includes(board.releaseTag.toLowerCase()) ||
        lower.includes(board.boardHexId.toLowerCase())
    );

    let answer: string;
    if (matchedBoard && !primaryIntent) {
      answer = `${matchedBoard.name} (${matchedBoard.mcu}, ${matchedBoard.isa} @ ${matchedBoard.clockMHz} MHz, ${matchedBoard.flash} / ${matchedBoard.ram}, ID ${matchedBoard.boardHexId}): Display uses ${matchedBoard.displayPins}; Enc1 ${matchedBoard.encoder1Pins}; Enc2 ${matchedBoard.encoder2Pins}; LED ${matchedBoard.ledPin}; UART ${matchedBoard.uartPins}; Boot layout: ${matchedBoard.bootLayout}. ${matchedBoard.notes}`;
    } else if (primaryIntent) {
      answer = matchedBoard
        ? `${primaryIntent.answer} Specifically for ${matchedBoard.name} (${matchedBoard.boardHexId}): Display ${matchedBoard.displayPins}, Enc1 ${matchedBoard.encoder1Pins}, Enc2 ${matchedBoard.encoder2Pins}, Boot: ${matchedBoard.bootLayout}.`
        : primaryIntent.answer;
    } else if (matchedDocs.length > 0 || matchedExhibits.length > 0) {
      const topDoc = matchedDocs[0];
      const topExhibit = matchedExhibits[0];
      const parts: string[] = [];
      if (topExhibit) {
        parts.push(`The closest exhibit is ${topExhibit.title} (${topExhibit.repo}): ${topExhibit.summary}`);
      }
      if (topDoc) {
        parts.push(`Start with ${topDoc.filePath} (${topDoc.title}) — ${topDoc.summary}`);
      }
      answer = parts.join(' ');
    } else {
      answer =
        'I did not find an exact match for that phrase in the 52 indexed docs, so I surfaced the core architectural guides below. Try asking about CoreAudio Process Taps, Windows WASAPI, Linux PipeWire 150% boost, COBS/UQ1.15, Ed25519 bootloader rollback, Renode digital twins, Embr’s 51 modules, or WebAssembly QR pairing.';
    }

    const finalDocs = matchedDocs.length > 0 ? matchedDocs : this.docs.slice(0, 4);
    const finalExhibits =
      matchedExhibits.length > 0 ? matchedExhibits : this.exhibits.slice(0, 3);
    const suggestedQuestions = primaryIntent
      ? primaryIntent.suggestedQuestions
      : DEFAULT_SUGGESTIONS.slice(0, 4);

    return {
      answer,
      matchedDocs: finalDocs,
      matchedExhibits: finalExhibits,
      suggestedQuestions,
    };
  }

  private scoreDoc(doc: DocEntry, tokens: string[], fullQuery: string): number {
    let score = 0;
    score += fieldMatchScore(doc.title, tokens, fullQuery, 10);
    score += fieldMatchScore(doc.tags.join(' '), tokens, fullQuery, 8);
    score += fieldMatchScore(doc.filePath, tokens, fullQuery, 6);
    score += fieldMatchScore(doc.category, tokens, fullQuery, 5);
    score += fieldMatchScore(doc.summary, tokens, fullQuery, 4);
    score += fieldMatchScore(doc.highlights.join(' '), tokens, fullQuery, 4);
    score += fieldMatchScore(doc.repo, tokens, fullQuery, 3);
    return score;
  }

  private scoreExhibit(exhibit: ExhibitNode, tokens: string[], fullQuery: string): number {
    let score = 0;
    score += fieldMatchScore(exhibit.title, tokens, fullQuery, 10);
    score += fieldMatchScore(exhibit.subtitle, tokens, fullQuery, 7);
    score += fieldMatchScore(exhibit.tags.join(' '), tokens, fullQuery, 8);
    score += fieldMatchScore(exhibit.summary, tokens, fullQuery, 5);
    score += fieldMatchScore(exhibit.keyPaths.join(' '), tokens, fullQuery, 4);
    for (const section of exhibit.sections) {
      score += fieldMatchScore(section.heading, tokens, fullQuery, 4);
      score += fieldMatchScore(section.body, tokens, fullQuery, 2);
      if (section.bullets) {
        score += fieldMatchScore(section.bullets.join(' '), tokens, fullQuery, 2);
      }
    }
    return score;
  }
}
