import { existsSync, readFileSync } from 'node:fs';

const PINNED = new URL('../../spec/testdata/mapterhorn/', import.meta.url);

/** The one height of a tile that is not pinned, in metres: different from that of its neighbours. */
export const heightOfTile = (x: number, y: number) => 1000 + ((x * 7 + y * 13) % 900);

/** An elevation tile for the tests: the pinned one, or elsewhere one with the same height all over. */
export function elevationTile(z: number, x: number, y: number): Buffer {
  const pinned = new URL(`${z}/${x}/${y}.webp`, PINNED);
  return existsSync(pinned) ? readFileSync(pinned) : heightTile(heightOfTile(x, y));
}

/** A lossless WebP with one height in metres all over, in the encoding of TERR-1. */
export function heightTile(metres: number, side = 512): Buffer {
  const height = Math.round((metres + 32768) * 256);
  const [red, green, blue] = [height >> 16, (height >> 8) & 255, height & 255] as const;

  let bits = '';
  const put = (value: number, count: number) => {
    for (let i = 0; i < count; i++) bits += (value >> i) & 1;
  };
  put(side - 1, 14);
  put(side - 1, 14);
  // No alpha, version 0, no transform, no colour cache, one group of codes.
  put(0, 1 + 3 + 1 + 1 + 1);
  // The five codes have a single symbol each: green, red, blue, alpha and distance. A pixel then takes no bit.
  for (const symbol of [green, red, blue, 255, 0]) {
    put(0b101, 3);
    put(symbol, 8);
  }
  const bytes = bits.match(/.{1,8}/g)?.map((byte) => Number.parseInt([...byte.padEnd(8, '0')].reverse().join(''), 2));
  const image = Buffer.from([0x2f, ...(bytes ?? [])]);

  const chunk = Buffer.concat([Buffer.from('WEBPVP8L'), word(image.length), image, Buffer.alloc(image.length % 2)]);
  return Buffer.concat([Buffer.from('RIFF'), word(chunk.length), chunk]);
}

function word(value: number): Buffer {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32LE(value);
  return bytes;
}
