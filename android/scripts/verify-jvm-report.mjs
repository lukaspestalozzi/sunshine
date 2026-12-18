#!/usr/bin/env node
// The check of the JVM's report parts (design D6.2, D7). Trust-critical (QA-8).
//
//   node android/scripts/verify-jvm-report.mjs [--timing] [<part.json> ...]
//
// The JVM run leaves the @emulator scenarios out, so its parts are never a complete Android
// report, and the shared report check (tools/checks/report-check.mjs) cannot judge them
// (docs/test-report.md 6.5). This check holds the JVM run to what it runs: every Android scenario
// of openspec/specs/ (as tools/spec/list.mjs lists them) without @emulator, without @case (the
// case runner's part holds those) and without a manual check is in the parts exactly once, and
// passed. The @timing scenarios are expected only with --timing, from the part `jvm-timing`
// (`run.mjs timing`); without it a timing scenario in a part is extra.
//
// Without part files it reads android/reports/jvm.json, or else every android/reports/jvm-shard-*.json
// (`run.mjs scenarios [--shard n/m]`), and android/reports/jvm-timing.json with --timing.
//
// Every part must be in the format of docs/test-report.md (tools/checks/lib/report.mjs), of the
// platform android, all of one commit, and hold no case.
//
// Exit codes: 0 every expected scenario is there once and passed; 1 a finding (each on a line:
// invalid, missing, twice, extra, failed, not run as written, commit); 2 a usage error or specs
// that cannot be listed.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ANDROID = path.resolve(HERE, '..');
const ROOT = path.resolve(ANDROID, '..');

const label = (s) => `${s.capability}: ${s.name}`;

/** The default part files of a reports folder. */
export function defaultParts(reports, timing) {
  const parts = [];
  const single = path.join(reports, 'jvm.json');
  if (existsSync(single)) parts.push(single);
  else if (existsSync(reports)) {
    for (const name of readdirSync(reports).sort()) if (/^jvm-shard-\d+\.json$/.test(name)) parts.push(path.join(reports, name));
  }
  if (timing) parts.push(path.join(reports, 'jvm-timing.json'));
  return parts;
}

/**
 * The scenarios that the JVM's parts must hold, from the listing of tools/spec/list.mjs:
 * { expected: Map label -> entry, emulator: Set, cases: Set, timing: Set }.
 */
export function expectedScenarios(listing, { timing = false } = {}) {
  const expected = new Map();
  const emulator = new Set();
  const cases = new Set();
  const timed = new Set();
  for (const s of listing) {
    if (!s.platforms.includes('android') || s.kind === 'manual') continue;
    const tags = s.generatedTags ?? [];
    const key = label(s);
    if (tags.includes('@emulator')) emulator.add(key);
    else if (s.kind === 'case' || tags.includes('@case')) cases.add(key);
    else if (tags.includes('@timing') && !timing) timed.add(key);
    else expected.set(key, s);
  }
  return { expected, emulator, cases, timing: timed };
}

/**
 * Checks the parts against what is expected. parts: [{ file, report }] (parsed JSON); readReport:
 * the shared validating reader's function. Returns the findings, one line each.
 */
export function checkParts(parts, expectedSet, validateReport) {
  const findings = [];
  const seen = new Map();
  const commits = new Set();
  for (const { file, report, error } of parts) {
    if (error) {
      findings.push(`[invalid] ${file}: ${error}`);
      continue;
    }
    const problems = validateReport(report);
    if (problems.length) {
      for (const p of problems) findings.push(`[invalid] ${file}: ${p}`);
      continue;
    }
    if (report.platform !== 'android') findings.push(`[invalid] ${file}: the part is of the platform ${report.platform}, not android`);
    if (report.cases.length) findings.push(`[invalid] ${file}: a JVM scenario part holds ${report.cases.length} case(s); the cases' part is checked by tools/checks/report-check.mjs --only cases`);
    commits.add(report.commit);
    for (const s of report.scenarios) {
      const key = label(s);
      if (seen.has(key)) findings.push(`[twice] ${key}: in ${seen.get(key)} and in ${file}`);
      else seen.set(key, file);
      if (!expectedSet.expected.has(key)) {
        const why = expectedSet.emulator.has(key)
          ? 'an @emulator scenario, which the JVM does not run'
          : expectedSet.cases.has(key)
            ? 'a case scenario, which the cases\' part holds'
            : expectedSet.timing.has(key)
              ? 'a @timing scenario, expected only with --timing'
              : 'no Android scenario of openspec/specs/';
        findings.push(`[extra] ${key}: ${why}`);
        continue;
      }
      if (s.result === 'failed') findings.push(`[failed] ${key}: step ${s.failedStep?.index} \`${s.failedStep?.text}\`: ${s.failedStep?.message}`);
      else if (s.result !== 'passed') findings.push(`[${s.result}] ${key}: did not run as written (QA-3)`);
    }
  }
  if (commits.size > 1) findings.push(`[commit] the parts are of ${commits.size} commits: ${[...commits].join(', ')}`);
  for (const key of expectedSet.expected.keys()) if (!seen.has(key)) findings.push(`[missing] ${key}`);
  return findings;
}

async function main(argv) {
  let timing = false;
  const files = [];
  for (const a of argv) {
    if (a === '--timing') timing = true;
    else if (a.startsWith('--')) {
      console.error(`verify-jvm-report.mjs: unknown option "${a}"\nusage: node android/scripts/verify-jvm-report.mjs [--timing] [<part.json> ...]`);
      return 2;
    } else files.push(path.resolve(a));
  }
  const partFiles = files.length ? files : defaultParts(path.join(ANDROID, 'reports'), timing);
  if (partFiles.length === 0) {
    console.error('verify-jvm-report.mjs: no part to check: run `node android/scripts/run.mjs scenarios` first (android/reports/jvm.json)');
    return 1;
  }
  const { list } = await import(pathToFileURL(path.join(ROOT, 'tools/spec/list.mjs')).href);
  const { validateReport } = await import(pathToFileURL(path.join(ROOT, 'tools/checks/lib/report.mjs')).href);
  const { findings: lint, scenarios } = list(ROOT, { platform: 'android' });
  if (lint.length) {
    console.error(`verify-jvm-report.mjs: the specs have ${lint.length} lint finding(s); run node tools/spec/lint.mjs`);
    return 2;
  }
  const parts = partFiles.map((file) => {
    const rel = path.relative(process.cwd(), file);
    if (!existsSync(file)) return { file: rel, error: 'the part does not exist' };
    try {
      return { file: rel, report: JSON.parse(readFileSync(file, 'utf8')) };
    } catch (e) {
      return { file: rel, error: `not JSON: ${e.message}` };
    }
  });
  const expectedSet = expectedScenarios(scenarios, { timing });
  const findings = checkParts(parts, expectedSet, validateReport);
  const held = parts.reduce((a, p) => a + (p.report?.scenarios?.length ?? 0), 0);
  if (findings.length) {
    for (const f of findings) console.log(f);
    console.log(`\nverify-jvm-report: ${findings.length} finding(s) in ${parts.length} part(s) holding ${held} scenarios; ${expectedSet.expected.size} expected`);
    return 1;
  }
  console.log(`verify-jvm-report: all ${expectedSet.expected.size} scenarios of the JVM run are in the ${parts.length} part(s) once, and passed (${expectedSet.emulator.size} @emulator scenarios are the emulator's${timing ? '' : `, ${expectedSet.timing.size} @timing scenarios not checked`})`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (e) => {
      console.error(`verify-jvm-report.mjs: ${e.stack ?? e}`);
      process.exitCode = 2;
    },
  );
}
