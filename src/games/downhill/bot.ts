import { IDLE_INPUT, VIEW_W } from '../../engine/types';
import type { InputFrame } from '../../engine/types';
import { HIT } from './course';
import type { Obstacle } from './course';
import type { DownhillSim } from './sim';

/** Picks the lane with the most open snow ahead. Good enough to finish a course. */
export function downhillBot(sim: DownhillSim): InputFrame {
  let best = sim.x;
  let bestCost = Infinity;
  const yeti = sim.yeti;
  const dodge = yeti.mode === 'windup' || yeti.mode === 'lunge';
  for (let lane = 12; lane <= VIEW_W - 12; lane += 6) {
    let cost = Math.abs(lane - sim.x) * 0.25 + Math.abs(lane - VIEW_W / 2) * 0.05;
    if (dodge) cost += Math.max(0, 40 - Math.abs(lane - yeti.x)) * 6;
    for (let i = sim.first; i < sim.course.length; i++) {
      const o = sim.course[i] as Obstacle;
      const ahead = o.y - sim.y;
      if (ahead > 150) break;
      if (ahead < -5) continue;
      // Where we would actually be by then, given how fast we can slide across.
      const reach = (ahead / sim.vy) * sim.maxSide * 0.8;
      const at = sim.x + Math.max(-reach, Math.min(reach, lane - sim.x));
      if (o.kind === 'gate') {
        if (Math.abs(o.x - at) < 15) cost -= 12;
        continue;
      }
      const miss = Math.abs(o.x - at) - HIT[o.kind].w - 3;
      if (o.kind === 'mogul') cost += miss < 3 ? 15 : 0;
      else if (miss < 7) cost += (miss < 2 ? 500 : 60) * (1.3 - ahead / 150);
    }
    if (cost < bestCost) {
      bestCost = cost;
      best = lane;
    }
  }
  const dx = best - sim.x;
  return { ...IDLE_INPUT, steer: Math.max(-1, Math.min(1, dx / 9)) };
}
