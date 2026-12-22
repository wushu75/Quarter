export type SkinId = 'win95' | 'gameboy' | 'crt';

export interface Skin {
  id: SkinId;
  name: string;
  club: boolean;
}

export const SKINS: readonly Skin[] = [
  { id: 'win95', name: 'Win95 Gray', club: false },
  { id: 'gameboy', name: 'Game Boy Olive', club: true },
  { id: 'crt', name: 'CRT Phosphor Green', club: true },
];

/** Four real shades, darkest first. */
const GB = ['#0f2a0f', '#2f5a2b', '#7f9a1c', '#b5c93a'] as const;
/** Phosphor ramp, unlit tube first. */
const CRT = ['#020a04', '#0a2a12', '#12602a', '#1fa84a', '#3dff7a', '#c8ffd8'] as const;

/** A colour as [full-colour hex, Game Boy shade 0-3, phosphor level 0-5]. */
export type Tok = readonly [string, 0 | 1 | 2 | 3, 0 | 1 | 2 | 3 | 4 | 5];

export function paint(tok: Tok, skin: SkinId): string {
  return skin === 'win95' ? tok[0] : skin === 'gameboy' ? GB[tok[1]] : CRT[tok[2]];
}

/** Builds a per-skin lookup for a game's colour table. */
export function palette<K extends string>(toks: Record<K, Tok>): (skin: SkinId) => Record<K, string> {
  const cache = new Map<SkinId, Record<K, string>>();
  return (skin) => {
    let hit = cache.get(skin);
    if (!hit) {
      hit = {} as Record<K, string>;
      for (const key of Object.keys(toks) as K[]) hit[key] = paint(toks[key], skin);
      cache.set(skin, hit);
    }
    return hit;
  };
}

/** Colours of the arcade shell, shared by the page (as CSS variables) and the clip renderer. */
export const shellColors = palette({
  desk: ['#008080', 1, 0],
  face: ['#c0c0c0', 2, 1],
  hi: ['#ffffff', 3, 3],
  lo: ['#808080', 1, 0],
  edge: ['#000000', 0, 2],
  ink: ['#000000', 0, 5],
  muted: ['#404040', 0, 4],
  title: ['#000080', 0, 2],
  'title-ink': ['#ffffff', 3, 5],
  field: ['#ffffff', 3, 0],
  led: ['#120000', 0, 0],
  'led-ink': ['#ff3b30', 3, 4],
  'led-note': ['#ffd166', 3, 5],
  accent: ['#ffd83d', 3, 4],
  'accent-ink': ['#000000', 0, 0],
  good: ['#007a33', 0, 5],
  bad: ['#b00020', 0, 3],
});
