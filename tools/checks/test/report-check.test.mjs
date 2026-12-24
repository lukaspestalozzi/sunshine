// The report check of QA-3 (report-check.mjs): exit 0 only for a complete report, 3 for a
// complete report with failed tests, 1 for an incomplete one, 2 when the check cannot run.
//
// `cli: true` runs the command itself; the other tests run its verdict and its printing inside
// this process (helpers.mjs, check).

import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { list } from '../../spec/list.mjs';
import { VALID, replaceOnce } from '../../spec/test/helpers.mjs';
import { allCases, casePlatforms } from '../lib/expected.mjs';
import { COMMIT, FIXTURE, REPO, check, commit, fixtureReport, fixtureRoot, git, put, reportFile, runTool, scenario, tmpDir } from './helpers.mjs';

const F = FIXTURE;
const root = fixtureRoot();
const failedStep = { index: 3, text: 'the map zoom is 13 (±0.01)', message: 'the map zoom is 12' };
const CASE_STEP = { index: 3, text: 'the result of the case is as expected', message: 'azimuth_deg differs' };

/** The report check on the fixture report after `change`: its status and output. */
function verdict(change, options) {
  const report = fixtureReport(options?.platform ?? 'web', options);
  change?.(report);
  return check(options?.root ?? root, report, options);
}

test('a complete report with every test passed: exit 0', () => {
  for (const platform of ['web', 'android', 'ios']) {
    const r = verdict(null, { platform, cli: true });
    assert.equal(r.status, 0, r.out);
    assert.match(r.stdout, new RegExp(`report-check: ${platform}: COMPLETE: all \\d+ tests passed`));
  }
});

// --- incomplete: exit 1 ---------------------------------------------------------------------------

test('a missing scenario: exit 1, named', () => {
  const r = verdict((report) => { report.scenarios = report.scenarios.filter((s) => s.name !== F.details); }, { cli: true });
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /^report-check: \[missing-scenario\] fixture: The details are expanded when they are stored so: the report does not hold this scenario$/m);
  assert.match(r.stdout, /INCOMPLETE: 1 finding$/m);
});

test('a missing case: exit 1, named', () => {
  const r = verdict((report) => { report.cases = []; });
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /^report-check: \[missing-case\] ref-1: the report does not hold this case$/m);
});

test('an empty report names every scenario and case', () => {
  const r = verdict((report) => { report.scenarios = []; report.cases = []; });
  assert.equal(r.status, 1, r.out);
  assert.equal(r.stdout.match(/\[missing-scenario\]/g).length, 5);
  assert.equal(r.stdout.match(/\[missing-case\]/g).length, 1);
});

test('an extra scenario: exit 1, with what it is', () => {
  const extra = (name, capability = F.capability) => verdict((report) => { report.scenarios.push({ capability, name, result: 'passed', durationMs: 1 }); });
  let r = extra('A scenario that nobody wrote');
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /\[extra-scenario\] fixture: A scenario that nobody wrote: openspec\/specs\/ holds no scenario of this capability and name/);
  r = extra(F.manual);
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /\[extra-scenario\] fixture: Manual check: .*: a manual check, which the product owner runs and no report holds \(QA-7\)/);
  r = extra(F.offline);
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /\[extra-scenario\] fixture: The Offline maps entry opens its page: no scenario of web: its tags are `@android @ios`/);
  r = extra(F.doubleTap, 'another-capability');
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /\[extra-scenario\] another-capability: A double tap/);
});

test('an extra case: exit 1, named', () => {
  const r = verdict((report) => { report.cases.push({ name: 'ref-999', result: 'passed' }); });
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /\[extra-case\] ref-999: spec\/cases\/ and spec\/extra-cases\/ hold no case of this name for web/);
});

