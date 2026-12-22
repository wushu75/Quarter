import { clamp, lerp } from '../../engine/dmath';
import { Rng } from '../../engine/prng';
import { VIEW_W } from '../../engine/types';

export const PX_PER_M = 5;
/** Longer than anyone can ski in 90 seconds, boosts included. */
const COURSE_M = 3600;

export type ObstacleKind = 'pine' | 'boulder' | 'mogul' | 'gate';

export interface Obstacle {
  kind: ObstacleKind;
  x: number;
  y: number;
  /** Sprite variant. */
  v: number;
}

export const GATE_HALF = 21;
export const HIT: Record<'pine' | 'boulder' | 'mogul', { w: number; h: number }> = {
  pine: { w: 4, h: 3 },
  boulder: { w: 7, h: 3 },
  mogul: { w: 9, h: 3 },
};

/**
 * Lays obstacles around a wandering safe line, so every daily course can be
 * finished. The whole course is built up front from the seed alone.
 */
export function buildCourse(seed: string): Obstacle[] {
  const rng = new Rng(seed);
  const out: Obstacle[] = [];
  let y = 330;
  let line = VIEW_W / 2;
  let drift = 0;
  let nextGate = 4;
  const end = COURSE_M * PX_PER_M;

  for (let row = 0; y < end; row++) {
    const hard = clamp(y / PX_PER_M / 2200, 0, 1);
    const gap = lerp(50, 36, hard) * rng.range(0.9, 1.15);
    y += gap;
    const before = line;
    drift = clamp(drift + rng.range(-0.3, 0.3), -0.45, 0.45);
    if (line < 45) drift = Math.abs(drift);
    if (line > VIEW_W - 45) drift = -Math.abs(drift);
    line = clamp(line + drift * gap, 30, VIEW_W - 30);

    const clear = lerp(32, 21, hard);
    const lo = Math.min(before, line) - clear;
    const hi = Math.max(before, line) + clear;
    const place = (kind: ObstacleKind, x: number, oy: number): void => {
      const half = kind === 'boulder' ? 9 : 7;
      if (kind !== 'mogul' && x + half > lo && x - half < hi) return;
      for (let i = out.length - 1; i >= 0 && i > out.length - 9; i--) {
        const o = out[i] as Obstacle;
        if (Math.abs(o.x - x) < 17 && Math.abs(o.y - oy) < 13) return;
      }
      out.push({ kind, x: Math.round(x), y: Math.round(oy), v: rng.int(0, 2) });
    };

    if (row === nextGate) {
      nextGate += rng.int(4, 7);
      out.push({ kind: 'gate', x: Math.round(line), y: Math.round(y), v: row % 2 });
    } else if (row > 6 && rng.chance(0.1)) {
      // A treeline right across the slope, with one way through.
      for (let x = 8; x < VIEW_W; x += 22) place('pine', x + rng.range(-3, 3), y + rng.range(-5, 5));
      continue;
    }
    const tries = Math.floor(lerp(2, 4.6, hard) + rng.next());
    for (let i = 0; i < tries; i++) {
      const roll = rng.next();
      const kind = roll < 0.66 ? 'pine' : roll < 0.87 ? 'boulder' : 'mogul';
      place(kind, rng.range(8, VIEW_W - 8), y + rng.range(-gap * 0.3, gap * 0.3));
    }
  }
  return out.sort((a, b) => a.y - b.y || a.x - b.x);
}
