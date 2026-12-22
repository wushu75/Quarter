import type { Sfx } from '../engine/types';

/** Every sound is generated on the fly; there are no audio files. */
class Synth {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private muted = false;
  private readonly lastPlayed = new Map<Sfx, number>();

  /** Browsers only start audio inside a user gesture, so call this from taps. */
  unlock(): void {
    if (!this.ctx) {
      if (typeof AudioContext === 'undefined') return;
      const ctx = new AudioContext({ latencyHint: 'interactive' });
      const limiter = ctx.createDynamicsCompressor();
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(limiter).connect(ctx.destination);
      this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.ctx = ctx;
    }
    // Covers 'suspended' and the 'interrupted' state iOS uses after a call.
    if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => undefined);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : 0.5, this.ctx.currentTime, 0.005);
  }

  private tone(type: OscillatorType, from: number, to: number, at: number, len: number, gain: number): void {
    const { ctx, master } = this;
    if (!ctx || !master) return;
    const t = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(gain, t + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, t + len);
    osc.connect(env).connect(master);
    osc.start(t);
    osc.stop(t + len + 0.02);
  }

  private hiss(kind: BiquadFilterType, from: number, to: number, at: number, len: number, gain: number, q = 1): void {
    const { ctx, master, noise } = this;
    if (!ctx || !master || !noise) return;
    const t = ctx.currentTime + at;
    const src = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();
    src.buffer = noise;
    src.loop = true;
    filter.type = kind;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + len);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.02, len / 4));
    env.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(filter).connect(env).connect(master);
    src.start(t, Math.random() * 0.5);
    src.stop(t + len + 0.02);
  }

  private notes(type: OscillatorType, freqs: readonly number[], gap: number, len: number, gain: number): void {
    freqs.forEach((f, i) => this.tone(type, f, f, i * gap, len, gain));
  }

  play(name: Sfx): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    // Repeats of one sound within 40 ms only add clipping.
    const now = this.ctx.currentTime;
    if (now - (this.lastPlayed.get(name) ?? -1) < 0.04) return;
    this.lastPlayed.set(name, now);
    this.recipes[name]();
  }

  private readonly recipes: Record<Sfx, () => void> = {
    coin: () => {
      this.tone('square', 988, 988, 0, 0.08, 0.22);
      this.tone('square', 1319, 1319, 0.08, 0.42, 0.22);
      this.hiss('bandpass', 5200, 3400, 0.02, 0.09, 0.22, 6);
      this.tone('triangle', 2640, 2600, 0.3, 0.12, 0.12);
      this.tone('triangle', 2100, 2050, 0.42, 0.1, 0.1);
    },
    go: () => this.notes('square', [523, 784], 0.07, 0.12, 0.14),
    carve: () => this.hiss('bandpass', 1500, 3600, 0, 0.16, 0.13, 0.8),
    jump: () => this.tone('square', 260, 620, 0, 0.16, 0.12),
    gate: () => this.notes('square', [784, 1175], 0.05, 0.09, 0.14),
    crash: () => {
      this.hiss('lowpass', 3800, 180, 0, 0.45, 0.9);
      this.tone('square', 170, 40, 0, 0.3, 0.35);
      for (let i = 0; i < 4; i++) this.hiss('highpass', 2500, 1500, 0.05 + i * 0.055, 0.03, 0.4);
    },
    roar: () => {
      this.tone('sawtooth', 130, 52, 0, 0.85, 0.42);
      this.tone('sawtooth', 97, 44, 0.03, 0.85, 0.36);
      this.tone('square', 61, 38, 0, 0.8, 0.25);
      this.hiss('bandpass', 700, 220, 0, 0.8, 0.5, 1.5);
    },
    chomp: () => {
      for (let i = 0; i < 3; i++) {
        this.hiss('lowpass', 1500, 300, i * 0.14, 0.08, 0.7);
        this.tone('square', 190 - i * 30, 70, i * 0.14, 0.09, 0.3);
      }
    },
    zip: () => {
      this.tone('sawtooth', 240, 1300, 0, 0.18, 0.13);
      this.hiss('bandpass', 900, 4200, 0, 0.16, 0.1, 3);
    },
    flip: () => this.tone('square', 900, 700, 0, 0.035, 0.12),
    capture: () => this.notes('square', [523, 659, 784, 1047], 0.055, 0.12, 0.15),
    wallHit: () => {
      this.tone('sawtooth', 420, 60, 0, 0.35, 0.3);
      this.hiss('highpass', 1800, 900, 0, 0.18, 0.35);
    },
    flipper: () => {
      this.hiss('bandpass', 1900, 900, 0, 0.035, 0.6, 2);
      this.tone('square', 150, 90, 0, 0.04, 0.2);
    },
    bumper: () => {
      this.tone('triangle', 1240, 1180, 0, 0.2, 0.34);
      this.tone('square', 620, 590, 0, 0.07, 0.12);
    },
    sling: () => this.tone('square', 330, 760, 0, 0.07, 0.17),
    target: () => {
      this.tone('square', 880, 440, 0, 0.09, 0.18);
      this.hiss('bandpass', 2400, 1200, 0, 0.04, 0.35, 2);
    },
    bank: () => this.notes('square', [659, 784, 988, 1319, 1568], 0.06, 0.14, 0.15),
    lane: () => this.notes('triangle', [1047, 1568], 0.06, 0.14, 0.28),
    launch: () => {
      this.hiss('lowpass', 500, 2600, 0, 0.18, 0.4);
      this.tone('triangle', 90, 420, 0, 0.2, 0.3);
    },
    drain: () => this.notes('triangle', [392, 311, 233, 156], 0.1, 0.16, 0.3),
    clear: () => {
      this.notes('square', [523, 659, 784, 1047, 784, 1047, 1319], 0.095, 0.17, 0.16);
      this.notes('triangle', [262, 262, 330, 392], 0.17, 0.25, 0.26);
    },
    timeup: () => this.notes('square', [784, 659, 523], 0.13, 0.2, 0.15),
  };
}

export const synth = new Synth();
