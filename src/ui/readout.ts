import { GLYPH_H, drawText, textWidth } from '../engine/font';

export interface Readout {
  set(text: string, color: string): void;
}

/** Paints HUD text straight to a small canvas, so a changing score never touches React. */
export function createReadout(canvas: HTMLCanvasElement, scale: number, outline?: string): Readout {
  const ctx = canvas.getContext('2d');
  let shown = '';
  return {
    set(text, color) {
      const key = `${text}|${color}`;
      if (key === shown || !ctx) return;
      shown = key;
      const pad = outline ? scale : 0;
      canvas.width = Math.max(1, textWidth(text, scale) + pad * 2);
      canvas.height = GLYPH_H * scale + pad * 2;
      canvas.style.width = `${canvas.width / 2}px`;
      canvas.style.height = `${canvas.height / 2}px`;
      drawText(ctx, text, pad, pad, { color, scale, outline });
    },
  };
}
