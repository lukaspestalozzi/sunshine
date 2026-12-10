/** WEB-22: the start windows, against a direct count of the starts. */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { StartWindows } from '../../../src/services/net/start-windows';

describe('StartWindows', () => {
  it('frees the place of a start exactly one window later', () => {
    const w = new StartWindows([{ lengthMs: 1000, maxStarts: 1 }]);
    w.record(0);
    expect(w.capacity(999)).toBe(0);
    expect(w.nextAllowedAt(500)).toBe(1000);
    expect(w.capacity(1000)).toBe(1);
  });

  it('combines several windows: the strictest decides', () => {
    const w = new StartWindows([
      { lengthMs: 1000, maxStarts: 1 },
      { lengthMs: 10_000, maxStarts: 3 },
    ]);
    w.record(0);
    w.record(1000);
    w.record(2000);
    expect(w.capacity(3000)).toBe(0);
    expect(w.nextAllowedAt(3000)).toBe(10_000);
  });

  it('allows a start exactly when no window of the limits would hold too many', () => {
    const windows = [
      { lengthMs: 1000, maxStarts: 2 },
      { lengthMs: 5000, maxStarts: 4 },
    ];
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 400 }), { minLength: 1, maxLength: 40 }), (steps) => {
        const w = new StartWindows(windows);
        const starts: number[] = [];
        let now = 0;
        for (const step of steps) {
          now += step;
          const at = w.nextAllowedAt(now);
          // Direct count: a start at `at` must keep every window (at − length, at] within its limit.
          for (const { lengthMs, maxStarts } of windows) {
            expect(starts.filter((s) => s > at - lengthMs).length).toBeLessThan(maxStarts);
          }
          // And no earlier instant from `now` on would do.
          if (at > now) {
            const before = at - 1;
            const fits = windows.every(
              ({ lengthMs, maxStarts }) => starts.filter((s) => s > before - lengthMs).length < maxStarts,
            );
            expect(fits).toBe(false);
          }
          expect(w.capacity(at)).toBeGreaterThan(0);
          w.record(at);
          starts.push(at);
          now = at;
        }
      }),
    );
  });
});
