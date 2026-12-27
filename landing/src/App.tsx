import { useMemo, useState, useSyncExternalStore } from 'react';
import type { SkinId } from '../../src/engine/skins';
import { GAME_IDS } from '../../src/engine/types';
import type { GameId } from '../../src/engine/types';
import { DemoScreen } from './DemoScreen';
import { AfterRun } from './AfterRun';
import { Hero } from './Hero';
import { PlayLink } from './PlayLink';
import { ShareDemo } from './ShareDemo';
import { useCountdown, useTodaysGame, useUtcTime } from './clock';
import { APP_URL, CONTACT_EMAIL } from './config';
import { FAQ, GAME_COPY, HOW } from './copy';
import { CLIP, GHOST, GLOBE, THREE_COINS } from './icons';
import { Coin, PixelArt, PixelText, Window } from './pixels';
import { LookContext } from './skin';
import type { Look } from './skin';

const REDUCED = '(prefers-reduced-motion: reduce)';

function useReducedMotion(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const query = matchMedia(REDUCED);
      query.addEventListener('change', onChange);
      return () => query.removeEventListener('change', onChange);
    },
    () => matchMedia(REDUCED).matches,
    () => true,
  );
}

function applySkin(skin: SkinId): void {
  document.documentElement.dataset.skin = skin;
  const desk = getComputedStyle(document.documentElement).getPropertyValue('--desk');
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', desk);
}

export function App() {
  const [skin, setSkinState] = useState<SkinId>('win95');
  const [scanlines, setScanlines] = useState(false);
  const [chosen, setPlaying] = useState<boolean | null>(null);
  const reduced = useReducedMotion();
  const playing = chosen ?? !reduced;
  const look = useMemo<Look>(
    () => ({
      skin,
      setSkin: (next) => {
        applySkin(next);
        setSkinState(next);
      },
      scanlines,
      setScanlines,
      playing,
      setPlaying,
    }),
    [skin, scanlines, playing],
  );

  return (
    <LookContext value={look}>
      <TopBar />
      <main className="mx-auto flex max-w-[70rem] flex-col gap-5 px-2 py-4 sm:gap-8 sm:px-4 sm:py-8">
        <Hero />
        <Games />
        <HowItWorks />
        <AfterRun />
        <ShareDemo />
        <Faq />
        <Closing />
      </main>
      <Taskbar />
      {scanlines && <div aria-hidden className="scanlines" />}
    </LookContext>
  );
}

function TopBar() {
  const left = useCountdown();
  return (
    <header className="raised bg-face text-ink sticky top-0 z-40 pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex h-14 max-w-[70rem] items-center justify-between gap-3 px-3 sm:px-4">
        <a href="#top" className="flex min-h-11 items-center gap-2.5">
          <Coin />
          <PixelText text="QUARTER" />
        </a>
        <p className="sunken bg-led text-led-ink hidden items-center px-4 py-2.5 md:flex">
          <PixelText text={`NEXT BOARD IN ${left}`} />
        </p>
        <a href={APP_URL} className="btn btn-coin px-4">
          <PixelText text="PLAY NOW →" className="[--px:1.5px] sm:[--px:2px]" />
        </a>
      </div>
    </header>
  );
}

/** The part of each game's tall screen that suits a wide card. */
const CROP: Record<GameId, string> = { downhill: 'object-[50%_12%]', slice: 'object-[50%_30%]', bumper: 'object-[50%_30%]' };

