import type { GameId } from '../../src/engine/types';
import { GAME_COPY } from './copy';
import { PixelText } from './pixels';
import { useLook } from './skin';

/** The game's goal card for new players: the goal in gold, then one control hint to suit the device. */
export function GoalCard({ game }: { game: GameId }) {
  const { playing } = useLook();
  const { goal, touch, keys } = GAME_COPY[game].brief;
  return (
    <div className="bg-face flex flex-col gap-1 pt-1 text-center text-white">
      <div className="flex flex-col items-center gap-2 bg-black px-2 py-3 md:min-h-22 lg:min-h-0">
        <PixelText text={goal[0].toUpperCase()} className="justify-center text-[#ffd83d] [--px:2px] lg:[--px:2.5px]" />
        <p className="text-sm leading-snug text-balance">{goal[1]}</p>
      </div>
      <div className="flex min-h-14 items-center justify-center gap-3 bg-black px-2 py-2 md:min-h-20 lg:min-h-14">
        <svg
          aria-hidden
          width="22"
          height="26"
          viewBox="0 0 11 13"
          shapeRendering="crispEdges"
          className={`hidden shrink-0 pointer-coarse:block ${playing ? (game === 'downhill' ? 'hint-sway' : 'hint-tap') : ''}`}
        >
          <path d="M3 0h2v5h2v1h2v1h2v4h-1v2H3v-2H2v-1H1V9H0V7h2v1h1z" fill="#fff" />
        </svg>
        <p className="text-xs leading-snug text-balance sm:text-[13px]">
          <span className="hidden pointer-coarse:inline">{touch}</span>
          <span className="pointer-coarse:hidden">{keys}</span>
        </p>
      </div>
    </div>
  );
}

/** Marks a screen as a demo. Today's game carries the invitation new players see. */
export function DemoTag({ invite }: { invite: boolean }) {
  const { playing } = useLook();
  return invite ? (
    <span className="absolute inset-x-0 bottom-0 flex justify-center bg-black px-2 py-2 text-[#ffd83d]">
      <PixelText text="DEMO - DROP A QUARTER TO PLAY" className={`justify-center [--px:1px] min-[340px]:[--px:1.5px] md:[--px:1px] lg:[--px:1.5px] ${playing ? 'blink' : ''}`} />
    </span>
  ) : (
    <span className="absolute top-2 left-2 bg-black px-2 py-1.5 text-white">
      <PixelText text="DEMO" className="[--px:1.5px]" />
    </span>
  );
}
