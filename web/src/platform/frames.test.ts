import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBusy } from './busy.ts';
import { createFrames, FRAME_FALLBACK_MS, type FramesHost } from './frames.ts';

function host() {
  const frames = new Map<number, () => void>();
  const timers = new Map<number, { fn: () => void; ms: number }>();
  let id = 0;
  const h = {
    frames,
    timers,
    requestAnimationFrame(fn: () => void): number {
      frames.set(++id, fn);
      return id;
    },
    cancelAnimationFrame: (n: number) => void frames.delete(n),
    setTimeout(fn: () => void, ms: number): number {
      timers.set(++id, { fn, ms });
      return id;
    },
    clearTimeout: (n: number) => void timers.delete(n),
    frame(): void {
      const now = [...frames.values()];
      frames.clear();
      for (const fn of now) fn();
    },
  };
  return h satisfies FramesHost;
}

test('a draw runs in the next display frame and is busy until then', () => {
  const h = host();
  const busy = createBusy();
  const frames = createFrames(busy, h);
  let drawn = 0;
  frames.request(() => drawn++);
  assert.equal(drawn, 0);
  assert.equal(busy.count(), 1);
  assert.deepEqual(busy.labels(), ['frame']);
  assert.equal(frames.waiting(), 1);
  h.frame();
  assert.equal(drawn, 1);
  assert.equal(busy.count(), 0);
  assert.equal(frames.waiting(), 0);
  assert.equal(h.timers.size, 0, 'the fallback timer is cleared');
});

test('calls made before the frame runs are one frame; a draw asked twice runs once', () => {
  const h = host();
  const busy = createBusy();
  const frames = createFrames(busy, h);
  const order: string[] = [];
  const a = (): void => void order.push('a');
  const b = (): void => void order.push('b');
  frames.request(a);
  frames.request(b);
  frames.request(a);
  assert.equal(h.frames.size, 1);
  assert.equal(busy.count(), 1);
  h.frame();
  assert.deepEqual(order, ['a', 'b']);
});

test('a draw that asks for a frame gets the next one', () => {
  const h = host();
  const busy = createBusy();
  const frames = createFrames(busy, h);
  let drawn = 0;
  const draw = (): void => {
    drawn++;
    if (drawn < 3) frames.request(draw);
  };
  frames.request(draw);
  h.frame();
  assert.equal(drawn, 1);
  assert.equal(busy.count(), 1);
  h.frame();
  h.frame();
  assert.equal(drawn, 3);
  assert.equal(busy.count(), 0);
});

test('without a display frame the draw runs after the fallback time, once', () => {
  const h = host();
  const busy = createBusy();
  const frames = createFrames(busy, h);
  let drawn = 0;
  frames.request(() => drawn++);
  const [timer] = [...h.timers.values()];
  assert.equal(timer?.ms, FRAME_FALLBACK_MS);
  timer?.fn();
  assert.equal(drawn, 1);
  assert.equal(h.frames.size, 0, 'the display frame is cancelled');
  h.frame();
  assert.equal(drawn, 1);
  assert.equal(busy.count(), 0);
});

test('a draw that throws does not keep the others from drawing or the frame busy', () => {
  const h = host();
  const busy = createBusy();
  let changes = 0;
  const frames = createFrames(busy, h, () => changes++);
  let drawn = 0;
  frames.request(() => {
    throw new Error('broken draw');
  });
  frames.request(() => drawn++);
  assert.throws(() => h.frame(), /broken draw/);
  assert.equal(drawn, 1);
  assert.equal(busy.count(), 0);
  assert.equal(changes, 2);
});
