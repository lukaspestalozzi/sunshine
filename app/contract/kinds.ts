import encode from '@jsquash/webp/encode';
import { effect, signal } from '@preact/signals';
import { type CoordinateFormat, formatPosition, fromSwissGrid, positionIn, toSwissGrid } from '../src/core/coordinates';
import { DIRECTIONS, heightBound, HorizonSearch, horizonAt, sunDirections } from '../src/core/horizon';
import { distance, metresPerPt, type Position } from '../src/core/map';
import { apparentElevation, HORIZON_DEGREES, sunAt, sunEvents } from '../src/core/sun';
import { type Skyline, sunPeriods, sunshine, sunshineAt } from '../src/core/sunshine';
import { heightOfColour, spotAt, TILE_PX } from '../src/core/terrain';
import { dayOf, stepCount } from '../src/core/time';
import type { Tiles } from '../src/platform/port';
import { ElevationTiles, elevationAt, slopeAt } from '../src/state/elevation';
import { HorizonFinder } from '../src/state/horizon';
import { ElevationRequests, keyOf } from '../src/state/requests';
import type { Result } from '../src/state/result';
import { startReadingHeights } from '../src/work/heights';
import { type OverlayInput, overlayAt, syntheticOverlay } from './overlay';
import { SyntheticTerrain, type TerrainInput } from './terrain';
import { dateOf, instantOf } from './times';

export interface Case {
  readonly input: Record<string, unknown>;
  /** The sets of pinned tiles that the case may read. */
  readonly dem: readonly string[];
  /** Answers with those tiles, and fails the case for every other one. */
  readonly port: Tiles;
  /** Only so that nothing slow is computed that the case doesn't ask for. */
  readonly expected: Fields;
}

export type Fields = Record<string, unknown>;

