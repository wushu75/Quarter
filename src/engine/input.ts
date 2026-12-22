import { clamp } from './dmath';
import { VIEW_H, VIEW_W } from './types';
import type { InputFrame } from './types';

/** Finger travel, in logical pixels, for full steering lock. */
const DRAG_RANGE = 26;
const DRAG_START = 5;

interface Pointer {
  x: number;
  y: number;
  anchorX: number;
  dragging: boolean;
  touch: boolean;
}

const LEFT_KEYS = new Set(['ArrowLeft', 'KeyA', 'KeyZ']);
const RIGHT_KEYS = new Set(['ArrowRight', 'KeyD', 'KeyM']);
const GAME_KEYS = new Set([...LEFT_KEYS, ...RIGHT_KEYS, 'Space', 'ArrowUp', 'ArrowDown']);

/** Phones and tablets: the main pointer is a finger. */
export const isTouchDevice = (): boolean => matchMedia('(pointer: coarse)').matches;

const onButton = (e: Event): boolean => e.target instanceof Element && e.target.closest('button') !== null;

/**
 * Merges touch, mouse and keyboard into one InputFrame per physics tick. Quick
 * presses are latched, so a tap that starts and ends between ticks still counts.
 */
export class InputController {
  private readonly canvas: HTMLCanvasElement;
  private readonly zone: HTMLElement;
  private readonly pointers = new Map<number, Pointer>();
  private readonly keys = new Set<string>();
  private readonly abort = new AbortController();
  private latchLeft = false;
  private latchRight = false;
  private latchAction = false;
  private latchTouch = false;
  private taps: { x: number; y: number }[] = [];
  private toggles = 0;
  private hover: { x: number; y: number } | null = null;

  /** `zone` may be larger than the canvas, so thumbs can rest below the picture. */
  constructor(canvas: HTMLCanvasElement, zone: HTMLElement) {
    this.canvas = canvas;
    this.zone = zone;
    const signal = this.abort.signal;
    const opts = { signal, passive: false };
    zone.addEventListener('pointerdown', this.onDown, opts);
    zone.addEventListener('pointermove', this.onMove, opts);
    zone.addEventListener('pointerup', this.onUp, opts);
    zone.addEventListener('pointercancel', this.onCancel, opts);
    zone.addEventListener('pointerleave', () => (this.hover = null), opts);
    // touch-action covers most browsers; iOS Safari also needs these cancelled
    // to rule out scrolling, pull-to-refresh, double-tap zoom and the loupe.
    const block = (e: Event): void => {
      if (e.cancelable && !onButton(e)) e.preventDefault();
    };
    for (const type of ['touchstart', 'touchmove', 'touchend', 'dblclick', 'gesturestart', 'contextmenu', 'selectstart']) {
      zone.addEventListener(type, block, opts);
    }
    window.addEventListener('keydown', this.onKeyDown, opts);
    window.addEventListener('keyup', this.onKeyUp, opts);
    window.addEventListener('blur', () => this.reset(), opts);
  }

  dispose(): void {
    this.abort.abort();
  }

  reset(): void {
    this.pointers.clear();
    this.keys.clear();
    this.clearLatches();
  }

  /** For the on-screen orientation button. */
  pressToggle(): void {
    this.toggles++;
  }

  private clearLatches(): void {
    this.latchLeft = this.latchRight = this.latchAction = this.latchTouch = false;
    this.taps = [];
    this.toggles = 0;
  }

  private locate(e: PointerEvent): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * VIEW_W,
      y: ((e.clientY - r.top) / r.height) * VIEW_H,
    };
  }

  private readonly onDown = (e: PointerEvent): void => {
    if (onButton(e)) return;
    e.preventDefault();
    if (e.pointerType === 'mouse' && e.button !== 0) {
      if (e.button === 2) this.toggles++;
      return;
    }
    const at = this.locate(e);
    try {
      this.zone.setPointerCapture(e.pointerId);
    } catch {
      // The pointer already lifted; the latches below still register the tap.
    }
    const touch = e.pointerType !== 'mouse';
    this.pointers.set(e.pointerId, { ...at, anchorX: at.x, dragging: false, touch });
    this.latchTouch = true;
    if (at.x < VIEW_W / 2) this.latchLeft = true;
    else this.latchRight = true;
    this.hover = at;
    if (!touch) this.taps.push(at);
  };

  private readonly onMove = (e: PointerEvent): void => {
    const at = this.locate(e);
    const p = this.pointers.get(e.pointerId);
    if (e.pointerType === 'mouse' || p) this.hover = at;
    if (!p) return;
    p.x = at.x;
    p.y = at.y;
    if (Math.abs(p.x - p.anchorX) > DRAG_START) p.dragging = true;
    // The anchor trails the finger, so reversing direction always responds at once.
    if (p.dragging) p.anchorX = clamp(p.anchorX, p.x - DRAG_RANGE, p.x + DRAG_RANGE);
  };

  private readonly onUp = (e: PointerEvent): void => {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    this.pointers.delete(e.pointerId);
    // Touch acts on release, so a finger can slide to aim before committing.
    if (p.touch) {
      this.taps.push(this.locate(e));
      this.hover = null;
    }
  };

  private readonly onCancel = (e: PointerEvent): void => {
    this.pointers.delete(e.pointerId);
    this.hover = null;
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (!GAME_KEYS.has(e.code) || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    if (e.repeat) return;
    this.keys.add(e.code);
    if (LEFT_KEYS.has(e.code)) this.latchLeft = true;
    if (RIGHT_KEYS.has(e.code)) this.latchRight = true;
    if (e.code === 'Space') {
      this.latchAction = true;
      this.toggles++;
    }
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  /** Reads and clears this tick's input. Call exactly once per physics tick. */
  frame(): InputFrame {
    let left = this.latchLeft;
    let right = this.latchRight;
    let steer = 0;
    for (const code of this.keys) {
      if (LEFT_KEYS.has(code)) {
        left = true;
        steer -= 1;
      } else if (RIGHT_KEYS.has(code)) {
        right = true;
        steer += 1;
      }
    }
    steer = clamp(steer, -1, 1);
    for (const p of this.pointers.values()) {
      const onLeft = p.x < VIEW_W / 2;
      if (onLeft) left = true;
      else right = true;
      if (steer === 0) steer = p.dragging ? clamp((p.x - p.anchorX) / DRAG_RANGE, -1, 1) : onLeft ? -1 : 1;
    }
    const frame: InputFrame = {
      steer, left, right,
      action: this.latchAction || this.keys.has('Space'),
      touching: this.latchTouch || this.pointers.size > 0,
      taps: this.taps,
      toggles: this.toggles,
      pointer: this.hover,
    };
    this.clearLatches();
    return frame;
  }
}
