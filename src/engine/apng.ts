/** Stitches same-sized PNG frames into one looping animated PNG. */

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

let table: Uint32Array | null = null;

function crc32(bytes: Uint8Array): number {
  if (!table) {
    table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c;
    }
  }
  let c = 0xffffffff;
  for (const b of bytes) c = (table[(c ^ b) & 0xff] as number) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

function readChunks(png: Uint8Array): { type: string; data: Uint8Array }[] {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const out: { type: string; data: Uint8Array }[] = [];
  for (let at = 8; at + 12 <= png.length; ) {
    const len = view.getUint32(at);
    out.push({ type: String.fromCharCode(...png.subarray(at + 4, at + 8)), data: png.subarray(at + 8, at + 8 + len) });
    at += 12 + len;
  }
  return out;
}

export function buildApng(frames: readonly { png: Uint8Array; delayMs: number }[]): Uint8Array<ArrayBuffer>[] {
  const parsed = frames.map((f) => readChunks(f.png));
  const header = parsed[0]?.find((c) => c.type === 'IHDR')?.data;
  if (!header) throw new Error('No PNG frames');
  const size = header.slice(0, 8);

  const animation = new Uint8Array(8); // The last four bytes stay zero: loop forever.
  new DataView(animation.buffer).setUint32(0, frames.length);
  const out = [Uint8Array.from(SIGNATURE), chunk('IHDR', header), chunk('acTL', animation)];

  let sequence = 0;
  parsed.forEach((chunks, i) => {
    const control = new Uint8Array(26);
    const view = new DataView(control.buffer);
    view.setUint32(0, sequence++);
    control.set(size, 4);
    view.setUint16(20, frames[i]?.delayMs ?? 100);
    view.setUint16(22, 1000);
    out.push(chunk('fcTL', control));
    for (const c of chunks) {
      if (c.type !== 'IDAT') continue;
      if (i === 0) {
        out.push(chunk('IDAT', c.data));
        continue;
      }
      const data = new Uint8Array(4 + c.data.length);
      new DataView(data.buffer).setUint32(0, sequence++);
      data.set(c.data, 4);
      out.push(chunk('fdAT', data));
    }
  });
  out.push(chunk('IEND', new Uint8Array(0)));
  return out;
}
