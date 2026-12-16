import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createWorkers } from './workers.ts';

/** What the wrapper uses of a Worker. */
function fakeWorker() {
  const listeners = new Map<string, ((event: unknown) => void)[]>();
  const w = {
    posted: [] as { message: unknown; transfer: Transferable[] | undefined }[],
    terminated: false,
    postMessage(message: unknown, transfer?: Transferable[]): void {
      w.posted.push({ message, transfer });
    },
    addEventListener(type: string, fn: (event: unknown) => void): void {
      listeners.set(type, [...(listeners.get(type) ?? []), fn]);
    },
    terminate(): void {
      w.terminated = true;
    },
    emit(type: string, event: unknown): void {
      for (const fn of listeners.get(type) ?? []) fn(event);
    },
  };
  return w;
}

test('cores is a whole number of at least 1', () => {
  assert.equal(createWorkers(8, undefined).cores, 8);
  assert.equal(createWorkers(2.9, undefined).cores, 2);
  assert.equal(createWorkers(0, undefined).cores, 1);
  assert.equal(createWorkers(Number.NaN, undefined).cores, 1);
});

test('spawn fails without a worker entry', () => {
  assert.throws(() => createWorkers(4, undefined).spawn(), /without a worker entry/);
});

test('a spawned worker posts, with and without transfers, hears messages and errors, and terminates', () => {
  const made: ReturnType<typeof fakeWorker>[] = [];
  const workers = createWorkers(4, () => {
    const w = fakeWorker();
    made.push(w);
    return w as unknown as Worker;
  });
  const worker = workers.spawn();
  assert.equal(made.length, 1);
  const raw = made[0]!;

  const buffer = new ArrayBuffer(4);
  worker.post({ type: 'run' });
  worker.post({ type: 'tiles' }, [buffer]);
  assert.deepEqual(raw.posted, [
    { message: { type: 'run' }, transfer: undefined },
    { message: { type: 'tiles' }, transfer: [buffer] },
  ]);

  const messages: unknown[] = [];
  worker.onMessage((m) => messages.push(m));
  raw.emit('message', { data: { type: 'done' } });
  assert.deepEqual(messages, [{ type: 'done' }]);

  const errors: string[] = [];
  let prevented = 0;
  worker.onError?.((m) => errors.push(m));
  raw.emit('error', { message: 'boom', preventDefault: () => prevented++ });
  raw.emit('error', { message: '', preventDefault: () => prevented++ });
  raw.emit('messageerror', {});
  assert.deepEqual(errors, ['boom', 'the worker failed', 'a message of the worker could not be read']);
  assert.equal(prevented, 2);

  worker.terminate();
  assert.equal(raw.terminated, true);
});
