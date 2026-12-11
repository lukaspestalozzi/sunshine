/**
 * The network service: every request of the app to the servers of NET-3 goes through it, and it
 * hands each to the transport only when the server's limits allow (architecture section 4).
 *
 * - NET-3: only https addresses of the three servers; anything else is refused before sending.
 * - NET-11: after a 429, or a 503 with a readable `Retry-After`, no request goes to that server
 *   before the pause ends; requests needed meanwhile wait (they are not failed).
 * - WEB-22: per server, the started requests in every window stay within its limits; requests over a
 *   limit wait. A request counts when it is handed to the transport, whatever answers it then.
 * - NET-5: at most the server's number of requests in progress.
 * - NET-6: a request fails once no data has arrived for the server's time (map and elevation tiles),
 *   or when its answer is not complete in time (Photon), on S.
 * - Windows, pauses and the times given to the callers (`sentAt`) are on the monotonic clock
 *   (`elapsedClock`), so that setting the device's clock neither holds requests back nor shortens a
 *   pause (architecture D64); only a `Retry-After` date is read against the wall clock.
 * - A request whose signal aborts while it waits is dropped unsent; while in progress, it is
 *   cancelled. Waiting requests start by priority (higher first), then in the order asked.
 * - MAP-12: `slowed()` is true while a start window has held a needed request back for 2 s or
 *   longer. Only the windows count, not NET-5 or a server's pause (architecture D73, once G1).
 *
 * The service holds no work token: waiting for S, for a window, for a server or for the rest of a
 * body is not work (STEPS.md 5.2), and a body that has arrived is read in microtasks.
 */
import type { Clock, TimerHandle } from '../../ports/clock';
import { elapsedClock } from '../../ports/clock';
import type { Unsubscribe } from '../../ports/device';
import type { HttpTransport } from '../../ports/transport';
import { isTimeoutReason, timeoutReason } from '../../ports/transport';
import { pauseEnd } from './retry-after';
import type { ServerHost, ServerPolicy } from './servers';
import { SERVER_HOSTS, SERVER_POLICIES, SLOWED_AFTER_MS, serverOf } from './servers';
import { StartWindows } from './start-windows';

export interface NetworkRequest {
  /** An https address on a server of NET-3. */
  readonly url: string;
  /** Higher starts first among the server's waiting requests; default 0. */
  readonly priority?: number;
  /** Abort: a waiting request is dropped unsent, one in progress is cancelled. */
  readonly signal?: AbortSignal;
  /** Called when the request is handed to the transport (it then counts as sent, STEPS.md 5.4). */
  readonly onSent?: (sentAt: number) => void;
}

export type NetworkResult =
  /** An answer with its whole body; any status, 4xx and 5xx included (NET-9 is the caller's). */
  | {
      readonly outcome: 'answered';
      readonly status: number;
      readonly headers: ReadonlyMap<string, string>;
      readonly body: Uint8Array;
      readonly sentAt: number;
    }
  /** No answer: a network error, or the timeout of NET-6. */
  | { readonly outcome: 'failed'; readonly reason: 'network' | 'timeout'; readonly sentAt: number }
  /** Aborted while in progress. */
  | { readonly outcome: 'cancelled'; readonly sentAt: number }
  /** Aborted before it was sent: it never reached the transport. */
  | { readonly outcome: 'dropped' };

export interface NetworkService {
  /** Never rejects for a server's answer or failure; rejects only for an address that NET-3 forbids. */
  request(request: NetworkRequest): Promise<NetworkResult>;
  /** MAP-12, WEB-22: a start window has held a needed request back for 2 s or longer. */
  slowed(): boolean;
  onSlowedChange(listener: (slowed: boolean) => void): Unsubscribe;
  /** NET-11: the end of the server's pause (monotonic clock), or null when it is not paused. */
  pausedUntil(host: ServerHost): number | null;
  /** Requests of the server that wait to be sent. */
  waiting(host: ServerHost): number;
  /** Requests of the server in progress. */
  inProgress(host: ServerHost): number;
}

