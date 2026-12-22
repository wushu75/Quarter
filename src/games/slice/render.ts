import { drawText } from '../../engine/font';
import { palette } from '../../engine/skins';
import type { SkinId, Tok } from '../../engine/skins';
import { bake, snap } from '../../engine/sprites';
import type { Sprite } from '../../engine/sprites';
import { VIEW_H, VIEW_W } from '../../engine/types';
import type { RenderOptions } from '../../engine/types';
import { BOARD_X, BOARD_Y, CELL, COLS, FILLED, GOAL, LIVES, OPEN, ROWS, S_BUILDING, S_VERTICAL } from './sim';
import type { SliceSim } from './sim';

const COLORS = {
  frame: ['#c0c0c0', 2, 1],
  frameHi: ['#ffffff', 3, 2],
  frameLo: ['#808080', 1, 0],
  ink: ['#000000', 0, 5],
  open: ['#d4d0c8', 3, 0],
  openHi: ['#ffffff', 3, 1],
  openLo: ['#a8a49c', 2, 1],
  fill: ['#0a3a6b', 1, 2],
  fillHi: ['#1c5a99', 1, 3],
  fillLo: ['#062748', 0, 1],
  flash: ['#ffe45c', 3, 5],
  armA: ['#e02020', 0, 5],
  armB: ['#1f49e0', 0, 4],
  armHi: ['#ffffff', 2, 5],
  orbA: ['#e02020', 0, 4],
  orbB: ['#ffffff', 2, 5],
  orbRim: ['#1b0505', 0, 0],
  shine: ['#ffc9c9', 3, 5],
  heart: ['#e02020', 0, 4],
  lost: ['#808080', 1, 1],
  ghost: ['#8a12b8', 0, 5],
  aim: ['#000000', 0, 3],
} satisfies Record<string, Tok>;

const colorsFor = palette(COLORS);

interface Art {
  open: Sprite;
  fill: Sprite;
  orbs: Sprite[];
}

const artCache = new Map<SkinId, Art>();

function artFor(skin: SkinId): Art {
  const hit = artCache.get(skin);
  if (hit) return hit;
  const c = colorsFor(skin);
  const tile = (base: string, hi: string, lo: string): Sprite =>
    bake(CELL, CELL, (ctx) => {
      ctx.fillStyle = lo;
      ctx.fillRect(0, 0, CELL, CELL);
      ctx.fillStyle = hi;
      ctx.fillRect(0, 0, CELL - 1, CELL - 1);
      ctx.fillStyle = base;
      ctx.fillRect(1, 1, CELL - 2, CELL - 2);
    });
  const art: Art = {
    open: tile(c.open, c.openHi, c.openLo),
    fill: tile(c.fill, c.fillHi, c.fillLo),
    orbs: Array.from({ length: 8 }, (_, frame) => orb(frame, c)),
  };
  artCache.set(skin, art);
  return art;
}

/** A two-tone ball, one frame per eighth of a turn. */
function orb(frame: number, c: ReturnType<typeof colorsFor>): Sprite {
  const size = 11;
  const angle = (frame / 8) * Math.PI * 2;
  return bake(size, size, (ctx) => {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x - 5;
        const dy = y - 5;
        const d = dx * dx + dy * dy;
        if (d > 27) continue;
        const half = dx * Math.cos(angle) + dy * Math.sin(angle) > 0;
        ctx.fillStyle = d > 17 ? c.orbRim : half ? c.orbA : c.orbB;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    ctx.fillStyle = c.shine;
    ctx.fillRect(3, 3, 2, 1);
    ctx.fillRect(3, 4, 1, 1);
  });
}

/** The tiled board only changes when a wall lands, so it is kept between frames. */
const boards = new WeakMap<SliceSim, { key: string; board: Sprite }>();

function boardFor(sim: SliceSim, skin: SkinId, art: Art): Sprite {
  const key = `${skin}|${sim.percent}`;
  const hit = boards.get(sim);
  if (hit?.key === key) return hit.board;
  const board = bake(COLS * CELL, ROWS * CELL, (ctx) => {
    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        ctx.drawImage(sim.grid[row * COLS + col] === FILLED ? art.fill : art.open, col * CELL, row * CELL);
      }
    }
  });
  boards.set(sim, { key, board });
  return board;
}

const HEART = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];

