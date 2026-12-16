import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBusy } from './busy.ts';
import { ANIMATE_STEP_MS, SimClock } from './clock-sim.ts';

const START = Date.UTC(2025, 11, 21, 11, 0, 0);

function make() {
  const busy = createBusy();
  let order = 0;
  let real = 0;
  const clock = new SimClock({
    start: START,
    nextOrder: () => order++,
    busy,
    macrotask: (fn) => void setImmediate(fn),
    realNow: () => real,
  });
  const turn = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
  /** Waits in real time until the clock has nothing left that fires by itself. */
  const settle = async (): Promise<void> => {
    do await turn();
    while (busy.count() > 0);
  };
  return {
    clock,
    busy,
    turn,
    settle,
    nextOrder: () => order++,
    setReal(ms: number): void {
      real = ms;
    },
  };
}

test('now is the start and moves only with moveTo, never back', () => {
  const { clock } = make();
  assert.equal(clock.now(), START);
  clock.moveTo(START + 500, false);
  assert.equal(clock.now(), START + 500);
  clock.moveTo(START + 100, false);
  assert.equal(clock.now(), START + 500);
});

test('nothing fires in the future, however much real time passes', async () => {
  const { clock, busy, turn } = make();
  const fired: string[] = [];
  clock.setTimeout(() => fired.push('a'), 1, 'a');
  await new Promise((resolve) => setTimeout(resolve, 30));
  await turn();
  assert.deepEqual(fired, []);
  assert.equal(busy.count(), 0);
  assert.equal(clock.dueCount(), 0);
  assert.deepEqual(clock.next(), { due: START + 1, order: 0, label: 'a' });
});

test('a timer due at or before S fires by itself, in a task of its own, and the clock is busy until then', async () => {
  const { clock, busy, settle } = make();
  const fired: string[] = [];
  clock.setTimeout(() => fired.push('zero'), 0, 'zero');
  clock.setTimeout(() => fired.push('negative'), -5, 'negative');
  assert.deepEqual(fired, [], 'not in the task that set it');
  assert.equal(busy.count(), 1);
  assert.deepEqual(busy.labels(), ['timer: zero']);
  assert.equal(clock.dueCount(), 2);
  await settle();
  assert.deepEqual(fired, ['zero', 'negative']);
  assert.equal(busy.count(), 0);
});

test('each due timer fires in a task of its own: promises of one go on before the next', async () => {
  const { clock, settle } = make();
  const seen: string[] = [];
  clock.setTimeout(() => void Promise.resolve().then(() => seen.push('after a')), 0, 'a');
  clock.setTimeout(() => seen.push('b'), 0, 'b');
  await settle();
  assert.deepEqual(seen, ['after a', 'b']);
});

test('timers fire in the order (due, order), whatever the order of setting', async () => {
  const { clock, settle } = make();
  const fired: string[] = [];
  clock.setTimeout(() => fired.push('late'), 300);
  clock.setTimeout(() => fired.push('early 1'), 100);
  clock.setTimeout(() => fired.push('mid'), 200);
  clock.setTimeout(() => fired.push('early 2'), 100);
  assert.deepEqual(
    clock.waiting().map((t) => [t.due - START, t.order]),
    [
      [100, 1],
      [100, 3],
      [200, 2],
      [300, 0],
    ],
  );
  clock.moveTo(START + 250, false);
  await settle();
  assert.deepEqual(fired, ['early 1', 'early 2', 'mid']);
  clock.moveTo(START + 300, false);
  await settle();
  assert.deepEqual(fired, ['early 1', 'early 2', 'mid', 'late']);
});

test('timers share the order counter with whatever else takes an order', () => {
  const { clock, nextOrder } = make();
  clock.setTimeout(() => {}, 10);
  const request = nextOrder();
  clock.setTimeout(() => {}, 10);
  assert.equal(request, 1);
  assert.deepEqual(
    clock.waiting().map((t) => t.order),
    [0, 2],
  );
});

test('a timer that a due timer sets with no delay fires in the same wait', async () => {
  const { clock, settle } = make();
  const fired: string[] = [];
  clock.setTimeout(() => {
    fired.push('first');
    clock.setTimeout(() => fired.push('second'), 0);
  }, 0);
  await settle();
  assert.deepEqual(fired, ['first', 'second']);
});

