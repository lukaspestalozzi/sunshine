// The tests of ci-plan.mjs: what it reads, and that the workflow knows the same jobs.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { DEFAULT_ROOT } from '../../tools/spec/lib/cli.mjs';
import { JOBS, PLAN, readPlan } from './ci-plan.mjs';

function rootWith(content) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'ci-plan-'));
  mkdirSync(path.join(root, 'ios/harness'), { recursive: true });
  writeFileSync(path.join(root, PLAN), content);
  return root;
}

function plan(root, ...args) {
  const r = spawnSync(process.execPath, [path.join(DEFAULT_ROOT, 'ios/scripts/ci-plan.mjs'), '--root', root, ...args], { encoding: 'utf8' });
  return [r.status, r.stdout.trimEnd(), r.stderr];
}

test('prints the jobs between commas, and whether one runs', () => {
  const root = rootWith('{"jobs": ["selftest", "ios26"]}');
  try {
    assert.equal(plan(root)[1], 'jobs=,selftest,ios26,');
    assert.equal(plan(root, '--has', 'ios26')[1], 'run=true');
    const [code, out, err] = plan(root, '--has', 'cases');
    assert.deepEqual([code, out], [0, 'run=false']);
    assert.match(err, /cases is switched off in ios\/harness\/ci.json/);
    assert.equal(plan(root, '--has', 'nothing')[0], 2);
    assert.deepEqual(plan(root, '--has', 'ios26', '--run', 'echo it runs; exit 3').slice(0, 2), [3, 'it runs']);
    assert.deepEqual(plan(root, '--has', 'cases', '--run', 'echo it runs; exit 3').slice(0, 2), [0, '']);
  } finally {
    rmSync(root, { recursive: true });
  }
});

test('refuses a list with an unknown job', () => {
  const root = rootWith('{"jobs": ["selftests"]}');
  try {
    assert.throws(() => readPlan(root), /unknown job selftests/);
  } finally {
    rmSync(root, { recursive: true });
  }
});

test('the workflow asks for every job of the list, and for no other', () => {
  readPlan();
  const workflow = readFileSync(path.join(DEFAULT_ROOT, '.github/workflows/ci.yml'), 'utf8');
  const asked = [
    ...[...workflow.matchAll(/contains\((?:needs\.ios-build|steps\.plan)\.outputs\.jobs, ',([\w-]+),'\)/g)].map((m) => m[1]),
    ...[...workflow.matchAll(/ci-plan\.mjs --has ([\w-]+)/g)].map((m) => m[1]),
  ];
  assert.deepEqual([...new Set(asked)].sort(), [...JOBS].sort());
});
