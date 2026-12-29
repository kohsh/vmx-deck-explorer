import type { HarnessScenario } from '../types';

export const HARNESS_SCENARIOS: HarnessScenario[] = [
  {
    id: 'renode-10-check-e2e',
    title: 'Full 10-Check Renode HIL E2E',
    category: 'renode-e2e',
    repo: 'vmx-deck',
    command: 'python sim/renode/run_e2e.py --board stm32f411ce_blackpill',
    summary:
      'Boots the unmodified cross-compiled firmware ELF inside Renode against C# ST7789VW, TIM/PIO/PCNT encoder, and USB CDC twins, verifying all 10 hardware-in-the-loop functional checks.',
    steps: [
      {
        label: '1. Boot ELF & Verify VXD-<UID> USB Identity',
        detail:
          'Load unmodified firmware ELF into Renode twin, confirm 4 FreeRTOS tasks start cleanly, and verify USB CDC ACM descriptor VXD-<UID>.',
        durationMs: 900,
        effect: 'boot-check',
      },
      {
        label: '2. UART / USB COBS Handshake & Session Sync',
        detail:
          'Complete HELLO/SYNC_SNAPSHOT over COBS + CRC-16/CCITT-FALSE and verify MIXER_LIST renders master + per-app faders.',
        durationMs: 950,
        effect: 'uart-sync',
      },
      {
        label: '3. K2 Encoder Volume Twist (UQ1.15 Delta)',
        detail:
          'Inject quadrature ticks on K2 twin, confirm 40 ms coalesced UQ1.15 volume delta reaches host and 32px strip diff updates display.',
        durationMs: 950,
        effect: 'vol-up',
      },
      {
        label: '4. K2 Short-Press Mute Toggle & Echo Hold',
        detail:
          'Pulse K2 switch GPIO, confirm mute badge flips immediately with 500 ms local echo hold and host state synchronizes.',
        durationMs: 900,
        effect: 'mute-toggle',
      },
      {
        label: '5. Cycle All 5 Firmware Screens (K1)',
        detail:
          'Step through MIXER_LIST, FOCUS_VU, FADER_BANK, SETTINGS, and 5-page DIAGNOSTICS while asserting non-empty ST7789VW framebuffers.',
        durationMs: 1100,
        effect: 'cycle-screens',
      },
      {
        label: '6. PWM/LEDC Backlight Dimming Check',
        detail:
          'Adjust brightness in SETTINGS and verify timer/PWM/LEDC duty cycle changes cleanly on the backlight pin twin.',
        durationMs: 850,
        effect: 'dim-backlight',
      },
      {
        label: '7. Idle Display Sleep & Encoder Wake',
        detail:
          'Advance virtual time past idle timeout, confirm ST7789VW enters sleep mode, then turn K1 to verify instant wake.',
        durationMs: 950,
        effect: 'sleep-wake',
      },
      {
        label: '8. USB Bus Suspend & Clean Resume',
        detail:
          'Assert USB suspend signaling on CDC twin, verify low-power wait without DMA corruption, then resume telemetry stream.',
        durationMs: 950,
        effect: 'usb-suspend',
      },
    ],
  },
  {
    id: 'bootloader-ota-signed',
    title: 'Signed Ed25519 USB Bootloader OTA + 10s Trial Confirm',
    category: 'bootloader',
    repo: 'embr',
    command: 'python sim/renode/run_bootloader_e2e.py --scenario signed-ota',
    summary:
      'Executes the full DeviceUpdater OTA workflow: 1200-baud touch into VXB-<UID> bootloader, RAM-resident flash write, Monocypher Ed25519 Key ID 1 verification, and HealthTask 10-second trial commit.',
    steps: [
      {
        label: '1. 1200-Baud Touch -> Enter VXB-<UID> Bootloader',
        detail:
          'Host triggers 1200-baud serial touch; MCU resets into embr::boot_* RAM-resident update mode (or ESP-IDF factory app).',
        durationMs: 950,
        effect: 'enter-bl',
      },
      {
        label: '2. Erase Slot, Upload & Verify Ed25519 Key ID 1',
        detail:
          'Stream signed firmware chunks with matching boardHexId; Monocypher verifies Ed25519 Release Key ID 1 signature and writes TRIAL state.',
        durationMs: 1400,
        effect: 'upload-good',
      },
      {
        label: '3. Boot Trial Image & 10s HealthTask Confirm',
        detail:
          'New firmware boots in TRIAL_10S, brings up USB + Display + Watchdog, and HealthTask commits APP_CONFIRMED after 10 seconds.',
        durationMs: 1200,
        effect: 'confirm-trial',
      },
    ],
  },
  {
    id: 'bootloader-forged-sig',
    title: 'E14 Forged Ed25519 Signature & Cross-Board Rejection',
    category: 'bootloader',
    repo: 'embr',
    command: 'python sim/renode/run_bootloader_e2e.py --scenario e14-forged-sig',
    summary:
      'Proves the bootloader refuses tampered firmware images (invalid Ed25519 signature) and cross-board binaries (mismatched boardHexId), preserving the confirmed slot untouched.',
    steps: [
      {
        label: '1. Enter Bootloader Update Mode (VXB-<UID>)',
        detail:
          'Transition deck into update mode while keeping the existing confirmed application metadata intact.',
        durationMs: 850,
        effect: 'enter-bl',
      },
      {
        label: '2. Stream Tampered / Wrong-Board Payload -> E14 Reject',
        detail:
          'Flip a payload byte and test mismatched boardHexId; Monocypher Ed25519 rejects with E14 SIGNATURE_REJECTED and refuses to mark slot bootable.',
        durationMs: 1300,
        effect: 'upload-forged',
      },
      {
        label: '3. Verify Safe Return to Confirmed App',
        detail:
          'Reset MCU and verify the bootloader boots the original untouched APP_CONFIRMED firmware with zero corruption.',
        durationMs: 950,
        effect: 'boot-check',
      },
    ],
  },
  {
    id: 'bootloader-power-cut',
    title: 'Mid-Upload Power Cut & Resumable Flash Recovery (S-01 / X07)',
    category: 'bootloader',
    repo: 'embr',
    command: 'python sim/renode/run_bootloader_e2e.py --scenario power-cut-x07',
    summary:
      'Simulates abrupt USB power loss mid-flash (S-01 / X07), verifying the atomic embr::boot_* journal never bricks the board and cleanly resumes OTA on reconnect.',
    steps: [
      {
        label: '1. Enter Update Mode & Begin Flash Write',
        detail:
          'Erase application slot and begin streaming signed firmware blocks into flash.',
        durationMs: 850,
        effect: 'enter-bl',
      },
      {
        label: '2. Inject Abrupt Power Cut Mid-Erase/Write (X07)',
        detail:
          'Cut simulated rail mid-upload; upon cold reset, bootloader detects incomplete flash state and stays safely in VXB-<UID> recovery mode.',
        durationMs: 1300,
        effect: 'power-cut',
      },
      {
        label: '3. Clean Re-Upload & Ed25519 Verify',
        detail:
          'DeviceUpdater reconnects automatically, streams a complete signed image, and passes Ed25519 verification.',
        durationMs: 1200,
        effect: 'upload-good',
      },
      {
        label: '4. Confirm Recovered Firmware After 10s Trial',
        detail:
          'HealthTask validates all 4 FreeRTOS tasks and commits APP_CONFIRMED.',
        durationMs: 1000,
        effect: 'confirm-trial',
      },
    ],
  },
  {
    id: 'bootloader-crash-rollback',
    title: 'Watchdog Hang / Crash-Loop Automatic Rollback',
    category: 'bootloader',
    repo: 'embr',
    command: 'python sim/renode/run_bootloader_e2e.py --scenario hang-crash-rollback',
    summary:
      'Flashes signed diagnostic hang and crsh test apps that never confirm their 10-second trial, proving watchdog reset and crash-loop detection trigger automatic rollback recovery.',
    steps: [
      {
        label: '1. Enter Bootloader & Flash Signed "hang"/"crsh" Trial App',
        detail:
          'Accept valid Ed25519 signature on diagnostic faulty build and enter TRIAL_10S.',
        durationMs: 1000,
        effect: 'enter-bl',
      },
      {
        label: '2. Trigger Watchdog Hang / HardFault Crash Loop',
        detail:
          'Faulty trial image stalls before HealthTask can confirm; hardware watchdog fires and bootloader increments boot-failure counter.',
        durationMs: 1400,
        effect: 'crash-rollback',
      },
      {
        label: '3. Recover Into Safe Bootloader / Last-Good Image',
        detail:
          'Bootloader invalidates unconfirmed trial slot and restores safe execution without user intervention.',
        durationMs: 1000,
        effect: 'boot-check',
      },
    ],
  },
  {
    id: 'fuzz-and-linux-boost',
    title: '56-Target LibFuzzer Corpus Replay + Linux PipeWire 150% Boost',
    category: 'fuzzing',
    repo: 'vmx',
    command: 'python tools/vmxdeck.py test --fuzz-replay && ctest -R linux_boost_150',
    summary:
      'Replays deterministic fuzz corpora across all 56 libFuzzer harnesses (17 vmx-deck, 15 vmx, 24 embr) under ASan/UBSan, then sweeps UQ1.15 0xC000 (150%) gain boost on Linux PipeWire/PulseAudio.',
    steps: [
      {
        label: '1. Replay 56 LibFuzzer Corpora (ASan + UBSan)',
        detail:
          'Execute 17 vmx-deck, 15 vmx, and 24 embr fuzz targets covering COBS, AEAD VXSC01, Ed25519 headers, and audio metadata parsers with zero crashes.',
        durationMs: 1300,
        effect: 'fuzz-burst',
      },
      {
        label: '2. Switch Host Profile to Linux PipeWire 150% Boost',
        detail:
          'Enable Linux dlopen("libpulse.so.0") backend with maxVolume = 1.5 (UQ1.15 0xC000) and verify PulseMeterBuffer telemetry.',
        durationMs: 1100,
        effect: 'linux-boost',
      },
      {
        label: '3. Sweep K2 Knob Above 100% to 150% & Verify Framing',
        detail:
          'Twist K2 past 0x8000 up to 0xC000, confirming wire_protocol clamps cleanly at 150% and UI displays boost zone.',
        durationMs: 1000,
        effect: 'vol-up',
      },
    ],
  },
];
