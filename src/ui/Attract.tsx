import { useEffect, useRef } from 'react';
import { isTouchDevice } from '../engine/input';
import { FixedLoop } from '../engine/loop';
import { CANVAS_SCALE } from '../engine/session';
import type { SkinId } from '../engine/skins';
import { VIEW_H, VIEW_W } from '../engine/types';
import type { GameDef } from '../engine/types';

/** The cabinet's demo screen: a bot plays practice layouts, never the daily one. */
export function Attract({ def, skin, active }: { def: GameDef; skin: SkinId; active: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    canvas.width = VIEW_W * CANVAS_SCALE;
    canvas.height = VIEW_H * CANVAS_SCALE;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;
    const touch = isTouchDevice();
    let round = 0;
    let wait = 0;
    let sim = def.create(`attract-${round}`);
    const step = (): void => {
      sim.step(def.bot(sim));
      sim.sfx.length = 0;
      if (sim.over && ++wait > 80) {
        wait = 0;
        sim = def.create(`attract-${++round}`);
      }
    };
    const render = (alpha: number): void => {
      ctx.setTransform(CANVAS_SCALE, 0, 0, CANVAS_SCALE, 0, 0);
      ctx.imageSmoothingEnabled = false;
      def.render(ctx, sim, { alpha, skin, ghost: null, touch });
    };
    for (let i = 0; i < 240 && !sim.over; i++) step();
    render(1);
    if (!active || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const loop = new FixedLoop({ step, render });
    loop.start();
    return () => loop.stop();
  }, [def, skin, active]);
  return <canvas ref={ref} aria-hidden className="pixelated block h-full w-full object-cover object-[50%_35%]" />;
}
