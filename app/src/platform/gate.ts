import type { TileAnswer, TileSource } from './port';

export interface Limits {
  readonly inProgress: number;
  /** At most `count` requests start in any `ms`, counted from the page load. */
  readonly rates: readonly { readonly count: number; readonly ms: number }[];
  /** A request fails when no data has arrived for this long (NETW-6). */
  readonly silenceMs: number;
}

/** NETW-4 and NETW-6, for the website */
export const LIMITS: Record<TileSource, Limits> = {
  map: {
    inProgress: 20,
    rates: [
      { count: 150, ms: 10_000 },
      { count: 3000, ms: 3_600_000 },
    ],
    silenceMs: 10_000,
  },
  elevation: {
    inProgress: 5,
    rates: [
      { count: 400, ms: 10_000 },
      { count: 2000, ms: 3_600_000 },
    ],
    silenceMs: 20_000,
  },
};

/** A 429 without `Retry-After` pauses the server for this long (NETW-9). */
const DEFAULT_PAUSE_MS = 5000;

interface Waiting {
  readonly url: string;
  readonly signal: AbortSignal;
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

  constructor(limits: Limits) {
    this.limits = limits;
  }

  get(url: string, signal: AbortSignal): Promise<TileAnswer> {
    return new Promise((resolve, reject) => {
      signal.throwIfAborted();
      const waiting: Waiting = {
        url,
        signal,
        answer: (answer) => {
          signal.removeEventListener('abort', drop);
          resolve(answer);
        },
      };
      const drop = () => {
        this.waiting.delete(waiting);
        reject(signal.reason);
      };
      signal.addEventListener('abort', drop, { once: true });
      this.waiting.add(waiting);
      this.pump();
    });
  }

  private pump(): void {
    clearTimeout(this.timer);
    for (const waiting of this.waiting) {
      if (this.inProgress >= this.limits.inProgress) return;
      const now = performance.now();
      const wait = this.waitFrom(now);
      if (wait > 0) {
        this.timer = setTimeout(() => this.pump(), wait);
        return;
      }
      this.waiting.delete(waiting);
      this.starts.push(now);
      waiting.answer(this.send(waiting));
    }
  }

  /** How long the next request still has to wait for a pause or a rate. */
  private waitFrom(now: number): number {
    const free = this.limits.rates.map(({ count, ms }) => {
      const start = this.starts.at(-count);
      return start === undefined ? 0 : start + ms + 1;
    });
    return Math.max(this.pausedUntil, ...free) - now;
  }

  private async send({ url, signal }: Waiting): Promise<TileAnswer> {
    this.inProgress++;
    const silent = new AbortController();
    const listen = () => setTimeout(() => silent.abort(), this.limits.silenceMs);
    let timer = listen();
    try {
      const response = await fetch(url, { signal: AbortSignal.any([signal, silent.signal]) });
      this.obeyPause(response);
      if (response.status === 404) return { kind: 'not published' };
      if (response.status !== 200 || !response.body) return { kind: 'unavailable' };
      const parts: Uint8Array<ArrayBuffer>[] = [];
      for (const reader = response.body.getReader(); ; ) {
        clearTimeout(timer);
        timer = listen();
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value);
      }
      return { kind: 'tile', data: await new Blob(parts).arrayBuffer() };
    } catch (error) {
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
