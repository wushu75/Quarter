import { SKINS } from '../../src/engine/skins';
import { DemoScreen } from './DemoScreen';
import { GAME_COPY } from './copy';
import { PixelText, Window } from './pixels';
import { useLook } from './skin';

export function ShareDemo() {
  return (
    <Window title="SHARE_CARD.EXE" id="share">
      <div className="grid gap-8 px-3 py-5 sm:px-6 lg:grid-cols-2 lg:gap-10 lg:px-10 lg:py-8">
        <div className="flex min-w-0 flex-col gap-4">
          <h2 id="share-heading">
            <PixelText text="Spoiler-free score cards" className="[--px:2px] sm:[--px:3px]" />
          </h2>
          <Chat />
        </div>
        <LookPreview />
      </div>
    </Window>
  );
}

function Chat() {
  return (
    <div className="sunken bg-field flex flex-1 flex-col justify-center gap-3 p-4">
      <div className="border-edge bg-accent text-accent-ink relative ml-auto max-w-[24rem] border-2 p-3 text-[13px] leading-relaxed sm:text-sm">
        <p>QUARTER #001 | Downhill</p>
        <p>
          2,140m <span aria-hidden>🌲🌲🌲🏔️</span> (Try 2/3)
        </p>
        <p className="break-words">Beat my ghost: quarterrun.com/#g=WE4BBA...</p>
        <Tail className="right-4 fill-accent" />
      </div>
      <div className="border-edge bg-face text-ink relative mt-3 mr-auto border-2 p-3 text-[13px] sm:text-sm">
        <p>ok, I'm beating that</p>
        <Tail className="left-4 -scale-x-100 fill-face" />
      </div>
    </div>
  );
}

function Tail({ className }: { className: string }) {
  return (
    <svg aria-hidden width="12" height="12" viewBox="0 0 6 6" shapeRendering="crispEdges" className={`absolute -bottom-3 ${className}`}>
      <path d="M0 0h6v6H5V5H4V4H3V3H2V2H1V1H0z" className="fill-edge" />
      <path d="M1 -1h4v5H4V3H3V2H2V1H1z" />
    </svg>
  );
}

function LookPreview() {
  const { skin, setSkin, scanlines, setScanlines } = useLook();
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <h2>
        <PixelText text="Look Preview" className="[--px:2px] sm:[--px:3px]" />
      </h2>
      <div className="grid flex-1 grid-cols-1 gap-4 min-[420px]:grid-cols-[minmax(0,1fr)_9rem] sm:grid-cols-[minmax(0,1fr)_12rem]">
        <div className="flex flex-col gap-4">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-3 text-sm leading-relaxed">Pick a palette. The whole page changes with it.</legend>
            {SKINS.map(({ id, name }) => (
              <label key={id} className="btn has-checked:bg-title has-checked:text-title-ink has-checked:sunken has-focus-visible:outline-2 has-focus-visible:-outline-offset-[7px] has-focus-visible:outline-dotted justify-start">
                <input type="radio" name="skin" value={id} checked={skin === id} onChange={() => setSkin(id)} className="sr-only" />
                <span aria-hidden data-skin={id} className="border-edge flex h-5 w-8 border">
                  <span className="bg-desk flex-1" />
                  <span className="bg-face flex-1" />
                  <span className="bg-accent flex-1" />
                </span>
                <span>{name}</span>
              </label>
            ))}
          </fieldset>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
            <input type="checkbox" checked={scanlines} onChange={(e) => setScanlines(e.target.checked)} className="peer sr-only" />
            <span aria-hidden className="sunken bg-field grid size-6 shrink-0 place-items-center peer-focus-visible:outline-2 peer-focus-visible:outline-dotted">
              {scanlines && <PixelText text="X" className="[--px:1.5px]" />}
            </span>
            CRT scanlines
          </label>
        </div>
        <div className="sunken self-start p-0.5">
          <DemoScreen game="bumper" round={2} label={GAME_COPY.bumper.alt} className="aspect-[4/3] min-[420px]:aspect-[3/4]" />
        </div>
      </div>
    </div>
  );
}
