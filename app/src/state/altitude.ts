import { computed, type ReadonlySignal } from '@preact/signals';
import type { Position } from '../core/map';
import { ALTITUDE_ZOOM, spotAt } from '../core/terrain';
import type { Port } from '../platform/port';
import type { ReadHeights } from '../work/heights';
import { ElevationTiles, elevationAt } from './elevation';
import { followLocation, isSamePosition } from './location';
import type { ElevationRequests } from './requests';
import type { Result } from './result';
import { camera } from './view';

/** The altitude at the selected location, with its tiles. It follows the location at once and gets the tiles it needs (INFO-1). */
export function followAltitude(
  port: Pick<Port, 'isOnline'>,
  requests: ElevationRequests,
  read: ReadHeights,
): { readonly altitude: ReadonlySignal<Result<number>>; readonly tiles: Pick<ElevationTiles, 'counts' | 'usedMiB'> } {
  const tiles = new ElevationTiles(requests, read);
  port.isOnline.subscribe((isOnline) => {
    if (isOnline) tiles.retry();
  });
  let restedAt: Position | null = null;
  followLocation(
    (location) => tiles.need(spotAt(location, ALTITUDE_ZOOM)?.tiles ?? []),
    (location) => {
      if (!isSamePosition(location, restedAt)) tiles.retry();
      restedAt = location;
    },
  );
  const altitude = computed(() => elevationAt(camera.value, ALTITUDE_ZOOM, (tile) => tiles.heights(tile)));
  return { altitude, tiles };
}
