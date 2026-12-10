/**
 * Helpers of the unit tests: the e2e build's simulated clock and idle tracker, run in Node, and a
 * scriptable transport that answers on S.
 */
import type { HttpTransport, TransportAnswer, TransportRequest } from '../../src/ports/transport';
import { TransportError } from '../../src/ports/transport';
import { Time, WorkTracker } from '../world/idle';
import { SimClock } from '../world/sim-clock';

/** 2025-12-21 12:00 in Zurich: the scenarios' default start (STEPS.md 4.1). */
export const START = Date.UTC(2025, 11, 21, 11, 0, 0);

export interface SimTime {
  readonly clock: SimClock;
  readonly work: WorkTracker;
  readonly time: Time;
  /** STEPS.md 5.4 with a generous real-time limit. */
  readonly advance: (ms: number) => Promise<void>;
  readonly advanceTo: (t: number) => Promise<void>;
  readonly idle: () => Promise<void>;
}

export function simTime(start = START): SimTime {
  const clock = new SimClock(start, (run) => setImmediate(run));
  const work = new WorkTracker();
  const time = new Time(clock, work, {
    now: () => performance.now(),
    nextTask: () => new Promise((resolve) => setImmediate(resolve)),
  });
  return {
    clock,
    work,
    time,
    advance: (ms) => time.advance(ms, 10_000),
    advanceTo: (t) => time.advanceTo(t, 10_000),
    idle: () => time.idle(10_000),
  };
}

/** How the fake server answers one request. */
export type Reply =
  | {
      readonly status?: number;
      readonly headers?: Record<string, string>;
      readonly body?: string;
      /** The answer's headers arrive this long after sending. */
      readonly delayMs?: number;
      /** Body chunks, each this long after the headers (NET-6's inactivity). */
      readonly chunks?: readonly { readonly afterMs: number; readonly data: string }[];
    }
  | 'hold'
  | 'network-error';

export interface SentRequest {
  readonly url: string;
  readonly sentAt: number;
  /** Requests of the same host in progress right after this one was sent, this one included. */
  readonly inProgress: number;
  end: { readonly at: number; readonly how: 'answered' | 'failed' | 'aborted'; readonly reason?: unknown } | null;
}

/** A transport whose answers a function decides, on the simulated clock. */
export class FakeTransport implements HttpTransport {
  readonly sent: SentRequest[] = [];

  constructor(
    private readonly clock: SimClock,
    public reply: (url: string, index: number) => Reply = () => ({}),
  ) {}

  hostOf(url: string): string {
    return new URL(url).hostname;
  }

  inProgress(host: string): number {
    return this.sent.filter((s) => this.hostOf(s.url) === host && s.end === null).length;
  }

  maxInProgress(host: string): number {
    return Math.max(0, ...this.sent.filter((s) => this.hostOf(s.url) === host).map((s) => s.inProgress));
  }

  sentTo(host: string): SentRequest[] {
    return this.sent.filter((s) => this.hostOf(s.url) === host);
  }

  send(request: TransportRequest, signal: AbortSignal): Promise<TransportAnswer> {
    const record: SentRequest = { url: request.url, sentAt: this.clock.now(), inProgress: 0, end: null };
    this.sent.push(record);
    (record as { inProgress: number }).inProgress = this.inProgress(this.hostOf(request.url));
    const reply = this.reply(request.url, this.sent.length - 1);
    return new Promise<TransportAnswer>((resolve, reject) => {
      const timers: number[] = [];
      let streamController: ReadableStreamDefaultController<Uint8Array> | null = null;
      const finish = (how: 'answered' | 'failed' | 'aborted', reason?: unknown) => {
        if (record.end === null) record.end = { at: this.clock.now(), how, reason };
      };
      signal.addEventListener(
        'abort',
        () => {
          for (const t of timers) this.clock.clearTimeout(t);
          finish('aborted', signal.reason);
          streamController?.error(signal.reason);
          reject(signal.reason as Error);
        },
        { once: true },
      );
      if (reply === 'hold') return;
      if (reply === 'network-error') {
        finish('failed');
        reject(new TransportError('network error'));
        return;
      }
      const deliver = () => {
        const encoder = new TextEncoder();
        const chunks = reply.chunks ?? (reply.body === undefined ? [] : [{ afterMs: 0, data: reply.body }]);
        const body = new ReadableStream<Uint8Array>({
          start: (controller) => {
            streamController = controller;
            if (chunks.length === 0) {
              finish('answered');
              controller.close();
              return;
            }
            chunks.forEach((chunk, i) => {
              const push = () => {
                controller.enqueue(encoder.encode(chunk.data));
                if (i === chunks.length - 1) {
                  finish('answered');
                  controller.close();
                }
              };
              if (chunk.afterMs === 0) push();
              else timers.push(this.clock.setTimeout(push, chunk.afterMs));
            });
          },
        });
        resolve({ status: reply.status ?? 200, headers: new Map(Object.entries(reply.headers ?? {})), body });
      };
      if ((reply.delayMs ?? 0) > 0) timers.push(this.clock.setTimeout(deliver, reply.delayMs ?? 0));
      else deliver();
    });
  }
}

export const MAP = (z: number, x: number, y: number) => `https://tile.opentopomap.org/${z}/${x}/${y}.png`;
export const DEM = (z: number, x: number, y: number) => `https://tiles.mapterhorn.com/${z}/${x}/${y}.webp`;
export const SEARCH = (q: string) =>
  `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&lat=46.7&lon=7.9&limit=10`;
