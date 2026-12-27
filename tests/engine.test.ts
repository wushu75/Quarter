import { describe, expect, it } from 'vitest';
import { dcos, dsin } from '../src/engine/dmath';
import { GhostRecorder, cleanTag, decodeGhost, encodeGhost, fromBase64Url, ghostFromHash, ghostHash, sampleGhost, toBase64Url } from '../src/engine/ghost';
import type { Ghost } from '../src/engine/ghost';
import { Accumulator, RUN_TICKS } from '../src/engine/loop';
import { EPOCH_DATE, Rng, addDays, dayIndex, formatPuzzleNumber, hashString, isValidDateString, msUntilNextUtcDay, mulberry32, puzzleNumber, utcDateString } from '../src/engine/prng';
import { dailyGame, dateSeed, seedString } from '../src/engine/schedule';
import { emptySave, isNewcomer, liveStreak, markBriefSeen, needsBrief, parseSave, quartersLeft, recordRun, showsHowItWorks, spendQuarter } from '../src/engine/storage';

describe('prng', () => {
  it('produces a pinned sequence, so a code change cannot silently alter every level', () => {
    const next = mulberry32(hashString('2026-12-22:downhill'));
    expect(hashString('2026-12-22:downhill')).toMatchInlineSnapshot(`1176345744`);
    expect([next(), next(), next()]).toMatchInlineSnapshot(`
      [
        0.4684805921278894,
        0.5928528832737356,
        0.719609112245962,
      ]
    `);
  });

  it('repeats exactly for one seed and differs between seeds', () => {
    const draw = (seed: string): number[] => Array.from({ length: 500 }, ((r) => () => r.next())(new Rng(seed)));
    expect(draw('a')).toEqual(draw('a'));
    expect(draw('2026-12-22')).not.toEqual(draw('2026-12-23'));
  });

  it('stays in range and is roughly uniform', () => {
    const rng = new Rng('spread');
    const buckets = new Array<number>(10).fill(0);
    for (let i = 0; i < 20_000; i++) buckets[rng.int(0, 9)]!++;
    for (const n of buckets) expect(Math.abs(n - 2000)).toBeLessThan(250);
  });
});

describe('dates and rotation', () => {
  it('uses UTC whatever the local timezone', () => {
    expect(utcDateString(new Date('2026-12-22T23:59:59.999Z'))).toBe('2026-12-22');
    expect(utcDateString(new Date('2026-12-23T01:00:00+02:00'))).toBe('2026-12-22');
    expect(msUntilNextUtcDay(new Date('2026-12-22T23:59:59Z'))).toBe(1000);
  });

  it('numbers puzzles in sequence from the epoch', () => {
    expect(puzzleNumber(EPOCH_DATE)).toBe(1);
    for (let i = 0; i < 800; i++) expect(puzzleNumber(addDays(EPOCH_DATE, i))).toBe(i + 1);
    expect(formatPuzzleNumber(1)).toBe('001');
    expect(formatPuzzleNumber(1234)).toBe('1234');
  });

  it('rejects dates that do not exist', () => {
    expect(isValidDateString('2028-02-29')).toBe(true);
    for (const bad of ['2026-02-30', '2026-13-01', '26-1-1', '']) expect(isValidDateString(bad)).toBe(false);
  });

  it('rotates games by UTC weekday', () => {
    // 2026-12-21 is a Monday.
    const week = Array.from({ length: 7 }, (_, i) => dailyGame(addDays('2026-12-21', i)));
    expect(week).toEqual(['downhill', 'slice', 'bumper', 'downhill', 'bumper', 'slice', 'downhill']);
    expect(dailyGame('2027-01-04')).toBe(dailyGame('2026-12-21'));
  });

  it('gives practice layouts a different seed from the daily', () => {
    const n = dayIndex('2026-12-22');
    expect(seedString(dateSeed('2026-12-22'), 'slice')).toBe('2026-12-22:slice');
    expect(seedString({ kind: 'practice', n }, 'slice')).not.toBe(seedString(dateSeed('2026-12-22'), 'slice'));
  });
});

describe('fixed timestep', () => {
  it.each([30, 60, 90, 120, 144, 165])('runs 5400 ticks in 90 seconds at %i Hz', (hz) => {
    const acc = new Accumulator();
    let ticks = 0;
    for (let i = 0; i < hz * 90; i++) ticks += acc.advance(1000 / hz);
    expect(Math.abs(ticks - RUN_TICKS)).toBeLessThanOrEqual(1);
  });

  it('does not spiral after a long stall', () => {
    expect(new Accumulator().advance(60_000)).toBeLessThanOrEqual(6);
  });
});

