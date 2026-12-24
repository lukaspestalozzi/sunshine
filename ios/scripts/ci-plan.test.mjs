// The tests of ci-plan.mjs: what it reads, and that the workflow knows the same jobs.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { DEFAULT_ROOT } from '../../tools/spec/lib/cli.mjs';
import { JOBS, missing, PLAN, readPlan } from './ci-plan.mjs';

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
  const root = rootWith('{"jobs": ["selftest", "ios27"]}');
  try {
    assert.equal(plan(root)[1], 'jobs=,selftest,ios27,');
    assert.equal(plan(root, '--only', 'ios27')[1], 'jobs=,ios27,');
    assert.equal(plan(root, '--only', 'model')[1], 'jobs=,,');
    assert.equal(plan(root, '--only', 'nothing')[0], 2);
    assert.equal(plan(root, '--has', 'ios27')[1], 'run=true');
    const [code, out, err] = plan(root, '--has', 'cases');
    assert.deepEqual([code, out], [0, 'run=false']);
    assert.match(err, /cases is switched off in ios\/harness\/ci.json/);
    assert.equal(plan(root, '--has', 'nothing')[0], 2);
    assert.deepEqual(plan(root, '--has', 'ios27', '--run', 'echo it runs; exit 3').slice(0, 2), [3, 'it runs']);
    assert.deepEqual(plan(root, '--has', 'cases', '--run', 'echo it runs; exit 3').slice(0, 2), [0, '']);
  } finally {
    rmSync(root, { recursive: true });
  }
});

test('with --all it fails while a job is off, and names it', () => {
  const root = rootWith(JSON.stringify({ jobs: JOBS.filter((j) => j !== 'model' && j !== 'ios27') }));
  try {
    const [code, out] = plan(root, '--all');
    assert.equal(code, 1);
    assert.match(out, /switches these test jobs off.*: model, ios27\. Add them/);
    writeFileSync(path.join(root, PLAN), JSON.stringify({ jobs: JOBS }));
    assert.deepEqual(plan(root, '--all').slice(0, 2), [0, `every test job is switched on: ${JOBS.join(', ')}`]);
    assert.equal(plan(root, '--all', '--has', 'model')[0], 2);
  } finally {
    rmSync(root, { recursive: true });
  }
});

test('the report of a pull request asks for every job, whatever is switched on', () => {
  const workflow = readFileSync(path.join(DEFAULT_ROOT, '.github/workflows/ci.yml'), 'utf8');
  const job = /\n {2}report-ios:\n([\s\S]*?)\n {2}[\w-]+:\n/.exec(workflow)[1];
  assert.match(job, /run: node ios\/scripts\/ci-plan\.mjs --all/);
  const condition = /\n {4}if: (.*)/.exec(job)[1];
  assert.match(condition, /needs\.plan\.outputs\.ios == 'true'/);
  assert.doesNotMatch(condition, /outputs\.jobs/);
  assert.deepEqual(missing(readPlan()), []);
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

test('a full iOS job runs when the plan of the run holds iOS (DX-4), or in a suite by hand', () => {
  const workflow = readFileSync(path.join(DEFAULT_ROOT, '.github/workflows/ci.yml'), 'utf8');
  const jobs = new Map(workflow.split(/\n(?= {2}[\w-]+:\n)/).map((text) => [/^ {2}([\w-]+):/.exec(text)?.[1], text]));
  const head = (name) => {
    const text = jobs.get(name);
    return { needs: /\n {4}needs: \[?([^\]\n]*)/.exec(text)?.[1].split(', ') ?? [], condition: /\n {4}if: ([\s\S]*?)\n {4}[\w-]+:/.exec(text)[1] };
  };
  for (const name of ['ios-model', 'ios-model-report', 'ios-build', 'report-ios']) {
    const { needs, condition } = head(name);
    assert.ok(needs.includes('plan'), name);
    assert.match(condition, /needs\.plan\.outputs\.ios == 'true'/, name);
    assert.doesNotMatch(condition, /'pull_request'|refs\/heads\/main/, name);
  }
  assert.match(head('ios-build').condition, /!cancelled\(\)[\s\S]*'workflow_dispatch' && inputs\.platform == 'ios' && inputs\.select == 'suite'/);
  // By hand `plan` is skipped, and a skip goes on to every job after it unless its condition asks for more.
  const after = [...jobs.keys()].filter((name) => name !== 'report-ios' && /^ios/.test(name ?? '') && head(name).needs.includes('ios-build'));
  assert.deepEqual(after, ['ios-selftest', 'ios-scenarios', 'ios-process', 'ios-timing', 'ios-devices', 'ios-restarts', 'ios27']);
  for (const name of after) assert.match(head(name).condition, /!cancelled\(\) && needs\.ios-build\.result == 'success' && contains\(/, name);
});
