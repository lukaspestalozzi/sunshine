// The terrain as elevation tiles (openspec/STEPS.md 4.3, D6.2; steps 20, 21 and 22). Package 06.
//
// Terrain reaches the app only as elevation tiles, Terrarium-encoded, at every zoom it asks for:
//
// - Synthetic terrain (steps 20, 21) is a height function. A tile is drawn from it: each pixel
//   holds the height at the pixel's centre (TERR-1), rounded to the nearest 1/256 m, encoded as a
//   lossless 512 x 512 px WebP without alpha. A tile whose square, edges included, touches a
//   position without a height (a `no heights` part) is answered with HTTP 500, at every zoom.
//   A tile of one height everywhere is encoded once per height and reused for every key; every
//   other tile is cached by its content's hash under web/tests/.cache/terrain/.
// - Real terrain (step 22) is exactly the rows of spec/testdata/manifest.csv of the scenario's
//   sets: 200 with the file unchanged, 404 as 404. A request for any other elevation tile fails the
//   scenario (4.7), whatever answers it.
//
// The geometry is the harness's own (D3): great-circle distances and initial bearings on the
// sphere of EARTH-3, the pixel centres of TERR-1. No code of the app is used.

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import encodeWebp, { init as initWebpEncoder } from '@jsquash/webp/encode.js';
import type { Request, Route } from '@playwright/test';
import type { LatLon, TileKey } from '../../src/core/types.ts';
import { type Manifest, type ManifestRow, readManifest, readPinnedTile } from '../cases/pinned-source.ts';
import { EARTH_RADIUS_M, tileBounds } from './geo.ts';
import { ELEVATION_SERVER, angle as readAngle, height as readHeight } from './params.ts';
import { classify } from './requests.ts';
import type { Answer } from './servers.ts';
import { WEB } from './vocabulary.ts';
import type { World, WorldPart } from './world.ts';

/** TERR-1: the side of an elevation tile in px. */
export const TILE_PX = 512;
/** 4.1: the height of the default plain in metres. */
export const DEFAULT_PLAIN_M = 500;
/** Step 21: the ground is the height within 5 m of the anchor. */
export const GROUND_RADIUS_M = 5;
/** EARTH-3: the terrain refraction coefficient. */
export const REFRACTION_K = 0.13;
/** A band's distances north of the anchor: metres per degree of latitude on the sphere of EARTH-3. */
export const METRES_PER_DEGREE = (EARTH_RADIUS_M * Math.PI) / 180;
/** The heights that Terrarium encodes: R·256 + G + B/256 − 32768 m with bytes R, G, B. */
const TERRARIUM_MIN_M = -32768;
const TERRARIUM_MAX_M = 32768 - 1 / 256;
/** Where the made tiles are kept, by their content's hash (D6.2); not committed. */
export const TILE_CACHE = path.join(WEB, 'tests', '.cache', 'terrain');
/** Part of every cache key: a change of the encoding makes new files. */
const ENCODING = 'webp lossless 1 exact 1 v1';

const RAD = Math.PI / 180;

