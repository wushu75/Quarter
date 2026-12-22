import { drawText } from '../../engine/font';
import { palette } from '../../engine/skins';
import type { SkinId, Tok } from '../../engine/skins';
import { bake, mirror, snap, spriteFrom, stand } from '../../engine/sprites';
import type { Sprite } from '../../engine/sprites';
import { VIEW_H, VIEW_W } from '../../engine/types';
import type { GhostView, RenderOptions } from '../../engine/types';
import { GATE_HALF, PX_PER_M } from './course';
import type { Obstacle } from './course';
import { CLEAR_M, S_AIR, YETI_M } from './sim';
import type { DownhillSim } from './sim';

/** Where the skier sits on screen; most of the view is what lies ahead. */
const SKIER_Y = 96;

const COLORS = {
  snow: ['#f4f8ff', 3, 0],
  shade: ['#d5e0f0', 2, 1],
  track: ['#c3d1e6', 2, 1],
  spray: ['#a9c3e2', 2, 3],
  ink: ['#182038', 0, 0],
  rim: ['#182038', 0, 2],
  pine: ['#1f7a3d', 1, 3],
  pineLit: ['#35a457', 2, 4],
  pineDark: ['#12532a', 0, 2],
  cap: ['#ffffff', 3, 5],
  trunk: ['#6b4423', 0, 2],
  rock: ['#868e9c', 1, 2],
  rockLit: ['#b9c0cb', 2, 3],
  rockDark: ['#565d6b', 0, 1],
  red: ['#e0312d', 1, 5],
  blue: ['#2457d6', 0, 4],
  skin: ['#f3bd8e', 3, 5],
  jacket: ['#e0312d', 1, 4],
  pants: ['#24336b', 0, 3],
  ski: ['#7a2bd0', 0, 5],
  fur: ['#dfe7f2', 3, 5],
  furDark: ['#9fb0c9', 2, 3],
  maw: ['#a01225', 0, 1],
  done: ['#9fb0c9', 2, 2],
  label: ['#1238a8', 0, 5],
} satisfies Record<string, Tok>;

const colorsFor = palette(COLORS);

const STRAIGHT = [
  '.....hhh.....', '....hhhhh....', '....fffff....', '....fkfkf....', '.....fff.....', '...jjjjjjj...',
  '..jjjjjjjjj..', '.gj.jjjjj.jg.', '.k..jjjjj..k.', '.k..ppppp..k.', '.k..pp.pp..k.', '....pp.pp....',
  '....s...s....', '....s...s....', '....s...s....', '....s...s....',
];
const LEAN = [
  '......hhh....', '.....hhhhh...', '.....fffff...', '.....ffkfk...', '......fff....', '....jjjjjj...',
  '..gjjjjjjjj..', '.k..jjjjj.jg.', 'k..jjjjj...k.', '...ppppp....k', '...pp.pp.....', '..pp..pp.....',
  '..s...s......', '...s...s.....', '....ss..ss...', '......s...s..',
];
const HARD = [
  '.......hhh...', '......hhhhh..', '......fffff..', '......fffkk..', '.....jfff....', '...jjjjjjj...',
  '.gjjjjjjjjjg.', 'k...jjjjj..k.', '...jjjjj....k', '..ppppp......', '..pppppp.....', '...ppppp.....',
  'ss..pp.pp....', '..sss..sss...', '.....sss..sss', '........ss...',
];
const TUMBLE = [
  's...........s', '.s...hh....s.', '..s.hhhh..s..', '...sffff.s...', '....skk.s....', '..g.jsfs..g..',
  '..jjjjsjjjj..', '...jjs.sjj...', '...js.j.sj...', '..ppjjjjjpp..', '..pp.ppp.pp..', '...p.....p...',
];
const YETI_RUN = [
  '.......wwwwww.......', '......wwwwwwww......', '.....wwkwwwwkww.....', '.....wwwwwwwwww.....', '.....wwrrrrrrww.....',
  '.....wwtrttrtww.....', 'ww....wwwwwwww....ww', 'www.wwwwwwwwwwww.www', '.wwwwwwwwwwwwwwwwww.', '..wwwwwwddddwwwwww..',
  '....wwwddddddwww....', '....wwwddddddwww....', '....wwwwddddwwww....', '....wwwwwwwwwwww....', '....wwwwwwwwwwww....',
  '....wwww....wwww....', '....wwww....www.....', '...wwww......www....', '...ddd........dd....', '..ddd...............',
];
const YETI_LUNGE = [
  'ww................ww', 'www....wwwwww....www', '.www..wwwwwwww..www.', '.www.wkkwwwwkkw.www.', '..wwwwwwkwwkwwwwww..',
  '..wwwwrrrrrrrrwwww..', '...wwwrtrttrtrwww...', '...wwwrrrrrrrrwww...', '....wwrtrttrtrww....', '....wwwrrrrrrwww....',
  '....wwwwddddwwww....', '....wwwddddddwww....', '....wwwddddddwww....', '....wwwwwwwwwwww....', '....wwwwwwwwwwww....',
  '....wwww....wwww....', '....wwww....wwww....', '...wwww......wwww...', '..dddd........dddd..',
];
const BOULDER = [
  '......llll......', '....lllllrrr....', '...lllrrrrrrr...', '..llrrrrrrrrrr..', '.llrrrrrrrrrrdd.', '.lrrrrrrrrrrddd.',
  'lrrrrrdrrrrrdddd', 'rrrrrddrrrrddddd', 'rrrrrrrrrrdddddd', '.ddddddddddddd..',
];

