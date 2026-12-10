/**
 * The elevation tiles a case may read (spec/cases/README.md 2.4, SPEC B.11, TEST-4, TEST-6).
 *
 * Each case gets a new tile source that serves exactly the tiles whose row in
 * `spec/testdata/manifest.csv` names one of the case's `dem` sets: a 200 row with its file,
 * unchanged, a 404 row with a 404. Any other request, also for a tile that another set holds,
 * fails the case. With `dem = []` every request fails the case, except in the kind `elevation`,
 * whose input may supply the tiles itself or whose `tiles` field records the requests (2.4).
 * Every read is counted. Nothing is kept between cases.
 */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DemTileKey, DemTileResult, DemTileSource } from '../../../src/core/ports/dem-tile-source';
import type { Sample } from './kinds';
import { MalformedCaseError } from './times';

export interface ManifestRow {
  readonly key: string;
  readonly status: 200 | 404;
  readonly bytes: number;
  readonly sha256: string;
  readonly sets: readonly string[];
}

export interface Manifest {
  /** By tile key `z/x/y`. */
  readonly rows: ReadonlyMap<string, ManifestRow>;
  /** Every set name that some row holds. */
  readonly sets: ReadonlySet<string>;
  /** `spec/testdata/mapterhorn`, where the 200 tiles lie as `<z>/<x>/<y>.webp`. */
  readonly tileDir: string;
}

/** Reads `<testdata>/manifest.csv`: z,x,y,status,bytes,sha256,sets (B.11). */
export function readManifest(testdataDir: string): Manifest {
  const lines = readFileSync(join(testdataDir, 'manifest.csv'), 'utf8')
    .split(/\r?\n/)
    .filter((l) => l !== '');
  if (lines[0] !== 'z,x,y,status,bytes,sha256,sets') throw new Error('manifest.csv: unexpected header');
  const rows = new Map<string, ManifestRow>();
  const sets = new Set<string>();
  for (const line of lines.slice(1)) {
    const [z, x, y, status, bytes, sha256, setList] = line.split(',');
    const key = `${z}/${x}/${y}`;
    if ((status !== '200' && status !== '404') || setList === undefined || rows.has(key)) {
      throw new Error(`manifest.csv: bad row "${line}"`);
    }
    const row: ManifestRow = {
      key,
      status: status === '200' ? 200 : 404,
      bytes: Number(bytes),
      sha256: sha256 ?? '',
      sets: setList.split(' ').filter((s) => s !== ''),
    };
    row.sets.forEach((s) => sets.add(s));
    rows.set(key, row);
  }
  return { rows, sets, tileDir: join(testdataDir, 'mapterhorn') };
}

/** One tile read by the computation, in order. */
export interface TileRead {
  readonly key: string;
  /** `pinned`: served from spec/testdata; `synthetic`: from the case's input; `refused`. */
  readonly served: 'pinned' | 'synthetic' | 'refused';
}

export interface CaseTiles {
  /** The source to inject into the app's elevation code for this case. */
  readonly source: DemTileSource;
  /** Every tile requested so far in this case, refused ones included. */
  readonly reads: readonly TileRead[];
  /**
   * Kind `elevation` with `dem = []` only (2.4): a source that answers with what `serve`
   * returns for a tile (a synthetic tile, REF-42's sampled pixels, or a 0 m tile while the
   * requests are recorded). Where `serve` returns undefined the tile is not served and the case
   * fails. Every request is counted like any other read.
   */
  synthetic<T>(serve: (tile: DemTileKey) => T | undefined): (tile: DemTileKey, signal?: AbortSignal) => Promise<T>;
}

export interface CaseTilesOptions {
  readonly manifest: Manifest;
  readonly dem: readonly string[];
  /** Whether the case may serve tiles of its own input (kind `elevation`, `dem = []`). */
  readonly allowSynthetic: boolean;
  /** Called for a request that fails the case. */
  readonly onViolation: (message: string) => void;
}

const keyOf = (t: DemTileKey): string => `${t.z}/${t.x}/${t.y}`;
const validKey = (t: DemTileKey): boolean => [t.z, t.x, t.y].every((n) => Number.isInteger(n) && n >= 0);

