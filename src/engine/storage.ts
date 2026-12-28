import { cleanTag } from './ghost';
import { addDays, isValidDateString } from './prng';
import { SKINS } from './skins';
import type { SkinId } from './skins';
import { END_REASONS, GAME_IDS } from './types';
import type { EndReason, GameId } from './types';

export const QUARTERS_PER_DAY = 3;
const KEY = 'quarter:v1';
const HISTORY_LIMIT = 400;

export interface DayRecord {
  game: GameId;
  quartersUsed: number;
  best: number;
  cleared: boolean;
  runs: { score: number; reason: EndReason; cleared: boolean }[];
}

export interface Settings {
  muted: boolean;
  scanlines: boolean;
  creator: boolean;
  clubPreview: boolean;
  /** Adds this browser to the anonymous daily totals. */
  counts: boolean;
  tag: string;
  skin: SkinId;
}

export interface SaveData {
  days: Record<string, DayRecord>;
  streak: { current: number; max: number; lastDate: string | null };
  /** Best run of the most recent day, kept so later tries can race it. */
  bestGhost: { date: string; code: string } | null;
  /** First-time help that has already been shown. */
  seen: { briefs: GameId[]; howItWorks: boolean };
  settings: Settings;
}

export function emptySave(): SaveData {
  return {
    days: {},
    streak: { current: 0, max: 0, lastDate: null },
    bestGhost: null,
    seen: { briefs: [], howItWorks: false },
    settings: { muted: false, scanlines: true, creator: false, clubPreview: false, counts: true, tag: '', skin: 'win95' },
  };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);

/** Rebuilds a save field by field, so damaged or older data can never crash the app. */
export function parseSave(raw: string | null): SaveData {
  const save = emptySave();
  if (!raw) return save;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return save;
  }
  if (!isObject(data)) return save;

  if (isObject(data.days)) {
    for (const [date, d] of Object.entries(data.days)) {
      if (!isValidDateString(date) || !isObject(d)) continue;
      const game = GAME_IDS.find((id) => id === d.game);
      if (!game) continue;
      const runs: DayRecord['runs'] = [];
      for (const r of Array.isArray(d.runs) ? d.runs.slice(0, QUARTERS_PER_DAY) : []) {
        const reason = isObject(r) ? END_REASONS.find((e) => e === r.reason) : undefined;
        if (isObject(r) && reason) runs.push({ score: count(r.score), reason, cleared: r.cleared === true });
      }
      save.days[date] = {
        game, runs,
        quartersUsed: Math.min(QUARTERS_PER_DAY, count(d.quartersUsed)),
        best: count(d.best),
        cleared: d.cleared === true,
      };
    }
  }
  if (isObject(data.streak)) {
    const last = data.streak.lastDate;
    save.streak = {
      current: count(data.streak.current),
      max: count(data.streak.max),
      lastDate: typeof last === 'string' && isValidDateString(last) ? last : null,
    };
  }
  if (isObject(data.bestGhost)) {
    const { date, code } = data.bestGhost;
    if (typeof date === 'string' && typeof code === 'string') save.bestGhost = { date, code };
  }
  if (isObject(data.seen)) {
    const { briefs, howItWorks } = data.seen;
    save.seen = {
      briefs: Array.isArray(briefs) ? GAME_IDS.filter((id) => briefs.includes(id)) : [],
      howItWorks: howItWorks === true,
    };
  }
  if (isObject(data.settings)) {
    const s = data.settings;
    const base = save.settings;
    const flag = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);
    save.settings = {
      muted: flag(s.muted, base.muted),
      scanlines: flag(s.scanlines, base.scanlines),
      creator: flag(s.creator, base.creator),
      clubPreview: flag(s.clubPreview, base.clubPreview),
      counts: flag(s.counts, base.counts),
      tag: typeof s.tag === 'string' ? cleanTag(s.tag) : base.tag,
      skin: SKINS.find((k) => k.id === s.skin)?.id ?? base.skin,
    };
  }
  return save;
}

const finishedDays = (save: SaveData): DayRecord[] => Object.values(save.days).filter((d) => d.runs.length > 0);

/** True until this game's first-time card has been shown. Players from before the card existed never see it. */
export function needsBrief(save: SaveData, game: GameId): boolean {
  return !save.seen.briefs.includes(game) && !finishedDays(save).some((d) => d.game === game);
}

/** True until the first Quarter is dropped or the first practice run begins. */
export function isNewcomer(save: SaveData): boolean {
  return Object.keys(save.days).length === 0 && save.seen.briefs.length === 0;
}

export function markBriefSeen(save: SaveData, game: GameId): SaveData {
  return save.seen.briefs.includes(game) ? save : { ...save, seen: { ...save.seen, briefs: [...save.seen.briefs, game] } };
}

/** Waits for the first finished daily run, and is gone for good once dismissed or on a second day of play. */
export function showsHowItWorks(save: SaveData): boolean {
  return !save.seen.howItWorks && finishedDays(save).length === 1;
}

export function quartersLeft(save: SaveData, date: string): number {
  return QUARTERS_PER_DAY - (save.days[date]?.quartersUsed ?? 0);
}

/** Spends one Quarter. Returns null when the day has none left. */
export function spendQuarter(save: SaveData, date: string, game: GameId): SaveData | null {
  if (quartersLeft(save, date) <= 0) return null;
  const day = save.days[date] ?? { game, quartersUsed: 0, best: 0, cleared: false, runs: [] };
  const days = { ...save.days, [date]: { ...day, quartersUsed: day.quartersUsed + 1 } };
  const kept = Object.keys(days).sort().slice(-HISTORY_LIMIT);
  return { ...save, days: Object.fromEntries(kept.map((d) => [d, days[d] as DayRecord])) };
}

export interface FinishedRun {
  date: string;
  game: GameId;
  score: number;
  reason: EndReason;
  cleared: boolean;
  ghostCode: string;
}

/** Records a finished daily run. The first finished run of a day extends the streak. */
export function recordRun(save: SaveData, run: FinishedRun): SaveData {
  const { date, game, score, reason, cleared } = run;
  const day = save.days[date] ?? { game, quartersUsed: 1, best: 0, cleared: false, runs: [] };
  const isBest = day.runs.length === 0 || score > day.best;
  let streak = save.streak;
  if (streak.lastDate === null || date > streak.lastDate) {
    const current = streak.lastDate === addDays(date, -1) ? streak.current + 1 : 1;
    streak = { current, max: Math.max(streak.max, current), lastDate: date };
  }
  return {
    ...save,
    streak,
    bestGhost: isBest ? { date, code: run.ghostCode } : save.bestGhost,
    days: {
      ...save.days,
      [date]: {
        ...day,
        best: Math.max(day.best, score),
        cleared: day.cleared || cleared,
        runs: [...day.runs, { score, reason, cleared }].slice(-QUARTERS_PER_DAY),
      },
    },
  };
}

/** The streak as of today: it lapses once a whole UTC day has been missed. */
export function liveStreak(save: SaveData, today: string): number {
  const { lastDate, current } = save.streak;
  return lastDate !== null && lastDate >= addDays(today, -1) ? current : 0;
}

/** Private browsing can refuse storage, so fall back to memory for the visit. */
let memory: string | null = null;

export function loadSave(): SaveData {
  try {
    return parseSave(localStorage.getItem(KEY) ?? memory);
  } catch {
    return parseSave(memory);
  }
}

export function writeSave(save: SaveData): void {
  memory = JSON.stringify(save);
  try {
    localStorage.setItem(KEY, memory);
  } catch {
    // Storage is full or blocked; the in-memory copy still works.
  }
}
