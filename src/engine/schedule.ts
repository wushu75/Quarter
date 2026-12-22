import type { RunSeed } from './ghost';
import { dateFromDayIndex, dayIndex } from './prng';
import type { GameId } from './types';

/** Indexed by UTC day of week, Sunday first. */
const ROTATION: readonly GameId[] = ['downhill', 'downhill', 'slice', 'bumper', 'downhill', 'bumper', 'slice'];

export function dailyGame(date: string): GameId {
  return ROTATION[new Date(`${date}T00:00:00Z`).getUTCDay()] as GameId;
}

export function dateSeed(date: string): RunSeed {
  return { kind: 'date', n: dayIndex(date) };
}

/** True for a seed string dated Saturday or Sunday, UTC. Practice layouts count as standard days. */
export function isWeekendSeed(seed: string): boolean {
  const date = /^\d{4}-\d{2}-\d{2}(?=:)/.exec(seed)?.[0];
  if (!date) return false;
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day === 0 || day === 6;
}

/** The string hashed into the PRNG. Changing its format changes every level. */
export function seedString(seed: RunSeed, game: GameId): string {
  const key = seed.kind === 'date' ? dateFromDayIndex(seed.n) : `practice-${seed.n}`;
  return `${key}:${game}`;
}
