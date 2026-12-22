import { useSyncExternalStore } from 'react';
import { msUntilNextUtcDay, utcDateString } from '../../src/engine/prng';
import { dailyGame } from '../../src/engine/schedule';
import type { GameId } from '../../src/engine/types';

function subscribe(onTick: () => void): () => void {
  const id = setInterval(onTick, 1000);
  return () => clearInterval(id);
}
const now = (): number => Math.floor(Date.now() / 1000);

/** A value derived from the current second. Null in the prerendered page, which cannot know the time. */
function useClock<T extends string>(read: (at: Date) => T): T | null {
  return useSyncExternalStore(subscribe, () => read(new Date(now() * 1000)), () => null);
}

const two = (n: number): string => String(n).padStart(2, '0');

function countdown(at: Date): string {
  const s = Math.floor(msUntilNextUtcDay(at) / 1000);
  return `${two(Math.floor(s / 3600))}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
}

/** Time left until midnight UTC, as HH:MM:SS. */
export const useCountdown = (): string => useClock(countdown) ?? '--:--:--';

/** The time as HH:MM, UTC. */
export const useUtcTime = (): string => useClock((at) => at.toISOString().slice(11, 16)) ?? '--:--';

/** Today's game, from the same rota the game itself uses. */
export const useTodaysGame = (): GameId | null => useClock((at) => dailyGame(utcDateString(at)));
