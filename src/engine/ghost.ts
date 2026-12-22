import { RUN_TICKS } from './loop';
import { IntModel, RangeDecoder, RangeEncoder } from './rangecoder';
import { END_REASONS, GAME_IDS } from './types';
import type { EndReason, GameId, GhostFrame, GhostView } from './types';

/** 15 Hz: one frame for every four physics ticks. */
export const TICKS_PER_FRAME = 4;
const MAX_FRAMES = RUN_TICKS / TICKS_PER_FRAME + 2;
const VERSION = 1;
const MAX_ENCODED_CHARS = 24_000;
const LIMIT = 0x7ffff;

/** Which level a run was played on. `n` is a day index, or a practice layout number. */
export interface RunSeed {
  kind: 'date' | 'practice';
  n: number;
}

export interface Ghost {
  game: GameId;
  seed: RunSeed;
  /** Up to three characters, A-Z and 0-9. May be empty. */
  tag: string;
  score: number;
  reason: EndReason;
  cleared: boolean;
  /** Tick on which the run ended. */
  endTick: number;
  frames: GhostFrame[];
}

export class GhostRecorder {
  readonly frames: GhostFrame[] = [];

  /** Call once before the first tick and once after every tick. */
  sample(tick: number, read: () => GhostFrame): void {
    if (tick % TICKS_PER_FRAME === 0 && tick / TICKS_PER_FRAME === this.frames.length) this.frames.push(read());
  }

  /** Adds the end-of-run frame, so the ghost stops exactly where the player did. */
  finish(tick: number, read: () => GhostFrame): GhostFrame[] {
    if (this.frames.length <= Math.ceil(tick / TICKS_PER_FRAME)) this.frames.push(read());
    return this.frames;
  }
}

/** Interpolated ghost position at a physics tick (which may be fractional). */
export function sampleGhost(ghost: Ghost, tick: number): GhostView {
  const last = ghost.frames.length - 1;
  const ended = tick >= ghost.endTick;
  const at = ended ? last : Math.min(last, tick / TICKS_PER_FRAME);
  const i = Math.floor(at);
  const a = ghost.frames[i] as GhostFrame;
  const b = ghost.frames[Math.min(last, i + 1)] as GhostFrame;
  // The final interval can be shorter than a full frame.
  const span = i + 1 >= last ? Math.max(1, ghost.endTick - i * TICKS_PER_FRAME) / TICKS_PER_FRAME : 1;
  const t = Math.min(1, (at - i) / span);
  // Do not smear the ghost across the screen when it teleports, as a pinball does after a drain.
  const jump = Math.abs(b.x - a.x) + Math.abs(b.y - a.y) > 90;
  return {
    x: jump ? a.x : a.x + (b.x - a.x) * t,
    y: jump ? a.y : a.y + (b.y - a.y) * t,
    s: a.s,
    v: a.v,
    tag: ghost.tag,
    ended,
  };
}

export function cleanTag(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3);
}

const TAG_CHARS = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

function packTag(tag: string): number {
  const t = cleanTag(tag).padEnd(3, ' ');
  return [...t].reduce((n, ch) => n * 37 + TAG_CHARS.indexOf(ch), 0);
}

function unpackTag(n: number): string {
  let out = '';
  for (let i = 0; i < 3; i++) {
    out = (TAG_CHARS[n % 37] ?? ' ') + out;
    n = Math.floor(n / 37);
  }
  return cleanTag(out);
}

function checksum(bytes: Uint8Array): number {
  let h = 0x811c9dc5;
  for (const b of bytes) h = Math.imul(h ^ b, 0x01000193);
  return ((h >>> 16) ^ h) & 0xffff;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export function toBase64Url(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const left = bytes.length - i;
    const n = ((bytes[i] ?? 0) << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += B64.charAt(n >> 18) + B64.charAt((n >> 12) & 63);
    if (left > 1) out += B64.charAt((n >> 6) & 63);
    if (left > 2) out += B64.charAt(n & 63);
  }
  return out;
}

export function fromBase64Url(text: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(text) || text.length % 4 === 1) return null;
  const out = new Uint8Array(Math.floor((text.length * 3) / 4));
  let acc = 0;
  let bits = 0;
  let pos = 0;
  for (const ch of text) {
    acc = ((acc << 6) | B64.indexOf(ch)) & 0xffff;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[pos++] = (acc >> bits) & 0xff;
    }
  }
  return out;
}

