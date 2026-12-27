import type { GameDef } from '../../engine/types';
import { sliceBot } from './bot';
import { renderSlice } from './render';
import { GOAL, SliceSim } from './sim';

const points = (n: number): string => `${Math.floor(n).toLocaleString('en-US')} pts`;

export const slice: GameDef = {
  id: 'slice',
  name: 'Slice',
  tagline: 'Wall off the orbs.',
  goal: `Wall off ${GOAL}% of the board to clear`,
  brief: () => [`Claim ${GOAL}%`, 'of the board by trapping the orbs'],
  target: () => `${GOAL}%`,
  completion: (sim) => Math.min(1, (sim as SliceSim).percent / GOAL),
  touchHint: 'Tap to build a wall. The big button turns it',
  keyHint: 'Click to build a wall. Space or right-click turns it',
  create: (seed) => new SliceSim(seed),
  render: (ctx, sim, opts) => renderSlice(ctx, sim as SliceSim, opts),
  bot: (sim) => sliceBot(sim as SliceSim),
  formatScore: points,
  hud: (sim) => `${Math.floor((sim as SliceSim).percent)}% OF ${GOAL}%`,
  progress: (sim) => (sim as SliceSim).percent,
  ghostProgress: (g) => g.v / 10,
  formatDelta: (d) => `${Math.abs(d).toFixed(0)}%`,
  headline: (reason) => (reason === 'clear' ? 'CLEAR!' : reason === 'lives' ? 'SLICED!' : reason === 'quit' ? 'RUN OVER' : 'TIME UP'),
  emoji: ({ score, reason, cleared }) => {
    const blocks = cleared ? 8 : Math.min(7, Math.floor(score / 1000));
    return '🟦'.repeat(blocks) + '⬜'.repeat(8 - blocks) + (cleared ? '🏅' : reason === 'lives' ? '💥' : reason === 'time' ? '⏱️' : '🏳️');
  },
};
