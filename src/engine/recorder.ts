import { buildApng } from './apng';
import { drawText, textWidth } from './font';
import { shellColors } from './skins';
import type { SkinId } from './skins';
import { VIEW_H, VIEW_W } from './types';

/**
 * Rolling clip buffer. Frames go into small canvas atlases during play, which
 * costs one drawImage each and no encoding, so the game keeps its frame rate.
 * The last six seconds are then encoded once the run is over. (Keeping a live
 * MediaRecorder rolling does not work: dropping its oldest chunks also drops
 * the header and keyframe that the rest of the file depends on.)
 */
export const CLIP_FPS = 30;
export const CLIP_SECONDS = 6;
export const FREEZE_SECONDS = 0.5;
const FREEZE_FRAMES = CLIP_FPS * FREEZE_SECONDS;
const LIVE_FRAMES = CLIP_FPS * CLIP_SECONDS - FREEZE_FRAMES;

const COLS = 6;
const PER_ATLAS = 30;

const CLIP_W = 480;
const CLIP_H = 854;
const GAME_Y = CLIP_H - 640;

interface FrameInfo {
  time: string;
  score: string;
}

export class ClipBuffer {
  private readonly atlases: CanvasRenderingContext2D[] = [];
  private readonly info: FrameInfo[] = [];
  private written = 0;

  push(source: HTMLCanvasElement, info: FrameInfo): void {
    const slot = this.written % LIVE_FRAMES;
    const { ctx, x, y } = this.cell(slot);
    if (!ctx) return;
    ctx.drawImage(source, x, y, VIEW_W, VIEW_H);
    this.info[slot] = info;
    this.written++;
  }

  get length(): number {
    return Math.min(this.written, LIVE_FRAMES);
  }

  /** Draws the i-th oldest frame and returns its readouts. */
  draw(target: CanvasRenderingContext2D, i: number, dx: number, dy: number, dw: number, dh: number): FrameInfo {
    const slot = (Math.max(0, this.written - LIVE_FRAMES) + i) % LIVE_FRAMES;
    const { ctx, x, y } = this.cell(slot);
    if (ctx) target.drawImage(ctx.canvas, x, y, VIEW_W, VIEW_H, dx, dy, dw, dh);
    return this.info[slot] ?? { time: '', score: '' };
  }

  private cell(slot: number): { ctx: CanvasRenderingContext2D | undefined; x: number; y: number } {
    const page = Math.floor(slot / PER_ATLAS);
    if (!this.atlases[page]) {
      const canvas = document.createElement('canvas');
      canvas.width = VIEW_W * COLS;
      canvas.height = VIEW_H * (PER_ATLAS / COLS);
      const ctx = canvas.getContext('2d', { alpha: false });
      if (ctx) {
        ctx.imageSmoothingEnabled = false;
        this.atlases[page] = ctx;
      }
    }
    const at = slot % PER_ATLAS;
    return { ctx: this.atlases[page], x: (at % COLS) * VIEW_W, y: Math.floor(at / COLS) * VIEW_H };
  }

  /** Hands the memory back at once instead of waiting for garbage collection. */
  release(): void {
    for (const ctx of this.atlases) ctx.canvas.width = ctx.canvas.height = 0;
    this.atlases.length = 0;
    this.written = 0;
  }
}

export interface ClipJob {
  buffer: ClipBuffer;
  /** The stamped freeze-frame, at canvas resolution. */
  freeze: HTMLCanvasElement;
  /** For example "QUARTER #001". */
  title: string;
  game: string;
  score: string;
  creator: boolean;
  skin: SkinId;
}

export interface Clip {
  blob: Blob;
  kind: 'video' | 'image';
  filename: string;
}

function composer(job: ClipJob, scale: number): { canvas: HTMLCanvasElement; draw(i: number): void } {
  const canvas = document.createElement('canvas');
  canvas.width = CLIP_W * scale;
  canvas.height = CLIP_H * scale;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Canvas unavailable');
  const c = shellColors(job.skin);
  const live = job.buffer.length;
  const draw = (i: number): void => {
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.imageSmoothingEnabled = false;
    const frozen = i >= live;
    let info: FrameInfo;
    if (frozen) {
      ctx.drawImage(job.freeze, 0, GAME_Y, CLIP_W, 640);
      info = { time: '', score: job.score };
    } else {
      info = job.buffer.draw(ctx, i, 0, GAME_Y, CLIP_W, 640);
    }
    if (job.creator) {
      // The face-cam band stays completely blank.
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, CLIP_W, GAME_Y);
      if (!frozen) {
        drawText(ctx, info.time, CLIP_W / 2, GAME_Y + 14, { color: '#fff', scale: 9, align: 'center', outline: '#000' });
        drawText(ctx, info.score, CLIP_W / 2, GAME_Y + 90, { color: '#fff', scale: 4, align: 'center', outline: '#000' });
      }
      return;
    }
    ctx.fillStyle = c.face;
    ctx.fillRect(0, 0, CLIP_W, GAME_Y);
    ctx.fillStyle = c.title;
    ctx.fillRect(8, 8, CLIP_W - 16, 44);
    drawText(ctx, job.title, 20, 20, { color: c['title-ink'], scale: 3 });
    drawText(ctx, job.game, 20, 72, { color: c.ink, scale: 3 });
    drawText(ctx, info.time, CLIP_W - 20, 72, { color: c.ink, scale: 3, align: 'right' });
    ctx.fillStyle = c.led;
    ctx.fillRect(16, 108, CLIP_W - 32, 90);
    const size = Math.min(8, Math.floor((CLIP_W - 60) / textWidth(info.score || '0')));
    drawText(ctx, info.score, CLIP_W / 2, 153 - (7 * size) / 2, { color: c['led-ink'], scale: size, align: 'center' });
  };
  return { canvas, draw };
}