/** TERR-1 backwards: the colour that Terrarium gives a height, to 1/256 m. */
export function terrariumColour(height: number): { r: number; g: number; b: number } {
  const value = Math.round((height + 32768) * 256);
  if (!Number.isFinite(height) || value < 0 || value > 0xffffff)
    throw new Error(`${height} m is outside what Terrarium encodes`);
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

// --- synthetic terrain ----------------------------------------------------------------------------

/** Azimuths clockwise from `from` over `width` degrees, both ends included; a width of 360 is every direction. */
export interface Azimuths {
  readonly from: number;
  readonly width: number;
}

/** The height of a sector: absolute, above the anchor's ground, or seen from the ground at an angle. */
export type SectorHeight =
  | { readonly kind: 'absolute'; readonly m: number }
  | { readonly kind: 'above-ground'; readonly m: number }
  | { readonly kind: 'at-angle'; readonly deg: number };

/** A part of step 21 that is bounded by distances and azimuths from the anchor: from included, to excluded. */
export interface Sector {
  readonly fromM: number;
  readonly toM: number;
  readonly azimuths: Azimuths;
}

export interface HeightSector extends Sector {
  readonly height: SectorHeight;
}

/** A band: from and to as distances north of the anchor (from included, to excluded), at every longitude. */
export interface Band {
  readonly northFromM: number;
  readonly northToM: number;
  readonly heightM: number;
}

export interface SyntheticTerrain {
  readonly kind: 'synthetic';
  /** Null for a plain (step 20 and the default of 4.1): the plain's height everywhere. */
  readonly anchor: LatLon | null;
  readonly groundM: number;
  readonly plainM: number;
  /** In the order written: the first that holds a position gives its height. */
  readonly sectors: readonly HeightSector[];
  readonly bands: readonly Band[];
  /** The `no heights` parts. */
  readonly gaps: readonly Sector[];
}

export interface PinnedTerrain {
  readonly kind: 'pinned';
  readonly sets: readonly string[];
}

export type TerrainSpec = SyntheticTerrain | PinnedTerrain;

/** Step 20, and the default of 4.1. */
export function plainTerrain(heightM: number): SyntheticTerrain {
  checkHeight(heightM, `the plain at ${heightM} m`);
  return { kind: 'synthetic', anchor: null, groundM: heightM, plainM: heightM, sectors: [], bands: [], gaps: [] };
}

function checkHeight(m: number, what: string): void {
  if (!Number.isFinite(m) || m < TERRARIUM_MIN_M || m > TERRARIUM_MAX_M)
    throw new Error(`${what}: Terrarium encodes heights from -32768 m to below 32768 m (TERR-1)`);
}

/**
 * `{n}°–{n}°` clockwise, both included, or one azimuth `{n}°` (step 24). A range that holds every grid azimuth
 * of TERR-4 (such as `0°–359.75°`) is every direction: a writer cannot write more.
 */
export function readAzimuths(raw: string): Azimuths {
  const parts = raw.split('–');
  if (parts.length > 2 || parts.some((p) => p.trim() !== p || p === ''))
    throw new Error(`"${raw}" is no azimuth and no range of azimuths such as \`170°–190°\``);
  const [from, to] = parts.map((p) => readAngle(p)) as [number, number | undefined];
  for (const a of [from, to]) {
    if (a !== undefined && !(a >= 0 && a <= 360)) throw new Error(`"${raw}": an azimuth lies from 0° to 360°`);
  }
  if (to === undefined) return { from: from % 360, width: 0 };
  const width = (((to - from) % 360) + 360) % 360;
  return { from: from % 360, width: width >= 359.75 - 1e-9 || (from === 0 && to === 360) ? 360 : width };
}

/** Whether the bearing θ (degrees) is one of the azimuths. */
export function holdsAzimuth(az: Azimuths, theta: number): boolean {
  if (az.width >= 360) return true;
  return (((theta - az.from) % 360) + 360) % 360 <= az.width + 1e-9;
}

/**
 * Step 21's table (header row first) with its anchor. Columns `part`, `from`, `to`, `azimuths`, `height`;
 * rows `ground`, `plain`, `sector`, `band`, `no heights`. Throws on a table that is not of this form.
 */
export function parseTerrainTable(anchor: LatLon, table: readonly (readonly string[])[] | null): SyntheticTerrain {
  if (table === null || table.length < 1)
    throw new Error('step 21 takes a table with the columns part, from, to, azimuths, height');
  const header = table[0]!.map((cell) => cell.trim());
  const known = ['part', 'from', 'to', 'azimuths', 'height'];
  for (const name of header) {
    if (!known.includes(name))
      throw new Error(`step 21: the table has no column "${name}" (its columns: ${known.join(', ')})`);
  }
  if (!header.includes('part')) throw new Error('step 21: the table needs the column part');
  let ground: number | null = null;
  let plain: number | null = null;
  const sectors: HeightSector[] = [];
  const bands: Band[] = [];
  const gaps: Sector[] = [];
  const above: { readonly row: number; readonly m: number }[] = [];
  table.slice(1).forEach((cells, i) => {
    const where = `step 21, row ${i + 1}`;
    const cell = (name: string): string => {
      const at = header.indexOf(name);
      return at < 0 ? '' : (cells[at] ?? '').trim();
    };
    const need = (name: string): string => {
      const value = cell(name);
      if (value === '') throw new Error(`${where} (${cell('part')}): the column ${name} is empty`);
      return value;
    };
    const none = (...names: string[]): void => {
      for (const name of names) {
        if (cell(name) !== '') throw new Error(`${where} (${cell('part')}): a ${cell('part')} row has no ${name}`);
      }
    };
    const distances = (): { fromM: number; toM: number } => {
      const fromM = readHeight(need('from'));
      const toM = readHeight(need('to'));
      if (!(toM > fromM)) throw new Error(`${where}: from must lie below to`);
      return { fromM, toM };
    };
    const part = cell('part');
    if (part === 'ground' || part === 'plain') {
      none('from', 'to', 'azimuths');
      const m = readHeight(need('height'));
      checkHeight(m, where);
      if (part === 'ground') {
        if (ground !== null) throw new Error(`${where}: the table has one ground`);
        ground = m;
      } else {
        if (plain !== null) throw new Error(`${where}: the table has one plain`);
        plain = m;
      }
    } else if (part === 'sector') {
      const { fromM, toM } = distances();
      if (fromM < 0) throw new Error(`${where}: a sector's distances are not negative`);
      const written = need('height');
      let height: SectorHeight;
      const aboveGround = /^(.*) above the ground$/.exec(written);
      if (aboveGround) {
        height = { kind: 'above-ground', m: readHeight(aboveGround[1]!) };
        above.push({ row: i + 1, m: height.m });
      } else if (written.startsWith('at ')) {
        const deg = readAngle(written.slice(3));
        if (!(deg > -90 && deg < 90)) throw new Error(`${where}: an angle lies between -90° and 90°`);
        height = { kind: 'at-angle', deg };
      } else {
        height = { kind: 'absolute', m: readHeight(written) };
        checkHeight(height.m, where);
      }
      sectors.push({ fromM, toM, azimuths: readAzimuths(need('azimuths')), height });
    } else if (part === 'band') {
      none('azimuths');
      const { fromM, toM } = distances();
      const heightM = readHeight(need('height'));
      checkHeight(heightM, where);
      bands.push({ northFromM: fromM, northToM: toM, heightM });
    } else if (part === 'no heights') {
      none('height');
      const { fromM, toM } = distances();
      if (fromM < 0) throw new Error(`${where}: a part's distances are not negative`);
      gaps.push({ fromM, toM, azimuths: readAzimuths(need('azimuths')) });
    } else {
      throw new Error(`${where}: "${part}" is no part of step 21 (ground, plain, sector, band, no heights)`);
    }
  });
  const groundM = ground ?? DEFAULT_PLAIN_M;
  for (const a of above) checkHeight(groundM + a.m, `step 21, row ${a.row}`);
  return { kind: 'synthetic', anchor, groundM, plainM: plain ?? groundM, sectors, bands, gaps };
}

/** EARTH-3: the great-circle distance in metres and the initial bearing in degrees from a to b. */
export function distanceAndBearing(a: LatLon, b: LatLon): { readonly d: number; readonly theta: number } {
  const phi1 = a.lat * RAD;
  const phi2 = b.lat * RAD;
  const dLon = (b.lon - a.lon) * RAD;
  const h = Math.sin((phi2 - phi1) / 2) ** 2 + Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLon / 2) ** 2;
  const d = 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
  const y = Math.sin(dLon) * Math.cos(phi2);
  const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLon);
  return { d, theta: (((Math.atan2(y, x) / RAD) % 360) + 360) % 360 };
}

