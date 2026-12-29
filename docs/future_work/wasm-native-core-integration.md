# Future Plan: Native C/C++ → WebAssembly Core Integration

> **Status:** Proposal / Future Work  
> **Scope:** Replacing duplicated TypeScript behavioral simulations in `vmx-deck-explorer` with standalone WebAssembly builds of the real `vmx-deck` (and `embr`) C/C++ libraries so the 3D explorer stays automatically synchronized with upstream development.

---

## 1. Motivation

Today, `vmx-deck-explorer` runs 100% client-side as a pure TypeScript + Three.js + Web Audio API bundle with zero native build dependencies (`three` is the only runtime dependency). That makes local iteration and GitHub Pages builds fast (~2 seconds), but it requires maintaining behavioral TypeScript twins of real firmware and host logic in:

- `src/sim/virtualDeck.ts` (encoder state machine, sleep timer, COBS/CRC-16 wire framing, UQ1.15 scaling, Web Mixer sync, bootloader states)
- `src/sim/tftRenderer.ts` (160×128 ST7735 5-screen TFT renderer mirroring `client_ui.c`)
- `src/sim/phoneScreenRenderer.ts` (mobile Web Mixer mirroring `src/web_client/page/`)
- `src/data/` (architecture modules, documentation index, breadboard wiring descriptions)

