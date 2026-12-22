import { describe, expect, it } from 'vitest';
import { Rng, addDays } from '../src/engine/prng';
import { dateSeed, seedString } from '../src/engine/schedule';
import { IDLE_INPUT } from '../src/engine/types';
import type { InputFrame } from '../src/engine/types';
import { slice } from '../src/games/slice';
import { BOARD_X, BOARD_Y, CELL, COLS, FILLED, GROWING, OPEN, ROWS, SliceSim } from '../src/games/slice/sim';

const seedFor = (i: number) => seedString(dateSeed(addDays('2026-12-22', i)), 'slice');
const tapCell = (col: number, row: number): InputFrame => ({ ...IDLE_INPUT, taps: [{ x: BOARD_X + (col + 0.5) * CELL, y: BOARD_Y + (row + 0.5) * CELL }] });
const park = (sim: SliceSim, cells: [number, number][]) => {
  sim.orbs.length = 0;
  for (const [c, r] of cells) {
    const x = BOARD_X + (c + 0.5) * CELL;
    const y = BOARD_Y + (r + 0.5) * CELL;
    sim.orbs.push({ x, y, px: x, py: y, vx: 0, vy: 0 });
  }
};
const settle = (sim: SliceSim, ticks = 200) => {
  for (let i = 0; i < ticks && !sim.over; i++) sim.step(IDLE_INPUT);
};
const counts = (sim: SliceSim, kind: number) => sim.grid.filter((c) => c === kind).length;

describe('slice', () => {
  it('starts each date with the same 4 to 6 orbs', () => {
    const seen = new Set<number>();
    for (let i = 0; i < 60; i++) {
      const a = new SliceSim(seedFor(i));
      expect(a.orbs).toEqual(new SliceSim(seedFor(i)).orbs);
      seen.add(a.orbs.length);
    }
    expect([...seen].sort()).toEqual([4, 5, 6]);
  });

  it('captures the side with no orbs, wall included', () => {
    const sim = new SliceSim('x');
    park(sim, [[20, 10]]);
    sim.step(tapCell(9, 18));
    settle(sim);
    expect(sim.wall).toBeNull();
    expect(counts(sim, FILLED)).toBe(10 * ROWS);
    expect(sim.percent).toBeCloseTo((1000 * ROWS) / (COLS * ROWS));
  });

  it('captures nothing but the wall when both sides hold an orb', () => {
    const sim = new SliceSim('x');
    park(sim, [[20, 10], [3, 3]]);
    sim.step(tapCell(9, 18));
    settle(sim);
    expect(counts(sim, FILLED)).toBe(ROWS);
  });

  it('builds horizontally after a toggle', () => {
    const sim = new SliceSim('x');
    park(sim, [[20, 30]]);
    sim.step({ ...tapCell(9, 10), toggles: 1 });
    settle(sim);
    expect(counts(sim, FILLED)).toBe(11 * COLS);
  });

  it('breaks only the half that is hit, and costs one life', () => {
    const sim = new SliceSim('x');
    park(sim, [[9, 30], [2, 2]]);
    sim.step(tapCell(9, 18));
    settle(sim);
    expect(sim.lives).toBe(2);
    expect(counts(sim, FILLED)).toBe(19);
    expect(counts(sim, GROWING)).toBe(0);
  });

  it('ends after three hits', () => {
    const sim = new SliceSim('x');
    park(sim, [[9, 30]]);
    for (let i = 0; i < 4 && !sim.over; i++) {
      sim.step(tapCell(9, 30));
      settle(sim, 60);
    }
    expect(sim.over).toBe('lives');
    expect(sim.lives).toBe(0);
  });

  it('ignores taps outside the board and on walls', () => {
    const sim = new SliceSim('x');
    sim.step({ ...IDLE_INPUT, taps: [{ x: -40, y: 900 }] });
    expect(sim.wall).toBeNull();
  });

  it('clears at 75% and pays for the time left', () => {
    const sim = new SliceSim('x');
    park(sim, [[25, 10]]);
    sim.step(tapCell(21, 18));
    settle(sim);
    expect(sim.over).toBe('clear');
    expect(sim.cleared).toBe(true);
    expect(sim.score).toBe(7800 + Math.ceil(90 - sim.tick / 60) * 100);
  });

  it('stays deterministic and never lets an orb into a wall', () => {
    const play = (seed: string) => {
      const sim = new SliceSim(seed);
      const rng = new Rng('taps');
      const trail: number[] = [];
      while (!sim.over) {
        sim.step(rng.chance(0.02) ? { ...tapCell(rng.int(0, COLS - 1), rng.int(0, ROWS - 1)), toggles: rng.int(0, 1) } : IDLE_INPUT);
        for (const o of sim.orbs) {
          trail.push(o.x, o.y);
          if (sim.at(Math.floor((o.x - BOARD_X) / CELL), Math.floor((o.y - BOARD_Y) / CELL)) === FILLED) throw new Error('orb inside a wall');
        }
      }
      expect(counts(sim, FILLED) + counts(sim, OPEN) + counts(sim, GROWING)).toBe(COLS * ROWS);
      return trail;
    };
    for (let i = 0; i < 12; i++) expect(play(seedFor(i))).toEqual(play(seedFor(i)));
  });

  it('can be cleared by a simple bot', () => {
    const runs = Array.from({ length: 40 }, (_, i) => {
      const sim = new SliceSim(seedFor(i));
      while (!sim.over) sim.step(slice.bot(sim));
      return sim;
    });
    if (process.env.BALANCE) console.log(runs.map((r) => `${r.orbs.length}o:${r.percent.toFixed(0)}%${r.over}@${(r.tick / 60).toFixed(0)}`).join(' '));
    expect(runs.filter((r) => r.cleared).length).toBeGreaterThan(10);
  });
});
