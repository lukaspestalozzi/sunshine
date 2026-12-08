// HTTP requests of the website (NET-2, NET-6, NET-9, NET-11, STORE-6): a plain cross-origin GET in
// the browser's normal cache mode, without custom headers, with the time limits of NET-6 kept by an
// AbortController: no response headers within `connectMs`, or no data for `idleMs` while the body
// streams, and the request has failed.

export interface HttpAnswer {
  status: number;
  headers: Headers;
  /** The body; empty for a status other than 200. */
  body: Uint8Array;
}

export type HttpFailure = 'timeout' | 'network' | 'aborted';

export class HttpError extends Error {
  constructor(readonly reason: HttpFailure) {
    super(reason);
    this.name = reason === 'aborted' ? 'AbortError' : 'HttpError';
  }
}

export interface FetchOptions {
  connectMs: number;
  idleMs: number;
  signal?: AbortSignal;
  /** The fetch to use (tests). */
  fetchImpl?: typeof fetch;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (h: unknown) => void;
}

/** Elevation tiles (NET-6): no connection within 10 s, or no data for 20 s. */
export const ELEVATION_TIMEOUTS = { connectMs: 10_000, idleMs: 20_000 };

/**
 * The elevation tiles' limits as a page keeps them. NET-6's example: a server that accepts the
 * connection and sends nothing fails after 20 s. `fetch` gives a page nothing between the connection
 * and the response headers, so the wait for the headers counts as "no data" too: 20 s.
 */
export const PAGE_ELEVATION_TIMEOUTS = { connectMs: ELEVATION_TIMEOUTS.idleMs, idleMs: ELEVATION_TIMEOUTS.idleMs };

export async function fetchWithTimeouts(url: string, opts: FetchOptions): Promise<HttpAnswer> {
  const f = opts.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const setT = opts.setTimer ?? ((fn, ms) => globalThis.setTimeout(fn, ms));
  const clearT = opts.clearTimer ?? ((h) => globalThis.clearTimeout(h as ReturnType<typeof setTimeout>));
  const ctrl = new AbortController();
  let timedOut = false;
  let timer: unknown = null;
  const arm = (ms: number) => {
    if (timer !== null) clearT(timer);
    timer = setT(() => {
      timedOut = true;
      ctrl.abort();
    }, ms);
  };
  const onOuterAbort = () => ctrl.abort();
  if (opts.signal) {
    if (opts.signal.aborted) throw new HttpError('aborted');
    opts.signal.addEventListener('abort', onOuterAbort, { once: true });
  }
  const fail = (): never => {
    if (timedOut) throw new HttpError('timeout');
    if (opts.signal?.aborted) throw new HttpError('aborted');
    throw new HttpError('network');
  };
  try {
    arm(opts.connectMs);
    let res: Response;
    try {
      // No custom headers and the default cache mode (NET-2, STORE-6); the browser sends Referer and
      // Origin as usual.
      res = await f(url, { mode: 'cors', signal: ctrl.signal });
    } catch {
      return fail();
    }
    if (res.status !== 200) {
      // Drain nothing: the body of an error answer is not used.
      try {
        await res.body?.cancel();
      } catch {
        // ignore
      }
      return { status: res.status, headers: res.headers, body: new Uint8Array(0) };
    }
    arm(opts.idleMs);
    const chunks: Uint8Array[] = [];
    let total = 0;
    try {
      if (res.body) {
        const reader = res.body.getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
          total += value.length;
          arm(opts.idleMs);
        }
      } else {
        const b = new Uint8Array(await res.arrayBuffer());
        chunks.push(b);
        total = b.length;
      }
    } catch {
      return fail();
    }
    const body = new Uint8Array(total);
    let o = 0;
    for (const c of chunks) {
      body.set(c, o);
      o += c.length;
    }
    return { status: res.status, headers: res.headers, body };
  } finally {
    if (timer !== null) clearT(timer);
    opts.signal?.removeEventListener('abort', onOuterAbort);
  }
}

/**
 * The pause a `Retry-After` header asks for, in ms from `now` (NET-11): seconds or an HTTP date.
 * Null when the header is missing, unreadable (not exposed to the page) or malformed.
 */
export function retryAfterMs(headers: Headers, now: number): number | null {
  let v: string | null;
  try {
    v = headers.get('retry-after');
  } catch {
    return null;
  }
  if (v === null) return null;
  const t = v.trim();
  if (/^\d+$/.test(t)) return Number(t) * 1000;
  const date = Date.parse(t);
  if (Number.isNaN(date)) return null;
  return Math.max(0, date - now);
}
