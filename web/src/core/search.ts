// The search's query, results, merging, saved matches and distance text (FIND-4, FIND-5, NETW-7;
// D4.4). Pure: the request, the saved places and the page use these functions (packages 17, 24).

import { MAX_LATITUDE } from './earth.ts';
import type { LatLon } from './types.ts';

export interface Place {
  /** the map object: "<osm_type><osm_id>" (FIND-5 "once per map object") */
  readonly id: string;
  /** FIND-4 */
  readonly title: string;
  readonly line: string;
  readonly position: LatLon;
  /** FIND-7 */
  readonly extent: readonly [west: number, north: number, east: number, south: number] | null;
}

/** The address of Photon's search (SRC-1). */
const PHOTON_API = 'https://photon.komoot.io/api/';
/** NETW-7: a limit of 10 results. */
const LIMIT = 10;
/** D8 decision 5: two entries of the same name within 300 m are one (FIND-4: between 200 and 500 m). */
const MERGE_DISTANCE_M = 300;

/** NETW-7: the text trimmed, its white space collapsed to one space, in lower case (whatever the device's language). */
export function normaliseQuery(text: string): string {
  return text.trim().replace(/\s+/gu, ' ').toLowerCase();
}

/** NETW-7: rounded half up to 0.1 degree. */
export function searchBias(centre: LatLon): LatLon {
  return { lat: halfUpTenth(centre.lat), lon: halfUpTenth(centre.lon) };
}

/**
 * Half up, towards +∞ (NETW-7 says "half up", not the half away from zero of SPEC 0.2): -41.25 gives -41.2.
 * The tenths are taken from the decimal value as it is written, so that 46.65, which binary floating point
 * holds as a hair less, still counts as an exact half.
 */
function halfUpTenth(degrees: number): number {
  const tenths = Math.floor(Number((degrees * 10).toPrecision(12)) + 0.5) / 10;
  return tenths === 0 ? 0 : tenths;
}

/**
 * The whole address, NETW-7: `q` the text as given (normalise it first), `lat` and `lon` the bias with one
 * decimal, `limit` 10, and no language. The text is percent-encoded as UTF-8, a space as `%20`; never throws.
 */
export function searchUrl(query: string, bias: LatLon): string {
  // A lone surrogate has no UTF-8: it is sent as U+FFFD, as a browser's own encoder does.
  const text = query.replace(/\p{Cs}/gu, '\uFFFD');
  return `${PHOTON_API}?q=${encodeURIComponent(text)}&lat=${tenth(bias.lat)}&lon=${tenth(bias.lon)}&limit=${LIMIT}`;
}

function tenth(degrees: number): string {
  const rounded = halfUpTenth(degrees);
  return rounded.toFixed(1);
}

// --- the answer ----------------------------------------------------------------------------------

