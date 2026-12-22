// The tests of features.mjs, shards.mjs, weights.mjs and verify-model-report.mjs: what they accept
// and everything that they must find.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_ROOT } from '../../tools/spec/lib/cli.mjs';
import { loadVocabulary } from '../../tools/spec/lib/steps-doc.mjs';
import { isBehaviour, readFeature, stepNumbers } from './features.mjs';

const text = `# Generated. Do not edit.
Feature: storage

@ios @KEEP-1
@window-375x667
Scenario: A tile is kept
Given the stored settings are:
| setting | value |
When 1 s passes
Then \`#map\` is not shown

@ios @timing
Scenario: Another
Given the app is launched
`;

test('reads the ids, the tags and the steps without their keywords', () => {
  const [a, b] = readFeature(text);
  assert.equal(a.id, 'storage: A tile is kept');
  assert.deepEqual(a.tags, ['ios', 'KEEP-1', 'window-375x667']);
  assert.deepEqual(a.steps, ['the stored settings are:', '1 s passes', '`#map` is not shown']);
  assert.deepEqual(b.tags, ['ios', 'timing']);
  assert.deepEqual([a, b].map(isBehaviour), [true, false]);
});

test('refuses a file that is not in the format', () => {
  assert.throws(() => readFeature('Scenario: a'), /before the line/);
  assert.throws(() => readFeature('Feature: a\nBackground:'), /not understood/);
});

test('gives the numbers of the steps, and refuses a step that no pattern matches', () => {
  const numbers = stepNumbers(loadVocabulary(DEFAULT_ROOT));
  assert.deepEqual(numbers(readFeature(text)[0]), [33, 3, 100]);
  assert.throws(() => numbers({ steps: ['the app is sunk'] }), /0 patterns match/);
});