interface DayInput extends Position {
  readonly date: string;
  readonly zone: string;
}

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
    return listed(all);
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

  'lv95-to-wgs84': async ({ input }) => {
    const { e_m, n_m } = only<{ e_m: number; n_m: number }>(input, 'e_m', 'n_m');
    return { ...fromSwissGrid(e_m, n_m) };
  },

  'coordinate-search': async ({ input }) => {
    const { texts } = only<{ texts: string[] }>(input, 'texts');
    return {
      positions: texts.map((text) => {
        const position = positionIn(text);
        if (!position) throw new Error(`Searched as a name: ${text}`);
        return [position.lat, position.lon];
      }),
    };
  },

  distance: async ({ input }) => {
    const { from, to } = only<{ from: [number, number]; to: [number, number][] }>(input, 'from', 'to');
    const position = ([lat, lon]: [number, number]) => ({ lat, lon });
    return { distances_m: to.map((one) => distance(position(from), position(one))) };
  },

  'coordinate-text': async ({ input }) => {
    const { lat, lon, format } = only<Position & { format: CoordinateFormat }>(input, 'lat', 'lon', 'format');
    return { text: formatPosition({ lat, lon }, format) };
  },

  'sun-position': async ({ input }) => {
    const { date, time, zone, ...position } = only<DayInput & { time: string }>(input, 'lat', 'lon', 'date', 'time', 'zone');
    const { azimuth, elevation } = sunAt(instantOf(time, date, zone), position);
    const apparent = apparentElevation(elevation);
    return {
      azimuth_deg: azimuth,
      elevation_deg: apparent,
      geometric_elevation_deg: elevation,
      refraction_deg: apparent - elevation,
      elevation_below_zero: apparent < 0,
      above_horizon: elevation >= HORIZON_DEGREES,
    };
  },

  'sun-events': async ({ input }) => {
    const { date, zone, ...position } = only<DayInput>(input, 'lat', 'lon', 'date', 'zone');
    const { civilDawn, sunrise, sunset, civilDusk, dayLength, wholeDay } = sunEvents(dayOf(dateOf(date), zone), position);
    const events = { civil_dawn: civilDawn, sunrise, sunset, civil_dusk: civilDusk };
    const present = Object.entries(events).filter((event): event is [string, number] => event[1] !== null);
    return {
      ...events,
      day_length_minutes: dayLength / 60_000,
      whole_day: wholeDay ?? 'neither',
      order: present.sort(([, a], [, b]) => a - b).map(([name]) => name),
    };
  },

  'day-steps': async ({ input }) => {
    const { date, zone, step_minutes } = only<{ date: string; zone: string; step_minutes: number[] }>(
      input, 'date', 'zone', 'step_minutes',
    );
    const day = dayOf(dateOf(date), zone);
    return {
      day_length_hours: (day.end - day.start) / 3_600_000,
      step_counts: step_minutes.map((minutes) => stepCount(day, minutes * 60_000)),
    };
  },

  'sun-periods': async ({ input, port }) => {
    const { date, zone, horizon_deg, ...position } = only<DayInput & { horizon_deg?: number }>(
      input, 'lat', 'lon', 'date', 'zone', 'horizon_deg',
    );
    const skyline = horizon_deg === undefined ? await skylineOf(position, port) : level(horizon_deg);
    const periods = sunPeriods(dayOf(dateOf(date), zone), position, skyline);
    return { periods, min_period_count: periods === 'unknown' ? periods : periods.length };
  },

  horizon: async ({ input }) => {
    const { azimuth_deg, terrain, ...position } = only<Position & { azimuth_deg?: number | number[]; terrain: TerrainInput }>(
      input, 'lat', 'lon', 'azimuth_deg', 'terrain',
    );
    const skyline = syntheticSkyline(position, terrain, [azimuth_deg ?? 0].flat());
    if (skyline === 'no horizon') throw new Error('There is no horizon');
    const at = (azimuth: number) => {
      const { lower, upper } = horizonAt(skyline, azimuth);
      return { angle_deg: lower, complete: upper <= lower, lower_deg: lower, upper_deg: upper };
    };
    if (azimuth_deg === undefined) return { eye_m: skyline.eye };
    if (!Array.isArray(azimuth_deg)) return { eye_m: skyline.eye, ...at(azimuth_deg) };
    return { eye_m: skyline.eye, ...listed(azimuth_deg.map(at)) };
  },

  'height-bound': async ({ input }) => {
    const { lat, lon, points } = only<{ lat: number; lon: number; points?: [number, number][] }>(input, 'lat', 'lon', 'points');
    if (!points) return { height_bound_m: heightBound({ lat, lon }) };
    return { height_bound_m: points.map(([pointLat, pointLon]) => heightBound({ lat: pointLat, lon: pointLon })) };
  },

  'point-state': async ({ input, port }) => {
    const { terrain, date, times, zone, sun_azimuth_deg, upper_edge_deg, ...position } = only<
      DayInput & { times?: string[]; terrain?: TerrainInput; sun_azimuth_deg: number; upper_edge_deg: number[] }
    >(input, 'lat', 'lon', 'terrain', 'date', 'times', 'zone', 'sun_azimuth_deg', 'upper_edge_deg');
    const skyline = terrain ? syntheticSkyline(position, terrain, [sun_azimuth_deg]) : await skylineOf(position, port);
    if (!times) return { states: upper_edge_deg.map((edge) => sunshine(sun_azimuth_deg, edge, skyline)) };
    return { states: times.map((time) => sunshineAt(instantOf(time, date, zone), position, skyline)) };
  },

  overlay: async ({ input, port, expected }) => {
    const { terrain, date, time, zone, sun_azimuth_deg, upper_edge_deg, ...view } = only<
      OverlayInput & DayInput & { time: string; terrain?: TerrainInput; sun_azimuth_deg: number; upper_edge_deg: number }
    >(
      input, 'lat', 'lon', 'zoom', 'width_pt', 'height_pt', 'resolution', 'terrain', 'date', 'time', 'zone', 'sun_azimuth_deg',
      'upper_edge_deg',
    );
    if (terrain) {
      const sun = { azimuth: sun_azimuth_deg, edge: upper_edge_deg };
      return syntheticOverlay(view, sun, terrain, 'all_cells' in expected || 'regions' in expected);
    }
    let isRead = false;
    const requests = requestsTo({
      tile: (...tile) => {
        isRead = true;
        return port.tile(...tile);
      },
    });
    const isChecked = 'min_point_agreement_percent' in expected;
    const fields = await overlayAt(view, instantOf(time, date, zone), requests, isChecked);
    return { ...fields, shade5_tiles_only: !isRead };
  },

  'slope-map': async ({ input, port }) => {
    const { tile, points_per_side: side } = only<{ tile: string; points_per_side: number }>(input, 'tile', 'points_per_side');
    const [z, x, y] = tile.split('/').map(Number) as [number, number, number];
    const tiles = new ElevationTiles(requestsTo(port), readHeights);
    tiles.need([{ z, x, y }]);
    await settled(() => tiles.heights({ z, x, y }));
    const slopeOf = (row: number, column: number) => {
      const [down, right] = [row, column].map((at) => (16 * at + 8.5) / (16 * side)) as [number, number];
      const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + down)) / 2 ** z))) * 180) / Math.PI;
      const lon = ((x + right) / 2 ** z) * 360 - 180;
      return slopeAt({ lat, lon }, (one) => tiles.heights(one));
    };
    const rows: string[] = [];
    for (let row = 0; row < side; row++) {
      let digits = '';
      for (let column = 0; column < side; column += 4) {
        let digit = 0;
        for (let point = 0; point < 4; point++) {
          const slope = slopeOf(row, column + point);
          if (slope.kind !== 'known') throw new Error(`The slope is ${slope.kind}`);
          digit = 2 * digit + (slope.value.steepness >= 30 ? 1 : 0);
        }
        digits += digit.toString(16);
      }
      rows.push(digits);
    }
    return { over_30_deg: rows };
  },
};

