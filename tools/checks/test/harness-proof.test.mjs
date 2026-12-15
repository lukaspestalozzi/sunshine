// The harness proves itself before any feature code (GEN-13 point 2), shared part: "a scenario
// missing from a report fails the report check, a changed case fails the lock". The third proof,
// "a wrong calculation fails a case", is each platform's own, with its case runner.
//
// The generation report cites these tests by their names.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { FIXTURE, REPO, changed, check, fixtureReport, fixtureRoot, put, runTool } from './helpers.mjs';

test('harness proof (GEN-13 point 2): a scenario missing from a report fails the report check', () => {
  const root = fixtureRoot();
  // the complete report passes
  const complete = fixtureReport('web');
  let r = check(root, complete, { cli: true });
  assert.equal(r.status, 0, r.out);
  // the same report without one scenario fails, and the scenario is named
  const report = fixtureReport('web');
  report.scenarios = report.scenarios.filter((s) => s.name !== FIXTURE.doubleTap);
  assert.equal(report.scenarios.length, complete.scenarios.length - 1);
  r = check(root, report, { cli: true });
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /^report-check: \[missing-scenario\] fixture: A double tap zooms in by one level about the tapped point: the report does not hold this scenario$/m);
  assert.match(r.stdout, /^report-check: web: INCOMPLETE: 1 finding$/m);
});

test('harness proof (GEN-13 point 2): a changed case fails the lock', () => {
  // the approved case ref-60, as the repository holds it
  const caseToml = readFileSync(path.join(REPO, 'spec', 'cases', 'ref-60', 'case.toml'), 'utf8');
  const notes = readFileSync(path.join(REPO, 'spec', 'cases', 'ref-60', 'NOTES.md'), 'utf8');
  const files = { 'spec/cases/ref-60/case.toml': caseToml, 'spec/cases/ref-60/NOTES.md': notes, 'web/src/sun.js': 'export const periods = [];\n' };
  // a change of code alone passes
  let root = changed(files, (dir) => put(dir, 'web/src/sun.js', 'export const periods = [1];\n'));
  let r = runTool('lock.mjs', ['--root', root, '--base', 'base']);
  assert.equal(r.status, 0, r.out);
  // an expected value moved to what the code computes: the lock fails and names the file
  assert.ok(caseToml.includes('["10:09", "14:51"]'));
  root = changed(files, (dir) => put(dir, 'spec/cases/ref-60/case.toml', caseToml.replace('["10:09", "14:51"]', '["10:16", "14:51"]')));
  r = runTool('lock.mjs', ['--root', root, '--base', 'base']);
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /^spec\/cases\/ref-60\/case\.toml: changed: the approved cases are locked$/m);
  // a loosened tolerance: the same
  assert.ok(caseToml.includes('boundary_minutes = 5'));
  root = changed(files, (dir) => put(dir, 'spec/cases/ref-60/case.toml', caseToml.replace('boundary_minutes = 5', 'boundary_minutes = 15')));
  r = runTool('lock.mjs', ['--root', root, '--base', 'base']);
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /^spec\/cases\/ref-60\/case\.toml: changed/m);
});