const HEADER_BYTES = 19;

export function encodeGhost(ghost: Ghost): string {
  const rc = new RangeEncoder();
  const mx = new IntModel();
  const my = new IntModel();
  const ms = new IntModel();
  const mv = new IntModel();
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0, s1 = 0, v1 = 0;
  for (const f of ghost.frames) {
    // Position is predicted at constant velocity, so only acceleration is stored.
    mx.encode(rc, f.x - (2 * x1 - x2));
    my.encode(rc, f.y - (2 * y1 - y2));
    ms.encode(rc, f.s - s1);
    mv.encode(rc, f.v - v1);
    x2 = x1; x1 = f.x;
    y2 = y1; y1 = f.y;
    s1 = f.s;
    v1 = f.v;
  }
  const body = rc.finish();
  const bytes = new Uint8Array(HEADER_BYTES + body.length);
  const view = new DataView(bytes.buffer);
  view.setUint8(2, VERSION);
  view.setUint8(
    3,
    GAME_IDS.indexOf(ghost.game) |
      (ghost.seed.kind === 'practice' ? 4 : 0) |
      (END_REASONS.indexOf(ghost.reason) << 3) |
      (ghost.cleared ? 64 : 0),
  );
  view.setUint16(4, packTag(ghost.tag));
  view.setInt32(6, ghost.seed.n);
  view.setUint32(10, ghost.score);
  view.setUint16(14, ghost.endTick);
  view.setUint16(16, ghost.frames.length);
  view.setUint8(18, 0); // reserved
  bytes.set(body, HEADER_BYTES);
  view.setUint16(0, checksum(bytes.subarray(2)));
  return toBase64Url(bytes);
}

/** Returns null for anything that is not an intact ghost. Links are untrusted input. */
export function decodeGhost(encoded: string): Ghost | null {
  if (encoded.length > MAX_ENCODED_CHARS) return null;
  const bytes = fromBase64Url(encoded);
  if (!bytes || bytes.length <= HEADER_BYTES) return null;
  const view = new DataView(bytes.buffer);
  if (view.getUint8(2) !== VERSION || view.getUint16(0) !== checksum(bytes.subarray(2))) return null;
  const flags = view.getUint8(3);
  const game = GAME_IDS[flags & 3];
  const reason = END_REASONS[(flags >> 3) & 7];
  const endTick = view.getUint16(14);
  const count = view.getUint16(16);
  const seed: RunSeed = { kind: flags & 4 ? 'practice' : 'date', n: view.getInt32(6) };
  if (!game || !reason || endTick > RUN_TICKS || count < 1 || count > MAX_FRAMES) return null;
  if (count !== Math.ceil(endTick / TICKS_PER_FRAME) + 1) return null;
  if (seed.kind === 'date' && (seed.n < 0 || seed.n > 100_000)) return null;

  const rc = new RangeDecoder(bytes.subarray(HEADER_BYTES));
  const mx = new IntModel();
  const my = new IntModel();
  const ms = new IntModel();
  const mv = new IntModel();
  const frames: GhostFrame[] = [];
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0, s1 = 0, v1 = 0;
  for (let i = 0; i < count; i++) {
    const x = 2 * x1 - x2 + mx.decode(rc);
    const y = 2 * y1 - y2 + my.decode(rc);
    s1 += ms.decode(rc);
    v1 += mv.decode(rc);
    if (Math.abs(x) > LIMIT || Math.abs(y) > LIMIT || s1 < 0 || s1 > 255 || v1 < 0 || v1 > LIMIT) return null;
    x2 = x1; x1 = x;
    y2 = y1; y1 = y;
    frames.push({ x, y, s: s1, v: v1 });
  }
  return {
    game, seed, reason, endTick, frames,
    tag: unpackTag(view.getUint16(4)),
    score: view.getUint32(10),
    cleared: (flags & 64) !== 0,
  };
}

const HASH_KEY = 'g=';

export function ghostFromHash(hash: string): Ghost | null {
  const text = hash.startsWith('#') ? hash.slice(1) : hash;
  return text.startsWith(HASH_KEY) ? decodeGhost(text.slice(HASH_KEY.length)) : null;
}

export function ghostHash(ghost: Ghost): string {
  return `#${HASH_KEY}${encodeGhost(ghost)}`;
}