const VIDEO_TYPES = [
  'video/mp4;codecs=avc1.42E01F',
  'video/mp4;codecs=avc1',
  'video/mp4',
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
];

function videoType(): string | null {
  if (typeof MediaRecorder === 'undefined' || !('captureStream' in HTMLCanvasElement.prototype)) return null;
  return VIDEO_TYPES.find((t) => MediaRecorder.isTypeSupported(t)) ?? null;
}

const aborted = (): DOMException => new DOMException('Clip cancelled', 'AbortError');

/** Plays the buffer into MediaRecorder in real time, so this takes about six seconds. */
function encodeVideo(job: ClipJob, mimeType: string, signal: AbortSignal, onProgress: (p: number) => void, onCanvas: (canvas: HTMLCanvasElement) => void): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const { canvas, draw } = composer(job, 1);
    const total = job.buffer.length + FREEZE_FRAMES;
    draw(0);
    onCanvas(canvas);
    const stream = canvas.captureStream(CLIP_FPS);
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 5_000_000 });
    const chunks: Blob[] = [];
    let raf = 0;
    let elapsed = 0;
    let last = -1;

    const finish = (): void => {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVisibility);
      signal.removeEventListener('abort', onAbort);
      for (const track of stream.getTracks()) track.stop();
    };
    // Hidden tabs stop drawing, so the recorder has to stop with them.
    const onVisibility = (): void => {
      if (document.hidden && recorder.state === 'recording') recorder.pause();
      else if (!document.hidden && recorder.state === 'paused') recorder.resume();
      last = -1;
    };
    const onAbort = (): void => {
      if (recorder.state !== 'inactive') recorder.stop();
      finish();
      reject(aborted());
    };
    const tick = (now: number): void => {
      if (last >= 0) elapsed += Math.min(now - last, 250);
      last = now;
      const i = Math.floor((elapsed / 1000) * CLIP_FPS);
      draw(Math.min(i, total - 1));
      onProgress(Math.min(1, i / total));
      if (i > total) recorder.stop();
      else raf = requestAnimationFrame(tick);
    };

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    recorder.onerror = () => {
      finish();
      reject(new Error('Recording failed'));
    };
    recorder.onstop = () => {
      finish();
      const blob = new Blob(chunks, { type: mimeType.split(';')[0] ?? mimeType });
      if (blob.size > 1000) resolve(blob);
      else reject(new Error('Recording was empty'));
    };
    document.addEventListener('visibilitychange', onVisibility);
    signal.addEventListener('abort', onAbort);
    recorder.start();
    raf = requestAnimationFrame(tick);
  });
}

function toPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed'))), 'image/png');
  });
}

/**
 * Synchronous on purpose. Browsers may treat toBlob as idle work, which can
 * stretch sixty small frames to a minute on a busy page.
 */
function pngBytes(canvas: HTMLCanvasElement): Uint8Array {
  const text = atob(canvas.toDataURL('image/png').split(',')[1] ?? '');
  return Uint8Array.from(text, (ch) => ch.charCodeAt(0));
}

/** Ten frames a second, for browsers that cannot record a canvas. */
async function encodeApng(job: ClipJob, signal: AbortSignal, onProgress: (p: number) => void): Promise<Blob> {
  const { canvas, draw } = composer(job, 0.5);
  const every = 3;
  const picks: number[] = [];
  for (let i = 0; i < job.buffer.length; i += every) picks.push(i);
  picks.push(job.buffer.length);
  const frames: { png: Uint8Array; delayMs: number }[] = [];
  for (const [n, i] of picks.entries()) {
    if (signal.aborted) throw aborted();
    draw(i);
    frames.push({ png: pngBytes(canvas), delayMs: i >= job.buffer.length ? 1200 : (every * 1000) / CLIP_FPS });
    onProgress((n + 1) / picks.length);
    // Let the page breathe between frames.
    await new Promise((next) => setTimeout(next, 0));
  }
  return new Blob(buildApng(frames), { type: 'image/png' });
}

/**
 * Video if the browser can, else an animated PNG, else a still of the freeze-frame.
 * Video is recorded in real time, so `onCanvas` hands over its canvas as an instant replay.
 */
export async function exportClip(
  job: ClipJob, signal: AbortSignal, onProgress: (p: number) => void, onCanvas: (canvas: HTMLCanvasElement) => void,
): Promise<Clip> {
  const name = `${job.title}-${job.game}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const type = videoType();
  if (type && job.buffer.length > 0) {
    try {
      const blob = await encodeVideo(job, type, signal, onProgress, onCanvas);
      return { blob, kind: 'video', filename: `${name}.${type.startsWith('video/mp4') ? 'mp4' : 'webm'}` };
    } catch (err) {
      if (signal.aborted) throw err;
    }
  }
  try {
    return { blob: await encodeApng(job, signal, onProgress), kind: 'image', filename: `${name}.png` };
  } catch (err) {
    if (signal.aborted) throw err;
    const { canvas, draw } = composer(job, 1);
    draw(job.buffer.length);
    return { blob: await toPng(canvas), kind: 'image', filename: `${name}.png` };
  }
}
