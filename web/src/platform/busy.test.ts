import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBusy } from './busy.ts';

test('begin counts until its end is called, once', () => {
  const busy = createBusy();
  const a = busy.begin('decode');
  const b = busy.begin('decode');
  const c = busy.begin('parse');
  assert.equal(busy.count(), 3);
  assert.deepEqual(busy.labels(), ['decode (2)', 'parse']);
  a();
  a();
  assert.equal(busy.count(), 2);
  assert.deepEqual(busy.labels(), ['decode', 'parse']);
  b();
  c();
  assert.equal(busy.count(), 0);
  assert.deepEqual(busy.labels(), []);
});

test('during is busy until the promise settles and passes its result on', async () => {
  const busy = createBusy();
  let resolve: (v: number) => void = () => {};
  const work = busy.during('storage', new Promise<number>((r) => (resolve = r)));
  assert.equal(busy.count(), 1);
  resolve(7);
  assert.equal(await work, 7);
  assert.equal(busy.count(), 0);

  const failing = busy.during('storage', Promise.reject(new Error('no')));
  assert.equal(busy.count(), 1);
  await assert.rejects(failing, /no/);
  assert.equal(busy.count(), 0);
});

test('onChange tells every change of the count and can be ended', () => {
  const busy = createBusy();
  let changes = 0;
  const off = busy.onChange(() => changes++);
  const end = busy.begin('x');
  end();
  end();
  assert.equal(changes, 2);
  off();
  busy.begin('y');
  assert.equal(changes, 2);
});