Because `vmx-deck` already isolates hardware-agnostic C11/C++20 libraries from MCU peripherals and OS-specific host apps (Swift/CoreAudio on macOS, C#/WinUI/WASAPI on Windows), most of the core runtime logic can be compiled directly to WebAssembly with only thin browser glue at the platform edges.

---

## 2. Existing Foundations in `vmx-deck`

Several existing targets in `vmx-deck` already fit a browser WASM pipeline cleanly:

1. **Standalone WASM build pipeline (`src/web_client/CMakeLists.txt`, `cmake/VmxDeckWebTarget.cmake`, `src/web_assets/CMakeLists.txt`)**  
   `vmxdeck_web_client_wasm` already compiles `vmxdeck::client_core` + `vmxdeck::secure_identity` into a standalone `.wasm` module (`-sSTANDALONE_WASM=1 --no-entry`, fixed 1 MB linear memory, zero Emscripten JS runtime glue).
2. **Portable firmware UI & state core (`src/client_core/CMakeLists.txt`)**  
   `vmxdeck::client_core` already compiles `client_state.c`, `client_proto.c`, `client_app.c`, `cpu_stats.c`, `perf_stats.c`, `font5x7.c`, `gfx.c`, and `client_ui.c` on host and web targets alike.
3. **SDL-free front-panel digital twin (`src/client_front_panel_sim/CMakeLists.txt`)**  
   `vmxdeck::client_front_panel_sim` already separates board geometry, two-knob definitions, and `embr::sim_panel` / `embr::boot_bench` integration from SDL2.
4. **Portable host protocol & mixer model (`src/wire_protocol/`, `src/secure_identity/`, `src/mixer_model/`, `src/server/ServerSession.cpp`)**  
   Wire framing, X25519 + XChaCha20-Poly1305 session security, UQ1.15 mixer state, and session orchestration are portable C/C++20 independent of native GUI toolkits.

---

## 3. Target Architecture

Instead of re-implementing protocol and firmware state in TypeScript, the browser acts as a **virtual interconnect + 3D presentation + Web Audio sink** around compiled `.wasm` modules:

```text
[3D Breadboard Knobs / Buttons / Sleep Hold]
        │  pointer & scroll events (TS)
        ▼
  client_core.wasm (real client_app.c + client_ui.c + gfx.c + wire_protocol)
        ├──► uint16_t[160 * 128] RGB565 framebuffer ──► Three.js TFT CanvasTexture
        │
        │  real COBS + CRC-16/CCITT-FALSE frames (in-memory JS ring buffer;
        │  tapped by the 3D USB-C Wire Inspector & Packet Tracer!)
        ▼
  host_sim.wasm (real ServerSession + mixer_model + secure_identity)
        ├──► Web Audio API adapter (replaces CoreAudio / WASAPI / PulseAudio)
        │      └─ GainNode & AnalyserNode per virtual app stream
        ├──► Laptop 3D Screen Canvas (replaces Swift / C# native tray & mixer UI)
        │
        │  encrypted X25519 + XChaCha20-Poly1305 frames (in-memory WebSocket shim)
        ▼
  vmxdeck_web_client.wasm (real browser mixer protocol/crypto engine)
        └──► 3D Phone Screen (CanvasTexture or embedded src/web_client/page/)
```

---

## 4. Boundary Split: WASM vs. Browser Glue

| Subsystem | Runs in WASM? | Notes / Required Glue |
| :--- | :--- | :--- |
| **Deck firmware state & 5-screen TFT (`client_core`)** | **Yes** | Thin C export shim feeding encoder detents, button press/release, `tick(ms)`, and exposing a `160×128` RGB565 framebuffer pointer. TS converts RGB565 → `ImageData` for `THREE.CanvasTexture`. |
| **Wire codec (`wire_protocol`)** | **Yes** | Real COBS framing, CRC-16/CCITT-FALSE, and UQ1.15 payloads flow directly through the in-memory byte buffer so the explorer's packet inspector displays authentic wire bytes. |
| **Crypto & pairing (`secure_identity`)** | **Yes** | Real X25519 handshake and XChaCha20-Poly1305 AEAD using `crypto.getRandomValues()` fed into the exported RNG buffer (already how `vmxdeck_web_client.wasm` works). |
| **Host session & mixer state (`ServerSession`, `mixer_model`)** | **Yes** | Compiled against an in-memory serial/WebSocket transport and a fake/callback `vmx` audio backend instead of OS serial ports or native audio APIs. |
| **Phone Web Mixer engine (`web_client`)** | **Yes** | Reuses `vmxdeck_web_client.wasm` directly as built by `vmx-deck`. |
| **Bootloader state machine (`embr::boot_bench`)** | **Optional** | Can drive authentic flash/signature verification state transitions in WASM without emulating ARM/RISC-V/Xtensa CPU instructions. |
| **Audio synthesis & real-time metering** | **No (TS glue)** | Browser **Web Audio API** (`src/sim/audioEngine.ts`) implements the virtual audio backend callbacks (`setGain`, `setMute`, `readPeakLevel`). |
| **macOS / Windows / Linux Host GUI** | **No (TS glue)** | Native Swift (`apps/macos`) and C#/WinUI (`apps/windows`) cannot run in WASM; `src/sim/macScreenRenderer.ts` remains a thin Canvas view bound to `host_sim.wasm` state. |
| **Renode multi-MCU ISA emulation** | **No (TS glue)** | Full ARM/RP2040/ESP32 instruction emulation in a mobile browser tab is impractical; fault-injection scenarios can either drive real protocol-level fault injection on the in-memory serial ring buffer (corrupt CRC, dropped frames, disconnects, timeouts) or stay scripted for hardware-register/CPU faults. |
| **3D World, Camera, Touch Controls & Story Campaign** | **No (TS)** | Three.js hardware models, raycasting, Guided Tour, achievements, and responsive iPhone UI remain pure TypeScript. |

---

## 5. Keeping Docs, Modules & Hardware Metadata in Sync

Code drift is only half the problem; explorer content (`src/data/`) can also fall behind `vmx-deck`, `vmx`, and `embr`. A lightweight build-time generator script in `vmx-deck` (or CI) can emit versioned JSON consumed by `vmx-deck-explorer`:

1. **`docs-manifest.json`** — Extracted from `docs/` markdown frontmatter/headings across `vmx-deck`, `vmx`, and `embr` to populate Aria's Grand Library (`src/data/docsIndex.ts`).
2. **`modules-manifest.json`** — Extracted from CMake targets / `CMakeLists.txt` dependency graphs and test counts (`ctest --show-only=json-v1`) to drive Chapter 3's 5-tier Composable Module Stack.
3. **`board-layout.json`** — Exported from `board_spec` / `tools/` breadboard definitions so pin headers, jumper net colors, and board dimensions stay faithful to the docs.

---

## 6. Phased Implementation Roadmap

### Phase 1: Real TFT & Firmware Core (`client_core.wasm`) — *Highest ROI*
1. Add a small standalone WASM target in `vmx-deck` (e.g., `vmxdeck_client_sim_wasm` alongside `vmxdeck_web_client_wasm`) exporting:
   - `simCreate()`, `simTick(ms)`, `simEncoder(knob, delta)`, `simButton(id, pressed)`
   - `simFramebufferPtr()` (`uint16_t[160 * 128]` RGB565)
   - `simRxBuffer()` / `simFeedRx(len)` / `simTxData()` / `simTxSize()` / `simTxClear()`
2. Drop the resulting `.wasm` into `vmx-deck-explorer/public/wasm/` (or fetch from a pinned release artifact).
3. Add a thin `WasmClientAdapter` in `src/sim/` that blits the RGB565 framebuffer straight into `tftRenderer.ts`'s canvas and bridges wire frames with `virtualDeck.ts`.
4. **Result:** The 3D breadboard's ST7735 screen, menus, encoder feel, and sleep behavior become 100% pixel-identical to real firmware while keeping the rest of the explorer unchanged.

### Phase 2: Full Loopback (`host_sim.wasm` + `vmxdeck_web_client.wasm`)
1. Add a headless host WASM target wrapping `ServerSession` + `mixer_model` + `secure_identity` with an in-memory `vmx` audio adapter and in-memory serial/WebSocket queues.
2. Wire `client_core.wasm` ↔ `host_sim.wasm` ↔ `vmxdeck_web_client.wasm` in a single `WasmLoopbackBus` in `src/sim/`.
3. Connect `WasmLoopbackBus` audio callbacks to `audioEngine.ts` (`GainNode`/`AnalyserNode`), feed real live frames to the Chapter 2 Wire Inspector, and allow Chapter 4 fault toggles (e.g., inject bad CRC byte, drop serial link, revoke auth token) to exercise **real production error-recovery code** inside the browser.

### Phase 3: Automated Upstream Sync & CI
1. Publish `vmxdeck_client_sim.wasm`, `vmxdeck_host_sim.wasm`, `vmxdeck_web_client.wasm`, and generated metadata JSON as versioned build artifacts from `vmx-deck`'s CI (where Emscripten + CMake + Ninja already run for `web` presets).
2. Have `vmx-deck-explorer` consume pinned artifact versions (with a fallback or checksum manifest) so `vmx-deck-explorer`'s own GitHub Pages workflow stays fast and does not need to compile Emscripten/C++ on every UI-only edit.

---

## 7. Trade-Offs & Guardrails

- **CI & Toolchain Complexity:** Keeping `.wasm` compilation inside `vmx-deck`'s existing Emscripten CI (and consuming versioned artifacts in `vmx-deck-explorer`) avoids slowing down explorer UI/3D builds while still guaranteeing zero drift.
- **Bundle Size & Mobile Safari Memory:** Target `< 250 KB` gzipped total across `.wasm` modules with fixed linear memory (`-sALLOW_MEMORY_GROWTH=0`, matching `vmxdeck_web_client.wasm`'s 1 MB budget) so iPhone Safari / PWA startup stays instant.
- **Graceful Fallback & Testability:** Keep a clean TypeScript interface (`DeckRuntime`) between the 3D world/UI and the simulation backend so Vitest unit tests and fallback modes remain fast and deterministic.
