import { effect, signal } from '@preact/signals';
import { settings } from '../state/settings';

/** The longest time between two frames in ms, without the time in the background (CFG-4, AD-8). */
export const longestPause = signal(0);

let lastFrame: number | null = null;

/** Measures while `Timings` is on. */
export function measurePauses(): void {
  let next: number | undefined;
  const frame = (time: number) => {
    if (lastFrame === null) {
      // The first frame after a wait can carry a time from before it.
      lastFrame = performance.now();
    } else {
      longestPause.value = Math.max(longestPause.peek(), time - lastFrame);
      lastFrame = time;
    }
    next = requestAnimationFrame(frame);
  };
  effect(() => {
    if (!settings.timings.value) return;
    longestPause.value = 0;
    lastFrame = null;
    next = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(next as number);
  });
  document.addEventListener('visibilitychange', () => {
    lastFrame = null;
  });
}

export function restartLongestPause(): void {
  longestPause.value = 0;
  lastFrame = performance.now();
}
