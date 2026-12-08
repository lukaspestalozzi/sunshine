// The case harness (TEST-4): `window.sunshineCase(caseData)` binds a case's input to the app's own
// modules and returns the result object that compare.ts reads (spec/cases/README.md section 3). It
// computes nothing itself; the only replacements are those TEST-4 allows: a synthetic terrain
// (B.6), a synthetic horizon profile or sun, synthetic tiles or pixels (README 3.6), and the
// device's time zone, which the runner sets to the case's zone.

import { distance, groundWidthM, heightBound, metresPerPt, tileKey } from '../../src/core/geo';
import { computeProfile, constantProfile, type HorizonProfile } from '../../src/core/horizon';
import { aboveHorizon, apparentElevation, sunEvents, sunPosition } from '../../src/core/sun';
import { horizonAt, stateAt, stateFor, sunPeriods } from '../../src/core/sunshine';
import { bilinearFractions, parseRgb, terrariumHeight, TILE_SIZE, tilesFor, type Terrain } from '../../src/core/terrain';
import { dayOf, parseDate, stepCount } from '../../src/core/time';
import { coordinateText, lv95Defined, lv95ToWgs84, parseCoordinates, wgs84ToLv95, type CoordinateFormat } from '../../src/core/coords';
import { altitude } from '../../src/engine/altitude';
import { Elevation } from '../../src/engine/elevation';
import { HorizonService } from '../../src/engine/horizon-service';
import { DirectProvider, TileClient, type TileProvider } from '../../src/engine/tile-client';
import { TileService, type TileAnswer } from '../../src/engine/tile-service';
import type { TileFetch, TileSource } from '../../src/platform/mapterhorn';
import { deviceZone } from '../../src/platform/zone';
import { cellAt, CODE_NO_GROUND, gridGeometry, northOf, pointOf, stateOfCode } from '../../src/core/overlay-grid';
import { computeGridPart, sunOfArea, type OverlaySun } from '../../src/core/overlay-sweep';
import { GRID, GRID_STEP } from '../../src/core/horizon';
import { latOfMercY, lonOfMercX } from '../../src/core/geo';
import { defaults, resolutionOf, type ShadeResolution } from '../../src/app/settings';
import { PortProvider } from '../../src/engine/tile-client';
import { syntheticTerrain } from './synthetic-terrain';
import { caseInstant } from './times';

type Json = Record<string, any>;
type Result = Record<string, any>;

let services: { elevation: Elevation; horizons: HorizonService } | null = null;
function app() {
  if (!services) {
    const elevation = new Elevation();
    services = { elevation, horizons: new HorizonService(elevation) };
  }
  return services;
}

/** The selected day of the case's date in the device's zone (DOM-15, DOM-17). */
function selectedDay(input: Json, errors: string[]) {
  const zone = deviceZone();
  if (input.zone !== undefined && input.zone !== zone) errors.push(`device zone ${zone} is not the case's ${input.zone}`);
  return { day: dayOf(parseDate(input.date), zone), zone };
}

/** The horizon profile of the case's position: synthetic terrain in the page, else the app's horizon worker. */
async function profileOf(input: Json, errors: string[]): Promise<{ profile: HorizonProfile | null }> {
  if (input.terrain) {
    const t = syntheticTerrain(input.lat, input.lon, input.terrain, errors);
    return { profile: await computeProfile(t, input.lat, input.lon) };
  }
  const r = await app().horizons.compute(input.lat, input.lon);
  return { profile: r.profile };
}

function horizonFields(p: HorizonProfile | null, az: number): Result {
  if (!p) return { angle_deg: null, complete: null, lower_deg: null, upper_deg: null };
  const h = horizonAt(p, az);
  return { angle_deg: h.angle, complete: h.complete, lower_deg: h.angle, upper_deg: h.upper };
}

