import type { VirtualDeckSnapshot } from '../types';

interface SessionChannel {
  id: string;
  baseLevel: number;
  inputGain: GainNode;
  sessionGain: GainNode;
  analyser: AnalyserNode;
  buffer: Float32Array<ArrayBuffer>;
  currentGain: number;
  muted: boolean;
}

const SESSION_BASE_LEVELS: Record<string, number> = {
  'sess-music': 0.36,
  'sess-browser': 0.22,
  'sess-call': 0.2,
  'sess-game': 0.18,
  'sess-system': 0.3,
};

// Warm Lo-Fi Rhodes chord frequencies: Fmaj7 -> Em7 -> Dm7 -> Cmaj7
const RHODES_CHORDS: readonly (readonly number[])[] = [
  [174.61, 220.0, 261.63, 329.63],
  [164.81, 196.0, 246.94, 293.66],
  [146.83, 174.61, 220.0, 261.63],
  [130.81, 164.81, 196.0, 246.94],
];
const RHODES_BASS: readonly number[] = [87.31, 82.41, 73.42, 65.41];

// Gentle airy synthwave pentatonic arpeggio
const SYNTHWAVE_NOTES: readonly number[] = [
  261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 440.0, 392.0,
];

// Soft retro chiptune 8th-note melody motif
const CHIPTUNE_NOTES: readonly (number | null)[] = [
  523.25, 659.25, 783.99, null, 659.25, 587.33, 523.25, 392.0,
  440.0, 523.25, 659.25, null, 587.33, 493.88, 523.25, null,
];

function getAudioContextCtor(): typeof AudioContext | null {
  if (typeof globalThis === 'undefined') return null;
  const g = globalThis as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return g.AudioContext ?? g.webkitAudioContext ?? null;
}

