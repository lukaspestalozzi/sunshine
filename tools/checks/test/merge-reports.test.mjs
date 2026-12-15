// The merge of partial reports (DX-4): the shards, the timing job and the case runner each write
// a part; merge-reports.mjs joins them into the platform's report.

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { validateReport } from '../lib/report.mjs';
import { COMMIT, FIXTURE, check, fixtureReport, fixtureRoot, reportFile, runTool, tmpDir } from './helpers.mjs';

const F = FIXTURE;
const entry = (name, more = {}) => ({ capability: F.capability, name, result: 'passed', durationMs: 5, ...more });
const part = (name, scenarios, cases = [], more = {}) => ({ format: 1, platform: 'web', commit: COMMIT, parts: [name], scenarios, cases, ...more });
const failedStep = { index: 1, text: 'the app is launched', message: 'the app did not start' };

/** The parts of a web run of the fixture: the case runner, two shards and the timing job. */
function parts() {
  return {
    cases: part('cases', [entry(F.caseScenario)], [{ name: F.case, result: 'passed' }]),
    'shard-1': part('shard-1', [entry(F.website), entry(F.doubleTap)]),
    'shard-2': part('shard-2', [entry(F.details)]),
    timing: part('timing', [entry(F.timing)]),
  };
}

function merge(reports, { names } = {}) {
  const out = path.join(tmpDir('checks-merged-'), 'report.json');
  const files = reports.map((r, k) => reportFile(r, names ? names[k] : `part-${k}.json`));
  const r = runTool('merge-reports.mjs', ['--out', out, ...files]);
  return { ...r, out: r.stdout + r.stderr, file: out, files, report: existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : null };
}

test('the parts of a run merge into the platform\'s report, which the report check accepts', () => {
  const p = parts();
  const m = merge([p['shard-2'], p.timing, p.cases, p['shard-1']]);
  assert.equal(m.status, 0, m.out);
  assert.deepEqual(validateReport(m.report), []);
  assert.deepEqual(m.report.parts, ['cases', 'shard-1', 'shard-2', 'timing']);
  assert.equal(m.report.platform, 'web');
  assert.equal(m.report.commit, COMMIT);
  assert.deepEqual(m.report.scenarios.map((s) => s.name), [F.doubleTap, F.timing, F.details, F.caseScenario, F.website], 'sorted by capability and name');
  assert.deepEqual(m.report.cases, [{ name: F.case, result: 'passed' }]);
  const r = check(fixtureRoot(), m.report);
  assert.equal(r.status, 0, r.out);
});

test('the same parts give the same bytes in any order', () => {
  const p = parts();
  const a = merge([p.cases, p['shard-1'], p['shard-2'], p.timing]);
  const b = merge([p.timing, p['shard-2'], p['shard-1'], p.cases]);
  assert.equal(a.status, 0, a.out);
  assert.equal(readFileSync(a.file, 'utf8'), readFileSync(b.file, 'utf8'));
  assert.match(readFileSync(a.file, 'utf8'), /^\{\n {2}"format": 1,\n {2}"platform": "web",/);
});

test('a merged report merges again with a further part', () => {
  const p = parts();
  const first = merge([p.cases, p['shard-1']]);
  const second = merge([first.report, p['shard-2'], p.timing]);
  assert.equal(second.status, 0, second.out);
  assert.deepEqual(second.report.parts, ['cases', 'shard-1', 'shard-2', 'timing']);
  assert.equal(second.report.scenarios.length, 5);
});

test('one part alone is merged as it is; a part without its scenario leaves the report incomplete', () => {
  const p = parts();
  const m = merge([p.cases, p['shard-1'], p.timing]);
  assert.equal(m.status, 0, m.out);
  const r = check(fixtureRoot(), m.report);
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /\[missing-scenario\] fixture: The details are expanded when they are stored so/);
});

test('a scenario reported twice with the same result is kept once, as the part that sorts first holds it', () => {
  const p = parts();
  p['shard-2'].scenarios.push(entry(F.doubleTap, { durationMs: 99 }));
  const m = merge([p['shard-2'], p['shard-1'], p.cases, p.timing]);
  assert.equal(m.status, 0, m.out);
  assert.equal(m.report.scenarios.filter((s) => s.name === F.doubleTap).length, 1);
  assert.equal(m.report.scenarios.find((s) => s.name === F.doubleTap).durationMs, 5, 'the entry of shard-1');
});

test('a scenario reported twice with different results fails the merge and writes nothing', () => {
  const p = parts();
  p['shard-2'].scenarios.push(entry(F.doubleTap, { result: 'failed', failedStep }));
  const m = merge([p['shard-1'], p['shard-2'], p.cases, p.timing], { names: ['shard-1.json', 'shard-2.json', 'cases.json', 'timing.json'] });
  assert.equal(m.status, 1, m.out);
  assert.match(m.stderr, /scenario "fixture: A double tap zooms in by one level about the tapped point": reported twice with different results: passed in .*shard-1\.json, failed in .*shard-2\.json/);
  assert.match(m.stderr, /nothing written/);
  assert.equal(m.report, null);
});

