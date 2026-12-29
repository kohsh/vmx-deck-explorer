import type {
  AudioDeviceState,
  AudioSessionState,
  BoardId,
  BootloaderState,
  FirmwareScreenMode,
  VirtualDeckSnapshot,
  WirePacketEvent,
} from '../types';

export type DeckActionSource = 'mac' | 'deck' | 'web';

export type BootloaderAction =
  | 'enter-bl'
  | 'upload-good'
  | 'upload-forged'
  | 'power-cut'
  | 'crash-rollback'
  | 'confirm-trial'
  | 'usb-suspend'
  | 'resync';

type SnapshotListener = (snapshot: VirtualDeckSnapshot) => void;

const SCREEN_CYCLE: readonly FirmwareScreenMode[] = [
  'MIXER_LIST',
  'FOCUS_VU',
  'FADER_BANK',
  'SETTINGS',
  'DIAGNOSTICS',
];

const PEAK_RATE_CYCLE: readonly number[] = [20, 50, 100, 0];
const VOLUME_STEP_CYCLE: readonly number[] = [1, 2, 5];
const MAX_RECENT_PACKETS = 18;
const PEAK_HOLD_DWELL_SEC = 0.45;
const PEAK_HOLD_DECAY_PER_SEC = 0.58;

const BOARD_META: Record<BoardId, { hexId: string; shortName: string; caps: string }> = {
  stm32f411ce_blackpill: {
    hexId: '0x4110',
    shortName: 'STM32F411',
    caps: 'TFT_ST7789|ENC2|USB_FS|EMBR_V2',
  },
  stm32g474ce_weact: {
    hexId: '0x4740',
    shortName: 'STM32G474',
    caps: 'TFT_ST7789|ENC2|USB_FS|FMAC|EMBR_V2',
  },
  rp2350_pico2_arm: {
    hexId: '0x235A',
    shortName: 'RP2350-ARM',
    caps: 'TFT_ST7789|ENC2|PIO_SPI|ARM_M33',
  },
  rp2350_pico2_riscv: {
    hexId: '0x235B',
    shortName: 'RP2350-RV',
    caps: 'TFT_ST7789|ENC2|PIO_SPI|HAZARD3_RV',
  },
  esp32p4_pico: {
    hexId: '0xE3P4',
    shortName: 'ESP32-P4',
    caps: 'TFT_ST7789|ENC2|USB_HS|RV32_HP',
  },
  esp32s3_feather: {
    hexId: '0xE3S3',
    shortName: 'ESP32-S3',
    caps: 'TFT_ST7789|ENC2|USB_OTG|XTENSA_LX7',
  },
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function roundVolume(value: number): number {
  return Math.round(value * 10000) / 10000;
}

function formatHex16(value: number): string {
  return `0x${value.toString(16).toUpperCase().padStart(4, '0')}`;
}

function createInitialDevices(): AudioDeviceState[] {
  return [
    {
      id: 'dev-mac-speakers',
      handle: 1,
      name: 'MacBook Pro Speakers',
      isDefault: true,
      volume: 0.78,
      muted: false,
      peak: 0.34,
      peakHold: 0.44,
      state: 'Active',
    },
    {
      id: 'dev-studio-dac',
      handle: 2,
      name: 'USB-C Studio DAC',
      isDefault: false,
      volume: 0.65,
      muted: false,
      peak: 0,
      peakHold: 0,
      state: 'Active',
    },
  ];
}

function createInitialSessions(): AudioSessionState[] {
  return [
    {
      id: 'sess-music',
      handle: 101,
      name: 'Spotify — Lo-Fi Synth',
      appCategory: 'music',
      deviceId: 'dev-mac-speakers',
      volume: 0.72,
      muted: false,
      peak: 0.46,
      peakHold: 0.56,
      pid: 4102,
      isSystemSounds: false,
      controlCapability: 'Full',
      synthColor: '#22c55e',
      description: 'Warm electric-piano chord loop + soft pulse',
    },
    {
      id: 'sess-browser',
      handle: 102,
      name: 'Safari — Synthwave Radio',
      appCategory: 'browser',
      deviceId: 'dev-mac-speakers',
      volume: 0.54,
      muted: false,
      peak: 0.31,
      peakHold: 0.4,
      pid: 4218,
      isSystemSounds: false,
      controlCapability: 'Full',
      synthColor: '#38bdf8',
      description: 'WebKit helper attributed via responsibility_get_pid_responsible_for_pid',
    },
    {
      id: 'sess-call',
      handle: 103,
      name: 'Meet — Studio Standup',
      appCategory: 'call',
      deviceId: 'dev-mac-speakers',
      volume: 0.85,
      muted: false,
      peak: 0.5,
      peakHold: 0.62,
      pid: 4590,
      isSystemSounds: false,
      controlCapability: 'Full',
      synthColor: '#a855f7',
      description: 'Voice-band harmonic cadence on CoreAudio Process Tap',
    },
    {
      id: 'sess-game',
      handle: 104,
      name: 'Retro Synth Quest',
      appCategory: 'game',
      deviceId: 'dev-mac-speakers',
      volume: 0.42,
      muted: false,
      peak: 0.27,
      peakHold: 0.38,
      pid: 4811,
      isSystemSounds: false,
      controlCapability: 'Full',
      synthColor: '#f59e0b',
      description: 'Chiptune arpeggio engine with active peak bursts',
    },
    {
      id: 'sess-system',
      handle: 105,
      name: 'System Sounds',
      appCategory: 'system',
      deviceId: 'dev-mac-speakers',
      volume: 0.6,
      muted: false,
      peak: 0.06,
      peakHold: 0.14,
      pid: 512,
      isSystemSounds: true,
      controlCapability: 'Full',
      synthColor: '#fb7185',
      description: 'Pinned systemsoundserverd notifications',
    },
  ];
}

export class VirtualDeckSim {
  private state: VirtualDeckSnapshot;
  private listeners = new Set<SnapshotListener>();
  private nextPacketId = 1;
  private nextSeq = 1;
  private elapsedSec = 0;
  private peakPacketAccumMs = 0;
  private peakHoldTimers = new Map<string, number>();
  private bootUploadAutoActive = false;

  constructor() {
    this.state = {
      devices: createInitialDevices(),
      sessions: createInitialSessions(),
      selectedIndex: 0,
      screenMode: 'MIXER_LIST',
      diagnosticsPage: 0,
      settingsIndex: 0,
      peakRateMs: 50,
      volumeStepPct: 2,
      backlightPct: 90,
      displaySleeping: false,
      maxVolume: 1.0,
      hostPlatform: 'macOS',
      activeBoard: 'stm32f411ce_blackpill',
      linkState: 'READY',
      bootloaderState: 'APP_CONFIRMED',
      bootloaderProgress: 100,
      bootloaderMessage: 'App slot verified & confirmed (Ed25519 OK)',
      pairingCode: '482-917',
      hostKeyFingerprint: 'SHA256:9f3a:e1c4:72b8:04d6',
      webClientsConnected: 1,
      audioRunning: false,
      stripDiffSavingsPct: 80.8,
      recentPackets: [],
      k1Angle: 0,
      k2Angle: 0,
    };

    for (const d of this.state.devices) {
      this.peakHoldTimers.set(d.id, PEAK_HOLD_DWELL_SEC);
    }
    for (const s of this.state.sessions) {
      this.peakHoldTimers.set(s.id, PEAK_HOLD_DWELL_SEC);
    }

    // Seed initial COBS handshake & snapshot exchange
    this.pushPacket('deck-to-host', 'CLIENT_HELLO', '0x01', 'proto=v2 cobs+crc16 mtu=256', 14, false);
    this.pushPacket(
      'host-to-deck',
      'SERVER_HELLO',
      '0x02',
      'macOS CoreAudio Tap maxVol=100% (0x8000)',
      22,
      false,
    );
    const board = BOARD_META[this.state.activeBoard];
    this.pushPacket(
      'deck-to-host',
      'CLIENT_INFO',
      '0x0F',
      `board=${board.hexId} (${board.shortName}) ${board.caps}`,
      34,
      false,
    );
    this.pushPacket('host-to-deck', 'SNAPSHOT_START', '0x10', 'devices=2 sessions=5 epoch=1', 16, false);
    this.pushPacket('host-to-deck', 'SNAPSHOT_END', '0x14', 'sync complete (7 items)', 12, false);
  }

  static floatToUq115(v: number): number {
    return Math.round(clamp(v, 0, 1.5) * 0x8000);
  }

  static uq115ToFloat(u: number): number {
    return u / 0x8000;
  }

  getSnapshot(): VirtualDeckSnapshot {
    return {
      ...this.state,
      devices: this.state.devices.map((d) => ({ ...d })),
      sessions: this.state.sessions.map((s) => ({ ...s })),
      recentPackets: this.state.recentPackets.map((p) => ({ ...p })),
    };
  }

  subscribe(listener: SnapshotListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  pushPacket(
    direction: WirePacketEvent['direction'],
    msgType: string,
    msgHex: string,
    summary: string,
    bytes: number,
    encrypted: boolean,
  ): void {
    const packet: WirePacketEvent = {
      id: this.nextPacketId++,
      timestampMs: Math.round(this.elapsedSec * 1000),
      direction,
      msgType,
      msgHex,
      seq: this.nextSeq++ & 0xffff,
      summary,
      bytes,
      encrypted,
    };
    this.state.recentPackets.push(packet);
    if (this.state.recentPackets.length > MAX_RECENT_PACKETS) {
      this.state.recentPackets.splice(0, this.state.recentPackets.length - MAX_RECENT_PACKETS);
    }
  }

  private getTotalItems(): number {
    return this.state.devices.length + this.state.sessions.length;
  }

  private getSelectedTarget():
    | { kind: 'device'; item: AudioDeviceState }
    | { kind: 'session'; item: AudioSessionState } {
    const deviceCount = this.state.devices.length;
    if (this.state.selectedIndex < deviceCount) {
      return { kind: 'device', item: this.state.devices[this.state.selectedIndex] };
    }
    const sessIndex = clamp(
      this.state.selectedIndex - deviceCount,
      0,
      this.state.sessions.length - 1,
    );
    return { kind: 'session', item: this.state.sessions[sessIndex] };
  }

  turnK1(delta: number): void {
    if (delta === 0) return;

    if (this.state.displaySleeping) {
      this.state.displaySleeping = false;
    }

    this.state.k1Angle += delta * 0.45;
    const step = delta > 0 ? Math.ceil(delta) : Math.floor(delta);

    if (this.state.screenMode === 'SETTINGS') {
      this.state.settingsIndex = clamp(this.state.settingsIndex + step, 0, 3);
    } else if (this.state.screenMode === 'DIAGNOSTICS') {
      const pages = 5;
      this.state.diagnosticsPage = (((this.state.diagnosticsPage + step) % pages) + pages) % pages;
    } else {
      const maxIndex = Math.max(0, this.getTotalItems() - 1);
      this.state.selectedIndex = clamp(this.state.selectedIndex + step, 0, maxIndex);
    }

    this.notify();
  }

  pressK1Short(): void {
    if (this.state.displaySleeping) {
      this.state.displaySleeping = false;
      this.notify();
      return;
    }

    const idx = SCREEN_CYCLE.indexOf(this.state.screenMode);
    this.state.screenMode = SCREEN_CYCLE[(idx + 1) % SCREEN_CYCLE.length];
    this.notify();
  }

  pressK1Long(): void {
    this.state.displaySleeping = !this.state.displaySleeping;
    this.notify();
  }

  turnK2(delta: number): void {
    if (delta === 0) return;

    if (this.state.displaySleeping) {
      this.state.displaySleeping = false;
    }

    this.state.k2Angle += delta * 0.45;

    if (this.state.screenMode === 'SETTINGS') {
      const dir = delta > 0 ? 1 : -1;
      switch (this.state.settingsIndex) {
        case 0: {
          const idx = PEAK_RATE_CYCLE.indexOf(this.state.peakRateMs);
          const nextIdx = (idx + dir + PEAK_RATE_CYCLE.length) % PEAK_RATE_CYCLE.length;
          this.state.peakRateMs = PEAK_RATE_CYCLE[nextIdx];
          this.pushPacket(
            'deck-to-host',
            'SET_PEAK_RATE',
            '0x29',
            this.state.peakRateMs === 0 ? 'peaks=OFF (0ms)' : `interval=${this.state.peakRateMs}ms`,
            12,
            false,
          );
          this.pushPacket('host-to-deck', 'ACK', '0x08', 'SET_PEAK_RATE ok', 8, false);
          break;
        }
        case 1: {
          const idx = VOLUME_STEP_CYCLE.indexOf(this.state.volumeStepPct);
          const nextIdx = (idx + dir + VOLUME_STEP_CYCLE.length) % VOLUME_STEP_CYCLE.length;
          this.state.volumeStepPct = VOLUME_STEP_CYCLE[nextIdx];
          break;
        }
        case 2: {
          this.state.backlightPct = clamp(this.state.backlightPct + delta * 10, 10, 100);
          break;
        }
        case 3: {
          this.performResync();
          break;
        }
      }
      this.notify();
      return;
    }

    const target = this.getSelectedTarget();
    const stepFrac = (this.state.volumeStepPct / 100) * delta;
    const nextVol = roundVolume(clamp(target.item.volume + stepFrac, 0, this.state.maxVolume));
    target.item.volume = nextVol;

    const uq = VirtualDeckSim.floatToUq115(nextVol);
    const pct = Math.round(nextVol * 100);
    if (target.kind === 'device') {
      this.pushPacket(
        'deck-to-host',
        'SET_DEVICE_VOLUME',
        '0x30',
        `handle=${target.item.handle} vol=${pct}% (${formatHex16(uq)})`,
        16,
        false,
      );
      this.pushPacket(
        'host-to-deck',
        'ACK',
        '0x08',
        `dev#${target.item.handle} vol=${pct}%`,
        10,
        false,
      );
    } else {
      this.pushPacket(
        'deck-to-host',
        'SET_SESSION_VOLUME',
        '0x32',
        `handle=${target.item.handle} vol=${pct}% (${formatHex16(uq)})`,
        16,
        false,
      );
      this.pushPacket(
        'host-to-deck',
        'ACK',
        '0x08',
        `sess#${target.item.handle} vol=${pct}%`,
        10,
        false,
      );
    }

    this.notify();
  }

  pressK2Short(): void {
    if (this.state.displaySleeping) {
      this.state.displaySleeping = false;
      this.notify();
      return;
    }

    if (this.state.screenMode === 'SETTINGS' && this.state.settingsIndex === 3) {
      this.performResync();
      this.notify();
      return;
    }

    const target = this.getSelectedTarget();
    target.item.muted = !target.item.muted;

    if (target.kind === 'device') {
      this.pushPacket(
        'deck-to-host',
        'SET_DEVICE_MUTE',
        '0x31',
        `handle=${target.item.handle} muted=${target.item.muted ? '1' : '0'}`,
        13,
        false,
      );
      this.pushPacket(
        'host-to-deck',
        'ACK',
        '0x08',
        `dev#${target.item.handle} mute=${target.item.muted ? 'ON' : 'OFF'}`,
        10,
        false,
      );
    } else {
      this.pushPacket(
        'deck-to-host',
        'SET_SESSION_MUTE',
        '0x33',
        `handle=${target.item.handle} muted=${target.item.muted ? '1' : '0'}`,
        13,
        false,
      );
      this.pushPacket(
        'host-to-deck',
        'ACK',
        '0x08',
        `sess#${target.item.handle} mute=${target.item.muted ? 'ON' : 'OFF'}`,
        10,
        false,
      );
    }

    this.notify();
  }

  setSessionVolume(sessionId: string, volume: number, source: DeckActionSource = 'mac'): void {
    const sess = this.state.sessions.find((s) => s.id === sessionId);
    if (!sess) return;

    const nextVol = roundVolume(clamp(volume, 0, this.state.maxVolume));
    sess.volume = nextVol;
    const uq = VirtualDeckSim.floatToUq115(nextVol);
    const pct = Math.round(nextVol * 100);

    if (source === 'deck') {
      this.pushPacket(
        'deck-to-host',
        'SET_SESSION_VOLUME',
        '0x32',
        `handle=${sess.handle} vol=${pct}% (${formatHex16(uq)})`,
        16,
        false,
      );
      this.pushPacket('host-to-deck', 'ACK', '0x08', `sess#${sess.handle} vol=${pct}%`, 10, false);
    } else if (source === 'web') {
      this.pushPacket(
        'web-to-host',
        'WEB_SET_SESSION_VOL',
        '0x32',
        `E2EE handle=${sess.handle} vol=${pct}% (${formatHex16(uq)})`,
        48,
        true,
      );
      this.pushPacket(
        'host-to-deck',
        'SESSION_VOL_CHANGED',
        '0x22',
        `handle=${sess.handle} vol=${pct}% (${formatHex16(uq)})`,
        16,
        false,
      );
    } else {
      this.pushPacket(
        'host-to-deck',
        'SESSION_VOL_CHANGED',
        '0x22',
        `handle=${sess.handle} vol=${pct}% (${formatHex16(uq)})`,
        16,
        false,
      );
    }

    this.notify();
  }

  toggleSessionMute(sessionId: string, source: DeckActionSource = 'mac'): void {
    const sess = this.state.sessions.find((s) => s.id === sessionId);
    if (!sess) return;

    sess.muted = !sess.muted;

    if (source === 'deck') {
      this.pushPacket(
        'deck-to-host',
        'SET_SESSION_MUTE',
        '0x33',
        `handle=${sess.handle} muted=${sess.muted ? '1' : '0'}`,
        13,
        false,
      );
      this.pushPacket(
        'host-to-deck',
        'ACK',
        '0x08',
        `sess#${sess.handle} mute=${sess.muted ? 'ON' : 'OFF'}`,
        10,
        false,
      );
    } else if (source === 'web') {
      this.pushPacket(
        'web-to-host',
        'WEB_SET_SESSION_MUTE',
        '0x33',
        `E2EE handle=${sess.handle} muted=${sess.muted ? '1' : '0'}`,
        44,
        true,
      );
      this.pushPacket(
        'host-to-deck',
        'SESSION_MUTE_CHANGED',
        '0x23',
        `handle=${sess.handle} muted=${sess.muted ? '1' : '0'}`,
        13,
        false,
      );
    } else {
      this.pushPacket(
        'host-to-deck',
        'SESSION_MUTE_CHANGED',
        '0x23',
        `handle=${sess.handle} muted=${sess.muted ? '1' : '0'}`,
        13,
        false,
      );
    }

    this.notify();
  }

  setDeviceVolume(deviceId: string, volume: number, source: DeckActionSource = 'mac'): void {
    const dev = this.state.devices.find((d) => d.id === deviceId);
    if (!dev) return;

    const nextVol = roundVolume(clamp(volume, 0, this.state.maxVolume));
    dev.volume = nextVol;
    const uq = VirtualDeckSim.floatToUq115(nextVol);
    const pct = Math.round(nextVol * 100);

    if (source === 'deck') {
      this.pushPacket(
        'deck-to-host',
        'SET_DEVICE_VOLUME',
        '0x30',
        `handle=${dev.handle} vol=${pct}% (${formatHex16(uq)})`,
        16,
        false,
      );
      this.pushPacket('host-to-deck', 'ACK', '0x08', `dev#${dev.handle} vol=${pct}%`, 10, false);
    } else if (source === 'web') {
      this.pushPacket(
        'web-to-host',
        'WEB_SET_DEVICE_VOL',
        '0x30',
        `E2EE handle=${dev.handle} vol=${pct}% (${formatHex16(uq)})`,
        48,
        true,
      );
      this.pushPacket(
        'host-to-deck',
        'DEVICE_VOL_CHANGED',
        '0x20',
        `handle=${dev.handle} vol=${pct}% (${formatHex16(uq)})`,
        16,
        false,
      );
    } else {
      this.pushPacket(
        'host-to-deck',
        'DEVICE_VOL_CHANGED',
        '0x20',
        `handle=${dev.handle} vol=${pct}% (${formatHex16(uq)})`,
        16,
        false,
      );
    }

    this.notify();
  }

  toggleDeviceMute(deviceId: string, source: DeckActionSource = 'mac'): void {
    const dev = this.state.devices.find((d) => d.id === deviceId);
    if (!dev) return;

    dev.muted = !dev.muted;

    if (source === 'deck') {
      this.pushPacket(
        'deck-to-host',
        'SET_DEVICE_MUTE',
        '0x31',
        `handle=${dev.handle} muted=${dev.muted ? '1' : '0'}`,
        13,
        false,
      );
      this.pushPacket(
        'host-to-deck',
        'ACK',
        '0x08',
        `dev#${dev.handle} mute=${dev.muted ? 'ON' : 'OFF'}`,
        10,
        false,
      );
    } else if (source === 'web') {
      this.pushPacket(
        'web-to-host',
        'WEB_SET_DEVICE_MUTE',
        '0x31',
        `E2EE handle=${dev.handle} muted=${dev.muted ? '1' : '0'}`,
        44,
        true,
      );
      this.pushPacket(
        'host-to-deck',
        'DEVICE_MUTE_CHANGED',
        '0x21',
        `handle=${dev.handle} muted=${dev.muted ? '1' : '0'}`,
        13,
        false,
      );
    } else {
      this.pushPacket(
        'host-to-deck',
        'DEVICE_MUTE_CHANGED',
        '0x21',
        `handle=${dev.handle} muted=${dev.muted ? '1' : '0'}`,
        13,
        false,
      );
    }

    this.notify();
  }

  selectItem(index: number): void {
    const maxIndex = Math.max(0, this.getTotalItems() - 1);
    this.state.selectedIndex = clamp(Math.round(index), 0, maxIndex);
    this.notify();
  }

  setScreenMode(mode: FirmwareScreenMode): void {
    this.state.displaySleeping = false;
    this.state.screenMode = mode;
    this.notify();
  }

  setBacklightPct(pct: number): void {
    this.state.backlightPct = clamp(Math.round(pct), 10, 100);
    this.notify();
  }

  setAudioRunning(running: boolean): void {
    if (this.state.audioRunning === running) return;
    this.state.audioRunning = running;
    this.notify();
  }

  selectBoard(boardId: BoardId): void {
    this.state.activeBoard = boardId;
    const meta = BOARD_META[boardId];
    this.pushPacket(
      'deck-to-host',
      'CLIENT_INFO',
      '0x0F',
      `board=${meta.hexId} (${meta.shortName}) caps=${meta.caps}`,
      36,
      false,
    );
    this.notify();
  }

  setHostPlatform(platform: 'macOS' | 'Windows' | 'Linux'): void {
    this.state.hostPlatform = platform;
    this.state.maxVolume = platform === 'Linux' ? 1.5 : 1.0;

    for (const dev of this.state.devices) {
      if (dev.volume > this.state.maxVolume) {
        dev.volume = this.state.maxVolume;
      }
    }
    for (const sess of this.state.sessions) {
      if (sess.volume > this.state.maxVolume) {
        sess.volume = this.state.maxVolume;
      }
    }

    const backend =
      platform === 'macOS'
        ? 'CoreAudio Process Tap'
        : platform === 'Windows'
          ? 'WASAPI Session2'
          : 'PipeWire Boost';
    const maxUq = formatHex16(VirtualDeckSim.floatToUq115(this.state.maxVolume));
    this.pushPacket(
      'host-to-deck',
      'SERVER_HELLO',
      '0x02',
      `${platform} (${backend}) maxVol=${Math.round(this.state.maxVolume * 100)}% (${maxUq})`,
      26,
      false,
    );
    this.notify();
  }

  private performResync(): void {
    if (this.state.linkState === 'SUSPENDED') {
      this.state.linkState = 'READY';
      this.state.displaySleeping = false;
    }
    this.pushPacket(
      'deck-to-host',
      'REQUEST_SNAPSHOT',
      '0x15',
      'full state resync requested',
      10,
      false,
    );
    if (this.state.linkState !== 'BOOTLOADER') {
      this.state.linkState = 'READY';
      this.pushPacket(
        'host-to-deck',
        'SNAPSHOT_START',
        '0x10',
        `devices=${this.state.devices.length} sessions=${this.state.sessions.length}`,
        16,
        false,
      );
      this.pushPacket('host-to-deck', 'SNAPSHOT_END', '0x14', 'resync complete', 12, false);
    }
  }

  triggerBootloaderAction(action: BootloaderAction): void {
    switch (action) {
      case 'enter-bl': {
        this.bootUploadAutoActive = false;
        this.state.displaySleeping = false;
        this.state.bootloaderState = 'BOOTLOADER_READY';
        this.state.linkState = 'BOOTLOADER';
        this.state.bootloaderProgress = 0;
        this.state.bootloaderMessage =
          '1200-baud touch: VXD- -> VXB- (Embr BL ready, Ed25519 key pinned)';
        this.pushPacket('host-to-deck', 'USB_1200_TOUCH', '0xF0', 'DTR/RTS 1200bps -> VXB-', 8, false);
        this.pushPacket(
          'deck-to-host',
          'EMBR_BL_READY',
          '0xF1',
          `VXB- ${BOARD_META[this.state.activeBoard].hexId} slotB=ready`,
          18,
          false,
        );
        break;
      }

      case 'upload-good': {
        this.bootUploadAutoActive = true;
        this.state.displaySleeping = false;
        this.state.bootloaderState = 'ERASING';
        this.state.linkState = 'BOOTLOADER';
        this.state.bootloaderProgress = 4;
        this.state.bootloaderMessage = 'Erasing flash sectors (slot B) before signed upload...';
        this.pushPacket('host-to-deck', 'EMBR_ERASE_SLOT', '0xF2', 'erase app slot B (128KB)', 14, false);
        break;
      }

      case 'upload-forged': {
        this.bootUploadAutoActive = false;
        this.state.displaySleeping = false;
        this.state.bootloaderState = 'SIGNATURE_REJECTED';
        this.state.linkState = 'BOOTLOADER';
        this.state.bootloaderProgress = 100;
        this.state.bootloaderMessage =
          'Ed25519 signature invalid! Forged image rejected; slot A preserved.';
        this.pushPacket(
          'deck-to-host',
          'EMBR_VERIFY_FAIL',
          '0xFE',
          'ERR_BAD_ED25519_SIG staying in VXB-',
          16,
          false,
        );
        break;
      }

      case 'power-cut': {
        this.bootUploadAutoActive = false;
        this.state.displaySleeping = false;
        this.state.bootloaderState = 'BOOTLOADER_READY';
        this.state.linkState = 'BOOTLOADER';
        this.state.bootloaderProgress = 42;
        this.state.bootloaderMessage =
          'Power cut @ 42% upload! Incomplete image detected — safe resume in VXB-.';
        this.pushPacket(
          'deck-to-host',
          'EMBR_POWER_LOSS',
          '0xFC',
          'brownout @ 42% -> CRC incomplete, VXB- intact',
          18,
          false,
        );
        break;
      }

      case 'crash-rollback': {
        this.bootUploadAutoActive = false;
        this.state.displaySleeping = false;
        this.state.bootloaderState = 'ROLLBACK_RECOVERY';
        this.state.linkState = 'BOOTLOADER';
        this.state.bootloaderProgress = 100;
        this.state.bootloaderMessage =
          'Trial app failed 3x watchdog boots -> Rolled back to confirmed slot A.';
        this.pushPacket(
          'deck-to-host',
          'EMBR_ROLLBACK',
          '0xFD',
          'trial_boot_fail=3 -> restored slot A',
          18,
          false,
        );
        break;
      }

      case 'confirm-trial': {
        this.bootUploadAutoActive = false;
        this.state.displaySleeping = false;
        this.state.bootloaderState = 'APP_CONFIRMED';
        this.state.linkState = 'READY';
        this.state.bootloaderProgress = 100;
        this.state.bootloaderMessage = 'Trial confirmed via embr_confirm_app() — VXD- link READY';
        this.pushPacket(
          'deck-to-host',
          'EMBR_CONFIRM_OK',
          '0xF6',
          'slot committed -> VXB- -> VXD- READY',
          16,
          false,
        );
        this.pushPacket('host-to-deck', 'SERVER_HELLO', '0x02', 're-attached VXD- link READY', 20, false);
        break;
      }

      case 'usb-suspend': {
        this.bootUploadAutoActive = false;
        if (this.state.linkState === 'SUSPENDED') {
          this.state.linkState =
            this.state.bootloaderState === 'APP_CONFIRMED' ? 'READY' : 'BOOTLOADER';
          this.state.displaySleeping = false;
          this.pushPacket('host-to-deck', 'USB_RESUME', '0x0A', 'host wake -> link restored', 10, false);
        } else {
          this.state.linkState = 'SUSPENDED';
          this.state.displaySleeping = true;
          this.pushPacket(
            'host-to-deck',
            'USB_SUSPEND',
            '0x09',
            'USB bus suspend -> TFT sleep',
            10,
            false,
          );
        }
        break;
      }

      case 'resync': {
        this.performResync();
        break;
      }
    }

    this.notify();
  }

  private advanceBootloaderProgress(dt: number): void {
    if (!this.bootUploadAutoActive) return;

    const current: BootloaderState = this.state.bootloaderState;
    if (current === 'ERASING') {
      this.state.bootloaderProgress = Math.min(24, this.state.bootloaderProgress + dt * 22);
      if (this.state.bootloaderProgress >= 24) {
        this.state.bootloaderState = 'UPLOADING';
        this.state.bootloaderMessage = 'Streaming signed firmware chunks over COBS/VXB-...';
        this.pushPacket('host-to-deck', 'EMBR_CHUNK_TX', '0xF3', 'streaming 128KB signed image', 64, false);
      }
    } else if (current === 'UPLOADING') {
      this.state.bootloaderProgress = Math.min(76, this.state.bootloaderProgress + dt * 26);
      if (this.state.bootloaderProgress >= 76) {
        this.state.bootloaderState = 'VERIFYING_ED25519';
        this.state.bootloaderMessage = 'Verifying SHA-512 & Ed25519 signature over app image...';
        this.pushPacket('deck-to-host', 'EMBR_VERIFY_SIG', '0xF4', 'checking Ed25519 trailer', 18, false);
      }
    } else if (current === 'VERIFYING_ED25519') {
      this.state.bootloaderProgress = Math.min(92, this.state.bootloaderProgress + dt * 18);
      if (this.state.bootloaderProgress >= 92) {
        this.state.bootloaderState = 'TRIAL_10S';
        this.state.linkState = 'SYNCING';
        this.state.bootloaderMessage =
          'Ed25519 OK! Booting 10s trial window (confirm or watchdog rollback)...';
        this.pushPacket('deck-to-host', 'EMBR_TRIAL_BOOT', '0xF5', '10s trial timer armed', 16, false);
      }
    } else if (current === 'TRIAL_10S') {
      this.state.bootloaderProgress = Math.min(100, this.state.bootloaderProgress + dt * 2.4);
      if (this.state.bootloaderProgress >= 100) {
        this.bootUploadAutoActive = false;
        this.state.bootloaderState = 'APP_CONFIRMED';
        this.state.linkState = 'READY';
        this.state.bootloaderMessage = 'Trial confirmed via embr_confirm_app() — VXD- link READY';
        this.pushPacket(
          'deck-to-host',
          'EMBR_CONFIRM_OK',
          '0xF6',
          'trial passed -> app slot permanent',
          16,
          false,
        );
      }
    }
  }

  private computeProceduralRawPeak(category: AudioSessionState['appCategory'], t: number): number {
    switch (category) {
      case 'music': {
        const beat = Math.pow(Math.max(0, Math.sin(t * Math.PI * 2.0)), 3);
        const swell = 0.5 + 0.5 * Math.sin(t * 0.85);
        return clamp(0.32 + 0.34 * beat + 0.22 * swell, 0, 0.96);
      }
      case 'browser': {
        const arp = 0.5 + 0.5 * Math.sin(t * 7.5) * Math.cos(t * 2.1);
        const shimmer = 0.5 + 0.5 * Math.sin(t * 1.4 + 1.2);
        return clamp(0.24 + 0.36 * arp + 0.18 * shimmer, 0, 0.9);
      }
      case 'call': {
        // Conversational cadence: active talking window followed by brief listening pause
        const phrase = Math.sin(t * 1.15);
        if (phrase < -0.22) {
          return 0.04;
        }
        const syllable = 0.5 + 0.5 * Math.sin(t * 11.4 + Math.sin(t * 3.1));
        return clamp(0.26 + 0.54 * syllable * Math.max(0.2, phrase + 0.3), 0, 0.95);
      }
      case 'game': {
        const pulse = Math.abs(Math.sin(t * 9.2));
        const burst = Math.sin(t * 2.7) > 0.72 ? 0.34 : 0;
        return clamp(0.2 + 0.42 * pulse + burst, 0, 0.98);
      }
      case 'system': {
        // Quiet baseline with crisp periodic notification chime every 4.5s
        const cycle = t % 4.5;
        if (cycle < 0.75) {
          return clamp(0.86 * Math.exp(-cycle * 4.2), 0, 0.92);
        }
        return 0.015;
      }
    }
  }

  private updatePeakHold(id: string, currentPeak: number, currentHold: number, dt: number): number {
    let timer = this.peakHoldTimers.get(id) ?? 0;
    if (currentPeak >= currentHold) {
      this.peakHoldTimers.set(id, PEAK_HOLD_DWELL_SEC);
      return currentPeak;
    }
    if (timer > 0) {
      timer = Math.max(0, timer - dt);
      this.peakHoldTimers.set(id, timer);
      return currentHold;
    }
    return Math.max(currentPeak, currentHold - dt * PEAK_HOLD_DECAY_PER_SEC);
  }

  tick(dtSeconds: number, livePeaks?: Record<string, number>): void {
    const dt = clamp(dtSeconds, 0, 0.25);
    if (dt <= 0) return;

    this.elapsedSec += dt;
    this.advanceBootloaderProgress(dt);

    const hasLive = Boolean(livePeaks && this.state.audioRunning);

    for (const sess of this.state.sessions) {
      const procedural = this.computeProceduralRawPeak(sess.appCategory, this.elapsedSec);
      const raw =
        hasLive && livePeaks && typeof livePeaks[sess.id] === 'number'
          ? clamp(livePeaks[sess.id] * 0.85 + procedural * 0.15, 0, 1)
          : procedural;

      const gainFactor = sess.muted ? 0 : Math.min(1, sess.volume);
      const targetPeak = clamp(raw * gainFactor, 0, 1);

      const smoothing = targetPeak > sess.peak ? Math.min(1, dt * 18) : Math.min(1, dt * 9);
      sess.peak = clamp(sess.peak + (targetPeak - sess.peak) * smoothing, 0, 1);
      sess.peakHold = this.updatePeakHold(sess.id, sess.peak, sess.peakHold, dt);
    }

    for (const dev of this.state.devices) {
      let maxSessionPeak = 0;
      for (const sess of this.state.sessions) {
        if (sess.deviceId === dev.id && sess.peak > maxSessionPeak) {
          maxSessionPeak = sess.peak;
        }
      }
      const devGain = dev.muted ? 0 : Math.min(1, dev.volume);
      const targetDevPeak = clamp(maxSessionPeak * devGain, 0, 1);
      const smoothing = targetDevPeak > dev.peak ? Math.min(1, dt * 18) : Math.min(1, dt * 10);
      dev.peak = clamp(dev.peak + (targetDevPeak - dev.peak) * smoothing, 0, 1);
      dev.peakHold = this.updatePeakHold(dev.id, dev.peak, dev.peakHold, dt);
    }

    // Update DMA strip diff savings telemetry based on active screen
    const baseSavings = this.state.displaySleeping
      ? 100
      : this.state.screenMode === 'SETTINGS'
        ? 91.2
        : this.state.screenMode === 'DIAGNOSTICS'
          ? 85.4
          : this.state.screenMode === 'FADER_BANK'
            ? 74.6
            : this.state.screenMode === 'FOCUS_VU'
              ? 78.2
              : 80.8;
    const jitter = this.state.displaySleeping ? 0 : Math.sin(this.elapsedSec * 2.3) * 1.4;
    this.state.stripDiffSavingsPct = Math.round(clamp(baseSavings + jitter, 0, 100) * 10) / 10;

    // Periodically emit PEAK_BATCH (0x28) when peak streaming is enabled and link is READY
    if (this.state.peakRateMs > 0 && this.state.linkState === 'READY') {
      this.peakPacketAccumMs += dt * 1000;
      const emitIntervalMs =
        this.state.peakRateMs <= 20 ? 450 : this.state.peakRateMs <= 50 ? 850 : 1400;
      if (this.peakPacketAccumMs >= emitIntervalMs) {
        this.peakPacketAccumMs = 0;
        const defaultDev = this.state.devices.find((d) => d.isDefault) ?? this.state.devices[0];
        const peakPct = Math.round((defaultDev?.peak ?? 0) * 100);
        const hz = Math.round(1000 / this.state.peakRateMs);
        this.pushPacket(
          'host-to-deck',
          'PEAK_BATCH',
          '0x28',
          `6ch @ ${this.state.peakRateMs}ms (${hz}Hz) master=${peakPct}%`,
          28,
          false,
        );
      }
    }

    this.notify();
  }
}
