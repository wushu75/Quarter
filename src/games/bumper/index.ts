import type { GameDef } from '../../engine/types';
import { bumperBot } from './bot';
import { renderBumper } from './render';
import { BumperSim } from './sim';

const points = (n: number): string => `${Math.floor(n).toLocaleString('en-US')} pts`;

export const bumper: GameDef = {
  id: 'bumper',
  name: 'Bumper',
  tagline: 'Ninety seconds of silver ball.',
  goal: "Beat the day's target score to clear",
  brief: (sim) => [`Beat ${points((sim as BumperSim).goal)}`, 'in 90 seconds'],
  target: (sim) => (sim as BumperSim).goal.toLocaleString('en-US'),
  completion: (sim) => Math.min(1, sim.score / (sim as BumperSim).goal),
  touchHint: 'Hold anywhere to launch. Tap a side to flip',
  keyHint: 'Hold Space to launch. Arrow keys or Z / M to flip',
  create: (seed) => new BumperSim(seed),
  render: (ctx, sim, opts) => renderBumper(ctx, sim as BumperSim, opts),
  bot: (sim) => bumperBot(sim as BumperSim),
  formatScore: points,
  hud: (sim) => (sim.cleared ? 'TARGET HIT' : `${Math.max(0, (sim as BumperSim).goal - sim.score).toLocaleString('en-US')} TO GO`),
  progress: (sim) => sim.score,
  ghostProgress: (g) => g.v * 10,
  formatDelta: (d) => Math.abs(Math.round(d)).toLocaleString('en-US'),
  headline: (reason, cleared) => (reason === 'quit' ? 'RUN OVER' : cleared ? 'TARGET HIT' : 'TIME UP'),
  emoji: ({ score, reason, cleared }) =>
    '🔔'.repeat(Math.min(6, Math.floor(score / 5000))) + (cleared ? '🏅' : reason === 'quit' ? '🏳️' : '🕳️'),
};
