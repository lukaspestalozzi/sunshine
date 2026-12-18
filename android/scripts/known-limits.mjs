// The known limits of the Android harness on the emulator: the scenarios and self-test scenarios
// that fail on the emulator because it cannot do what one of their steps needs, as
// android/known-limits.json lists them with the reason. The product owner approves the list (it is
// trust-critical, QA-8). A listed test still runs as written and the report names it as failed;
// only the verdict of CI's jobs changes: a job passes when the tests that failed are exactly the
// listed ones. A test that fails and is not listed fails the job, and so does a listed test that
// passed (the list must then lose it) or, in the whole report, one that did not run.
//
//   node android/scripts/known-limits.mjs --report <android-test-report.json> [--summary <file>] [--root <repo>]
//
// checks the platform's report (the job report-android) after tools/checks/report-check.mjs has
// found it complete. Exit codes: 0 every test passed apart from the listed scenarios, and each of
// them failed; 1 findings; 2 could not run (a usage error, an unreadable report or list).
// emulator-run.mjs applies the same list to each shard, each part of the self-test and their union.

import { appendFileSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { readReport, scenarioLabel } from '../../tools/checks/lib/report.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
export const LIST = 'android/known-limits.json';

const TOP_KEYS = ['format', 'scenarios', 'selftest'];
const ENTRY_KEYS = ['id', 'why'];
const isText = (v) => typeof v === 'string' && v.trim() !== '' && v === v.trim();

/** Checks the list's object; returns its problems. */
export function validateLimits(list) {
  if (list === null || typeof list !== 'object' || Array.isArray(list)) return ['the list is not an object'];
  const problems = [];
  for (const k of Object.keys(list)) if (!TOP_KEYS.includes(k)) problems.push(`unknown field "${k}"`);
  if (list.format !== 1) problems.push(`format must be 1, found ${JSON.stringify(list.format)}`);
  for (const key of ['scenarios', 'selftest']) {
    if (!Array.isArray(list[key])) {
      problems.push(`${key} must be a list`);
      continue;
    }
    const seen = new Set();
    list[key].forEach((e, i) => {
      const where = `${key}[${i}]`;
      if (e === null || typeof e !== 'object' || Array.isArray(e)) {
        problems.push(`${where}: not an object`);
        return;
      }
      for (const k of Object.keys(e)) if (!ENTRY_KEYS.includes(k)) problems.push(`${where}: unknown field "${k}"`);
      if (!isText(e.id) || !e.id.includes(': ')) problems.push(`${where}: id must be "<capability>: <name>", found ${JSON.stringify(e.id)}`);
      if (!isText(e.why)) problems.push(`${where}: why must name the reason, found ${JSON.stringify(e.why)}`);
      if (seen.has(e.id)) problems.push(`${where}: "${e.id}" is listed twice`);
      seen.add(e.id);
    });
  }
  return problems;
}

/** Reads android/known-limits.json: { scenarios, selftest }, each a Map of id to its reason. Throws on any problem. */
export function readLimits(root) {
  const file = path.join(root, LIST);
  let list;
  try {
    list = JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    throw new Error(`${LIST} cannot be read: ${e.message}`);
  }
  const problems = validateLimits(list);
  if (problems.length) throw new Error(`${LIST}: ${problems.join('; ')}`);
  return {
    scenarios: new Map(list.scenarios.map((e) => [e.id, e.why])),
    selftest: new Map(list.selftest.map((e) => [e.id, e.why])),
  };
}

/**
 * Sorts the results of a run by the list. results: [{ id, ok }]; listed: a Map or Set of ids.
 * Returns { failed, limits, passed }: the ids that failed and are not listed, those that failed and
 * are listed, and the listed ones that passed (each a problem: the list must lose it).
 */
export function byLimits(results, listed) {
  const failed = [];
  const limits = [];
  const passed = [];
  for (const r of results) {
    if (!r.ok) (listed.has(r.id) ? limits : failed).push(r.id);
    else if (listed.has(r.id)) passed.push(r.id);
  }
  return { failed, limits, passed };
}

/** The sentence for a listed test that passed. */
export const passedProblem = (id) => `${id}: passed, but ${LIST} lists it as a known limit: take it off the list`;

/** The findings of the platform's report against the list (the report is complete: report-check). */
export function reportFindings(report, limits) {
  const problems = [];
  for (const s of report.scenarios) if (s.result !== 'passed' && s.result !== 'failed') problems.push(`${scenarioLabel(s)}: ${s.result}, not a result of a test that ran as written (QA-3)`);
  const results = report.scenarios.filter((s) => s.result === 'passed' || s.result === 'failed').map((s) => ({ id: scenarioLabel(s), ok: s.result === 'passed' }));
  const sorted = byLimits(results, limits.scenarios);
  for (const id of sorted.failed) problems.push(`${id}: failed, and ${LIST} does not list it`);
  for (const id of sorted.passed) problems.push(passedProblem(id));
  const reported = new Set(results.map((r) => r.id));
  for (const id of limits.scenarios.keys()) if (!reported.has(id)) problems.push(`${id}: ${LIST} lists it, but the report holds no such scenario`);
  for (const c of report.cases) if (c.result !== 'passed') problems.push(`case ${c.name}: failed (a case is never a known limit)`);
  return { problems, limits: sorted.limits };
}

function main(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!['--report', '--summary', '--root'].includes(a) || argv[i + 1] === undefined) {
      console.error(`known-limits.mjs: unknown or incomplete option "${a}"; usage: --report <file> [--summary <file>] [--root <repo>]`);
      return 2;
    }
    o[a.slice(2)] = argv[++i];
  }
  if (!o.report) {
    console.error('known-limits.mjs: --report <file> is needed');
    return 2;
  }
  let limits;
  let report;
  try {
    limits = readLimits(path.resolve(o.root ?? ROOT));
    const read = readReport(readFileSync(o.report, 'utf8'));
    if (read.problems.length) throw new Error(`${o.report} is no valid report: ${read.problems.join('; ')}`);
    report = read.report;
  } catch (e) {
    console.error(`known-limits.mjs: ${e.message}`);
    return 2;
  }
  if (report.platform !== 'android') {
    console.error(`known-limits.mjs: ${o.report} is the report of ${report.platform}, not android`);
    return 2;
  }
  const { problems, limits: failedLimits } = reportFindings(report, limits);
  const head = `known limits (${LIST}): ${failedLimits.length} of ${limits.scenarios.size} listed scenarios failed as listed`;
  const verdict = problems.length ? `FAILED, ${problems.length} problems` : 'every other test passed';
  console.log(`${head}; ${verdict}`);
  for (const id of failedLimits) console.log(`  known limit: ${id}: ${limits.scenarios.get(id)}`);
  for (const p of problems) console.log(`  ${p}`);
  if (o.summary) {
    const lines = ['## Android: known limits', '', `${head}; ${verdict}.`, ''];
    for (const id of failedLimits) lines.push(`- known limit: ${id}: ${limits.scenarios.get(id)}`);
    for (const p of problems) lines.push(`- **${p}**`);
    appendFileSync(o.summary, `${lines.join('\n')}\n`);
  }
  return problems.length ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
