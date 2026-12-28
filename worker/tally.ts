import { COUNT_NAMES, MAX_AGE, SOURCES } from '../src/engine/counts';
import type { CountName, Source } from '../src/engine/counts';
import { addDays, dayIndex, isValidDateString } from '../src/engine/prng';

/** One stored total: how many times `name` happened on `day`. */
export interface Row {
  day: string;
  name: string;
  n: number;
}

/**
 * Turns a message from the browser into the totals to add one to, or null if it is not a valid message.
 * Visits are stored as `age:<days since first visit>`, `from:<source>` and, for new players, `new_from:<source>`.
 */
export function readMessage(text: string, today: string): { day: string; names: string[] } | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null) return null;
  const { day, visit, counts } = data as Record<string, unknown>;
  // A message can cross midnight on its way here, but a clock that is further out is wrong.
  if (typeof day !== 'string' || !isValidDateString(day) || Math.abs(dayIndex(day) - dayIndex(today)) > 1) return null;
  if (!Array.isArray(counts)) return null;
  const names = new Set<string>();
  for (const name of counts) {
    if (!COUNT_NAMES.includes(name)) return null;
    names.add(name);
  }
  if (visit !== undefined) {
    if (typeof visit !== 'object' || visit === null) return null;
    const { age, from } = visit as Record<string, unknown>;
    if (typeof age !== 'number' || !Number.isInteger(age) || age < 0 || age > MAX_AGE) return null;
    if (!SOURCES.includes(from as Source)) return null;
    names.add(`age:${age}`);
    names.add(`from:${from as Source}`);
    if (age === 0) names.add(`new_from:${from as Source}`);
  }
  return names.size > 0 ? { day, names: [...names] } : null;
}

export interface Day {
  day: string;
  active: number;
  fresh: number;
  returning: number;
  /** Share of this day's new players who came back 1 and 7 days later. Null until that day is over, or with no new players. */
  day1: number | null;
  day7: number | null;
  counts: Record<CountName, number>;
  from: Record<Source, number>;
  newFrom: Record<Source, number>;
}

/** Builds one entry per day from `first` to `today`, oldest first. */
export function summarise(rows: Row[], first: string, today: string): Day[] {
  const totals = new Map(rows.map((r) => [`${r.day} ${r.name}`, r.n]));
  const get = (day: string, name: string): number => totals.get(`${day} ${name}`) ?? 0;
  const pick = <K extends string>(day: string, prefix: string, keys: readonly K[]): Record<K, number> =>
    Object.fromEntries(keys.map((k) => [k, get(day, prefix + k)])) as Record<K, number>;

  const days: Day[] = [];
  for (let day = first; day <= today; day = addDays(day, 1)) {
    const fresh = get(day, 'age:0');
    let active = 0;
    for (let age = 0; age <= MAX_AGE; age++) active += get(day, `age:${age}`);
    const back = (after: number): number | null => {
      const then = addDays(day, after);
      return fresh > 0 && then < today ? get(then, `age:${after}`) / fresh : null;
    };
    days.push({
      day, active, fresh,
      returning: active - fresh,
      day1: back(1),
      day7: back(7),
      counts: pick(day, '', COUNT_NAMES),
      from: pick(day, 'from:', SOURCES),
      newFrom: pick(day, 'new_from:', SOURCES),
    });
  }
  return days;
}

const ratio = (a: number, b: number): number | null => (b > 0 ? a / b : null);

export interface Totals {
  fresh: number;
  averageActive: number;
  /** Retention over every day old enough to know, weighted by its new players. */
  day1: number | null;
  day7: number | null;
  counts: Record<CountName, number>;
  newFrom: Record<Source, number>;
  linksPerSharer: number | null;
  opensPerLink: number | null;
  /** New players who arrived on a challenge link, for each player who shared one. */
  inviteFactor: number | null;
}

export function total(days: Day[]): Totals {
  const sum = (f: (d: Day) => number): number => days.reduce((n, d) => n + f(d), 0);
  const retention = (key: 'day1' | 'day7'): number | null => {
    const known = days.filter((d) => d[key] !== null);
    return ratio(known.reduce((n, d) => n + (d[key] ?? 0) * d.fresh, 0), known.reduce((n, d) => n + d.fresh, 0));
  };
  const counts = Object.fromEntries(COUNT_NAMES.map((k) => [k, sum((d) => d.counts[k])])) as Totals['counts'];
  const newFrom = Object.fromEntries(SOURCES.map((k) => [k, sum((d) => d.newFrom[k])])) as Totals['newFrom'];
  // Quiet days before counting began would drag the average down.
  const counted = days.slice(Math.max(0, days.findIndex((d) => d.active > 0)));
  return {
    fresh: sum((d) => d.fresh),
    averageActive: ratio(sum((d) => d.active), counted.length) ?? 0,
    day1: retention('day1'),
    day7: retention('day7'),
    counts, newFrom,
    linksPerSharer: ratio(counts.link_shared, counts.sharer),
    opensPerLink: ratio(counts.link_open, counts.link_shared),
    inviteFactor: ratio(newFrom.challenge, counts.sharer),
  };
}

export function toCsv(days: Day[]): string {
  const rate = (v: number | null): string => (v === null ? '' : v.toFixed(4));
  const head = ['date', 'active', 'new', 'returning', 'day1_retention', 'day7_retention', ...COUNT_NAMES, ...SOURCES.map((s) => `from_${s}`), ...SOURCES.map((s) => `new_from_${s}`)];
  const lines = days.map((d) =>
    [d.day, d.active, d.fresh, d.returning, rate(d.day1), rate(d.day7), ...COUNT_NAMES.map((k) => d.counts[k]), ...SOURCES.map((k) => d.from[k]), ...SOURCES.map((k) => d.newFrom[k])].join(','),
  );
  return [head.join(','), ...lines, ''].join('\n');
}
