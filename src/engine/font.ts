/** The classic 5x7 LCD font as column bytes (bit 0 is the top row), space to Z. */
const GLYPHS =
  '0000000000' + '00005f0000' + '0007000700' + '147f147f14' + '242a7f2a12' + '2313086462' + '3649562050' + '0008070300' +
  '001c224100' + '0041221c00' + '2a1c7f1c2a' + '08083e0808' + '0080703000' + '0808080808' + '0000606000' + '2010080402' +
  '3e5149453e' + '00427f4000' + '7249494946' + '2141494d33' + '1814127f10' + '2745454539' + '3c4a494931' + '4121110907' +
  '3649494936' + '464949291e' + '0000140000' + '0040340000' + '0008142241' + '1414141414' + '0041221408' + '0201590906' +
  '3e415d594e' + '7c1211127c' + '7f49494936' + '3e41414122' + '7f4141413e' + '7f49494941' + '7f09090901' + '3e41415173' +
  '7f0808087f' + '00417f4100' + '2040413f01' + '7f08142241' + '7f40404040' + '7f021c027f' + '7f0408107f' + '3e4141413e' +
  '7f09090906' + '3e4151215e' + '7f09192946' + '2649494932' + '03017f0103' + '3f4040403f' + '1f2040201f' + '3f4038403f' +
  '6314081463' + '0304780403' + '6159494d43';

export const GLYPH_W = 6;
export const GLYPH_H = 7;

/** Lit pixels of a string, as vertical runs: [x, y, height]. */
export function glyphRuns(text: string): [number, number, number][] {
  const runs: [number, number, number][] = [];
  const upper = text.toUpperCase();
  for (let c = 0; c < upper.length; c++) {
    const code = upper.charCodeAt(c) - 32;
    if (code <= 0 || code > 58) continue;
    for (let col = 0; col < 5; col++) {
      const at = (code * 5 + col) * 2;
      const bits = parseInt(GLYPHS.slice(at, at + 2), 16);
      for (let y = 0; y < 8; y++) {
        if (!((bits >> y) & 1)) continue;
        let h = 1;
        while ((bits >> (y + h)) & 1) h++;
        runs.push([c * GLYPH_W + col, y, h]);
        y += h;
      }
    }
  }
  return runs;
}

const cache = new Map<string, [number, number, number][]>();

export function textWidth(text: string, scale = 1): number {
  return (text.length * GLYPH_W - 1) * scale;
}

export interface TextStyle {
  color: string;
  scale?: number;
  align?: 'left' | 'center' | 'right';
  shadow?: string;
  /** Draws a one-pixel border in this colour, for text over busy scenery. */
  outline?: string;
}

export function drawText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, style: TextStyle): void {
  const scale = style.scale ?? 1;
  let runs = cache.get(text);
  if (!runs) {
    runs = glyphRuns(text);
    if (cache.size > 500) cache.clear();
    cache.set(text, runs);
  }
  const w = textWidth(text, scale);
  const left = Math.round(style.align === 'center' ? x - w / 2 : style.align === 'right' ? x - w : x);
  const top = Math.round(y);
  const pass = (color: string, dx: number, dy: number): void => {
    ctx.fillStyle = color;
    for (const [gx, gy, h] of runs) ctx.fillRect(left + gx * scale + dx, top + gy * scale + dy, scale, h * scale);
  };
  if (style.outline) {
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [-1, -1], [1, -1], [-1, 1]] as const) {
      pass(style.outline, dx * Math.ceil(scale / 2), dy * Math.ceil(scale / 2));
    }
  }
  if (style.shadow) pass(style.shadow, scale, scale);
  pass(style.color, 0, 0);
}
