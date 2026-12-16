// What a case kind is given to compute with (design D6.1). Trust-critical (QA-8).
//
// `ctx.calc` is the only way to a calculation: the namespace of the app's own code, every export
// of web/src/core/*.ts. A kind never imports a calculation itself, so the harness proof can run a
// case with one function replaced, and nothing else of the path differs.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type * as terrarium from '../../src/core/terrarium.ts';
import type { TileKey } from '../../src/core/types.ts';
import type * as webp from '../../src/core/webp.ts';
import type { CaseFile, Fields } from './case-file.ts';
import type { Finding } from './compare.ts';
import { type Manifest, PinnedSource, readManifest } from './pinned-source.ts';
import { SyntheticTerrain } from './synthetic-terrain.ts';
import type { RawTile, RawTileSource, Terrain } from './terrain-types.ts';

/** The app's calculations by name. The modules below exist with the runner; a kind names the others it uses. */
export type Calc = typeof terrarium & typeof webp & { readonly [name: string]: unknown };

/**
 * `C` is the type of the calculations that a kind uses, by the modules that hold them:
 *
 *     type Core = typeof import('../../../src/core/sun.ts') & typeof import('../../../src/core/time.ts');
 *     export async function check(c: CaseFile, ctx: CaseContext<Core>): Promise<Finding[]>
 */
export interface CaseContext<C = Calc> {
  /** The app's calculations. Reading a name that the app does not export throws. */
  readonly calc: C;
  /**
   * A new terrain of the app (`TileTerrain`, core/terrain.ts) with empty caches, over the pinned
   * tiles of the given sets and no others: the case's `dem`. A read outside the sets fails the case.
   */
  terrain(dem: readonly string[]): Terrain;
  /**
   * A new terrain of the app over tiles that the kind itself supplies, as the kind `elevation`
   * does for `samples` and for recording the tiles a position needs (README 3.6). The app's
   * decoder reads them, so they are WebP files.
   */
  terrainOver(source: RawTileSource): Terrain;
  /** The synthetic terrain of the case (README 2.5): `ctx.synthetic({ lat, lon }, c.input.table('terrain'))`. */
  synthetic(anchor: { readonly lat: number; readonly lon: number }, table: Fields): SyntheticTerrain;
  /** The app's WebP decoder, started once per case with the module that the app's workers use. */
  decoder(): webp.WebpDecoder;
  /** Every tile that the app's terrains asked of the runner in this case, in order (`z/x/y`). */
  tileRequests(): string[];
}

/** A case kind: the file `kinds/<kind>.ts` exports this function. */
export type Check<C = Calc> = (c: CaseFile, ctx: CaseContext<C>) => Promise<Finding[]>;

/** What the runner reads from a context after the kind has run. */
export interface ContextRecord {
  /** Tiles read outside the case's sets (README 2.4), and pinned files that are not what the manifest says. */
  problems(): string[];
}

const WASM = '@jsquash/webp/codec/dec/webp_dec.wasm';

/** The decoder's module as the app ships it: the file of the package that core/webp.ts imports. */
export function decoderWasm(): Uint8Array {
  return readFileSync(fileURLToPath(import.meta.resolve(WASM)));
}

let manifest: Manifest | null = null;

function guarded<T extends object>(calc: T): T {
  return new Proxy(calc, {
    get(target, name, receiver) {
      if (typeof name === 'string' && !(name in target) && name !== 'then')
        throw new Error(`the app has no calculation named ${name}: no module of web/src/core exports it`);
      return Reflect.get(target, name, receiver);
    },
  });
}

type TerrainClass = new (source: RawTileSource, decoder: webp.WebpDecoder) => Terrain;

/** The context of one case. `calc` is the namespace of the app's calculations, or the proof's changed one. */
export function createContext(calc: Readonly<Record<string, unknown>>): CaseContext & ContextRecord {
  const pinned: PinnedSource[] = [];
  const requests: string[] = [];
  let started: Promise<webp.WebpDecoder> | null = null;
  const guard = guarded(calc) as Calc;

  // Started at the first tile, and once: the kinds that read no tile start no decoder.
  const decoder: webp.WebpDecoder = {
    async decode(bytes) {
      started ??= guard.createWebpDecoder(decoderWasm());
      return (await started).decode(bytes);
    },
  };

  const recording = (source: RawTileSource): RawTileSource => ({
    async get(keys: readonly TileKey[]): Promise<RawTile[]> {
      for (const k of keys) requests.push(`${k.z}/${k.x}/${k.y}`);
      return source.get(keys);
    },
  });

  const terrainOver = (source: RawTileSource): Terrain => {
    const TileTerrain = guard.TileTerrain;
    if (typeof TileTerrain !== 'function')
      throw new Error('the app has no class TileTerrain (web/src/core/terrain.ts)');
    return new (TileTerrain as TerrainClass)(recording(source), decoder);
  };

  return {
    calc: guard,
    terrain(dem) {
      manifest ??= readManifest();
      const source = new PinnedSource(manifest, dem);
      pinned.push(source);
      return terrainOver(source);
    },
    terrainOver,
    synthetic: (anchor, table) => new SyntheticTerrain(anchor, table),
    decoder: () => decoder,
    tileRequests: () => [...requests],
    problems() {
      const outside = [...new Set(pinned.flatMap((p) => p.outside))];
      const broken = [...new Set(pinned.flatMap((p) => p.broken))];
      return [
        ...(outside.length > 0
          ? [
              `read ${outside.length === 1 ? 'a tile' : `${outside.length} tiles`} outside the case's sets: ${outside.slice(0, 12).join(', ')}${outside.length > 12 ? ', ...' : ''} (QA-4)`,
            ]
          : []),
        ...broken,
      ];
    },
  };
}
