import { describe, expect, it } from 'vitest';
import { StudioAudioEngine } from '../src/sim/audioEngine';
import { VirtualDeckSim } from '../src/sim/virtualDeck';
import type { BoardId, FirmwareScreenMode } from '../src/types';

describe('VirtualDeckSim', () => {
  it('converts between float and UQ1.15 accurately across 0.0..1.5', () => {
    expect(VirtualDeckSim.floatToUq115(0.0)).toBe(0x0000);
    expect(VirtualDeckSim.floatToUq115(0.5)).toBe(0x4000);
    expect(VirtualDeckSim.floatToUq115(1.0)).toBe(0x8000);
    expect(VirtualDeckSim.floatToUq115(1.5)).toBe(0xc000);

    // Clamping outside valid range
    expect(VirtualDeckSim.floatToUq115(-0.25)).toBe(0x0000);
    expect(VirtualDeckSim.floatToUq115(2.0)).toBe(0xc000);

    expect(VirtualDeckSim.uq115ToFloat(0x0000)).toBeCloseTo(0.0, 5);
    expect(VirtualDeckSim.uq115ToFloat(0x4000)).toBeCloseTo(0.5, 5);
    expect(VirtualDeckSim.uq115ToFloat(0x8000)).toBeCloseTo(1.0, 5);
    expect(VirtualDeckSim.uq115ToFloat(0xc000)).toBeCloseTo(1.5, 5);
  });

  it('cycles through all 5 firmware screens on K1 short press and wraps to MIXER_LIST', () => {
    const sim = new VirtualDeckSim();
    const expected: FirmwareScreenMode[] = [
      'MIXER_LIST',
      'FOCUS_VU',
      'FADER_BANK',
      'SETTINGS',
      'DIAGNOSTICS',
      'MIXER_LIST',
    ];

    expect(sim.getSnapshot().screenMode).toBe(expected[0]);
    for (let i = 1; i < expected.length; i++) {
      sim.pressK1Short();
      expect(sim.getSnapshot().screenMode).toBe(expected[i]);
    }
  });

  it('toggles display sleep on K1 long press and wakes when turning K2', () => {
    const sim = new VirtualDeckSim();
    expect(sim.getSnapshot().displaySleeping).toBe(false);

    sim.pressK1Long();
    expect(sim.getSnapshot().displaySleeping).toBe(true);

    sim.turnK2(1);
    expect(sim.getSnapshot().displaySleeping).toBe(false);

    sim.pressK1Long();
    expect(sim.getSnapshot().displaySleeping).toBe(true);
    sim.pressK1Long();
    expect(sim.getSnapshot().displaySleeping).toBe(false);
  });

  it('adjusts device and session volume by volumeStepPct on K2 turn and emits wire packets + ACK', () => {
    const sim = new VirtualDeckSim();
    const initial = sim.getSnapshot();
    const step = initial.volumeStepPct / 100;

    // Index 0 is default output device (dev-mac-speakers)
    const beforeDevVol = initial.devices[0].volume;
    sim.turnK2(1);
    const afterDev = sim.getSnapshot();
    expect(afterDev.devices[0].volume).toBeCloseTo(beforeDevVol + step, 4);

    const lastTwoDev = afterDev.recentPackets.slice(-2);
    expect(lastTwoDev[0].direction).toBe('deck-to-host');
    expect(lastTwoDev[0].msgType).toBe('SET_DEVICE_VOLUME');
    expect(lastTwoDev[0].msgHex).toBe('0x30');
    expect(lastTwoDev[1].direction).toBe('host-to-deck');
    expect(lastTwoDev[1].msgType).toBe('ACK');
    expect(lastTwoDev[1].msgHex).toBe('0x08');

    // Move K1 to index 2 (first session: sess-music)
    sim.turnK1(2);
    const beforeSessVol = sim.getSnapshot().sessions[0].volume;
    sim.turnK2(-2);
    const afterSess = sim.getSnapshot();
    expect(afterSess.sessions[0].volume).toBeCloseTo(beforeSessVol - 2 * step, 4);

    const lastTwoSess = afterSess.recentPackets.slice(-2);
    expect(lastTwoSess[0].direction).toBe('deck-to-host');
    expect(lastTwoSess[0].msgType).toBe('SET_SESSION_VOLUME');
    expect(lastTwoSess[0].msgHex).toBe('0x32');
    expect(lastTwoSess[1].msgType).toBe('ACK');
  });

  it('toggles mute on K2 short press and emits SET_DEVICE_MUTE / SET_SESSION_MUTE packets', () => {
    const sim = new VirtualDeckSim();
    expect(sim.getSnapshot().devices[0].muted).toBe(false);

    sim.pressK2Short();
    const afterDevMute = sim.getSnapshot();
    expect(afterDevMute.devices[0].muted).toBe(true);
    expect(afterDevMute.recentPackets.slice(-2)[0].msgType).toBe('SET_DEVICE_MUTE');
    expect(afterDevMute.recentPackets.slice(-2)[0].msgHex).toBe('0x31');

    // Select first session and toggle mute
    sim.turnK1(2);
    sim.pressK2Short();
    const afterSessMute = sim.getSnapshot();
    expect(afterSessMute.sessions[0].muted).toBe(true);
    expect(afterSessMute.recentPackets.slice(-2)[0].msgType).toBe('SET_SESSION_MUTE');
    expect(afterSessMute.recentPackets.slice(-2)[0].msgHex).toBe('0x33');
  });

  it('raises maxVolume to 1.5 on Linux and clamps boosted volumes back to 1.0 on macOS', () => {
    const sim = new VirtualDeckSim();
    sim.setHostPlatform('Linux');
    expect(sim.getSnapshot().maxVolume).toBe(1.5);
    expect(sim.getSnapshot().recentPackets.at(-1)?.msgType).toBe('SERVER_HELLO');

    sim.setDeviceVolume('dev-mac-speakers', 1.4, 'mac');
    sim.setSessionVolume('sess-music', 1.35, 'web');
    const boosted = sim.getSnapshot();
    expect(boosted.devices[0].volume).toBeCloseTo(1.4, 4);
    expect(boosted.sessions[0].volume).toBeCloseTo(1.35, 4);
    expect(boosted.recentPackets.some((p) => p.encrypted && p.direction === 'web-to-host')).toBe(
      true,
    );

    sim.setHostPlatform('macOS');
    const clamped = sim.getSnapshot();
    expect(clamped.maxVolume).toBe(1.0);
    expect(clamped.devices[0].volume).toBe(1.0);
    expect(clamped.sessions[0].volume).toBe(1.0);
  });

  it('updates activeBoard and emits CLIENT_INFO for every supported board', () => {
    const sim = new VirtualDeckSim();
    const boards: BoardId[] = [
      'stm32f411ce_blackpill',
      'stm32g474ce_weact',
      'rp2350_pico2_arm',
      'rp2350_pico2_riscv',
      'esp32p4_pico',
      'esp32s3_feather',
    ];

    for (const board of boards) {
      sim.selectBoard(board);
      const snap = sim.getSnapshot();
      expect(snap.activeBoard).toBe(board);
      const last = snap.recentPackets.at(-1);
      expect(last?.msgType).toBe('CLIENT_INFO');
      expect(last?.msgHex).toBe('0x0F');
    }
  });

  it('transitions bootloaderState and linkState accurately across bootloader actions', () => {
    const sim = new VirtualDeckSim();

    sim.triggerBootloaderAction('enter-bl');
    expect(sim.getSnapshot().bootloaderState).toBe('BOOTLOADER_READY');
    expect(sim.getSnapshot().linkState).toBe('BOOTLOADER');

    sim.triggerBootloaderAction('upload-forged');
    expect(sim.getSnapshot().bootloaderState).toBe('SIGNATURE_REJECTED');
    expect(sim.getSnapshot().linkState).toBe('BOOTLOADER');

    sim.triggerBootloaderAction('crash-rollback');
    expect(sim.getSnapshot().bootloaderState).toBe('ROLLBACK_RECOVERY');
    expect(sim.getSnapshot().linkState).toBe('BOOTLOADER');

    sim.triggerBootloaderAction('confirm-trial');
    expect(sim.getSnapshot().bootloaderState).toBe('APP_CONFIRMED');
    expect(sim.getSnapshot().linkState).toBe('READY');

    // Verify automated upload progression through tick()
    sim.triggerBootloaderAction('upload-good');
    expect(sim.getSnapshot().bootloaderState).toBe('ERASING');
    for (let i = 0; i < 60; i++) {
      sim.tick(0.2);
    }
    expect(sim.getSnapshot().bootloaderState).toBe('APP_CONFIRMED');
    expect(sim.getSnapshot().linkState).toBe('READY');
  });

  it('keeps StudioAudioEngine safe in headless Node/Vitest environments', async () => {
    const engine = new StudioAudioEngine();
    const sim = new VirtualDeckSim();
    await engine.start();
    engine.syncFromSnapshot(sim.getSnapshot());
    expect(engine.samplePeaks()).toEqual({});
    engine.playUiClick('encoder');
    engine.stop();
    expect(engine.isRunning()).toBe(false);
  });
});