/** A text field of Photon's properties: absent, not a string or blank counts as missing (FIND-4). */
function field(properties: Record<string, unknown>, name: string): string | null {
  const value = properties[name];
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * FIND-4: drops, titles, second lines; never throws on a readable GeoJSON; throws on an unreadable one.
 *
 * Readable is a GeoJSON `FeatureCollection` (as an object, or as its JSON text) whose `features` is a list.
 * A feature without a point position is dropped, as are those that FIND-4 drops: without a name or a
 * street, or beyond the map's latitude limit (EARTH-2). The results keep Photon's order.
 */
export function placesOfAnswer(body: unknown): Place[] {
  const answer: unknown = typeof body === 'string' ? JSON.parse(body) : body;
  if (!isRecord(answer) || answer.type !== 'FeatureCollection' || !Array.isArray(answer.features))
    throw new Error('unreadable answer: no GeoJSON FeatureCollection');
  const places: Place[] = [];
  for (const feature of answer.features) {
    const place = placeOfFeature(feature);
    if (place !== null) places.push(place);
  }
  return places;
}

function placeOfFeature(feature: unknown): Place | null {
  if (!isRecord(feature) || !isRecord(feature.geometry)) return null;
  const properties = isRecord(feature.properties) ? feature.properties : {};
  const coordinates = feature.geometry.coordinates;
  if (!Array.isArray(coordinates) || coordinates.length < 2) return null;
  const [lon, lat] = coordinates;
  if (typeof lat !== 'number' || typeof lon !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (Math.abs(lat) > MAX_LATITUDE || Math.abs(lon) > 180) return null;

  const name = field(properties, 'name');
  const street = field(properties, 'street');
  const housenumber = field(properties, 'housenumber');
  if (name === null && street === null) return null;
  // A street without a name: its street and house number (a space between them), or the street alone.
  const title = name ?? (housenumber === null ? (street as string) : `${street} ${housenumber}`);

  return {
    id: idOf(properties, lat, lon, title),
    title,
    line: lineOf(properties, name, housenumber),
    position: { lat: lat + 0, lon: lon + 0 },
    extent: extentOf(properties.extent),
  };
}

/** FIND-5 "once per map object": `<osm_type><osm_id>`, e.g. `N31664302`. */
function idOf(properties: Record<string, unknown>, lat: number, lon: number, title: string): string {
  const type = properties.osm_type;
  const id = properties.osm_id;
  if (typeof type === 'string' && (typeof id === 'number' || typeof id === 'string') && `${id}` !== '')
    return `${type}${id}`;
  // A result that names no map object is its own: its position and title stand for it.
  return `?${lat},${lon},${title}`;
}

/**
 * FIND-4: `<kind> · <place>, <region>, <country code>`, missing parts left out. The kind: `address` for a
 * house number without a name; `street` for a street (Photon's `type` `street`, or a street alone without a
 * name); else `osm_value` with `_` as spaces, its `osm_key` when the value is `yes`. The place: the city,
 * else the county. The region: the state.
 */
function lineOf(properties: Record<string, unknown>, name: string | null, housenumber: string | null): string {
  let kind: string | null;
  if (name === null) kind = housenumber !== null ? 'address' : 'street';
  else if (field(properties, 'type') === 'street') kind = 'street';
  else {
    const value = field(properties, 'osm_value');
    const raw = value === 'yes' ? field(properties, 'osm_key') : (value ?? field(properties, 'osm_key'));
    kind = raw === null ? null : raw.replace(/_/gu, ' ');
  }
  const where = [
    field(properties, 'city') ?? field(properties, 'county'),
    field(properties, 'state'),
    field(properties, 'countrycode'),
  ].filter((part): part is string => part !== null);
  const rest = where.join(', ');
  if (kind === null) return rest;
  return rest === '' ? kind : `${kind} · ${rest}`;
}

/** Photon's `extent`: `[west, north, east, south]` in degrees, else none. */
function extentOf(extent: unknown): Place['extent'] {
  if (!Array.isArray(extent) || extent.length !== 4) return null;
  if (!extent.every((v) => typeof v === 'number' && Number.isFinite(v))) return null;
  const [west, north, east, south] = extent as [number, number, number, number];
  return [west, north, east, south];
}

// --- merging, matching, distances ----------------------------------------------------------------

/**
 * FIND-4, D8: two entries with the same title, ignoring case and accents, within 300 m are one; the first
 * is kept. Each entry is compared with the entries kept before it; the order is kept.
 */
export function mergeEntries(places: readonly Place[]): Place[] {
  const kept: { readonly place: Place; readonly name: string }[] = [];
  for (const place of places) {
    const name = fold(place.title).trim().replace(/\s+/gu, ' ');
    const same = kept.some(
      (k) => k.name === name && greatCircleMetres(k.place.position, place.position) <= MERGE_DISTANCE_M,
    );
    if (!same) kept.push({ place, name });
  }
  return kept.map((k) => k.place);
}

/**
 * FIND-5: every typed word starts a word of the title, in any order, ignoring case and accents. Typed words
 * stand between white space. A word of the title is what stands between white space, and also each run of
 * letters and digits in it (`Saint-Luc` has the words `saint-luc`, `saint` and `luc`), as the index `words`
 * of the saved places holds them. A text without a word matches nothing.
 */
export function matchesTyped(place: Place, typed: string): boolean {
  const typedWords = fold(typed)
    .split(/\s+/u)
    .filter((w) => w !== '');
  if (typedWords.length === 0) return false;
  const titleWords = wordsOf(place.title);
  return typedWords.every((w) => titleWords.some((t) => t.startsWith(w)));
}

function wordsOf(title: string): string[] {
  const words: string[] = [];
  for (const token of fold(title).split(/\s+/u)) {
    if (token === '') continue;
    words.push(token);
    for (const run of token.match(/[\p{L}\p{N}]+/gu) ?? []) words.push(run);
  }
  return words;
}

/**
 * Case and accents (FIND-4, FIND-5): lower case, whatever the device's language, without combining marks.
 * Letters that carry no accent stay (`ß`, `æ`, `ø`). The same folding as `fold` of `data/places-format.ts`,
 * which `core/` may not import.
 */
function fold(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .normalize('NFC');
}

/**
 * FIND-4: rounded half up; whole tens of metres while it rounds to less than 1000 m (`170 m`), one decimal
 * of a kilometre while it rounds to less than 10.0 km (`1.0 km`), else whole kilometres (`16 km`).
 */
export function distanceText(metres: number): string {
  const m = Math.max(0, metres);
  const tens = halfUp(m / 10);
  if (tens < 100) return `${tens * 10} m`;
  const tenthsKm = halfUp(m / 100);
  if (tenthsKm < 100) return `${(tenthsKm / 10).toFixed(1)} km`;
  return `${halfUp(m / 1000)} km`;
}

/** Half up, on the value as a decimal (see `halfUpTenth`). */
function halfUp(x: number): number {
  return Math.floor(Number(x.toPrecision(12)) + 0.5);
}

/** FIND-2: a request needs 3 or more characters. */
export const MIN_SEARCH_CHARS = 3;

/**
 * EARTH-6: the great-circle distance on the sphere of EARTH-3 (haversine, R = 6371 km), as
 * `distanceMetres` of `earth.ts` defines it. A private copy until package 14's `earth.ts` is merged; then
 * this module imports that function.
 */
function greatCircleMetres(a: LatLon, b: LatLon): number {
  const R = 6_371_000;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