/** A tile source of synthetic pixels (README 3.6 `samples`): the named tiles with these pixels, the sentinel elsewhere. */
function samplesSource(samples: { tile: string; column: number; row: number; rgb: string }[], errors: string[]): TileSource {
  const SENTINEL = parseRgb('#BC1780');
  return {
    async fetch(key: string): Promise<TileFetch> {
      const mine = samples.filter((s) => s.tile === key);
      if (!mine.length) {
        errors.push(`the app asked for tile ${key}, which the case does not supply`);
        return { status: 'failed', reason: 'not supplied' };
      }
      const rgba = new Uint8ClampedArray(TILE_SIZE * TILE_SIZE * 4);
      for (let i = 0; i < TILE_SIZE * TILE_SIZE; i++) rgba.set([...SENTINEL, 255], i * 4);
      for (const s of mine) rgba.set([...parseRgb(s.rgb), 255], (s.row * TILE_SIZE + s.column) * 4);
      return { status: 'ok', rgba, width: TILE_SIZE, height: TILE_SIZE };
    },
  };
}

/** A provider of one synthetic tile 0/0/0 of S × S heights (README 3.6 `tile_size_px`). */
function syntheticTileProvider(rows: number[][], errors: string[]): TileProvider {
  return {
    async request(keys: string[]): Promise<TileAnswer[]> {
      return keys.map((key) => {
        if (key !== tileKey(0, 0, 0)) errors.push(`the app asked for tile ${key}`);
        return { key, heights: key === '0/0/0' ? Float32Array.from(rows.flat()) : null, reads: [] };
      });
    },
  };
}

/** A provider that answers every request with a tile of 0 m and records the keys (README 3.6, `dem = []`). */
function zeroProvider(asked: string[]): TileProvider {
  return {
    async request(keys: string[]): Promise<TileAnswer[]> {
      asked.push(...keys);
      return keys.map((key) => ({ key, heights: new Float32Array(TILE_SIZE * TILE_SIZE), reads: [] }));
    },
  };
}

async function elevationCase(input: Json, dem: string[], errors: string[]): Promise<Result> {
  const zoom: number = input.zoom;
  const points: [number, number][] = input.points ?? [[input.lat, input.lon]];
  let terrain: Terrain & { pixel?: (key: string, col: number, row: number) => number | null };
  let mode: 'tiles-only' | 'data';
  if (input.tile_heights_m) {
    terrain = new TileClient(syntheticTileProvider(input.tile_heights_m, errors), { size: input.tile_size_px });
    mode = 'data';
  } else if (input.samples) {
    terrain = new TileClient(new DirectProvider(new TileService(samplesSource(input.samples, errors))));
    mode = 'data';
  } else if (dem.length) {
    terrain = app().elevation.client;
    mode = 'data';
  } else {
    terrain = new TileClient(zeroProvider([]));
    mode = 'tiles-only';
  }
  const size: number = input.tile_size_px ?? TILE_SIZE;
  const out: Result[] = [];
  for (const [lat, lon] of points) {
    const r: Result = { tiles: tilesFor(zoom, lat, lon, size) };
    const h = await altitude(terrain, lat, lon, undefined, zoom);
    r.known = h !== null;
    if (mode === 'data') r.elevation_m = h;
    const f = bilinearFractions(zoom, lat, lon, size);
    r.fraction_east = f.east;
    r.fraction_south = f.south;
    out.push(r);
  }
  const result: Result = input.points ? { points: out } : { ...out[0] };
  if (input.samples && terrain instanceof TileClient) {
    result.sample_heights_m = input.samples.map((s: Json) => terrain.pixel!(s.tile, s.column, s.row));
  }
  return result;
}

/**
 * The `Sun & shade` overlay of one instant (README 3.10): the app's grid and sweep (core/overlay-*)
 * on the case's terrain (synthetic, or the pinned tiles through the app's tile service) with the
 * case's sun (synthetic, or the sun of the area's centre at the case's instant, SHADE-2). Every
 * cell with its sample point; `point_state` from the app's point tracer (core/horizon.ts) at the
 * two grid azimuths around the sun's azimuth (REF-65), only when the case asks for agreement;
 * `tile_reads`: every tile the overlay's computation read, from the tile client's read records.
 */
