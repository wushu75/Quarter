import { DT } from './loop';
import { Rng } from './prng';

interface Particle {
  x: number; y: number; vx: number; vy: number;
  life: number; max: number; size: number; color: string;
}

export interface Burst {
  x: number; y: number; count: number; speed: number; life: number; size: number;
  /** A key into the game's palette. */
  color: string;
  vx?: number; vy?: number;
}

/** Decoration only. Uses its own random stream, so it can never affect gameplay. */
export class Particles {
  readonly list: Particle[] = [];
  private readonly rng = new Rng(1995);

  burst(b: Burst): void {
    for (let i = 0; i < b.count && this.list.length < 240; i++) {
      const life = b.life * this.rng.range(0.5, 1);
      this.list.push({
        x: b.x, y: b.y,
        vx: (b.vx ?? 0) + this.rng.range(-b.speed, b.speed),
        vy: (b.vy ?? 0) + this.rng.range(-b.speed, b.speed),
        life, max: life, size: this.rng.chance(0.4) ? b.size + 1 : b.size, color: b.color,
      });
    }
  }

  step(gravity = 0): void {
    let kept = 0;
    for (const p of this.list) {
      p.life -= DT;
      if (p.life <= 0) continue;
      p.vy += gravity * DT;
      p.x += p.vx * DT;
      p.y += p.vy * DT;
      this.list[kept++] = p;
    }
    this.list.length = kept;
  }

  draw(ctx: CanvasRenderingContext2D, colors: Record<string, string>, offsetY = 0): void {
    for (const p of this.list) {
      ctx.fillStyle = colors[p.color] ?? '#fff';
      const size = p.life < p.max * 0.35 ? Math.max(1, p.size - 1) : p.size;
      ctx.fillRect(Math.round(p.x), Math.round(p.y - offsetY), size, size);
    }
  }
}
