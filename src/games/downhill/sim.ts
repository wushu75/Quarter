import { clamp, lerp } from '../../engine/dmath';
import { DT, RUN_SECONDS, RUN_TICKS } from '../../engine/loop';
import { Particles } from '../../engine/particles';
import { VIEW_W } from '../../engine/types';
import type { EndReason, GameSim, GhostFrame, InputFrame, Sfx } from '../../engine/types';
import { GATE_HALF, HIT, PX_PER_M, buildCourse } from './course';
import type { Obstacle } from './course';

export const YETI_M = 1500;
export const CLEAR_M = 2000;

const START_SPEED = 80;
const END_SPEED = 212;
const AIR_TIME = 0.55;
const BOOST_TIME = 1.4;
const BOOST = 0.32;
/** How far uphill the Yeti lurks before it lunges. */
const LURK = 46;

export type YetiMode = 'none' | 'chase' | 'windup' | 'lunge' | 'recover' | 'feast';

export interface Yeti {
  mode: YetiMode;
  x: number;
  y: number;
  px: number;
  py: number;
  timer: number;
  targetX: number;
  lunges: number;
}

/** Ghost state bits: pose in the low three, then airborne. */
export const S_AIR = 8;

export class DownhillSim implements GameSim {
  readonly id = 'downhill' as const;
  readonly course: readonly Obstacle[];
  readonly particles = new Particles();
  tick = 0;
  over: EndReason | null = null;
  cleared = false;
  sfx: Sfx[] = [];

  x = VIEW_W / 2;
  y = 0;
  px = VIEW_W / 2;
  py = 0;
  vx = 0;
  vy = START_SPEED;
  air = 0;
  boost = 0;
  gates = 0;
  yeti: Yeti = { mode: 'none', x: 0, y: 0, px: 0, py: 0, timer: 0, targetX: 0, lunges: 0 };
  /** Gates already skied through, for drawing. */
  readonly passed = new Set<Obstacle>();
  /** Index of the first obstacle that can still matter. */
  first = 0;

  private carveSide = 0;

  constructor(seed: string) {
    this.course = buildCourse(seed);
  }

  get metres(): number {
    return this.y / PX_PER_M;
  }

  get score(): number {
    return Math.floor(this.metres);
  }

  get seconds(): number {
    return this.tick * DT;
  }

  /** -2 hard left to 2 hard right. */
  get pose(): number {
    const lean = this.vx / this.maxSide;
    const a = Math.abs(lean);
    return a < 0.2 ? 0 : (a < 0.72 ? 1 : 2) * (lean < 0 ? -1 : 1);
  }

  /** Height off the snow, for drawing. */
  get lift(): number {
    const t = 1 - this.air / AIR_TIME;
    return this.air > 0 ? 4 * 15 * t * (1 - t) : 0;
  }

  get cruise(): number {
    return lerp(START_SPEED, END_SPEED, this.seconds / RUN_SECONDS);
  }

  get maxSide(): number {
    return 98 + this.cruise * 0.36;
  }

  step(input: InputFrame): void {
    this.px = this.x;
    this.py = this.y;
    this.yeti.px = this.yeti.x;
    this.yeti.py = this.yeti.y;
    if (this.over) {
      this.particles.step();
      return;
    }
    this.tick++;
    this.ski(input);
    this.collide();
    if (!this.over) this.stepYeti();
    this.particles.step();

    if (!this.over && !this.cleared && this.metres >= CLEAR_M) {
      this.cleared = true;
      this.sfx.push('clear');
    }
    if (!this.over && this.tick >= RUN_TICKS) {
      this.over = 'time';
      this.sfx.push('timeup');
    }
  }

  private ski(input: InputFrame): void {
    const airborne = this.air > 0;
    const steer = clamp(input.steer, -1, 1);
    this.vx += (steer * this.maxSide - this.vx) * (airborne ? 0.07 : 0.19);
    const lean = this.vx / this.maxSide;
    this.boost = Math.max(0, this.boost - DT / BOOST_TIME);
    this.vy = this.cruise * (1 - 0.13 * lean * lean) * (1 + BOOST * this.boost);
    this.x += this.vx * DT;
    this.y += this.vy * DT;
    if (this.x < 7 || this.x > VIEW_W - 7) {
      this.x = clamp(this.x, 7, VIEW_W - 7);
      this.vx = 0;
    }
    if (airborne) {
      this.air = Math.max(0, this.air - DT);
      if (this.air === 0) this.spray(9, 0);
      return;
    }
    const side = Math.abs(lean) > 0.6 ? Math.sign(lean) : 0;
    if (side !== 0 && side !== this.carveSide) {
      this.sfx.push('carve');
      this.spray(7, -side);
    }
    this.carveSide = side;
    if (this.tick % (side ? 2 : 6) === 0) this.spray(1, -side);
  }

