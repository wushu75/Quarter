import { crc32, deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { buildApng } from '../src/engine/apng';
import { GAME_COPY, SHARE_CARD } from '../landing/src/copy';
import { dailyGame, dateSeed } from '../src/engine/schedule';
import { SITE, linkOrigin, shareText, worthSharing } from '../src/engine/share';
import { GAME_IDS } from '../src/engine/types';
import { GAMES } from '../src/games';

describe('share card', () => {
  const base = { seed: dateSeed('2026-12-23'), cleared: false, tryNumber: 2, link: `${SITE}/#g=abc`, withGhost: true };

  it('matches the agreed format', () => {
    expect(shareText({ ...base, def: GAMES.downhill, score: 1840, reason: 'crash' })).toBe(
      'QUARTER #001 | Downhill\n1,840m 🌲🌲🌲🌲💀 (Try 2/3)\nBeat my ghost: quarterrun.com/#g=abc',
    );
  });

  it('leaves out the try count in free play', () => {
    const text = shareText({ ...base, def: GAMES.downhill, score: 10, reason: 'crash', tryNumber: null, seed: { kind: 'practice', n: 1 } });
    expect(text).toContain('QUARTER PRACTICE | Downhill');
    expect(text).not.toContain('Try');
  });
});

describe('landing page sample card', () => {
  it('is what the game would really share that day', () => {
    const date = '2026-12-24';
    const link = SHARE_CARD.split('Beat my ghost: ')[1] ?? '';
    const def = GAMES[dailyGame(date)];
    expect(shareText({ def, seed: dateSeed(date), score: 2140, reason: 'eaten', cleared: true, tryNumber: 2, link, withGhost: true })).toBe(SHARE_CARD);
  });
});

describe('landing page goal cards', () => {
  it.each(GAME_IDS)('match the first-run card in %s', (id) => {
    const def = GAMES[id];
    const { goal, touch, keys } = GAME_COPY[id].brief;
    expect({ touch, keys }).toEqual({ touch: def.touchHint, keys: def.keyHint });
    // Bumper's card names the day's score, so only its second half is fixed.
    const real = def.brief(def.create('landing'));
    expect(id === 'bumper' ? goal[1] : goal).toEqual(id === 'bumper' ? real[1] : real);
  });
});

describe('challenge links', () => {
  it('point at the real site from any deployed copy', () => {
    for (const hostname of ['quarterrun.com', 'www.quarterrun.com', 'preview.example.dev']) {
      expect(linkOrigin({ origin: `https://${hostname}`, hostname }, false)).toBe('https://quarterrun.com');
    }
  });

  it('point at the local copy during development', () => {
    expect(linkOrigin({ origin: 'http://localhost:4173', hostname: 'localhost' }, false)).toBe('http://localhost:4173');
    expect(linkOrigin({ origin: 'http://192.168.1.5:5173', hostname: '192.168.1.5' }, true)).toBe('http://192.168.1.5:5173');
  });
});

it('skips the share sheet for free play that was ended early or scored nothing', () => {
  expect(worthSharing({ daily: false, score: 900, reason: 'quit' })).toBe(false);
  expect(worthSharing({ daily: false, score: 0, reason: 'time' })).toBe(false);
  expect(worthSharing({ daily: false, score: 900, reason: 'crash' })).toBe(true);
  expect(worthSharing({ daily: true, score: 0, reason: 'quit' })).toBe(true);
});

it('builds an animated PNG with valid checksums and sequence numbers', () => {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const still = (shade: number) => {
    const head = Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 0, 0, 0, 0]);
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.from([0, shade]))), chunk('IEND', Buffer.alloc(0))]);
  };
  const file = Buffer.concat(buildApng([0, 128, 255].map((s) => ({ png: new Uint8Array(still(s)), delayMs: 100 }))));
  const names: string[] = [];
  const sequence: number[] = [];
  for (let at = 8; at < file.length; ) {
    const len = file.readUInt32BE(at);
    const name = file.toString('latin1', at + 4, at + 8);
    names.push(name);
    if (name === 'fcTL' || name === 'fdAT') sequence.push(file.readUInt32BE(at + 8));
    expect(file.readUInt32BE(at + 8 + len)).toBe(crc32(file.subarray(at + 4, at + 8 + len)));
    at += 12 + len;
  }
  expect(names).toEqual(['IHDR', 'acTL', 'fcTL', 'IDAT', 'fcTL', 'fdAT', 'fcTL', 'fdAT', 'IEND']);
  expect(sequence).toEqual([0, 1, 2, 3, 4]);
});
