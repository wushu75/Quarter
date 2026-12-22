/**
 * Adaptive binary range coder (the scheme LZMA uses). Ghost deltas are tiny and
 * very repetitive, so this beats generic compression at this size, runs
 * synchronously, and behaves the same in every browser.
 */
const TOP = 0x1000000;
const HALF = 1024;
const TOTAL = 2048;
const RATE = 4;

export class RangeEncoder {
  private low = 0;
  private range = 0xffffffff;
  private cache = 0;
  private pending = 1;
  private readonly out: number[] = [];

  bit(probs: Uint16Array, i: number, bit: number): void {
    const p = probs[i] as number;
    const bound = (this.range >>> 11) * p;
    if (bit === 0) {
      this.range = bound;
      probs[i] = p + ((TOTAL - p) >> RATE);
    } else {
      this.low += bound;
      this.range = (this.range - bound) >>> 0;
      probs[i] = p - (p >> RATE);
    }
    while (this.range < TOP) {
      this.range = (this.range << 8) >>> 0;
      this.shiftLow();
    }
  }

  private shiftLow(): void {
    if (this.low < 0xff000000 || this.low > 0xffffffff) {
      const carry = this.low > 0xffffffff ? 1 : 0;
      let c = this.cache;
      do {
        this.out.push((c + carry) & 0xff);
        c = 0xff;
      } while (--this.pending > 0);
      this.cache = Math.floor(this.low / TOP) & 0xff;
    }
    this.pending++;
    this.low = (this.low % TOP) * 256;
  }

  finish(): Uint8Array {
    for (let i = 0; i < 5; i++) this.shiftLow();
    // The first byte is always zero; the decoder puts it back.
    return Uint8Array.from(this.out.slice(1));
  }
}

export class RangeDecoder {
  private pos = 0;
  private code = 0;
  private range = 0xffffffff;
  private readonly data: Uint8Array;

  constructor(data: Uint8Array) {
    this.data = data;
    for (let i = 0; i < 4; i++) this.code = ((this.code << 8) | this.byte()) >>> 0;
  }

  private byte(): number {
    return this.data[this.pos++] ?? 0;
  }

  bit(probs: Uint16Array, i: number): number {
    const p = probs[i] as number;
    const bound = (this.range >>> 11) * p;
    let bit: number;
    if (this.code < bound) {
      this.range = bound;
      probs[i] = p + ((TOTAL - p) >> RATE);
      bit = 0;
    } else {
      this.code = (this.code - bound) >>> 0;
      this.range = (this.range - bound) >>> 0;
      probs[i] = p - (p >> RATE);
      bit = 1;
    }
    while (this.range < TOP) {
      this.range = (this.range << 8) >>> 0;
      this.code = ((this.code << 8) | this.byte()) >>> 0;
    }
    return bit;
  }
}

const MAX_BITS = 20;
const CONTEXTS = 4;
const STRIDE = MAX_BITS + 1 + MAX_BITS * 8;

/** Adaptive Elias-gamma model for signed integers, conditioned on recent size. */
export class IntModel {
  private readonly probs = new Uint16Array(CONTEXTS * STRIDE).fill(HALF);
  private ctx = 0;

  private settle(bits: number): void {
    this.ctx = Math.min(CONTEXTS - 1, bits);
  }

  encode(rc: RangeEncoder, value: number): void {
    const z = (value >= 0 ? value * 2 : -value * 2 - 1) + 1;
    const bits = 31 - Math.clz32(z);
    const base = this.ctx * STRIDE;
    for (let i = 0; i < bits; i++) rc.bit(this.probs, base + i, 1);
    if (bits < MAX_BITS) rc.bit(this.probs, base + bits, 0);
    let tree = 1;
    for (let i = bits - 1; i >= 0; i--) {
      const b = (z >>> i) & 1;
      rc.bit(this.probs, base + MAX_BITS + 1 + (bits - 1) * 8 + tree, b);
      tree = Math.min(7, tree * 2 + b);
    }
    this.settle(bits);
  }

  decode(rc: RangeDecoder): number {
    const base = this.ctx * STRIDE;
    let bits = 0;
    while (bits < MAX_BITS && rc.bit(this.probs, base + bits) === 1) bits++;
    let z = 1;
    let tree = 1;
    for (let i = bits - 1; i >= 0; i--) {
      const b = rc.bit(this.probs, base + MAX_BITS + 1 + (bits - 1) * 8 + tree);
      z = z * 2 + b;
      tree = Math.min(7, tree * 2 + b);
    }
    this.settle(bits);
    const n = z - 1;
    return n % 2 === 0 ? n / 2 : -(n + 1) / 2;
  }
}
