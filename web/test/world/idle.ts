/**
 * Idle and the advance of S (STEPS.md 5.2, 5.4, 5.5; architecture section 4).
 *
 * The app is idle when it holds no work token and no timer is due at or before S, across two
 * consecutive macrotasks (so that work started by a settling promise is seen). Every wait has a
 * limit of real time; at the limit it fails, naming the work that was still going on.
 */
import type { Work } from '../../src/ports/work';
import type { SimClock } from './sim-clock';

/** The labels of the work in progress; a token per begin. */
export class WorkTracker implements Work {
  private readonly tokens = new Map<number, string>();
  private next = 1;

  begin(label: string): () => void {
    const id = this.next++;
    this.tokens.set(id, label);
    return () => {
      this.tokens.delete(id);
    };
  }

  track<T>(label: string, promise: Promise<T>): Promise<T> {
    const end = this.begin(label);
    promise.then(end, end);
    return promise;
  }

  count(): number {
    return this.tokens.size;
  }

  labels(): string[] {
    return [...this.tokens.values()];
  }
}

/** How the waits read real time and yield a macrotask; Node tests give their own. */
export interface RealTime {
  now(): number;
  nextTask(): Promise<void>;
}

export const BROWSER_REAL_TIME: RealTime = {
  now: () => performance.now(),
  nextTask: () =>
    new Promise<void>((resolve) => {
      const channel = new MessageChannel();
      channel.port1.onmessage = () => {
        channel.port1.close();
        resolve();
      };
      channel.port2.postMessage(null);
    }),
};

/** STEPS.md 5.4: more due instants than this in one advance is a runaway timer. */
export const MAX_DUE_INSTANTS = 100_000;

export class Time {
  constructor(
    private readonly clock: SimClock,
    private readonly work: WorkTracker,
    private readonly real: RealTime = BROWSER_REAL_TIME,
  ) {}

  busy(): string[] {
    const labels = this.work.labels();
    if (this.clock.hasDue()) labels.push('timers due at S');
    return labels;
  }

  async idle(realTimeLimitMs: number): Promise<void> {
    const deadline = this.real.now() + realTimeLimitMs;
    let quiet = 0;
    for (;;) {
      await this.real.nextTask();
      if (this.work.count() === 0 && !this.clock.hasDue()) {
        quiet++;
        if (quiet >= 2) return;
      } else {
        quiet = 0;
      }
      if (this.real.now() > deadline) {
        throw new Error(`busy: ${this.busy().join(', ') || 'nothing (the limit came between two checks)'}`);
      }
    }
  }

  async advanceTo(target: number, realTimeLimitMs: number): Promise<void> {
    if (target < this.clock.now()) {
      throw new Error(`S is at ${this.clock.now()}, past ${target}`);
    }
    await this.idle(realTimeLimitMs);
    let instants = 0;
    for (;;) {
      const due = this.clock.nextDue();
      if (due === null || due > target) break;
      instants++;
      if (instants > MAX_DUE_INSTANTS) {
        throw new Error(`runaway: more than ${MAX_DUE_INSTANTS} due instants before ${target}`);
      }
      this.clock.setNow(Math.max(due, this.clock.now()));
      await this.idle(realTimeLimitMs);
    }
    this.clock.setNow(target);
    await this.idle(realTimeLimitMs);
  }

  advance(ms: number, realTimeLimitMs: number): Promise<void> {
    if (!(ms >= 0)) return Promise.reject(new Error(`cannot advance S by ${ms} ms`));
    return this.advanceTo(this.clock.now() + ms, realTimeLimitMs);
  }

  async advanceToNextDue(limit: number, realTimeLimitMs: number): Promise<number | null> {
    await this.idle(realTimeLimitMs);
    const due = this.clock.nextDue();
    if (due === null || due > limit) return null;
    this.clock.setNow(Math.max(due, this.clock.now()));
    await this.idle(realTimeLimitMs);
    return this.clock.now();
  }
}
