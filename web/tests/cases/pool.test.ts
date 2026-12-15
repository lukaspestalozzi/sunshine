import assert from 'node:assert/strict';
import { test } from 'node:test';
import { longestFirst, type PoolOptions, runPool } from './pool.ts';

interface Task {
  name: string;
  act: 'answer' | 'throw' | 'exit' | 'hang' | 'linger';
  ms?: number;
}
type Result = { name: string; started: number; ended: number } | { name: string; failed: string };

const options = (extra: Partial<PoolOptions<Task, Result>> = {}): PoolOptions<Task, Result> => ({
  size: 2,
  worker: new URL('./fixtures/pool-worker.ts', import.meta.url),
  timeoutMs: 30_000,
  failed: (task, reason) => ({ name: task.name, failed: reason }),
  ...extra,
});

test('every task gets its result, in the order of the tasks, with at most `size` workers at a time', async () => {
  const tasks: Task[] = [
    { name: 'a', act: 'answer', ms: 150 },
    { name: 'b', act: 'answer', ms: 20 },
    { name: 'c', act: 'answer', ms: 100 },
    { name: 'd', act: 'answer', ms: 20 },
    { name: 'e', act: 'answer', ms: 60 },
  ];
  const ended: string[] = [];
  const results = await runPool(tasks, options({ onResult: (task) => ended.push(task.name) }));
  assert.deepEqual(
    results.map((r) => r.name),
    ['a', 'b', 'c', 'd', 'e'],
  );
  assert.deepEqual([...ended].sort(), ['a', 'b', 'c', 'd', 'e']);
  const spans = results.map((r) => r as { name: string; started: number; ended: number });
  for (const s of spans) {
    assert.equal(typeof s.started, 'number', `${s.name} ran`);
    const alive = spans.filter((o) => o.started <= s.started && o.ended > s.started).length;
    assert.ok(alive <= 2, `${alive} workers were alive when ${s.name} started`);
  }
});

test('one worker runs the tasks one after another, in the order given', async () => {
  const tasks: Task[] = ['a', 'b', 'c'].map((name) => ({ name, act: 'answer', ms: 30 }));
  const ended: string[] = [];
  const results = (await runPool(tasks, options({ size: 1, onResult: (task) => ended.push(task.name) }))) as {
    started: number;
    ended: number;
  }[];
  assert.deepEqual(ended, ['a', 'b', 'c']);
  assert.ok(results[1]!.started >= results[0]!.ended && results[2]!.started >= results[1]!.ended);
});

test('a worker that throws, ends or lingers is the failure or the result of its task only', async () => {
  const tasks: Task[] = [
    { name: 'throws', act: 'throw' },
    { name: 'fine', act: 'answer', ms: 10 },
    { name: 'exits', act: 'exit' },
    { name: 'lingers', act: 'linger', ms: 10 },
    { name: 'last', act: 'answer' },
  ];
  const results = await runPool(tasks, options());
  assert.deepEqual(
    results.map((r) => r.name),
    ['throws', 'fine', 'exits', 'lingers', 'last'],
  );
  assert.match((results[0] as { failed: string }).failed, /the case's worker ended with an error: throws threw/);
  assert.equal(typeof (results[1] as { started: number }).started, 'number');
  assert.match((results[2] as { failed: string }).failed, /ended without a result \(exit code 3\)/);
  assert.equal(typeof (results[3] as { started: number }).started, 'number');
  assert.equal(typeof (results[4] as { started: number }).started, 'number');
});

test('a task that does not end in time is stopped and has failed; the others go on', async () => {
  const tasks: Task[] = [
    { name: 'hangs', act: 'hang' },
    { name: 'fine', act: 'answer', ms: 10 },
  ];
  // The limit counts from the worker's start, which loads the worker's file: on a busy machine that alone
  // can take a second. 5 s is far above it, and far below the 20 s by which the hanging task must be over.
  const begun = Date.now();
  const results = await runPool(tasks, options({ timeoutMs: 5_000 }));
  const took = Date.now() - begun;
  assert.match((results[0] as { failed: string }).failed, /did not end within 5 s and was stopped/);
  assert.equal(typeof (results[1] as { started: number }).started, 'number');
  // Not before its limit (a timer may fire a millisecond early by Date.now), and not much later.
  assert.ok(took >= 4_990 && took < 20_000, `the pool took ${took} ms`);
});

test('no task is no work; a pool has at least one worker', async () => {
  assert.deepEqual(await runPool([], options()), []);
  await assert.rejects(runPool([{ name: 'a', act: 'answer' }], options({ size: 0 })), /at least one worker/);
  await assert.rejects(runPool([{ name: 'a', act: 'answer' }], options({ size: 1.5 })), /at least one worker/);
});

test('the longest task starts first; a task without a weight counts as the longest', () => {
  const tasks = ['ref-1', 'ref-65', 'ref-60', 'ref-new', 'ref-2', 'ref-odd'].map((name) => ({ name }));
  const order = longestFirst(tasks, { 'ref-1': 2, 'ref-65': 60000, 'ref-60': 900, 'ref-2': 2, 'ref-odd': Number.NaN });
  assert.deepEqual(
    order.map((t) => t.name),
    ['ref-new', 'ref-odd', 'ref-65', 'ref-60', 'ref-1', 'ref-2'],
  );
  assert.deepEqual(
    tasks.map((t) => t.name),
    ['ref-1', 'ref-65', 'ref-60', 'ref-new', 'ref-2', 'ref-odd'],
  );
  assert.deepEqual(longestFirst([], {}), []);
});
