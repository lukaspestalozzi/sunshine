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
  { id: 'a: runs', capability: 'a', numbers: [1, 2] },
  { id: 'a: needs', capability: 'a', numbers: [1, 219] },
];
const needs = 'not run: needs the simulator for step 219 (D6.6: a power loss)';
const report = (...entries) => ({
  format: 1, platform: 'ios', commit, parts: ['model'], cases: [],
  scenarios: entries.map(([name, result, message]) => ({ capability: 'a', name, result, durationMs: 1, message })),
});
const findings = (r) => check([r].flat(), scenarios, modes, commit).findings;

test('complete: what the model can run has run, the rest says why not', () => {
  const r = check([report(['runs', 'passed'], ['needs', 'skipped', needs])], scenarios, modes, commit);
  assert.deepEqual([r.findings, r.failed, r.refused], [[], [], []]);
  assert.deepEqual(r.counts.get('a'), { passed: 1, failed: 0, notRun: 1 });
  assert.deepEqual(findings([report(['runs', 'passed']), report(['needs', 'skipped', needs])]), []);
});

test('a step that is refused while it runs is complete, and is named', () => {
  const r = check([report(['runs', 'skipped', 'not run: needs the simulator: a window'], ['needs', 'skipped', needs])], scenarios, modes, commit);
  assert.deepEqual(r.findings, []);
  assert.equal(r.refused.length, 1);
});

test('finds what is missing, twice, unknown, without a reason, or of another run', () => {
  const rest = ['needs', 'skipped', needs];
  assert.deepEqual(findings(report(rest)), ['missing: a: runs']);
  assert.deepEqual(findings([report(['runs', 'passed'], rest), report(['runs', 'passed'])]), ['twice: a: runs']);
  assert.deepEqual(findings(report(['runs', 'passed'], rest, ['other', 'passed'])), ['unknown: a: other']);
  assert.deepEqual(findings(report(['runs', 'skipped', 'later'], rest)), ['not run without a reason: a: runs: later']);
  assert.deepEqual(findings(report(['runs', 'retried'], rest)), ['retried: a: runs']);
  assert.deepEqual(findings(report(['runs', 'passed'], ['needs', 'passed'])), ['ran without the simulator: a: needs: step 219 needs it']);
  assert.match(findings({ ...report(['runs', 'passed'], rest), commit: 'b'.repeat(40) })[0], /^commit/);
  assert.match(findings({ ...report(['runs', 'passed'], rest), platform: 'web' })[0], /^platform/);
});

test('two files must not both have a step', () => {
  const steps = (name, value) => writeFileSync(path.join(folder, name), JSON.stringify({ package: name, steps: value }));
  steps('a.json', { 1: { model: true, d66: '' } });
  steps('b.json', { 2: { model: false, d66: '' } });
  assert.deepEqual([...readModes(folder).keys()], [1, 2]);
  steps('c.json', { 2: { model: true, d66: '' } });
  assert.throws(() => readModes(folder), /step 2 has a row in another file/);
});

test('the exit codes: 1 for a file that is no report, 2 without one', () => {
  const file = path.join(folder, 'report.txt');
  writeFileSync(file, '{}');
  assert.equal(spawnSync('node', [SCRIPT, file]).status, 1);
  assert.equal(spawnSync('node', [SCRIPT]).status, 2);
});
