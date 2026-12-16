// Display frames (D5.1): drawing runs on real time (5.1) and is busy until it has run (5.2).

import type { Busy, Frames } from './types.ts';

/** After this real time a waiting frame runs without the display, which calls no frame of a hidden page. */
export const FRAME_FALLBACK_MS = 250;

export interface FramesHost {
  requestAnimationFrame(fn: () => void): number;
  cancelAnimationFrame(id: number): void;
  setTimeout(fn: () => void, ms: number): number;
  clearTimeout(id: number): void;
}

export interface FrameQueue extends Frames {
  /** 1 while a frame waits, else 0. */
  waiting(): number;
}

export function createFrames(busy: Busy, host: FramesHost, onChange?: () => void): FrameQueue {
  let draws: Set<() => void> | null = null;
  const run = (handle: number, timer: number, done: () => void): void => {
    host.cancelAnimationFrame(handle);
    host.clearTimeout(timer);
    const now = draws;
    draws = null;
    let failed = false;
    let failure: unknown;
    try {
      for (const draw of now ?? []) {
        try {
          draw();
        } catch (error) {
          if (!failed) failure = error;
          failed = true;
        }
      }
    } finally {
      done();
      onChange?.();
    }
    if (failed) throw failure;
  };
  return {
    request(draw: () => void): void {
      if (draws !== null) {
        draws.add(draw);
        return;
      }
      draws = new Set([draw]);
      const done = busy.begin('frame');
      let ran = false;
      let handle = 0;
      let timer = 0;
      const once = (): void => {
        if (ran) return;
        ran = true;
        run(handle, timer, done);
      };
      handle = host.requestAnimationFrame(once);
      timer = host.setTimeout(once, FRAME_FALLBACK_MS);
      onChange?.();
    },
    waiting: () => (draws === null ? 0 : 1),
  };
}