for (const result of ['skipped', 'pending', 'expected-to-fail', 'retried']) {
  test(`a scenario that is ${result}: exit 1, named`, () => {
    const r = verdict((report) => { scenario(report, F.website).result = result; });
    assert.equal(r.status, 1, r.out);
    assert.match(r.stdout, new RegExp(`^report-check: \\[${result}-scenario\\] fixture: The website's settings hold no Offline maps entry: `, 'm'));
  });
  test(`a case that is ${result}: exit 1, named, and its case scenario with it`, () => {
    const r = verdict((report) => { report.cases[0].result = result; scenario(report, F.caseScenario).result = result; });
    assert.equal(r.status, 1, r.out);
    assert.match(r.stdout, new RegExp(`^report-check: \\[${result}-case\\] ref-1: `, 'm'));
    assert.match(r.stdout, new RegExp(`^report-check: \\[${result}-scenario\\] fixture: The sun position`, 'm'));
  });
}

test('a retried scenario that passed in the end is still incomplete, not green', () => {
  const r = verdict((report) => { Object.assign(scenario(report, F.doubleTap), { result: 'retried', failedStep }); });
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /\[retried-scenario\].*a test runs once, as written/);
});

test('an unknown result value or an unknown field: exit 1', () => {
  let r = verdict((report) => { scenario(report, F.details).result = 'xfail'; }, { cli: true });
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /\[invalid\] scenario "fixture: The details are expanded when they are stored so": unknown result "xfail"/);
  r = verdict((report) => { scenario(report, F.details).expectedFailure = true; });
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /\[invalid\] scenarios\[1\]: unknown field "expectedFailure"/);
  r = verdict((report) => { report.cases[0].skipped = true; });
  assert.equal(r.status, 1, r.out);
  r = verdict((report) => { report.retries = 2; });
  assert.equal(r.status, 1, r.out);
});

test('a report that is missing or is not JSON: exit 1', () => {
  let r = runTool('report-check.mjs', ['--root', root, '--platform', 'web', '--commit', COMMIT, '--report', path.join(tmpDir(), 'none.json')]);
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /\[invalid\] .*none\.json cannot be read \(ENOENT\): the run wrote no report/);
  r = runTool('report-check.mjs', ['--root', root, '--platform', 'web', '--commit', COMMIT, '--report', reportFile('{"format": 1')]);
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /\[invalid\] the report is not JSON/);
});

test('a report of another platform or of another commit: exit 1', () => {
  let r = check(root, fixtureReport('android'), { platform: 'web' });
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /\[platform\] the report is of android, not of web/);
  r = verdict((report) => { report.commit = 'b'.repeat(40); });
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /\[commit\] the report is of the commit b{40}, not of a{40}/);
});

test('without --commit the report must be of HEAD of the repository', () => {
  const repo = fixtureRoot();
  git(repo, 'init', '-q', '-b', 'base');
  put(repo, '.gitignore', 'spec/testdata/\n');
  const head = commit(repo, 'fixture');
  const run = (report) => runTool('report-check.mjs', ['--root', repo, '--platform', 'web', '--report', reportFile(report)]);
  let r = run({ ...fixtureReport(), commit: head });
  assert.equal(r.status, 0, r.out);
  r = run(fixtureReport());
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, new RegExp(`\\[commit\\] the report is of the commit a{40}, not of ${head}`));
});

test('a case scenario must carry the result of its case (STEPS.md 2.5)', () => {
  let r = verdict((report) => { Object.assign(report.cases[0], { result: 'failed', message: 'azimuth_deg differs' }); });
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /\[case-result\] fixture: The sun position at Interlaken at noon on 21 December: its result is passed, but its case ref-1 is failed/);
  r = verdict((report) => { Object.assign(scenario(report, F.caseScenario), { result: 'failed', failedStep: CASE_STEP }); });
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /\[case-result\] .*its result is failed, but its case ref-1 is passed/);
});

