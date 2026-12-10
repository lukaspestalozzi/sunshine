#!/usr/bin/env node
// The report check of TEST-7. Trust-critical (PROJ-3).
//
// Reads one or more test reports of a platform, in the format of tools/report-format.md, and
// compares their entries together with what the platform must run:
//   - its scenarios: every scenario of `openspec/specs/` tagged with the platform that is not a
//     manual check, id `<capability>/<scenario name>`, kind "scenario";
//   - its cases: every folder of `spec/cases/` and `spec/extra-cases/` whose `platforms` includes
//     the platform or is absent, id the folder's name (an added case that takes an approved case's
//     name: `extra-cases/<name>`), kind "case" (tools/lib/cases.mjs).
// The report is incomplete, and the check fails, when an entry is missing, extra or there twice,
// or is "skipped", "pending" or "expected-failure", or when a report is not in the format.
// "failed" entries fail the check too, but with their own exit status, so that CI can tell an
// incomplete report (the tests did not all run as written) from red tests.
//
// A platform whose suites run in several jobs (cases, scenarios, the serial @timing scenarios)
// gives all their reports at once. `--kind case` or `--kind scenario` checks only the entries of
// that kind, for a job that runs only that kind; the check says so in its last line, and the
// complete check of TEST-7 (spec 9.6) is the one without --kind.
//
// Usage: node tools/report-check.mjs [--root <repository root>] [--kind case|scenario] <platform> <report.json>...
//        (platform: android, ios or web; report paths relative to the root)
// Exit status: 0 complete and every entry passed; 1 incomplete or not in the format;
//              3 complete, but some entries failed; 2 could not run.

import { readFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { caseIdsOf, readCases } from './lib/cases.mjs';
import { allScenarios, readCapabilities } from './lib/specs.mjs';

const PLATFORMS = ['android', 'ios', 'web'];
const STATUSES = ['passed', 'failed', 'skipped', 'pending', 'expected-failure'];
export const EXIT = { pass: 0, incomplete: 1, cannotRun: 2, failures: 3 };

/** What the platform must run: a Set of `<kind>:<id>`. */
export function expectedEntries(root, platform, kind = null) {
  const keys = new Set();
  if (kind !== 'case') {
    for (const s of allScenarios(readCapabilities(root))) {
      if (!s.manual && s.tags.includes(`@${platform}`)) keys.add(`scenario:${s.capability}/${s.name}`);
    }
  }
  if (kind !== 'scenario') for (const id of caseIdsOf(readCases(root), platform)) keys.add(`case:${id}`);
  return keys;
}

/**
 * Compares reports ([{ path, report }]) with the expected entries.
 * Returns { incomplete: [message], failed: [message], entries: n }.
 */
export function compareReports(reports, platform, expected, kind = null) {
  const incomplete = [];
  const failed = [];
  const seen = new Set();
  let entries = 0;
  for (const { path, report } of reports) {
    if (report === null || typeof report !== 'object' || !Array.isArray(report.entries)) {
      incomplete.push(`${path}: not a report: no "entries" array (tools/report-format.md)`);
      continue;
    }
    if (report.platform !== platform)
      incomplete.push(`${path}: the platform is "${report.platform}", not "${platform}"`);
    if (typeof report.suite !== 'string' || report.suite === '') incomplete.push(`${path}: no "suite"`);
    report.entries.forEach((e, i) => {
      const where = `${path}: entry ${i + 1}`;
      if (e === null || typeof e !== 'object' || !['case', 'scenario'].includes(e.kind) || typeof e.id !== 'string') {
        incomplete.push(`${where}: no "kind" of "case" or "scenario" and "id" (tools/report-format.md)`);
        return;
      }
      if (kind !== null && e.kind !== kind) return;
      entries += 1;
      const key = `${e.kind}:${e.id}`;
      const name = `${e.kind} ${e.id}`;
      if (seen.has(key)) incomplete.push(`there twice: ${name} (${where})`);
      else if (!expected.has(key)) incomplete.push(`extra: ${name} (${where}): no ${e.kind} of ${platform}`);
      seen.add(key);
      if (!STATUSES.includes(e.status))
        incomplete.push(`${name}: the status "${e.status}" is not one of ${STATUSES.join(', ')}`);
      else if (e.status === 'failed') failed.push(`failed: ${name}`);
      else if (e.status !== 'passed') incomplete.push(`${e.status}: ${name} (TEST-7: every test runs)`);
    });
  }
  for (const key of expected) {
    if (!seen.has(key)) incomplete.push(`missing: ${key.replace(':', ' ')}`);
  }
  return { incomplete, failed, entries };
}

function main(argv) {
  const args = [...argv];
  const option = (name) => {
    const i = args.indexOf(name);
    return i < 0 ? null : (args.splice(i, 2)[1] ?? '');
  };
  const root = option('--root') ?? '.';
  const kind = option('--kind');
  const [platform, ...files] = args;
  if (
    !PLATFORMS.includes(platform) ||
    files.length === 0 ||
    files.some((f) => f.startsWith('-')) ||
    root === '' ||
    (kind !== null && !['case', 'scenario'].includes(kind))
  ) {
    console.error(
      'usage: node tools/report-check.mjs [--root <dir>] [--kind case|scenario] <android|ios|web> <report.json>...',
    );
    return EXIT.cannotRun;
  }
  let expected;
  const reports = [];
  try {
    expected = expectedEntries(root, platform, kind);
    for (const path of files) {
      let report = null;
      try {
        report = JSON.parse(readFileSync(isAbsolute(path) ? path : join(root, path), 'utf8'));
      } catch (e) {
        if (e.code !== undefined) throw e; // a file that is not there or cannot be read
      }
      reports.push({ path, report }); // a file that is no JSON counts as not a report
    }
  } catch (e) {
    console.error(`report-check: cannot run: ${e.message}`);
    return EXIT.cannotRun;
  }
  const { incomplete, failed, entries } = compareReports(reports, platform, expected, kind);
  const what =
    kind === null ? 'cases and scenarios' : `${kind}s only (--kind ${kind}; the complete check is without --kind)`;
  console.log(
    `report-check (TEST-7): ${platform}, ${what}: ${expected.size} expected, ${entries} entries in ${files.join(', ')}`,
  );
  for (const m of incomplete) console.log(`  ${m}`);
  for (const m of failed) console.log(`  ${m}`);
  if (incomplete.length > 0) {
    console.log(
      `report-check: FAIL, the report is incomplete (${incomplete.length} problem(s))` +
        (failed.length > 0 ? ` and ${failed.length} entries failed` : ''),
    );
    return EXIT.incomplete;
  }
  if (failed.length > 0) {
    console.log(`report-check: FAIL, the report is complete, but ${failed.length} of ${entries} entries failed`);
    return EXIT.failures;
  }
  console.log(`report-check: PASS, the report is complete and all ${entries} entries passed`);
  return EXIT.pass;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exitCode = main(process.argv.slice(2));
