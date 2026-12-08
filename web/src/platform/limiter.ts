// The request limiter of one server (NET-5, WEB-22, NET-11): at most `maxInFlight` requests in
// progress, at most `max` started requests in any window of `ms`, and pauses when the server asks
// for them. Requests wait in order; a waiting request whose signal aborts is dropped unsent. A
// request held back by a window for more than 2 s makes the limiter "slowed" (MAP-12, WEB-22).

export interface Clock {
  now(): number;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

export const systemClock: Clock = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimeout: (h) => globalThis.clearTimeout(h as ReturnType<typeof setTimeout>),
};

export interface Window {
  ms: number;
  max: number;
}

export interface LimiterOptions {
  maxInFlight: number;
  windows: Window[];
  clock?: Clock;
  /** How long a window may hold a request back before the limiter counts as slowed (WEB-22: 2 s). */
  slowAfterMs?: number;
  onSlowedChange?: (slowed: boolean) => void;
}

interface Entry {
  start: () => void;
  reject: (e: unknown) => void;
  signal?: AbortSignal;
  onAbort?: () => void;
  /** When a window first held this request back. */
  heldSince: number | null;
}

export class AbortedError extends Error {
  constructor() {
    super('aborted');
    this.name = 'AbortError';
  }
}

/** The limits of WEB-22 and NET-5 for tiles.mapterhorn.com. */
export const MAPTERHORN_LIMITS: LimiterOptions = {
  maxInFlight: 5,
  windows: [
    { ms: 10_000, max: 150 },
    { ms: 3_600_000, max: 2000 },
  ],
};

export class RequestLimiter {
  private readonly clock: Clock;
  private readonly queue: Entry[] = [];
  private readonly starts: number[] = [];
  private inFlight = 0;
  private pausedUntil = 0;
  private timer: unknown = null;
  private timerAt = Infinity;
  private slowedNow = false;
  private readonly longest: number;
  /** Called each time a window or a pause holds the waiting requests back (`held` turns true). */
  onHeld: (() => void) | null = null;
  private holding = false;

  constructor(private readonly opts: LimiterOptions) {
    this.clock = opts.clock ?? systemClock;
    this.longest = Math.max(0, ...opts.windows.map((w) => w.ms));
  }

  /** Requests in progress. */
  get active(): number {
    return this.inFlight;
  }

  /** Requests waiting. */
  get waiting(): number {
    return this.queue.length;
  }

  /**
   * Whether a waiting request is held back by a window or a pause (NET-11, WEB-22), not only by
   * the requests in progress.
   */
  get held(): boolean {
    return this.holding && this.queue.length > 0;
  }

  /** Whether a window has held a waiting request back for more than the slow threshold. */
  get slowed(): boolean {
    return this.slowedNow;
  }

  /**
   * Runs a request when the limits allow it. The task's promise settles the returned one. A signal
   * that aborts while the request waits drops it unsent (rejecting with an AbortError).
   */
  run<T>(task: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      if (signal?.aborted) {
        reject(new AbortedError());
        return;
      }
      const entry: Entry = {
        heldSince: null,
        signal,
        reject,
        start: () => {
          this.inFlight++;
          this.starts.push(this.clock.now());
          let p: Promise<T>;
          try {
            p = task();
          } catch (e) {
            p = Promise.reject(e);
          }
          p.then(resolve, reject).finally(() => {
            this.inFlight--;
            this.pump();
          });
        },
      };
      if (signal) {
        entry.onAbort = () => {
          const i = this.queue.indexOf(entry);
          if (i >= 0) {
            this.queue.splice(i, 1);
            reject(new AbortedError());
            this.pump();
          }
        };
        signal.addEventListener('abort', entry.onAbort, { once: true });
      }
      this.queue.push(entry);
      this.pump();
    });
  }

  /** Pauses every request to the server until the given time (NET-11). */
  pauseUntil(time: number): void {
    if (time > this.pausedUntil) this.pausedUntil = time;
    this.pump();
  }

  /** Earliest time at which the windows allow another start (now if they allow one now). */
  private windowFree(now: number): number {
    while (this.starts.length && this.starts[0] <= now - this.longest) this.starts.shift();
    let at = now;
    for (const w of this.opts.windows) {
      let count = 0;
      for (let i = this.starts.length - 1; i >= 0 && this.starts[i] > now - w.ms; i--) count++;
      if (count >= w.max) {
        // The start that must leave the window: the max-th most recent.
        const leaving = this.starts[this.starts.length - w.max];
        at = Math.max(at, leaving + w.ms);
      }
    }
    return at;
  }

  private schedule(at: number): void {
    if (this.timer !== null && this.timerAt <= at) return;
    if (this.timer !== null) this.clock.clearTimeout(this.timer);
    this.timerAt = at;
    this.timer = this.clock.setTimeout(() => {
      this.timer = null;
      this.timerAt = Infinity;
      this.pump();
    }, Math.max(0, at - this.clock.now()));
  }

  private pump(): void {
    const now = this.clock.now();
    this.holding = false;
    while (this.queue.length && this.inFlight < this.opts.maxInFlight) {
      if (now < this.pausedUntil) {
        this.schedule(this.pausedUntil);
        this.hold();
        break;
      }
      const free = this.windowFree(now);
      if (free > now) {
        for (const e of this.queue) if (e.heldSince === null) e.heldSince = now;
        this.schedule(free);
        this.hold();
        break;
      }
      const e = this.queue.shift()!;
      if (e.signal && e.onAbort) e.signal.removeEventListener('abort', e.onAbort);
      e.start();
    }
    this.updateSlowed(now);
  }

  private hold(): void {
    this.holding = true;
    this.onHeld?.();
  }

  private updateSlowed(now: number): void {
    const limit = this.opts.slowAfterMs ?? 2000;
    let slowed = false;
    let next = Infinity;
    for (const e of this.queue) {
      if (e.heldSince === null) continue;
      if (now - e.heldSince > limit) slowed = true;
      else next = Math.min(next, e.heldSince + limit + 1);
    }
    if (next < Infinity) this.schedule(next);
    if (slowed !== this.slowedNow) {
      this.slowedNow = slowed;
      this.opts.onSlowedChange?.(slowed);
    }
  }
}
