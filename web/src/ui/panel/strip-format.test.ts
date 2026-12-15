import assert from 'node:assert/strict';
import { test } from 'node:test';
import { progressText, runsOf } from './strip-format.ts';

test('the strip is drawn as runs of equal states, in order', () => {
  assert.deepEqual(runsOf([]), []);
  assert.deepEqual(runsOf(['night', 'night', 'sun', 'unknown', 'unknown', 'night']), [
    { from: 0, to: 2, state: 'night' },
    { from: 2, to: 3, state: 'sun' },
    { from: 3, to: 5, state: 'unknown' },
    { from: 5, to: 6, state: 'night' },
  ]);
});

test('the progress is whole percent, rounded down (INFO-6)', () => {
  assert.equal(progressText({ done: 31, total: 48 }), '64 %');
  assert.equal(progressText({ done: 48, total: 48 }), '100 %');
  assert.equal(progressText({ done: 0, total: 288 }), '0 %');
  assert.equal(progressText({ done: 287, total: 288 }), '99 %');
  for (let n = 1; n <= 300; n++)
    for (let d = 0; d <= n; d++) {
      assert.equal(progressText({ done: d, total: n }), `${Math.floor((d * 100) / n + 1e-12)} %`);
    }
  assert.equal(progressText(null), '');
});
