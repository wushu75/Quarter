import type { GameDef, GameId } from '../engine/types';
import { downhill } from './downhill';
import { slice } from './slice';

// Bumper points at Downhill until it is built.
export const GAMES: Record<GameId, GameDef> = { downhill, slice, bumper: downhill };