  private spray(count: number, side: number): void {
    this.particles.burst({
      x: this.x + side * 4, y: this.y - 1, count, speed: 26, life: 0.4, size: 1, color: 'spray',
      vx: side * 34, vy: this.vy * 0.45,
    });
  }

  private collide(): void {
    while (this.first < this.course.length && (this.course[this.first] as Obstacle).y < this.y - 12) this.first++;
    for (let i = this.first; i < this.course.length; i++) {
      const o = this.course[i] as Obstacle;
      if (o.y > this.y + 12) break;
      const dx = Math.abs(o.x - this.x);
      if (o.kind === 'gate') {
        if (this.py < o.y && this.y >= o.y && dx < GATE_HALF) {
          this.passed.add(o);
          this.gates++;
          this.boost = 1;
          this.sfx.push('gate');
        }
        continue;
      }
      const box = HIT[o.kind];
      if (dx > box.w + 3 || Math.abs(o.y - this.y) > box.h + 2) continue;
      if (o.kind === 'mogul') {
        if (this.air === 0) {
          this.air = AIR_TIME;
          this.sfx.push('jump');
        }
      } else if (o.kind === 'pine' || this.air === 0) {
        this.over = 'crash';
        this.sfx.push('crash');
        this.particles.burst({ x: this.x, y: this.y - 6, count: 34, speed: 62, life: 0.9, size: 2, color: 'spray' });
        this.particles.burst({ x: this.x, y: this.y - 8, count: 10, speed: 48, life: 0.8, size: 1, color: o.kind === 'pine' ? 'pine' : 'rock' });
        return;
      }
    }
  }

  private stepYeti(): void {
    const yeti = this.yeti;
    if (yeti.mode === 'none') {
      if (this.metres < YETI_M) return;
      yeti.mode = 'chase';
      yeti.x = yeti.px = this.x < VIEW_W / 2 ? VIEW_W + 14 : -14;
      yeti.y = yeti.py = this.y - 70;
      this.sfx.push('roar');
      return;
    }
    // Rage climbs with distance: shorter tells and quicker recoveries.
    const rage = clamp((this.metres - YETI_M) / 1100, 0, 1);
    const track = (max: number): void => {
      yeti.x += clamp(this.x - yeti.x, -max * DT, max * DT);
    };
    yeti.timer -= DT;
    const gap = this.y - yeti.y;

    switch (yeti.mode) {
      case 'chase': {
        track(this.maxSide * 0.95);
        // It matches your cruising speed and closes in, so gate boosts buy real distance.
        const close = gap > LURK ? lerp(34, 58, rage) : 0;
        yeti.y += (this.cruise + close) * DT;
        if (gap < LURK) yeti.y = this.y - LURK;
        if (gap <= LURK + 1 && Math.abs(yeti.x - this.x) < 60) {
          yeti.mode = 'windup';
          yeti.timer = lerp(0.62, 0.42, rage);
        }
        break;
      }
      case 'windup':
        track(this.maxSide * 0.8);
        yeti.y = this.y - LURK;
        if (yeti.timer <= 0) {
          yeti.mode = 'lunge';
          yeti.timer = 0.34;
          yeti.targetX = this.x;
          yeti.lunges++;
          this.sfx.push('roar');
        }
        break;
      case 'lunge':
        // Committed to where you were: a sidestep makes it miss.
        yeti.x += (yeti.targetX - yeti.x) * 0.25;
        yeti.y += (this.vy + (LURK + 12) / 0.34) * DT;
        if (Math.abs(yeti.x - this.x) < 12 && Math.abs(yeti.y - this.y) < 9) {
          yeti.mode = 'feast';
          this.over = 'eaten';
          this.sfx.push('chomp');
          this.particles.burst({ x: this.x, y: this.y - 6, count: 26, speed: 55, life: 0.9, size: 2, color: 'spray' });
          return;
        }
        if (yeti.timer <= 0) {
          yeti.mode = 'recover';
          yeti.timer = lerp(1.1, 0.7, rage);
          this.particles.burst({ x: yeti.x, y: yeti.y, count: 12, speed: 40, life: 0.5, size: 2, color: 'spray' });
        }
        break;
      case 'recover':
        yeti.y += this.cruise * 0.35 * DT;
        if (yeti.timer <= 0) yeti.mode = 'chase';
        break;
    }
    if (yeti.mode === 'recover' || yeti.mode === 'chase') yeti.y = Math.max(yeti.y, this.y - 130);
  }

  ghostFrame(): GhostFrame {
    return { x: Math.round(this.x), y: Math.round(this.y), s: this.pose + 2 + (this.air > 0 ? S_AIR : 0), v: 0 };
  }
}
