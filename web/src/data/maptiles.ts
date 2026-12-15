// The map tiles of the view: loading, blank tiles, retries (NETW-3, NETW-6, NETW-8, STATE-2, VIEW-6;
// D4.7, D9 gap 4).
//
// - Only the tiles that the view wants are requested (NETW-3); a request for a tile that is no longer
//   wanted is cancelled, or dropped unsent while it waits.
// - An answer is decoded through Platform.env; an unreadable image, or one that is not 256 × 256 px
//   (SRC-1), is a failure (NETW-6).
// - A tile that failed, or that is not published (404), is `blank`: Fog, with no stand-in from another
//   zoom (D9 gap 4). It stays blank while it is asked for again.
// - A failed tile that is still wanted is requested again by itself after a wait that starts at 1 s and
//   doubles with each failure, up to 5 min (NETW-8; the cap is ours, the rule gives none), counted from
//   the end of the server's pause where one runs (NETW-9). While the
//   browser reports offline the wait ends only with the network's return; when the network returns,
//   every failed tile still wanted is requested again at once, its waits starting again at 1 s (STATE-2).
// - A 404 is an answer, not a failure: it is not asked again while the page lives.
// - Ready images are kept in memory while the page lives, within a bound beyond the wanted tiles
//   (D9 gap 5), so that panning back needs no request.

import { type ReadonlySignal, signal } from '@preact/signals';
import type { AppContext } from '../app/context.ts';
import { type TileKey, tileId } from '../core/types.ts';
import type { TimerId } from '../platform/types.ts';
import type { Outcome, Ticket } from './scheduler.ts';
import { mapTileUrl } from './tile-url.ts';

export type MapTile =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly image: ImageBitmap }
  | { readonly status: 'blank' };

export interface MapTileLoader {
  /** The tiles that the view needs now; requests for others are cancelled or dropped. The first is sent first. */
  want(keys: readonly TileKey[]): void;
  get(key: TileKey): MapTile;
  /** Bumps when a wanted tile changes its status. */
  readonly version: ReadonlySignal<number>;
}

/** SRC-1: OpenTopoMap's tiles are 256 px. */
export const MAP_TILE_PX = 256;
/** NETW-8: the first wait before a failed tile is asked again; each failure doubles it, up to the cap. */
export const RETRY_FIRST_MS = 1000;
export const RETRY_MAX_MS = 300_000;
/** Ready tiles kept beyond the wanted ones. */
export const READY_KEPT = 256;

const LOADING: MapTile = { status: 'loading' };
const BLANK: MapTile = { status: 'blank' };

interface Entry {
  readonly key: TileKey;
  readonly id: string;
  tile: MapTile;
  ticket: Ticket | null;
  /** Failures since the tile was last wanted anew or the network returned. */
  failures: number;
  retry: TimerId | null;
  /** An answer is being decoded. */
  decoding: boolean;
}

