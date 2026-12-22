import { DT, RUN_SECONDS, RUN_TICKS } from '../../engine/loop';
import { Particles } from '../../engine/particles';
import { Rng } from '../../engine/prng';
import { isWeekendSeed } from '../../engine/schedule';
import type { EndReason, GameSim, GhostFrame, InputFrame, Sfx } from '../../engine/types';

export const CELL = 8;
export const COLS = 28;
export const ROWS = 36;
export const BOARD_X = 8;
export const BOARD_Y = 24;
export const GOAL = 75;
export const LIVES = 3;
export const ORB_R = 4;

/** Wall tip speed in cells per second. Vertical cuts have further to go, so they build 20% faster. */
export const GROW_RATE = { horizontal: 15, vertical: 18 } as const;
/** Collision box half-size: a touch under the drawn radius, so near misses feel fair. */
const BOX = 3.4;

export const OPEN = 0;
export const FILLED = 1;
export const GROWING = 2;

export interface Orb {
  x: number; y: number;
  px: number; py: number;
  vx: number; vy: number;
}

/** One half of a divider, extending from the tapped cell. */
export interface Arm {
  dir: 1 | -1;
  cells: number[];
  state: 'growing' | 'built' | 'broken';
}

export interface Wall {
  col: number;
  row: number;
  vertical: boolean;
  age: number;
  /** Set once this wall has cost a heart. It can never cost a second. */
  charged: boolean;
  arms: [Arm, Arm];
}

/** Ghost state bits. */
export const S_VERTICAL = 1;
export const S_BUILDING = 2;

export class SliceSim implements GameSim {
  readonly id = 'slice' as const;
  readonly grid = new Uint8Array(COLS * ROWS);
  readonly orbs: Orb[] = [];
  readonly particles = new Particles();
  tick = 0;
  over: EndReason | null = null;
  cleared = false;
  sfx: Sfx[] = [];
  lives = LIVES;
  vertical = true;
  wall: Wall | null = null;
  /** Cells captured most recently, for the flash effect. */
  flash: { cells: number[]; age: number } | null = null;
  hurt = 0;
  aim: { col: number; row: number } | null = null;

  private filled = 0;
  private lastCol = COLS / 2;
  private lastRow = ROWS / 2;

  constructor(seed: string) {
    const rng = new Rng(seed);
    const count = isWeekendSeed(seed) ? 5 : rng.int(3, 4);
    // Fewer orbs move faster, which evens out the difficulty from day to day.
    const pace = 112 - count * 5;
    while (this.orbs.length < count) {
      const x = BOARD_X + rng.range(3, COLS - 3) * CELL;
      const y = BOARD_Y + rng.range(3, ROWS - 3) * CELL;
      if (this.orbs.some((o) => Math.abs(o.x - x) + Math.abs(o.y - y) < 40)) continue;
      const speed = pace * rng.range(0.9, 1.1);
      // Never close to an axis, or an orb could guard one lane for the whole run.
      const slope = rng.range(0.62, 1.6);
      const vx = speed / Math.sqrt(1 + slope * slope);
      this.orbs.push({ x, y, px: x, py: y, vx: vx * rng.sign(), vy: vx * slope * rng.sign() });
    }
  }

  get percent(): number {
    return (this.filled / this.grid.length) * 100;
  }

  /** 100 points per percent, plus 100 per second left once the board is cleared. */
  get score(): number {
    const left = this.cleared ? Math.ceil(RUN_SECONDS - this.tick * DT) : 0;
    return Math.floor(this.percent) * 100 + left * 100;
  }

  step(input: InputFrame): void {
    for (const o of this.orbs) {
      o.px = o.x;
      o.py = o.y;
    }
    this.particles.step(60);
    if (this.over) return;
    this.tick++;
    if (this.hurt > 0) this.hurt--;
    if (this.flash && ++this.flash.age > 26) this.flash = null;

    if (input.toggles % 2 === 1) {
      this.vertical = !this.vertical;
      this.sfx.push('flip');
    }
    this.aim = input.pointer ? this.cellAt(input.pointer) : null;
    const tap = input.taps[input.taps.length - 1];
    if (tap && !this.wall) {
      const cell = this.cellAt(tap);
      if (cell && this.at(cell.col, cell.row) === OPEN) this.launch(cell.col, cell.row);
    }

    for (const o of this.orbs) this.moveOrb(o);
    if (this.wall) this.growWall(this.wall);
    if (!this.over && this.tick >= RUN_TICKS) {
      this.over = 'time';
      this.sfx.push('timeup');
    }
  }

  private cellAt(p: { x: number; y: number }): { col: number; row: number } | null {
    const col = Math.floor((p.x - BOARD_X) / CELL);
    const row = Math.floor((p.y - BOARD_Y) / CELL);
    return col >= 0 && col < COLS && row >= 0 && row < ROWS ? { col, row } : null;
  }

  /** Anything off the board counts as solid. */
  at(col: number, row: number): number {
    return col < 0 || col >= COLS || row < 0 || row >= ROWS ? FILLED : (this.grid[row * COLS + col] as number);
  }

  private launch(col: number, row: number): void {
    const start = row * COLS + col;
    this.grid[start] = GROWING;
    this.lastCol = col;
    this.lastRow = row;
    this.wall = {
      col, row, vertical: this.vertical, age: 0, charged: false,
      arms: [
        { dir: -1, cells: [start], state: 'growing' },
        { dir: 1, cells: [start], state: 'growing' },
      ],
    };
    this.sfx.push('zip');
  }

