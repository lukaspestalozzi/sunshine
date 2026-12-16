import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clearDefinitions, definedNumbers, defineStep, definitionOf } from './registry.ts';

test('a step is defined once, by its number', () => {
  clearDefinitions();
  const impl = async (): Promise<void> => {};
  defineStep(102, impl);
  defineStep(3, impl, { engines: ['chromium'] });
  assert.deepEqual(definedNumbers(), [3, 102]);
  assert.equal(definitionOf(102)?.impl, impl);
  assert.equal(definitionOf(102)?.engines, null);
  assert.deepEqual(definitionOf(3)?.engines, ['chromium']);
  assert.equal(definitionOf(4), undefined);
  assert.throws(() => defineStep(3, impl), /step 3 is defined twice/);
  assert.throws(() => defineStep(0, impl), /no step number/);
  assert.throws(() => defineStep(1.5, impl), /no step number/);
  clearDefinitions();
  assert.deepEqual(definedNumbers(), []);
});
