import { distance, type Extent, MAX_LATITUDE, type Position } from '../core/map';
import { isRecord, recordIn, type Stored } from './stored';

/** A place that Photon has found, as the list shows it (FIND-4). */
export interface Place extends Position {
  /** The map object of OpenStreetMap, such as `R1682529`. */
  readonly id: string;
  readonly title: string;
  /** What it is and where it lies. */
  readonly detail: string;
  /** Photon gives none for a point, such as a peak. */
  readonly extent?: Extent;
}

/** The list holds at most so many entries (FIND-4), and Photon is asked for no more. */
export const MOST_ENTRIES = 10;
/** Two entries with the same name within this distance are one (FIND-4). */
const SAME_PLACE_M = 500;

/** A typed text as it is searched and kept: trimmed, and with single spaces (NETW-7, FIND-8). */
export const plain = (text: string) => text.trim().replace(/\s+/g, ' ');

/** What Photon is asked, and nothing else (NETW-7, PRIVACY-2). It also names the answer among the kept ones (FIND-5). */
export function questionFor(text: string, { lat, lon }: Position): string {
  const tenth = (degrees: number) => (Math.round(degrees * 10) / 10).toFixed(1);
  return `q=${encodeURIComponent(plain(text).toLowerCase())}&lat=${tenth(lat)}&lon=${tenth(lon)}&limit=${MOST_ENTRIES}&lang=default`;
}

/** The places of an answer of Photon in its order, or nothing when it isn't one (NETW-6). */
export function placesIn(answer: string): Place[] | null {
  const { features } = recordIn(answer);
  if (!Array.isArray(features)) return null;
  return onePerName(features.flatMap((feature) => placeOf(feature) ?? []));
}

/** One result, or nothing where the list leaves it out. */
function placeOf(feature: unknown): Place | null {
  if (!isRecord(feature) || !isRecord(feature.geometry) || !isRecord(feature.properties)) return null;
  const { geometry, properties } = feature;
  const text = (name: string) => (typeof properties[name] === 'string' ? properties[name] : '');
  const [lon, lat] = numbersIn(geometry.coordinates, 2) ?? [];
  const [name, street, number] = [text('name'), text('street'), text('housenumber')];
  const title = name || (street && `${street} ${number}`.trim());
  if (!title || lon === undefined || lat === undefined || Math.abs(lat) > MAX_LATITUDE) return null;
  const value = text(text('osm_value') === 'yes' ? 'osm_key' : 'osm_value').replaceAll('_', ' ');
  const isStreet = text('type') === 'street' || !(name || number);
  const kind = isStreet ? 'street' : name ? value : 'address';
  const where = [text('city'), text('state'), text('countrycode')].filter(Boolean).join(', ');
  const extent = numbersIn(properties.extent, 4) as Extent | undefined;
  return {
    id: `${properties.osm_type}${properties.osm_id}`,
    title,
    detail: [kind, where].filter(Boolean).join(' · '),
    lat,
    lon,
    ...(extent && { extent }),
  };
}

/** So many numbers, or nothing when something else is there. */
export const numbersIn = (value: unknown, count: number): readonly number[] | undefined =>
  Array.isArray(value) && value.length >= count && value.every(Number.isFinite) ? value.slice(0, count) : undefined;

/** A place as it was kept, or nothing when it isn't one any more (STATE-4). */
export function keptPlace(text: string): Place | null {
  return asPlace(recordIn(text));
}

/** An extent that isn't one is left away, and the place stays. */
export function asPlace({ extent: kept, ...place }: Stored): Place | null {
  const hasTexts = ['id', 'title', 'detail'].every((name) => typeof place[name] === 'string');
  if (!hasTexts || !numbersIn([place.lat, place.lon], 2)) return null;
  const extent = numbersIn(kept, 4);
  return { ...place, ...(extent && { extent }) } as unknown as Place;
}

/** A text for comparing: without accents, and in lower case. */
const folded = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const wordsOf = (text: string) => folded(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** The first entries, and of those with the same name near each other the first one. */
export function onePerName(places: Iterable<Place>): Place[] {
  const kept: Place[] = [];
  for (const place of places) {
    if (kept.length === MOST_ENTRIES) break;
    const isThere = kept.some((other) => folded(other.title) === folded(place.title) && distance(other, place) <= SAME_PLACE_M);
    if (!isThere) kept.push(place);
  }
  return kept;
}

/** The places that the app knows, in memory, so that every letter finds them at once (FIND-5). */
export class KnownPlaces {
  /** The ones kept longest ago first, each with the words of its title, a space before each. */
  private readonly places = new Map<string, { readonly place: Place; readonly words: string }>();
  private readonly most: number;

  constructor(most: number) {
    this.most = most;
  }

  add(places: readonly Place[]): void {
    for (const place of places) {
      this.places.delete(place.id);
      this.places.set(place.id, { place, words: wordsOf(place.title).map((word) => ` ${word}`).join('') });
    }
    for (const id of this.places.keys()) {
      if (this.places.size <= this.most) break;
      this.places.delete(id);
    }
  }

  get(id: string): Place | undefined {
    return this.places.get(id)?.place;
  }

  /** All of them, the ones kept longest ago first. */
  all(): Place[] {
    return Array.from(this.places.values(), ({ place }) => place);
  }

  /** The places of which every typed word starts a word of the title, the nearest first. */
  matching(text: string, centre: Position): Place[] {
    const typed = wordsOf(text).map((word) => ` ${word}`);
    if (typed.length === 0) return [];
    const found: { place: Place; metres: number }[] = [];
    for (const { place, words } of this.places.values()) {
      if (typed.every((word) => words.includes(word))) found.push({ place, metres: distance(centre, place) });
    }
    found.sort((one, other) => one.metres - other.metres);
    return onePerName(found.map(({ place }) => place));
  }
}
