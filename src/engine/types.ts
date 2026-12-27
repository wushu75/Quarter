import type { SkinId } from './skins';

export const VIEW_W = 240;
export const VIEW_H = 320;

export type GameId = 'downhill' | 'slice' | 'bumper';
export const GAME_IDS: readonly GameId[] = ['downhill', 'slice', 'bumper'];

export type EndReason = 'crash' | 'eaten' | 'time' | 'lives' | 'clear' | 'quit';
export const END_REASONS: readonly EndReason[] = ['crash', 'eaten', 'time', 'lives', 'clear', 'quit'];

export type Sfx =
  | 'coin' | 'go' | 'carve' | 'crash' | 'roar' | 'gate' | 'jump' | 'chomp'
  | 'zip' | 'capture' | 'wallHit' | 'flip'
  | 'flipper' | 'bumper' | 'sling' | 'target' | 'bank' | 'lane' | 'launch' | 'drain'
  | 'clear' | 'timeup';

/** One tick of player intent, already merged from touch, mouse and keyboard. */
export interface InputFrame {
  /** -1 (full left) to 1 (full right). */
  steer: number;
  left: boolean;
  right: boolean;
  /** Space, or the plunger. */
  action: boolean;
  /** Any finger or mouse button is down on the canvas. */
  touching: boolean;
  /** Tap or click positions released this tick, in logical pixels. May lie outside the view. */
  taps: readonly { x: number; y: number }[];
  /** How many times the orientation toggle was pressed this tick. */
  toggles: number;
  /** Cursor or finger position for previews. */
  pointer: { x: number; y: number } | null;
}

export const IDLE_INPUT: InputFrame = {
  steer: 0, left: false, right: false, action: false, touching: false, taps: [], toggles: 0, pointer: null,
};

/** Quantised to integers. Meaning of `s` and `v` is up to each game. */
export interface GhostFrame {
  x: number;
  y: number;
  /** Small state bitfield, 0-255. */
  s: number;
  /** Progress or score units, for games whose progress is not a position. */
  v: number;
}

/** A ghost sampled at some tick, with positions interpolated. */
export interface GhostView extends GhostFrame {
  tag: string;
  ended: boolean;
}

export interface GameSim {
  readonly id: GameId;
  tick: number;
  over: EndReason | null;
  cleared: boolean;
  /** Whole-number headline score: metres, or points. */
  readonly score: number;
  /** Sound cues raised since the caller last emptied this list. */
  sfx: Sfx[];
  step(input: InputFrame): void;
  ghostFrame(): GhostFrame;
}

export interface RenderOptions {
  alpha: number;
  skin: SkinId;
  ghost: GhostView | null;
  /** Words on-screen prompts for fingers instead of a keyboard. */
  touch: boolean;
}

/** Everything the shell needs to know about a game. */
export interface GameDef {
  id: GameId;
  name: string;
  tagline: string;
  goal: string;
  /** The goal as one sentence, split after the part to print large. */
  brief(sim: GameSim): readonly [string, string];
  /** What clears the day, in as few characters as possible. */
  target(sim: GameSim): string;
  /** How much of the target is done, 0 to 1. */
  completion(sim: GameSim): number;
  touchHint: string;
  keyHint: string;
  create(seed: string): GameSim;
  render(ctx: CanvasRenderingContext2D, sim: GameSim, opts: RenderOptions): void;
  /** Plays by itself for the cabinet's attract screen and for balance tests. */
  bot(sim: GameSim): InputFrame;
  formatScore(score: number): string;
  /** Short secondary HUD readout. */
  hud(sim: GameSim): string;
  /** Comparable progress, in the same unit as `formatDelta`. */
  progress(sim: GameSim): number;
  ghostProgress(ghost: GhostFrame): number;
  formatDelta(delta: number): string;
  /** Freeze-frame headline for how the run ended. */
  headline(reason: EndReason, cleared: boolean): string;
  emoji(result: { score: number; reason: EndReason; cleared: boolean }): string;
}
