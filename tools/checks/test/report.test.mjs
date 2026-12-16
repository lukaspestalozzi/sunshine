// The test report's format (docs/test-report.md): the validating reader of lib/report.mjs.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readReport, RESULTS, validateReport } from '../lib/report.mjs';
import { FIXTURE, fixtureReport, scenario } from './helpers.mjs';

const failedStep = { index: 3, text: 'the map zoom is 13 (±0.01)', message: 'the map zoom is 12' };
const value = { field: 'azimuth_deg', expected: 180.2, actual: 181.4, tolerance: 0.2 };

/** A valid report, changed by `change`, must give a problem that matches `pattern`. */
function refuses(name, change, pattern) {
  test(`the reader refuses ${name}`, () => {
    const report = fixtureReport();
    const changed = change(report) ?? report;
    const problems = validateReport(changed);
    assert.ok(problems.length > 0, 'no problem found');
    assert.match(problems.join('\n'), pattern);
  });
}

test('the reader accepts a complete report, and one with every optional field', () => {
  assert.deepEqual(validateReport(fixtureReport()), []);
  const report = fixtureReport();
  Object.assign(scenario(report, FIXTURE.doubleTap), { result: 'failed', failedStep, message: 'see the trace', artifacts: ['traces/double-tap.zip', 'screenshots/double-tap.png'] });
  Object.assign(report.cases[0], { result: 'failed', durationMs: 3.5, values: [value, { field: 'periods', expected: [['10:09', '14:51']], actual: null, tolerance: { boundary_minutes: 5 } }], message: 'two values differ' });
  report.parts = ['cases', 'shard-1', 'shard-2', 'timing'];
  assert.deepEqual(validateReport(report), []);
});

test('the reader accepts a failed case that names no value but says why', () => {
  const report = fixtureReport();
  Object.assign(report.cases[0], { result: 'failed', message: 'the kind `sun-position` is unknown to the runner' });
  assert.deepEqual(validateReport(report), []);
});

test('skipped, pending, expected to fail and retried can be written, so that the report check can fail on them', () => {
  assert.deepEqual(RESULTS, ['passed', 'failed', 'skipped', 'pending', 'expected-to-fail', 'retried']);
  for (const result of ['skipped', 'pending', 'expected-to-fail', 'retried']) {
    const report = fixtureReport();
    scenario(report, FIXTURE.details).result = result;
    report.cases[0].result = result;
    assert.deepEqual(validateReport(report), [], result);
  }
  // a retried entry may keep what failed in an earlier attempt
  const report = fixtureReport();
  Object.assign(scenario(report, FIXTURE.details), { result: 'retried', failedStep });
  Object.assign(report.cases[0], { result: 'retried', values: [value] });
  assert.deepEqual(validateReport(report), []);
});

test('readReport: a text that is not JSON, and a JSON text that is no object', () => {
  assert.match(readReport('{ "format": 1,').problems[0], /not JSON/);
  assert.equal(readReport('{ "format": 1,').report, null);
  assert.match(readReport('[]').problems[0], /not a JSON object/);
  assert.match(readReport('null').problems[0], /not a JSON object/);
  assert.deepEqual(readReport(JSON.stringify(fixtureReport())).problems, []);
});

