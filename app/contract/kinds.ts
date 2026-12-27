import encode from '@jsquash/webp/encode';
import { effect } from '@preact/signals';
import { type CoordinateFormat, formatPosition, toSwissGrid } from '../src/core/coordinates';
import { metresPerPt, type Position } from '../src/core/map';
import { heightOfColour, spotAt, TILE_PX } from '../src/core/terrain';
import type { Tiles } from '../src/platform/port';
import { ElevationTiles, elevationAt } from '../src/state/elevation';
import type { Result } from '../src/state/result';
import { startReadingHeights } from '../src/work/heights';

export interface Case {
  readonly input: Record<string, unknown>;
  /** The sets of pinned tiles that the case may read. */
  readonly dem: readonly string[];
  /** Answers with those tiles, and fails the case for every other one. */
  readonly port: Tiles;
}

export type Fields = Record<string, unknown>;

/** The kinds of cases that the app has code for (README 3). Each epic adds its own. */
export const kinds: Record<string, (one: Case) => Promise<Fields>> = {
  'terrarium-decode': async ({ input }) => {
    const { rgb } = only<{ rgb: string[] }>(input, 'rgb');
    return { heights_m: rgb.map((colour) => heightOfColour(...channelsOf(colour))) };
  },

  elevation: async ({ input, dem, port }) => {
    const { lat, lon, points, ...source } = only<ElevationInput>(
      input, 'lat', 'lon', 'points', 'zoom', 'tile_size_px', 'tile_heights_m', 'samples',
    );
    const compute = (position: Position) => elevation(position, source, dem.length > 0 ? port : null);
    if (!points) return compute({ lat: lat as number, lon: lon as number });
    const all: Fields[] = [];
    for (const [pointLat, pointLon] of points) all.push(await compute({ lat: pointLat, lon: pointLon }));
    const names = Object.keys(all[0] as Fields);
    return Object.fromEntries(names.map((name) => [name, all.map((fields) => fields[name])]));
  },

  'map-scale': async ({ input }) => {
    const { lat, zoom, width_pt } = only<Record<'lat' | 'zoom' | 'width_pt', number>>(
      input, 'lat', 'lon', 'zoom', 'width_pt', 'height_pt',
    );
    const metres = metresPerPt(lat, zoom);
    return { m_per_pt: metres, width_km: (metres * width_pt) / 1000 };
  },

  'wgs84-to-lv95': async ({ input }) => {
    const { lat, lon, lat_dms, lon_dms, points } = only<{
      lat: number;
      lon: number;
      lat_dms?: [number, number, number];
      lon_dms?: [number, number, number];
      points?: [number, number][];
    }>(input, 'lat', 'lon', 'lat_dms', 'lon_dms', 'points');
    if (points) return { defined: points.map(([pointLat, pointLon]) => toSwissGrid({ lat: pointLat, lon: pointLon }) !== null) };
    const position = lat_dms && lon_dms ? { lat: degreesOf(lat_dms), lon: degreesOf(lon_dms) } : { lat, lon };
    const grid = toSwissGrid(position);
    return { defined: grid !== null, e_m: grid?.east, n_m: grid?.north };
  },

  'coordinate-text': async ({ input }) => {
    const { lat, lon, format } = only<Position & { format: CoordinateFormat }>(input, 'lat', 'lon', 'format');
    return { text: formatPosition({ lat, lon }, format) };
  },
};

/** Degrees, minutes and seconds of the input as degrees (README 2.1). */
const degreesOf = ([degrees, minutes, seconds]: [number, number, number]) => degrees + minutes / 60 + seconds / 3600;

/** A field of the input that the kind doesn't know fails the case (README 2.8). */
function only<T>(input: Record<string, unknown>, ...names: string[]): T {
  const unknown = Object.keys(input).filter((name) => !names.includes(name));
  if (unknown.length > 0) throw new Error(`Unknown input: ${unknown}`);
  return input as T;
}

const channelsOf = (colour: string) =>
  [1, 3, 5].map((at) => Number.parseInt(colour.slice(at, at + 2), 16)) as [number, number, number];

interface Sample {
  readonly tile: string;
  readonly column: number;
  readonly row: number;
  readonly rgb: string;
}

interface ElevationInput {
  readonly lat?: number;
  readonly lon?: number;
  readonly points?: [number, number][];
  readonly zoom: number;
  readonly tile_size_px?: number;
  readonly tile_heights_m?: number[][];
  readonly samples?: Sample[];
}

