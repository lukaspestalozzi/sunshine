import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchStep, vocabulary, webStepNumbers } from './vocabulary.ts';

test('a step text is matched with the matcher of the lint, to one step and one reading', () => {
  const tap = matchStep('the user taps `Got it` in `#first-run-hint`');
  assert.equal(tap.step.number, 79);
  assert.deepEqual(tap.captures, [
    { type: 'target', text: '`Got it`' },
    { opt: true },
    { type: 'target', text: '`#first-run-hint`' },
  ]);
  assert.equal(tap.step.s.settle, 'conditional');
  const pass = matchStep('1 s passes');
  assert.equal(pass.step.number, 3);
  assert.deepEqual(pass.captures, [{ type: 'duration', text: '1 s' }, { alt: 'passes' }]);
  assert.equal(matchStep('the app is launched').step.s.settle, 'always');
  assert.equal(matchStep('`#map-screen` is not shown').step.number, 100);
});

test('a text that is no step of the vocabulary, or no step of the web, is refused', () => {
  assert.throws(() => matchStep('the user waves at the screen'), /no step of openspec\/STEPS\.md matches/);
  assert.throws(() => matchStep('`#no-such-id` is shown'), /no step of openspec\/STEPS\.md matches/);
  // Step 6 exists in the apps only.
  assert.throws(() => matchStep('the device is online through mobile data'), /step 6 does not exist on the web/);
});

test('the web steps are those that name the web', () => {
  const numbers = webStepNumbers();
  assert.equal(numbers.length, vocabulary().steps.filter((s) => s.on.includes('web')).length);
  assert.ok(numbers.length > 200, `${numbers.length} web steps`);
  for (const n of [1, 3, 4, 51, 52, 53, 54, 79, 100, 102]) assert.ok(numbers.includes(n), `step ${n}`);
  assert.deepEqual(
    numbers,
    [...numbers].sort((a, b) => a - b),
  );
});