export interface NetworkDeps {
  readonly clock: Clock;
  readonly transport: HttpTransport;
  /** The limits per server; SERVER_POLICIES unless a test gives others. */
  readonly policies?: Readonly<Record<ServerHost, ServerPolicy>>;
}

interface Entry {
  readonly seq: number;
  readonly url: string;
  readonly priority: number;
  readonly signal: AbortSignal | undefined;
  readonly onSent: ((sentAt: number) => void) | undefined;
  readonly resolve: (result: NetworkResult) => void;
  /** Since when a start window has held it back without a break; null while none does. */
  windowHeldSince: number | null;
  detach: () => void;
}

interface HostState {
  readonly host: ServerHost;
  readonly policy: ServerPolicy;
  readonly windows: StartWindows;
  readonly waiting: Entry[];
  inProgress: number;
  pausedUntil: number;
  timer: TimerHandle | null;
}

export function createNetworkService(deps: NetworkDeps): NetworkService {
  const { transport } = deps;
  const wall = deps.clock;
  const clock = elapsedClock(wall);
  const policies = deps.policies ?? SERVER_POLICIES;
  const hosts = new Map<ServerHost, HostState>();
  for (const host of SERVER_HOSTS) {
    const policy = policies[host];
    hosts.set(host, {
      host,
      policy,
      windows: new StartWindows(policy.windows),
      waiting: [],
      inProgress: 0,
      pausedUntil: Number.NEGATIVE_INFINITY,
      timer: null,
    });
  }
  const slowedListeners = new Set<(slowed: boolean) => void>();
  let slowed = false;
  let nextSeq = 1;

  function state(host: ServerHost): HostState {
    return hosts.get(host) as HostState;
  }

  function enqueue(s: HostState, entry: Entry): void {
    // Sorted by priority (higher first), then by arrival.
    let i = s.waiting.length;
    while (i > 0 && (s.waiting[i - 1] as Entry).priority < entry.priority) i--;
    s.waiting.splice(i, 0, entry);
  }

  function pump(s: HostState): void {
    const now = clock.now();
    if (s.timer !== null) {
      clock.clearTimeout(s.timer);
      s.timer = null;
    }
    let wakeAt = Number.POSITIVE_INFINITY;
    if (s.pausedUntil > now) {
      for (const entry of s.waiting) entry.windowHeldSince = null;
      wakeAt = s.pausedUntil;
    } else {
      while (s.waiting.length > 0 && s.inProgress < s.policy.maxInProgress && s.windows.capacity(now) > 0) {
        start(s, s.waiting.shift() as Entry, now);
      }
      if (s.waiting.length > 0) {
        const capacity = s.windows.capacity(now);
        // The first `capacity` waiting requests wait only for NET-5; the rest wait for a window.
        s.waiting.forEach((entry, i) => {
          if (i < capacity) entry.windowHeldSince = null;
          else entry.windowHeldSince ??= now;
        });
        if (capacity === 0) wakeAt = s.windows.nextAllowedAt(now);
        for (const entry of s.waiting) {
          if (entry.windowHeldSince !== null && entry.windowHeldSince + SLOWED_AFTER_MS > now) {
            wakeAt = Math.min(wakeAt, entry.windowHeldSince + SLOWED_AFTER_MS);
          }
        }
      }
    }
    if (wakeAt !== Number.POSITIVE_INFINITY) {
      s.timer = clock.setTimeout(() => {
        s.timer = null;
        pump(s);
      }, wakeAt - now);
    }
    updateSlowed(now);
  }

  function updateSlowed(now: number): void {
    let next = false;
    for (const s of hosts.values()) {
      for (const entry of s.waiting) {
        if (entry.windowHeldSince !== null && now - entry.windowHeldSince >= SLOWED_AFTER_MS) next = true;
      }
    }
    if (next === slowed) return;
    slowed = next;
    for (const listener of [...slowedListeners]) listener(slowed);
  }

  function start(s: HostState, entry: Entry, now: number): void {
    entry.detach();
    entry.windowHeldSince = null;
    s.inProgress++;
    s.windows.record(now);
    const sending = send(s, entry, now);
    entry.onSent?.(now);
    void sending.then((result) => {
      s.inProgress--;
      entry.resolve(result);
      pump(s);
    });
  }

  async function send(s: HostState, entry: Entry, sentAt: number): Promise<NetworkResult> {
    const controller = new AbortController();
    const { timeout } = s.policy;
    let timer: TimerHandle | null = null;
    const disarm = () => {
      if (timer !== null) clock.clearTimeout(timer);
      timer = null;
    };
    const arm = () => {
      disarm();
      timer = clock.setTimeout(() => {
        timer = null;
        controller.abort(timeoutReason());
      }, timeout.ms);
    };
    const onCallerAbort = () => controller.abort(entry.signal?.reason);
    entry.signal?.addEventListener('abort', onCallerAbort, { once: true });
    arm();
    try {
      const answer = await transport.send({ url: entry.url }, controller.signal);
      if (timeout.kind === 'inactivity') arm();
      // A `Retry-After` date names an instant of the wall clock: the pause lasts until then.
      const wallNow = wall.now();
      const end = pauseEnd(answer.status, answer.headers, wallNow);
      const pause = end === null ? null : clock.now() + (end - wallNow);
      if (pause !== null && pause > s.pausedUntil) s.pausedUntil = pause;
      const body = await readAll(answer.body, controller.signal, () => {
        if (timeout.kind === 'inactivity') arm();
      });
      return { outcome: 'answered', status: answer.status, headers: answer.headers, body, sentAt };
    } catch (error) {
      if (controller.signal.aborted) {
        return isTimeoutReason(controller.signal.reason)
          ? { outcome: 'failed', reason: 'timeout', sentAt }
          : { outcome: 'cancelled', sentAt };
      }
      void error;
      return { outcome: 'failed', reason: 'network', sentAt };
    } finally {
      disarm();
      entry.signal?.removeEventListener('abort', onCallerAbort);
    }
  }

  return {
    request(request) {
      const host = serverOf(request.url);
      if (host === null) {
        return Promise.reject(new Error(`NET-3: the app may not request ${request.url}`));
      }
      if (request.signal?.aborted === true) return Promise.resolve({ outcome: 'dropped' });
      const s = state(host);
      return new Promise<NetworkResult>((resolve) => {
        const entry: Entry = {
          seq: nextSeq++,
          url: request.url,
          priority: request.priority ?? 0,
          signal: request.signal,
          onSent: request.onSent,
          resolve,
          windowHeldSince: null,
          detach: () => undefined,
        };
        if (request.signal !== undefined) {
          const signal = request.signal;
          const onAbort = () => {
            const i = s.waiting.indexOf(entry);
            if (i < 0) return;
            s.waiting.splice(i, 1);
            resolve({ outcome: 'dropped' });
            pump(s);
          };
          signal.addEventListener('abort', onAbort, { once: true });
          entry.detach = () => signal.removeEventListener('abort', onAbort);
        }
        enqueue(s, entry);
        pump(s);
      });
    },
    slowed: () => slowed,
    onSlowedChange(listener) {
      slowedListeners.add(listener);
      return () => slowedListeners.delete(listener);
    },
    pausedUntil(host) {
      const until = state(host).pausedUntil;
      return until > clock.now() ? until : null;
    },
    waiting: (host) => state(host).waiting.length,
    inProgress: (host) => state(host).inProgress,
  };
}

/** Reads a body to its end, calling `onData` at each chunk; rejects when `signal` aborts. */
async function readAll(
  body: ReadableStream<Uint8Array> | null,
  signal: AbortSignal,
  onData: () => void,
): Promise<Uint8Array> {
  if (body === null) return new Uint8Array(0);
  const reader = body.getReader();
  const onAbort = () => void reader.cancel(signal.reason).catch(() => undefined);
  signal.addEventListener('abort', onAbort, { once: true });
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      if (signal.aborted) throw signal.reason;
      const { done, value } = await reader.read();
      if (signal.aborted) throw signal.reason;
      if (done) break;
      chunks.push(value);
      length += value.byteLength;
      onData();
    }
  } finally {
    signal.removeEventListener('abort', onAbort);
    reader.releaseLock();
  }
  if (chunks.length === 1) return chunks[0] as Uint8Array;
  const all = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    all.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return all;
}
