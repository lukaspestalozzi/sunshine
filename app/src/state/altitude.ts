import { computed, effect, type ReadonlySignal } from '@preact/signals';
import type { Position } from '../core/map';
import { ALTITUDE_ZOOM, spotAt } from '../core/terrain';
import type { Port } from '../platform/port';
import type { ReadHeights } from '../work/heights';
import { ElevationTiles, elevationAt } from './elevation';
import type { Result } from './result';
import { camera } from './view';

/** The map rests at a location when it has stayed there for this long. */
const REST_MS = 100;

const isSame = (a: Position | null, b: Position | null) => a?.lat === b?.lat && a?.lon === b?.lon;

/** The altitude at the selected location, with its tiles. It follows the location at once and gets the tiles it needs (INFO-1). */
export function followAltitude(
  port: Pick<Port, 'tile' | 'isOnline'>,
  read: ReadHeights,
): { readonly altitude: ReadonlySignal<Result<number>>; readonly tiles: Pick<ElevationTiles, 'counts' | 'usedMiB'> } {
  const tiles = new ElevationTiles(port, read);
  port.isOnline.subscribe((isOnline) => {
    if (isOnline) tiles.startAgain();
  });
  let location: Position | null = null;
  let restedAt: Position | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  effect(() => {
    // A zoom alone changes nothing.
    if (isSame(location, camera.value)) return;
    location = camera.value;
    tiles.need(spotAt(location, ALTITUDE_ZOOM)?.tiles ?? []);
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!isSame(location, restedAt)) tiles.retry();
      restedAt = location;
    }, REST_MS);
  });
  const altitude = computed(() => elevationAt(camera.value, ALTITUDE_ZOOM, (tile) => tiles.heights(tile)));
  return { altitude, tiles };
}
