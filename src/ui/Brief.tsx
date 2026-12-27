import type { Ghost } from '../engine/ghost';
import { isTouchDevice } from '../engine/input';
import type { GameDef } from '../engine/types';
import { PixelText } from './kit';

/** The goal and controls at full volume, for someone who has not played yet. */
export function GoalCard({ def, goal }: { def: GameDef; goal: readonly [string, string] }) {
  const touch = isTouchDevice();
  return (
    <div className="flex w-full flex-col gap-1 text-center text-white">
      <div className="flex flex-col items-center gap-2 bg-black px-3 py-3">
        <PixelText text={goal[0]} size={3} className="text-[#ffd83d]" />
        <p className="text-base leading-snug text-balance">{goal[1]}</p>
      </div>
      <div className="flex items-center justify-center gap-3 bg-black px-3 py-2">
        {touch && (
          <svg
            aria-hidden width="22" height="26" viewBox="0 0 11 13" shapeRendering="crispEdges"
            className={`shrink-0 ${def.id === 'downhill' ? 'hint-sway' : 'hint-tap'}`}
          >
            <path d="M3 0h2v5h2v1h2v1h2v4h-1v2H3v-2H2v-1H1V9H0V7h2v1h1z" fill="#fff" />
          </svg>
        )}
        <p className="text-sm leading-snug text-balance">{touch ? def.touchHint : def.keyHint}</p>
      </div>
    </div>
  );
}

/**
 * The first-time card in a run. It lies over the waiting board and lets every touch
 * through, so the player's first move is what dismisses it.
 */
export function Brief({ def, goal, rival }: { def: GameDef; goal: readonly [string, string]; rival: Ghost | null }) {
  return (
    <div role="status" className="pointer-events-none absolute inset-x-0 top-[38%] mx-auto flex max-w-88 flex-col items-center gap-1 px-3" data-testid="brief">
      <GoalCard def={def} goal={goal} />
      {rival && (
        <p className="bg-black px-3 py-2 text-white">
          <PixelText text={`VS ${rival.tag || 'GHOST'} ${def.formatScore(rival.score)}`} size={1.5} />
        </p>
      )}
    </div>
  );
}
