// The clock S (D5.2, openspec/STEPS.md section 5). `now()` changes only when the hook moves it.
// Nothing fires by itself in the future; a timer that is due at or before S fires by itself, in a
// task of its own, in the order (due, order).

import type { Instant } from '../core/types.ts';
import type { Busy, Clock, SimControl, SimTimer, TimerId } from './types.ts';

/** The distance of two ticks of `animate`, in ms of S. */
export const ANIMATE_STEP_MS = 16;

interface Entry {
  readonly id: TimerId;
  readonly due: Instant;
  readonly order: number;
  readonly label: string;
  readonly fn: () => void;
}

export interface SimClockOptions {
  /** S at the page load. */
  readonly start: Instant;
  /** Platform.nextOrder: timers and requests share it (5.4). */
  nextOrder(): number;
  readonly busy: Busy;
  /** Runs `fn` in a later task of real time. */
  macrotask(fn: () => void): void;
  /** Real milliseconds, for `stopwatch` only. */
  realNow(): number;
  /** Called when S or the set of waiting timers has changed. */
  onChange?(): void;
}

export class SimClock implements Clock, SimControl {
  private s: Instant;
  /** Sorted by (due, order). */
  private readonly timers: Entry[] = [];
  private readonly held = new Set<Entry>();
  private nextId = 1;
  private pumping = false;
  private readonly opts: SimClockOptions;

  constructor(opts: SimClockOptions) {
    this.opts = opts;
    this.s = opts.start;
  }

  // --- Clock ---

  now(): Instant {
    return this.s;
  }

  setTimeout(fn: () => void, ms: number, label?: string): TimerId {
    const delay = Number.isFinite(ms) && ms > 0 ? ms : 0;
    const entry: Entry = {
      id: this.nextId++,
      due: this.s + delay,
      order: this.opts.nextOrder(),
      label: label ?? 'timer',
      fn,
    };
    let at = this.timers.length;
    while (at > 0 && before(entry, this.timers[at - 1]!)) at--;
    this.timers.splice(at, 0, entry);
    this.changed();
    this.pump();
    return entry.id;
  }

  clearTimeout(id: TimerId): void {
    const at = this.timers.findIndex((t) => t.id === id);
    if (at < 0) return;
    const [entry] = this.timers.splice(at, 1);
    this.held.delete(entry!);
    this.changed();
  }

  animate(tick: (now: Instant) => boolean, label?: string): () => void {
    let stopped = false;
    let id: TimerId = 0;
    const step = (): void => {
      if (stopped) return;
      if (tick(this.s)) id = this.setTimeout(step, ANIMATE_STEP_MS, label ?? 'motion');
      else stopped = true;
    };
    id = this.setTimeout(step, ANIMATE_STEP_MS, label ?? 'motion');
    return () => {
      stopped = true;
      this.clearTimeout(id);
    };
  }

  stopwatch(): () => number {
    const from = this.opts.realNow();
    return () => this.opts.realNow() - from;
  }

  // --- SimControl ---

  moveTo(to: Instant, hold: boolean): void {
    if (to > this.s) this.s = to;
    if (hold) for (const t of this.timers) if (t.due === this.s) this.held.add(t);
    this.changed();
    this.pump();
  }

  release(belowOrder: number | null): void {
    for (const t of [...this.held]) if (belowOrder === null || t.order < belowOrder) this.held.delete(t);
    this.changed();
    this.pump();
  }

  next(): SimTimer | null {
    const t = this.timers[0];
    return t ? { due: t.due, order: t.order, label: t.label } : null;
  }

  dueCount(): number {
    let n = 0;
    for (const t of this.timers) {
      if (t.due > this.s) break;
      if (!this.held.has(t)) n++;
    }
    return n;
  }

  waiting(): SimTimer[] {
    return this.timers.map((t) => ({ due: t.due, order: t.order, label: t.label }));
  }

  /** Fires now, in this task, every timer that is due and not held, in order, also those that the fired ones
   *  set with no delay. For code that drives the clock synchronously (the fake platform). Returns their number. */
  runDue(): number {
    let n = 0;
    for (let t = this.firstDue(); t !== null; t = this.firstDue()) {
      this.take(t);
      n++;
      t.fn();
    }
    return n;
  }

  // --- firing ---

  private firstDue(): Entry | null {
    for (const t of this.timers) {
      if (t.due > this.s) break;
      if (!this.held.has(t)) return t;
    }
    return null;
  }

  private take(entry: Entry): void {
    this.timers.splice(this.timers.indexOf(entry), 1);
    this.changed();
  }

  /** One task per due timer; the busy token says that the clock itself has work to do (5.4). */
  private pump(): void {
    if (this.pumping) return;
    const first = this.firstDue();
    if (first === null) return;
    this.pumping = true;
    const done = this.opts.busy.begin(`timer: ${first.label}`);
    this.opts.macrotask(() => {
      this.pumping = false;
      const t = this.firstDue();
      try {
        if (t !== null) {
          this.take(t);
          t.fn();
        }
      } finally {
        this.pump();
        done();
      }
    });
  }

  private changed(): void {
    this.opts.onChange?.();
  }
}

function before(a: Entry, b: Entry): boolean {
  return a.due < b.due || (a.due === b.due && a.order < b.order);
}
