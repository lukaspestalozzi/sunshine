// The requests to the three servers: limits, windows, timeouts, pauses and the slowed state
// (NETW-4, NETW-6, NETW-8, NETW-9, STATE-2; D4.7, D5.1, D9 gaps 6, 7 and 13).
//
// Per server:
// - the requests in progress never exceed the limit of NETW-4;
// - on the web, the requests started in any 10 s and any 60 min (and for Photon in any second) never
//   exceed the limits of NETW-4, counted from the page load: a window is half open, so a start at t
//   and one at t + 10 s are never in the same 10 s window. Every request that is handed to the network
//   counts, whatever answers it (the browser's cache, a server, or nothing while offline: 5.4);
// - after a 429, or a 503 with a Retry-After that the page can read, nothing is sent before the pause
//   ends (NETW-9; a 429 without a readable Retry-After pauses 5 s);
// - a held request is sent at the instant a timer of Platform.clock releases it; `needed()` is asked at
//   that instant, and a request no longer needed is dropped unsent;
// - the timeout of NETW-6 is a timer of Platform.clock set after `net.get` is called, so that an answer
//   due at the instant of the timeout arrives first (D5.1, D9 gap 13): a tile fails when nothing has
//   arrived for 10 s (map) or 20 s (elevation), a search when its answer is not complete within 10 s;
// - a tile's 404 is `not-published`; every other status but 2xx, a timeout, a network error is
//   `failed`. Nothing is retried here: the users of the scheduler decide (NETW-8).
//
// `slowed` (STATE-2, D9 gap 6) is true while a request that is still needed has been held back by a
// window of NETW-4 for 2 s or longer; the limits of requests in progress and a pause do not count.

import { type ReadonlySignal, signal } from '@preact/signals';
import type { AppContext } from '../app/context.ts';
import type { Instant } from '../core/types.ts';
import type { NetResponse, TimerId } from '../platform/types.ts';

export type Server = 'map' | 'elevation' | 'search';

/** SRC-1. */
export const SERVER_HOSTS: Record<Server, string> = {
  map: 'tile.opentopomap.org',
  elevation: 'tiles.mapterhorn.com',
  search: 'photon.komoot.io',
};

export interface Window {
  readonly ms: number;
  readonly max: number;
}

/** NETW-4: requests in progress, and the web's windows counted from the page load. */
export const LIMITS: Record<Server, { readonly inProgress: number; readonly windows: readonly Window[] }> = {
  map: {
    inProgress: 20,
    windows: [
      { ms: 10_000, max: 150 },
      { ms: 3_600_000, max: 3000 },
    ],
  },
  elevation: {
    inProgress: 5,
    windows: [
      { ms: 10_000, max: 400 },
      { ms: 3_600_000, max: 2000 },
    ],
  },
  search: {
    inProgress: 1,
    windows: [
      { ms: 1_000, max: 1 },
      { ms: 10_000, max: 10 },
      { ms: 3_600_000, max: 120 },
    ],
  },
};

/** NETW-6: `silence` fails when nothing (headers included) has arrived for `ms`; `total` when the answer is
 *  not complete within `ms`. */
export const TIMEOUTS: Record<Server, { readonly ms: number; readonly kind: 'silence' | 'total' }> = {
  map: { ms: 10_000, kind: 'silence' },
  elevation: { ms: 20_000, kind: 'silence' },
  search: { ms: 10_000, kind: 'total' },
};

/** NETW-9: the pause after a 429 without a Retry-After that the page can read. */
export const PAUSE_429_MS = 5_000;

/** STATE-2: how long a window must have held a needed request before the slowed notice shows. */
export const SLOWED_AFTER_MS = 2_000;

export type Outcome =
  | { readonly kind: 'ok'; readonly bytes: Uint8Array; header(name: string): string | null }
  /** 404 of a tile */
  | { readonly kind: 'not-published' }
  | {
      readonly kind: 'failed';
      readonly why: 'status' | 'timeout' | 'network' | 'offline';
      readonly status?: number;
    }
  /** cancelled, or no longer needed while it waited */
  | { readonly kind: 'dropped' };

export interface Ticket {
  readonly outcome: Promise<Outcome>;
  cancel(): void;
}