export function createCaseTiles(options: CaseTilesOptions): CaseTiles {
  const { manifest, dem, allowSynthetic, onViolation } = options;
  const reads: TileRead[] = [];

  const refuse = (key: string, why: string): DemTileResult => {
    reads.push({ key, served: 'refused' });
    const message = `tile ${key} requested: ${why}`;
    onViolation(message);
    return { status: 'error', message };
  };

  const source: DemTileSource = async (tile, signal) => {
    signal?.throwIfAborted();
    const key = keyOf(tile);
    if (!validKey(tile)) return refuse(key, 'not a tile key');
    if (dem.length === 0) return refuse(key, 'the case reads no tiles (dem = [])');
    const row = manifest.rows.get(key);
    if (row === undefined) return refuse(key, `outside every tile set (case dem: ${dem.join(', ')})`);
    if (!row.sets.some((s) => dem.includes(s))) {
      return refuse(key, `outside the case's sets ${dem.join(', ')} (held by ${row.sets.join(', ')})`);
    }
    if (row.status === 404) {
      reads.push({ key, served: 'pinned' });
      return { status: 404 };
    }
    const bytes = await readFile(join(manifest.tileDir, `${tile.z}/${tile.x}/${tile.y}.webp`));
    signal?.throwIfAborted();
    // The file must be the one the manifest pins: same size, same SHA-256.
    const sha = createHash('sha256').update(bytes).digest('hex');
    if (bytes.byteLength !== row.bytes || sha !== row.sha256) {
      return refuse(key, 'the file in spec/testdata differs from manifest.csv');
    }
    reads.push({ key, served: 'pinned' });
    return { status: 200, bytes: new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength) };
  };

  function synthetic<T>(serve: (tile: DemTileKey) => T | undefined) {
    return async (tile: DemTileKey, signal?: AbortSignal): Promise<T> => {
      signal?.throwIfAborted();
      const key = keyOf(tile);
      if (!allowSynthetic) {
        refuse(key, 'a synthetic tile, which only the kind elevation with dem = [] may serve');
        throw new Error(`tile ${key} refused`);
      }
      const answer = validKey(tile) ? serve(tile) : undefined;
      if (answer === undefined) {
        refuse(key, 'not one that the case supplies');
        throw new Error(`tile ${key} refused`);
      }
      reads.push({ key, served: 'synthetic' });
      return answer;
    };
  }

  return { source, reads, synthetic };
}

/** REF-42's sentinel: the highest height that ELEV-2 decodes (15 383.5 m). */
export const SENTINEL_RGB = [0xbc, 0x17, 0x80] as const;
const SIZE = 512;

/**
 * The tiles of a case's `samples` (README 3.6), as decoded RGBA pixels, 512 × 512, rows from the
 * top: the sampled pixels in their colours, every other pixel at the sentinel `#BC1780`, so that
 * reading any other pixel moves the elevation far outside its tolerance.
 */
export function sampleTilePixels(samples: readonly Sample[]): Map<string, Uint8ClampedArray> {
  const tiles = new Map<string, Uint8ClampedArray>();
  const seen = new Map<string, string>();
  for (const s of samples) {
    const pixelId = `${s.tile}:${s.column}:${s.row}`;
    if (seen.has(pixelId) && seen.get(pixelId) !== s.rgb.toUpperCase()) {
      throw new MalformedCaseError(`samples give pixel ${pixelId} two colours`);
    }
    seen.set(pixelId, s.rgb.toUpperCase());
    let pixels = tiles.get(s.tile);
    if (pixels === undefined) {
      pixels = new Uint8ClampedArray(SIZE * SIZE * 4);
      for (let i = 0; i < SIZE * SIZE; i++) pixels.set([...SENTINEL_RGB, 255], i * 4);
      tiles.set(s.tile, pixels);
    }
    const rgb = [1, 3, 5].map((i) => parseInt(s.rgb.slice(i, i + 2), 16));
    pixels.set([...rgb, 255], (s.row * SIZE + s.column) * 4);
  }
  return tiles;
}
