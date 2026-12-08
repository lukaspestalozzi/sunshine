// Images of the simulated world (STEPS.md "What every step assumes"): the plain white 256 × 256 px
// PNG map tile, flat Terrarium elevation tiles as lossless WebP (VP8L), and a PNG decoder for the
// pixel checks of screenshots. Pure Node, no image library. Part of the step definitions
// (trust-critical, PROJ-3).

import { crc32, deflateSync, inflateSync } from 'node:zlib';

// ---------------------------------------------------------------------------------------------
// PNG

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td) >>> 0);
  return Buffer.concat([len, td, crc]);
}

/** An opaque RGB PNG of one colour. */
export function solidPng(width: number, height: number, rgb: [number, number, number]): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const row = Buffer.alloc(1 + width * 3);
  for (let x = 0; x < width; x++) row.set(rgb, 1 + x * 3);
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

let whiteTile: Buffer | null = null;
/** The default map tile: plain white, 256 × 256 px. */
export function whiteMapTile(): Buffer {
  return (whiteTile ??= solidPng(256, 256, [255, 255, 255]));
}

export interface Bitmap {
  width: number;
  height: number;
  /** RGBA, 4 bytes per pixel, row by row. */
  data: Uint8Array;
}

/** Decodes an 8-bit, non-interlaced PNG (colour types 0, 2, 4, 6) as Chromium's screenshots are. */
export function decodePng(png: Buffer): Bitmap {
  if (png.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  let pos = 8;
  let width = 0;
  let height = 0;
  let depth = 0;
  let ctype = 0;
  let interlace = 0;
  const idat: Buffer[] = [];
  while (pos < png.length) {
    const len = png.readUInt32BE(pos);
    const type = png.toString('ascii', pos + 4, pos + 8);
    const data = png.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      depth = data[8];
      ctype = data[9];
      interlace = data[12];
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    pos += 12 + len;
  }
  if (depth !== 8 || interlace !== 0) throw new Error(`unsupported PNG (depth ${depth}, interlace ${interlace})`);
  const channels = ({ 0: 1, 2: 3, 4: 2, 6: 4 } as Record<number, number>)[ctype];
  if (!channels) throw new Error(`unsupported PNG colour type ${ctype}`);
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const out = new Uint8Array(width * height * 4);
  let prev = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)];
    const line = new Uint8Array(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? line[i - channels] : 0;
      const b = prev[i];
      const c = i >= channels ? prev[i - channels] : 0;
      let v = line[i];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      line[i] = v & 255;
    }
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      const s = x * channels;
      if (channels === 1 || channels === 2) {
        out[o] = out[o + 1] = out[o + 2] = line[s];
        out[o + 3] = channels === 2 ? line[s + 1] : 255;
      } else {
        out[o] = line[s];
        out[o + 1] = line[s + 1];
        out[o + 2] = line[s + 2];
        out[o + 3] = channels === 4 ? line[s + 3] : 255;
      }
    }
    prev = line;
  }
  return { width, height, data: out };
}

export function pixel(bmp: Bitmap, x: number, y: number): [number, number, number] {
  const o = (y * bmp.width + x) * 4;
  return [bmp.data[o], bmp.data[o + 1], bmp.data[o + 2]];
}

// ---------------------------------------------------------------------------------------------
// WebP (lossless, VP8L) of one colour

class BitWriter {
  private bytes: number[] = [];
  private cur = 0;
  private n = 0;
  write(value: number, bits: number): void {
    for (let i = 0; i < bits; i++) {
      this.cur |= ((value >>> i) & 1) << this.n;
      if (++this.n === 8) {
        this.bytes.push(this.cur);
        this.cur = 0;
        this.n = 0;
      }
    }
  }
  finish(): Buffer {
    if (this.n > 0) this.bytes.push(this.cur);
    return Buffer.from(this.bytes);
  }
}

/** A prefix code with one symbol (VP8L "simple code length code"): every pixel costs 0 bits. */
function singleSymbolCode(w: BitWriter, symbol: number): void {
  w.write(1, 1); // simple code
  w.write(0, 1); // one symbol
  if (symbol < 2) {
    w.write(0, 1); // is_first_8bits = 0: a 1-bit symbol
    w.write(symbol, 1);
  } else {
    w.write(1, 1);
    w.write(symbol, 8);
  }
}

/** A lossless WebP of width × height px without alpha, every pixel the colour (r, g, b). */
export function solidWebp(width: number, height: number, r: number, g: number, b: number): Buffer {
  const w = new BitWriter();
  w.write(0x2f, 8); // VP8L signature
  w.write(width - 1, 14);
  w.write(height - 1, 14);
  w.write(0, 1); // alpha_is_used: no
  w.write(0, 3); // version 0
  w.write(0, 1); // no transform
  w.write(0, 1); // no colour cache
  w.write(0, 1); // no meta prefix codes
  singleSymbolCode(w, g); // green (and lengths, cache)
  singleSymbolCode(w, r);
  singleSymbolCode(w, b);
  singleSymbolCode(w, 255); // alpha
  singleSymbolCode(w, 0); // distance
  const vp8l = w.finish();
  const pad = vp8l.length % 2;
  const head = Buffer.alloc(20);
  head.write('RIFF', 0, 'ascii');
  head.writeUInt32LE(4 + 8 + vp8l.length + pad, 4);
  head.write('WEBP', 8, 'ascii');
  head.write('VP8L', 12, 'ascii');
  head.writeUInt32LE(vp8l.length, 16);
  return Buffer.concat([head, vp8l, Buffer.alloc(pad)]);
}

/** The Terrarium colour of a height (DOM-8): R × 256 + G + B / 256 − 32768 = h. */
export function terrarium(height: number): [number, number, number] {
  const v = height + 32768;
  const b256 = Math.round(v * 256);
  if (Math.abs(b256 - v * 256) > 1e-6) throw new Error(`height ${height} m is not a multiple of 1/256 m`);
  if (b256 < 0 || b256 >= 256 * 256 * 256) throw new Error(`height ${height} m out of Terrarium range`);
  return [Math.floor(b256 / 65536), Math.floor(b256 / 256) % 256, b256 % 256];
}

const flatCache = new Map<string, Buffer>();
/** A flat elevation tile: a lossless WebP without alpha, every pixel this height in Terrarium. */
export function flatTile(height: number, width = 512, tileHeight = 512): Buffer {
  const key = `${height}/${width}/${tileHeight}`;
  let t = flatCache.get(key);
  if (!t) {
    const [r, g, b] = terrarium(height);
    t = solidWebp(width, tileHeight, r, g, b);
    flatCache.set(key, t);
  }
  return t;
}