test('a failure hidden by a later green run of the same scenario is such a contradiction', () => {
  const again = part('shard-1-again', [entry(F.website), entry(F.doubleTap)]);
  const p = parts();
  p['shard-1'].scenarios[0] = entry(F.website, { result: 'failed', failedStep });
  const m = merge([p['shard-1'], again, p['shard-2'], p.cases, p.timing]);
  assert.equal(m.status, 1, m.out);
  assert.match(m.stderr, /The website's settings hold no Offline maps entry": reported twice with different results/);
});

test('a case reported twice with different results fails the merge', () => {
  const p = parts();
  const second = part('cases-2', [], [{ name: F.case, result: 'failed', message: 'the azimuth differs' }]);
  const m = merge([p.cases, second]);
  assert.equal(m.status, 1, m.out);
  assert.match(m.stderr, /case "ref-1": reported twice with different results: passed in .*, failed in /);
});

test('parts of another platform or another commit do not merge', () => {
  const p = parts();
  let m = merge([p.cases, { ...p['shard-1'], platform: 'android' }]);
  assert.equal(m.status, 1, m.out);
  assert.match(m.stderr, /the platform is android, but .* is of web/);
  m = merge([p.cases, { ...p['shard-1'], commit: 'b'.repeat(40) }]);
  assert.equal(m.status, 1, m.out);
  assert.match(m.stderr, /the commit is b{40}, but .* is of a{40}/);
  assert.equal(m.report, null);
});

test('the same part given twice does not merge', () => {
  const p = parts();
  const m = merge([p['shard-1'], p.cases, p['shard-1']]);
  assert.equal(m.status, 1, m.out);
  assert.match(m.stderr, /the part "shard-1" is also in /);
});

test('a part that is no report in the format, or is missing, fails the merge and names the file', () => {
  const p = parts();
  p['shard-1'].scenarios[0].result = 'flaky';
  let m = merge([p.cases, p['shard-1']], { names: ['cases.json', 'shard-1.json'] });
  assert.equal(m.status, 1, m.out);
  assert.match(m.stderr, /shard-1\.json: scenario .*: unknown result "flaky"/);
  assert.equal(m.report, null);
  const out = path.join(tmpDir(), 'report.json');
  m = runTool('merge-reports.mjs', ['--out', out, reportFile(p.cases), path.join(tmpDir(), 'missing.json')]);
  assert.equal(m.status, 1, m.out);
  assert.match(m.stderr, /missing\.json: cannot be read \(ENOENT\)/);
  assert.equal(existsSync(out), false);
  m = runTool('merge-reports.mjs', ['--out', out, reportFile('not json')]);
  assert.equal(m.status, 1, m.out);
  assert.match(m.stderr, /the report is not JSON/);
});

test('skipped and retried entries pass the merge unchanged: the report check fails on them, not the merge', () => {
  const p = parts();
  p['shard-2'].scenarios[0].result = 'skipped';
  const m = merge(Object.values(p));
  assert.equal(m.status, 0, m.out);
  assert.equal(m.report.scenarios.find((s) => s.name === F.details).result, 'skipped');
  const r = check(fixtureRoot(), m.report);
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /\[skipped-scenario\]/);
});

test('every field of an entry survives the merge', () => {
  const full = fixtureReport();
  Object.assign(full.scenarios[0], { result: 'failed', failedStep: { index: 3, text: 'the map zoom is 13 (±0.01)', message: 'found 12' }, message: 'm', artifacts: ['a.zip'] });
  Object.assign(full.cases[0], { result: 'failed', durationMs: 2, values: [{ field: 'azimuth_deg', expected: 1, actual: 2, tolerance: 0.2 }], message: 'n' });
  const m = merge([full]);
  assert.equal(m.status, 0, m.out);
  assert.deepEqual(m.report.scenarios.find((s) => s.name === full.scenarios[0].name), full.scenarios[0]);
  assert.deepEqual(m.report.cases[0], full.cases[0]);
});

test('merge-reports.mjs: usage errors exit with 2', () => {
  assert.equal(runTool('merge-reports.mjs', [reportFile(parts().cases)]).status, 2, 'no --out');
  assert.equal(runTool('merge-reports.mjs', ['--out', path.join(tmpDir(), 'r.json')]).status, 2, 'no part');
  assert.equal(runTool('merge-reports.mjs', ['--out', path.join(tmpDir(), 'r.json'), '--force', reportFile(parts().cases)]).status, 2, 'an unknown option');
});
