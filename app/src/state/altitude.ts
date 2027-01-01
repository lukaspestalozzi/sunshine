import { computed, type ReadonlySignal } from '@preact/signals';
import type { Position } from '../core/map';
import { groundTilesAt, type Slope } from '../core/slope';
import { ALTITUDE_ZOOM } from '../core/terrain';
import type { Port } from '../platform/port';
import type { ReadHeights } from '../work/heights';
import { ElevationTiles, elevationAt, slopeAt } from './elevation';
import { followLocation } from './location';
import type { ElevationRequests } from './requests';
import type { Result } from './result';
import { isSamePosition, selectedLocation } from './view';

/** What is known of the ground at the selected location. */
export interface GroundHere {
  readonly altitude: ReadonlySignal<Result<number>>;
  readonly slope: ReadonlySignal<Result<Slope>>;
  /** The tiles of both. */
  readonly tiles: Pick<ElevationTiles, 'counts' | 'usedMiB'>;
}

/** The altitude and the slope follow the location at once and get the tiles they need (INFO-1, INFO-12). */
export function followAltitude(
  port: Pick<Port, 'isOnline'>,
  requests: ElevationRequests,
  read: ReadHeights,
): GroundHere {
  const tiles = new ElevationTiles(requests, read);
  port.isOnline.subscribe((isOnline) => {
    if (isOnline) tiles.retry();
  });
  let restedAt: Position | null = null;
  followLocation(
    (location) => tiles.need(groundTilesAt(location)),
    (location) => {
      if (!isSamePosition(location, restedAt)) tiles.retry();
      restedAt = location;
    },
  );
  const altitude = computed(() => elevationAt(selectedLocation.value, ALTITUDE_ZOOM, (tile) => tiles.heights(tile)));
  const slope = computed(() => slopeAt(selectedLocation.value, (tile) => tiles.heights(tile)));
  return { altitude, slope, tiles };
}
