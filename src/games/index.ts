import type { GameDef, GameId } from '../engine/types';
import { bumper } from './bumper';
import { downhill } from './downhill';
import { slice } from './slice';

export const GAMES: Record<GameId, GameDef> = { downhill, slice, bumper };
