import { signal } from '@preact/signals';

/** The longest time between two frames in ms, without the time in the background (AD-8). */
export const longestPause = signal(0);

let lastFrame: number | null = null;

export function measurePauses(): void {
  const frame = (time: number) => {
    if (lastFrame === null) {
      // The first frame after a wait can carry a time from before it.
      lastFrame = performance.now();
    } else {
      longestPause.value = Math.max(longestPause.peek(), time - lastFrame);
      lastFrame = time;
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  document.addEventListener('visibilitychange', () => {
    lastFrame = null;
  });
}

export function restartLongestPause(): void {
  longestPause.value = 0;
  lastFrame = performance.now();
}
