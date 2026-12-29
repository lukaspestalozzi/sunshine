import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { init } from '@jsquash/webp/decode.js';
import { type Horizon, HorizonSearch } from '../../src/core/horizon';
import type { Position } from '../../src/core/map';
import type { DemTile } from '../../src/core/terrain';
import { readTile } from '../../src/work/decoder';
import { limitMemory } from '../../src/work/decoder-memory';
import { horizonTiles, type TileContent } from '../../src/work/tile-store';

/** What the decoder gives its picture in, which Node doesn't have. */
globalThis.ImageData ??= class {
  constructor(
    readonly data: Uint8ClampedArray,
    readonly width: number,
    readonly height: number,
  ) {}
} as unknown as typeof ImageData;

const decoder = createRequire(import.meta.url).resolve('@jsquash/webp/codec/dec/webp_dec.wasm');
/** The decoder's file. */
export const decoderFile = (): ArrayBuffer => new Uint8Array(readFileSync(decoder)).buffer;
const isReady = WebAssembly.compile(limitMemory(decoderFile())).then((module) => init(module));

const PINNED = new URL('../../../spec/testdata/mapterhorn/', import.meta.url);

/** The heights of a pinned tile. One outside the sets of SETS.md fails the test. */
export async function pinnedTile({ z, x, y }: DemTile): Promise<TileContent> {
  const file = new URL(`${z}/${x}/${y}.webp`, PINNED);
  if (!existsSync(file)) throw new Error(`Not pinned: ${z}/${x}/${y}`);
  return readBytes(readFileSync(file));
}

export async function readBytes({ buffer, byteOffset, byteLength }: Buffer): Promise<TileContent> {
  await isReady;
  return (await readTile((buffer as ArrayBuffer).slice(byteOffset, byteOffset + byteLength))) ?? 'unavailable';
}

/** Finds a horizon as the worker does, with the tiles that `answer` gives, one after the other. */
export async function findHorizon(
  position: Position,
  answer: (tile: DemTile) => TileContent | Promise<TileContent>,
  tiles = horizonTiles(),
): Promise<{ horizon: Horizon | 'no horizon'; read: string[] }> {
  const search = new HorizonSearch(position, tiles.begin());
  tiles.prepare(search.nearTiles());
  const read: string[] = [];
  const waiting: DemTile[] = [];
  for (;;) {
    const horizon = search.advance();
    waiting.push(...tiles.takeWanted());
    if (horizon) return { horizon, read: [...read, ...waiting.map(keyOf)] };
    const next = waiting.shift();
    if (!next) throw new Error('The search waits for nothing');
    read.push(keyOf(next));
    tiles.give(next, await answer(next));
  }
}

const keyOf = ({ z, x, y }: DemTile) => `${z}/${x}/${y}`;