test('a failing step that the scenario does not have: exit 1', () => {
  let r = verdict((report) => { Object.assign(scenario(report, F.doubleTap), { result: 'failed', failedStep: { ...failedStep, index: 9 } }); });
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /\[failed-step\] fixture: A double tap.*named as step 9, but the scenario has 4 steps/);
  r = verdict((report) => { Object.assign(scenario(report, F.doubleTap), { result: 'failed', failedStep: { ...failedStep, text: 'the map zoom is 13' } }); });
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /\[failed-step\] .*the failing step 3 is named as "the map zoom is 13", but the scenario's step 3 is "the map zoom is 13 \(±0\.01\)"/);
});

// --- complete but red: exit 3 ---------------------------------------------------------------------

test('a complete report with a failed scenario: exit 3, with the failing step', () => {
  const r = verdict((report) => { Object.assign(scenario(report, F.doubleTap), { result: 'failed', failedStep, artifacts: ['traces/double-tap.zip'] }); }, { cli: true });
  assert.equal(r.status, 3, r.out);
  assert.match(r.stdout, /^report-check: \[failed\] scenario fixture: A double tap zooms in by one level about the tapped point\n {4}step 3: the map zoom is 13 \(±0\.01\)\n {4}the map zoom is 12\n {4}kept: traces\/double-tap\.zip$/m);
  assert.match(r.stdout, /report-check: web: COMPLETE, RED: 1 of 6 tests failed \(5 scenarios, 1 case\)$/m);
  assert.doesNotMatch(r.stdout, /INCOMPLETE/);
});

test('a complete report with a failed case: exit 3, with each value, its expected and actual value and its tolerance', () => {
  const r = verdict((report) => {
    Object.assign(report.cases[0], { result: 'failed', values: [{ field: 'azimuth_deg', expected: 180.2, actual: 181.4, tolerance: 0.2 }, { field: 'elevation_deg', expected: 19.9, actual: 18.1, tolerance: 0.1 }] });
    Object.assign(scenario(report, F.caseScenario), { result: 'failed', failedStep: CASE_STEP });
  }, { cli: true });
  assert.equal(r.status, 3, r.out);
  assert.match(r.stdout, /^report-check: \[failed\] case ref-1\n {4}azimuth_deg: expected 180\.2, actual 181\.4, tolerance 0\.2\n {4}elevation_deg: expected 19\.9, actual 18\.1, tolerance 0\.1$/m);
  assert.match(r.stdout, /\[failed\] scenario fixture: The sun position at Interlaken at noon on 21 December\n {4}step 3: the result of the case is as expected/);
  assert.match(r.stdout, /COMPLETE, RED: 2 of 6 tests failed/);
});

test('failed tests in an incomplete report: exit 1, and the failures are printed too', () => {
  const r = verdict((report) => {
    Object.assign(scenario(report, F.doubleTap), { result: 'failed', failedStep });
    report.scenarios = report.scenarios.filter((s) => s.name !== F.details);
  });
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /\[missing-scenario\]/);
  assert.match(r.stdout, /\[failed\] scenario fixture: A double tap/);
  assert.match(r.stdout, /INCOMPLETE: 1 finding; 1 of 5 tests failed/);
});

// --- cases, their platforms and --only cases ------------------------------------------------------

test('cases of spec/extra-cases/ are expected like those of spec/cases/', () => {
  const withExtra = fixtureRoot({ cases: { 'ref-1': ['SKY-1'], 'extra-cases/gen-web-sun-1': ['SKY-1'] } });
  let r = verdict(null, { root: withExtra });
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /\[missing-case\] gen-web-sun-1/);
  r = verdict(null, { root: withExtra, cases: ['ref-1', 'gen-web-sun-1'] });
  assert.equal(r.status, 0, r.out);
});

