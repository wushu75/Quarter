import type { ReactNode } from 'react';
import { GLYPH_W, glyphRuns } from '../../src/engine/font';

type Run = readonly [x: number, y: number, h: number];

/** Column bytes for characters the game's font leaves out: lower case and a little punctuation. */
const EXTRA: Record<string, string> = {
  a: '2054547840', b: '7f28444438', c: '3844444428', d: '384444287f', e: '3854545418', f: '00087e0902', g: '18a4a49c78',
  h: '7f08040478', i: '00447d4000', j: '2040403d00', k: '7f10284400', l: '00417f4000', m: '7c04780478', n: '7c08040478',
  o: '3844444438', p: 'fc18242418', q: '18242418fc', r: '7c08040408', s: '4854545424', t: '04043f4424', u: '3c4040207c',
  v: '1c2040201c', w: '3c4030403c', x: '4428102844', y: '4c9090907c', z: '4464544c44',
  _: '4040404040', '—': '0808080808', '→': '08082a1c08', '•': '0018180000',
};

function runsOf(char: string): Run[] {
  const hex = EXTRA[char];
  if (!hex) return glyphRuns(char);
  const runs: Run[] = [];
  for (let col = 0; col < 5; col++) {
    const bits = parseInt(hex.slice(col * 2, col * 2 + 2), 16);
    for (let y = 0; y < 8; y++) {
      let h = 0;
      while ((bits >> (y + h)) & 1) h++;
      if (h) runs.push([col, y, h]);
      y += h;
    }
  }
  return runs;
}

const paths = new Map<string, string>();

function pathOf(word: string): string {
  let path = paths.get(word);
  if (path === undefined) {
    path = [...word].flatMap((char, i) => runsOf(char).map(([x, y, h]) => `M${i * GLYPH_W + x} ${y}h1v${h}h-1z`)).join('');
    paths.set(word, path);
  }
  return path;
}

/**
 * The game's bitmap font, tinted with the current text colour. Words wrap like text.
 * One pixel is 2px unless a class such as `[--px:3px]` here or on a parent says otherwise.
 */
export function PixelText({ text, className = '' }: { text: string; className?: string }) {
  const rows = /[gpqy]/.test(text) ? 8 : 7;
  return (
    <span className={`relative inline-flex max-w-full flex-wrap gap-x-[calc(7*var(--px,2px))] gap-y-[calc(4*var(--px,2px))] ${className}`}>
      <span className="sr-only">{text}</span>
      {text.split(' ').map((word, i) => {
        const w = word.length * GLYPH_W - 1;
        return (
          <svg
            key={i}
            aria-hidden
            className="shrink-0"
            style={{ width: `calc(${w}*var(--px,2px))`, height: `calc(${rows}*var(--px,2px))` }}
            viewBox={`0 0 ${w} ${rows}`}
            shapeRendering="crispEdges"
          >
            <path d={pathOf(word)} fill="currentColor" />
          </svg>
        );
      })}
    </span>
  );
}

const INK: Record<string, string> = {
  k: 'var(--edge)',
  y: 'var(--accent)',
  w: 'var(--hi)',
  f: 'var(--hi)',
  s: 'var(--lo)',
  b: 'var(--link)',
  r: 'var(--marquee)',
};

/** Pixel art written as text, one path per colour. */
export function PixelArt({ rows, size, className = '' }: { rows: readonly string[]; size: number; className?: string }) {
  const byInk = new Map<string, string>();
  rows.forEach((row, y) => {
    for (const { 0: run, index } of row.matchAll(/([a-z])\1*/g)) {
      const ink = run[0] as string;
      byInk.set(ink, `${byInk.get(ink) ?? ''}M${index} ${y}h${run.length}v1h-${run.length}z`);
    }
  });
  const w = Math.max(...rows.map((r) => r.length));
  return (
    <svg aria-hidden className={`shrink-0 ${className}`} width={w * size} height={rows.length * size} viewBox={`0 0 ${w} ${rows.length}`} shapeRendering="crispEdges">
      {[...byInk].map(([ink, d]) => (
        <path key={ink} d={d} fill={INK[ink]} />
      ))}
    </svg>
  );
}

export function Coin({ size = 2, spent = false }: { size?: number; spent?: boolean }) {
  return (
    <svg aria-hidden className={`shrink-0 ${spent ? 'opacity-30' : ''}`} width={11 * size} height={11 * size} viewBox="0 0 11 11" shapeRendering="crispEdges">
      <path d="M3 0h5v1h2v2h1v5h-1v2H8v1H3v-1H1V8H0V3h1V1h2z" fill="var(--edge)" />
      <path d="M3 1h5v1h1v1h1v5H9v1H8v1H3V9H2V8H1V3h1V2h1z" fill="var(--accent)" />
      <path d="M3 1h4v1H3zM2 2h1v1H2zM1 3h1v4H1z" fill="var(--hi)" />
      <path d="M4 3h3v1H4zM3 4h1v3H3zM7 4h1v3H7zM4 7h3v1H4zM6 6h1v1H6zM8 8h1v1H8z" fill="var(--accent-ink)" />
    </svg>
  );
}

export function Window({ title, id, className = '', children }: { title: string; id?: string; className?: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={id && `${id}-heading`} className={`raised bg-face text-ink p-1 ${className}`}>
      <div className="bg-title text-title-ink flex min-h-8 items-center justify-between gap-2 pr-1 pl-2">
        <PixelText text={title} />
        <span aria-hidden className="raised bg-face text-ink grid size-6 place-items-center">
          <PixelArt rows={['k.....k', '.k...k.', '..k.k..', '...k...', '..k.k..', '.k...k.', 'k.....k']} size={1.5} className="[&>path]:fill-current" />
        </span>
      </div>
      {children}
    </section>
  );
}