it('deterministic trig matches Math to 1e-7', () => {
  for (let a = -20; a < 20; a += 0.013) {
    expect(Math.abs(dsin(a) - Math.sin(a))).toBeLessThan(1e-7);
    expect(Math.abs(dcos(a) - Math.cos(a))).toBeLessThan(1e-7);
  }
});

function makeGhost(seed: string, endTick = RUN_TICKS): Ghost {
  const rng = new Rng(seed);
  const rec = new GhostRecorder();
  let x = 120, y = 0, vx = 0, v = 0;
  const read = () => ({ x: Math.round(x), y: Math.round(y), s: vx > 1 ? 2 : vx < -1 ? 1 : 0, v });
  rec.sample(0, read);
  for (let t = 1; t <= endTick; t++) {
    vx = Math.max(-3, Math.min(3, vx + rng.range(-0.2, 0.2)));
    x = Math.max(8, Math.min(232, x + vx));
    y += 1.5 + t / 2500;
    if (rng.chance(0.01)) v += rng.int(1, 50);
    rec.sample(t, read);
  }
  return {
    game: 'downhill', seed: dateSeed('2026-12-22'), tag: 'ACE', score: 1840, reason: 'crash', cleared: false,
    endTick, frames: rec.finish(endTick, read),
  };
}

