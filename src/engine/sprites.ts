/** Pixel art written as text, baked once per skin into small canvases. */

export type Sprite = HTMLCanvasElement;

export function bake(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx);
  return canvas;
}

/** `legend` maps characters to colours; anything else is transparent. */
export function spriteFrom(rows: readonly string[], legend: Record<string, string>, outline?: string): Sprite {
  const w = Math.max(...rows.map((r) => r.length)) + 2;
  const h = rows.length + 2;
  return bake(w, h, (ctx) => {
    const lit = (x: number, y: number): boolean => (rows[y]?.[x] ?? '.') in legend;
    if (outline) {
      ctx.fillStyle = outline;
      for (let y = -1; y <= rows.length; y++) {
        for (let x = -1; x < w - 1; x++) {
          if (!lit(x, y) && (lit(x - 1, y) || lit(x + 1, y) || lit(x, y - 1) || lit(x, y + 1))) {
            ctx.fillRect(x + 1, y + 1, 1, 1);
          }
        }
      }
    }
    rows.forEach((row, y) => {
      [...row].forEach((ch, x) => {
        const color = legend[ch];
        if (!color) return;
        ctx.fillStyle = color;
        ctx.fillRect(x + 1, y + 1, 1, 1);
      });
    });
  });
}

export function mirror(rows: readonly string[]): string[] {
  const w = Math.max(...rows.map((r) => r.length));
  return rows.map((r) => [...r.padEnd(w, '.')].reverse().join(''));
}

/** Draws with the sprite's bottom centre at (x, y). */
export function stand(ctx: CanvasRenderingContext2D, sprite: Sprite, x: number, y: number): void {
  ctx.drawImage(sprite, snap(x - sprite.width / 2), snap(y - sprite.height));
}

/** Canvases render at 2x, so half-pixel positions stay crisp and move smoothly. */
export function snap(v: number): number {
  return Math.round(v * 2) / 2;
}
