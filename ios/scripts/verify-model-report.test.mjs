// The tests of verify-model-report.mjs: a complete report, and everything that it must find.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { check, readModes } from './verify-model-report.mjs';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'verify-model-report.mjs');
const folder = mkdtempSync(path.join(os.tmpdir(), 'model-report-'));
after(() => rmSync(folder, { recursive: true, force: true }));

const commit = 'a'.repeat(40);
const modes = new Map([[1, { model: true }], [2, { model: true }], [219, { model: false }]]);
const scenarios = [
  { id: 'a: runs', capability: 'a', tags: ['ios'], numbers: [1, 2] },
  { id: 'a: Journey: needs', capability: 'a', tags: ['ios', 'journey'], numbers: [1, 219] },
];
const needs = 'not run: needs the simulator for step 219 (D6.6: a power loss)';
const report = (...entries) => ({
  format: 1, platform: 'ios', commit, parts: ['model'], cases: [],
  scenarios: entries.map(([name, result, message]) => ({ capability: 'a', name, result, durationMs: 1, message })),
});
const findings = (r) => check([r].flat(), scenarios, modes, commit).findings;

test('complete: every scenario has run, but for a journey that the model cannot run', () => {
  const r = check([report(['runs', 'passed'])], scenarios, modes, commit);
  assert.deepEqual([r.findings, r.failed], [[], []]);
  assert.deepEqual(r.counts.get('a'), { passed: 1, failed: 0, notRun: 1 });
});

test('a scenario that is no journey must run, whatever step it needs', () => {
  assert.deepEqual(findings(report(['runs', 'skipped', needs])), [`skipped: a: runs: ${needs}`]);
});

test('finds what is missing, twice, unknown, not run as written, or of another run', () => {
  assert.deepEqual(findings(report()), ['missing: a: runs']);
  assert.deepEqual(findings([report(['runs', 'passed']), report(['runs', 'passed'])]), ['twice: a: runs']);
  assert.deepEqual(findings(report(['runs', 'passed'], ['other', 'passed'])), ['unknown: a: other']);
  assert.deepEqual(findings(report(['runs', 'retried'])), ['retried: a: runs: no message']);
  assert.deepEqual(findings(report(['runs', 'passed'], ['Journey: needs', 'passed'])), ['ran without the simulator: a: Journey: needs: step 219 needs it']);
  assert.match(findings({ ...report(['runs', 'passed']), commit: 'b'.repeat(40) })[0], /^commit/);
  assert.match(findings({ ...report(['runs', 'passed']), platform: 'web' })[0], /^platform/);
});

test('two files must not both have a step', () => {
  const steps = (name, value) => writeFileSync(path.join(folder, name), JSON.stringify(value));
  steps('a.json', { 1: { model: true, row: null } });
  steps('b.json', { 2: { model: false, row: null } });
  assert.deepEqual([...readModes(folder).keys()], [1, 2]);
  steps('c.json', { 2: { model: true, row: null } });
  assert.throws(() => readModes(folder), /step 2 has a row in another file/);
});

test('the exit codes: 1 for a file that is no report, 2 without one', () => {
  const file = path.join(folder, 'report.txt');
  writeFileSync(file, '{}');
  assert.equal(spawnSync('node', [SCRIPT, file]).status, 1);
  assert.equal(spawnSync('node', [SCRIPT]).status, 2);
});
