// The kind `elevation` (spec/cases/README.md 3.6): the elevation at a position by the bilinear
// interpolation of TERR-1 at a DEM zoom, with the tiles it needs (TERR-3, EARTH-2).
//
// The data come from exactly one of:
// - `dem`: the pinned tiles, through the app's terrain (`ctx.terrain`);
// - `tile_size_px` and `tile_heights_m`: one synthetic tile of S × S px at zoom 0, whose heights are
//   given to the app's interpolation (`bilinearHeight`) in place of a decoded tile;
// - `samples`: pixels of pinned tiles. The named tiles are made as lossless WebP files with these
//   pixels and every other pixel at the sentinel #BC1780, and read through the app's terrain and
//   decoder; a request for any other tile fails the case;
// - nothing: every tile the app asks for is answered with a tile of 0 m, and the tiles it read are
//   recorded.
//
// At zoom 12 the app's altitude functions are used (`altitudeTiles`, `altitude`), at other zooms
// `elevationTiles` and `elevation`, which they are made of.

import type { TileKey } from '../../../src/core/types.ts';
import { losslessWebp, TILE_PX, terrariumColour } from '../../harness/terrain.ts';
import { type CaseFile, type Fields, MalformedCase, parseColour, parseTileKey } from '../case-file.ts';
import { compareExact, compareNumber, compareSet, compareSets, expects, type Finding } from '../compare.ts';
import type { CaseContext } from '../context.ts';
import type { RawTile, RawTileSource, Terrain } from '../terrain-types.ts';

type Core = typeof import('../../../src/core/terrain.ts');

/** README 3.6: the highest height that TERR-1 accepts, 15 383.5 m. */
const SENTINEL = '#BC1780';

interface Sample {
  readonly key: TileKey;
  readonly column: number;
  readonly row: number;
  readonly rgb: [number, number, number];
}

interface Point {
  readonly elevation: number;
  readonly tiles: string[];
}

const idOf = (k: TileKey): string => `${k.z}/${k.x}/${k.y}`;

function readSamples(input: Fields): Sample[] {
  return input.tables('samples').map((t, i) => {
    const key = parseTileKey(t.string('tile'));
    const column = t.integer('column');
    const row = t.integer('row');
    if (![column, row].every((v) => v >= 0 && v < TILE_PX))
      throw new MalformedCase(`input.samples[${i}]: column and row lie from 0 to ${TILE_PX - 1}`);
    return { key, column, row, rgb: parseColour(t.string('rgb')) };
  });
}

/** The tiles of `samples`, each a WebP file with the samples' pixels and the sentinel everywhere else. */
async function sampleSource(samples: readonly Sample[]): Promise<RawTileSource & { outside: string[] }> {
  const sentinel = parseColour(SENTINEL);
  const pixels = new Map<string, Uint8ClampedArray<ArrayBuffer>>();
  for (const s of samples) {
    const id = idOf(s.key);
    let rgba = pixels.get(id);
    if (rgba === undefined) {
      rgba = new Uint8ClampedArray(TILE_PX * TILE_PX * 4);
      for (let i = 0; i < rgba.length; i += 4) {
        rgba[i] = sentinel[0];
        rgba[i + 1] = sentinel[1];
        rgba[i + 2] = sentinel[2];
        rgba[i + 3] = 255;
      }
      pixels.set(id, rgba);
    }
    const p = (s.row * TILE_PX + s.column) * 4;
    rgba[p] = s.rgb[0];
    rgba[p + 1] = s.rgb[1];
    rgba[p + 2] = s.rgb[2];
  }
  const files = new Map<string, Uint8Array>();
  for (const [id, rgba] of pixels) files.set(id, new Uint8Array(await losslessWebp(rgba, TILE_PX, TILE_PX)));
  const outside: string[] = [];
  return {
    outside,
    get(keys) {
      return Promise.resolve(
        keys.map((k): RawTile => {
          const bytes = files.get(idOf(k));
          if (bytes !== undefined) return { kind: 'bytes', bytes };
          if (!outside.includes(idOf(k))) outside.push(idOf(k));
          return { kind: 'failed' };
        }),
      );
    },
  };
}

/** Answers every tile with a tile of 0 m everywhere: the tiles the app asks for are recorded, none is pinned. */
async function zeroSource(): Promise<RawTileSource> {
  const { r, g, b } = terrariumColour(0);
  const rgba = new Uint8ClampedArray(TILE_PX * TILE_PX * 4);
  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = r;
    rgba[i + 1] = g;
    rgba[i + 2] = b;
    rgba[i + 3] = 255;
  }
  const bytes = new Uint8Array(await losslessWebp(rgba, TILE_PX, TILE_PX));
  return { get: (keys) => Promise.resolve(keys.map((): RawTile => ({ kind: 'bytes', bytes }))) };
}

