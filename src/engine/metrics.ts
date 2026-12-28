import { MAX_AGE } from './counts';
import type { CountMessage, CountName, Source } from './counts';
import { dayIndex, hashString, isValidDateString, utcDateString } from './prng';
import { loadSave } from './storage';

/**
 * Anonymous play counts. The browser remembers when it first visited and works out for itself
 * whether today is a new visit, so the server only ever hears "one more", never who.
 */

const KEY = 'quarter:counts';
const LINK_LIMIT = 30;

export interface CountRecord {
  firstDay: string;
  /** The last day a visit was sent. */
  lastDay: string | null;
  /** The last day a link was shared. */
  sharedDay: string | null;
  /** Hashes of challenge links already opened or shared here, so they are not counted as opened again. */
  links: number[];
}

/** Reads the stored record. Players from before counting began start from their first day of play. */
export function parseRecord(raw: string | null, today: string, playedDays: string[]): CountRecord {
  let data: Partial<Record<keyof CountRecord, unknown>> = {};
  try {
    const parsed: unknown = JSON.parse(raw ?? '{}');
    if (typeof parsed === 'object' && parsed !== null) data = parsed;
  } catch {
    // Damaged: start again.
  }
  const date = (v: unknown): string | null => (typeof v === 'string' && isValidDateString(v) && v <= today ? v : null);
  return {
    firstDay: date(data.firstDay) ?? [...playedDays, today].sort()[0] ?? today,
    lastDay: date(data.lastDay),
    sharedDay: date(data.sharedDay),
    links: Array.isArray(data.links) ? data.links.filter((n) => typeof n === 'number').slice(-LINK_LIMIT) : [],
  };
}

export function visitAge(firstDay: string, today: string): number {
  return Math.min(MAX_AGE, Math.max(0, dayIndex(today) - dayIndex(firstDay)));
}

export function visitSource(at: { hash: string; search: string }, referrer: string): Source {
  if (at.hash.startsWith('#g=')) return 'challenge';
  let host = '';
  try {
    host = new URL(referrer).hostname;
  } catch {
    // No referrer.
  }
  // Product Hunt adds ?ref=producthunt to the links it sends people through.
  if (new URLSearchParams(at.search).get('ref') === 'producthunt' || /(^|\.)producthunt\.com$/.test(host)) return 'producthunt';
  if (host === 'about.quarterrun.com') return 'about';
  return host ? 'other' : 'direct';
}

const enabled = (): boolean => import.meta.env.PROD && loadSave().settings.counts;

function send(message: Omit<CountMessage, 'day'>, day: string): void {
  // A lost count never matters to the player, so failures are ignored.
  fetch('/api/count', { method: 'POST', keepalive: true, body: JSON.stringify({ day, ...message }) }).catch(() => undefined);
}

/** Changes the stored record. Returns false when the browser refuses storage, as nothing could then be counted just once. */
function change(today: string, edit: (record: CountRecord) => CountRecord | null): boolean {
  try {
    const next = edit(parseRecord(localStorage.getItem(KEY), today, Object.keys(loadSave().days)));
    if (!next) return false;
    localStorage.setItem(KEY, JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}

export function count(...names: CountName[]): void {
  if (enabled()) send({ counts: names }, utcDateString());
}

/** Counts today's visit, once, when the page is actually on screen. Returns a cleanup function. */
export function countVisit(): () => void {
  const visit = (): void => {
    if (document.visibilityState !== 'visible' || !enabled()) return;
    const today = utcDateString();
    let age = 0;
    const isFirst = change(today, (r) => {
      if (r.lastDay === today) return null;
      age = visitAge(r.firstDay, today);
      return { ...r, lastDay: today };
    });
    if (isFirst) send({ visit: { age, from: visitSource(location, document.referrer) }, counts: [] }, today);
  };
  visit();
  document.addEventListener('visibilitychange', visit);
  return () => document.removeEventListener('visibilitychange', visit);
}

const remember = (links: number[], link: number): number[] => [...links.filter((l) => l !== link), link].slice(-LINK_LIMIT);

/** Counts a friend's link once per browser. A player's own link does not count. */
export function countLinkOpen(hash: string): void {
  if (!enabled()) return;
  const link = hashString(hash);
  if (change(utcDateString(), (r) => (r.links.includes(link) ? null : { ...r, links: remember(r.links, link) }))) count('link_open');
}

export function countLinkShared(hash: string): void {
  if (!enabled()) return;
  const today = utcDateString();
  let first = false;
  change(today, (r) => {
    first = r.sharedDay !== today;
    return { ...r, sharedDay: today, links: remember(r.links, hashString(hash)) };
  });
  if (first) count('link_shared', 'sharer');
  else count('link_shared');
}
