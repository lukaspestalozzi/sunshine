/**
 * The three servers of NET-3 and the limits the website keeps towards each (NET-5, NET-6, WEB-22).
 */

export type ServerHost = 'tile.opentopomap.org' | 'tiles.mapterhorn.com' | 'photon.komoot.io';

export const SERVER_HOSTS: readonly ServerHost[] = ['tile.opentopomap.org', 'tiles.mapterhorn.com', 'photon.komoot.io'];

/** A limit on the requests started in any window of `lengthMs` (WEB-22). */
export interface StartWindow {
  readonly lengthMs: number;
  readonly maxStarts: number;
}

/**
 * NET-6: `inactivity` fails a request once no data, headers included, has arrived for `ms`;
 * `total` fails it when the answer is not complete within `ms` of its sending.
 */
export interface RequestTimeout {
  readonly kind: 'inactivity' | 'total';
  readonly ms: number;
}

export interface ServerPolicy {
  /** NET-5: requests in progress at once. */
  readonly maxInProgress: number;
  /** WEB-22: started requests per window, every window at once. */
  readonly windows: readonly StartWindow[];
  readonly timeout: RequestTimeout;
}

const SECOND = 1000;
const HOUR = 3600 * SECOND;

export const SERVER_POLICIES: Readonly<Record<ServerHost, ServerPolicy>> = Object.freeze({
  'tile.opentopomap.org': {
    maxInProgress: 20,
    windows: [
      { lengthMs: 10 * SECOND, maxStarts: 150 },
      { lengthMs: HOUR, maxStarts: 3000 },
    ],
    timeout: { kind: 'inactivity', ms: 10 * SECOND },
  },
  'tiles.mapterhorn.com': {
    maxInProgress: 5,
    windows: [
      { lengthMs: 10 * SECOND, maxStarts: 400 },
      { lengthMs: HOUR, maxStarts: 2000 },
    ],
    timeout: { kind: 'inactivity', ms: 20 * SECOND },
  },
  'photon.komoot.io': {
    maxInProgress: 1,
    windows: [
      { lengthMs: SECOND, maxStarts: 1 },
      { lengthMs: 10 * SECOND, maxStarts: 10 },
      { lengthMs: HOUR, maxStarts: 120 },
    ],
    timeout: { kind: 'total', ms: 10 * SECOND },
  },
});

/** NET-11: the pause after a 429 without a `Retry-After` that the page can read. */
export const PAUSE_WITHOUT_RETRY_AFTER_MS = 5 * SECOND;

/** WEB-22, MAP-12: a request held back by a start window this long shows the slowed notice. */
export const SLOWED_AFTER_MS = 2 * SECOND;

/**
 * NET-3: the server of an address, or null when the app must not send it: not https, another host,
 * a port, or credentials in the address.
 */
export function serverOf(url: string): ServerHost | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' || parsed.port !== '' || parsed.username !== '' || parsed.password !== '') {
    return null;
  }
  return (SERVER_HOSTS as readonly string[]).includes(parsed.hostname) ? (parsed.hostname as ServerHost) : null;
}