/** EARTH-3: the position at a distance along the great circle that leaves `from` at the bearing θ. */
export function destination(from: LatLon, theta: number, d: number): LatLon {
  const delta = d / EARTH_RADIUS_M;
  const phi1 = from.lat * RAD;
  const t = theta * RAD;
  const phi2 = Math.asin(Math.sin(phi1) * Math.cos(delta) + Math.cos(phi1) * Math.sin(delta) * Math.cos(t));
  const lambda =
    from.lon * RAD +
    Math.atan2(Math.sin(t) * Math.sin(delta) * Math.cos(phi1), Math.cos(delta) - Math.sin(phi1) * Math.sin(phi2));
  return { lat: phi2 / RAD, lon: ((((lambda / RAD + 180) % 360) + 360) % 360) - 180 };
}

/** The height that a sector gives at distance d. */
function sectorHeight(t: SyntheticTerrain, s: HeightSector, d: number): number {
  if (s.height.kind === 'absolute') return s.height.m;
  if (s.height.kind === 'above-ground') return t.groundM + s.height.m;
  // Seen from the anchor's ground at that elevation angle (step 21, TERR-4, EARTH-3).
  return t.groundM + d * Math.tan(s.height.deg * RAD) + (d * d * (1 - REFRACTION_K)) / (2 * EARTH_RADIUS_M);
}