interface Art {
  /** Poses from hard left to hard right. */
  skier: Sprite[];
  tumble: Sprite;
  pines: Sprite[];
  boulder: Sprite;
  mogul: Sprite;
  yetiRun: Sprite[];
  yetiLunge: Sprite;
}

const artCache = new Map<SkinId, Art>();

function artFor(skin: SkinId): Art {
  const hit = artCache.get(skin);
  if (hit) return hit;
  const c = colorsFor(skin);
  const skierInk = { h: c.blue, f: c.skin, k: c.ink, j: c.jacket, p: c.pants, s: c.ski, g: c.blue };
  const yetiInk = { w: c.fur, k: c.ink, r: c.maw, t: c.cap, d: c.furDark };
  const rockInk = { l: c.rockLit, r: c.rock, d: c.rockDark };
  const skier = (rows: string[]): Sprite => spriteFrom(rows, skierInk, skin === 'win95' ? undefined : c.rim);
  const art: Art = {
    skier: [skier(mirror(HARD)), skier(mirror(LEAN)), skier(STRAIGHT), skier(LEAN), skier(HARD)],
    tumble: skier(TUMBLE),
    pines: [[19, 30], [17, 25], [21, 34]].map(([w, h]) => pine(w as number, h as number, c)),
    boulder: spriteFrom(BOULDER, rockInk, c.rim),
    mogul: bake(22, 8, (ctx) => {
      ctx.fillStyle = c.track;
      ctx.fillRect(3, 1, 16, 1);
      ctx.fillRect(1, 2, 20, 4);
      ctx.fillStyle = c.cap;
      ctx.fillRect(4, 1, 13, 1);
      ctx.fillRect(3, 2, 10, 1);
      ctx.fillStyle = c.furDark;
      ctx.fillRect(2, 5, 18, 1);
      ctx.fillRect(5, 6, 12, 1);
    }),
    yetiRun: [spriteFrom(YETI_RUN, yetiInk, c.rim), spriteFrom(mirror(YETI_RUN), yetiInk, c.rim)],
    yetiLunge: spriteFrom(YETI_LUNGE, yetiInk, c.rim),
  };
  artCache.set(skin, art);
  return art;
}

