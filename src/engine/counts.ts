/** What the game counts. Shared by the browser, which sends counts, and the Worker, which adds them up. */

export const COUNT_NAMES = [
  /** DROP QUARTER: a daily run started. */
  'quarter',
  /** A free run started: practice, archive, or racing a ghost outside the daily tries. */
  'free_run',
  /** A run, daily or free, that reached its end rather than being quit. */
  'run_done',
  /** A run started against a friend's ghost. */
  'ghost_race',
  /** RACE MY GHOST pressed. Phones only. */
  'race_tap',
  /** COPY CHALLENGE LINK pressed. Computers only. */
  'copy_tap',
  /** The score card's share or copy button pressed. */
  'card_tap',
  /** A challenge link left the game: the share sheet finished, or the link was copied. */
  'link_shared',
  /** A player's first shared link of the day, so the daily total is a number of people. */
  'sharer',
  /** Someone else's challenge link opened. Reloads do not count again. */
  'link_open',
] as const;
export type CountName = (typeof COUNT_NAMES)[number];

/** Where the first visit of the day came from. */
export const SOURCES = ['challenge', 'producthunt', 'about', 'other', 'direct'] as const;
export type Source = (typeof SOURCES)[number];

/** Days since a player's first visit are sent exactly up to 30. Anything later is one group. */
export const MAX_AGE = 31;

export interface CountMessage {
  /** The player's UTC date. */
  day: string;
  /** Sent once per player per day. It holds no ID, so visits cannot be joined up. */
  visit?: { age: number; from: Source };
  counts: CountName[];
}
