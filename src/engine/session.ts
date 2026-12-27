import { synth } from '../audio/synth';
import { drawText, textWidth } from './font';
import { GhostRecorder, sampleGhost } from './ghost';
import type { Ghost, RunSeed } from './ghost';
import { InputController, isTouchDevice } from './input';
import { DT, FixedLoop, RUN_SECONDS } from './loop';
import { ClipBuffer } from './recorder';
import { seedString } from './schedule';
import type { SkinId } from './skins';
import { VIEW_H, VIEW_W } from './types';
import type { EndReason, GameDef, GameSim, GhostFrame, InputFrame } from './types';

export const CANVAS_SCALE = 2;

const INTRO_TICKS = 60;
/** The first-time card leaves on the first input, or by itself after four seconds. */
const BRIEF_TICKS = 240;
/** Ignores a stray second tap on the coin button. */
const BRIEF_MIN_TICKS = 20;
/** Lets the dust fly for a moment before the picture freezes. */
const AFTERMATH_TICKS = 16;
const FREEZE_TICKS = 30;

export interface Hud {
  time: string;
  score: string;
  note: string;
  /** Empty when there is no ghost. */
  delta: string;
  ahead: boolean;
  /** Slice only: which way the next wall will run. */
  vertical: boolean | null;
  hurry: boolean;
  /** Share of the daily goal reached, 0 to 1. */
  completion: number;
  cleared: boolean;
}

export interface SessionResult {
  score: number;
  reason: EndReason;
  cleared: boolean;
  endTick: number;
  frames: GhostFrame[];
  clip: ClipBuffer;
  freeze: HTMLCanvasElement;
}

export interface SessionOptions {
  canvas: HTMLCanvasElement;
  zone: HTMLElement;
  def: GameDef;
  seed: RunSeed;
  ghost: Ghost | null;
  skin: SkinId;
  creator: boolean;
  /** Skips the freeze-frame when the player ends the run from the pause sheet. */
  quickQuit: boolean;
  /** First time in this game: wait for the player before starting the clock. */
  brief: boolean;
  onBriefEnd(): void;
  onHud(hud: Hud): void;
  onPause(paused: boolean): void;
  onEnd(result: SessionResult): void;
}

/** Owns one run from coin drop to freeze-frame. React only mounts and unmounts it. */
export class GameSession {
  private readonly opts: SessionOptions;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly sim: GameSim;
  private readonly input: InputController;
  private readonly touch = isTouchDevice();
  private readonly loop: FixedLoop;
  private readonly recorder = new GhostRecorder();
  private readonly clip = new ClipBuffer();
  private phase: 'brief' | 'intro' | 'play' | 'aftermath' | 'freeze' | 'done' = 'intro';
  private phaseTicks = 0;
  private clock = 0;
  private lastCapture = -1;
  private clearFlash = 0;
  private handedOver = false;

  constructor(opts: SessionOptions) {
    this.opts = opts;
    if (opts.brief) this.phase = 'brief';
    const { canvas } = opts;
    canvas.width = VIEW_W * CANVAS_SCALE;
    canvas.height = VIEW_H * CANVAS_SCALE;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('This browser cannot draw to a canvas');
    this.ctx = ctx;
    this.sim = opts.def.create(seedString(opts.seed, opts.def.id));
    this.input = new InputController(canvas, opts.zone);
    this.loop = new FixedLoop({ step: () => this.step(), render: (alpha) => this.render(alpha) });
    document.addEventListener('visibilitychange', this.onVisibility);
    window.addEventListener('keydown', this.onKey);
    this.recorder.sample(0, () => this.sim.ghostFrame());
    this.render(1);
    if (document.hidden) this.pause();
    else this.loop.start();
  }

  dispose(): void {
    this.loop.stop();
    this.input.dispose();
    document.removeEventListener('visibilitychange', this.onVisibility);
    window.removeEventListener('keydown', this.onKey);
    if (!this.handedOver) this.clip.release();
  }

