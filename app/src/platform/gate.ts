import { type ReadonlySignal, signal } from '@preact/signals';
import type { TileAnswer, TileSource } from './port';

export interface Limits {
  readonly inProgress: number;
  /** At most `count` requests start in any `ms`, counted from the page load. One that finds no network doesn't count. */
  readonly rates: readonly { readonly count: number; readonly ms: number }[];
  /** A request fails when no data has arrived for this long, or when its answer isn't complete by then (NETW-6). */
  readonly timeoutMs: number;
  readonly mustBeComplete?: boolean;
}

/** NETW-4 and NETW-6, for the website */
export const LIMITS: Record<TileSource | 'search', Limits> = {
  map: {
    inProgress: 20,
    rates: [
      { count: 150, ms: 10_000 },
      { count: 3000, ms: 3_600_000 },
    ],
    timeoutMs: 10_000,
  },
  elevation: {
    inProgress: 5,
    rates: [
      { count: 400, ms: 10_000 },
      { count: 2000, ms: 3_600_000 },
    ],
    timeoutMs: 20_000,
  },
  // Its server allows 1200 requests a minute.
  winter: {
    inProgress: 20,
    rates: [{ count: 900, ms: 60_000 }],
    timeoutMs: 10_000,
  },
  search: {
    inProgress: 1,
    rates: [
      { count: 1, ms: 1000 },
      { count: 10, ms: 10_000 },
      { count: 120, ms: 3_600_000 },
    ],
    timeoutMs: 10_000,
    mustBeComplete: true,
  },
};

/** The website says that its rates slow it down once they have held a request back for this long (STATE-2). */
const SLOWED_MS = 2000;

/** A 429 without `Retry-After` pauses the server for this long (NETW-9). */
const DEFAULT_PAUSE_MS = 5000;

interface Waiting {
  readonly url: string;
  readonly signal: AbortSignal;
  readonly since: number;
  readonly answer: (answer: Promise<TileAnswer>) => void;
}

/** The website's gate to one server. */
export class Gate {
  private readonly limits: Limits;
  private readonly waiting = new Set<Waiting>();
  private readonly starts: number[] = [];
  private inProgress = 0;
  private pausedUntil = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** Since when the rates have held the waiting requests back. They let single ones through in between. */
  private heldSince: number | undefined;
  private slowedTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly slowed = signal(false);

  constructor(limits: Limits) {
    this.limits = limits;
  }

  /** Whether the rates have held a request back for 2 s that is still needed. */
  get isSlowed(): ReadonlySignal<boolean> {
    return this.slowed;
  }

  get(url: string, signal: AbortSignal): Promise<TileAnswer> {
    return new Promise((resolve, reject) => {
      signal.throwIfAborted();
      const waiting: Waiting = {
        url,
        signal,
        since: performance.now(),
        answer: (answer) => {
          signal.removeEventListener('abort', drop);
          resolve(answer);
        },
      };
      const drop = () => {
        this.waiting.delete(waiting);
        this.watchRates();
        reject(signal.reason);
      };
      signal.addEventListener('abort', drop, { once: true });
      this.waiting.add(waiting);
      this.pump();
    });
  }

  private pump(): void {
    this.sendWaiting();
    this.watchRates();
  }

  private sendWaiting(): void {
    clearTimeout(this.timer);
    for (const waiting of this.waiting) {
      if (this.inProgress >= this.limits.inProgress) return;
      const now = performance.now();
      const wait = Math.max(this.pausedUntil, this.freeFrom()) - now;
      if (wait > 0) {
        // A longer wait than a timer can hold would fire at once.
        this.timer = setTimeout(() => this.pump(), Math.min(wait, 2 ** 31 - 1));
        return;
      }
      this.waiting.delete(waiting);
      this.starts.push(now);
      waiting.answer(this.send(waiting, now));
    }
  }

  /** When the rates allow the next request. */
  private freeFrom(): number {
    const free = this.limits.rates.map(({ count, ms }) => {
      const start = this.starts.at(-count);
      return start === undefined ? 0 : start + ms + 1;
    });
    return Math.max(...free);
  }

  private watchRates(): void {
    clearTimeout(this.slowedTimer);
    const now = performance.now();
    const [first] = this.waiting;
    if (!first || this.freeFrom() <= now) {
      this.heldSince = undefined;
      this.slowed.value = false;
      return;
    }
    this.heldSince ??= now;
    // The first request has waited the longest.
    const left = Math.max(first.since, this.heldSince) + SLOWED_MS - now;
    this.slowed.value = left <= 0;
    if (left > 0) this.slowedTimer = setTimeout(() => this.watchRates(), left);
  }

  private async send({ url, signal }: Waiting, start: number): Promise<TileAnswer> {
    this.inProgress++;
    const silent = new AbortController();
    const listen = () => setTimeout(() => silent.abort(), this.limits.timeoutMs);
    let timer = listen();
    try {
      const response = await fetch(url, { signal: AbortSignal.any([signal, silent.signal]) });
      this.obeyPause(response);
      if (response.status === 404) return { kind: 'not published' };
      if (response.status !== 200 || !response.body) return { kind: 'unavailable' };
      const parts: Uint8Array<ArrayBuffer>[] = [];
      for (const reader = response.body.getReader(); ; ) {
        if (!this.limits.mustBeComplete) {
          clearTimeout(timer);
          timer = listen();
        }
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value);
      }
      return { kind: 'tile', from: 'network', data: await new Blob(parts).arrayBuffer() };
    } catch (error) {
      // Else the repeats without a network would use up the limit for the time after its return.
      if (error instanceof TypeError && navigator.onLine === false) this.starts.splice(this.starts.indexOf(start), 1);
      signal.throwIfAborted();
      // `fetch` reports every trouble on the way as a TypeError.
      if (error instanceof TypeError || silent.signal.aborted) return { kind: 'unavailable' };
      throw error;
    } finally {
      clearTimeout(timer);
      // An answer that nobody reads to its end must not go on in the background.
      silent.abort();
      this.inProgress--;
      this.pump();
    }
  }

  /** NETW-9. The browser hides `Retry-After` unless the server allows the page to read it. */
  private obeyPause(response: Response): void {
    if (response.status !== 429 && response.status !== 503) return;
    const asked = retryAfterMs(response.headers.get('Retry-After'));
    const pause = asked ?? (response.status === 429 ? DEFAULT_PAUSE_MS : 0);
    this.pausedUntil = Math.max(this.pausedUntil, performance.now() + pause);
  }
}

/** Seconds or a date (RFC 9110). */
function retryAfterMs(value: string | null): number | undefined {
  if (value === null) return undefined;
  if (/^\d+$/.test(value)) return Number(value) * 1000;
  const date = Date.parse(value);
  return Number.isNaN(date) ? undefined : date - Date.now();
}

/** The text of an answer to a search. For a search, every other answer is a failure (NETW-6). */
export const textOf = (answer: TileAnswer) => (answer.kind === 'tile' ? new TextDecoder().decode(answer.data) : null);
