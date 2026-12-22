// Reads the pixels of a PNG file as simctl and sips write them: 8 or 16 bit, RGB or RGBA, not
// interlaced.
import { inflateSync } from 'node:zlib';

/** `{ width, height, at(x, y) }`; `at` gives [r, g, b] in 8 bit. */
export function readPng(file) {
  if (file.toString('latin1', 1, 4) !== 'PNG') throw new Error('not a PNG file');
  let header = null;
  const data = [];
  for (let at = 8; at < file.length; ) {
    const length = file.readUInt32BE(at);
    const type = file.toString('latin1', at + 4, at + 8);
    const body = file.subarray(at + 8, at + 8 + length);
    if (type === 'IHDR') {
      header = {
        width: body.readUInt32BE(0), height: body.readUInt32BE(4), depth: body[8], colour: body[9], interlace: body[12],
      };
    } else if (type === 'IDAT') data.push(body);
    at += length + 12;
  }
  const { width, height, depth, colour, interlace } = header;
  const channels = { 2: 3, 6: 4 }[colour];
  if (!channels || ![8, 16].includes(depth) || interlace !== 0) {
    throw new Error(`a PNG of colour type ${colour}, ${depth} bit, interlace ${interlace} is not read`);
  }
  const size = (channels * depth) / 8;
  const stride = width * size;
  const raw = inflateSync(Buffer.concat(data));
  const pixels = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x += 1) {
      const left = x >= size ? pixels[y * stride + x - size] : 0;
      const up = y > 0 ? pixels[(y - 1) * stride + x] : 0;
      const corner = x >= size && y > 0 ? pixels[(y - 1) * stride + x - size] : 0;
      const add = [0, left, up, (left + up) >> 1, paeth(left, up, corner)][filter];
      pixels[y * stride + x] = (raw[y * (stride + 1) + 1 + x] + add) & 255;
    }
  }
  const at = (x, y) => {
    const start = y * stride + x * size;
    if (depth === 8) return [pixels[start], pixels[start + 1], pixels[start + 2]];
    return [0, 2, 4].map((offset) => Math.round(pixels.readUInt16BE(start + offset) / 257));
  };
  return { width, height, depth, at };
}

function paeth(left, up, corner) {
  const guess = left + up - corner;
  const [a, b, c] = [Math.abs(guess - left), Math.abs(guess - up), Math.abs(guess - corner)];
  if (a <= b && a <= c) return left;
  return b <= c ? up : corner;
}
