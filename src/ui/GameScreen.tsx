import { useEffect, useMemo, useRef, useState } from 'react';
import type { Ghost, RunSeed } from '../engine/ghost';
import { seedString } from '../engine/schedule';
import { GameSession } from '../engine/session';
import type { Hud, SessionResult } from '../engine/session';
import { shellColors } from '../engine/skins';
import type { SkinId } from '../engine/skins';
import { QUARTERS_PER_DAY } from '../engine/storage';
import type { GameDef } from '../engine/types';
import { Brief } from './Brief';
import { CreatorFrame } from './CreatorFrame';
import { Coins, PixelText } from './kit';
import { createReadout } from './readout';

interface Props {
  def: GameDef;
  seed: RunSeed;
  ghost: Ghost | null;
  skin: SkinId;
  scanlines: boolean;
  creator: boolean;
  /** Free play: ending the run leaves at once, without the freeze-frame. */
  quickQuit: boolean;
  /** 1-3 for a daily run, or null in free play. */
  tryNumber: number | null;
  /** First time in this game: show the goal and controls before the clock starts. */
  brief: boolean;
  /** A challenge link was opened mid-run: pause and say so, rather than drop the run. */
  linkWaiting: boolean;
  onBriefSeen: () => void;
  onEnd: (result: SessionResult) => void;
}

