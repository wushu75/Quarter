import { drawText } from '../../engine/font';
import { palette } from '../../engine/skins';
import type { SkinId, Tok } from '../../engine/skins';
import { bake, snap } from '../../engine/sprites';
import type { Sprite } from '../../engine/sprites';
import { VIEW_H, VIEW_W } from '../../engine/types';
import type { RenderOptions } from '../../engine/types';
import { FLIP_R, S_LIVE, flipperTip } from './sim';
import type { BumperSim, Flipper } from './sim';
import { ARC, BALL_R, LANE_RIGHT, LANE_TOP, LANE_X, LEFT, MID, REST_Y, RIGHT } from './table';

const COLORS = {
  outside: ['#05030f', 0, 0],
  field: ['#160b3a', 1, 0],
  fieldLit: ['#22125a', 1, 1],
  star: ['#5a4bb0', 2, 1],
  insert: ['#b3a6ff', 3, 4],
  rail: ['#19e3ff', 3, 4],
  railDim: ['#0b6f92', 2, 2],
  lane: ['#0c0726', 0, 0],
  pink: ['#ff2fa0', 3, 4],
  pinkDim: ['#7a1458', 1, 2],
  gold: ['#ffd83d', 3, 5],
  goldDim: ['#b08a1c', 2, 3],
  white: ['#ffffff', 3, 5],
  dark: ['#0a0520', 0, 0],
  ball: ['#d7dde8', 3, 5],
  ballDark: ['#7d879a', 2, 3],
  flipper: ['#ff5a2b', 3, 5],
  green: ['#3dff8b', 3, 4],
  greenDim: ['#0f5a35', 1, 2],
  spark: ['#fff3a0', 3, 5],
  ghost: ['#9dffcf', 3, 3],
} satisfies Record<string, Tok>;

type Colors = Record<keyof typeof COLORS, string>;
const colorsFor = palette(COLORS);

/** Backdrops are baked once per table and skin. */
const backdrops = new WeakMap<BumperSim['table'], Map<SkinId, Sprite>>();

function backdrop(sim: BumperSim, skin: SkinId, c: Colors): Sprite {
  let bySkin = backdrops.get(sim.table);
  if (!bySkin) backdrops.set(sim.table, (bySkin = new Map()));
  let hit = bySkin.get(skin);
  if (!hit) bySkin.set(skin, (hit = bake(VIEW_W * 2, VIEW_H * 2, (ctx) => paintTable(ctx, sim, c))));
  return hit;
}

function paintTable(ctx: CanvasRenderingContext2D, sim: BumperSim, c: Colors): void {
  ctx.scale(2, 2);
  ctx.fillStyle = c.outside;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const shape = (): void => {
    ctx.beginPath();
    ctx.moveTo(LEFT, VIEW_H);
    ctx.lineTo(LEFT, ARC.y);
    ctx.arc(ARC.x, ARC.y, ARC.r, Math.PI, 0);
    ctx.lineTo(LANE_RIGHT, VIEW_H);
  };
  shape();
  ctx.fillStyle = c.field;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // A sunburst and stars, in the spirit of the neon tables of the time.
  ctx.fillStyle = c.fieldLit;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.13;
    ctx.beginPath();
    ctx.moveTo(MID, 200);
    ctx.lineTo(MID + Math.cos(a) * 300, 200 + Math.sin(a) * 300);
    ctx.lineTo(MID + Math.cos(a + 0.26) * 300, 200 + Math.sin(a + 0.26) * 300);
    ctx.fill();
  }
  ctx.fillStyle = c.star;
  for (let i = 0; i < 70; i++) {
    const h = Math.imul(i + 1, 0x9e3779b1) >>> 0;
    ctx.fillRect(LEFT + (h % 222), 10 + ((h >>> 9) % 300), 1, 1);
  }
  ctx.fillStyle = c.lane;
  ctx.fillRect(RIGHT, LANE_TOP + 4, LANE_RIGHT - RIGHT, VIEW_H);
  ctx.restore();

  const line = (w: number, color: string): void => {
    ctx.lineWidth = w;
    ctx.strokeStyle = color;
    ctx.stroke();
  };
  shape();
  line(4, c.railDim);
  line(1.5, c.rail);
  ctx.lineCap = 'round';
  for (const s of sim.table.segs.slice(28)) {
    if (s.kind !== 'wall' || s.ax === LEFT || s.ax === LANE_RIGHT) continue;
    ctx.beginPath();
    ctx.moveTo(s.ax, s.ay);
    ctx.lineTo(s.bx, s.by);
    line(3, c.railDim);
    line(1, c.rail);
  }
}

