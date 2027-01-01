import { deflateSync } from 'node:zlib';

/** A colour of its own for each tile, so that a test sees which tile the map shows. */
export function tileColour(z: number, x: number, y: number): [number, number, number] {
  return [40 + ((x * 37 + z * 11) % 180), 40 + ((y * 53 + z * 7) % 180), 40 + ((x * 17 + y * 29) % 180)];
}

const cache = new Map<string, Buffer>();

/** A PNG of 256 × 256 pixels in the tile's colour. */
export function tilePicture(z: number, x: number, y: number): Buffer {
  const colour = tileColour(z, x, y);
  const key = colour.join();
  let picture = cache.get(key);
  if (!picture) {
    picture = striped(() => colour);
    cache.set(key, picture);
  }
  return picture;
}

/** A PNG of 256 × 256 pixels. Each row has one colour: red, green and blue and, if all of them have one, its opacity. */
export function striped(colourOf: (y: number) => readonly number[]): Buffer {
  const hasOpacity = colourOf(0).length === 4;
  const rows = Array.from({ length: 256 }, (_, y) => {
    const colour = Buffer.from(colourOf(y));
    return Buffer.concat([Buffer.from([0]), Buffer.alloc(256 * colour.length, colour)]);
  });
  const header = Buffer.alloc(13);
  header.writeUInt32BE(256, 0);
  header.writeUInt32BE(256, 4);
  header.set([8, hasOpacity ? 6 : 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.concat(rows))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function chunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const check = Buffer.alloc(4);
  check.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, check]);
}

function crc32(data: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