/** Hosts the canvas. Everything that changes per frame bypasses React. */
export function GameScreen({ def, seed, ghost, skin, scanlines, creator, quickQuit, tryNumber, brief, linkWaiting, onBriefSeen, onEnd }: Props) {
  const zoneRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const timeRef = useRef<HTMLCanvasElement>(null);
  const scoreRef = useRef<HTMLCanvasElement>(null);
  const noteRef = useRef<HTMLCanvasElement>(null);
  const sessionRef = useRef<GameSession | null>(null);
  const goalBarRef = useRef<HTMLDivElement>(null);
  const endRef = useRef(onEnd);
  const briefRef = useRef(onBriefSeen);
  const [paused, setPaused] = useState(false);
  const [vertical, setVertical] = useState(true);
  const [briefing, setBriefing] = useState(brief);
  const [cleared, setCleared] = useState(false);
  // An unplayed copy of the board, to read the day's goal from.
  const board = useMemo(() => def.create(seedString(seed, def.id)), [def, seed]);

  useEffect(() => {
    endRef.current = onEnd;
    briefRef.current = onBriefSeen;
  }, [onEnd, onBriefSeen]);

  useEffect(() => {
    const zone = zoneRef.current;
    const canvas = canvasRef.current;
    if (!zone || !canvas || !timeRef.current || !scoreRef.current || !noteRef.current) return;
    const colors = shellColors(skin);
    const outline = creator ? '#000000' : undefined;
    const time = createReadout(timeRef.current, creator ? 16 : 6, outline);
    const score = createReadout(scoreRef.current, creator ? 7 : 6, outline);
    const note = createReadout(noteRef.current, 4, outline);
    const ink = creator ? '#ffffff' : colors['led-ink'];
    const noteInk = creator ? '#ffffff' : colors['led-note'];
    let lastVertical: boolean | null = null;
    let wasCleared = false;
    let lastPercent = -1;
    const onHud = (hud: Hud): void => {
      time.set(hud.time, hud.hurry ? '#ff5a4d' : ink);
      score.set(hud.score, ink);
      if (hud.delta) note.set(`${hud.ahead ? 'AHEAD' : 'BEHIND'} ${hud.delta}`, hud.ahead ? '#4dff88' : '#ff7a6b');
      else note.set(hud.note, noteInk);
      const percent = Math.floor(hud.completion * 100);
      if (percent !== lastPercent && goalBarRef.current) {
        lastPercent = percent;
        goalBarRef.current.style.width = `${percent}%`;
      }
      if (hud.cleared && !wasCleared) {
        wasCleared = true;
        setCleared(true);
      }
      if (hud.vertical !== lastVertical && hud.vertical !== null) {
        lastVertical = hud.vertical;
        setVertical(hud.vertical);
      }
    };
    const session = new GameSession({
      canvas, zone, def, seed, ghost, skin, creator, quickQuit, brief, onHud,
      onBriefEnd: () => {
        setBriefing(false);
        briefRef.current();
      },
      onPause: setPaused,
      onEnd: (result) => endRef.current(result),
    });
    sessionRef.current = session;
    return () => {
      session.dispose();
      sessionRef.current = null;
    };
  }, [def, seed, ghost, skin, creator, quickQuit, brief]);

  useEffect(() => {
    if (linkWaiting) sessionRef.current?.pause();
  }, [linkWaiting]);

  const picture = <canvas ref={canvasRef} data-testid="game" className="pixelated block h-full w-full" aria-label={`${def.name} playfield`} />;

  const pauseButton = (
    <button
      type="button"
      aria-label="Pause"
      className={creator ? 'absolute bottom-1 left-1 grid size-11 cursor-pointer place-items-center text-white opacity-40' : 'btn w-11 !px-0'}
      onClick={() => sessionRef.current?.pause()}
    >
      <PixelText text="II" size={2} />
    </button>
  );

  const flipButton = def.id === 'slice' && (
    <button
      type="button"
      aria-label={`Wall direction: ${vertical ? 'vertical' : 'horizontal'}. Tap to switch`}
      className={`btn btn-coin ${creator ? 'absolute right-2 bottom-2 size-16 opacity-80' : 'min-h-14 w-full'}`}
      onPointerDown={() => sessionRef.current?.toggleOrientation()}
      onKeyDown={(e) => {
        if (e.key === 'Enter') sessionRef.current?.toggleOrientation();
      }}
    >
      <svg aria-hidden width="26" height="26" viewBox="0 0 13 13" shapeRendering="crispEdges" fill="currentColor">
        {vertical ? (
          <path d="M6 0h1v1h1v1h1v1H7v7h2v1H8v1H7v1H6v-1H5v-1H4v-1h2V3H4V2h1V1h1z" />
        ) : (
          <path d="M0 6h1V5h1V4h1v2h7V4h1v1h1v1h1v1h-1v1h-1v1h-1V7H3v2H2V8H1V7H0z" />
        )}
      </svg>
      {!creator && <PixelText text={vertical ? 'VERTICAL' : 'HORIZONTAL'} size={2} />}
    </button>
  );

  const briefCard = briefing && <Brief def={def} goal={def.brief(board)} rival={ghost} />;

  const pauseSheet = paused && (
    <div className="absolute inset-0 grid place-items-center bg-black/60">
      <div className="raised bg-face flex w-56 flex-col items-stretch gap-3 p-4 text-center">
        <PixelText text="PAUSED" size={3} className="self-center" />
        {linkWaiting && <p className="text-sm">Challenge link opened. It will be on the home screen after this run.</p>}
        <button type="button" autoFocus className="btn btn-coin" onClick={() => sessionRef.current?.resume()}>
          <PixelText text="RESUME" />
        </button>
        <button type="button" className="btn" onClick={() => sessionRef.current?.quit()}>
          End run
        </button>
      </div>
    </div>
  );

  if (creator) {
    return (
      <div ref={zoneRef} className="game-zone fixed inset-0">
        <CreatorFrame>
          <div className={`h-full ${scanlines ? 'scanlines' : ''}`}>{picture}</div>
          <div className="pointer-events-none absolute inset-x-0 top-2 flex flex-col items-center gap-1">
            <canvas ref={timeRef} data-testid="timer" />
            <canvas ref={scoreRef} />
          </div>
          <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center">
            <canvas ref={noteRef} />
          </div>
          {briefCard}
          {pauseButton}
          {flipButton}
          {pauseSheet}
        </CreatorFrame>
      </div>
    );
  }

  // 136px is the HUD, goal strip and frame; Slice needs another 60px for its button.
  const chrome = def.id === 'slice' ? 196 : 136;
  return (
    <div ref={zoneRef} className="game-zone bg-desk fixed inset-0 flex justify-center pt-[env(safe-area-inset-top)] sm:items-center">
      <div
        className="raised bg-face flex h-fit flex-col gap-1 p-1"
        style={{ width: `min(100vw, calc((100dvh - ${chrome}px - env(safe-area-inset-top) - env(safe-area-inset-bottom)) * 0.75), 36rem)` }}
      >
        <div className="flex h-14 items-stretch gap-1">
          <div className="sunken bg-led flex min-w-0 flex-1 items-center justify-between gap-2 px-3">
            <canvas ref={timeRef} data-testid="timer" />
            <div className="flex min-w-0 flex-col items-end gap-2">
              <canvas ref={scoreRef} />
              <canvas ref={noteRef} className="pixelated" />
            </div>
          </div>
          <div className="self-center">{pauseButton}</div>
        </div>
        <div className="sunken bg-field text-ink flex h-7 items-center gap-2 px-2" data-testid="goal">
          {cleared ? <PixelText text="GOAL CLEARED!" size={1.5} className="text-good" /> : <PixelText text={`GOAL ${def.target(board)}`} size={1.5} />}
          <div aria-hidden className="border-edge h-2.5 min-w-0 flex-1 border">
            <div ref={goalBarRef} className={`h-full w-0 ${cleared ? 'bg-good' : 'bg-title'}`} />
          </div>
          {tryNumber === null ? (
            <PixelText text="FREE PLAY" size={1.5} />
          ) : (
            <>
              <PixelText text={`TRY ${tryNumber}/${QUARTERS_PER_DAY}`} size={1.5} />
              <Coins left={QUARTERS_PER_DAY - tryNumber} size={16} />
            </>
          )}
        </div>
        <div className={`sunken relative aspect-[3/4] w-full p-[2px]`}>
          <div className={`relative h-full ${scanlines ? 'scanlines' : ''}`}>{picture}</div>
          {briefCard}
          {pauseSheet}
        </div>
        {flipButton}
      </div>
    </div>
  );
}
