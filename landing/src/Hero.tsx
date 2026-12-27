import { useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { GAME_IDS } from '../../src/engine/types';
import type { GameId } from '../../src/engine/types';
import { DemoScreen } from './DemoScreen';
import { PlayLink } from './PlayLink';
import type { Goal } from './demo';
import { useCountdown, useTodaysGame } from './clock';
import { GAME_COPY } from './copy';
import { Coin, PixelText, Window } from './pixels';
import { useLook } from './skin';

export function Hero() {
  return (
    <Window title="QUARTER.EXE" id="top">
      <div className="grid items-center gap-8 px-3 pt-5 pb-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_23rem] lg:gap-10 lg:px-10 lg:py-8">
        <div className="flex flex-col items-start gap-5 lg:gap-7">
          <p className="border-edge bg-field border px-2 py-1.5 text-[11px] leading-snug font-bold sm:text-xs">FREE • NO DOWNLOAD • NO LOGIN • NO ADS</p>
          <h1 id="top-heading">
            <span className="flex max-w-[calc(118*var(--px))] flex-col gap-[calc(4*var(--px))] [--px:3px] min-[420px]:[--px:4px] lg:[--px:5px]">
              <PixelText text="One 90-second 90s arcade run." className="" />{' '}
              <PixelText text="Every day." className="" />
            </span>
          </h1>
          <p className="max-w-[34rem] text-[15px] leading-relaxed sm:text-base">
            The exact same daily board for everyone on earth. Three quarters a day. Race your friends' ghosts straight from your phone browser.
          </p>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:flex-wrap">
            <PlayLink />
            <a href="#games" className="btn min-h-14 px-5">
              See the 3 games
            </a>
          </div>
          <Scoreboard />
        </div>
        <Cabinet />
      </div>
    </Window>
  );
}

function Scoreboard() {
  const game = useTodaysGame();
  const left = useCountdown();
  return (
    <dl className="sunken bg-led flex w-full max-w-[34rem] flex-wrap justify-between gap-x-6 gap-y-4 px-4 py-4">
      <div>
        <dt className="text-led-note mb-2 text-xs">TODAY'S GAME</dt>
        <dd className="text-led-ink">
          <PixelText text={game ? GAME_COPY[game].name : '--------'} className="[--px:2px] sm:[--px:3px]" />
        </dd>
      </div>
      {/* From tablet width up, the countdown is in the top bar. */}
      <div className="hidden md:block">
        <dt className="text-led-note mb-2 text-xs">QUARTERS A DAY</dt>
        <dd className="text-led-ink">
          <PixelText text="3" className="[--px:3px]" />
        </dd>
      </div>
      <div className="md:hidden">
        <dt className="text-led-note mb-2 text-xs">NEXT BOARD IN</dt>
        <dd className="text-led-ink">
          <PixelText text={left} className="[--px:2px] sm:[--px:3px]" />
        </dd>
      </div>
    </dl>
  );
}

function Cabinet() {
  const [game, setGame] = useState<GameId>('downhill');
  const { playing, setPlaying } = useLook();
  const score = useRef<HTMLCanvasElement>(null);
  const time = useRef<HTMLCanvasElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [goal, setGoal] = useState<Goal | null>(null);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!move) return;
    e.preventDefault();
    const next = GAME_IDS[(GAME_IDS.indexOf(game) + move + GAME_IDS.length) % GAME_IDS.length] as GameId;
    setGame(next);
    document.getElementById(`tab-${next}`)?.focus();
  };

  return (
    <div className="mx-auto w-full max-w-[23rem]">
      <div role="tablist" aria-label="Game demos" className="mb-3 grid grid-cols-3 gap-1" onKeyDown={onKeyDown}>
        {GAME_IDS.map((id) => (
          <button
            key={id}
            id={`tab-${id}`}
            type="button"
            role="tab"
            aria-selected={id === game}
            aria-controls="cabinet-screen"
            tabIndex={id === game ? 0 : -1}
            className="btn px-1"
            onClick={() => setGame(id)}
          >
            {GAME_COPY[id].title}
          </button>
        ))}
      </div>

      <div className="border-edge bg-cab mx-4 border-4 border-b-0 px-1">
        <div className="border-accent border-x-8 px-2 pt-2 pb-3">
          <div className="border-edge bg-marquee text-marquee-ink mb-2 flex justify-center border-4 py-2">
            <PixelText text="QUARTER" className="[--px:3px]" />
          </div>
          <div className="border-edge border-4">
            <div className="bg-led flex h-7 items-center justify-between px-2">
              <canvas ref={score} aria-hidden width={1} height={1} className="pixelated" />
              <canvas ref={time} aria-hidden width={1} height={1} className="pixelated" />
            </div>
            {/* The strip the game keeps above the board during a run. */}
            <div aria-hidden className="bg-field text-ink border-edge flex h-7 items-center gap-2 border-y-2 px-2">
              <PixelText text={!goal ? 'GOAL' : goal.cleared ? 'GOAL CLEARED!' : `GOAL ${goal.target.toUpperCase()}`} className="[--px:1px] sm:[--px:1.5px]" />
              <span className="border-edge h-2.5 min-w-0 flex-1 border">
                <span ref={bar} className="bg-link block h-full w-0" />
              </span>
              <PixelText text="TRY 1/3" className="[--px:1px] sm:[--px:1.5px]" />
              <span className="flex gap-0.5">
                <Coin size={1} />
                <Coin size={1} />
                <Coin size={1} spent />
              </span>
            </div>
            <div id="cabinet-screen" role="tabpanel" aria-labelledby={`tab-${game}`}>
              <DemoScreen key={game} game={game} score={score} time={time} bar={bar} onGoal={setGoal} label={GAME_COPY[game].alt} className="aspect-[3/4]" />
            </div>
          </div>
        </div>
      </div>
      <div className="border-edge bg-lo relative flex h-14 items-center justify-between border-4 px-6">
        <svg aria-hidden width="40" height="52" viewBox="0 0 20 26" shapeRendering="crispEdges" className="-mt-7">
          <path d="M4 0h12v11H4z" fill="var(--edge)" />
          <path d="M5 1h10v9H5z" fill="var(--marquee)" />
          <path d="M6 2h3v2H6z" fill="var(--hi)" />
          <path d="M9 11h2v11H9zM4 22h12v3H4z" fill="var(--edge)" />
        </svg>
        <button type="button" className="btn min-h-9 text-xs" onClick={() => setPlaying(!playing)}>
          {playing ? 'Pause demos' : 'Play demos'}
        </button>
      </div>
      <div aria-hidden className="border-edge bg-cab mx-4 flex h-14 items-center justify-center border-4 border-t-0 px-1">
        <span className="border-edge bg-lo flex items-center gap-3 border-2 px-3 py-1">
          <span className="bg-edge h-5 w-1.5" />
          <Coin />
        </span>
      </div>
    </div>
  );
}
