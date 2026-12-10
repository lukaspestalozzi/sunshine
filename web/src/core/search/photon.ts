/**
 * Photon, komoot's public geocoder (Appendix A, NET-3): the request of SRCH-8 and the reading of
 * its answer by SRCH-11.
 */
import { MERCATOR_LAT_LIMIT } from '../geo';
import { formatFixed } from '../text/numbers';

export const PHOTON_API = 'https://photon.komoot.io/api/';

/** SRCH-8: at most 10 results. */
export const PHOTON_LIMIT = 10;

/**
 * A place of an answer with what the search shows of it (SRCH-11): empty or blank values are
 * left out. `key` is `osm_type` and `osm_id`, e.g. `N31664302`.
 */
export interface Place {
  readonly key: string;
  readonly name?: string;
  readonly street?: string;
  readonly housenumber?: string;
  readonly osmKey?: string;
  readonly osmValue?: string;
  readonly type?: string;
  readonly city?: string;
  readonly county?: string;
  readonly state?: string;
  readonly countrycode?: string;
  readonly lat: number;
  readonly lon: number;
  /** Photon's extent: west, north, east, south, degrees. */
  readonly extent?: readonly [number, number, number, number];
}

/** SRCH-8: the crosshair rounded half up to one decimal, as sent and as answers are saved. */
export interface RoundedCrosshair {
  readonly lat: number;
  readonly lon: number;
  /** As written in the request, e.g. `46.7`, `-32.7`, `0.0`. */
  readonly latText: string;
  readonly lonText: string;
}

export function roundedCrosshair(lat: number, lon: number): RoundedCrosshair {
  const latText = formatFixed(lat, 1, 'half up');
  const lonText = formatFixed(lon, 1, 'half up');
  return { lat: Number(latText), lon: Number(lonText), latText, lonText };
}

/**
 * SRCH-8: `https://photon.komoot.io/api/?q=<text>&lat=<lat>&lon=<lon>&limit=10`, the normalized
 * text percent-encoded as UTF-8 with a space as `%20`, and nothing else.
 */
export function photonUrl(normalizedText: string, at: RoundedCrosshair): string {
  return `${PHOTON_API}?q=${encodeURIComponent(normalizedText)}&lat=${at.latText}&lon=${at.lonText}&limit=${PHOTON_LIMIT}`;
}

/** SRCH-11: a value that is missing, not a string, empty or blank counts as missing. */
function present(value: unknown): string | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return typeof value === 'string' && value.trim() !== '' ? value : undefined;
}

function finite(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function extentOf(value: unknown): Place['extent'] {
  if (!Array.isArray(value) || value.length !== 4) return undefined;
  const [w, n, e, s] = value.map(finite);
  if (w === undefined || n === undefined || e === undefined || s === undefined) return undefined;
  return [w, n, e, s];
}

/** One result of an answer, or undefined when SRCH-11 leaves it out. */
export function placeOfFeature(feature: unknown): Place | undefined {
  if (typeof feature !== 'object' || feature === null) return undefined;
  const { geometry, properties } = feature as { geometry?: unknown; properties?: unknown };
  if (typeof properties !== 'object' || properties === null) return undefined;
  const p = properties as Record<string, unknown>;
  const coordinates = (geometry as { coordinates?: unknown } | null | undefined)?.coordinates;
  if (!Array.isArray(coordinates)) return undefined;
  const lon = finite(coordinates[0]);
  const lat = finite(coordinates[1]);
  const osmType = present(p.osm_type);
  const osmId = present(p.osm_id);
  if (lon === undefined || lat === undefined || osmType === undefined || osmId === undefined) return undefined;
  const name = present(p.name);
  const street = present(p.street);
  // SRCH-11: neither a name nor a street, or beyond the Web-Mercator limit (DOM-2).
  if (name === undefined && street === undefined) return undefined;
  if (Math.abs(lat) > MERCATOR_LAT_LIMIT || Math.abs(lon) > 180) return undefined;
  const fields: Record<string, string | undefined> = {
    name,
    street,
    housenumber: present(p.housenumber),
    osmKey: present(p.osm_key),
    osmValue: present(p.osm_value),
    type: present(p.type),
    city: present(p.city),
    county: present(p.county),
    state: present(p.state),
    countrycode: present(p.countrycode),
  };
  const place: Record<string, unknown> = { key: `${osmType}${osmId}`, lat, lon };
  for (const [field, value] of Object.entries(fields)) if (value !== undefined) place[field] = value;
  const extent = extentOf(p.extent);
  if (extent !== undefined) place.extent = extent;
  return place as unknown as Place;
}

/**
 * The places of an answer body in Photon's order (SRCH-11), or null when the body cannot be read
 * as Photon's GeoJSON: an unreadable answer is a failed request (NET-9).
 */
export function parsePhotonAnswer(body: string): Place[] | null {
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return null;
  }
  if (typeof json !== 'object' || json === null) return null;
  const features = (json as { features?: unknown }).features;
  if (!Array.isArray(features)) return null;
  const places: Place[] = [];
  for (const feature of features) {
    const place = placeOfFeature(feature);
    if (place !== undefined) places.push(place);
  }
  return places;
}