function pine(w: number, h: number, c: ReturnType<typeof colorsFor>): Sprite {
  return bake(w + 2, h, (ctx) => {
    const mid = (w + 1) / 2;
    ctx.fillStyle = c.trunk;
    ctx.fillRect(mid - 1.5, h - 5, 4, 5);
    const crown = h - 4;
    for (let tier = 0; tier < 3; tier++) {
      const top = Math.floor((crown * tier) / 3.6);
      const rows = Math.floor(crown - top - (2 - tier) * (crown / 4.6));
      const reach = (w / 2) * (0.6 + tier * 0.2);
      for (let y = 0; y < rows; y++) {
        const half = Math.max(0, Math.floor((reach * (y + 1)) / rows));
        const line = top + y;
        ctx.fillStyle = c.rim;
        ctx.fillRect(mid - half - 1, line, half * 2 + 3, 1);
        ctx.fillStyle = c.pine;
        ctx.fillRect(mid - half, line, half * 2 + 1, 1);
        ctx.fillStyle = c.pineLit;
        ctx.fillRect(mid - half, line, Math.max(1, Math.floor(half * 0.7)), 1);
        ctx.fillStyle = c.pineDark;
        ctx.fillRect(mid + Math.ceil(half * 0.5), line, Math.floor(half * 0.5) + 1, 1);
        if (y < 3 || (y === rows - 2 && half > 2)) {
          ctx.fillStyle = c.cap;
          ctx.fillRect(mid - half, line, y < 3 ? half + 1 : 3, 1);
        }
      }
    }
  });
}

export function renderDownhill(ctx: CanvasRenderingContext2D, sim: DownhillSim, opts: RenderOptions): void {
  const { alpha, skin, ghost } = opts;
  const c = colorsFor(skin);
  const art = artFor(skin);
  const x = sim.px + (sim.x - sim.px) * alpha;
  const y = sim.py + (sim.y - sim.py) * alpha;
  const cam = snap(y - SKIER_Y);

  ctx.fillStyle = c.snow;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawSnowTexture(ctx, cam, c.shade);
  drawMarkers(ctx, cam, c);

  const visible: Obstacle[] = [];
  for (let i = Math.max(0, sim.first - 14); i < sim.course.length; i++) {
    const o = sim.course[i] as Obstacle;
    if (o.y - cam > VIEW_H + 38) break;
    if (o.y - cam > -4) visible.push(o);
  }

  // Tracks and moguls lie flat, so they go under everything that stands up.
  for (const o of visible) if (o.kind === 'mogul') ctx.drawImage(art.mogul, o.x - 11, snap(o.y - cam - 4));

  const yeti = sim.yeti;
  const yetiY = yeti.py + (yeti.y - yeti.py) * alpha;
  let skierDone = false;
  let yetiDone = yeti.mode === 'none';
  const drawSkier = (): void => {
    skierDone = true;
    if (yeti.mode === 'feast') return;
    if (ghost && !sim.over) drawGhost(ctx, ghost, cam, art, c);
    if (sim.over === 'crash') {
      stand(ctx, art.tumble, x, y - cam + 3);
      return;
    }
    const lift = sim.lift;
    if (lift > 0) {
      ctx.fillStyle = c.track;
      ctx.fillRect(snap(x - 5), snap(y - cam), 10, 2);
    }
    stand(ctx, art.skier[sim.pose + 2] as Sprite, x, y - cam + 3 - lift);
  };
  const drawYeti = (): void => {
    yetiDone = true;
    const yx = yeti.px + (yeti.x - yeti.px) * alpha;
    const sy = yetiY - cam + 3;
    const attacking = yeti.mode === 'lunge' || yeti.mode === 'windup' || yeti.mode === 'feast';
    const shake = yeti.mode === 'windup' ? (sim.tick % 4 < 2 ? -1 : 1) : 0;
    const run = art.yetiRun[Math.floor(sim.tick / 6) % 2] as Sprite;
    stand(ctx, attacking ? art.yetiLunge : run, yx + shake, sy);
    if (yeti.mode === 'windup') drawText(ctx, '!', yx, sy - 44, { color: c.red, scale: 3, align: 'center', outline: c.snow });
  };

  for (const o of visible) {
    if (!yetiDone && o.y > yetiY) drawYeti();
    if (!skierDone && o.y > y) drawSkier();
    const sy = o.y - cam;
    if (o.kind === 'pine') stand(ctx, art.pines[o.v] as Sprite, o.x, sy + 3);
    else if (o.kind === 'boulder') stand(ctx, art.boulder, o.x, sy + 4);
    else if (o.kind === 'gate') drawGate(ctx, o, sy, sim.passed.has(o), c);
  }
  if (!skierDone) drawSkier();
  if (!yetiDone) drawYeti();
  sim.particles.draw(ctx, c, cam);
  if (ghost && !sim.over) drawGhostPointer(ctx, ghost, cam, c);
}