export function createMapTileLoader(ctx: AppContext): MapTileLoader {
  const { clock, env } = ctx.platform;
  const scheduler = ctx.scheduler;
  const connectivity = ctx.connectivity;
  const version = signal(0);
  const wanted = new Map<string, Entry>();
  /** Ready images of tiles no longer wanted, the least recently left first. */
  const kept = new Map<string, MapTile>();
  const unpublished = new Set<string>();

  const changed = (): void => {
    version.value = version.peek() + 1;
  };

  const set = (e: Entry, tile: MapTile): void => {
    const before = e.tile.status;
    e.tile = tile;
    if (wanted.get(e.id) === e && before !== tile.status) changed();
  };

  const keep = (id: string, tile: MapTile): void => {
    kept.delete(id);
    kept.set(id, tile);
    for (const old of kept.keys()) {
      if (kept.size <= READY_KEPT) break;
      kept.delete(old);
    }
  };

  const fail = (e: Entry): void => {
    set(e, BLANK);
    e.failures++;
    if (!connectivity.online.peek()) return; // the network's return asks again
    // The wait counts from the instant the server may be asked again (NETW-9), so that it grows also
    // while every answer starts a pause.
    const wait = Math.min(RETRY_FIRST_MS * 2 ** (e.failures - 1), RETRY_MAX_MS);
    const from = Math.max(clock.now(), scheduler.pausedUntil('map') ?? 0);
    e.retry = clock.setTimeout(
      () => {
        e.retry = null;
        if (wanted.get(e.id) === e && connectivity.online.peek()) load(e);
      },
      from - clock.now() + wait,
      `retry of map tile ${e.id}`,
    );
  };

  const decoded = (e: Entry, image: ImageBitmap): void => {
    const tile: MapTile = { status: 'ready', image };
    if (wanted.get(e.id) === e) {
      e.failures = 0;
      set(e, tile);
    } else {
      keep(e.id, tile);
    }
  };

  const answered = (e: Entry, o: Outcome): void => {
    switch (o.kind) {
      case 'ok': {
        const type = o.header('Content-Type') ?? '';
        e.decoding = true;
        env.decodeImage(o.bytes, type.startsWith('image/') ? type : 'image/png').then(
          (image) => {
            e.decoding = false;
            if (image.width === MAP_TILE_PX && image.height === MAP_TILE_PX) decoded(e, image);
            else if (wanted.get(e.id) === e) fail(e);
          },
          () => {
            e.decoding = false;
            if (wanted.get(e.id) === e) fail(e);
          },
        );
        return;
      }
      case 'not-published':
        unpublished.add(e.id);
        set(e, BLANK);
        return;
      case 'failed':
        fail(e);
        return;
      case 'dropped':
        return;
    }
  };

  const load = (e: Entry, priority = 0): void => {
    const ticket = scheduler.request({
      server: 'map',
      url: mapTileUrl(e.key),
      needed: () => wanted.get(e.id) === e,
      priority,
    });
    e.ticket = ticket;
    void ticket.outcome.then((o) => {
      if (e.ticket !== ticket) return;
      e.ticket = null;
      if (wanted.get(e.id) !== e) return;
      answered(e, o);
    });
  };

  const leave = (e: Entry): void => {
    wanted.delete(e.id);
    const ticket = e.ticket;
    e.ticket = null;
    ticket?.cancel();
    if (e.retry !== null) clock.clearTimeout(e.retry);
    e.retry = null;
    if (e.tile.status === 'ready') keep(e.id, e.tile);
  };

  // STATE-2, NETW-8: when the network returns, the failed tiles still wanted are asked again at once.
  let returned = connectivity.returned.peek();
  connectivity.returned.subscribe((n) => {
    if (n === returned) return;
    returned = n;
    for (const e of wanted.values()) {
      if (e.tile.status !== 'blank' || unpublished.has(e.id) || e.ticket !== null || e.decoding) continue;
      if (e.retry !== null) clock.clearTimeout(e.retry);
      e.retry = null;
      e.failures = 0;
      load(e);
    }
  });

  return {
    want(keys): void {
      const ids = keys.map(tileId);
      const next = new Set(ids);
      for (const e of [...wanted.values()]) if (!next.has(e.id)) leave(e);
      keys.forEach((key, i) => {
        const id = ids[i]!;
        if (wanted.has(id)) return;
        const ready = kept.get(id);
        const e: Entry = {
          key,
          id,
          tile: ready ?? (unpublished.has(id) ? BLANK : LOADING),
          ticket: null,
          failures: 0,
          retry: null,
          decoding: false,
        };
        kept.delete(id);
        wanted.set(id, e);
        if (e.tile === LOADING) load(e, keys.length - i);
      });
    },
    get(key): MapTile {
      const id = tileId(key);
      return wanted.get(id)?.tile ?? kept.get(id) ?? (unpublished.has(id) ? BLANK : LOADING);
    },
    version,
  };
}
