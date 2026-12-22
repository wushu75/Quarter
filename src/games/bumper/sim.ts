import { clamp, dcos, dsin } from '../../engine/dmath';
import { DT, RUN_TICKS } from '../../engine/loop';
import { Particles } from '../../engine/particles';
import type { EndReason, GameSim, GhostFrame, InputFrame, Sfx } from '../../engine/types';
import { BALL_R, DRAIN_Y, LANE_X, LANE_Y, MID, REST_Y, RIGHT, buildTable } from './table';
import type { Seg, Table } from './table';

/** Physics runs at 240 Hz, so the ball moves under half its radius per step. */
export const SUBSTEPS = 4;
const H = DT / SUBSTEPS;
const GRAVITY = 300;
export const MAX_SPEED = 580;

export const FLIP_LEN = 38;
export const FLIP_R = 4;
const FLIP_REST = 0.5;
const FLIP_UP = -0.52;
const FLIP_RISE = 15;
const FLIP_FALL = 10;

export const DRAIN_TICKS = 120;
const CHARGE_TICKS = 55;
const COMBO_TICKS = 480;
const BANK_RESET_TICKS = 70;

export interface Flipper {
  x: number;
  y: number;
  /** 1 for the left flipper, which points right. */
  side: 1 | -1;
  /** Below the horizontal is positive. */
  angle: number;
  prev: number;
  /** Current angular speed in radians per second. */
  spin: number;
  held: boolean;
}

export type BallState = 'ready' | 'live' | 'drained';

export interface Popup {
  x: number;
  y: number;
  text: string;
  age: number;
}

/** Ghost state bits. */
export const S_LEFT = 1;
export const S_RIGHT = 2;
export const S_LIVE = 4;

export class BumperSim implements GameSim {
  readonly id = 'bumper' as const;
  readonly table: Table;
  readonly particles = new Particles();
  tick = 0;
  over: EndReason | null = null;
  cleared = false;
  sfx: Sfx[] = [];
  score = 0;

  x = LANE_X;
  y = REST_Y;
  px = LANE_X;
  py = REST_Y;
  vx = 0;
  vy = 0;
  ball: BallState = 'ready';
  /** Ticks left of the drain penalty. */
  penalty = 0;
  charge = 0;
  readonly flippers: [Flipper, Flipper] = [
    { x: 64, y: 281, side: 1, angle: FLIP_REST, prev: FLIP_REST, spin: 0, held: false },
    { x: MID * 2 - 64, y: 281, side: -1, angle: FLIP_REST, prev: FLIP_REST, spin: 0, held: false },
  ];
  readonly down: boolean[];
  /** Recent-hit timers, for drawing. */
  readonly bumperGlow: number[];
  readonly slingGlow: [number, number] = [0, 0];
  readonly laneGlow: number[];
  popups: Popup[] = [];
  mult: 1 | 2 | 3 = 1;
  multTicks = 0;

  private readonly bankTimer: [number, number] = [0, 0];
  private charging = false;
  private still = 0;
  private nudges = 0;

  constructor(seed: string) {
    this.table = buildTable(seed);
    this.down = this.table.targets.map(() => false);
    this.bumperGlow = this.table.bumpers.map(() => 0);
    this.laneGlow = this.table.lanes.map(() => 0);
  }

  get goal(): number {
    return this.table.goal;
  }

  step(input: InputFrame): void {
    this.px = this.x;
    this.py = this.y;
    for (const f of this.flippers) f.prev = f.angle;
    this.particles.step(120);
    if (this.over) return;
    this.tick++;
    this.tickTimers();
    this.setFlippers(input);

    if (this.ball === 'ready') this.plunge(input.action || input.touching);
    else if (this.ball === 'drained' && --this.penalty <= 0) this.rack();

    const fromX = this.x;
    const fromY = this.y;
    for (let i = 0; i < SUBSTEPS; i++) {
      for (const f of this.flippers) this.moveFlipper(f);
      if (this.ball === 'live') this.moveBall();
    }
    if (this.ball === 'live') this.unstick(fromX, fromY);

    if (!this.cleared && this.score >= this.goal) {
      this.cleared = true;
      this.sfx.push('clear');
    }
    if (this.tick >= RUN_TICKS) {
      this.over = 'time';
      if (!this.cleared) this.sfx.push('timeup');
    }
  }