test('a case with the field platforms is expected only on its platforms', () => {
  const r2 = fixtureRoot({ cases: { 'ref-1': ['SKY-1'], 'android-only': ['SKY-1'] } });
  const file = path.join(r2, 'spec', 'cases', 'android-only', 'case.toml');
  writeFileSync(file, replaceOnce(readFileSync(file, 'utf8'), 'dem = []\n', 'dem = []\nplatforms = ["android"]\n\n[input]\nplatforms = ["web"]\n'));
  let r = verdict(null, { root: r2 });
  assert.equal(r.status, 0, r.out);
  r = verdict(null, { root: r2, platform: 'android' });
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /\[missing-case\] android-only/);
  r = verdict(null, { root: r2, cases: ['ref-1', 'android-only'] });
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /\[extra-case\] android-only: .* hold no case of this name for web/);
});

test('casePlatforms reads the field as spec/cases/README.md writes it', () => {
  assert.deepEqual(casePlatforms('ref = ""\nkind = "x"\n'), ['android', 'ios', 'web']);
  assert.deepEqual(casePlatforms('platforms = ["web"]\n'), ['web']);
  assert.deepEqual(casePlatforms('dem = []\nplatforms = [ "android", "ios", ] # the apps\n[input]\n'), ['android', 'ios']);
  assert.deepEqual(casePlatforms("platforms = [\n  'ios',\n  'web'\n]\n"), ['ios', 'web']);
  assert.deepEqual(casePlatforms('platforms = []\n'), []);
  assert.deepEqual(casePlatforms('# platforms = ["web"]\n[input]\nplatforms = ["web"]\n'), ['android', 'ios', 'web'], 'a comment and a field of a table are not the field');
  assert.throws(() => casePlatforms('platforms = ["windows"]\n'), /cannot read the entry "windows"/);
  assert.throws(() => casePlatforms('platforms = "web"\n'), /cannot read the field/);
  assert.throws(() => casePlatforms('platforms = ["web", "web"]\n'), /twice/);
  assert.throws(() => casePlatforms('platforms = ["web"]\nplatforms = ["ios"]\n'), /written twice/);
});

test('a case name in both spec/cases/ and spec/extra-cases/: the check cannot run, exit 2', () => {
  const clash = fixtureRoot({ cases: { 'ref-1': ['SKY-1'], 'extra-cases/ref-1': ['SKY-1'] } });
  assert.throws(() => allCases(clash), /the case ref-1 is in spec\/cases\/ and in spec\/extra-cases\//);
  const r = verdict(null, { root: clash, cli: true });
  assert.equal(r.status, 2, r.out);
  assert.match(r.stderr, /cannot run: the case ref-1 is in spec\/cases\/ and in spec\/extra-cases\//);
});

test('--only cases: the report of the case runner alone holds the cases and their case scenarios', () => {
  const part = () => {
    const report = fixtureReport();
    report.parts = ['cases'];
    report.scenarios = report.scenarios.filter((s) => s.name === F.caseScenario);
    return report;
  };
  let r = check(root, part(), { extra: ['--only', 'cases'], cli: true });
  assert.equal(r.status, 0, r.out);
  assert.match(r.stdout, /report-check: web \(cases only\): COMPLETE: all 2 tests passed \(1 scenario, 1 case\)/);
  // the same part is not the platform's whole report
  r = check(root, part());
  assert.equal(r.status, 1, r.out);
  assert.equal(r.stdout.match(/\[missing-scenario\]/g).length, 4);
  // nothing else belongs into it
  r = check(root, fixtureReport(), { extra: ['--only', 'cases'] });
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /\[extra-scenario\] fixture: A double tap.*no case scenario: with --only cases/);
  // and it is checked like the whole: missing, skipped, failed
  const noScenario = part();
  noScenario.scenarios = [];
  r = check(root, noScenario, { extra: ['--only', 'cases'] });
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /\[missing-scenario\] fixture: The sun position/);
  const failed = part();
  Object.assign(failed.cases[0], { result: 'failed', values: [{ field: 'azimuth_deg', expected: 1, actual: 2, tolerance: 0.2 }] });
  Object.assign(failed.scenarios[0], { result: 'failed', failedStep: CASE_STEP });
  r = check(root, failed, { extra: ['--only', 'cases'] });
  assert.equal(r.status, 3, r.out);
});

