import { dateFromDayIndex, formatPuzzleNumber, puzzleNumber } from './prng';
import type { RunSeed } from './ghost';
import type { EndReason, GameDef } from './types';

export const SITE = 'playquarter.com';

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
  /** Host and path without a scheme, for example "playquarter.com/#g=...". */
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
