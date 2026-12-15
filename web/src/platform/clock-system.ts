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

export function createSystemClock(host: SystemClockHost): Clock {
  return {
    now: (): Instant => host.dateNow(),
    setTimeout(fn: () => void, ms: number): TimerId {
      return host.setTimeout(fn, Number.isFinite(ms) && ms > 0 ? ms : 0);
    },
    clearTimeout(id: TimerId): void {
      host.clearTimeout(id);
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