export interface RequestScheduler {
  /** Starts the request when the server's limits, windows and pause allow (NETW-4, NETW-9); the timeouts of
   *  NETW-6 run from its sending, on Platform.clock. `needed` is asked when the request could start; false drops it.
   *  Of the waiting requests of one server, a higher `priority` (default 0) is sent first, and of equal ones the
   *  older first. */
  request(r: { server: Server; url: string; needed?: () => boolean; priority?: number }): Ticket;
  /** True while a request has been held by a 10 s or 60 min window for 2 s or longer (STATE-2, D9 gap 6). */
  readonly slowed: ReadonlySignal<boolean>;
  pausedUntil(server: Server): Instant | null;
}

interface Request {
  readonly seq: number;
  readonly server: Server;
  readonly url: string;
  readonly needed: () => boolean;
  readonly priority: number;
  state: 'waiting' | 'sending' | 'ended';
  /** The instant from which a window has held it back without a break; null while none holds it. */
  heldSince: Instant | null;
  resolve(o: Outcome): void;
  /** Ends a request in progress (cancel or timeout); set while it is in progress. */
  abort: (() => void) | null;
}

interface ServerState {
  readonly queue: Request[];
  inProgress: number;
  /** The instants at which requests were started, ascending, back to the longest window. */
  readonly starts: Instant[];
  pauseUntil: Instant | null;
  pauseTimer: TimerId | null;
  windowTimer: { id: TimerId; at: Instant } | null;
  /** The first instant of the present spell in which no window holds the queue; null while one holds it. */
  freeSince: Instant | null;
}

const SERVERS: readonly Server[] = ['map', 'elevation', 'search'];

