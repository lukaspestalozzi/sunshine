/**
 * The entries of the Search page (SRCH-12 to SRCH-17, SRCH-19, SRCH-25): title, second line and
 * distance of each place, duplicates merged, the order of an answer and of the saved matches.
 */
import type { LatLon, RecognisedCoordinates } from '../geo';
import { distanceM } from '../geo';
import { distanceText } from '../text/numbers';
import type { Place } from './photon';
import { sameName } from './text';

/** SRCH-16: entries of the same name within this distance are one (200 m to 500 m; C.5's 250 m). */
export const MERGE_RADIUS_M = 250;

/** SRCH-17, SRCH-19: at most this many entries. */
export const MAX_ENTRIES = 10;

export interface Entry {
  /** The place's key, or `coordinates` for typed coordinates. */
  readonly key: string;
  readonly title: string;
  /** The second line (SRCH-14), `coordinates` for typed coordinates (SRCH-25). */
  readonly line: string;
  readonly lat: number;
  readonly lon: number;
  /** SRCH-15: from the crosshair, unrounded. */
  readonly distanceM: number;
  readonly distance: string;
  /** Photon's extent (west, north, east, south) for the zoom of SRCH-28. */
  readonly extent?: readonly [number, number, number, number];
}

/** SRCH-12. */
export function titleOf(place: Place): string {
  if (place.name !== undefined) return place.name;
  if (place.street === undefined) return '';
  return place.housenumber !== undefined ? `${place.street} ${place.housenumber}` : place.street;
}

const spaced = (value: string): string => value.replace(/_/g, ' ');

/** SRCH-13: the first rule that applies. */
export function typeLabelOf(place: Place): string {
  if (place.name === undefined && place.housenumber !== undefined) return 'address';
  if (place.osmKey === 'highway' && place.type === 'street') return 'street';
  if (place.osmValue === 'yes' && place.osmKey !== undefined) return spaced(place.osmKey);
  return place.osmValue !== undefined ? spaced(place.osmValue) : '';
}

/** SRCH-14: the label, then `·` and the place, region and country code that are present. */
export function secondLineOf(place: Place): string {
  const label = typeLabelOf(place);
  const parts = [place.city ?? place.county, place.state, place.countrycode].filter(
    (part): part is string => part !== undefined,
  );
  if (parts.length === 0) return label;
  return `${label} · ${parts.join(', ')}`;
}

export function entryOf(place: Place, crosshair: LatLon): Entry {
  const metres = distanceM(crosshair, place);
  const entry = {
    key: place.key,
    title: titleOf(place),
    line: secondLineOf(place),
    lat: place.lat,
    lon: place.lon,
    distanceM: metres,
    distance: distanceText(metres),
  };
  return place.extent === undefined ? entry : { ...entry, extent: place.extent };
}

/** SRCH-25: the only entry for typed coordinates. */
export function coordinatesEntry(coordinates: RecognisedCoordinates, crosshair: LatLon): Entry {
  const metres = distanceM(crosshair, coordinates);
  return {
    key: 'coordinates',
    title: coordinates.title,
    line: 'coordinates',
    lat: coordinates.lat,
    lon: coordinates.lon,
    distanceM: metres,
    distance: distanceText(metres),
  };
}

/**
 * SRCH-16: going through the entries in their order, an entry is left out when one already kept has
 * the same name and lies within the merge radius; the kept one keeps its own label and position.
 */
export function mergeDuplicates(entries: Iterable<Entry>, limit = Number.POSITIVE_INFINITY): Entry[] {
  const kept: Entry[] = [];
  // An entry never changes what was kept before it, so the first `limit` kept are final.
  for (const entry of entries) {
    if (kept.length >= limit) break;
    const duplicate = kept.some((k) => sameName(k.title, entry.title) && distanceM(k, entry) <= MERGE_RADIUS_M);
    if (!duplicate) kept.push(entry);
  }
  return kept;
}

/** Nearest first; entries at equal distance keep their order (the sort is stable). */
function byDistance(entries: readonly Entry[]): Entry[] {
  return [...entries].sort((a, b) => a.distanceM - b.distanceM);
}

/**
 * SRCH-17: the entries of an answer, merged in Photon's order (so that the kept duplicate is
 * Photon's first), the first 10, then sorted by distance from the crosshair.
 */
export function answerEntries(places: readonly Place[], crosshair: LatLon): Entry[] {
  return byDistance(
    mergeDuplicates(
      places.map((place) => entryOf(place, crosshair)),
      MAX_ENTRIES,
    ),
  );
}

/**
 * SRCH-19: matching saved places sorted by distance, then merged (the nearest kept), at most 10.
 * With thousands of matches (PERF-14) only the distances are computed for all; the texts only for
 * the entries looked at.
 */
export function savedMatchEntries(places: readonly Place[], crosshair: LatLon): Entry[] {
  const order = places
    .map((place, i) => ({ i, d: distanceM(crosshair, place) }))
    .sort((a, b) => a.d - b.d || a.i - b.i);
  function* sorted(): Generator<Entry> {
    for (const { i } of order) yield entryOf(places[i] as Place, crosshair);
  }
  return mergeDuplicates(sorted(), MAX_ENTRIES);
}