// --- cannot run: exit 2 -----------------------------------------------------------------------------

test('specs with lint findings: the check cannot run, exit 2', () => {
  const broken = fixtureRoot({ specs: { fixture: replaceOnce(VALID, '- THEN the map zoom is 13 (±0.01)', '- THEN the map looks right') } });
  const r = verdict(null, { root: broken, cli: true });
  assert.equal(r.status, 2, r.out);
  assert.match(r.stderr, /cannot run: the specs have 1 lint finding/);
});

test('usage errors and a folder without a commit: exit 2', () => {
  const file = reportFile(fixtureReport());
  assert.equal(runTool('report-check.mjs', ['--root', root, '--report', file, '--commit', COMMIT]).status, 2, 'no platform');
  assert.equal(runTool('report-check.mjs', ['--root', root, '--platform', 'windows', '--report', file, '--commit', COMMIT]).status, 2);
  assert.equal(runTool('report-check.mjs', ['--root', root, '--platform', 'web', '--commit', COMMIT]).status, 2, 'no report');
  assert.equal(runTool('report-check.mjs', ['--root', root, '--platform', 'web', '--report', file, '--commit', 'abc']).status, 2, 'a short commit');
  assert.equal(runTool('report-check.mjs', ['--root', root, '--platform', 'web', '--report', file, '--commit', COMMIT, '--only', 'scenarios']).status, 2);
  const r = runTool('report-check.mjs', ['--root', root, '--platform', 'web', '--report', file], { env: { ...process.env, GIT_CEILING_DIRECTORIES: path.dirname(root) } });
  assert.equal(r.status, 2, r.out);
  assert.match(r.stderr, /no git repository with a commit: name the commit the report must be of with --commit/);
});

test('there is no option that accepts a finding', () => {
  const report = fixtureReport();
  scenario(report, F.details).result = 'skipped';
  for (const option of ['--allow-skipped', '--accept', '--update', '--force', '--ignore']) {
    const r = check(root, report, { extra: [option] });
    assert.equal(r.status, 2, `${option}: ${r.out}`);
    assert.match(r.stderr, /unknown option/);
  }
});

// --- the summary ------------------------------------------------------------------------------------

