// The tests of compare-reports.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { differences, results } from './compare-reports.mjs';

const scenario = (name, result, failedStep) => ({ capability: 'a', name, result, failedStep });

test('names every scenario whose result differs, is missing or is new, with the step that failed', () => {
  const usual = results([{ scenarios: [scenario('x', 'passed'), scenario('y', 'passed')] }, { scenarios: [scenario('z', 'failed', { text: 't', message: 'm' }), scenario('v', 'passed')] }]);
  assert.deepEqual(differences(usual, usual), []);
  const other = results([{ scenarios: [scenario('x', 'passed'), scenario('y', 'failed', { text: 'it rains', message: 'it does not' }), scenario('z', 'passed'), scenario('w', 'passed')] }]);
  assert.deepEqual(differences(usual, other), [
    'a: y: passed, then failed: it rains: it does not',
    'a: z: failed, then passed: t: m',
    'a: v: passed, then not there',
    'a: w: not in the usual run',
  ]);
});