export async function check(c: CaseFile, ctx: CaseContext<Core>): Promise<Finding[]> {
  const input = c.input;
  const calc = ctx.calc;
  const zoom = input.integer('zoom');
  if (zoom < 0 || zoom > 14) throw new MalformedCase(`input.zoom must be a DEM zoom from 0 to 14, found ${zoom}`);
  const many = input.has('points');
  const positions = (many ? input.tuples('points', 2) : [[input.number('lat'), input.number('lon')]]).map(
    ([lat, lon]) => ({ lat: lat as number, lon: lon as number }),
  );

  const sources = [c.dem.length > 0, input.has('tile_size_px'), input.has('samples')].filter(Boolean).length;
  if (sources > 1)
    throw new MalformedCase('the data come from exactly one of dem, tile_size_px with tile_heights_m, and samples');

  let points: Point[];
  let worldPx = TILE_PX * 2 ** zoom;
  let sampleHeights: number[] | null = null;
  let outside: string[] = [];

  /** The app's way to an elevation: the tiles, ensured, then the interpolation. A new terrain per point. */
  const throughTerrain = async (make: () => Terrain): Promise<Point[]> => {
    const out: Point[] = [];
    for (const p of positions) {
      const terrain = make();
      const keys = zoom === 12 ? calc.altitudeTiles(p) : calc.elevationTiles(p, zoom);
      await terrain.ensure(keys);
      const value = zoom === 12 ? calc.altitude(terrain, p) : calc.elevation(terrain, p, zoom);
      out.push({ elevation: value, tiles: [...terrain.tilesRead] });
    }
    return out;
  };

  if (input.has('tile_size_px')) {
    const size = input.integer('tile_size_px');
    const rows = input.value('tile_heights_m');
    const ok =
      size > 0 &&
      Array.isArray(rows) &&
      rows.length === size &&
      rows.every(
        (r) => Array.isArray(r) && r.length === size && r.every((h) => typeof h === 'number' && Number.isFinite(h)),
      );
    if (!ok) throw new MalformedCase(`input.tile_heights_m must hold ${size} rows of ${size} heights`);
    if (zoom !== 0) throw new MalformedCase('a synthetic tile covers the world: input.zoom must be 0');
    const heights = rows as number[][];
    worldPx = size;
    const read = (column: number, row: number): number => (heights[row] as number[])[column] as number;
    points = positions.map((p) => {
      const { x, y } = calc.demPixel(p, size);
      return { elevation: calc.bilinearHeight(read, size, x, y), tiles: [] };
    });
  } else if (input.has('samples')) {
    const samples = readSamples(input);
    if (samples.some((s) => s.key.z !== zoom))
      throw new MalformedCase('input.samples must name tiles of the zoom of input.zoom');
    const source = await sampleSource(samples);
    outside = source.outside;
    points = await throughTerrain(() => ctx.terrainOver(source));
    if (expects(c, 'sample_heights_m')) {
      // Each sample's height through the app's terrain, at the sample's own pixel centre.
      const terrain = ctx.terrainOver(source);
      await terrain.ensure(samples.map((s) => s.key));
      sampleHeights = samples.map((s) =>
        terrain.heightAt(s.key.z, s.key.x * TILE_PX + s.column, s.key.y * TILE_PX + s.row),
      );
    }
  } else if (c.dem.length > 0) {
    points = await throughTerrain(() => ctx.terrain(c.dem));
  } else {
    const source = await zeroSource();
    points = await throughTerrain(() => ctx.terrainOver(source));
  }

  if (outside.length > 0)
    throw new Error(`the app asked for tiles that the case does not give: ${outside.join(', ')} (README 2.4)`);

  const each = <T>(f: (p: Point, i: number) => T): T | T[] => (many ? points.map(f) : f(points[0] as Point, 0));
  const fraction = (axis: 'x' | 'y') =>
    each((_, i) => {
      const at = calc.demPixel(positions[i] as { lat: number; lon: number }, worldPx)[axis];
      return at - Math.floor(at);
    });

  return [
    ...compareNumber(
      c,
      'elevation_m',
      each((p) => p.elevation),
    ),
    ...compareExact(
      c,
      'known',
      each((p) => !Number.isNaN(p.elevation)),
    ),
    ...(many
      ? compareSets(
          c,
          'tiles',
          points.map((p) => p.tiles),
        )
      : compareSet(c, 'tiles', (points[0] as Point).tiles)),
    ...(sampleHeights === null ? [] : compareNumber(c, 'sample_heights_m', sampleHeights)),
    ...compareNumber(c, 'fraction_east', fraction('x')),
    ...compareNumber(c, 'fraction_south', fraction('y')),
  ];
}