  private boxHitsSolid(x: number, y: number): boolean {
    const c0 = Math.floor((x - BOX - BOARD_X) / CELL);
    const c1 = Math.floor((x + BOX - BOARD_X) / CELL);
    const r0 = Math.floor((y - BOX - BOARD_Y) / CELL);
    const r1 = Math.floor((y + BOX - BOARD_Y) / CELL);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (this.at(c, r) === FILLED) return true;
    return false;
  }

  /** Each axis bounces on its own, so an orb always leaves at a true mirror angle. */
  private moveOrb(o: Orb): void {
    const nx = o.x + o.vx * DT;
    if (this.boxHitsSolid(nx, o.y)) o.vx = -o.vx;
    else o.x = nx;
    const ny = o.y + o.vy * DT;
    if (this.boxHitsSolid(o.x, ny)) o.vy = -o.vy;
    else o.y = ny;
  }

  private touchesOrb(cell: number): boolean {
    const left = BOARD_X + (cell % COLS) * CELL;
    const top = BOARD_Y + Math.floor(cell / COLS) * CELL;
    return this.orbs.some((o) => o.x + BOX > left && o.x - BOX < left + CELL && o.y + BOX > top && o.y - BOX < top + CELL);
  }

  private growWall(wall: Wall): void {
    // Whole cells grown so far, in integer maths so every browser agrees.
    const rate = wall.vertical ? GROW_RATE.vertical : GROW_RATE.horizontal;
    const before = Math.floor((wall.age * rate) / 60);
    wall.age++;
    if (Math.floor((wall.age * rate) / 60) > before) {
      for (const arm of wall.arms) {
        if (arm.state !== 'growing') continue;
        const tip = arm.cells[arm.cells.length - 1] as number;
        const col = (tip % COLS) + (wall.vertical ? 0 : arm.dir);
        const row = Math.floor(tip / COLS) + (wall.vertical ? arm.dir : 0);
        if (this.at(col, row) === FILLED) {
          // A half that arrives with an orb on it does not count as finished.
          if (!arm.cells.some((c) => this.touchesOrb(c))) arm.state = 'built';
        } else {
          this.grid[row * COLS + col] = GROWING;
          arm.cells.push(row * COLS + col);
        }
      }
      for (const arm of wall.arms) if (arm.state === 'built') this.solidify(arm);
    }

    for (const arm of wall.arms) {
      if (arm.state === 'growing' && arm.cells.some((c) => this.grid[c] === GROWING && this.touchesOrb(c))) {
        this.breakArm(wall, arm);
        if (this.over) return;
      }
    }
    if (wall.arms.every((a) => a.state !== 'growing')) this.wall = null;
  }

  private solidify(arm: Arm): void {
    let changed = false;
    for (const c of arm.cells) {
      if (this.grid[c] !== FILLED) {
        this.grid[c] = FILLED;
        this.filled++;
        changed = true;
      }
    }
    if (changed) this.capture();
  }

  private breakArm(wall: Wall, arm: Arm): void {
    arm.state = 'broken';
    const [first, second] = wall.arms;
    const other = arm === first ? second : first;
    for (const c of arm.cells) {
      // Both halves share the starting cell, so it stays while the other half is alive.
      if (c === arm.cells[0] && other.state === 'growing') continue;
      if (this.grid[c] !== GROWING) continue;
      this.grid[c] = OPEN;
      const x = BOARD_X + (c % COLS) * CELL + CELL / 2;
      const y = BOARD_Y + Math.floor(c / COLS) * CELL + CELL / 2;
      this.particles.burst({ x, y, count: 2, speed: 45, life: 0.6, size: 1, color: arm.dir < 0 ? 'armA' : 'armB' });
    }
    if (wall.charged) return;
    wall.charged = true;
    this.lives--;
    this.hurt = 24;
    this.sfx.push('wallHit');
    if (this.lives <= 0) {
      this.over = 'lives';
      this.wall = null;
    }
  }

  /** Floods outward from every orb. Open cells no orb can reach are captured. */
  private capture(): void {
    const reached = new Uint8Array(this.grid.length);
    const queue: number[] = [];
    const visit = (col: number, row: number): void => {
      if (this.at(col, row) === FILLED) return;
      const i = row * COLS + col;
      if (reached[i]) return;
      reached[i] = 1;
      queue.push(i);
    };
    for (const o of this.orbs) visit(Math.floor((o.x - BOARD_X) / CELL), Math.floor((o.y - BOARD_Y) / CELL));
    while (queue.length > 0) {
      const i = queue.pop() as number;
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      visit(col - 1, row);
      visit(col + 1, row);
      visit(col, row - 1);
      visit(col, row + 1);
    }
    const won: number[] = [];
    for (let i = 0; i < this.grid.length; i++) {
      if (this.grid[i] === OPEN && !reached[i]) {
        this.grid[i] = FILLED;
        won.push(i);
      }
    }
    if (won.length > 0) {
      this.filled += won.length;
      this.flash = { cells: won, age: 0 };
      this.sfx.push('capture');
    }
    if (this.percent >= GOAL) {
      this.cleared = true;
      this.over = 'clear';
      this.sfx.push('clear');
    }
  }

  ghostFrame(): GhostFrame {
    return {
      x: this.lastCol, y: this.lastRow,
      s: ((this.wall?.vertical ?? this.vertical) ? S_VERTICAL : 0) + (this.wall ? S_BUILDING : 0),
      v: Math.floor(this.percent * 10),
    };
  }
}
