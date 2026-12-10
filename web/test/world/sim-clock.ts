/**
 * The simulated clock S of the e2e build (STEPS.md 5.1, 5.4; architecture section 4). S stands
 * still unless the tests move it. Timers form a heap ordered by (due, order of setting); a timer due
 * at or before S runs at once, one per macrotask of a MessageChannel pump, so that work which yields
 * with a zero delay goes on and microtasks settle between timers.
 */
import type { Clock, TimerHandle } from '../../src/ports/clock';

interface Timer {
  readonly due: number;
  readonly order: number;
  readonly fn: () => void;
  cancelled: boolean;
}

export class SimClock implements Clock {
  private s: number;
  private readonly heap: Timer[] = [];
  private readonly live = new Map<TimerHandle, Timer>();
  private nextOrder = 1;
  private pumpPending = false;
  private readonly channel: MessageChannel | null;

  /** `schedule` runs the pump on the next macrotask; tests in Node pass their own. */
  constructor(
    start: number,
    private readonly schedule: ((run: () => void) => void) | null = null,
  ) {
    this.s = start;
    if (schedule === null) {
      this.channel = new MessageChannel();
      this.channel.port1.onmessage = () => this.pump();
    } else {
      this.channel = null;
    }
  }

  now(): number {
    return this.s;
  }

  setTimeout(fn: () => void, ms: number): TimerHandle {
    const delay = Number.isFinite(ms) ? Math.max(0, ms) : 0;
    const timer: Timer = { due: this.s + delay, order: this.nextOrder++, fn, cancelled: false };
    this.push(timer);
    this.live.set(timer.order, timer);
    if (timer.due <= this.s) this.requestPump();
    return timer.order;
  }

  clearTimeout(handle: TimerHandle): void {
    const timer = this.live.get(handle);
    if (timer === undefined) return;
    timer.cancelled = true;
    this.live.delete(handle);
  }

  /** Whether a timer is due at or before S, or the pump has yet to run. */
  hasDue(): boolean {
    this.dropCancelled();
    const head = this.heap[0];
    return this.pumpPending || (head !== undefined && head.due <= this.s);
  }

  /** The earliest due instant of a live timer, or null. */
  nextDue(): number | null {
    this.dropCancelled();
    return this.heap[0]?.due ?? null;
  }

  /** Live timers (for the tests of the harness). */
  pendingTimers(): number {
    return this.live.size;
  }

  /** Moves S to `t` (never backwards); the timers due then run on the pump. */
  setNow(t: number): void {
    if (t < this.s) throw new Error(`S cannot move back from ${this.s} to ${t}`);
    this.s = t;
    if (this.hasDue()) this.requestPump();
  }

  private requestPump(): void {
    if (this.pumpPending) return;
    this.pumpPending = true;
    if (this.schedule !== null) this.schedule(() => this.pump());
    else this.channel?.port2.postMessage(null);
  }

  private pump(): void {
    this.pumpPending = false;
    this.dropCancelled();
    const head = this.heap[0];
    if (head === undefined || head.due > this.s) return;
    this.pop();
    this.live.delete(head.order);
    // The next due timer runs on its own macrotask, also when this one throws.
    if (this.heap.length > 0 && (this.heap[0] as Timer).due <= this.s) this.requestPump();
    head.fn();
  }

  private dropCancelled(): void {
    while (this.heap.length > 0 && (this.heap[0] as Timer).cancelled) this.pop();
  }

  private static before(a: Timer, b: Timer): boolean {
    return a.due < b.due || (a.due === b.due && a.order < b.order);
  }

  private push(timer: Timer): void {
    const heap = this.heap;
    heap.push(timer);
    let i = heap.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!SimClock.before(heap[i] as Timer, heap[parent] as Timer)) break;
      [heap[i], heap[parent]] = [heap[parent] as Timer, heap[i] as Timer];
      i = parent;
    }
  }

  private pop(): Timer | undefined {
    const heap = this.heap;
    const top = heap[0];
    const last = heap.pop();
    if (heap.length > 0 && last !== undefined) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && SimClock.before(heap[l] as Timer, heap[m] as Timer)) m = l;
        if (r < heap.length && SimClock.before(heap[r] as Timer, heap[m] as Timer)) m = r;
        if (m === i) break;
        [heap[i], heap[m]] = [heap[m] as Timer, heap[i] as Timer];
        i = m;
      }
    }
    return top;
  }
}
