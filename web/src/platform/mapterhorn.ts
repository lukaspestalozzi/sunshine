// Mapterhorn's elevation tiles over the network (ELEV-1, NET-3 to NET-11, WEB-22): one limiter per
// page, the answers of NET-9, the pauses of NET-11, the time limits of NET-6. It hands over the
// tile's bytes; decoding them (WEB-7, ELEV-2) is the tile service's work (engine/tile-worker.ts).

import { parseTileKey } from '../core/geo';
import { fetchWithTimeouts, HttpError, PAGE_ELEVATION_TIMEOUTS, retryAfterMs } from './http';
import { AbortedError, MAPTERHORN_LIMITS, RequestLimiter, type Clock, systemClock } from './limiter';

/** The answer for one tile, decoded to pixels, before the Terrarium decoding. */
export type TileFetch =
  | { status: 'ok'; rgba: ArrayLike<number>; width: number; height: number }
  | { status: 'not-published' }
  | { status: 'failed'; reason: string }
  /** Dropped unsent while it waited: no user needed it any more (WEB-22). */
  | { status: 'dropped' };

/** Where the tile service's tiles come from: the network in the app, synthetic pixels in some cases. */
export interface TileSource {
  /** A signal that aborts drops the request while it waits; a request in progress completes. */
  fetch(key: string, signal?: AbortSignal): Promise<TileFetch>;
}

/** The answer of Mapterhorn for one tile: its bytes (WebP) when published. */
export type TileBytes =
  | { status: 'ok'; body: Uint8Array }
  | { status: 'not-published' }
  | { status: 'failed'; reason: string }
  | { status: 'dropped' };

export const MAPTERHORN_URL = (key: string): string => {
  const { z, x, y } = parseTileKey(key);
  return `https://tiles.mapterhorn.com/${z}/${x}/${y}.webp`;
};

/** NET-11: the pause after a 429 without a readable Retry-After. */
export const DEFAULT_PAUSE_MS = 5000;

export class MapterhornSource {
  readonly limiter: RequestLimiter;

  constructor(
    private readonly clock: Clock = systemClock,
    private readonly fetchImpl?: typeof fetch,
    onSlowedChange?: (slowed: boolean) => void,
  ) {
    this.limiter = new RequestLimiter({ ...MAPTERHORN_LIMITS, clock, onSlowedChange });
  }

  /**
   * The tile's bytes. A signal that aborts while the request waits for the limits drops it unsent
   * (WEB-22); once sent, the request completes, so that its tile is kept for the next need (NET-4).
   */
  async fetch(key: string, signal?: AbortSignal): Promise<TileBytes> {
    let answer;
    try {
      answer = await this.limiter.run(
        () => fetchWithTimeouts(MAPTERHORN_URL(key), { ...PAGE_ELEVATION_TIMEOUTS, fetchImpl: this.fetchImpl }),
        signal,
      );
    } catch (e) {
      if (e instanceof AbortedError) return { status: 'dropped' };
      const reason = e instanceof HttpError ? e.reason : e instanceof Error ? e.name : 'error';
      return { status: 'failed', reason };
    }
    const now = this.clock.now();
    switch (answer.status) {
      case 200:
        return { status: 'ok', body: answer.body };
      case 404:
        return { status: 'not-published' };
      case 429: {
        this.limiter.pauseUntil(now + (retryAfterMs(answer.headers, now) ?? DEFAULT_PAUSE_MS));
        return { status: 'failed', reason: 'http 429' };
      }
      case 503: {
        const ms = retryAfterMs(answer.headers, now);
        if (ms !== null) this.limiter.pauseUntil(now + ms);
        return { status: 'failed', reason: 'http 503' };
      }
      default:
        return { status: 'failed', reason: `http ${answer.status}` };
    }
  }
}
