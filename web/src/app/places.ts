// Place search, the pure part (SRCH-8, SRCH-11 to SRCH-19, SRCH-25): Photon's results as entries,
// titles, type labels, second lines, distances, name matching, merging and ordering.

import { distance } from '../core/geo';
import { distanceText, fixed } from '../core/format';
import { LAT_LIMIT } from '../core/geo';

/** A Photon result as GeoJSON (the stored form of a saved place's data). */
export interface PhotonFeature {
  type?: string;
  geometry?: { type?: string; coordinates?: unknown };
  properties?: Record<string, unknown>;
}

/** A place read from a result (SRCH-11) with its derived texts (SRCH-12 to SRCH-14). */
export interface Place {
  key: string;
  title: string;
  label: string;
  line: string;
  lat: number;
  lon: number;
  /** west, north, east, south. */
  extent: [number, number, number, number] | null;
  /** The title in lower case without diacritical marks (SRCH-18). */
  norm: string;
  words: string[];
}

export interface Entry {
  key: string | null;
  title: string;
  line: string;
  /** Exact great-circle distance from the crosshair, m. */
  metres: number;
  distance: string;
  lat: number;
  lon: number;
  extent: [number, number, number, number] | null;
}

const text = (v: unknown): string | null => {
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  if (typeof v !== 'string') return null;
  return v.trim() ? v.trim() : null;
};

/** Lower case without diacritical marks; ß, ø, æ stay (SRCH-18). */
export function fold(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/\p{M}+/gu, '').normalize('NFC');
}

/** Words: runs of letters and digits (SRCH-18). */
export function words(s: string): string[] {
  return fold(s).match(/[\p{L}\p{N}]+/gu) ?? [];
}

/** Reads a Photon feature (SRCH-11); null when it is left out. */
export function placeOf(f: PhotonFeature): Place | null {
  const p = f.properties ?? {};
  const c = f.geometry?.coordinates;
  if (!Array.isArray(c) || c.length < 2) return null;
  const lon = Number(c[0]);
  const lat = Number(c[1]);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (Math.abs(lat) > LAT_LIMIT) return null;
  const name = text(p.name);
  const street = text(p.street);
  const house = text(p.housenumber);
  if (!name && !street) return null;
  const osmType = text(p.osm_type);
  const osmId = text(p.osm_id);
  if (!osmType || !osmId) return null;
  const title = name ?? (house ? `${street} ${house}` : street!);
  const key = text(p.osm_key);
  const value = text(p.osm_value);
  const type = text(p.type);
  let label: string;
  if (!name && house) label = 'address';
  else if (key === 'highway' && type === 'street') label = 'street';
  else if (value === 'yes') label = (key ?? '').replace(/_/g, ' ');
  else label = (value ?? '').replace(/_/g, ' ');
  const place = text(p.city) ?? text(p.county);
  const region = text(p.state);
  const cc = text(p.countrycode);
  const rest = [place, region, cc].filter((x): x is string => !!x).join(', ');
  const line = rest ? `${label} · ${rest}` : label;
  let extent: Place['extent'] = null;
  if (Array.isArray(p.extent) && p.extent.length === 4 && p.extent.every((v) => Number.isFinite(Number(v)))) {
    extent = p.extent.map(Number) as [number, number, number, number];
  }
  return { key: `${osmType}${osmId}`, title, label, line, lat, lon, extent, norm: fold(title), words: words(title) };
}

/** Whether a saved place matches a text (SRCH-18): every word of the text begins a word of the title. */
export function matches(place: Place, textWords: string[]): boolean {
  if (!textWords.length) return false;
  return textWords.every((w) => place.words.some((pw) => pw.startsWith(w)));
}

export function entryOf(p: Place, lat: number, lon: number): Entry {
  const m = distance(lat, lon, p.lat, p.lon);
  return { key: p.key, title: p.title, line: p.line, metres: m, distance: distanceText(m), lat: p.lat, lon: p.lon, extent: p.extent };
}

/** Leaves out an entry with the same name as one kept within 250 m (SRCH-16). */
export function merge(entries: Entry[]): Entry[] {
  const kept: Entry[] = [];
  for (const e of entries) {
    const n = fold(e.title);
    if (kept.some((k) => fold(k.title) === n && distance(k.lat, k.lon, e.lat, e.lon) <= 250)) continue;
    kept.push(e);
  }
  return kept;
}

/** Sorts by distance, nearest first; equal distances keep their order (SRCH-17, SRCH-19). */
export function byDistance(entries: Entry[]): Entry[] {
  return entries
    .map((e, i) => ({ e, i }))
    .sort((a, b) => a.e.metres - b.e.metres || a.i - b.i)
    .map((x) => x.e);
}

/** The entries of an answer (SRCH-17): merged in Photon's order, at most 10, by distance. */
export function answerEntries(places: Place[], lat: number, lon: number): Entry[] {
  return byDistance(merge(places.map((p) => entryOf(p, lat, lon))).slice(0, 10));
}

/** The saved matches of a text (SRCH-19): by distance, merged, at most 10. */
export function savedMatches(places: Iterable<Place>, textValue: string, lat: number, lon: number): Entry[] {
  const w = words(textValue);
  if (!w.length) return [];
  const found: Entry[] = [];
  for (const p of places) if (matches(p, w)) found.push(entryOf(p, lat, lon));
  return merge(byDistance(found)).slice(0, 10);
}

/** The normalized text of a request (SRCH-8): trimmed, runs of white space as one space, lower case. */
export function normalize(t: string): string {
  return t.trim().replace(/\s+/g, ' ').toLowerCase();
}

/** The rounded crosshair (SRCH-8): half up to one decimal. */
export function rounded(v: number): number {
  return Math.floor(v * 10 + 0.5) / 10;
}

export function roundedText(v: number): string {
  return fixed(rounded(v), 1);
}

/** The request of SRCH-8. */
export function requestUrl(norm: string, lat: number, lon: number): string {
  return `https://photon.komoot.io/api/?q=${encodeURIComponent(norm)}&lat=${roundedText(lat)}&lon=${roundedText(lon)}&limit=10`;
}

/** The zoom after choosing an entry (SRCH-28). */
export function chosenZoom(e: { lat: number; lon: number; extent: [number, number, number, number] | null }, current: number, W: number, H: number): number {
  const pointZoom = Math.min(17, Math.max(13, current));
  if (!e.extent) return pointZoom;
  const [west, north, east, south] = e.extent;
  const mx = (lon: number) => (lon + 180) / 360;
  const my = (lat: number) => {
    const phi = (Math.max(-LAT_LIMIT, Math.min(LAT_LIMIT, lat)) * Math.PI) / 180;
    return (1 - Math.log(Math.tan(phi) + 1 / Math.cos(phi)) / Math.PI) / 2;
  };
  const x = mx(e.lon);
  // The larger distance in normalized Mercator x to the west and east edges (SRCH-28's example:
  // across the 180° meridian the east edge lies almost a whole world away).
  const dx = Math.max(Math.abs(mx(east) - x), Math.abs(mx(west) - x));
  const y = my(e.lat);
  const dy = Math.max(Math.abs(my(north) - y), Math.abs(my(south) - y));
  const zx = dx > 0 ? Math.log2(W / 2 / (512 * dx)) : Infinity;
  const zy = dy > 0 ? Math.log2(H / 2 / (512 * dy)) : Infinity;
  const fit = Math.min(zx, zy);
  if (fit >= 13) return pointZoom;
  return Math.max(5, fit);
}