async function overlayCase(c: Json, input: Json, dem: string[], errors: string[]): Promise<Result> {
  const view = { lat: input.lat, lon: input.lon, zoom: input.zoom, width: input.width_pt, height: input.height_pt };
  const resolution = resolutionOf({ ...defaults(), shadeResolution: input.resolution as ShadeResolution });
  let sun: OverlaySun;
  if (input.sun_azimuth_deg !== undefined) sun = { azimuth: input.sun_azimuth_deg, upperEdge: input.upper_edge_deg };
  else {
    selectedDay(input, errors);
    sun = sunOfArea(input.lat, input.lon, caseInstant(input.time, input.date, input.zone));
  }
  let terrain: Terrain;
  let pointTerrain: Terrain;
  let reads: { key: string }[] = [];
  let pointClient: TileClient | null = null;
  if (input.terrain) {
    terrain = syntheticTerrain(input.lat, input.lon, input.terrain, errors);
    pointTerrain = terrain;
  } else {
    if (!dem.length) errors.push('an overlay case needs a terrain or tile sets');
    const client = new TileClient(new PortProvider(app().elevation.connect()), { maxTiles: 1024 });
    reads = client.beginComputation();
    terrain = client;
    pointClient = new TileClient(new PortProvider(app().elevation.connect()), { maxTiles: 1024 });
    pointTerrain = pointClient;
  }
  const g = gridGeometry(view, resolution.cell, sun.azimuth);
  const part = await computeGridPart(terrain, g, sun);
  if (part.unplanned) errors.push(`${part.unplanned} samples read tiles the plan missed`);
  const tileReads = reads.map((x) => x.key);
  const wantPoints = c.expected && 'min_point_agreement_percent' in c.expected;
  const i0 = Math.floor(sun.azimuth / GRID_STEP) % GRID;
  const indices = [i0, (i0 + 1) % GRID];
  const pt = new Float64Array(3);
  const cells: Result[] = [];
  for (let li = 0; li < g.nLines; li++) {
    for (let i = 0; i < g.count[li]; i++) {
      pointOf(g, (g.kMin + li) * g.cs, (g.j0[li] + i) * g.cs, pt);
      const lat = latOfMercY(pt[1]);
      const lon = lonOfMercX(pt[0]);
      const code = part.codes[g.offset[li] + i];
      const cell: Result = { state: stateOfCode(code), known: code !== CODE_NO_GROUND, n_m: northOf(view, lat) };
      if (wantPoints) {
        pointClient?.beginComputation();
        const p = await computeProfile(pointTerrain, lat, lon, { indices });
        cell.point_state = stateFor(p, sun.azimuth, sun.upperEdge);
      }
      cells.push(cell);
    }
  }
  const centre = cellAt(g, 0, 0);
  return {
    centre_cells: centre < 0 ? [] : [stateOfCode(part.codes[centre])],
    cells,
    cell_side_m: g.cellM,
    cell_side_pt: resolution.cell,
    tile_reads: tileReads,
  };
}

