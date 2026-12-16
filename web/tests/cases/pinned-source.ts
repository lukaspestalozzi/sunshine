// The pinned elevation tiles of spec/testdata/ (spec/cases/README.md 2.4, spec/testdata/SETS.md).
// Trust-critical (QA-8).
//
// `PinnedSource` is the interface by which the app's terrain obtains a DEM tile, answered from
// the manifest: "a row with status 200 is answered with the file, unchanged; a row with status
// 404 is answered with a 404", and "reading a tile outside the case's set fails it, also when the
// tile belongs to another set". Nothing here reaches the network (QA-6).

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { TileKey } from '../../src/core/types.ts';
import type { RawTile, RawTileSource } from './terrain-types.ts';

export type { RawTile, RawTileSource } from './terrain-types.ts';

export interface ManifestRow {
  readonly id: string;
  readonly z: number;
  readonly x: number;
  readonly y: number;
  readonly status: 200 | 404;
  readonly bytes: number;
  readonly sha256: string;
  readonly sets: readonly string[];
  /** The tile's file, absolute; a row with status 404 has none. */
  readonly file: string | null;
}

export interface Manifest {
  /** By `z/x/y`. */
  readonly rows: ReadonlyMap<string, ManifestRow>;
  /** Every set that a row names. */
  readonly sets: ReadonlySet<string>;
}

/** The repository's root: this file lies in web/tests/cases/. */
export const REPOSITORY = fileURLToPath(new URL('../../../', import.meta.url));

const COLUMNS = 'z,x,y,status,bytes,sha256,sets';

/** Reads spec/testdata/manifest.csv of a repository. Throws when it is not what SETS.md describes. */
export function readManifest(root: string = REPOSITORY): Manifest {
  const dir = path.join(root, 'spec', 'testdata');
  const lines = readFileSync(path.join(dir, 'manifest.csv'), 'utf8').split(/\r?\n/);
  if (lines[0] !== COLUMNS) throw new Error(`manifest.csv: the columns are ${COLUMNS}, found ${lines[0]}`);
  const rows = new Map<string, ManifestRow>();
  const sets = new Set<string>();
  lines.slice(1).forEach((line, i) => {
    if (line === '') return;
    const where = `manifest.csv line ${i + 2}`;
    const cells = line.split(',');
    if (cells.length !== 7) throw new Error(`${where}: 7 columns are expected, found ${cells.length}`);
    const [z, x, y, status, bytes] = cells
      .slice(0, 5)
      .map((cell) => (/^(?:0|[1-9][0-9]*)$/.test(cell) ? Number(cell) : Number.NaN));
    if (![z, x, y, status, bytes].every(Number.isSafeInteger))
      throw new Error(`${where}: z, x, y, status and bytes are whole numbers`);
    if (status !== 200 && status !== 404) throw new Error(`${where}: the status is 200 or 404, found ${status}`);
    const sha256 = cells[5]!;
    if (status === 200 && !/^[0-9a-f]{64}$/.test(sha256))
      throw new Error(`${where}: a tile that answered 200 has a sha256`);
    const named = cells[6]!.split(' ').filter((s) => s !== '');
    if (named.length === 0) throw new Error(`${where}: the tile is in no set`);
    const id = `${z}/${x}/${y}`;
    if (rows.has(id)) throw new Error(`${where}: the tile ${id} has two rows`);
    const file = status === 200 ? path.join(dir, 'mapterhorn', String(z), String(x), `${y}.webp`) : null;
    rows.set(id, { id, z: z!, x: x!, y: y!, status, bytes: bytes!, sha256, sets: named, file });
    for (const s of named) sets.add(s);
  });
  return { rows, sets };
}

/** The bytes of a pinned tile, checked against the manifest: "unchanged as served". */
export function readPinnedTile(row: ManifestRow): Uint8Array {
  if (row.file === null) throw new Error(`the tile ${row.id} answered 404: it has no file`);
  const bytes = readFileSync(row.file);
  if (bytes.length !== row.bytes || createHash('sha256').update(bytes).digest('hex') !== row.sha256)
    throw new Error(`the pinned tile ${row.id} is not the file that manifest.csv describes`);
  return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

export class PinnedSource implements RawTileSource {
  readonly #manifest: Manifest;
  readonly #sets: ReadonlySet<string>;
  /** Every tile asked for, in order, each time it was asked for. */
  readonly requested: string[] = [];
  /** The tiles asked for that no set of the case holds: one of them fails the case. */
  readonly outside: string[] = [];
  /** A pinned file that could not be read as the manifest describes it: fails the case. */
  readonly broken: string[] = [];

  /** `sets` are the case's `dem`. A set that the manifest does not have is an error. */
  constructor(manifest: Manifest, sets: readonly string[]) {
    for (const s of sets) {
      if (!manifest.sets.has(s))
        throw new Error(
          `the tile set ${s} is not in spec/testdata/manifest.csv (its sets: ${[...manifest.sets].sort().join(', ')})`,
        );
    }
    this.#manifest = manifest;
    this.#sets = new Set(sets);
  }

  #holds(row: ManifestRow): boolean {
    return row.sets.some((s) => this.#sets.has(s));
  }

  /** The rows that this source answers: those of its sets. */
  rows(): ManifestRow[] {
    return [...this.#manifest.rows.values()].filter((row) => this.#holds(row));
  }

  get(keys: readonly TileKey[]): Promise<RawTile[]> {
    return Promise.resolve(keys.map((key) => this.#one(key)));
  }

  #one(key: TileKey): RawTile {
    const id = `${key.z}/${key.x}/${key.y}`;
    this.requested.push(id);
    const row = this.#manifest.rows.get(id);
    if (row === undefined || !this.#holds(row)) {
      // Not answered: the case fails, whatever its values then are.
      if (!this.outside.includes(id)) this.outside.push(id);
      return { kind: 'failed' };
    }
    if (row.status === 404) return { kind: 'not-published' };
    try {
      return { kind: 'bytes', bytes: readPinnedTile(row) };
    } catch (error) {
      this.broken.push(error instanceof Error ? error.message : String(error));
      return { kind: 'failed' };
    }
  }
}