function Games() {
  const today = useTodaysGame();
  return (
    <Window title="GAMES.DIR" id="games">
      <div className="flex flex-col gap-5 px-3 py-5 sm:px-6 lg:px-10 lg:py-8">
        <h2 id="games-heading">
          <PixelText text="Three rotating classics" className="[--px:2px] sm:[--px:3px]" />
        </h2>
        <p className="max-w-[42rem] text-sm leading-relaxed">
          Your first run of each game opens with its goal and one control hint. The clock gives you a moment to read it, then starts with your first move.
        </p>
        <div className="grid gap-5 md:grid-cols-3 md:gap-4 lg:gap-6">
          {GAME_IDS.map((id) => {
            const game = GAME_COPY[id];
            return (
              <article key={id} className="raised bg-face flex flex-col p-2">
                <div className="sunken p-0.5">
                  <DemoScreen game={id} round={1} label={game.alt} className={`aspect-[5/4] ${CROP[id]}`} />
                  <div className="flex flex-col items-center gap-2 bg-black px-2 py-3 text-center text-white md:min-h-36 lg:min-h-28">
                    <PixelText text={game.brief.goal[0].toUpperCase()} className="justify-center text-[#ffd83d] [--px:2px]" />
                    <p className="text-sm leading-snug text-balance">{game.brief.goal[1]}</p>
                    <p className="text-xs leading-snug text-balance opacity-80">
                      <span className="hidden pointer-coarse:inline">{game.brief.touch}</span>
                      <span className="pointer-coarse:hidden">{game.brief.keys}</span>
                    </p>
                  </div>
                </div>
                <div className="flex flex-1 flex-col gap-3 px-2 pt-4 pb-2">
                  <h3>
                    <PixelText text={game.name} className="[--px:3px]" />
                  </h3>
                  <p className="flex flex-wrap gap-2 text-xs">
                    <span className="border-edge bg-field border px-2 py-1">{game.days}</span>
                    {today === id && <strong className="border-edge bg-accent text-accent-ink border px-2 py-1">TODAY</strong>}
                  </p>
                  <p className="text-sm leading-relaxed">
                    <em className="text-muted block">{game.spirit}</em>
                    {game.body}
                  </p>
                  <a href={APP_URL} className="btn mt-auto font-bold">
                    Play today's run →
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </Window>
  );
}

const ICONS = { coins: THREE_COINS, globe: GLOBE, ghost: GHOST, clip: CLIP };

function HowItWorks() {
  return (
    <Window title="HOW_IT_WORKS.TXT" id="how">
      <div className="sunken bg-field mt-1 px-4 py-6 sm:px-8 lg:px-10 lg:py-9">
        <h2 id="how-heading">
          <PixelText text="Why it's addictive" className="[--px:2px] sm:[--px:3px]" />
        </h2>
        <ul className="mt-7 grid gap-x-12 gap-y-8 md:grid-cols-2">
          {HOW.map(({ icon, title, body }) => (
            <li key={title} className="flex items-start gap-4">
              <span className="raised bg-face grid size-16 shrink-0 place-items-center">
                <PixelArt rows={ICONS[icon]} size={2.5} />
              </span>
              <div>
                <h3 className="font-bold">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed">{body}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </Window>
  );
}

function Faq() {
  return (
    <Window title="README.TXT" id="faq" className="mx-auto w-full max-w-[52rem]">
      <div className="px-3 py-5 sm:px-6 sm:py-7">
        <h2 id="faq-heading">
          <PixelText text="Quick questions" className="[--px:2px] sm:[--px:3px]" />
        </h2>
        <div className="mt-5 flex flex-col gap-2">
          {FAQ.map(({ q, a }) => (
            <details key={q} className="group">
              <summary className="btn w-full justify-start gap-3 py-3 text-left font-bold">
                <span aria-hidden className="border-edge bg-field grid size-4 shrink-0 place-items-center border">
                  <svg width="8" height="8" viewBox="0 0 8 8" shapeRendering="crispEdges" fill="var(--ink)">
                    <path d="M0 3h8v2H0z" />
                    <path d="M3 0h2v8H3z" className="group-open:hidden" />
                  </svg>
                </span>
                <span>{q}</span>
              </summary>
              <p className="sunken bg-field p-4 text-sm leading-relaxed">{a}</p>
            </details>
          ))}
        </div>
      </div>
    </Window>
  );
}

function Closing() {
  return (
    <Window title="INSERT COIN" id="play" className="mx-auto my-4 w-full max-w-[36rem] sm:my-10">
      <div className="flex flex-col items-center gap-6 px-3 py-8 sm:px-8">
        <span className="flex gap-3">
          <Coin size={4} />
          <Coin size={4} />
          <Coin size={4} />
        </span>
        <h2 id="play-heading">
          <PixelText text="Your 3 Quarters are waiting." className="justify-center [--px:2px] sm:[--px:3px]" />
        </h2>
        <PlayLink />
      </div>
    </Window>
  );
}

function Taskbar() {
  const time = useUtcTime();
  return (
    <footer className="raised bg-face text-ink pb-[env(safe-area-inset-bottom)] text-xs">
      <div className="flex min-h-12 items-center justify-between gap-2 px-1.5 py-1.5">
        <span aria-hidden className="raised flex h-9 shrink-0 items-center gap-1.5 px-2 text-sm font-bold">
          <Coin size={1.5} />
          Start
        </span>
        <p className="text-center leading-relaxed">
          Quarter • Made in London •{' '}
          <a href={`mailto:${CONTACT_EMAIL}`} className="text-link inline-block py-1 underline">
            {CONTACT_EMAIL}
          </a>
        </p>
        <span className="sunken flex h-9 shrink-0 items-center px-3 whitespace-nowrap">{time} UTC</span>
      </div>
    </footer>
  );
}