const inSector = (s: Sector, d: number, theta: number): boolean =>
  d >= s.fromM && d < s.toM && holdsAzimuth(s.azimuths, theta);

/**
 * The height of the terrain at a position; NaN where it has none. Where several parts hold a position, the
 * first of these applies (step 21): no heights, the ground, the first sector that holds it, a band, the plain.
 */
export function heightAt(t: SyntheticTerrain, p: LatLon): number {
  if (t.anchor === null) return t.plainM;
  const { d, theta } = distanceAndBearing(t.anchor, p);
  for (const g of t.gaps) if (inSector(g, d, theta)) return Number.NaN;
  if (d < GROUND_RADIUS_M) return t.groundM;
  for (const s of t.sectors) if (inSector(s, d, theta)) return sectorHeight(t, s, d);
  const north = (p.lat - t.anchor.lat) * METRES_PER_DEGREE;
  for (const b of t.bands) if (north >= b.northFromM && north < b.northToM) return b.heightM;
  return t.plainM;
}

// --- which tiles a part touches -------------------------------------------------------------------

/** A tile's square in degrees, edges included. */
export interface Square {
  readonly south: number;
  readonly north: number;
  readonly west: number;
  readonly east: number;
}

export function squareOf(k: TileKey): Square {
  const { northWest, southEast } = tileBounds(k);
  return { south: southEast.lat, north: northWest.lat, west: northWest.lon, east: southEast.lon };
}

const inSquare = (q: Square, p: LatLon): boolean =>
  p.lat >= q.south && p.lat <= q.north && p.lon >= q.west && p.lon <= q.east;

/** How near a square must come to a part to count as touching it: the edges are included, and a square that
 *  the search cannot tell from touching within this many metres counts as touching. */
const TOUCH_M = 0.005;

/**
 * Whether a square, edges included, holds a position of a sector (its closure: the outer distance and both
 * azimuth limits included). A sector is connected, so the two meet exactly when an edge of the square meets the
 * sector or the sector lies inside the square. An edge is searched by halving: on a piece of it of half
 * length L around its middle m, the distance from the anchor lies within d(m) ± L and the bearing within
 * θ(m) ± L / (R sin((d(m) − L) / R)); a piece whose bounds miss the sector is dropped.
 */