describe('ghosts', () => {
  it.each([1, 3, 4, 5, 777, 5399, RUN_TICKS])('round-trips exactly for a run of %i ticks', (ticks) => {
    const ghost = makeGhost(`g${ticks}`, ticks);
    const code = encodeGhost(ghost);
    expect(decodeGhost(code)).toEqual(ghost);
    expect(encodeGhost(decodeGhost(code)!)).toBe(code);
  });

  it('round-trips extreme values and every kind of metadata', () => {
    const base = makeGhost('meta', 4);
    const ghost: Ghost = {
      ...base, game: 'bumper', seed: { kind: 'practice', n: -2_000_000_000 }, tag: '', reason: 'quit', cleared: true, score: 4_000_000_000,
      frames: [{ x: -500_000, y: 500_000, s: 255, v: 500_000 }, { x: 500_000, y: -500_000, s: 0, v: 0 }],
    };
    // Second differences of these jumps exceed what play can produce, so keep them in the coder's range.
    ghost.frames = ghost.frames.map((f) => ({ ...f, x: f.x / 4, y: f.y / 4 }));
    expect(decodeGhost(encodeGhost(ghost))).toEqual(ghost);
  });

  it('fits a full 90 second run in a few kilobytes of URL', () => {
    expect(encodeGhost(makeGhost('size')).length).toBeLessThan(4096);
  });

  it('survives a URL hash and rejects damaged links', () => {
    const ghost = makeGhost('hash', 900);
    const hash = ghostHash(ghost);
    expect(hash).toMatch(/^#g=[A-Za-z0-9_-]+$/);
    expect(ghostFromHash(hash)).toEqual(ghost);
    const flipped = hash.slice(0, 60) + (hash[60] === 'A' ? 'B' : 'A') + hash.slice(61);
    for (const bad of ['', '#', '#g=', '#g=!!!', '#x=abc', hash.slice(0, -5), flipped, `#g=${'A'.repeat(30_000)}`]) {
      expect(ghostFromHash(bad)).toBeNull();
    }
  });

  it('never throws on random input', () => {
    const rng = new Rng('fuzz');
    for (let i = 0; i < 400; i++) {
      const bytes = Uint8Array.from({ length: rng.int(0, 200) }, () => rng.int(0, 255));
      expect(decodeGhost(toBase64Url(bytes))).toBeNull();
      expect(fromBase64Url(toBase64Url(bytes))).toEqual(bytes);
    }
  });

  it('plays back through the recorded positions and holds at the end', () => {
    const ghost = makeGhost('play', 401);
    ghost.frames.forEach((f, i) => {
      const at = sampleGhost(ghost, Math.min(i * 4, 401));
      expect(at.x).toBeCloseTo(f.x);
      expect(at.y).toBeCloseTo(f.y);
    });
    expect(sampleGhost(ghost, 9999).ended).toBe(true);
  });

  it.each([0, 1, 3, 4, 8, 9])('stays decodable when a run stops on tick %i before that tick is sampled', (end) => {
    // The session skips sampling on the final tick and calls finish() instead.
    const rec = new GhostRecorder();
    const read = () => ({ x: 1, y: 2, s: 0, v: 0 });
    for (let t = 0; t < Math.max(1, end); t++) rec.sample(t, read);
    const ghost: Ghost = { ...makeGhost('end', 4), endTick: end, frames: rec.finish(end, read) };
    expect(decodeGhost(encodeGhost(ghost))).toEqual(ghost);
  });

  it('cleans arcade tags', () => {
    expect(cleanTag('a<c e!')).toBe('ACE');
  });
});

describe('three quarters and streaks', () => {
  const run = (date: string, score: number, cleared = false) => ({ date, game: 'downhill' as const, score, reason: 'crash' as const, cleared, ghostCode: `c${score}` });

  it('allows three tries per UTC day, then resets', () => {
    let save = emptySave();
    for (let left = 2; left >= 0; left--) {
      save = spendQuarter(save, '2026-12-22', 'slice')!;
      expect(quartersLeft(save, '2026-12-22')).toBe(left);
    }
    expect(spendQuarter(save, '2026-12-22', 'slice')).toBeNull();
    expect(quartersLeft(save, '2026-12-23')).toBe(3);
  });

  it('keeps the best score and its ghost', () => {
    let save = recordRun(spendQuarter(emptySave(), '2026-12-22', 'downhill')!, run('2026-12-22', 900, true));
    save = recordRun(spendQuarter(save, '2026-12-22', 'downhill')!, run('2026-12-22', 400));
    expect(save.days['2026-12-22']).toMatchObject({ best: 900, cleared: true, quartersUsed: 2 });
    expect(save.bestGhost?.code).toBe('c900');
  });

  it('counts a streak once per day and breaks it on a missed day', () => {
    let save = emptySave();
    for (const d of ['2026-12-30', '2026-12-31', '2026-12-31', '2027-01-01']) save = recordRun(save, run(d, 1));
    expect(save.streak).toMatchObject({ current: 3, max: 3 });
    expect(liveStreak(save, '2027-01-02')).toBe(3);
    expect(liveStreak(save, '2027-01-03')).toBe(0);
    save = recordRun(save, run('2027-01-05', 1));
    expect(save.streak).toMatchObject({ current: 1, max: 3 });
  });

  it('shows each first-time card once, and never to someone who has played that game', () => {
    const fresh = emptySave();
    expect(needsBrief(fresh, 'downhill')).toBe(true);
    const seen = parseSave(JSON.stringify(markBriefSeen(fresh, 'downhill')));
    expect(needsBrief(seen, 'downhill')).toBe(false);
    expect(needsBrief(seen, 'slice')).toBe(true);
    // A save from before the card existed has no `seen` field.
    const old = JSON.stringify({ ...recordRun(fresh, run('2026-12-24', 900)), seen: undefined });
    expect(needsBrief(parseSave(old), 'downhill')).toBe(false);
    // Spending a Quarter is not playing: the page may have been closed on the card.
    expect(needsBrief(spendQuarter(fresh, '2026-12-24', 'downhill')!, 'downhill')).toBe(true);
  });

  it('treats a visitor as new until a Quarter is dropped or a practice run begins', () => {
    expect(isNewcomer(emptySave())).toBe(true);
    expect(isNewcomer(spendQuarter(emptySave(), '2026-12-24', 'downhill')!)).toBe(false);
    expect(isNewcomer(markBriefSeen(emptySave(), 'slice'))).toBe(false);
  });

  it('explains how it works only between the first run and the second day', () => {
    const first = recordRun(emptySave(), run('2026-12-24', 1));
    expect(showsHowItWorks(emptySave())).toBe(false);
    expect(showsHowItWorks(first)).toBe(true);
    expect(showsHowItWorks({ ...first, seen: { ...first.seen, howItWorks: true } })).toBe(false);
    expect(showsHowItWorks(recordRun(first, run('2026-12-25', 1)))).toBe(false);
  });

  it('round-trips saves and repairs damaged ones', () => {
    const save = recordRun(spendQuarter(emptySave(), '2026-12-22', 'bumper')!, run('2026-12-22', 5));
    expect(parseSave(JSON.stringify(save))).toEqual(save);
    for (const bad of [null, '', '{', '[]', '3', '{"days":{"x":1,"2026-12-22":{"game":"nope"}},"streak":null,"settings":{"skin":"zzz"}}']) {
      expect(parseSave(bad)).toEqual(emptySave());
    }
  });
});