export function renderBumper(ctx: CanvasRenderingContext2D, sim: BumperSim, opts: RenderOptions): void {
  const { alpha, skin, ghost, touch } = opts;
  const c = colorsFor(skin);
  ctx.drawImage(backdrop(sim, skin, c), 0, 0, VIEW_W, VIEW_H);

  // The day's target sits in the middle of the field, like a lit insert.
  const progress = Math.min(1, sim.score / sim.goal);
  drawText(ctx, sim.cleared ? 'TARGET HIT' : `TARGET ${sim.goal}`, MID, 205, { color: sim.cleared ? c.green : c.insert, align: 'center' });
  ctx.fillStyle = c.dark;
  ctx.fillRect(MID - 36, 216, 72, 5);
  ctx.fillStyle = sim.cleared ? c.green : c.pink;
  ctx.fillRect(MID - 35, 217, Math.round(70 * progress), 3);

  sim.table.lanes.forEach((lane, i) => {
    const lit = (sim.laneGlow[i] as number) > 0 ? sim.tick % 6 < 3 : sim.multTicks > 0 && sim.mult === lane.mult;
    drawText(ctx, `${lane.mult}X`, (lane.x0 + lane.x1) / 2 + 0.5, 44, { color: lit ? c.gold : c.goldDim, align: 'center' });
  });

  for (const side of [0, 1] as const) {
    const x = (v: number): number => (side === 0 ? v : MID * 2 - v);
    const lit = sim.slingGlow[side] > 0;
    ctx.beginPath();
    ctx.moveTo(x(36), 214);
    ctx.lineTo(x(36), 240);
    ctx.lineTo(x(60), 254);
    ctx.closePath();
    ctx.fillStyle = lit ? c.pink : c.pinkDim;
    ctx.fill();
    ctx.lineWidth = lit ? 3 : 1.5;
    ctx.strokeStyle = lit ? c.white : c.pink;
    ctx.stroke();
  }

  sim.table.targets.forEach((t, i) => {
    const down = sim.down[i] as boolean;
    ctx.fillStyle = down ? c.greenDim : c.green;
    ctx.fillRect(t.face === 1 ? t.x - 3 : t.x - (down ? -1 : 1), t.y0, down ? 2 : 4, t.y1 - t.y0);
    if (!down) {
      ctx.fillStyle = c.white;
      ctx.fillRect(t.face === 1 ? t.x : t.x - 1, t.y0, 1, t.y1 - t.y0);
    }
  });

  sim.table.bumpers.forEach((b, i) => {
    const glow = sim.bumperGlow[i] as number;
    const r = b.r + (glow > 5 ? 2 : 0);
    disc(ctx, b.x, b.y, r + 1, c.dark);
    disc(ctx, b.x, b.y, r, glow > 0 ? c.white : c.pink);
    disc(ctx, b.x, b.y, r - 3, c.dark);
    disc(ctx, b.x, b.y, r - 5, glow > 0 ? c.gold : c.pinkDim);
    drawText(ctx, '100', b.x + 0.5, b.y - 3, { color: glow > 0 ? c.dark : c.white, align: 'center' });
  });

  for (const f of sim.flippers) drawFlipper(ctx, f, f.prev + (f.angle - f.prev) * alpha, c);

  // Plunger.
  const pull = sim.ball === 'ready' ? sim.charge * 8 : 0;
  ctx.fillStyle = c.rail;
  ctx.fillRect(LANE_X - 4, REST_Y + BALL_R + pull, 8, 3);
  ctx.fillStyle = c.railDim;
  for (let y = REST_Y + BALL_R + 4 + pull; y < VIEW_H; y += 3) ctx.fillRect(LANE_X - 3, y, 6, 1);
  if (sim.ball === 'ready') {
    if (sim.charge > 0) {
      ctx.fillStyle = c.gold;
      const h = Math.round(60 * sim.charge);
      ctx.fillRect(LANE_X - 2, REST_Y - 14 - h, 4, h);
    } else if (sim.tick % 40 < 26 && !sim.over) {
      drawText(ctx, touch ? 'HOLD ANYWHERE TO LAUNCH' : 'HOLD SPACE TO LAUNCH', MID, 186, { color: c.gold, align: 'center', outline: c.dark });
    }
  } else if (sim.ball === 'drained' && !sim.over) {
    drawText(ctx, `DRAINED ${Math.ceil(sim.penalty / 60)}`, MID, 186, { color: c.pink, align: 'center', outline: c.dark });
  }

  if (ghost && (ghost.s & S_LIVE) !== 0 && !ghost.ended) {
    ctx.globalAlpha = 0.45;
    disc(ctx, ghost.x, ghost.y, BALL_R, c.ghost);
    ctx.globalAlpha = 0.8;
    drawText(ctx, ghost.tag || 'GHOST', ghost.x, ghost.y - 15, { color: c.ghost, align: 'center' });
    ctx.globalAlpha = 1;
  }

  if (sim.ball !== 'drained') {
    const x = snap(sim.px + (sim.x - sim.px) * alpha);
    const y = snap(sim.py + (sim.y - sim.py) * alpha);
    disc(ctx, x, y, BALL_R, c.ballDark);
    disc(ctx, x - 0.5, y - 0.5, BALL_R - 1, c.ball);
    ctx.fillStyle = c.white;
    ctx.fillRect(x - 2.5, y - 3, 2, 1.5);
  }

  sim.particles.draw(ctx, c);
  for (const p of sim.popups) {
    const x = Math.max(34, Math.min(RIGHT - 34, p.x));
    drawText(ctx, p.text, x, p.y - p.age * 0.35, { color: c.gold, align: 'center', outline: c.dark });
  }
  if (sim.multTicks > 0) {
    drawText(ctx, `${sim.mult}X`, 3, 5, { color: sim.multTicks < 120 && sim.tick % 16 < 8 ? c.goldDim : c.gold, scale: 3 });
  }
}

/** Filled circle in whole half-pixels, so edges stay hard like the sprites. */
function disc(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string): void {
  ctx.fillStyle = color;
  for (let y = -r + 0.25; y < r; y += 0.5) {
    const half = Math.round(Math.sqrt(r * r - y * y) * 2) / 2;
    ctx.fillRect(cx - half, cy + y - 0.25, half * 2, 0.5);
  }
}

function drawFlipper(ctx: CanvasRenderingContext2D, f: Flipper, angle: number, c: Colors): void {
  const tip = flipperTip(f, angle);
  ctx.lineCap = 'round';
  for (const [w, color] of [[FLIP_R * 2 + 1.5, c.dark], [FLIP_R * 2, c.flipper], [2, c.gold]] as const) {
    ctx.beginPath();
    ctx.moveTo(f.x, f.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.lineWidth = w;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  disc(ctx, f.x, f.y, 2, c.white);
}
