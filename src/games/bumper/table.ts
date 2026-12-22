import { dcos, dsin } from '../../engine/dmath';
import { Rng } from '../../engine/prng';

/** The table fills the 240x320 view. The playfield is mirrored about MID. */
export const MID = 110;
export const LEFT = 8;
export const RIGHT = 212;
export const LANE_X = 221;
export const LANE_RIGHT = 230;
export const LANE_TOP = 84;
export const REST_Y = 296;
export const DRAIN_Y = 330;
export const BALL_R = 5;

export interface Seg {
  ax: number; ay: number; bx: number; by: number;
  bounce: number;
  kind: 'wall' | 'sling' | 'gate';
}

export interface BumperSpot {
  x: number;
  y: number;
  r: number;
}

export interface Target {
  x: number;
  y0: number;
  y1: number;
  /** Which way the face points: 1 is right. */
  face: 1 | -1;
  bank: 0 | 1;
}

export interface Lane {
  x0: number;
  x1: number;
  mult: 2 | 3;
}

export interface Table {
  segs: Seg[];
  bumpers: BumperSpot[];
  targets: Target[];
  lanes: Lane[];
  goal: number;
}

export const LANE_Y = 48;
const DIVIDERS = [74, 98, 122, 146];

/** The arch over the top, from the plunger lane round to the left wall. */
export const ARC = { x: 119, y: 119, r: 111 };

export function buildTable(seed: string): Table {
  const rng = new Rng(seed);
  const segs: Seg[] = [];
  const add = (ax: number, ay: number, bx: number, by: number, bounce = 0.4, kind: Seg['kind'] = 'wall'): void => {
    segs.push({ ax, ay, bx, by, bounce, kind });
  };

  const steps = 28;
  const arc = (i: number): [number, number] => {
    const a = (i / steps) * 3.141592653589793;
    return [ARC.x + ARC.r * dcos(a), ARC.y - ARC.r * dsin(a)];
  };
  for (let i = 0; i < steps; i++) {
    const [ax, ay] = arc(i);
    const [bx, by] = arc(i + 1);
    add(ax, ay, bx, by, 0.3);
  }
  add(LEFT, ARC.y, LEFT, DRAIN_Y + 20);
  add(LANE_RIGHT, ARC.y, LANE_RIGHT, DRAIN_Y + 20);
  add(RIGHT, LANE_TOP, RIGHT, DRAIN_Y + 20);
  // Lets the ball out of the plunger lane but never back in.
  add(RIGHT, LANE_TOP, 227, 76, 0.3, 'gate');

  for (const side of [1, -1] as const) {
    const x = (v: number): number => (side === 1 ? v : MID * 2 - v);
    // Inlane guide down to the flipper.
    add(x(22), 224, x(22), 256, 0.3);
    add(x(22), 256, x(64), 280, 0.2);
    // Slingshot: the long face kicks.
    add(x(36), 214, x(36), 240, 0.3);
    add(x(36), 240, x(60), 254, 0.3);
    add(x(36), 214, x(60), 254, 0.6, 'sling');
  }
  for (const d of DIVIDERS) add(d, 40, d, 56, 0.4);

  const banks: Target[] = [];
  for (const bank of [0, 1] as const) {
    const top = rng.int(128, 156);
    for (let i = 0; i < 3; i++) {
      banks.push({ x: bank === 0 ? LEFT + 4 : RIGHT - 4, y0: top + i * 16, y1: top + i * 16 + 13, face: bank === 0 ? 1 : -1, bank });
    }
  }

  const mults = rng.shuffle<2 | 3>([2, 2, 3]);
  return {
    segs,
    bumpers: placeBumpers(rng),
    targets: banks,
    lanes: mults.map((mult, i) => ({ x0: DIVIDERS[i] as number, x1: DIVIDERS[i + 1] as number, mult })),
    goal: rng.int(20, 30) * 1000,
  };
}

/** Three to five bumpers, always with room for the ball to pass between them. */
function placeBumpers(rng: Rng): BumperSpot[] {
  const want = rng.int(3, 5);
  for (;;) {
    const spots: BumperSpot[] = [];
    for (let tries = 0; tries < 60 && spots.length < want; tries++) {
      const spot = { x: rng.int(44, 176), y: rng.int(86, 176), r: rng.int(11, 14) };
      const roomy = spots.every((s) => {
        const dx = s.x - spot.x;
        const dy = s.y - spot.y;
        const need = s.r + spot.r + BALL_R * 2 + 6;
        return dx * dx + dy * dy > need * need;
      });
      if (roomy) spots.push(spot);
    }
    if (spots.length === want) return spots;
  }
}
