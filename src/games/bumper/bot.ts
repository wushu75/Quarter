import { IDLE_INPUT } from '../../engine/types';
import type { InputFrame } from '../../engine/types';
import type { BumperSim } from './sim';
import { MID } from './table';

/** Flips when the ball is falling onto a flipper. No aim at all. */
export function bumperBot(sim: BumperSim): InputFrame {
  if (sim.ball === 'ready') return { ...IDLE_INPUT, action: sim.charge < 0.2 + (sim.score % 700) / 900 };
  if (sim.ball !== 'live') return IDLE_INPUT;
  const near = sim.y > 262 && sim.y < 306 && sim.vy > -40;
  return {
    ...IDLE_INPUT,
    left: near && sim.x > 72 && sim.x < MID + 2,
    right: near && sim.x > MID - 2 && sim.x < MID * 2 - 72,
  };
}
