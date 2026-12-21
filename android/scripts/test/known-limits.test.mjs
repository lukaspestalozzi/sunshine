// The tests of known-limits.mjs: the repository's list is valid and names scenarios that exist; a
// list with a fault is refused; the report passes only when the failed scenarios are exactly the
// listed ones, and fails on a failure that is not listed, a listed scenario that passed or is
// missing, and a failed case.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { byLimits, readLimits, reportFindings, validateLimits } from '../known-limits.mjs';

const SCRIPT = fileURLToPath(new URL('../known-limits.mjs', import.meta.url));
const ROOT = path.resolve(path.dirname(SCRIPT), '..', '..');
const COMMIT = 'a'.repeat(40);
const temps = [];
const temp = () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'known-limits-'));
  temps.push(dir);
  return dir;
};
after(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

let listing;
before(async () => {
  const { list } = await import(pathToFileURL(path.join(ROOT, 'tools/spec/list.mjs')).href);
  listing = list(ROOT, { platform: 'android' }).scenarios;
});

const A = 'my-location: A withdrawn access found at a tap removes the dot without a notice';
const B = 'map-screen: The map opens';
const C = 'map-screen: A pinch zooms';
const list = (scenarios, selftest = []) => ({ format: 1, scenarios: scenarios.map((id) => ({ id, why: 'the emulator cannot do it' })), selftest: selftest.map((id) => ({ id, why: 'the emulator cannot do it' })) });
const limitsOf = (l) => ({ scenarios: new Map(l.scenarios.map((e) => [e.id, e.why])), selftest: new Map(l.selftest.map((e) => [e.id, e.why])) });
const entry = (id, result) => {
  const [capability, name] = id.split(': ');
  return { capability, name, result, durationMs: 1000, ...(result === 'failed' ? { failedStep: { index: 2, text: 'a step', message: 'it failed' } } : {}) };
};
const report = (scenarios, cases = [{ name: 'ref-1', result: 'passed' }]) => ({ format: 1, platform: 'android', commit: COMMIT, parts: ['shard-1'], scenarios, cases });

describe('the list', () => {
  it('of the repository is valid, and each of its scenarios is an Android scenario', () => {
    const limits = readLimits(ROOT);
    // The entries left as the driver passed their tests (change emulator-driver, L11): the
    // scenarios' list is empty since 4.7, the self-test's since the switch (S1); the list and its
    // gate go next (S4, decision 4). Until then nothing is added to it.
    assert.equal(limits.scenarios.size + limits.selftest.size, 0);
    const android = new Set(listing.map((s) => `${s.capability}: ${s.name}`));
    for (const id of limits.scenarios.keys()) assert.ok(android.has(id), id);
  });

  it('refuses an unknown field, another format, a missing reason, a bad id and a scenario listed twice', () => {
    assert.deepEqual(validateLimits(list([A], [B])), []);
    const bad = { format: 2, scenarios: [{ id: A, why: 'x' }, { id: A, why: 'y' }, { id: 'no capability', why: 'z' }, { id: B, why: ' ' }, { id: C, why: 'w', step: 26 }], selftest: 'none', extra: 1 };
    const problems = validateLimits(bad).join('\n');
    for (const re of [/unknown field "extra"/, /format must be 1/, /selftest must be a list/, /scenarios\[1\]: ".*" is listed twice/, /scenarios\[2\]: id must be/, /scenarios\[3\]: why must name the reason/, /scenarios\[4\]: unknown field "step"/]) assert.match(problems, re);
    assert.deepEqual(validateLimits([]), ['the list is not an object']);
  });

  it('cannot be read when it is missing or not valid', () => {
    const root = temp();
    assert.throws(() => readLimits(root), /android\/known-limits\.json cannot be read/);
    mkdirSync(path.join(root, 'android'));
    writeFileSync(path.join(root, 'android/known-limits.json'), JSON.stringify({ format: 1, scenarios: [] }));
    assert.throws(() => readLimits(root), /selftest must be a list/);
  });
});

describe('the results sorted by the list', () => {
  it('names the unlisted failures, the listed failures and the listed tests that passed', () => {
    const listed = new Set([A, B]);
    assert.deepEqual(byLimits([{ id: A, ok: false }, { id: B, ok: true }, { id: C, ok: false }], listed), { failed: [C], limits: [A], passed: [B] });
  });
});

describe('the report against the list', () => {
  const limits = limitsOf(list([A]));

  it('passes when exactly the listed scenarios failed and every case passed', () => {
    const r = reportFindings(report([entry(A, 'failed'), entry(B, 'passed')]), limits);
    assert.deepEqual(r, { problems: [], limits: [A] });
  });

  it('fails on a failure that is not listed, a listed scenario that passed or is missing, a failed case', () => {
    assert.match(reportFindings(report([entry(A, 'failed'), entry(C, 'failed')]), limits).problems.join('\n'), /A pinch zooms: failed, and android\/known-limits\.json does not list it/);
    assert.match(reportFindings(report([entry(A, 'passed')]), limits).problems.join('\n'), /without a notice: passed, but android\/known-limits\.json lists it as a known limit: take it off the list/);
    assert.match(reportFindings(report([entry(B, 'passed')]), limits).problems.join('\n'), /without a notice: android\/known-limits\.json lists it, but the report holds no such scenario/);
    assert.match(reportFindings(report([entry(A, 'failed')], [{ name: 'ref-1', result: 'failed', message: 'off' }]), limits).problems.join('\n'), /case ref-1: failed \(a case is never a known limit\)/);
    assert.match(reportFindings(report([entry(A, 'expected-to-fail')]), limits).problems.join('\n'), /expected-to-fail, not a result of a test that ran as written/);
  });

  it('gives the exit codes 0, 1 and 2 from the command line, and writes the summary', () => {
    const root = temp();
    mkdirSync(path.join(root, 'android'));
    writeFileSync(path.join(root, 'android/known-limits.json'), JSON.stringify(list([A])));
    const run = (r, extra = []) => {
      const file = path.join(root, 'report.json');
      writeFileSync(file, JSON.stringify(r));
      return spawnSync(process.execPath, [SCRIPT, '--root', root, '--report', file, ...extra], { encoding: 'utf8' });
    };
    const summary = path.join(root, 'summary.md');
    const good = run(report([entry(A, 'failed'), entry(B, 'passed')]), ['--summary', summary]);
    assert.equal(good.status, 0, good.stdout + good.stderr);
    assert.match(good.stdout, /1 of 1 listed scenarios failed as listed; every other test passed/);
    assert.match(readFileSync(summary, 'utf8'), /known limit: my-location: A withdrawn access .*: the emulator cannot do it/);
    const red = run(report([entry(A, 'failed'), entry(B, 'failed')]));
    assert.equal(red.status, 1);
    assert.match(red.stdout, /FAILED, 1 problems/);
    assert.equal(run({ ...report([entry(A, 'failed')]), platform: 'web' }).status, 2);
    assert.equal(run({ format: 1 }).status, 2);
    assert.equal(spawnSync(process.execPath, [SCRIPT, '--root', root], { encoding: 'utf8' }).status, 2);
    assert.equal(spawnSync(process.execPath, [SCRIPT, '--root', root, '--report', 'x', '--accept', 'y'], { encoding: 'utf8' }).status, 2);
  });
});