  /** Before the run has ended, so it can still be paused or quit. */
  private get underWay(): boolean {
    return this.phase === 'brief' || this.phase === 'intro' || this.phase === 'play';
  }

  pause(): void {
    if (!this.underWay) return;
    this.loop.stop();
    this.input.reset();
    this.opts.onPause(true);
  }

  resume(): void {
    if (this.loop.running || this.phase === 'done') return;
    synth.unlock();
    this.input.reset();
    this.opts.onPause(false);
    this.loop.start();
  }

  /** Ends the run early and keeps whatever was scored. */
  quit(): void {
    if (!this.underWay) return;
    this.sim.over = 'quit';
    this.recorder.finish(this.sim.tick, () => this.sim.ghostFrame());
    this.opts.onPause(false);
    if (this.opts.quickQuit) {
      this.finish();
      return;
    }
    this.enter('freeze');
    this.loop.start();
  }

  toggleOrientation(): void {
    this.input.pressToggle();
  }

  private readonly onVisibility = (): void => {
    if (document.hidden) this.pause();
  };

  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.repeat || (e.code !== 'Escape' && e.code !== 'KeyP')) return;
    e.preventDefault();
    if (this.loop.running) this.pause();
    else this.resume();
  };

  private enter(phase: typeof this.phase): void {
    if (this.phase === 'brief') this.opts.onBriefEnd();
    this.phase = phase;
    this.phaseTicks = 0;
  }

  private step(): void {
    this.clock++;
    this.phaseTicks++;
    const input = this.input.frame();
    switch (this.phase) {
      case 'brief': {
        const acted = input.touching || input.left || input.right || input.action || input.toggles > 0;
        if (this.phaseTicks < (acted ? BRIEF_MIN_TICKS : BRIEF_TICKS)) break;
        this.enter('play');
        synth.play('go');
        // The input that dismissed the card is also the first move.
        this.play(input);
        break;
      }
      case 'intro':
        if (this.phaseTicks >= INTRO_TICKS) {
          this.enter('play');
          synth.play('go');
        }
        break;
      case 'play':
        this.play(input);
        break;
      case 'aftermath':
        // The run is over, so this only moves particles.
        this.sim.step(input);
        if (this.phaseTicks >= AFTERMATH_TICKS) this.enter('freeze');
        break;
      case 'freeze':
        if (this.phaseTicks >= FREEZE_TICKS) this.finish();
        break;
      case 'done':
        break;
    }
  }

  private play(input: InputFrame): void {
    const wasClear = this.sim.cleared;
    this.sim.step(input);
    if (this.sim.cleared && !wasClear) this.clearFlash = 110;
    else if (this.clearFlash > 0) this.clearFlash--;
    this.playSounds();
    if (this.sim.over) {
      this.recorder.finish(this.sim.tick, () => this.sim.ghostFrame());
      this.enter('aftermath');
    } else {
      this.recorder.sample(this.sim.tick, () => this.sim.ghostFrame());
    }
  }

  private playSounds(): void {
    for (const name of this.sim.sfx) synth.play(name);
    this.sim.sfx.length = 0;
  }

  private finish(): void {
    this.enter('done');
    this.render(1);
    this.loop.stop();
    const freeze = document.createElement('canvas');
    freeze.width = this.opts.canvas.width;
    freeze.height = this.opts.canvas.height;
    freeze.getContext('2d')?.drawImage(this.opts.canvas, 0, 0);
    this.handedOver = true;
    const { sim } = this;
    this.opts.onEnd({
      score: sim.score, reason: sim.over ?? 'quit', cleared: sim.cleared, endTick: sim.tick,
      frames: this.recorder.frames, clip: this.clip, freeze,
    });
  }

  private render(alpha: number): void {
    const { ctx, sim, opts, phase } = this;
    const playing = phase === 'play';
    const a = playing || phase === 'aftermath' ? alpha : 1;
    const ghost = opts.ghost ? sampleGhost(opts.ghost, playing ? Math.max(0, sim.tick - 1 + a) : sim.tick) : null;
    ctx.setTransform(CANVAS_SCALE, 0, 0, CANVAS_SCALE, 0, 0);
    ctx.imageSmoothingEnabled = false;
    opts.def.render(ctx, sim, { alpha: a, skin: opts.skin, ghost, touch: this.touch });

    const hud = this.readHud();
    opts.onHud(hud);
    if (phase === 'intro') this.drawIntro();
    else if (phase === 'freeze' || phase === 'done') this.drawStamp();
    else if (this.clearFlash > 0 && this.clearFlash % 20 > 5) this.banner('DAILY CLEAR!', 2, 76);

    // Capture 30 of the 60 ticks per second, whatever the display rate.
    const capture = this.clock >> 1;
    if ((playing || phase === 'aftermath') && capture !== this.lastCapture) {
      this.lastCapture = capture;
      this.clip.push(opts.canvas, { time: hud.time, score: hud.score });
    }
  }

  private readHud(): Hud {
    const { sim } = this;
    const { def, ghost } = this.opts;
    const left = Math.max(0, RUN_SECONDS - sim.tick * DT);
    let delta = '';
    let ahead = true;
    if (ghost) {
      const diff = def.progress(sim) - def.ghostProgress(sampleGhost(ghost, sim.tick));
      ahead = diff >= 0;
      delta = `${ahead ? '+' : '-'}${def.formatDelta(diff)}`;
    }
    return {
      time: left < 10 ? left.toFixed(1) : String(Math.ceil(left)),
      score: def.formatScore(sim.score),
      note: def.hud(sim),
      delta, ahead,
      vertical: 'vertical' in sim ? Boolean(sim.vertical) : null,
      hurry: left <= 10,
      completion: def.completion(sim),
      cleared: sim.cleared,
    };
  }

  private drawIntro(): void {
    const { def, ghost } = this.opts;
    this.banner(this.phaseTicks < INTRO_TICKS * 0.65 ? 'READY' : 'GO!', 4, 118);
    if (ghost) this.banner(`VS ${ghost.tag || 'GHOST'} ${def.formatScore(ghost.score)}`, 2, 172);
  }

  private banner(text: string, scale: number, y: number): void {
    const { ctx } = this;
    const w = textWidth(text, scale);
    ctx.fillStyle = '#000';
    ctx.fillRect(VIEW_W / 2 - w / 2 - 6, y - 5, w + 12, 7 * scale + 10);
    drawText(ctx, text, VIEW_W / 2, y, { color: '#fff', scale, align: 'center' });
  }

  /** The freeze-frame that ends every clip. */
  private drawStamp(): void {
    const { ctx, sim, opts } = this;
    const title = opts.def.headline(sim.over ?? 'quit', sim.cleared);
    const score = opts.def.formatScore(sim.score);
    const size = Math.min(opts.creator ? 6 : 5, Math.floor((VIEW_W - 12) / textWidth(title)));
    const scoreSize = Math.min(opts.creator ? 5 : 4, Math.floor((VIEW_W - 12) / textWidth(score)));
    const h = 24 + 7 * size + 7 * scoreSize + (sim.cleared ? 20 : 0);
    const y = Math.round((VIEW_H - h) / 2);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, y - 3, VIEW_W, h + 6);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, y, VIEW_W, h);
    drawText(ctx, title, VIEW_W / 2, y + 8, { color: '#fff', scale: size, align: 'center' });
    drawText(ctx, score, VIEW_W / 2, y + 16 + 7 * size, { color: '#ffd83d', scale: scoreSize, align: 'center' });
    if (sim.cleared) drawText(ctx, '* DAILY CLEAR *', VIEW_W / 2, y + h - 18, { color: '#7dff9b', scale: 2, align: 'center' });
  }
}