export function squareTouches(anchor: LatLon, s: Sector, q: Square): boolean {
  // The sector inside the square: one of its positions is.
  const mid = s.azimuths.width >= 360 ? 0 : s.azimuths.from + s.azimuths.width / 2;
  if (inSquare(q, s.fromM === 0 ? anchor : destination(anchor, mid, s.fromM))) return true;
  const holds = (p: LatLon): { at: boolean; d: number; theta: number } => {
    const { d, theta } = distanceAndBearing(anchor, p);
    return { at: d >= s.fromM && d <= s.toM && holdsAzimuth(s.azimuths, theta), d, theta };
  };
  const azimuthMissed = (theta: number, spread: number): boolean => {
    if (s.azimuths.width >= 360 || spread >= 180) return false;
    // The bearings θ ± spread miss the azimuths when the circular distance from the sector's middle exceeds both
    // half widths.
    const centre = s.azimuths.from + s.azimuths.width / 2;
    const off = Math.abs(((((theta - centre) % 360) + 540) % 360) - 180);
    return off > s.azimuths.width / 2 + spread + 1e-9;
  };
  // An edge as a function of t in [0, 1], with its length in metres along the edge.
  const edges: { at(t: number): LatLon; length: number }[] = [
    {
      at: (t) => ({ lat: q.south + t * (q.north - q.south), lon: q.west }),
      length: (q.north - q.south) * RAD * EARTH_RADIUS_M,
    },
    {
      at: (t) => ({ lat: q.south + t * (q.north - q.south), lon: q.east }),
      length: (q.north - q.south) * RAD * EARTH_RADIUS_M,
    },
    {
      at: (t) => ({ lat: q.south, lon: q.west + t * (q.east - q.west) }),
      length: (q.east - q.west) * RAD * EARTH_RADIUS_M * Math.cos(q.south * RAD),
    },
    {
      at: (t) => ({ lat: q.north, lon: q.west + t * (q.east - q.west) }),
      length: (q.east - q.west) * RAD * EARTH_RADIUS_M * Math.cos(q.north * RAD),
    },
  ];
  const search = (edge: (typeof edges)[number], a: number, b: number, depth: number): boolean => {
    const half = ((b - a) / 2) * edge.length;
    const m = holds(edge.at((a + b) / 2));
    if (m.at) return true;
    if (m.d + half < s.fromM || m.d - half > s.toM) return false;
    // Along a path that keeps at least `near` from the anchor, the bearing turns by at most 1 / (R sin(near / R))
    // radians per metre.
    const near = m.d - half;
    const spread = near > 0 ? Math.min(180, half / (EARTH_RADIUS_M * Math.sin(near / EARTH_RADIUS_M)) / RAD) : 180;
    if (azimuthMissed(m.theta, spread)) return false;
    if (half <= TOUCH_M || depth > 60) return true;
    return search(edge, a, (a + b) / 2, depth + 1) || search(edge, (a + b) / 2, b, depth + 1);
  };
  return edges.some((edge) => search(edge, 0, 1, 0));
}

/** Whether a tile is unavailable as a whole: its square touches a `no heights` part (4.3). */
export function tileUnavailable(t: SyntheticTerrain, k: TileKey): boolean {
  if (t.anchor === null) return false;
  const q = squareOf(k);
  return t.gaps.some((g) => squareTouches(t.anchor as LatLon, g, q));
}

/** Whether every position of a tile lies in the plain, so that the tile is the plain's uniform tile. */
function onlyPlain(t: SyntheticTerrain, k: TileKey): boolean {
  if (t.anchor === null) return true;
  const anchor = t.anchor;
  const q = squareOf(k);
  if (squareTouches(anchor, { fromM: 0, toM: GROUND_RADIUS_M, azimuths: { from: 0, width: 360 } }, q)) return false;
  if (t.sectors.some((s) => squareTouches(anchor, s, q))) return false;
  return !t.bands.some((b) => {
    const south = anchor.lat + b.northFromM / METRES_PER_DEGREE;
    const north = anchor.lat + b.northToM / METRES_PER_DEGREE;
    return south <= q.north && north >= q.south;
  });
}

// --- drawing a tile -------------------------------------------------------------------------------

/**
 * The heights of a tile's pixels, row by row from the top left: each the height at the pixel's centre (TERR-1:
 * pixel centres lie at whole global pixel coordinates), rounded to the nearest 1/256 m.
 */
