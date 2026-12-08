// Mapterhorn's elevation tiles over the network (ELEV-1, ELEV-4, NET-3 to NET-11, WEB-7, WEB-22):
// one limiter per page, the answers of NET-9, the pauses of NET-11, the time limits of NET-6.

import { parseTileKey } from '../core/geo';
import { ELEVATION_TIMEOUTS, fetchWithTimeouts, HttpError, retryAfterMs } from './http';
import { MAPTERHORN_LIMITS, RequestLimiter, type Clock, systemClock } from './limiter';
import { decodeImage } from './webp';

/** The answer for one tile, before the Terrarium decoding. */
export type TileFetch =
  | { status: 'ok'; rgba: ArrayLike<number>; width: number; height: number }
  | { status: 'not-published' }
  | { status: 'failed'; reason: string };

/** Where tiles come from: the network in the app, synthetic pixels in some cases. */
export interface TileSource {
  fetch(key: string, signal?: AbortSignal): Promise<TileFetch>;
}

export const MAPTERHORN_URL = (key: string): string => {
  const { z, x, y } = parseTileKey(key);
  return `https://tiles.mapterhorn.com/${z}/${x}/${y}.webp`;
};

/** NET-11: the pause after a 429 without a readable Retry-After. */
export const DEFAULT_PAUSE_MS = 5000;

export class MapterhornSource implements TileSource {
  readonly limiter: RequestLimiter;

  constructor(
    private readonly clock: Clock = systemClock,
    private readonly fetchImpl?: typeof fetch,
    private readonly decode: typeof decodeImage = decodeImage,
    onSlowedChange?: (slowed: boolean) => void,
  ) {
    this.limiter = new RequestLimiter({ ...MAPTERHORN_LIMITS, clock, onSlowedChange });
  }

  async fetch(key: string, signal?: AbortSignal): Promise<TileFetch> {
    let answer;
    try {
      answer = await this.limiter.run(
        () => fetchWithTimeouts(MAPTERHORN_URL(key), { ...ELEVATION_TIMEOUTS, signal, fetchImpl: this.fetchImpl }),
        signal,
      );
    } catch (e) {
      const reason = e instanceof HttpError ? e.reason : e instanceof Error ? e.name : 'error';
      return { status: 'failed', reason };
    }
    const now = this.clock.now();
    switch (answer.status) {
      case 200: {
        const img = await this.decode(answer.body);
        if (!img) return { status: 'failed', reason: 'undecodable' };
        return { status: 'ok', rgba: img.rgba, width: img.width, height: img.height };
      }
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
