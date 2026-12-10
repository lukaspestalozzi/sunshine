import { describe, expect, it } from 'vitest';
import { sunEvents, sunPosition } from '../../../src/core/sun';
import { dateAt, dayWindow } from '../../../src/core/time';

/**
 * PERF-3: recomputing the sun's position, the day's events and the day length for a new time or
 * location takes at most 5 ms. Timed here in Node on the machine that runs the unit tests, with a
 * new location each run (so nothing is reused) and the day window recomputed too; the median of
 * 200 runs after a warm-up must be within the budget. The browser check is the timing work `sun`
 * (STEPS 6.16).
 */
describe('PERF-3 sun position and events', () => {
  it('takes at most 5 ms per recomputation (median of 200)', () => {
    const zone = 'Europe/Zurich';
    const base = Date.UTC(2025, 11, 21, 11);
    const run = (i: number): void => {
      const lat = 46.5 + (i % 100) * 0.001;
      const lon = 7.8 + (i % 37) * 0.001;
      const at = base + i * 60_000;
      sunPosition(at, lat, lon);
      sunEvents(dayWindow(dateAt(zone, at), zone), lat, lon);
    };
    for (let i = 0; i < 50; i++) run(i);
    const times: number[] = [];
    for (let i = 0; i < 200; i++) {
      const t0 = performance.now();
      run(1000 + i);
      times.push(performance.now() - t0);
    }
    times.sort((a, b) => a - b);
    const median = times[100] as number;
    console.log(
      `PERF-3: median ${median.toFixed(3)} ms, p95 ${(times[190] as number).toFixed(3)} ms, max ${(times[199] as number).toFixed(3)} ms`,
    );
    expect(median).toBeLessThanOrEqual(5);
  });
});
