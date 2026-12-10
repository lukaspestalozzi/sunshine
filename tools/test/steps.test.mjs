// Self-tests of the step vocabulary (tools/lib/steps.mjs): the patterns of the real STEPS.md, and
// the matching of step texts against them (STEPS.md 2.3, 3.1–3.6).
//
// Run with: node --test "tools/test/*.test.mjs"

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { parseCapability } from '../lib/specs.mjs';
import { matchStep, parseVocabulary, patternToRegex, readVocabulary } from '../lib/steps.mjs';
import { REPO } from './helpers.mjs';

const vocabulary = readVocabulary(REPO);
// The patterns a step text matches; tests name patterns, not step numbers, which may change.
const patterns = (text) => matchStep(vocabulary, text).map((s) => s.pattern);

test('the real STEPS.md is read: its steps, those of 6.16, and those that take a table', () => {
  // Version 1.0 has 201 steps, 194 to 198 in 6.16; later versions may add steps (STEPS.md 9).
  assert.ok(vocabulary.steps.length >= 201, `${vocabulary.steps.length} steps`);
  const byPattern = (p) => vocabulary.steps.find((s) => s.pattern === p);
  assert.equal(byPattern('{work} is measured as {label}').section, '6.16');
  assert.equal(byPattern('the app is launched').section, '6.6');
  assert.equal(byPattern('the stored settings are:').table, true);
  assert.equal(byPattern('the case {text}').table, false);
});

test('every step of the complete examples of STEPS.md section 8 matches exactly one pattern', () => {
  const steps = readFileSync(join(REPO, 'openspec/STEPS.md'), 'utf8');
  const examples = steps.slice(steps.indexOf('## 8 Complete examples'));
  const body = examples.slice(examples.indexOf('```markdown\n') + 12, examples.lastIndexOf('```'));
  const spec = `# x Specification\n\n## Purpose\n\nx\n\n## Requirements\n\n### Requirement: HOR-6 X\nX MUST.\n\n${body}`;
  const parsed = parseCapability(spec, 'x', 'x');
  assert.deepEqual(parsed.problems, []);
  const scenarios = parsed.requirements[0].scenarios;
  assert.ok(scenarios.length >= 12, `${scenarios.length} examples`);
  for (const s of scenarios.filter((x) => !x.manual)) {
    for (const step of s.steps) assert.equal(patterns(step.text).length, 1, step.text);
  }
});

test('types, optional parts and alternative words', () => {
  assert.deepEqual(patterns('the user double-taps the map at 100 pt right of the crosshair'), [
    'the user double-taps the map at {point}',
  ]);
  assert.deepEqual(patterns('the map zoom is 13 (±0.01)'), ['the map zoom is {zoom}( {tolerance})']);
  assert.deepEqual(patterns('the map zoom is 13'), ['the map zoom is {zoom}( {tolerance})']);
  assert.deepEqual(patterns('`#search-notice` is not shown'), ['{target} is( not) shown']);
  assert.deepEqual(patterns('2 s pass'), ['{duration} pass/passes']);
  assert.deepEqual(patterns('1 day passes'), ['{duration} pass/passes']);
  assert.deepEqual(patterns('the device has stored the elevation tile `12/2137/1445` as not published'), [
    'the device has( not) stored the map/elevation tile {key}( as not published)',
  ]);
  assert.deepEqual(patterns('the app is launched showing Eiger at map zoom 12'), [
    'the app is launched showing {position} at map zoom {zoom}',
  ]);
  assert.deepEqual(patterns('the app is launched showing the Alps overview at map zoom 10'), [
    'the app is launched showing {position} at map zoom {zoom}',
  ]);
  assert.deepEqual(patterns('every request to `photon.komoot.io` carried the header `Referer`'), [
    'every/no request to {server} carried the header {text}',
  ]);
});

test('a step that is no pattern of section 6 matches none', () => {
  assert.deepEqual(patterns('the app is launched quickly'), []);
  assert.deepEqual(patterns('the user taps #map'), []); // a target needs its backticks
  assert.deepEqual(patterns('every request to `example.com` carried the header `Referer`'), []); // no server of NET-3
  assert.deepEqual(patterns('the app is launched showing Paris at map zoom 12'), []); // no place of DOM-4
  assert.deepEqual(patterns('Exactly 1 search request has been sent'), []); // letter case counts
});

test('a vocabulary whose types differ from STEPS.md 3.2 and 3.3 is refused', () => {
  const text = readFileSync(join(REPO, 'openspec/STEPS.md'), 'utf8');
  const changed = text.replace('| `{colour}` |', '| `{color}` |');
  assert.throws(() => parseVocabulary(changed, ['Interlaken'], ['photon.komoot.io']), /types not known here: color/);
  assert.throws(() => patternToRegex('the {shade} is drawn', { text: '`[^`]*`' }), /unknown type \{shade\}/);
});

test('a row of section 6 that is not read stops the reading', () => {
  const text = readFileSync(join(REPO, 'openspec/STEPS.md'), 'utf8');
  const broken = text.replace('| 3 | `{duration} pass/passes` |', '| 3 | {duration} pass/passes |');
  assert.throws(() => parseVocabulary(broken, ['Interlaken'], ['photon.komoot.io']), /not numbered 1, 2, 3/);
});

test('version 1.1: clock readings, counted computations and a table with a tolerance', () => {
  assert.deepEqual(patterns('the user selects the time 02:30'), ['the user selects the time {clock}']);
  assert.deepEqual(patterns('the clock dialog is open at 02:30'), ['the clock dialog is open at {clock}']);
  assert.deepEqual(patterns('the user selects the time 02:30 UTC+1'), []); // a clock reading has no offset
  assert.deepEqual(patterns('no Sun & shade computation has started between 3 s and 9 s'), [
    '{count} {computation} has/have started( between {instant} and {instant})',
  ]);
  assert.deepEqual(patterns('exactly 2 horizon computations have started'), [
    '{count} {computation} has/have started( between {instant} and {instant})',
  ]);
  assert.deepEqual(patterns('no shade computation has started'), []);
  assert.deepEqual(patterns("the pixel at 70 pt left of the time tape's needle is #FFFFFF"), [
    'the pixel at {point} is {colour}( {tolerance})',
  ]);
  const wraps = matchStep(vocabulary, '`#sunshine-headline` wraps into the lines with each time ±1 min:');
  assert.deepEqual(
    wraps.map((s) => [s.pattern, s.table]),
    [['{target} wraps into the lines( {text-tolerance}):', true]],
  );
});

test('steps stand in the tables of their subjects; each number from 1 on once', () => {
  const nums = vocabulary.steps.map((s) => s.num);
  assert.ok(nums.some((n, i) => i > 0 && n < nums[i - 1]), 'a later step stands before an earlier one');
  assert.equal(vocabulary.steps.find((s) => s.pattern === 'the device reports the heading {angle}').section, '6.4');
  const text = readFileSync(join(REPO, 'openspec/STEPS.md'), 'utf8');
  const twice = text.replace('| 203 | `the device reports', '| 202 | `the device reports');
  assert.throws(() => parseVocabulary(twice, ['Interlaken'], ['photon.komoot.io']), /not numbered 1, 2, 3/);
});
