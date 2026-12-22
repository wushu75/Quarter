import { describe, expect, it } from 'vitest';
import { GhostRecorder, encodeGhost } from '../src/engine/ghost';
import { Rng, addDays } from '../src/engine/prng';
import { dateSeed, seedString } from '../src/engine/schedule';
import { IDLE_INPUT } from '../src/engine/types';
import { bumper } from '../src/games/bumper';
import { BumperSim, DRAIN_TICKS, MAX_SPEED, SUBSTEPS, closest, flipperTip } from '../src/games/bumper/sim';
import { ARC, BALL_R, LEFT, LANE_RIGHT, RIGHT, buildTable } from '../src/games/bumper/table';

const seedFor = (i: number) => seedString(dateSeed(addDays('2026-12-22', i)), 'bumper');
const launch = (sim: BumperSim) => {
  for (let i = 0; i < 20; i++) sim.step({ ...IDLE_INPUT, action: true });
  sim.step(IDLE_INPUT);
};

describe('bumper', () => {
  it('builds the same table for a date, with a target of 20,000 to 30,000', () => {
    const goals = new Set<number>();
    for (let i = 0; i < 60; i++) {
      const table = buildTable(seedFor(i));
      expect(table).toEqual(buildTable(seedFor(i)));
      expect(table.goal).toBeGreaterThanOrEqual(20_000);
      expect(table.goal).toBeLessThanOrEqual(30_000);
      expect(table.bumpers.length).toBeGreaterThanOrEqual(3);
      goals.add(table.goal);
    }
    expect(goals.size).toBeGreaterThan(5);
  });

  it('moves the ball less than its radius per physics step', () => {
    expect(MAX_SPEED / 60 / SUBSTEPS).toBeLessThan(BALL_R / 2);
  });

  it('launches into the playfield even on the lightest tap', () => {
    for (let i = 0; i < 20; i++) {
      const sim = new BumperSim(seedFor(i));
      sim.step({ ...IDLE_INPUT, touching: true });
      sim.step(IDLE_INPUT);
      let entered = false;
      for (let t = 0; t < 180; t++) {
        sim.step(IDLE_INPUT);
        entered ||= sim.x < RIGHT - BALL_R;
      }
      expect(entered).toBe(true);
    }
  });

  it('charges while a finger is held anywhere, and launches on release', () => {
    const sim = new BumperSim(seedFor(0));
    // A finger on the left half of the screen, far from the plunger.
    for (let i = 0; i < 30; i++) sim.step({ ...IDLE_INPUT, touching: true, left: true, pointer: { x: 20, y: 60 } });
    expect(sim.ball).toBe('ready');
    expect(sim.charge).toBeGreaterThan(0.5);
    sim.step(IDLE_INPUT);
    expect(sim.ball).toBe('live');
  });

  it('never lets the ball through a wall, and replays identically', () => {
    const play = (i: number) => {
      const sim = new BumperSim(seedFor(i));
      const rng = new Rng(`mash${i}`);
      const trail: number[] = [];
      let left = false, right = false;
      while (!sim.over) {
        if (rng.chance(0.08)) left = !left;
        if (rng.chance(0.08)) right = !right;
        sim.step({ ...IDLE_INPUT, left, right, action: sim.ball === 'ready' && sim.charge < 0.5 });
        trail.push(sim.x, sim.y, sim.score);
        if (sim.ball !== 'live') continue;
        const inArch = sim.y >= ARC.y || Math.hypot(sim.x - ARC.x, sim.y - ARC.y) <= ARC.r;
        if (sim.x < LEFT || sim.x > LANE_RIGHT || !inArch) throw new Error(`escaped at ${sim.x},${sim.y}`);
      }
      return trail;
    };
    for (let i = 0; i < 25; i++) expect(play(i)).toEqual(play(i));
  });

  it('never leaves the ball stuck', () => {
    for (let i = 0; i < 25; i++) {
      const sim = new BumperSim(seedFor(i));
      launch(sim);
      let ticks = 0;
      while (sim.ball === 'live' && !sim.over) {
        sim.step(IDLE_INPUT);
        ticks++;
      }
      expect(ticks).toBeLessThan(60 * 60);
    }
  });

  it('charges two seconds for a drain, then offers a new ball', () => {
    const sim = new BumperSim(seedFor(0));
    launch(sim);
    while (sim.ball === 'live') sim.step(IDLE_INPUT);
    expect(sim.ball).toBe('drained');
    let waited = 0;
    while (sim.ball === 'drained') {
      sim.step(IDLE_INPUT);
      waited++;
    }
    expect(waited).toBe(DRAIN_TICKS);
    expect(sim.ball).toBe('ready');
  });

  it('flips a resting ball back up the table', () => {
    for (const side of [0, 1] as const) {
      const sim = new BumperSim(seedFor(1));
      const f = sim.flippers[side];
      const tip = flipperTip(f, f.angle);
      sim.ball = 'live';
      sim.x = f.x + (tip.x - f.x) * 0.7;
      sim.y = f.y + (tip.y - f.y) * 0.7 - 10;
      sim.vx = sim.vy = 0;
      let top = sim.y;
      for (let i = 0; i < 70; i++) {
        sim.step({ ...IDLE_INPUT, left: side === 0, right: side === 1 });
        top = Math.min(top, sim.y);
      }
      expect(top).toBeLessThan(190);
    }
  });

  it('finds the closest point on a segment', () => {
    expect(closest(0, 0, 10, 0, 4, 5)).toEqual({ x: 4, y: 0 });
    expect(closest(0, 0, 10, 0, -4, 5)).toEqual({ x: 0, y: 0 });
  });

  it('lasts the full 90 seconds, with a target a bot reaches on some days', () => {
    const sizes: number[] = [];
    const runs = Array.from({ length: 40 }, (_, i) => {
      const sim = new BumperSim(seedFor(i));
      const rec = new GhostRecorder();
      rec.sample(0, () => sim.ghostFrame());
      let drains = 0;
      while (!sim.over) {
        const was = sim.ball;
        sim.step(bumper.bot(sim));
        if (was === 'live' && sim.ball === 'drained') drains++;
        sim.sfx = [];
        rec.sample(sim.tick, () => sim.ghostFrame());
      }
      expect(sim.tick).toBe(5400);
      sizes.push(encodeGhost({ game: 'bumper', seed: dateSeed('2026-12-22'), tag: '', score: sim.score, reason: 'time', cleared: sim.cleared, endTick: sim.tick, frames: rec.finish(sim.tick, () => sim.ghostFrame()) }).length);
      return { sim, drains };
    });
    if (process.env.BALANCE) console.log(runs.map(({ sim, drains }) => `${sim.score}/${sim.goal / 1000}k d${drains}`).join('  '), 'max link', Math.max(...sizes));
    expect(Math.max(...sizes)).toBeLessThan(5500);
    const wins = runs.filter(({ sim }) => sim.cleared).length;
    expect(wins).toBeGreaterThan(4);
    expect(wins).toBeLessThan(36);
  });
});
