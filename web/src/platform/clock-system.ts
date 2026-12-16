// The system clock (D5.2): the device's time, the browser's timers and display frames.

import type { Instant } from '../core/types.ts';
import type { Clock, TimerId } from './types.ts';

/** What the system clock uses of the browser. */
export interface SystemClockHost {
  dateNow(): number;
  setTimeout(fn: () => void, ms: number): number;
  clearTimeout(id: number): void;
  requestAnimationFrame(fn: () => void): number;
  cancelAnimationFrame(id: number): void;
  /** Real milliseconds, monotonic. */
  perfNow(): number;
}

/** The longest delay a browser keeps; a longer one runs at once (HTML: a signed 32-bit integer). */
const MAX_DELAY_MS = 2_147_483_647;

export function createSystemClock(host: SystemClockHost): Clock {
  // A timer longer than MAX_DELAY_MS waits in parts; the id it returned maps to the browser timer of its
  // current part, so that clearTimeout still finds it.
  const parts = new Map<TimerId, number>();
  return {
    now: (): Instant => host.dateNow(),
    setTimeout(fn: () => void, ms: number): TimerId {
      const delay = Number.isFinite(ms) && ms > 0 ? ms : 0;
      if (delay <= MAX_DELAY_MS) return host.setTimeout(fn, delay);
      let left = delay;
      const arm = (): number => {
        const part = Math.min(left, MAX_DELAY_MS);
        left -= part;
        return host.setTimeout(() => {
          if (left > 0) {
            parts.set(id, arm());
            return;
          }
          parts.delete(id);
          fn();
        }, part);
      };
      const id = arm();
      parts.set(id, id);
      return id;
    },
    clearTimeout(id: TimerId): void {
      host.clearTimeout(parts.get(id) ?? id);
      parts.delete(id);
    },
    animate(tick: (now: Instant) => boolean): () => void {
      let stopped = false;
      let handle = 0;
      const frame = (): void => {
        if (stopped) return;
        if (tick(host.dateNow())) handle = host.requestAnimationFrame(frame);
        else stopped = true;
      };
      handle = host.requestAnimationFrame(frame);
      return () => {
        stopped = true;
        host.cancelAnimationFrame(handle);
      };
    },
    stopwatch(): () => number {
      const from = host.perfNow();
      return () => host.perfNow() - from;
    },
  };
}
