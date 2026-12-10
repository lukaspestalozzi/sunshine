/**
 * The site's persistent storage (WEB-10, SET-17, SRCH-20): one key-value store for the settings
 * document and the store of saved places and saved answers.
 */

/** `localStorage` in production. Every call may throw (site data blocked, quota exceeded). */
export interface KeyValueStore {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
}

/**
 * A place that Photon returned (SRCH-11, SRCH-20), with what SRCH-17, SRCH-19, SRCH-21 and SRCH-28
 * need later. Empty or blank values are left out. `key` is `osm_type` and `osm_id`, e.g. `N31664302`.
 */
export interface SavedPlace {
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
  /** S when the answer that holds it arrived. */
  readonly receivedAt: number;
}

/** An answer of Photon (SRCH-20, SRCH-21): the normalized text at the rounded crosshair. */
export interface SavedAnswer {
  /** The normalized text (SRCH-8). */
  readonly text: string;
  /** The rounded crosshair (SRCH-8), one decimal. */
  readonly lat: number;
  readonly lon: number;
  readonly receivedAt: number;
  /** The keys of its places, in Photon's order. */
  readonly places: readonly string[];
}

export interface SavedSearchData {
  readonly places: readonly SavedPlace[];
  readonly answers: readonly SavedAnswer[];
}

export interface PlacesStore {
  /** Everything saved; empty when the browser refuses storage or reading fails (WEB-10). */
  load(): Promise<SavedSearchData>;
  /** Saves the answer and its places, each place replacing its saved copy. Resolves false when
   *  nothing could be saved (refused storage, a full quota); never rejects. */
  saveAnswer(answer: SavedAnswer, places: readonly SavedPlace[]): Promise<boolean>;
  /** Removes every place and answer (SRCH-29): `cleared`, also when the browser refuses storage
   *  (WEB-10); `failed` when the removal failed. Never rejects. */
  clear(): Promise<'cleared' | 'failed'>;
}

/** SRCH-12: the entry title of a saved place. */
export function savedPlaceTitle(place: SavedPlace): string {
  if (place.name !== undefined) return place.name;
  if (place.street !== undefined) {
    return place.housenumber !== undefined ? `${place.street} ${place.housenumber}` : place.street;
  }
  return '';
}

/** The key of a saved answer: its normalized text and rounded crosshair. */
export function savedAnswerKey(text: string, lat: number, lon: number): string {
  return `${text}|${lat.toFixed(1)}|${lon.toFixed(1)}`;
}
