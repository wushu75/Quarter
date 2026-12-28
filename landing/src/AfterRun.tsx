import { DemoScreen } from './DemoScreen';
import { GAME_COPY } from './copy';
import { GHOST } from './icons';
import { Coin, PixelArt, PixelText, Window } from './pixels';

const POINTS = [
  ['Race my ghost.', 'On a phone it opens your share sheet. On a computer it copies the challenge link.'],
  ['Same board, your ghost.', "Your friend opens the link and races your run. There's nothing to install or sign up for."],
  ['6-second replay.', 'The end of your run plays back right there, ready to save or send.'],
] as const;

const GHOST_TIPS = [
  ['Who is the ghost?', "It's the opponent you race. Open a friend's challenge link to race theirs. Otherwise, your 2nd and 3rd daily tries race your own best run of the day, tagged YOU."],
  ['Got a link in a message?', "Paste only the part that starts with quarterrun.com, right to the end. Then drop a Quarter to race it, or tap RACE THE GHOST if it's an older board or you're out of tries."],
  ["Where's my ghost in the replay?", 'The 6-second replay plays back the run you just did. That run only becomes a ghost when a friend races it, or when you do on your next daily try.'],
] as const;

export function AfterRun() {
  return (
    <Window title="RACE_MY_GHOST.EXE" id="after">
      <div className="grid items-center gap-8 px-3 py-5 sm:px-6 md:grid-cols-2 lg:gap-10 lg:px-10 lg:py-8">
        <div className="flex flex-col gap-5">
          <h2 id="after-heading">
            <PixelText text="Challenge a friend" className="[--px:2px] sm:[--px:3px]" />
          </h2>
          <ul className="flex flex-col gap-4 text-sm leading-relaxed">
            {POINTS.map(([point, detail]) => (
              <li key={point}>
                <strong className="block text-base">{point}</strong>
                {detail}
              </li>
            ))}
          </ul>
        </div>
        <Results />
      </div>
      <GhostTip />
    </Window>
  );
}

function GhostTip() {
  return (
    <div className="sunken bg-field mx-3 mb-5 flex flex-col gap-4 p-4 sm:mx-6 lg:mx-10 lg:mb-8">
      <h3 className="flex items-center gap-3">
        <PixelArt rows={GHOST} size={2} />
        <PixelText text="TIP: HOW GHOSTS WORK" className="[--px:1.5px] sm:[--px:2px]" />
      </h3>
      <ul className="grid gap-4 text-sm leading-relaxed md:grid-cols-3 md:gap-6">
        {GHOST_TIPS.map(([point, detail]) => (
          <li key={point}>
            <strong className="block">{point}</strong>
            {detail}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A picture of the game's results screen, from the same run as the sample score card. Nothing in it can be pressed. */
function Results() {
  return (
    <div
      role="img"
      aria-label="The screen after a run: a score of 2,140m, one try left today, a large button to challenge a friend, and a replay of the last 6 seconds"
      className="border-edge bg-desk mx-auto w-full max-w-[24rem] border-4 p-3 select-none"
    >
      <div aria-hidden className="raised bg-face p-[3px]">
        <div className="bg-title text-title-ink flex min-h-7 items-center px-2">
          <PixelText text="QUARTER #002" className="[--px:1.5px]" />
        </div>
        <div className="flex flex-col gap-2.5 p-2.5">
          <div className="sunken bg-led text-led-ink flex flex-col items-center gap-2.5 px-3 py-3.5">
            <PixelText text="EATEN!" />
            <PixelText text="2,140M" className="[--px:4px]" />
            <PixelText text="* DAILY CLEAR *" className="text-led-note [--px:1.5px]" />
          </div>
          <div className="flex items-center justify-center gap-3 text-sm">
            <span className="flex gap-1">
              <Coin />
              <Coin spent />
              <Coin spent />
            </span>
            1 try left today
          </div>
          {/* Like the game, a phone offers its share sheet and a computer copies the link. */}
          <div className="raised bg-accent text-accent-ink hidden min-h-20 flex-col items-center justify-center gap-2 pointer-coarse:flex">
            <PixelText text="RACE MY GHOST" className="[--px:2.5px] sm:[--px:3px]" />
            <span className="text-xs sm:text-sm">Send a friend this run to beat</span>
          </div>
          <div className="raised bg-accent text-accent-ink flex min-h-20 flex-col items-center justify-center gap-2 px-2 text-center pointer-coarse:hidden">
            <PixelText text="COPY CHALLENGE LINK" className="justify-center" />
            <span className="text-xs">A friend races your ghost on this board</span>
          </div>
          <div className="raised flex min-h-11 items-center justify-center">
            <PixelText text="DROP QUARTER (1 LEFT)" className="[--px:1.5px]" />
          </div>
          <div className="flex gap-3">
            <div className="sunken w-24 shrink-0 p-0.5">
              <DemoScreen game="downhill" round={3} label={GAME_COPY.downhill.alt} className="aspect-[9/16]" />
            </div>
            <div className="flex flex-1 flex-col justify-center gap-2 text-center text-sm">
              <PixelText text="LAST 6 SECONDS" className="[--px:1.5px]" />
              <span className="raised grid min-h-10 place-items-center">Share clip</span>
              <span className="raised grid min-h-10 place-items-center">Save clip</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