test('--summary appends the verdict as Markdown, every name in a code span', () => {
  const summary = path.join(tmpDir(), 'summary.md');
  writeFileSync(summary, 'before\n');
  const report = fixtureReport();
  report.scenarios.push({ capability: F.capability, name: F.offline, result: 'passed', durationMs: 1 });
  Object.assign(scenario(report, F.doubleTap), { result: 'failed', failedStep });
  let r = check(root, report, { extra: ['--summary', summary] });
  assert.equal(r.status, 1, r.out);
  let text = readFileSync(summary, 'utf8');
  assert.match(text, /^before\n### Test report of web: INCOMPLETE: 1 finding; 1 of 7 tests failed\n/);
  assert.match(text, /- `extra-scenario` `fixture: The Offline maps entry opens its page`: `` no scenario of web: its tags are `@android @ios` ``$/m);
  assert.match(text, /- `scenario fixture: A double tap zooms in by one level about the tapped point`: `step 3: the map zoom is 13 \(±0\.01\) \/ the map zoom is 12`/);
  assert.doesNotMatch(text.replace(/(`+)[^`].*?\1/g, ''), /@/, 'no tag outside a code span');
  r = check(root, fixtureReport(), { extra: ['--summary', summary] });
  assert.equal(r.status, 0, r.out);
  text = readFileSync(summary, 'utf8');
  assert.match(text, /### Test report of web: COMPLETE: all 6 tests passed \(5 scenarios, 1 case\)\n/);
});

// --- the real repository ----------------------------------------------------------------------------

test('the real repository: a report of every scenario and case of a platform is complete, and one scenario less is not', () => {
  const cases = allCases(REPO);
  for (const platform of ['web', 'android', 'ios']) {
    const listed = list(REPO, { platform });
    assert.deepEqual(listed.findings, []);
    const scenarios = listed.scenarios.filter((s) => s.kind !== 'manual');
    assert.ok(scenarios.length > 0);
    const report = {
      format: 1,
      platform,
      commit: COMMIT,
      parts: ['all'],
      scenarios: scenarios.map((s) => ({ capability: s.capability, name: s.name, result: 'passed', durationMs: 1 })),
      cases: cases.filter((c) => c.platforms.includes(platform)).map((c) => ({ name: c.name, result: 'passed' })),
    };
    let r = check(REPO, report, { platform });
    assert.equal(r.status, 0, r.out);
    const dropped = report.scenarios.splice(Math.floor(report.scenarios.length / 2), 1)[0];
    r = check(REPO, report, { platform });
    assert.equal(r.status, 1, r.out);
    assert.ok(r.stdout.includes(`[missing-scenario] ${dropped.capability}: ${dropped.name}: `), r.out);
    assert.match(r.stdout, /INCOMPLETE: 1 finding$/m);
  }
});

// --- two runs: the device's report and the in-process report (--in-process, STEPS.md 4.8) ----------

/** Android's fixture in two reports: the device holds `device`, the in-process run `inProcess`. */
function twoRuns({ device = [F.emulator, F.caseScenario, F.timing, F.offline], inProcess = [F.doubleTap, F.details, F.offline], change } = {}) {
  const report = fixtureReport('android');
  report.parts = ['shard-1'];
  report.scenarios = report.scenarios.filter((s) => device.includes(s.name));
  const other = fixtureReport('android', { cases: [] });
  other.parts = ['jvm-shard-1'];
  other.scenarios = other.scenarios.filter((s) => inProcess.includes(s.name));
  change?.(report, other);
  return check(root, report, { platform: 'android', extra: ['--in-process', typeof other === 'string' ? reportFile(other, 'jvm.json') : reportFile(other, 'jvm.json')] });
}

test('two runs: the device scenarios, the timing and the case scenarios on the device, the others in-process: exit 0', () => {
  const r = twoRuns();
  assert.equal(r.status, 0, r.out);
  assert.match(r.stdout, /report-check: android: COMPLETE: all 7 tests passed \(6 scenarios, 1 case; 4 scenarios from the device's report, 2 from the in-process report\)$/m);
});

test('two runs: a device scenario that only the in-process report holds is missing', () => {
  const r = twoRuns({ device: [F.emulator, F.caseScenario, F.timing] });
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /^report-check: \[missing-scenario\] fixture: The Offline maps entry opens its page: a device scenario \(STEPS\.md 4\.8\): the device's report does not hold it, and the in-process run's result does not count for it$/m);
  assert.match(r.stdout, /INCOMPLETE: 1 finding$/m);
});

test('two runs: a timing scenario and a case scenario count from the device\'s report alone', () => {
  const r = twoRuns({ device: [F.emulator, F.offline], inProcess: [F.doubleTap, F.details, F.timing, F.caseScenario] });
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /\[missing-scenario\] fixture: The altitude is ready in under 0\.1 ms with its tiles held: a timing scenario: the device's report does not hold it/);
  assert.match(r.stdout, /\[missing-scenario\] fixture: The sun position at Interlaken at noon on 21 December: a case scenario: the device's report does not hold it/);
});

test('two runs: a scenario that neither report holds is missing', () => {
  const r = twoRuns({ inProcess: [F.doubleTap, F.offline] });
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /^report-check: \[missing-scenario\] fixture: The details are expanded when they are stored so: neither report holds this scenario$/m);
});

test('two runs: the same scenario with two results: runs-differ', () => {
  const r = twoRuns({ change: (device, other) => { Object.assign(scenario(other, F.offline), { result: 'failed', failedStep: { index: 4, text: '`#offline-page` is shown', message: 'not shown' } }); } });
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /^report-check: \[runs-differ\] fixture: The Offline maps entry opens its page: passed in the device's report, failed in the in-process report$/m);
  assert.match(r.stdout, /^report-check: \[failed\] scenario fixture: The Offline maps entry opens its page \(in-process\)$/m);
});

test('two runs: a failed scenario of the in-process report makes the verdict red', () => {
  const r = twoRuns({ change: (device, other) => { Object.assign(scenario(other, F.doubleTap), { result: 'failed', failedStep }); } });
  assert.equal(r.status, 3, r.out);
  assert.match(r.stdout, /^report-check: \[failed\] scenario fixture: A double tap zooms in by one level about the tapped point \(in-process\)$/m);
  assert.match(r.stdout, /COMPLETE, RED: 1 of 7 tests failed/);
});

test('two runs: an extra, a skipped and a wrongly named failing step in the in-process report are findings', () => {
  const r = twoRuns({
    change: (device, other) => {
      other.scenarios.push({ capability: F.capability, name: F.website, result: 'passed', durationMs: 1 });
      scenario(other, F.details).result = 'skipped';
      Object.assign(scenario(other, F.doubleTap), { result: 'failed', failedStep: { index: 9, text: 'x', message: 'y' } });
    },
  });
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /\[extra-scenario\] fixture: The website's settings hold no Offline maps entry \(in-process\): no scenario of android/);
  assert.match(r.stdout, /\[skipped-scenario\] fixture: The details are expanded when they are stored so \(in-process\)/);
  assert.match(r.stdout, /\[failed-step\] fixture: A double tap zooms in by one level about the tapped point \(in-process\)/);
});

test('two runs: the in-process report must be of the platform and of the commit', () => {
  const r = twoRuns({ change: (device, other) => { other.platform = 'web'; other.commit = 'b'.repeat(40); } });
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /\[platform\] the in-process report is of web, not of android/);
  assert.match(r.stdout, /\[commit\] the in-process report is of the commit b{40}/);
});

test('two runs: an in-process report that cannot be read is invalid; --in-process does not go with --only cases', () => {
  const report = fixtureReport('android');
  let r = check(root, report, { platform: 'android', extra: ['--in-process', path.join(tmpDir(), 'none.json')] });
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /\[invalid\] .*none\.json cannot be read/);
  r = check(root, report, { platform: 'android', extra: ['--only', 'cases', '--in-process', reportFile(report, 'jvm.json')] });
  assert.equal(r.status, 2, r.out);
});

test('one run: a failed scenario that is no device scenario is named as one that no pull request ran on the device', () => {
  const file = path.join(tmpDir(), 'summary.md');
  const red = (report) => {
    Object.assign(scenario(report, F.doubleTap), { result: 'failed', failedStep });
    Object.assign(scenario(report, F.offline), { result: 'failed', failedStep: { index: 4, text: '`#offline-page` is shown', message: 'not shown' } });
  };
  let r = verdict(red, { platform: 'android', extra: ['--summary', file] });
  assert.equal(r.status, 3, r.out);
  assert.match(r.stdout, /^report-check: 1 failed scenario of these is no device scenario: a pull request did not run it on the device \(STEPS\.md 4\.8\)$/m);
  const summary = readFileSync(file, 'utf8');
  assert.match(summary, /Failed on the device, and no device scenarios: a pull request did not run them on the device \(STEPS\.md 4\.8\):\n\n- `scenario fixture: A double tap zooms in by one level about the tapped point`\n\n$/);
  // the website has no device scenarios: nothing is named
  r = verdict((report) => { Object.assign(scenario(report, F.doubleTap), { result: 'failed', failedStep }); });
  assert.equal(r.status, 3, r.out);
  assert.doesNotMatch(r.stdout, /no device scenario/);
});
