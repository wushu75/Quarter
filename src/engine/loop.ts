export const TICK_RATE = 60;
export const DT = 1 / TICK_RATE;
export const RUN_SECONDS = 90;
/** Hard cap on every run, in ticks. */
export const RUN_TICKS = RUN_SECONDS * TICK_RATE;

const STEP_MS = 1000 / TICK_RATE;
/** After a long stall we slow down rather than fast-forward the player into a tree. */
const MAX_FRAME_MS = 100;

/** Turns wall-clock time into a whole number of fixed ticks plus a render alpha. */
export class Accumulator {
  private pending = 0;

  /** Returns how many ticks to simulate for this frame. */
  advance(elapsedMs: number): number {
    this.pending += Math.min(Math.max(elapsedMs, 0), MAX_FRAME_MS);
    // The epsilon stops a 60 Hz display from alternating between 0 and 2 ticks.
    const steps = Math.floor((this.pending + 1e-6) / STEP_MS);
    this.pending = Math.max(0, this.pending - steps * STEP_MS);
    return steps;
  }

  /** Fraction of a tick left over, used to interpolate rendering. */
  get alpha(): number {
    return Math.min(1, this.pending / STEP_MS);
  }

  reset(): void {
    this.pending = 0;
  }
}

export interface LoopHooks {
  step(): void;
  render(alpha: number, elapsedMs: number): void;
}

/** requestAnimationFrame driver. Physics only ever sees DT-sized steps. */
export class FixedLoop {
  private readonly acc = new Accumulator();
  private raf = 0;
  private last = -1;
  private readonly hooks: LoopHooks;

  constructor(hooks: LoopHooks) {
    this.hooks = hooks;
  }

  get running(): boolean {
    return this.raf !== 0;
  }

  start(): void {
    if (this.raf) return;
    this.last = -1;
    this.acc.reset();
    this.raf = requestAnimationFrame(this.frame);
  }

  stop(): void {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private readonly frame = (now: number): void => {
    this.raf = requestAnimationFrame(this.frame);
    const elapsed = this.last < 0 ? 0 : now - this.last;
    this.last = now;
    const steps = this.acc.advance(elapsed);
    for (let i = 0; i < steps && this.raf; i++) this.hooks.step();
    if (this.raf) this.hooks.render(this.acc.alpha, elapsed);
  };
}