const readHeights = startReadingHeights();

/** `pinned` answers with the case's pinned tiles; without it, the case brings its own data or none. */
async function elevation(position: Position, source: ElevationInput, pinned: Tiles | null): Promise<Fields> {
  const { zoom, tile_size_px: tilePx, tile_heights_m: rows, samples } = source;
  const spot = spotAt(position, zoom, tilePx);
  const fractions = { fraction_east: spot?.fractionEast, fraction_south: spot?.fractionSouth };
  if (rows) {
    const heights = { kind: 'known', value: rows.flat() } as const;
    return { ...fractions, ...fieldsOf(elevationAt(position, zoom, () => heights, tilePx)) };
  }

  const sampled = samples && (await tilesOf(samples));
  const asked: string[] = [];
  const tiles = new ElevationTiles(
    {
      tile: async (from, z, x, y, signal) => {
        const key = `${z}/${x}/${y}`;
        asked.push(key);
        if (pinned) return pinned.tile(from, z, x, y, signal);
        // Without any data, the case is about the tiles that are asked for: they are 0 m everywhere.
        if (!sampled) return { kind: 'not published' };
        const data = sampled.get(key);
        return data ? { kind: 'tile', from: 'network', data: data.slice(0) } : { kind: 'unavailable' };
      },
    },
    readHeights,
  );
  tiles.need(spot?.tiles ?? []);
  const result = await new Promise<Result<number>>((resolve) => {
    effect(() => {
      const now = elevationAt(position, zoom, (tile) => tiles.heights(tile));
      if (now.kind !== 'loading') resolve(now);
    });
  });
  return { ...fractions, ...fieldsOf(result), tiles: asked, sample_heights_m: samples && (await heightsIn(samples, sampled)) };
}

const fieldsOf = (result: Result<number>): Fields => ({
  known: result.kind === 'known',
  ...(result.kind === 'known' ? { elevation_m: result.value } : {}),
});

/** The highest height that TERR-1 accepts: reading such a pixel moves every result. */
const SENTINEL = '#BC1780';

/** Tiles with the samples' pixels, as lossless WebP. */
async function tilesOf(samples: readonly Sample[]): Promise<Map<string, ArrayBuffer>> {
  const pictures = new Map<string, ImageData>();
  const paint = (picture: ImageData, pixel: number, colour: string) =>
    picture.data.set([...channelsOf(colour), 255], 4 * pixel);
  for (const { tile, column, row, rgb } of samples) {
    let picture = pictures.get(tile);
    if (!picture) {
      picture = new ImageData(TILE_PX, TILE_PX);
      for (let pixel = 0; pixel < TILE_PX * TILE_PX; pixel++) paint(picture, pixel, SENTINEL);
      pictures.set(tile, picture);
    }
    paint(picture, row * TILE_PX + column, rgb);
  }
  const encoded = [...pictures].map(async ([tile, picture]) => [tile, await encode(picture, { lossless: 1 })] as const);
  return new Map(await Promise.all(encoded));
}

/** The heights that the app reads at the samples. */
async function heightsIn(samples: readonly Sample[], tiles?: Map<string, ArrayBuffer>): Promise<unknown[]> {
  return Promise.all(
    samples.map(async ({ tile, column, row }) => {
      const heights = await readHeights((tiles?.get(tile) as ArrayBuffer).slice(0));
      return heights?.[row * TILE_PX + column];
    }),
  );
}

/** The time for one height with its tiles in memory: the median of three runs. */
export async function msForOneHeight(): Promise<number> {
  const tiles = new ElevationTiles({ tile: async () => ({ kind: 'not published' }) }, readHeights);
  const place = (i: number): Position => ({ lat: 46.55886 + (i % 100) * 1e-5, lon: 7.91016 + (i % 77) * 1e-5 });
  tiles.need(spotAt(place(0), 12)?.tiles ?? []);
  await new Promise((resolve) => setTimeout(resolve, 200));
  const heights = 10_000;
  const runs = [1, 2, 3].map(() => {
    const start = performance.now();
    for (let i = 0; i < heights; i++) {
      if (elevationAt(place(i), 12, (tile) => tiles.heights(tile)).kind !== 'known') throw new Error('A tile is missing');
    }
    return (performance.now() - start) / heights;
  });
  return runs.sort((a, b) => a - b)[1] as number;
}
