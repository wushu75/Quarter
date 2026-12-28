import { describe, expect, it } from 'vitest';
import { parseRecord, visitAge, visitSource } from '../src/engine/metrics';
import { parseSave } from '../src/engine/storage';
import { metricsPage } from '../worker/page';
import { readMessage, summarise, toCsv, total } from '../worker/tally';
import type { Row } from '../worker/tally';

const TODAY = '2027-01-09';
const read = (message: unknown) => readMessage(JSON.stringify(message), TODAY);

describe('the browser record', () => {
  it('starts from the first day of play for players from before counting began', () => {
    expect(parseRecord(null, TODAY, []).firstDay).toBe(TODAY);
    expect(parseRecord(null, TODAY, ['2027-01-02', '2026-12-24']).firstDay).toBe('2026-12-24');
    expect(parseRecord('{"firstDay":"2026-12-30"}', TODAY, ['2026-12-24']).firstDay).toBe('2026-12-30');
  });

  it('survives damaged data', () => {
    for (const raw of ['', 'nope', 'null', '[]', '{"firstDay":"2099-01-01","lastDay":4,"links":"x"}']) {
      expect(parseRecord(raw, TODAY, [])).toEqual({ firstDay: TODAY, lastDay: null, sharedDay: null, links: [] });
    }
  });

  it('caps the days since a first visit', () => {
    expect(visitAge(TODAY, TODAY)).toBe(0);
    expect(visitAge('2027-01-02', TODAY)).toBe(7);
    expect(visitAge('2026-01-01', TODAY)).toBe(31);
  });

  it('sorts visits by where they came from', () => {
    const at = (hash: string, search = '') => ({ hash, search });
    expect(visitSource(at('#g=abc'), 'https://www.producthunt.com/')).toBe('challenge');
    expect(visitSource(at('', '?ref=producthunt'), '')).toBe('producthunt');
    expect(visitSource(at(''), 'https://www.producthunt.com/')).toBe('producthunt');
    expect(visitSource(at(''), 'https://about.quarterrun.com/')).toBe('about');
    expect(visitSource(at(''), 'https://notproducthunt.com/')).toBe('other');
    expect(visitSource(at(''), '')).toBe('direct');
  });

  it('is on unless the player turns it off', () => {
    expect(parseSave('{"settings":{"muted":true}}').settings.counts).toBe(true);
    expect(parseSave('{"settings":{"counts":false}}').settings.counts).toBe(false);
  });
});

describe('messages', () => {
  it('turns a visit into totals', () => {
    expect(read({ day: TODAY, visit: { age: 0, from: 'challenge' }, counts: [] })?.names).toEqual(['age:0', 'from:challenge', 'new_from:challenge']);
    expect(read({ day: TODAY, visit: { age: 1, from: 'direct' }, counts: [] })?.names).toEqual(['age:1', 'from:direct']);
  });

  it('counts each name once per message', () => {
    expect(read({ day: TODAY, counts: ['quarter', 'quarter', 'ghost_race'] })?.names).toEqual(['quarter', 'ghost_race']);
  });

  it('allows a day either side of midnight and no more', () => {
    expect(read({ day: '2027-01-08', counts: ['quarter'] })).not.toBeNull();
    expect(read({ day: '2027-01-07', counts: ['quarter'] })).toBeNull();
    expect(read({ day: '2027-01-11', counts: ['quarter'] })).toBeNull();
  });

  it('rejects anything unexpected', () => {
    expect(readMessage('nope', TODAY)).toBeNull();
    for (const bad of [
      null, 1, {}, { day: TODAY }, { day: TODAY, counts: [] }, { day: TODAY, counts: ['age:0'] }, { day: TODAY, counts: ['quarter', 'x'] }, { day: 'today', counts: ['quarter'] },
      { day: TODAY, counts: [], visit: null }, { day: TODAY, counts: [], visit: { age: 0.5, from: 'direct' } }, { day: TODAY, counts: [], visit: { age: 32, from: 'direct' } },
      { day: TODAY, counts: [], visit: { age: 0, from: 'x' } },
    ]) expect(read(bad)).toBeNull();
  });
});

describe('the report', () => {
  const row = (day: string, name: string, n: number): Row => ({ day, name, n });
  const rows = [
    row('2027-01-01', 'age:0', 10),
    row('2027-01-02', 'age:1', 4), row('2027-01-02', 'age:0', 30),
    row('2027-01-03', 'age:1', 6),
    row('2027-01-08', 'age:7', 2), row('2027-01-08', 'age:0', 8), row('2027-01-08', 'new_from:challenge', 3),
    row('2027-01-08', 'link_shared', 6), row('2027-01-08', 'sharer', 4), row('2027-01-08', 'link_open', 9),
    row(TODAY, 'age:0', 5), row(TODAY, 'age:1', 1), row(TODAY, 'age:31', 2),
  ];
  const days = summarise(rows, '2026-12-31', TODAY);
  const on = (day: string) => days.find((d) => d.day === day);

  it('splits players into new and returning', () => {
    expect(days).toHaveLength(10);
    expect(on(TODAY)).toMatchObject({ active: 8, fresh: 5, returning: 3 });
  });

  it('works out retention only once the day in question is over', () => {
    expect(on('2027-01-01')).toMatchObject({ day1: 0.4, day7: 0.2 });
    expect(on('2027-01-02')).toMatchObject({ day1: 0.2, day7: null });
    expect(on('2027-01-08')?.day1).toBeNull();
    expect(on('2026-12-31')?.day1).toBeNull();
    expect(total(days).day1).toBeCloseTo(10 / 40);
  });

  it('works out the sharing loop', () => {
    expect(total(days)).toMatchObject({ linksPerSharer: 1.5, opensPerLink: 1.5, inviteFactor: 0.75 });
    expect(total([]).inviteFactor).toBeNull();
  });

  it('renders with and without data', () => {
    expect(metricsPage(days, 30)).toContain('Invite factor');
    expect(metricsPage(summarise([], TODAY, TODAY), 7)).toContain('No new players yet');
    const [head, ...lines] = toCsv(days).trim().split('\n');
    expect(lines).toHaveLength(10);
    expect(lines[0]?.split(',')).toHaveLength(head?.split(',').length ?? 0);
  });
});
