import { IDLE_INPUT } from '../../engine/types';
import type { InputFrame } from '../../engine/types';
import { BOARD_X, BOARD_Y, CELL, COLS, FILLED, GROW_RATE, OPEN, ROWS } from './sim';
import type { SliceSim } from './sim';

/** Every few ticks, looks for a cut that no orb should reach in time. */
export function sliceBot(sim: SliceSim): InputFrame {
  if (sim.wall || sim.over || sim.tick % 9 !== 0) return IDLE_INPUT;
  let best: { col: number; row: number; vertical: boolean; gain: number } | null = null;
  const phase = Math.floor(sim.tick / 9);
  for (let n = 0; n < 26; n++) {
    // A fixed scatter of candidates that shifts on every look.
    const col = (phase * 7 + n * 11) % COLS;
    const row = (phase * 5 + n * 13) % ROWS;
    if (sim.at(col, row) !== OPEN) continue;
    for (const vertical of [true, false]) {
      const gain = tryCut(sim, col, row, vertical);
      if (gain > (best?.gain ?? 14)) best = { col, row, vertical, gain };
    }
  }
  if (!best) return IDLE_INPUT;
  const tap = { x: BOARD_X + (best.col + 0.5) * CELL, y: BOARD_Y + (best.row + 0.5) * CELL };
  return { ...IDLE_INPUT, taps: [tap], toggles: best.vertical === sim.vertical ? 0 : 1 };
}

/** Rough number of cells won, or 0 if an orb would hit the wall first. */
function tryCut(sim: SliceSim, col: number, row: number, vertical: boolean): number {
  let up = 0;
  let down = 0;
  const solid = (d: number): boolean => sim.at(col + (vertical ? 0 : d), row + (vertical ? d : 0)) === FILLED;
  while (!solid(-up - 1)) up++;
  while (!solid(down + 1)) down++;
  const time = (Math.max(up, down) + 2) / (vertical ? GROW_RATE.vertical : GROW_RATE.horizontal);
  const line = vertical ? BOARD_X + (col + 0.5) * CELL : BOARD_Y + (row + 0.5) * CELL;
  let before = 0;
  for (const o of sim.orbs) {
    const at = vertical ? o.x : o.y;
    const v = vertical ? o.vx : o.vy;
    if (at < line) before++;
    const gap = Math.abs(line - at) - CELL;
    if (gap < 0) return 0;
    const closing = (line - at) * v > 0;
    if (closing && gap / Math.abs(v) < time) return 0;
  }
  // An empty side is captured outright. Otherwise a cut still helps by shrinking the space.
  const across = vertical ? col : row;
  const span = vertical ? COLS : ROWS;
  const length = up + down + 1;
  if (before === 0) return across * length + 20;
  if (before === sim.orbs.length) return (span - across) * length + 20;
  return length;
}
