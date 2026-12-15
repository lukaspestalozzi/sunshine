import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { completeness, readRecords, selftestTags, writeRecord } from './selftest.ts';

test("the self-test's tags are read", () => {
  assert.deepEqual(selftestTags(['@web'], 3), { failsAt: null, stages: [], stepLimitMs: null, probe: false });
  assert.deepEqual(selftestTags(['@web', '@stage-base-taps', '@fails-at-2', '@stage-other', '@step-limit-2s'], 3), {
    failsAt: 2,
    stages: ['base-taps', 'other'],
    stepLimitMs: 2000,
    probe: false,
  });
  assert.equal(selftestTags(['@report-probe', '@fails-at-1'], 1).probe, true);
});

test('a tag of the self-test that is written wrongly is refused', () => {
  assert.throws(() => selftestTags(['@fails-at-0'], 3), /@fails-at-<n>/);
  assert.throws(() => selftestTags(['@fails-at-x'], 3), /@fails-at-<n>/);
  assert.throws(() => selftestTags(['@fails-at-4'], 3), /has 3 steps/);
  assert.throws(() => selftestTags(['@fails-at-1', '@fails-at-2'], 3), /one @fails-at/);
  assert.throws(() => selftestTags(['@stage-Base'], 3), /@stage-<name>/);
  assert.throws(() => selftestTags(['@stage-../x'], 3), /@stage-<name>/);
  assert.throws(() => selftestTags(['@step-limit-2'], 3), /@step-limit-<n>s/);
});

test('the self-test is complete when every web step has a definition and ran', () => {
  const none = { defined: [], ran: {}, expected: [] };
  assert.deepEqual(completeness([1, 3, 4], [none]), { undefinedSteps: [1, 3, 4], notRun: [] });
  assert.deepEqual(completeness([1, 3, 4], []), { undefinedSteps: [1, 3, 4], notRun: [] });
  // What one worker ran counts for all; a step that was matched and never called did not run.
  const a = { defined: [1, 3, 4, 999], ran: { '1': 2, '4': 0 }, expected: [] };
  const b = { defined: [1, 3, 4, 999], ran: { '3': 1 }, expected: [] };
  assert.deepEqual(completeness([1, 3, 4], [a, b]), { undefinedSteps: [], notRun: [4] });
  assert.deepEqual(completeness([1, 3, 4], [a, b, { ...none, defined: [4], ran: { '4': 1 } }]), {
    undefinedSteps: [],
    notRun: [],
  });
});

test('the records of the workers are written and read', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'selftest-'));
  try {
    assert.deepEqual(readRecords(path.join(dir, 'none')), []);
    writeRecord(dir, '11', { defined: [1], ran: { '1': 1 }, expected: [] });
    writeRecord(dir, '12', { defined: [1], ran: {}, expected: [{ scenario: 'base: x', step: 'y', message: 'z' }] });
    writeRecord(dir, '11', { defined: [1, 3], ran: { '1': 2 }, expected: [] });
    const records = readRecords(dir);
    assert.equal(records.length, 2);
    assert.deepEqual(records[0], { defined: [1, 3], ran: { '1': 2 }, expected: [] });
    assert.equal(records[1]?.expected[0]?.message, 'z');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