export class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private channels = new Map<string, SessionChannel>();
  private stepTimer: ReturnType<typeof setInterval> | null = null;
  private running = false;
  private stepIndex = 0;
  private lastSnapshot: VirtualDeckSnapshot | null = null;

  isRunning(): boolean {
    return this.running;
  }

  async start(): Promise<void> {
    const AudioCtx = getAudioContextCtor();
    if (!AudioCtx) {
      this.running = false;
      return;
    }

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 4;
      this.compressor.attack.value = 0.01;
      this.compressor.release.value = 0.18;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0001;
      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);

      for (const [id, baseLevel] of Object.entries(SESSION_BASE_LEVELS)) {
        const inputGain = this.ctx.createGain();
        inputGain.gain.value = 1;

        const sessionGain = this.ctx.createGain();
        sessionGain.gain.value = baseLevel * 0.65;

        const analyser = this.ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.55;

        inputGain.connect(sessionGain);
        sessionGain.connect(analyser);
        analyser.connect(this.masterGain);

        this.channels.set(id, {
          id,
          baseLevel,
          inputGain,
          sessionGain,
          analyser,
          buffer: new Float32Array(new ArrayBuffer(analyser.fftSize * 4)),
          currentGain: baseLevel * 0.65,
          muted: false,
        });
      }
    }

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }

    this.running = true;

    if (this.lastSnapshot) {
      this.syncFromSnapshot(this.lastSnapshot);
    } else if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(0.35, this.ctx.currentTime, 0.05);
    }

    if (!this.stepTimer) {
      this.stepIndex = 0;
      this.triggerStep();
      this.stepTimer = setInterval(() => {
        this.triggerStep();
      }, 125);
    }
  }

  stop(): void {
    this.running = false;
    if (this.stepTimer !== null) {
      clearInterval(this.stepTimer);
      this.stepTimer = null;
    }
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.0001, now, 0.04);
      if (this.ctx.state === 'running') {
        void this.ctx.suspend();
      }
    }
  }

  syncFromSnapshot(snap: VirtualDeckSnapshot): void {
    this.lastSnapshot = snap;
    if (!this.ctx || !this.masterGain || !this.running) return;

    const now = this.ctx.currentTime;
    const defaultDev = snap.devices.find((d) => d.isDefault) ?? snap.devices[0];
    if (defaultDev) {
      const masterTarget = defaultDev.muted ? 0 : Math.min(1.5, defaultDev.volume) * 0.45;
      this.masterGain.gain.setTargetAtTime(masterTarget, now, 0.04);
    }

    for (const sess of snap.sessions) {
      const ch = this.channels.get(sess.id);
      if (!ch) continue;
      ch.muted = sess.muted;
      const target = sess.muted ? 0 : Math.min(1.5, sess.volume) * ch.baseLevel;
      ch.currentGain = target;
      ch.sessionGain.gain.setTargetAtTime(target, now, 0.04);
    }
  }

  samplePeaks(): Record<string, number> {
    const peaks: Record<string, number> = {};
    if (!this.ctx || !this.running) return peaks;

    for (const [id, ch] of this.channels.entries()) {
      if (ch.muted || ch.currentGain < 0.001) {
        peaks[id] = 0;
        continue;
      }
      ch.analyser.getFloatTimeDomainData(ch.buffer);
      let sumSq = 0;
      let maxAbs = 0;
      for (let i = 0; i < ch.buffer.length; i++) {
        const v = Math.abs(ch.buffer[i]);
        sumSq += v * v;
        if (v > maxAbs) maxAbs = v;
      }
      const rms = Math.sqrt(sumSq / ch.buffer.length);
      // Normalize out sessionGain so VirtualDeckSim applies its volume scaling cleanly without squaring
      const rawEnergy = (rms * 0.65 + maxAbs * 0.35) / Math.max(0.03, ch.currentGain);
      peaks[id] = Math.max(0, Math.min(1, rawEnergy * 2.1));
    }

    return peaks;
  }

  playUiClick(kind: 'encoder' | 'button' | 'alert' | 'chime'): void {
    if (!this.ctx || !this.running || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.connect(gain);
    gain.connect(this.ctx.destination);

    if (kind === 'encoder') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1850, now);
      osc.frequency.exponentialRampToValueAtTime(680, now + 0.014);
      gain.gain.setValueAtTime(0.045, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.016);
      osc.start(now);
      osc.stop(now + 0.02);
    } else if (kind === 'button') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(150, now + 0.03);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
      osc.start(now);
      osc.stop(now + 0.04);
    } else if (kind === 'alert') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.setValueAtTime(420, now + 0.08);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
      osc.start(now);
      osc.stop(now + 0.21);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.setValueAtTime(880.0, now + 0.07);
      gain.gain.setValueAtTime(0.055, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      osc.start(now);
      osc.stop(now + 0.26);
    }
  }

  private triggerStep(): void {
    if (!this.ctx || !this.running || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + 0.015;
    const step = this.stepIndex++;

    // 1. Spotify — Lo-Fi Rhodes chord every 16 steps (2.0s) + gentle sub pulse every 4 steps (0.5s)
    const musicCh = this.channels.get('sess-music');
    if (musicCh) {
      const chordIdx = Math.floor(step / 16) % RHODES_CHORDS.length;
      if (step % 16 === 0) {
        this.scheduleRhodesChord(musicCh.inputGain, RHODES_CHORDS[chordIdx], now, 1.9);
      }
      if (step % 4 === 0) {
        this.scheduleSubPulse(musicCh.inputGain, RHODES_BASS[chordIdx], now);
      }
    }

    // 2. Safari — Airy synthwave pentatonic pluck every 2 steps (8th notes)
    const browserCh = this.channels.get('sess-browser');
    if (browserCh && step % 2 === 0) {
      const noteIdx = (step / 2) % SYNTHWAVE_NOTES.length;
      this.scheduleSynthwavePluck(browserCh.inputGain, SYNTHWAVE_NOTES[noteIdx], now);
    }

    // 3. Meet — Conversational warm dual-formant cadence with natural pauses
    const callCh = this.channels.get('sess-call');
    if (callCh) {
      const phrasePos = step % 24;
      if (phrasePos < 15 && phrasePos % 2 === 0) {
        const pitch = 142 + ((step * 17) % 36);
        this.scheduleVoiceSyllable(callCh.inputGain, pitch, now);
      }
    }

    // 4. Retro Synth Quest — Soft playful chiptune melody on 8th notes
    const gameCh = this.channels.get('sess-game');
    if (gameCh && step % 2 === 0) {
      const note = CHIPTUNE_NOTES[(step / 2) % CHIPTUNE_NOTES.length];
      if (note !== null) {
        this.scheduleChiptuneNote(gameCh.inputGain, note, now);
      }
    }

    // 5. System Sounds — Crisp glassy macOS two-tone chime every 36 steps (~4.5s)
    const sysCh = this.channels.get('sess-system');
    if (sysCh && step % 36 === 4) {
      this.scheduleSystemChime(sysCh.inputGain, now);
    }
  }

  private scheduleRhodesChord(
    dest: AudioNode,
    freqs: readonly number[],
    start: number,
    duration: number,
  ): void {
    if (!this.ctx) return;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1150, start);
    filter.Q.value = 0.7;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(0.24, start + 0.05);
    env.gain.exponentialRampToValueAtTime(0.09, start + duration * 0.6);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    filter.connect(env);
    env.connect(dest);

    for (let i = 0; i < freqs.length; i++) {
      const osc = this.ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freqs[i], start);
      osc.connect(filter);
      osc.start(start);
      osc.stop(start + duration + 0.03);
    }
  }

  private scheduleSubPulse(dest: AudioNode, freq: number, start: number): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(0.26, start + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, start + 0.34);

    osc.connect(env);
    env.connect(dest);
    osc.start(start);
    osc.stop(start + 0.37);
  }

  private scheduleSynthwavePluck(dest: AudioNode, freq: number, start: number): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, start);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1600, start);
    filter.frequency.exponentialRampToValueAtTime(420, start + 0.22);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(0.18, start + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, start + 0.24);

    osc.connect(filter);
    filter.connect(env);
    env.connect(dest);
    osc.start(start);
    osc.stop(start + 0.26);
  }

  private scheduleVoiceSyllable(dest: AudioNode, fundamental: number, start: number): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(fundamental, start);
    osc.frequency.linearRampToValueAtTime(fundamental * 0.94, start + 0.16);

    const f1 = this.ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.setValueAtTime(520 + (fundamental % 120), start);
    f1.Q.value = 3.5;

    const f2 = this.ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.frequency.setValueAtTime(1450 + (fundamental % 240), start);
    f2.Q.value = 4.5;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(0.26, start + 0.03);
    env.gain.exponentialRampToValueAtTime(0.0001, start + 0.19);

    osc.connect(f1);
    osc.connect(f2);
    f1.connect(env);
    f2.connect(env);
    env.connect(dest);

    osc.start(start);
    osc.stop(start + 0.22);
  }

  private scheduleChiptuneNote(dest: AudioNode, freq: number, start: number): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, start);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1750, start);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(0.14, start + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, start + 0.16);

    osc.connect(filter);
    filter.connect(env);
    env.connect(dest);
    osc.start(start);
    osc.stop(start + 0.18);
  }

  private scheduleSystemChime(dest: AudioNode, start: number): void {
    if (!this.ctx) return;
    const tones = [
      { freq: 880, offset: 0, dur: 0.42 },
      { freq: 1318.51, offset: 0.11, dur: 0.56 },
    ];
    for (const tone of tones) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(tone.freq, start + tone.offset);

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0001, start + tone.offset);
      env.gain.linearRampToValueAtTime(0.24, start + tone.offset + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0001, start + tone.offset + tone.dur);

      osc.connect(env);
      env.connect(dest);
      osc.start(start + tone.offset);
      osc.stop(start + tone.offset + tone.dur + 0.03);
    }
  }
}
