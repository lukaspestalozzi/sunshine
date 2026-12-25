// The tests of verify-ios27-report.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findings } from './verify-ios27-report.mjs';

const result = (name, result) => ({ capability: 'a', name, result });

test('is fine only when every journey of the job passed and no other ran', () => {
  assert.deepEqual(findings(['a: x', 'a: y'], { scenarios: [result('x', 'passed'), result('y', 'passed')] }), []);
  const found = findings(['a: x', 'a: y', 'a: z'], { scenarios: [{ ...result('x', 'skipped'), message: 'not run: no iPad' }, result('y', 'failed'), result('w', 'passed')] });
  assert.deepEqual(found, ['skipped: a: x: not run: no iPad', 'failed: a: y: ', 'missing: a: z', 'no journey of the job: a: w']);
});
