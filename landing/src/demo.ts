import { FixedLoop, RUN_TICKS } from '../../src/engine/loop';
import { CANVAS_SCALE } from '../../src/engine/session';
import { shellColors } from '../../src/engine/skins';
import type { SkinId } from '../../src/engine/skins';
import { VIEW_H, VIEW_W } from '../../src/engine/types';
import type { GameId, GameSim } from '../../src/engine/types';
import { GAMES } from '../../src/games';
import { createReadout } from '../../src/ui/readout';
import type { Readout } from '../../src/ui/readout';

/** Practice layouts that show each game well, and the tick to join them at. Never a daily board. */
const REEL: Record<GameId, { rounds: readonly string[]; from: number }> = {
  // The Yeti turns up at 1,500m, so join just before.
  downhill: { rounds: ['attract-4', 'attract-3', 'attract-8', 'attract-2'], from: 3300 },
  slice: { rounds: ['attract-5', 'attract-9', 'attract-3'], from: 90 },
  bumper: { rounds: ['attract-4', 'attract-9', 'attract-6'], from: 400 },
};

/** How long a finished run stays on screen, in ticks. */
const HOLD_TICKS = 80;

export interface Goal {
  /** What clears the day, for example "2,000m". */
  target: string;
  cleared: boolean;
}

export interface DemoParts {
  screen: HTMLCanvasElement;
  score?: HTMLCanvasElement | null;
  time?: HTMLCanvasElement | null;
  /** Its width follows progress towards the goal. */
  bar?: HTMLElement | null;
  /** Called when a run starts and when it reaches its goal. */
  onGoal?: (goal: Goal) => void;
}

/** Runs the real game with its own bot at the controls. */
export class DemoPlayer {
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly score: Readout | null;
  private readonly time: Readout | null;
  private readonly bar: HTMLElement | null;
  private readonly onGoal: ((goal: Goal) => void) | undefined;
  private goal: Goal = { target: '', cleared: false };
  private readonly loop: FixedLoop;
  private readonly game: GameId;
  private round: number;
  private sim: GameSim;
  private next: GameSim;
  private hold = 0;
  private skin: SkinId = 'win95';
  private playing = false;
  private ready = false;
  private timer = 0;

  constructor(parts: DemoParts, game: GameId, round: number) {
    const { screen, score, time, bar, onGoal } = parts;
    screen.width = VIEW_W * CANVAS_SCALE;
    screen.height = VIEW_H * CANVAS_SCALE;
    this.ctx = screen.getContext('2d', { alpha: false });
    this.score = score ? createReadout(score, 4) : null;
    this.time = time ? createReadout(time, 4) : null;
    this.bar = bar ?? null;
    this.onGoal = onGoal;
    this.game = game;
    this.round = round;
    this.sim = this.create();
    this.next = this.create();
    this.loop = new FixedLoop({ step: () => this.step(), render: (alpha) => this.render(alpha) });
    this.warmUp();
  }

  update(skin: SkinId, playing: boolean): void {
    this.skin = skin;
    this.playing = playing;
    if (!this.ready) return;
    if (playing) this.loop.start();
    else this.loop.stop();
    this.render(1);
  }

  destroy(): void {
    clearTimeout(this.timer);
    this.loop.stop();
  }

  private create(): GameSim {
    const { rounds } = REEL[this.game];
    return GAMES[this.game].create(rounds[this.round++ % rounds.length] as string);
  }

  /** Skips a run ahead to its opening moment. Returns true once it is there. */
  private advance(sim: GameSim, budgetMs: number): boolean {
    const def = GAMES[this.game];
    const until = performance.now() + budgetMs;
    while (sim.tick < REEL[this.game].from && !sim.over) {
      sim.step(def.bot(sim));
      sim.sfx.length = 0;
      if (performance.now() > until) return false;
    }
    return true;
  }

  /** Done in short slices so that a slow phone can still scroll. */
  private readonly warmUp = (): void => {
    if (this.advance(this.sim, 6)) {
      this.ready = true;
      this.update(this.skin, this.playing);
    } else this.timer = window.setTimeout(this.warmUp, 8);
  };

  private step(): void {
    const def = GAMES[this.game];
    if (this.sim.over && ++this.hold > HOLD_TICKS && this.advance(this.next, 2)) {
      this.hold = 0;
      this.sim = this.next;
      this.next = this.create();
    }
    this.sim.step(def.bot(this.sim));
    this.sim.sfx.length = 0;
  }

  private showGoal(): void {
    const def = GAMES[this.game];
    if (this.bar) this.bar.style.width = `${Math.round(def.completion(this.sim) * 100)}%`;
    const goal = { target: def.target(this.sim), cleared: this.sim.cleared };
    if (goal.target === this.goal.target && goal.cleared === this.goal.cleared) return;
    this.goal = goal;
    this.onGoal?.(goal);
  }

  private render(alpha: number): void {
    const { ctx, sim, skin } = this;
    if (!ctx) return;
    // Get the following run ready while this one plays.
    if (this.loop.running) this.advance(this.next, 1);
    ctx.setTransform(CANVAS_SCALE, 0, 0, CANVAS_SCALE, 0, 0);
    ctx.imageSmoothingEnabled = false;
    GAMES[this.game].render(ctx, sim, { alpha, skin, ghost: null, touch: false });
    if (this.bar || this.onGoal) this.showGoal();
    const colors = shellColors(skin);
    this.score?.set(GAMES[this.game].formatScore(sim.score).toUpperCase(), colors['led-ink']);
    this.time?.set(String(Math.max(0, Math.ceil((RUN_TICKS - sim.tick) / 60))), colors['led-note']);
  }
}