  private tickTimers(): void {
    const cool = (list: number[]): void => {
      for (let i = 0; i < list.length; i++) if ((list[i] as number) > 0) list[i] = (list[i] as number) - 1;
    };
    cool(this.bumperGlow);
    cool(this.slingGlow);
    cool(this.laneGlow);
    if (this.multTicks > 0 && --this.multTicks === 0) this.mult = 1;
    for (const p of this.popups) p.age++;
    this.popups = this.popups.filter((p) => p.age < 45);
    for (const bank of [0, 1] as const) {
      if (this.bankTimer[bank] > 0 && --this.bankTimer[bank] === 0) {
        this.table.targets.forEach((t, i) => {
          if (t.bank === bank) this.down[i] = false;
        });
      }
    }
  }

  private award(points: number, x: number, y: number, label = ''): void {
    const total = points * this.mult;
    this.score += total;
    if (points >= 200) this.popups.push({ x, y, text: label || String(total), age: 0 });
  }

  private rack(): void {
    this.ball = 'ready';
    this.x = this.px = LANE_X;
    this.y = this.py = REST_Y;
    this.vx = this.vy = 0;
    this.charge = 0;
    this.charging = false;
  }

  private plunge(held: boolean): void {
    if (held) {
      this.charging = true;
      this.charge = Math.min(1, this.charge + 1 / CHARGE_TICKS);
      this.y = REST_Y + this.charge * 8;
      return;
    }
    if (!this.charging) return;
    // Even a quick tap clears the lane; holding longer changes where the ball lands.
    this.vy = -(440 + 140 * this.charge);
    this.vx = 0;
    this.ball = 'live';
    this.charging = false;
    this.charge = 0;
    this.sfx.push('launch');
  }

  private setFlippers(input: InputFrame): void {
    const want = [input.left, input.right];
    this.flippers.forEach((f, i) => {
      const held = want[i] === true;
      if (held && !f.held) this.sfx.push('flipper');
      f.held = held;
    });
  }

  private moveFlipper(f: Flipper): void {
    const before = f.angle;
    f.angle = f.held ? Math.max(FLIP_UP, f.angle - FLIP_RISE * H) : Math.min(FLIP_REST, f.angle + FLIP_FALL * H);
    f.spin = (f.angle - before) / H;
  }

  private moveBall(): void {
    this.vy += GRAVITY * H;
    const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
    if (speed > MAX_SPEED) {
      this.vx *= MAX_SPEED / speed;
      this.vy *= MAX_SPEED / speed;
    }
    const beforeY = this.y;
    this.x += this.vx * H;
    this.y += this.vy * H;

    for (const s of this.table.segs) this.hitSeg(s);
    this.table.bumpers.forEach((b, i) => {
      const n = this.contact(b.x, b.y, b.r);
      if (!n) return;
      this.bounce(n.x, n.y, 0.8, 270);
      this.bumperGlow[i] = 10;
      this.award(100, b.x, b.y);
      this.sfx.push('bumper');
      this.particles.burst({ x: b.x + n.x * b.r, y: b.y + n.y * b.r, count: 5, speed: 60, life: 0.35, size: 1, color: 'spark' });
    });
    this.hitTargets();
    for (const f of this.flippers) this.hitFlipper(f);
    this.crossLanes(beforeY);

    if (this.y > DRAIN_Y || this.x < -20 || this.x > 260 || this.y < -20) this.lose();
  }

  /** Pushes the ball out of a circle and returns the contact normal, if they touch. */
  private contact(cx: number, cy: number, r: number): { x: number; y: number } | null {
    const dx = this.x - cx;
    const dy = this.y - cy;
    const reach = r + BALL_R;
    const d2 = dx * dx + dy * dy;
    if (d2 >= reach * reach || d2 === 0) return null;
    const d = Math.sqrt(d2);
    const nx = dx / d;
    const ny = dy / d;
    this.x = cx + nx * reach;
    this.y = cy + ny * reach;
    return { x: nx, y: ny };
  }

  private bounce(nx: number, ny: number, e: number, kick = 0): void {
    const vn = this.vx * nx + this.vy * ny;
    if (vn >= 0 && kick === 0) return;
    const out = Math.max(kick, -vn * e);
    this.vx += (out - vn) * nx;
    this.vy += (out - vn) * ny;
  }

