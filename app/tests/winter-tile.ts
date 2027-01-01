import { tileColour } from './tile-picture.ts';

/*
 * A JPEG of 256 × 256 pixels in one colour, as the server of the Swiss winter map would send it. In a picture of one colour only
 * the first block of each colour channel says something; every other block says "as before, and even".
 */

const marker = (code: number, ...data: number[]) => [0xff, code, (data.length + 2) >> 8, (data.length + 2) & 255, ...data];

/** One code for each category of a difference: 4 bits for 0 to 11. And one for the end of a block: a single 0. */
const DIFFERENCES = [0, 0, 0, 12, ...Array<number>(12).fill(0), ...Array.from({ length: 12 }, (_, i) => i)];
const END_OF_BLOCK = [1, ...Array<number>(15).fill(0), 0];
/** The average of a block is 8 times its even value. Divided by 8, it stays exact. */
const TABLE = Array<number>(64).fill(8);
const BLOCKS = 32 * 32;

const HEAD = [
  0xff, 0xd8,
  ...marker(0xe0, ...Buffer.from('JFIF\0', 'latin1'), 1, 1, 0, 0, 1, 0, 1, 0, 0),
  ...marker(0xdb, 0, ...TABLE),
  ...marker(0xc0, 8, 1, 0, 1, 0, 3, 1, 0x11, 0, 2, 0x11, 0, 3, 0x11, 0),
  ...marker(0xc4, 0x00, ...DIFFERENCES),
  ...marker(0xc4, 0x10, ...END_OF_BLOCK),
  ...marker(0xda, 3, 1, 0, 2, 0, 3, 0, 0, 63, 0),
];

/** The colour of a tile of the winter map: another one than OpenTopoMap's tile has. */
export function winterColour(z: number, x: number, y: number): [number, number, number] {
  const [red, green, blue] = tileColour(z, x, y);
  return [blue, 255 - red, green];
}

const cache = new Map<string, Buffer>();

export function winterTile(z: number, x: number, y: number): Buffer {
  const colour = winterColour(z, x, y);
  const key = colour.join();
  const known = cache.get(key);
  if (known) return known;
  const [red, green, blue] = colour;
  const channels = [
    0.299 * red + 0.587 * green + 0.114 * blue - 128,
    -0.168736 * red - 0.331264 * green + 0.5 * blue,
    0.5 * red - 0.418688 * green - 0.081312 * blue,
  ].map(Math.round);
  let bits = '';
  for (const value of channels) {
    const category = value === 0 ? 0 : Math.floor(Math.log2(Math.abs(value))) + 1;
    bits += category.toString(2).padStart(4, '0');
    if (category) bits += (value > 0 ? value : value + 2 ** category - 1).toString(2).padStart(category, '0');
    bits += '0';
  }
  bits += '00000'.repeat(3 * (BLOCKS - 1));
  bits = bits.padEnd(Math.ceil(bits.length / 8) * 8, '1');
  const data = (bits.match(/.{8}/g) as string[]).map((byte) => Number.parseInt(byte, 2)).flatMap((byte) => (byte === 255 ? [255, 0] : [byte]));
  const picture = Buffer.from([...HEAD, ...data, 0xff, 0xd9]);
  cache.set(key, picture);
  return picture;
}