/** A fixed scatter of dimples that scrolls with the slope. */
function drawSnowTexture(ctx: CanvasRenderingContext2D, cam: number, color: string): void {
  ctx.fillStyle = color;
  const cell = 32;
  for (let row = Math.floor(cam / cell); row * cell < cam + VIEW_H; row++) {
    for (let col = 0; col < 8; col++) {
      const h = Math.imul(row * 73856093 ^ col * 19349663, 0x5bd1e995) >>> 8;
      ctx.fillRect(col * 30 + (h % 26), row * cell + ((h >> 5) % 28) - cam, 3 + (h % 5), 1);
    }
  }
}

function drawMarkers(ctx: CanvasRenderingContext2D, cam: number, c: ReturnType<typeof colorsFor>): void {
  const every = 250 * PX_PER_M;
  for (let i = Math.max(1, Math.ceil(cam / every)); i * every < cam + VIEW_H; i++) {
    const m = i * 250;
    const y = i * every - cam;
    const special = m === CLEAR_M || m === YETI_M;
    ctx.fillStyle = special ? c.red : c.track;
    for (let x = 0; x < VIEW_W; x += 8) ctx.fillRect(x, y, 4, special ? 2 : 1);
    const label = m === CLEAR_M ? '2000M DAILY CLEAR' : m === YETI_M ? '1500M YETI COUNTRY' : `${m}M`;
    drawText(ctx, label, special ? VIEW_W / 2 : 5, y + 4, { color: special ? c.red : c.label, align: special ? 'center' : 'left' });
  }
}

function drawGate(ctx: CanvasRenderingContext2D, o: Obstacle, sy: number, passed: boolean, c: ReturnType<typeof colorsFor>): void {
  const flag = passed ? c.done : o.v ? c.blue : c.red;
  ctx.fillStyle = flag;
  for (let x = -GATE_HALF + 4; x < GATE_HALF - 2; x += 6) ctx.fillRect(o.x + x, snap(sy), 3, 1);
  for (const side of [-1, 1]) {
    const px = o.x + side * GATE_HALF;
    ctx.fillStyle = c.rim;
    ctx.fillRect(px - 0.5, snap(sy - 17), 1.5, 18);
    ctx.fillStyle = flag;
    ctx.fillRect(side < 0 ? px + 1 : px - 8.5, snap(sy - 17), 8, 6);
  }
}

function drawGhost(ctx: CanvasRenderingContext2D, ghost: GhostView, cam: number, art: Art, c: ReturnType<typeof colorsFor>): void {
  const sy = ghost.y - cam;
  if (sy < -6 || sy > VIEW_H + 20) return;
  const airborne = (ghost.s & S_AIR) !== 0;
  const sprite = ghost.ended ? art.tumble : art.skier[Math.min(4, ghost.s & 7)] ?? art.tumble;
  ctx.globalAlpha = 0.45;
  stand(ctx, sprite, ghost.x, sy + 3 - (airborne ? 9 : 0));
  ctx.globalAlpha = 0.85;
  drawText(ctx, ghost.tag || 'GHOST', ghost.x, sy - 26, { color: c.label, align: 'center' });
  ctx.globalAlpha = 1;
}

/** When the ghost is off screen, an arrow at the edge still shows its line. */
function drawGhostPointer(ctx: CanvasRenderingContext2D, ghost: GhostView, cam: number, c: ReturnType<typeof colorsFor>): void {
  const sy = ghost.y - cam;
  const above = sy < -6;
  if (!above && sy <= VIEW_H + 4) return;
  const x = Math.max(20, Math.min(VIEW_W - 20, ghost.x));
  ctx.fillStyle = c.label;
  for (let i = 0; i < 4; i++) ctx.fillRect(x - i, above ? 30 + i : VIEW_H - 5 - i, i * 2 + 1, 1);
  drawText(ctx, ghost.tag || 'GHOST', x, above ? 36 : VIEW_H - 17, { color: c.label, align: 'center' });
}
