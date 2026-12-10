/**
 * A small PNG encoder (for the simulated map tiles, STEPS.md 4.1) and decoder (for screenshots,
 * which the pixel checks of STEPS.md 6.11 and 6.12 read). 8-bit RGB and RGBA, not interlaced; the
 * decoder applies the five filters of the PNG specification and nothing else (no gamma, no colour
 * management), so a pixel is read as the browser wrote it.
 */
import { deflateSync, inflateSync } from 'node:zlib';

export interface Image {
  width: number;
  height: number;
  /** RGBA, row by row. */
  data: Uint8Array;
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i += 1) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

const SIGNATURE = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** An opaque RGB PNG of the image (alpha dropped), with optional tEXt chunks. */
export function encodePng(img: Image, texts: Record<string, string> = {}): Uint8Array {
  const ihdr = new Uint8Array(13);
  const v = new DataView(ihdr.buffer);
  v.setUint32(0, img.width);
  v.setUint32(4, img.height);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  const raw = new Uint8Array(img.height * (1 + img.width * 3));
  for (let y = 0; y < img.height; y += 1) {
    const row = y * (1 + img.width * 3);
    raw[row] = 0; // filter: none
    for (let x = 0; x < img.width; x += 1) {
      const i = (y * img.width + x) * 4;
      raw.set(img.data.subarray(i, i + 3), row + 1 + x * 3);
    }
  }
  const textChunks = Object.entries(texts).map(([k, val]) =>
    chunk('tEXt', Uint8Array.from(Buffer.from(`${k}\0${val}`, 'latin1'))),
  );
  return concat([
    SIGNATURE,
    chunk('IHDR', ihdr),
    ...textChunks,
    chunk('IDAT', new Uint8Array(deflateSync(raw))),
    chunk('IEND', new Uint8Array()),
  ]);
}

/** Pads a PNG to exactly `bytes` bytes with a private ancillary chunk before IEND, which decoders
 *  skip (STEPS.md step 17: valid images padded to a whole number of KiB). */
export function padPng(png: Uint8Array, bytes: number): Uint8Array {
  const need = bytes - png.length - 12;
  if (need < 0) throw new Error(`the image of ${png.length} bytes does not fit into ${bytes} bytes`);
  const iend = png.length - 12;
  return concat([png.subarray(0, iend), chunk('paDd', new Uint8Array(need)), png.subarray(iend)]);
}

export function solidImage(width: number, height: number, rgb: [number, number, number]): Image {
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i += 1) data.set([rgb[0], rgb[1], rgb[2], 255], i * 4);
  return { width, height, data };
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

/** Decodes an 8-bit RGB or RGBA PNG, not interlaced, as browsers write screenshots. */
export function decodePng(bytes: Uint8Array): Image {
  for (let i = 0; i < 8; i += 1) if (bytes[i] !== SIGNATURE[i]) throw new Error('not a PNG');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 8;
  let width = 0;
  let height = 0;
  let colourType = 0;
  const idat: Uint8Array[] = [];
  while (at < bytes.length) {
    const len = view.getUint32(at);
    const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    const data = bytes.subarray(at + 8, at + 8 + len);
    if (type === 'IHDR') {
      width = view.getUint32(at + 8);
      height = view.getUint32(at + 12);
      const depth = data[8];
      colourType = data[9]!;
      if (depth !== 8 || (colourType !== 2 && colourType !== 6) || data[12] !== 0) {
        throw new Error(`unsupported PNG: depth ${depth}, colour type ${colourType}, interlace ${data[12]}`);
      }
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    at += 12 + len;
  }
  const raw = new Uint8Array(inflateSync(concat(idat)));
  const bpp = colourType === 6 ? 4 : 3;
  const stride = width * bpp;
  const out = new Uint8Array(width * height * 4);
  const prev = new Uint8Array(stride);
  const cur = new Uint8Array(stride);
  for (let y = 0; y < height; y += 1) {
    const f = raw[y * (stride + 1)]!;
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let i = 0; i < stride; i += 1) {
      const a = i >= bpp ? cur[i - bpp]! : 0;
      const b = prev[i]!;
      const c = i >= bpp ? prev[i - bpp]! : 0;
      const x = line[i]!;
      cur[i] =
        f === 0
          ? x
          : f === 1
            ? (x + a) & 255
            : f === 2
              ? (x + b) & 255
              : f === 3
                ? (x + ((a + b) >> 1)) & 255
                : f === 4
                  ? (x + paeth(a, b, c)) & 255
                  : -1;
      if (f > 4) throw new Error(`bad PNG filter ${f}`);
    }
    for (let x = 0; x < width; x += 1) {
      out[(y * width + x) * 4] = cur[x * bpp]!;
      out[(y * width + x) * 4 + 1] = cur[x * bpp + 1]!;
      out[(y * width + x) * 4 + 2] = cur[x * bpp + 2]!;
      out[(y * width + x) * 4 + 3] = bpp === 4 ? cur[x * bpp + 3]! : 255;
    }
    prev.set(cur);
  }
  return { width, height, data: out };
}
