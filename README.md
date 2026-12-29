# VMX Deck Explorer

An interactive, client-side **3D open-world architectural explorer** built with **Three.js**, **TypeScript**, **Vite**, and the **Web Audio API** that lets anyone walk, fly, listen, and inspect the complete ecosystem behind [`vmx-deck`](../vmx-deck) (`v0.8.0`), [`vmx`](../vmx) (`v0.6.1`), and [`embr`](../embr) (`v4.1.1`)—zero native prerequisites required, ready to run locally or publish straight to **GitHub Pages**.

---

## What You Can Explore

### Three Swappable 3D Environments (`1`, `2`, `3`)
1. **Studio Desk Mode (`1`)** — Walk or fly across a giant illuminated studio desk connecting:
   - **MacBook Pro Host Hub**: Live procedural macOS desktop with the `VMX Deck` menu bar popover, `AppCore` (`vmxdeck::app_core`), `MixerModel`, `ClientHost`, `VmxBridge`, and platform switching between **macOS CoreAudio**, **Windows WASAPI**, and **Linux PipeWire/PulseAudio (150% boost)**.
   - **5 Live Running Audio App Booths**: Synthesized Web Audio soundscapes (*Lo-Fi Synth*, *Browser Synthwave Radio*, *Team Call*, *Retro Game*, and *System Sounds*) with real-time 3D VU towers, peak-hold caps, and acoustic rings controlled simultaneously from the MacBook UI and the Hardware Deck knobs.
   - **USB-C Wire Protocol Highway**: Braided USB-C link wrapped in a transparent packet tunnel animating real **COBS + CRC-16/CCITT-FALSE** `UQ1.15` wire frames (`CLIENT_HELLO`, `PEAK_BATCH`, `SET_SESSION_VOLUME`, `ACK`).
   - **VMX Deck Dual-Breadboard Hardware Bench**: Interactive **GMT020-02 320×240 IPS TFT** live canvas rendering all **5 real firmware screens** (`MIXER_LIST`, `FOCUS_VU`, `FADER_BANK`, `SETTINGS`, `DIAGNOSTICS`), clickable/turnable **K1** & **K2** rotary encoders, reactive Status LED, 4 hovering FreeRTOS tasks (`ProtocolTask`, `InputTask`, `DisplayTask`, `HealthTask`), and a **6-Board Hot-Swap Selector** (`STM32F411 Black Pill`, `STM32G474 WeAct`, `RP2350 Pico 2 ARM`, `RP2350 Pico 2 RISC-V`, `ESP32-P4 Pico`, `ESP32-S3 Feather`).
   - **Ed25519 Signed USB Bootloader Vault**: Interactive Embr Boot vault (`embr::boot_*`) showcasing Key ID 0/1 verification, RAM update mode, 10 s trial watchdog confirmation, and rollback safety.
   - **Web Mixer Island**: Smartphone & tablet running the 60 KB Emscripten `vmxdeck_web_client.wasm`, X25519 + XChaCha20-Poly1305 encrypted beam (`VXSC01`), 6-digit Pairing & QR monolith, and Crow `/ws` Origin Policy firewall.
   - **VMX Audio Engine Pavilion & Embr Foundations Pavilion**: Architectural deep dives into `vmx::core` (WASAPI / CoreAudio Process Taps / `dlopen("libpulse.so.0")`, `NotificationDispatcher`, `PeakRouter`) and `embr`'s 51 modules (`codec`, `hal`, zero-heap `os`, `drv`, `link`, `boot`, `sim`, `workbench`) plus the **Third-Party Dependency Hall** (Monocypher, Asio, Crow, FreeRTOS, Pico SDK, ESP-IDF, FTXUI, SDL2, GoogleTest, CLI11, fmt, Nayuki QR).
   - **Grand Documentation Library & Aria the Librarian (`L`)**: Warm curved bookshelf wings for `vmx-deck`, `vmx`, and `embr` with an interactive 3D Librarian NPC, natural-language Q&A, a well-maintained searchable index of **52 real docs**, and **4 Guided Learning Tracks** with one-click 3D teleportation.
2. **Renode & Automation Harness Lab (`2`)** — Morphs the studio into a cybernetic verification lab featuring the **5-Tier Verification Pyramid**, a holographic **Renode Digital Twin Wireframe Cage** (`EmbrSt7789`, `EmbrQuadEncoder`, `EmbrUsbHostServer`, `EmbrFlash`) over the hardware deck, **56 LibFuzzer Furnaces** (17 `vmx-deck` + 15 `vmx` + 24 `embr`), and an interactive **Harness Runner & Bootloader Fault-Injection Bench** (run the 10-check Renode E2E sweep, forged Ed25519 signature rejection, mid-upload power cuts, and watchdog crash rollback live!).
3. **CMake Build Foundry (`3`)** — Transforms the arena into an illuminated **3D Triple-Toolchain & Dependency Graph Constellation** (`host` / `firmware` / `web`) where clicking any module highlights its exact `PUBLIC`, `PRIVATE`, `RUNTIME`, and `TOOLCHAIN` edges across all three repositories and third-party crates.

---

## Controls

| Input | Action |
| :--- | :--- |
| `W / A / S / D` or Arrow Keys | Walk / strafe around the open world |
| `Q / E` or `Space / C` | Fly up / descend |
| `Shift` | Sprint (`2.2×` speed) |
| Click & Drag on 3D Canvas | Rotate camera look |
| Mouse Wheel | Zoom / dolly forward & back |
| Click any 3D Exhibit / K1 / K2 | Inspect architecture or turn/press hardware knobs |
| `1` / `2` / `3` | Swap between Studio Desk, Renode Harness Lab, and Build Foundry |
| `L` | Open Grand Library & Aria the Librarian |
| `M` | Toggle live Web Audio 5-app synthesizer |
| `E` | Inspect nearest exhibit |
| `Esc` | Close active modal or inspector |

---

## Quick Start

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (default `http://localhost:5173/`).

### Verification & Static Production Build (GitHub Pages Ready)

```bash
npm run typecheck   # Strict TypeScript check
npm test            # Vitest suites (virtual deck + librarian/knowledge graph)
npm run build       # Produces static client-side bundle in dist/
npm run preview     # Preview production build locally
```

`vite.config.ts` sets `base: './'`, and `.github/workflows/pages.yml` is included for one-click GitHub Pages deployment.