  private hitSeg(s: Seg): void {
    if (s.kind === 'gate' && (this.vy < 0 || this.y > (s.ay + s.by) / 2 + 4)) return;
    const c = closest(s.ax, s.ay, s.bx, s.by, this.x, this.y);
    const approach = -(this.vx * (this.x - c.x) + this.vy * (this.y - c.y));
    const n = this.contact(c.x, c.y, 0);
    if (!n) return;
    if (s.kind === 'sling' && approach > 60 * BALL_R) {
      this.bounce(n.x, n.y, s.bounce, 250);
      this.slingGlow[s.ax < MID ? 0 : 1] = 8;
      this.award(50, c.x, c.y);
      this.sfx.push('sling');
      return;
    }
    this.bounce(n.x, n.y, s.bounce);
  }

  private hitTargets(): void {
    this.table.targets.forEach((t, i) => {
      if (this.down[i]) return;
      const c = closest(t.x, t.y0, t.x, t.y1, this.x, this.y);
      const n = this.contact(c.x, c.y, 1);
      if (!n) return;
      this.bounce(n.x, n.y, 0.6);
      this.down[i] = true;
      this.award(300, t.x + t.face * 16, t.y0);
      this.sfx.push('target');
      const { bank } = t;
      if (this.table.targets.every((o, j) => o.bank !== bank || this.down[j])) {
        this.award(1500, t.x + t.face * 34, t.y0 - 12, `BANK ${1500 * this.mult}`);
        this.bankTimer[bank] = BANK_RESET_TICKS;
        this.sfx.push('bank');
      }
    });
  }

  private hitFlipper(f: Flipper): void {
    const tip = flipperTip(f, f.angle);
    const c = closest(f.x, f.y, tip.x, tip.y, this.x, this.y);
    const n = this.contact(c.x, c.y, FLIP_R);
    if (!n) return;
    // Velocity of the flipper surface where they touch. The right flipper turns the other way.
    const spin = f.spin * f.side;
    const sx = -(c.y - f.y) * spin;
    const sy = (c.x - f.x) * spin;
    const vn = (this.vx - sx) * n.x + (this.vy - sy) * n.y;
    if (vn >= 0) return;
    const push = -(1 + (f.spin === 0 ? 0.25 : 0.12)) * vn;
    this.vx += push * n.x;
    this.vy += push * n.y;
  }

  private crossLanes(beforeY: number): void {
    if (beforeY < LANE_Y === this.y < LANE_Y) return;
    this.table.lanes.forEach((lane, i) => {
      if (this.x <= lane.x0 || this.x >= lane.x1) return;
      this.laneGlow[i] = 30;
      // A better combo is never downgraded, only extended.
      if (lane.mult > this.mult) this.mult = lane.mult;
      this.multTicks = COMBO_TICKS;
      this.award(250, this.x, LANE_Y + 14, `COMBO ${this.mult}X`);
      this.sfx.push('lane');
    });
  }

  private lose(): void {
    this.ball = 'drained';
    this.penalty = DRAIN_TICKS;
    this.x = this.px = clamp(this.x, 0, RIGHT);
    this.y = this.py = DRAIN_Y;
    this.vx = this.vy = 0;
    this.sfx.push('drain');
  }

  /** A ball resting anywhere but on a raised flipper gets a nudge, as you would give a real table. */
  private unstick(fromX: number, fromY: number): void {
    // A weak launch can also fall back down the lane.
    if (this.x > RIGHT && this.vy >= 0 && this.y > REST_Y) {
      this.rack();
      return;
    }
    const moved = Math.abs(this.x - fromX) + Math.abs(this.y - fromY);
    const cradled = this.flippers.some((f) => f.held) && this.y > 235;
    this.still = moved < 0.15 && !cradled ? this.still + 1 : 0;
    if (this.still < 45) return;
    this.still = 0;
    this.vx = this.nudges++ % 2 === 0 ? 70 : -70;
    this.vy = -120;
  }

  ghostFrame(): GhostFrame {
    return {
      x: Math.round(this.x), y: Math.round(this.y),
      s: (this.flippers[0].held ? S_LEFT : 0) + (this.flippers[1].held ? S_RIGHT : 0) + (this.ball === 'live' ? S_LIVE : 0),
      v: Math.round(this.score / 10),
    };
  }
}

export function flipperTip(f: Pick<Flipper, 'x' | 'y' | 'side'>, angle: number): { x: number; y: number } {
  return { x: f.x + f.side * FLIP_LEN * dcos(angle), y: f.y + FLIP_LEN * dsin(angle) };
}

export function closest(ax: number, ay: number, bx: number, by: number, x: number, y: number): { x: number; y: number } {
  const dx = bx - ax;
  const dy = by - ay;
  const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1);
  return { x: ax + dx * t, y: ay + dy * t };
}
