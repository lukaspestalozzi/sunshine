// The altitude at the crosshair, following the camera (INFO-1, TERR-3, VIEW-8; D4.9).
//
// The altitude is read on the main thread from a terrain of its own: at most 4 tiles of zoom 12
// (TERR-3, BUDGET-5), decoded once and kept in memory, so that with its tiles in memory it changes in
// the same frame as the crosshair (INFO-1) and takes well under 0.1 ms (BUDGET-4). Its tiles come from
// the elevation store with the purpose `altitude`, the first of the waiting requests.
//
// - The signal is computed from the camera's centre: a zoom alone changes nothing. While nothing reads
//   it, nothing is computed and no tile is requested (NETW-3: only what is needed); the point service
//   reads it always, so that the altitude is determined also while the details are collapsed (INFO-1).
// - Where a tile it needs is not in memory, it is `pending` (`Altitude …`) until the tile has arrived and
//   is decoded; never the altitude of the place before (PRIN-2). Where a tile is unavailable, or the
//   position lies beyond the map (EARTH-2), it is `unknown`.
// - Moving on withdraws the need for the tiles of the place before: a request for them that still waits
//   is dropped unsent (NETW-4, NETW-9).
// - Failed tiles are asked for again when the camera rests at another location and when the network
//   returns (NETW-8): an unknown altitude then becomes known as soon as its tile arrives (INFO-1's 5 s).
// - The value is in whole metres, rounded half away from zero (INFO-1, SPEC 0.2).
// - Waiting for a tile is not busy; decoding it is (5.2).

import { computed, type ReadonlySignal, signal } from '@preact/signals';
import type { AppContext } from '../app/context.ts';
import { altitude, altitudeTiles, TileNotEnsuredError, TileTerrain } from '../core/terrain.ts';
import { type LatLon, tileId } from '../core/types.ts';
import type { WebpDecoder } from '../core/webp.ts';
import type { ElevationStore } from '../data/elevation.ts';
import { mainThreadDecoder, storeSource } from './compute-client.ts';
import type { Loadable } from './point.ts';

/** The decoded tiles that the altitude keeps: a few places' worth of zoom 12 tiles, 1 MiB each. */
export const ALTITUDE_TILES_KEPT = 16;

const terrains = new WeakMap<ElevationStore, TileTerrain>();

/** The altitude's terrain of the page: the one that the crosshair's altitude and the work `altitude` read
 *  (4.6 item 6). `decoder` replaces the WebP decoder of the page where the terrain is made (tests). */
export function altitudeTerrain(ctx: AppContext, decoder?: WebpDecoder): TileTerrain {
  let terrain = terrains.get(ctx.elevation);
  if (terrain === undefined) {
    const platform = ctx.platform;
    let started: Promise<WebpDecoder> | null = decoder ? Promise.resolve(decoder) : null;
    const busyDecoder: WebpDecoder = {
      decode(bytes) {
        if (started === null) started = mainThreadDecoder(platform);
        const ready = started;
        ready.catch(() => {
          if (started === ready) started = null; // tried again with the next tile
        });
        return platform.busy.during(
          'decode an elevation tile',
          ready.then((d) => d.decode(bytes)),
        );
      },
    };
    terrain = new TileTerrain(storeSource(ctx, 'altitude'), busyDecoder, { maxDecodedTiles: ALTITUDE_TILES_KEPT });
    terrains.set(ctx.elevation, terrain);
  }
  return terrain;
}

/** Whole metres, rounded half away from zero (SPEC 0.2). */
export function wholeMetres(h: number): number {
  const r = Math.sign(h) * Math.round(Math.abs(h));
  return r === 0 ? 0 : r;
}

const PENDING: Loadable<number> = { is: 'pending' };
const UNKNOWN: Loadable<number> = { is: 'unknown' };

/** INFO-1, follows the camera. */
export function createAltitudeSignal(ctx: AppContext): ReadonlySignal<Loadable<number>> {
  const terrain = altitudeTerrain(ctx);
  const camera = ctx.camera;
  /** Bumps when tiles have arrived or failures were forgotten. */
  const version = signal(0);
  /** The tiles being ensured now, as their ids. */
  let loading: string | null = null;

  const load = (p: LatLon): void => {
    const keys = altitudeTiles(p);
    const ids = keys.map(tileId).join(' ');
    if (loading === ids) return;
    // NETW-4, NETW-9: the tiles of the place before are no longer needed; a request for them that still waits
    // (for a request limit or a server's pause) is dropped unsent. Those that this place needs too stay needed.
    if (loading !== null) ctx.elevation.cancel('altitude');
    loading = ids;
    // TileTerrain.ensure never rejects.
    void terrain.ensure(keys).then(() => {
      if (loading === ids) loading = null;
      // A tile dropped because the crosshair moved on has not failed (NETW-9): the terrain forgets it, so that
      // it is asked for again where it is needed. The store answers the tiles that really failed at once.
      else terrain.forgetFailures();
      version.value = version.peek() + 1;
    });
  };

  const again = (): void => {
    terrain.forgetFailures();
    ctx.elevation.renew();
    loading = null;
    version.value = version.peek() + 1;
  };

  // NETW-8: the need changes when the camera rests at another location; the network's return.
  let restedAt: LatLon | null = camera.resting.peek()?.centre ?? null;
  camera.resting.subscribe((rest) => {
    if (rest === null) return;
    const at = rest.centre;
    if (restedAt !== null && at.lat === restedAt.lat && at.lon === restedAt.lon) return;
    const first = restedAt === null;
    restedAt = at;
    if (!first) again();
  });
  let returned = ctx.connectivity.returned.peek();
  ctx.connectivity.returned.subscribe((n) => {
    if (n === returned) return;
    returned = n;
    again();
  });

  let last: Loadable<number> = PENDING;
  const same = (next: Loadable<number>): Loadable<number> => {
    const equal = next.is === last.is && (next.is !== 'ready' || (last.is === 'ready' && last.value === next.value));
    if (!equal) last = next;
    return last;
  };

  return computed(() => {
    version.value;
    const p = camera.camera.value.centre;
    try {
      const h = altitude(terrain, p);
      return same(Number.isNaN(h) ? UNKNOWN : { is: 'ready', value: wholeMetres(h) });
    } catch (error) {
      if (!(error instanceof TileNotEnsuredError)) throw error;
      load(p);
      return same(PENDING);
    }
  });
}
