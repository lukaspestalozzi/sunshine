/**
 * The real-time measures of the debug box (DEBUG-4): the part of a horizon spent loading tiles counts
 * the time during which any load was under way, not the sum of overlapping loads.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BusyTime, stopwatch } from '../../../src/engine/timing';

describe('real-time measures (DEBUG-4)', () => {
  let now = 0;
  afterEach(() => vi.restoreAllMocks());
  const at = (ms: number) => {
    now = ms;
  };

  it('times from the start of a stopwatch', () => {
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    at(100);
    const elapsed = stopwatch();
    at(142.5);
    expect(elapsed()).toBe(42.5);
  });

  it('counts overlapping operations once, and each end once', () => {
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const busy = new BusyTime();
    at(0);
    const a = busy.begin();
    at(10);
    const b = busy.begin();
    at(20);
    a();
    a();
    at(30);
    expect(busy.ms()).toBe(30);
    b();
    at(50);
    const c = busy.begin();
    at(55);
    c();
    expect(busy.ms()).toBe(35);
  });
});