test('clearTimeout removes a waiting timer, also a due one', async () => {
  const { clock, settle } = make();
  const fired: string[] = [];
  const a = clock.setTimeout(() => fired.push('a'), 0);
  clock.setTimeout(() => fired.push('b'), 0);
  const c = clock.setTimeout(() => fired.push('c'), 50);
  clock.clearTimeout(a);
  clock.clearTimeout(c);
  clock.clearTimeout(12345);
  await settle();
  clock.moveTo(START + 100, false);
  await settle();
  assert.deepEqual(fired, ['b']);
  assert.equal(clock.next(), null);
});

test('moveTo with hold keeps the timers of that instant until they are released by order', async () => {
  const { clock, busy, settle } = make();
  const fired: string[] = [];
  clock.setTimeout(() => fired.push('order 0'), 100);
  clock.setTimeout(() => fired.push('order 1'), 100);
  clock.setTimeout(() => fired.push('order 2'), 100);
  clock.moveTo(START + 100, true);
  await settle();
  assert.equal(fired.length, 0);
  assert.equal(clock.dueCount(), 0);
  assert.equal(busy.count(), 0, 'a held timer is not work of the app');
  assert.deepEqual(clock.next(), { due: START + 100, order: 0, label: 'timer' });

  clock.release(2);
  await settle();
  assert.deepEqual(fired, ['order 0', 'order 1']);

  // A timer set with no delay while others are held is not held: work that yields goes on (5.4).
  clock.setTimeout(() => fired.push('zero delay'), 0);
  await settle();
  assert.deepEqual(fired, ['order 0', 'order 1', 'zero delay']);

  clock.release(null);
  await settle();
  assert.deepEqual(fired, ['order 0', 'order 1', 'zero delay', 'order 2']);
});

test('a hold does not keep the timers that were due before that instant', async () => {
  const { clock, settle } = make();
  const fired: string[] = [];
  clock.setTimeout(() => fired.push('before'), 50);
  clock.setTimeout(() => fired.push('at'), 100);
  clock.moveTo(START + 100, true);
  await settle();
  assert.deepEqual(fired, ['before']);
});

test('animate ticks every 16 ms of S while the tick returns true, and ends by S', async () => {
  const { clock, settle } = make();
  const end = START + 100;
  const ticks: number[] = [];
  clock.animate((now) => {
    ticks.push(now - START);
    return now < end;
  }, 'pan');
  assert.deepEqual(ticks, [], 'the first tick is one step later');
  for (let next = clock.next(); next !== null; next = clock.next()) {
    assert.equal(next.label, 'pan');
    clock.moveTo(next.due, false);
    await settle();
  }
  assert.deepEqual(ticks, [16, 32, 48, 64, 80, 96, 112]);
  assert.equal(ANIMATE_STEP_MS, 16);
  assert.equal(clock.now(), START + 112, 'the motion has ended at an instant of S; nothing is left');
});

test('animate stops when its stop function is called', async () => {
  const { clock, settle } = make();
  let ticks = 0;
  const stop = clock.animate(() => {
    ticks++;
    return true;
  });
  clock.moveTo(START + 16, false);
  await settle();
  assert.equal(ticks, 1);
  stop();
  assert.equal(clock.next(), null);
  clock.moveTo(START + 1000, false);
  await settle();
  assert.equal(ticks, 1);
});

test('stopwatch measures real time and never S', () => {
  const { clock, setReal } = make();
  setReal(1000);
  const elapsed = clock.stopwatch();
  clock.moveTo(START + 60_000, false);
  assert.equal(elapsed(), 0);
  setReal(1012.5);
  assert.equal(elapsed(), 12.5);
});

test('runDue fires in this task everything that is due and not held, in order', () => {
  const { clock } = make();
  const fired: string[] = [];
  clock.setTimeout(() => {
    fired.push('a');
    clock.setTimeout(() => fired.push('a2'), 0);
  }, 10);
  clock.setTimeout(() => fired.push('b'), 10);
  clock.setTimeout(() => fired.push('later'), 11);
  clock.moveTo(START + 10, false);
  assert.equal(clock.runDue(), 3);
  assert.deepEqual(fired, ['a', 'b', 'a2']);
});

test('a timer that throws does not stop the timers after it', async () => {
  const busy = createBusy();
  let order = 0;
  const tasks: (() => void)[] = [];
  const clock = new SimClock({
    start: START,
    nextOrder: () => order++,
    busy,
    macrotask: (fn) => void tasks.push(fn),
    realNow: () => 0,
  });
  const fired: string[] = [];
  clock.setTimeout(() => {
    throw new Error('broken timer');
  }, 0);
  clock.setTimeout(() => fired.push('after'), 0);
  assert.throws(() => tasks.shift()?.(), /broken timer/);
  tasks.shift()?.();
  assert.deepEqual(fired, ['after']);
  assert.equal(busy.count(), 0);
});