async function run(c: Json): Promise<Result> {
  const errors: string[] = [];
  const input: Json = c.input ?? {};
  const dem: string[] = c.dem ?? [];
  const at = (t: string) => caseInstant(t, input.date, input.zone);
  let r: Result;
  switch (c.kind) {
    case 'sun-position': {
      const instant = at(input.time);
      const p = sunPosition(input.lat, input.lon, instant);
      const app = apparentElevation(p.elevation);
      r = {
        azimuth_deg: p.azimuth,
        elevation_deg: app,
        geometric_elevation_deg: p.elevation,
        refraction_deg: app - p.elevation,
        elevation_below_zero: app < 0,
        above_horizon: aboveHorizon(p.elevation),
      };
      break;
    }
    case 'sun-events': {
      const { day } = selectedDay(input, errors);
      const e = sunEvents(input.lat, input.lon, day);
      r = {
        civil_dawn: e.civilDawn,
        sunrise: e.sunrise,
        sunset: e.sunset,
        civil_dusk: e.civilDusk,
        day_length_minutes: e.dayLengthMs / 60_000,
        whole_day: e.wholeDay,
      };
      break;
    }
    case 'day-steps': {
      const { day } = selectedDay(input, errors);
      r = {
        day_length_hours: (day.end - day.start) / 3_600_000,
        step_counts: (input.step_minutes as number[]).map((s) => stepCount(day, s)),
      };
      break;
    }
    case 'sun-periods': {
      const { day } = selectedDay(input, errors);
      const profile =
        input.horizon_deg !== undefined
          ? constantProfile(input.lat, input.lon, input.horizon_deg)
          : (await profileOf(input, errors)).profile;
      const p = sunPeriods(profile, input.lat, input.lon, day);
      r = { known: p.known, periods: p.periods };
      break;
    }
    case 'terrarium-decode':
      r = { heights_m: (input.rgb as string[]).map((c) => terrariumHeight(...parseRgb(c))) };
      break;
    case 'elevation':
      r = await elevationCase(input, dem, errors);
      break;
    case 'horizon': {
      const { profile } = await profileOf(input, errors);
      r = { eye_m: profile ? profile.eye : null };
      if (Array.isArray(input.azimuth_deg)) r.azimuths = (input.azimuth_deg as number[]).map((a) => horizonFields(profile, a));
      else if (input.azimuth_deg !== undefined) Object.assign(r, horizonFields(profile, input.azimuth_deg));
      break;
    }
    case 'height-bound': {
      const pts: [number, number][] = input.points ?? [[input.lat, input.lon]];
      const out = pts.map(([la, lo]) => ({ height_bound_m: heightBound(la, lo) }));
      r = input.points ? { points: out } : out[0];
      break;
    }
    case 'point-state': {
      const { profile } = await profileOf(input, errors);
      if (input.upper_edge_deg !== undefined) {
        r = { states: (input.upper_edge_deg as number[]).map((e) => stateFor(profile, input.sun_azimuth_deg, e)) };
      } else {
        selectedDay(input, errors);
        r = { states: (input.times as string[]).map((t) => stateAt(profile, input.lat, input.lon, at(t))) };
      }
      break;
    }
    case 'overlay':
      r = await overlayCase(c, input, dem, errors);
      break;
    case 'map-scale':
      r = {
        m_per_pt: metresPerPt(input.lat, input.zoom),
        width_km: groundWidthM(input.lat, input.zoom, input.width_pt) / 1000,
      };
      break;
    case 'wgs84-to-lv95': {
      const dms = (v: number[]) => v[0] + v[1] / 60 + v[2] / 3600;
      const pts: [number, number][] =
        input.points ?? [[input.lat ?? dms(input.lat_dms), input.lon ?? dms(input.lon_dms)]];
      const out = pts.map(([la, lo]) => {
        const { e, n } = wgs84ToLv95(la, lo);
        return { e_m: e, n_m: n, defined: lv95Defined(la, lo) };
      });
      r = input.points ? { points: out } : out[0];
      break;
    }
    case 'lv95-to-wgs84':
      r = lv95ToWgs84(input.e_m, input.n_m);
      break;
    case 'coordinate-text':
      r = { text: coordinateText(input.lat, input.lon, input.format as CoordinateFormat) };
      break;
    case 'coordinate-search':
      r = {
        positions: (input.texts as string[]).map((t) => {
          const p = parseCoordinates(t);
          return p ? [p.lat, p.lon] : null;
        }),
      };
      break;
    case 'distance':
      r = { distances_m: (input.to as [number, number][]).map(([la, lo]) => distance(input.from[0], input.from[1], la, lo)) };
      break;
    default:
      return { harness_errors: [`unknown kind ${c.kind}`] };
  }
  if (errors.length) r.harness_errors = errors;
  return r;
}

(window as any).sunshineCase = async (c: Json): Promise<Result> => {
  try {
    return await run(c);
  } catch (e) {
    return { harness_errors: [`exception: ${e instanceof Error ? e.stack ?? e.message : String(e)}`] };
  }
};