// --- the head ---------------------------------------------------------------------------------
refuses('an unknown field of the report', (r) => { r.generatedAt = '2026-01-01'; }, /report: unknown field "generatedAt"/);
refuses('another format number', (r) => { r.format = 2; }, /format must be 1/);
refuses('a missing format', (r) => { delete r.format; }, /format must be 1/);
refuses('an unknown platform', (r) => { r.platform = 'Web'; }, /platform must be one of android, ios, web/);
refuses('a short commit id', (r) => { r.commit = 'abc1234'; }, /commit must be the full id/);
refuses('a commit id in upper case', (r) => { r.commit = 'A'.repeat(40); }, /commit must be the full id/);
refuses('no part', (r) => { r.parts = []; }, /parts must name at least one part/);
refuses('a missing parts list', (r) => { delete r.parts; }, /parts must name at least one part/);
refuses('a part named twice', (r) => { r.parts = ['shard-1', 'shard-1']; }, /the part "shard-1" is named twice/);
refuses('a part name with a space', (r) => { r.parts = ['shard 1']; }, /a part's name is/);
refuses('scenarios that are no list', (r) => { r.scenarios = {}; }, /scenarios must be a list/);
refuses('a missing cases list', (r) => { delete r.cases; }, /cases must be a list/);

// --- scenarios ----------------------------------------------------------------------------------
const first = (r) => r.scenarios[0];
refuses('a scenario that is no object', (r) => { r.scenarios[0] = 'passed'; }, /scenarios\[0\]: not an object/);
refuses('an unknown field of a scenario', (r) => { first(r).retries = 2; }, /unknown field "retries"/);
refuses('a scenario without a capability', (r) => { delete first(r).capability; }, /scenarios\[0\]: capability must be a text/);
refuses('a scenario with an empty name', (r) => { first(r).name = ''; }, /scenarios\[0\]: name must be a text/);
refuses('a scenario name with white space around it', (r) => { first(r).name += ' '; }, /name must be a text without white space around it/);
for (const result of ['xfail', 'flaky', 'PASSED', 'ok', 'todo', 'undefined', 'ambiguous', 'timedOut', '', null, true, 1]) {
  refuses(`the unknown result ${JSON.stringify(result)} of a scenario`, (r) => { first(r).result = result; }, /unknown result/);
}
refuses('a scenario without a result', (r) => { delete first(r).result; }, /unknown result undefined/);
refuses('a scenario without a duration', (r) => { delete first(r).durationMs; }, /durationMs must be a number/);
refuses('a negative duration', (r) => { first(r).durationMs = -1; }, /durationMs must be a number/);
refuses('a duration written as a text', (r) => { first(r).durationMs = '12 ms'; }, /durationMs must be a number/);
refuses('a failed scenario that names no failing step', (r) => { first(r).result = 'failed'; }, /a failed scenario must name its failing step in failedStep \(DX-5\)/);
refuses('a failing step on a passed scenario', (r) => { first(r).failedStep = failedStep; }, /a failedStep with the result passed/);
refuses('a failing step on a skipped scenario', (r) => { Object.assign(first(r), { result: 'skipped', failedStep }); }, /a failedStep with the result skipped/);
refuses('a failing step without its position', (r) => { Object.assign(first(r), { result: 'failed', failedStep: { text: 'x', message: 'y' } }); }, /failedStep\.index must be the step's position/);
refuses('a failing step at position 0', (r) => { Object.assign(first(r), { result: 'failed', failedStep: { ...failedStep, index: 0 } }); }, /failedStep\.index/);
refuses('a failing step without its text', (r) => { Object.assign(first(r), { result: 'failed', failedStep: { index: 1, message: 'y' } }); }, /failedStep\.text must be the step's text/);
refuses('a failing step without a message', (r) => { Object.assign(first(r), { result: 'failed', failedStep: { index: 1, text: 'x' } }); }, /failedStep\.message must say why/);
refuses('an unknown field of a failing step', (r) => { Object.assign(first(r), { result: 'failed', failedStep: { ...failedStep, keyword: 'THEN' } }); }, /failedStep: unknown field "keyword"/);
refuses('a failing step that is a text', (r) => { Object.assign(first(r), { result: 'failed', failedStep: 'step 3' }); }, /failedStep is not an object/);
refuses('a message that is no text', (r) => { first(r).message = { text: 'x' }; }, /message must be a text/);
refuses('artifacts that are no list of paths', (r) => { first(r).artifacts = 'trace.zip'; }, /artifacts must be a list of paths/);
refuses('a scenario reported twice in one report', (r) => { r.scenarios.push({ ...first(r) }); }, /reported twice in one report/);
refuses('a scenario reported twice with different results in one report', (r) => { r.scenarios.push({ ...first(r), result: 'failed', failedStep }); }, /reported twice in one report/);

test('the same scenario name in two capabilities is two scenarios', () => {
  const report = fixtureReport();
  report.scenarios.push({ ...report.scenarios[0], capability: 'second' });
  assert.deepEqual(validateReport(report), []);
});

// --- cases --------------------------------------------------------------------------------------
const c = (r) => r.cases[0];
refuses('a case that is no object', (r) => { r.cases[0] = 'ref-1'; }, /cases\[0\]: not an object/);
refuses('an unknown field of a case', (r) => { c(r).expectedToFail = true; }, /unknown field "expectedToFail"/);
refuses('a case without a name', (r) => { delete c(r).name; }, /cases\[0\]: name must be a text/);
refuses('the unknown result of a case', (r) => { c(r).result = 'xpass'; }, /case "ref-1": unknown result "xpass"/);
refuses('a negative duration of a case', (r) => { c(r).durationMs = -3; }, /durationMs must be a number/);
refuses('a failed case that names no value and gives no message', (r) => { c(r).result = 'failed'; }, /a failed case must name each failing value in values/);
refuses('a failed case with an empty list of values and no message', (r) => { Object.assign(c(r), { result: 'failed', values: [] }); }, /a failed case must name each failing value/);
refuses('values on a passed case', (r) => { c(r).values = [value]; }, /values with the result passed/);
refuses('values that are no list', (r) => { Object.assign(c(r), { result: 'failed', values: value }); }, /values is not a list/);
refuses('a value that is no object', (r) => { Object.assign(c(r), { result: 'failed', values: ['azimuth_deg'] }); }, /values\[0\]: not an object/);
refuses('a value without its field', (r) => { Object.assign(c(r), { result: 'failed', values: [{ expected: 1, actual: 2, tolerance: 0 }] }); }, /values\[0\]: field must name the value/);
for (const key of ['expected', 'actual', 'tolerance']) {
  refuses(`a failing value without its ${key}`, (r) => {
    const v = { ...value };
    delete v[key];
    Object.assign(c(r), { result: 'failed', values: [v] });
  }, new RegExp(`values\\[0\\]: ${key} is missing \\(DX-5`));
}
refuses('an unknown field of a value', (r) => { Object.assign(c(r), { result: 'failed', values: [{ ...value, unit: 'deg' }] }); }, /values\[0\]: unknown field "unit"/);
refuses('a case reported twice in one report', (r) => { r.cases.push({ ...c(r) }); }, /case "ref-1": reported twice in one report/);

test('a failing value may be any JSON value, null included: an exact comparison has the tolerance 0 or "exact"', () => {
  const report = fixtureReport();
  Object.assign(report.cases[0], { result: 'failed', values: [{ field: 'states', expected: ['sun', 'shade'], actual: ['sun', 'unknown'], tolerance: 'exact' }, { field: 'known', expected: true, actual: null, tolerance: null }] });
  assert.deepEqual(validateReport(report), []);
});
