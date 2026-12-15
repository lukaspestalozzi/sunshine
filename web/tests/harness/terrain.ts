// The terrain as elevation tiles (openspec/STEPS.md 4.3, D6.2). Package 02 wrote the default of
// 4.1 only: a plain at 500 m everywhere, one uniform tile that is encoded once. Package 06 writes
// synthetic terrain with its parts, the pinned sets and the cache of made tiles.

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import encodeWebp, { init as initWebpEncoder } from '@jsquash/webp/encode.js';
import type { TileKey } from '../../src/core/types.ts';
import type { Answer } from './servers.ts';
import type { World, WorldPart } from './world.ts';

/** TERR-1: the side of an elevation tile in px. */
export const TILE_PX = 512;
/** 4.1: the height of the default plain in metres. */
export const DEFAULT_PLAIN_M = 500;

/** TERR-1 backwards: the colour that Terrarium gives a height, to 1/256 m. */
export function terrariumColour(height: number): { r: number; g: number; b: number } {
  const value = Math.round((height + 32768) * 256);
  if (value < 0 || value > 0xffffff) throw new Error(`${height} m is outside what Terrarium encodes`);
  return { r: value >> 16, g: (value >> 8) & 0xff, b: value & 0xff };
}

let encoder: Promise<unknown> | null = null;

/** The module that tells whether this machine's WebAssembly has SIMD: the probe of `wasm-feature-detect`, by
 *  which the encoder's package picks its build. The harness loads the file of the same build. */
const SIMD_PROBE = [
  0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11,
];

/** A lossless WebP without alpha of RGBA pixels (4.3), with the encoder of libwebp in WebAssembly. */
export async function losslessWebp(
  rgba: Uint8ClampedArray<ArrayBuffer>,
  width: number,
  height: number,
): Promise<Buffer> {
  encoder ??= (async () => {
    const require = createRequire(import.meta.url);
    const folder = path.join(path.dirname(require.resolve('@jsquash/webp/encode.js')), 'codec', 'enc');
    const file = WebAssembly.validate(new Uint8Array(SIMD_PROBE)) ? 'webp_enc_simd.wasm' : 'webp_enc.wasm';
    const module = new WebAssembly.Module(readFileSync(path.join(folder, file)));
    // The package's types do not show that `init` takes the module itself.
    await (initWebpEncoder as unknown as (module: WebAssembly.Module) => Promise<unknown>)(module);
  })();
  await encoder;
  const out = await encodeWebp({ data: rgba, width, height, colorSpace: 'srgb' }, { lossless: 1, exact: 1 });
  return Buffer.from(out);
}

const uniform = new Map<number, Promise<Buffer>>();

/** The tile of one height everywhere, encoded once per height and reused for every key (D6.2). */
export function uniformTile(height: number): Promise<Buffer> {
  let made = uniform.get(height);
  if (made === undefined) {
    const { r, g, b } = terrariumColour(height);
    const rgba = new Uint8ClampedArray(TILE_PX * TILE_PX * 4);
    for (let i = 0; i < rgba.length; i += 4) {
      rgba[i] = r;
      rgba[i + 1] = g;
      rgba[i + 2] = b;
      rgba[i + 3] = 255;
    }
    made = losslessWebp(rgba, TILE_PX, TILE_PX);
    uniform.set(height, made);
  }
  return made;
}

export interface Terrain extends WorldPart {
  /** What the elevation server answers for a tile by the scenario's terrain (4.3), before any rule of 6.2:
   *  HTTP 200 with the tile, 404 where the pinned sets record one, 500 where the terrain has no heights. */
  tile(key: TileKey): Promise<Answer>;
}

export function createTerrain(_world: World): Terrain {
  return {
    async tile() {
      return { status: 200, headers: { 'Content-Type': 'image/webp' }, body: await uniformTile(DEFAULT_PLAIN_M) };
    },
  };
}
