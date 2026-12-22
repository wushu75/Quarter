import { dateFromDayIndex, formatPuzzleNumber, puzzleNumber } from './prng';
import type { RunSeed } from './ghost';
import type { EndReason, GameDef } from './types';

export const SITE = 'quarterrun.com';

/**
 * Where a tappable challenge link should point. Local builds link to themselves so
 * the link can be tested; every deployed copy links to the real site.
 */
export function linkOrigin(at: { origin: string; hostname: string }, dev: boolean): string {
  return dev || ['localhost', '127.0.0.1'].includes(at.hostname) ? at.origin : `https://${SITE}`;
}

/** Free play that was abandoned, or scored nothing, has nothing worth sharing. */
export function worthSharing(run: { daily: boolean; score: number; reason: EndReason }): boolean {
  return run.daily || (run.reason !== 'quit' && run.score > 0);
}

/** "QUARTER #001" for a dated puzzle, or "QUARTER PRACTICE". */
export function runTitle(seed: RunSeed): string {
  return seed.kind === 'date' ? `QUARTER #${formatPuzzleNumber(puzzleNumber(dateFromDayIndex(seed.n)))}` : 'QUARTER PRACTICE';
}

export interface ShareCard {
  def: GameDef;
  seed: RunSeed;
  score: number;
  reason: EndReason;
  cleared: boolean;
  /** 1-3 for a daily run, or null for free play. */
  tryNumber: number | null;
  /** Host and path without a scheme, for example "quarterrun.com/#g=...". */
  link: string;
  withGhost: boolean;
}

export function shareText(card: ShareCard): string {
  const { def, score, reason, cleared } = card;
  const attempt = card.tryNumber === null ? '' : ` (Try ${card.tryNumber}/3)`;
  return [
    `${runTitle(card.seed)} | ${def.name}`,
    `${def.formatScore(score)} ${def.emoji({ score, reason, cleared })}${attempt}`,
    `${card.withGhost ? 'Beat my ghost' : 'Play'}: ${card.link}`,
  ].join('\n');
}