export function renderSlice(ctx: CanvasRenderingContext2D, sim: SliceSim, opts: RenderOptions): void {
  const { alpha, skin, ghost } = opts;
  const c = colorsFor(skin);
  const art = artFor(skin);
  const w = COLS * CELL;
  const h = ROWS * CELL;

  ctx.fillStyle = c.frame;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = c.frameLo;
  ctx.fillRect(BOARD_X - 2, BOARD_Y - 2, w + 4, h + 4);
  ctx.fillStyle = c.frameHi;
  ctx.fillRect(BOARD_X, BOARD_Y, w + 2, h + 2);

  ctx.drawImage(boardFor(sim, skin, art), BOARD_X, BOARD_Y);

  if (sim.flash) {
    ctx.globalAlpha = Math.max(0, 1 - sim.flash.age / 26);
    ctx.fillStyle = c.flash;
    for (const i of sim.flash.cells) ctx.fillRect(BOARD_X + (i % COLS) * CELL, BOARD_Y + Math.floor(i / COLS) * CELL, CELL, CELL);
    ctx.globalAlpha = 1;
  }

  // Where the wall would go, for mice and for a finger still sliding.
  if (sim.aim && !sim.wall && !sim.over && sim.at(sim.aim.col, sim.aim.row) === OPEN) {
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = c.aim;
    for (const cell of lineCells(sim, sim.aim.col, sim.aim.row, sim.vertical)) ctx.fillRect(cell.x + 2, cell.y + 2, CELL - 4, CELL - 4);
    ctx.globalAlpha = 1;
  }

  if (sim.wall) {
    const { wall } = sim;
    for (const arm of wall.arms) {
      if (arm.state !== 'growing') continue;
      ctx.fillStyle = arm.dir < 0 ? c.armA : c.armB;
      for (const i of arm.cells) ctx.fillRect(BOARD_X + (i % COLS) * CELL, BOARD_Y + Math.floor(i / COLS) * CELL, CELL, CELL);
      ctx.fillStyle = c.armHi;
      for (const i of arm.cells) {
        const x = BOARD_X + (i % COLS) * CELL;
        const y = BOARD_Y + Math.floor(i / COLS) * CELL;
        if (wall.vertical) ctx.fillRect(x + 2, y, 1, CELL);
        else ctx.fillRect(x, y + 2, CELL, 1);
      }
    }
  }

  if (ghost) {
    const vertical = (ghost.s & S_VERTICAL) !== 0;
    const gx = BOARD_X + Math.round(ghost.x) * CELL;
    const gy = BOARD_Y + Math.round(ghost.y) * CELL;
    ctx.fillStyle = c.ghost;
    if ((ghost.s & S_BUILDING) !== 0 && !ghost.ended) {
      ctx.globalAlpha = 0.28;
      if (vertical) ctx.fillRect(gx + 2, BOARD_Y, CELL - 4, h);
      else ctx.fillRect(BOARD_X, gy + 2, w, CELL - 4);
    }
    ctx.globalAlpha = 0.6;
    ctx.fillRect(gx + 3, gy - 3, 2, CELL + 6);
    ctx.fillRect(gx - 3, gy + 3, CELL + 6, 2);
    const label = `${ghost.tag || 'GHOST'} ${Math.floor(ghost.v / 10)}%`;
    const left = gx > VIEW_W / 2;
    drawText(ctx, label, left ? gx - 5 : gx + CELL + 5, gy, { color: c.ghost, align: left ? 'right' : 'left', outline: c.openHi });
    ctx.globalAlpha = 1;
  }

  sim.orbs.forEach((o, i) => {
    const x = o.px + (o.x - o.px) * alpha;
    const y = o.py + (o.y - o.py) * alpha;
    const turn = Math.floor((sim.tick + i * 9) / 5) % 8;
    ctx.drawImage(art.orbs[o.vx < 0 ? 7 - turn : turn] as Sprite, snap(x - 5.5), snap(y - 5.5));
  });
  sim.particles.draw(ctx, c);

  for (let i = 0; i < LIVES; i++) {
    ctx.fillStyle = i < sim.lives ? c.heart : c.lost;
    HEART.forEach((line, y) => [...line].forEach((ch, x) => ch === '#' && ctx.fillRect(BOARD_X + i * 11 + x, 8 + y, 1, 1)));
  }
  drawText(ctx, `${Math.floor(sim.percent)}%`, VIEW_W - BOARD_X, 8, { color: c.ink, align: 'right' });
  drawGoalBar(ctx, sim, c);

  if (sim.hurt > 0 && sim.hurt % 8 > 3) {
    ctx.fillStyle = c.armA;
    ctx.globalAlpha = 0.25;
    ctx.fillRect(BOARD_X, BOARD_Y, w, h);
    ctx.globalAlpha = 1;
  }
}

function lineCells(sim: SliceSim, col: number, row: number, vertical: boolean): { x: number; y: number }[] {
  const out = [{ x: BOARD_X + col * CELL, y: BOARD_Y + row * CELL }];
  for (const dir of [-1, 1]) {
    for (let d = dir; ; d += dir) {
      const cc = col + (vertical ? 0 : d);
      const rr = row + (vertical ? d : 0);
      if (sim.at(cc, rr) === FILLED) break;
      out.push({ x: BOARD_X + cc * CELL, y: BOARD_Y + rr * CELL });
    }
  }
  return out;
}

function drawGoalBar(ctx: CanvasRenderingContext2D, sim: SliceSim, c: ReturnType<typeof colorsFor>): void {
  const x = BOARD_X + 42;
  const w = 146;
  ctx.fillStyle = c.frameLo;
  ctx.fillRect(x - 1, 7, w + 2, 9);
  ctx.fillStyle = c.open;
  ctx.fillRect(x, 8, w, 7);
  ctx.fillStyle = c.fillHi;
  ctx.fillRect(x, 8, Math.min(w, (w * sim.percent) / 100), 7);
  ctx.fillStyle = c.armA;
  ctx.fillRect(x + (w * GOAL) / 100, 6, 1, 11);
}

