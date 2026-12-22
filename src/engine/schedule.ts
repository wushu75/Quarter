import type { RunSeed } from './ghost';
import { dateFromDayIndex, dayIndex } from './prng';
import type { GameId } from './types';

/** Indexed by UTC day of week, Sunday first. */
const ROTATION: readonly GameId[] = ['downhill', 'downhill', 'slice', 'bumper', 'downhill', 'slice', 'bumper'];

export function dailyGame(date: string): GameId {
  return ROTATION[new Date(`${date}T00:00:00Z`).getUTCDay()] as GameId;
}

export function dateSeed(date: string): RunSeed {
  return { kind: 'date', n: dayIndex(date) };
}

/** The string hashed into the PRNG. Changing its format changes every level. */
export function seedString(seed: RunSeed, game: GameId): string {
  const key = seed.kind === 'date' ? dateFromDayIndex(seed.n) : `practice-${seed.n}`;
  return `${key}:${game}`;
}
