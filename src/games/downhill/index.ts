import type { GameDef } from '../../engine/types';
import { downhillBot } from './bot';
import { PX_PER_M } from './course';
import { renderDownhill } from './render';
import { CLEAR_M, DownhillSim, YETI_M } from './sim';

const metres = (n: number): string => `${Math.floor(n).toLocaleString('en-US')}m`;

export const downhill: GameDef = {
  id: 'downhill',
  name: 'Downhill',
  tagline: 'Ski fast. Something is hungry.',
  goal: 'Ski past 2,000m to clear',
  brief: () => [`Reach ${metres(CLEAR_M)}`, 'before the Yeti catches you'],
  target: () => metres(CLEAR_M),
  completion: (sim) => Math.min(1, (sim as DownhillSim).metres / CLEAR_M),
  touchHint: 'Drag, or hold a side, to steer',
  keyHint: 'Arrow keys or A / D to steer',
  create: (seed) => new DownhillSim(seed),
  render: (ctx, sim, opts) => renderDownhill(ctx, sim as DownhillSim, opts),
  bot: (sim) => downhillBot(sim as DownhillSim),
  formatScore: metres,
  hud: (sim) => {
    const s = sim as DownhillSim;
    return s.yeti.mode === 'none' ? `YETI IN ${Math.max(0, Math.ceil(YETI_M - s.metres))}M` : 'RUN!';
  },
  progress: (sim) => (sim as DownhillSim).metres,
  ghostProgress: (g) => g.y / PX_PER_M,
  formatDelta: (d) => `${Math.abs(Math.round(d))}M`,
  headline: (reason, cleared) =>
    reason === 'crash' ? 'WIPEOUT' : reason === 'eaten' ? 'EATEN!' : reason === 'quit' ? 'RUN OVER' : cleared ? 'SURVIVED' : 'TIME UP',
  emoji: ({ score, reason, cleared }) =>
    '🌲'.repeat(Math.min(7, Math.floor(score / 400))) +
    (cleared ? '🏅' : '') +
    (reason === 'crash' ? '💀' : reason === 'eaten' ? '👹' : reason === 'time' ? '🏁' : '🏳️'),
};
