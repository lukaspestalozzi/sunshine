// The tests of verify-ios27-report.mjs.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { findings, JOB } from './verify-ios27-report.mjs';

const result = (name, result) => ({ capability: 'a', name, result });

test('is fine only when every journey of the job passed and no other ran', () => {
  assert.deepEqual(findings(['a: x', 'a: y'], { scenarios: [result('x', 'passed'), result('y', 'passed')] }), []);
  const found = findings(['a: x', 'a: y', 'a: z'], { scenarios: [{ ...result('x', 'skipped'), message: 'not run: no iPad' }, result('y', 'failed'), result('w', 'passed')] });
  assert.deepEqual(found, ['skipped: a: x: not run: no iPad', 'failed: a: y: ', 'missing: a: z', 'no journey of the job: a: w']);
});

/** Runs the script without a report, against a `gh` that answers with this job of the run. */
function withoutReport(job, options = ['--run', '77', '--repo', 'a/b']) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'verify-ios27-'));
  try {
    writeFileSync(path.join(dir, 'jobs.json'), JSON.stringify([{ jobs: [job] }]));
    writeFileSync(path.join(dir, 'gh'), `#!/bin/sh\ncat "${dir}/jobs.json"\n`);
    chmodSync(path.join(dir, 'gh'), 0o755);
    const script = fileURLToPath(new URL('./verify-ios27-report.mjs', import.meta.url));
    return spawnSync(process.execPath, [script, path.join(dir, 'ios27.json'), ...options], { encoding: 'utf8', env: { ...process.env, PATH: `${dir}:${process.env.PATH}` } });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('warns when GitHub had no Mac for the job, and fails for every other missing report', () => {
  // As GitHub's API gave the job in the run 51754571109 of 25 December 2026.
  const lost = { name: JOB, status: 'completed', conclusion: 'cancelled', runner_name: '', steps: [] };
  const warned = withoutReport(lost);
  assert.equal(warned.status, 0, warned.stderr);
  assert.match(warned.stdout, /^::warning title=.*::.*no Mac/m);
  const steps = [{ name: 'Set up job', status: 'completed', conclusion: 'success' }];
  assert.notEqual(withoutReport({ ...lost, conclusion: 'failure', runner_name: 'GitHub Actions 1', steps }).status, 0);
  assert.notEqual(withoutReport({ ...lost, conclusion: 'skipped' }).status, 0);
  assert.notEqual(withoutReport({ ...lost, name: 'another job' }).status, 0);
  assert.notEqual(withoutReport(lost, []).status, 0);
});

test('names the job as the workflow does', () => {
  const workflow = readFileSync(fileURLToPath(new URL('../../.github/workflows/ci.yml', import.meta.url)), 'utf8');
  assert.ok(workflow.includes(`\n  ios27:\n    name: "${JOB}"\n`));
});