export function tileHeights(t: SyntheticTerrain, k: TileKey): Float64Array {
  const n = TILE_PX * 2 ** k.z;
  const out = new Float64Array(TILE_PX * TILE_PX);
  const lons = new Float64Array(TILE_PX);
  for (let i = 0; i < TILE_PX; i++) lons[i] = ((k.x * TILE_PX + i + 0.5) / n) * 360 - 180;
  for (let j = 0; j < TILE_PX; j++) {
    const lat = Math.atan(Math.sinh(Math.PI * (1 - (2 * (k.y * TILE_PX + j + 0.5)) / n))) / RAD;
    for (let i = 0; i < TILE_PX; i++) {
      const h = heightAt(t, { lat, lon: lons[i]! });
      if (Number.isNaN(h)) throw new Error(`the tile ${k.z}/${k.x}/${k.y} holds a pixel without a height`);
      out[j * TILE_PX + i] = Math.round(h * 256) / 256;
    }
  }
  return out;
}

/** The RGBA of Terrarium heights, opaque. */
export function terrariumRgba(heights: Float64Array): Uint8ClampedArray<ArrayBuffer> {
  const rgba = new Uint8ClampedArray(heights.length * 4);
  for (let i = 0; i < heights.length; i++) {
    const { r, g, b } = terrariumColour(heights[i]!);
    rgba[i * 4] = r;
    rgba[i * 4 + 1] = g;
    rgba[i * 4 + 2] = b;
    rgba[i * 4 + 3] = 255;
  }
  return rgba;
}

/** What making tiles cost in this process, for the package's measurements. */
export const tileStats = { drawn: 0, drawMs: 0, encoded: 0, encodeMs: 0, fromCache: 0 };

/** A lossless WebP of the RGBA, from the cache by the content's hash or encoded and put into the cache. */
export async function cachedWebp(rgba: Uint8ClampedArray<ArrayBuffer>, dir: string = TILE_CACHE): Promise<Buffer> {
  const hash = createHash('sha256').update(ENCODING).update(new Uint8Array(rgba.buffer)).digest('hex');
  const file = path.join(dir, `${hash}.webp`);
  if (existsSync(file)) {
    tileStats.fromCache++;
    return readFileSync(file);
  }
  const started = performance.now();
  const body = await losslessWebp(rgba, TILE_PX, TILE_PX);
  tileStats.encoded++;
  tileStats.encodeMs += performance.now() - started;
  mkdirSync(dir, { recursive: true });
  // Written under another name and renamed: a worker that reads it at the same time reads a whole file.
  const part = `${file}.${process.pid}.${Math.floor(started * 1000)}.part`;
  writeFileSync(part, body);
  renameSync(part, file);
  return body;
}

const WEBP = { 'Content-Type': 'image/webp' } as const;
const TEXT = { 'Content-Type': 'text/plain' } as const;

/** The answer of the elevation server for a tile of synthetic terrain (4.3). */
export async function syntheticTile(t: SyntheticTerrain, k: TileKey, cacheDir?: string): Promise<Answer> {
  if (tileUnavailable(t, k)) return { status: 500, headers: TEXT, body: 'the terrain has no heights here' };
  if (onlyPlain(t, k)) return { status: 200, headers: WEBP, body: await uniformTile(t.plainM) };
  const started = performance.now();
  const heights = tileHeights(t, k);
  tileStats.drawn++;
  tileStats.drawMs += performance.now() - started;
  const first = heights[0]!;
  if (heights.every((h) => h === first)) return { status: 200, headers: WEBP, body: await uniformTile(first) };
  return { status: 200, headers: WEBP, body: await cachedWebp(terrariumRgba(heights), cacheDir) };
}

// --- real terrain ---------------------------------------------------------------------------------

let manifest: Manifest | null = null;

function theManifest(): Manifest {
  manifest ??= readManifest();
  return manifest;
}

/** Step 22: the pinned sets, checked against the manifest. */
export function pinnedTerrain(sets: readonly string[], m: Manifest = theManifest()): PinnedTerrain {
  if (sets.length === 0) throw new Error('step 22 names at least one tile set');
  for (const s of sets) {
    if (!m.sets.has(s))
      throw new Error(
        `the tile set ${s} is not in spec/testdata/manifest.csv (its sets: ${[...m.sets].sort().join(', ')})`,
      );
  }
  return { kind: 'pinned', sets: [...new Set(sets)] };
}

