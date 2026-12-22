import type { GameDef, GameId } from '../engine/types';
import { downhill } from './downhill';

// Slice and Bumper point at Downhill until they are built.
export const GAMES: Record<GameId, GameDef> = { downhill, slice: downhill, bumper: downhill };