/** A list for each field, from a list of fields. */
const listed = (all: readonly Fields[]): Fields =>
  Object.fromEntries(Object.keys(all[0] as Fields).map((name) => [name, all.map((fields) => fields[name])]));

/**
 * The app finds all its horizons in one worker. Here each has its own, because a case may read its own tiles only, and it
 * ends with the case: a phone has no memory for the tiles of them all.
 */
const horizonWorkers = new Set<Worker>();
window.Worker = class extends Worker {
  constructor(url: string | URL, options?: WorkerOptions) {
    super(url, options);
    if (`${url}`.includes('horizon-worker')) horizonWorkers.add(this);
  }
};

/** The horizon from the case's pinned tiles, on the same way as in the app. They are all there, so that it is known on the map. */
const skylineOf = (position: Position, port: Tiles) =>
  new Promise<Skyline>((resolve, reject) => {
    const requests = requestsTo(port);
    const [start, spoilt] = [performance.now(), [] as string[]];
    requests.forget = (tile) => spoilt.push(keyOf(tile));
    const finder = new HorizonFinder(requests, (_, horizon) => {
      if (horizon.kind === 'known') resolve(horizon.value);
      else if (horizon.kind === 'unknown' && horizon.reason === 'beyond the map') resolve('no horizon');
      else {
        const [ms, counts] = [Math.round(performance.now() - start), JSON.stringify(finder.counts.value)];
        reject(new Error(`No horizon after ${ms} ms, tiles ${counts}, spoilt [${spoilt}]`));
      }
    });
    finder.find(position);
  }).finally(() => {
    for (const worker of horizonWorkers) worker.terminate();
    horizonWorkers.clear();
  });

/** The horizon at these azimuths. Synthetic terrain is slow, so the other directions are left out. */
function syntheticSkyline(position: Position, terrain: TerrainInput, azimuths: readonly number[]): Skyline {
  const isNeighbour = (direction: number) =>
    azimuths.some((azimuth) => Math.abs((((direction * 360) / DIRECTIONS - azimuth + 540) % 360) - 180) < 360 / DIRECTIONS);
  const directions = sunDirections(position.lat).filter(isNeighbour);
  const skyline = new HorizonSearch(position, new SyntheticTerrain(position, terrain), directions).advance();
  if (!skyline) throw new Error('All of the terrain is there, but the horizon is not');
  return skyline;
}

/** A horizon that stands at the same angle in every direction. */
const level = (degrees: number): Skyline => {
  const angles = new Float32Array(DIRECTIONS).fill(degrees);
  return { lower: angles, upper: angles, eye: 0 };
};

const requestsTo = ({ tile }: Tiles) => new ElevationRequests({ tile, isOnline: signal(true) });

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

/** A value once it is no longer loading. */
const settled = <T>(read: () => Result<T>) =>
  new Promise<Result<T>>((resolve) => {
    effect(() => {
      const now = read();
      if (now.kind !== 'loading') resolve(now);
    });
  });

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
    requestsTo({
      tile: async (from, z, x, y, signal) => {
        const key = `${z}/${x}/${y}`;
        asked.push(key);
        if (pinned) return pinned.tile(from, z, x, y, signal);
        // Without any data, the case is about the tiles that are asked for: they are 0 m everywhere.
        if (!sampled) return { kind: 'not published' };
        const data = sampled.get(key);
        return data ? { kind: 'tile', from: 'network', data: data.slice(0) } : { kind: 'unavailable' };
      },
    }),
    readHeights,
  );
  tiles.need(spot?.tiles ?? []);
  const result = await settled(() => elevationAt(position, zoom, (tile) => tiles.heights(tile)));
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
  const tiles = new ElevationTiles(requestsTo({ tile: async () => ({ kind: 'not published' }) }), readHeights);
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