export function createRequestScheduler(ctx: AppContext): RequestScheduler {
  const { clock, net, busy } = ctx.platform;
  const connectivity = ctx.connectivity;
  const slowed = signal(false);
  let slowedTimer: { id: TimerId; at: Instant } | null = null;
  let seq = 0;

  const states = {} as Record<Server, ServerState>;
  for (const s of SERVERS) {
    states[s] = {
      queue: [],
      inProgress: 0,
      starts: [],
      pauseUntil: null,
      pauseTimer: null,
      windowTimer: null,
      freeSince: null,
    };
  }

  const longest = (server: Server): number => Math.max(...LIMITS[server].windows.map((w) => w.ms));

  /** The first instant at or after now at which a window lets the server start one more request. */
  const allowedAt = (server: Server, now: Instant): Instant => {
    const st = states[server];
    // Forget starts that no window reaches any more.
    const oldest = now - longest(server);
    let drop = 0;
    while (drop < st.starts.length && st.starts[drop]! <= oldest) drop++;
    if (drop > 0) st.starts.splice(0, drop);
    let at = now;
    for (const w of LIMITS[server].windows) {
      const from = now - w.ms;
      // starts in (now - w.ms, now]
      const first = firstAfter(st.starts, from);
      const count = st.starts.length - first;
      if (count >= w.max) at = Math.max(at, st.starts[st.starts.length - w.max]! + w.ms);
    }
    return at;
  };

  const windowBlocked = (server: Server, now: Instant): boolean =>
    states[server].queue.length > 0 && allowedAt(server, now) > now;

  const paused = (server: Server, now: Instant): boolean => {
    const until = states[server].pauseUntil;
    return until !== null && until > now;
  };

  const drop = (r: Request): void => {
    if (r.state === 'ended') return;
    r.state = 'ended';
    r.resolve({ kind: 'dropped' });
  };

  const removeFromQueue = (r: Request): void => {
    const q = states[r.server].queue;
    const at = q.indexOf(r);
    if (at >= 0) q.splice(at, 1);
  };

  const pause = (server: Server, ms: number): void => {
    const st = states[server];
    const until = clock.now() + ms;
    if (st.pauseUntil !== null && st.pauseUntil >= until) return;
    st.pauseUntil = until;
    if (st.pauseTimer !== null) clock.clearTimeout(st.pauseTimer);
    st.pauseTimer = clock.setTimeout(
      () => {
        st.pauseTimer = null;
        pump(server);
      },
      ms,
      `pause of ${SERVER_HOSTS[server]}`,
    );
  };

  const setWindowTimer = (server: Server, at: Instant): void => {
    const st = states[server];
    if (st.windowTimer?.at === at) return;
    if (st.windowTimer) clock.clearTimeout(st.windowTimer.id);
    const id = clock.setTimeout(
      () => {
        st.windowTimer = null;
        pump(server);
      },
      at - clock.now(),
      `request window of ${SERVER_HOSTS[server]}`,
    );
    st.windowTimer = { id, at };
  };

  const clearWindowTimer = (server: Server): void => {
    const st = states[server];
    if (st.windowTimer) clock.clearTimeout(st.windowTimer.id);
    st.windowTimer = null;
  };

  /** Classifies a whole answer (NETW-6) and starts a pause where NETW-9 asks for one. */
  const outcomeOf = (server: Server, response: NetResponse): Outcome => {
    const { status } = response;
    if (status >= 200 && status < 300) {
      return { kind: 'ok', bytes: response.bytes, header: (name) => response.header(name) };
    }
    if (status === 404 && server !== 'search') return { kind: 'not-published' };
    if (status === 429 || status === 503) {
      const wait = retryAfterMs(response.header('Retry-After'), clock.now());
      if (wait !== null) {
        if (wait > 0) pause(server, wait);
      } else if (status === 429) {
        pause(server, PAUSE_429_MS);
      }
    }
    return { kind: 'failed', why: 'status', status };
  };

  const start = (r: Request): void => {
    const st = states[r.server];
    const now = clock.now();
    st.starts.push(now);
    st.inProgress++;
    r.state = 'sending';
    r.heldSince = null;
    const controller = new AbortController();
    const timeout = TIMEOUTS[r.server];
    let timer: TimerId | null = null;
    let ending: (() => void) | null = null;
    const arm = (): void => {
      if (timer !== null) clock.clearTimeout(timer);
      timer = clock.setTimeout(
        () => {
          timer = null;
          if (r.state !== 'sending') return;
          end({ kind: 'failed', why: 'timeout' });
        },
        timeout.ms,
        `timeout of ${r.url}`,
      );
    };
    const disarm = (): void => {
      if (timer !== null) clock.clearTimeout(timer);
      timer = null;
    };
    /** Ends the request before the network has: the outcome now, the place when the network lets go. */
    const end = (o: Outcome): void => {
      disarm();
      r.state = 'ended';
      r.abort = null;
      r.resolve(o);
      // Until the network has taken the abort, the app's own work goes on (5.2): the place it frees
      // is given to the next request in the same instant.
      ending = busy.begin(`ending ${r.url}`);
      controller.abort();
    };
    r.abort = () => {
      if (r.state === 'sending') end({ kind: 'dropped' });
    };
    const settled = (): void => {
      st.inProgress--;
      ending?.();
      ending = null;
      pump(r.server);
    };
    const onProgress = timeout.kind === 'silence' ? (): void => void (r.state === 'sending' && arm()) : undefined;
    const response = net.get(
      r.url,
      onProgress ? { signal: controller.signal, onProgress } : { signal: controller.signal },
    );
    // After net.get: an answer due at the same instant as the timeout comes first (D5.1).
    arm();
    response.then(
      (res) => {
        if (r.state === 'sending') {
          disarm();
          r.state = 'ended';
          r.abort = null;
          r.resolve(outcomeOf(r.server, res));
        }
        settled();
      },
      () => {
        if (r.state === 'sending') {
          disarm();
          r.state = 'ended';
          r.abort = null;
          r.resolve({ kind: 'failed', why: connectivity.online.peek() ? 'network' : 'offline' });
        }
        settled();
      },
    );
  };

  // A request may be made from inside a pump (by `needed`, or by whoever an outcome calls): the servers to
  // pump are noted and pumped one after another, never inside each other.
  const dirty = new Set<Server>();
  let pumping = false;
  const pump = (server: Server): void => {
    dirty.add(server);
    if (pumping) return;
    pumping = true;
    try {
      for (let next = first(dirty); next !== null; next = first(dirty)) {
        dirty.delete(next);
        pumpOnce(next);
      }
    } finally {
      pumping = false;
    }
    evaluateSlowed();
  };

  const pumpOnce = (server: Server): void => {
    const st = states[server];
    const limits = LIMITS[server];
    for (;;) {
      const now = clock.now();
      if (st.queue.length === 0) {
        clearWindowTimer(server);
        break;
      }
      if (paused(server, now)) break; // the pause timer pumps again
      if (st.inProgress >= limits.inProgress) break; // an ending request pumps again
      const at = allowedAt(server, now);
      if (at > now) {
        setWindowTimer(server, at);
        break;
      }
      const r = st.queue.shift()!;
      if (!r.needed()) {
        drop(r);
        continue;
      }
      start(r);
    }
    // Within one instant the queue may be free of the windows for a moment (while the requests in progress
    // are at their limit) and held again: that is no break. A break is a spell of S without a hold.
    const now = clock.now();
    if (windowBlocked(server, now)) {
      const broken = st.freeSince !== null && st.freeSince < now;
      for (const r of st.queue) r.heldSince = broken ? now : (r.heldSince ?? now);
      st.freeSince = null;
    } else {
      st.freeSince ??= now;
    }
  };

  const evaluateSlowed = (): void => {
    const now = clock.now();
    let isSlowed = false;
    let next: Instant | null = null;
    for (const server of SERVERS) {
      if (!windowBlocked(server, now)) continue;
      for (const r of [...states[server].queue]) {
        if (r.heldSince === null) continue;
        const at = r.heldSince + SLOWED_AFTER_MS;
        if (at <= now) {
          if (r.needed()) isSlowed = true;
          else {
            removeFromQueue(r);
            drop(r);
          }
        } else if (next === null || at < next) next = at;
      }
    }
    if (slowed.peek() !== isSlowed) slowed.value = isSlowed;
    if (!isSlowed && next !== null) {
      if (slowedTimer?.at !== next) {
        if (slowedTimer) clock.clearTimeout(slowedTimer.id);
        const id = clock.setTimeout(
          () => {
            slowedTimer = null;
            evaluateSlowed();
          },
          next - now,
          'slowed notice',
        );
        slowedTimer = { id, at: next };
      }
    } else if (slowedTimer) {
      clock.clearTimeout(slowedTimer.id);
      slowedTimer = null;
    }
  };

  return {
    request({ server, url, needed, priority }): Ticket {
      let resolve!: (o: Outcome) => void;
      const outcome = new Promise<Outcome>((r) => {
        resolve = r;
      });
      const r: Request = {
        seq: seq++,
        server,
        url,
        needed: needed ?? (() => true),
        priority: priority ?? 0,
        state: 'waiting',
        heldSince: null,
        resolve,
        abort: null,
      };
      const q = states[server].queue;
      let at = q.length;
      while (at > 0 && q[at - 1]!.priority < r.priority) at--;
      q.splice(at, 0, r);
      pump(server);
      return {
        outcome,
        cancel(): void {
          if (r.state === 'waiting') {
            removeFromQueue(r);
            drop(r);
            pump(server);
          } else if (r.state === 'sending') {
            r.abort?.();
          }
        },
      };
    },
    slowed,
    pausedUntil(server: Server): Instant | null {
      return paused(server, clock.now()) ? states[server].pauseUntil : null;
    },
  };
}

function first<T>(set: Set<T>): T | null {
  for (const v of set) return v;
  return null;
}

/** The index of the first entry of an ascending list that is greater than `value`. */
function firstAfter(list: readonly number[], value: number): number {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (list[mid]! <= value) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** NETW-9: the wait that a Retry-After gives, in ms from now; null where it is absent or unreadable (on the web
 *  a cross-origin answer lets the page read it only where the server exposes it: D9 gap 7). */
export function retryAfterMs(value: string | null, now: Instant): number | null {
  if (value === null) return null;
  const text = value.trim();
  if (/^\d+$/.test(text)) return Number(text) * 1000;
  // Else an HTTP date, which names its day, month and zone in letters.
  if (!/[A-Za-z]/.test(text)) return null;
  const at = Date.parse(text);
  if (Number.isNaN(at)) return null;
  return Math.max(0, at - now);
}
