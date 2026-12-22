import { describe, expect, it } from 'vitest';
import { GhostRecorder, decodeGhost, encodeGhost } from '../src/engine/ghost';
import { Rng, addDays } from '../src/engine/prng';
import { dateSeed, seedString } from '../src/engine/schedule';
import { IDLE_INPUT } from '../src/engine/types';
import { downhill } from '../src/games/downhill';
import { buildCourse } from '../src/games/downhill/course';
import { DownhillSim } from '../src/games/downhill/sim';

const seedFor = (i: number) => seedString(dateSeed(addDays('2026-12-22', i)), 'downhill');
const runBot = (seed: string) => {
  const sim = new DownhillSim(seed);
  while (!sim.over) {
    sim.step(downhill.bot(sim));
    sim.sfx = [];
  }
  return sim;
};

describe('downhill', () => {
  it('builds the same course for a date every time, and a new one each day', () => {
    expect(buildCourse(seedFor(0))).toEqual(buildCourse(seedFor(0)));
    expect(buildCourse(seedFor(0))).not.toEqual(buildCourse(seedFor(1)));
  });

  it('replays identically from the same inputs', () => {
    const play = () => {
      const sim = new DownhillSim(seedFor(3));
      const rng = new Rng('inputs');
      const trail: number[] = [];
      while (!sim.over) {
        sim.step({ ...IDLE_INPUT, steer: rng.range(-1, 1) });
        trail.push(sim.x, sim.y);
      }
      return { trail, over: sim.over };
    };
    expect(play()).toEqual(play());
  });

  it('can be cleared on most days by a simple bot, and never runs past 90 seconds', () => {
    const runs = Array.from({ length: 24 }, (_, i) => runBot(seedFor(i)));
    const summary = runs.map((r) => `${r.score}${r.over}`);
    if (process.env.BALANCE) console.log(summary.join(' '));
    expect(runs.filter((r) => r.cleared).length).toBeGreaterThan(8);
    for (const r of runs) expect(r.tick).toBeLessThanOrEqual(5400);
  });

  it('punishes doing nothing', () => {
    const scores = Array.from({ length: 30 }, (_, i) => {
      const sim = new DownhillSim(seedFor(i));
      while (!sim.over) sim.step(IDLE_INPUT);
      return sim.score;
    });
    if (process.env.BALANCE) console.log('idle', scores.join(' '));
    expect(Math.max(...scores)).toBeLessThan(1500);
  });

  it('packs a real run into a short link', () => {
    const sim = new DownhillSim(seedFor(0));
    const rec = new GhostRecorder();
    rec.sample(0, () => sim.ghostFrame());
    while (!sim.over) {
      sim.step(downhill.bot(sim));
      rec.sample(sim.tick, () => sim.ghostFrame());
    }
    const ghost = {
      game: 'downhill' as const, seed: dateSeed('2026-12-22'), tag: 'BOT', score: sim.score, reason: sim.over!, cleared: sim.cleared,
      endTick: sim.tick, frames: rec.finish(sim.tick, () => sim.ghostFrame()),
    };
    const code = encodeGhost(ghost);
    if (process.env.BALANCE) console.log('chars', code.length, 'ticks', sim.tick);
    expect(code.length).toBeLessThan(4096);
    expect(decodeGhost(code)).toEqual(ghost);
  });
});
