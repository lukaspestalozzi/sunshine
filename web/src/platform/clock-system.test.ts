import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSystemClock, type SystemClockHost } from './clock-system.ts';

function host() {
  const timers = new Map<number, { fn: () => void; ms: number }>();
  const frames = new Map<number, () => void>();
  let id = 0;
  const h = {
    date: 1_000_000,
    perf: 5,
    timers,
    frames,
    dateNow: () => h.date,
    setTimeout(fn: () => void, ms: number): number {
      timers.set(++id, { fn, ms });
      return id;
    },
    clearTimeout: (n: number) => void timers.delete(n),
    requestAnimationFrame(fn: () => void): number {
      frames.set(++id, fn);
      return id;
    },
    cancelAnimationFrame: (n: number) => void frames.delete(n),
    perfNow: () => h.perf,
    /** One display frame. */
    frame(): void {
      const now = [...frames];
      frames.clear();
      for (const [, fn] of now) fn();
    },
  };
  return h satisfies SystemClockHost;
}

test('now is the device time', () => {
  const h = host();
  const clock = createSystemClock(h);
  assert.equal(clock.now(), 1_000_000);
  h.date += 250;
  assert.equal(clock.now(), 1_000_250);
});

test('setTimeout and clearTimeout are the browser timers; a bad delay is 0', () => {
  const h = host();
  const clock = createSystemClock(h);
  let fired = 0;
  const a = clock.setTimeout(() => fired++, 300, 'label');
  clock.setTimeout(() => fired++, Number.NaN);
  clock.setTimeout(() => fired++, -4);
  assert.deepEqual(
    [...h.timers.values()].map((t) => t.ms),
    [300, 0, 0],
  );
  clock.clearTimeout(a);
  assert.equal(h.timers.size, 2);
  for (const t of h.timers.values()) t.fn();
  assert.equal(fired, 2);
});

test('animate ticks once per display frame while the tick returns true', () => {
  const h = host();
  const clock = createSystemClock(h);
  const seen: number[] = [];
  clock.animate((now) => {
    seen.push(now);
    return seen.length < 3;
  });
  assert.deepEqual(seen, []);
  for (let i = 0; i < 5; i++) {
    h.date += 16;
    h.frame();
  }
  assert.deepEqual(seen, [1_000_016, 1_000_032, 1_000_048]);
  assert.equal(h.frames.size, 0);
});

test('animate stops when its stop function is called', () => {
  const h = host();
  const clock = createSystemClock(h);
  let ticks = 0;
  const stop = clock.animate(() => {
    ticks++;
    return true;
  });
  h.frame();
  stop();
  h.frame();
  assert.equal(ticks, 1);
  assert.equal(h.frames.size, 0);
});

test('stopwatch measures real time', () => {
  const h = host();
  const clock = createSystemClock(h);
  const elapsed = clock.stopwatch();
  h.perf += 7.25;
  h.date += 100_000;
  assert.equal(elapsed(), 7.25);
});