/** The manifest's row of a tile when one of the sets holds it; null for any other tile. */
export function pinnedRow(p: PinnedTerrain, k: TileKey, m: Manifest = theManifest()): ManifestRow | null {
  const row = m.rows.get(`${k.z}/${k.x}/${k.y}`);
  return row?.sets.some((s) => p.sets.includes(s)) ? row : null;
}

/** The answer of the elevation server for a tile of real terrain (4.3); a tile outside the sets is answered
 *  with a failure, and the request itself fails the scenario (see the part's `route`). */
export function pinnedTile(p: PinnedTerrain, k: TileKey, m: Manifest = theManifest()): Answer {
  const row = pinnedRow(p, k, m);
  if (row === null) return { status: 500, headers: TEXT, body: 'the tile is in none of the pinned sets' };
  if (row.status === 404) return { status: 404, headers: TEXT, body: '' };
  return { status: 200, headers: WEBP, body: Buffer.from(readPinnedTile(row)) };
}

const describe = (t: TerrainSpec): string =>
  t.kind === 'pinned'
    ? `the pinned tile set${t.sets.length === 1 ? '' : 's'} ${t.sets.join(' and ')}`
    : t.anchor === null
      ? `a plain at ${t.plainM} m`
      : `the synthetic terrain around ${t.anchor.lat}, ${t.anchor.lon}`;

// --- the part of the world ------------------------------------------------------------------------

export interface Terrain extends WorldPart {
  /** What the elevation server answers for a tile by the scenario's terrain (4.3), before any rule of 6.2:
   *  HTTP 200 with the tile, 404 where the pinned sets record one, 500 where the terrain has no heights. */
  tile(key: TileKey): Promise<Answer>;
  /** The terrain as it stands. */
  readonly current: TerrainSpec;
  /** Steps 20, 21 and 22: the terrain from now on; it replaces the terrain given before, also while the app
   *  runs (4: a world step later in a scenario changes it at that moment). */
  set(terrain: TerrainSpec): void;
}

export function createTerrain(world: World): Terrain {
  let current: TerrainSpec = plainTerrain(DEFAULT_PLAIN_M);
  /** The answers of this terrain by tile, made once each. */
  let made = new Map<string, Promise<Answer>>();
  return {
    get current() {
      return current;
    },
    set(terrain) {
      current = terrain;
      made = new Map();
    },
    tile(key) {
      const id = `${key.z}/${key.x}/${key.y}`;
      const n = 2 ** key.z;
      if (
        ![key.z, key.x, key.y].every(Number.isInteger) ||
        key.z < 0 ||
        key.z > 24 ||
        key.x < 0 ||
        key.y < 0 ||
        key.x >= n ||
        key.y >= n
      )
        return Promise.resolve({ status: 400, headers: TEXT, body: `${id} is no tile` });
      const terrain = current;
      if (terrain.kind === 'pinned') return Promise.resolve(pinnedTile(terrain, key));
      let answer = made.get(id);
      if (answer === undefined) {
        answer = syntheticTile(terrain, key);
        made.set(id, answer);
      }
      return answer;
    },
    // 4.7: on real terrain, a request for an elevation tile outside the scenario's sets fails the scenario,
    // whatever answers it: a rule, the cache or the server.
    async route(_route: Route, request: Request) {
      if (current.kind !== 'pinned') return false;
      const what = classify(request.url());
      if (what?.server !== ELEVATION_SERVER || what.tile === null) return false;
      if (pinnedRow(current, what.tile.key) === null) {
        const { z, x, y } = what.tile.key;
        world.fail(
          `on real terrain the app requested the elevation tile ${z}/${x}/${y}, which ${describe(current)} do${current.sets.length === 1 ? 'es' : ''} not hold (4.3, 4.7)`,
        );
      }
      return false;
    },
  };
}
