#!/usr/bin/env node
// Checks the report of the model device on its own terms (design D6.4): every scenario that the
// model can run has run, and every other one is `not run` with its reason. Trust-critical (QA-8).
//
//   node ios/scripts/verify-model-report.mjs <report.json>... [--commit <id>] [--folder <dir>]
//
// The reports are the parts of one run, `ios/reports/model.json` or one per shard. They are never
// merged into the simulator's report, which alone is the evidence of QA-3. What the model can run
// is in ios/harness/steps/*.json: a scenario runs on it when every step's row says "model": true.
// A step can also be refused while it runs, for what only its arguments tell, such as a window
// that no device has: such scenarios are printed by themselves.
//
// Prints the counts of every capability. Exit codes, as report-check's: 0 complete; 3 complete, but
// a scenario failed; 1 incomplete, with every finding; 2 the command could not run.

import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { RAN_AS_WRITTEN, readReport } from '../../tools/checks/lib/report.mjs';
import { DEFAULT_ROOT, parseArgs, run, UsageError } from '../../tools/spec/lib/cli.mjs';
import { loadVocabulary } from '../../tools/spec/lib/steps-doc.mjs';
import { FOLDER, isBehaviour, readFeatures, stepNumbers } from './features.mjs';

export const STEPS = 'ios/harness/steps';
const NOT_RUN = 'not run: needs the simulator';

/** The steps' rows of every package: Map from the number to { model, d66 }. */
export function readModes(folder) {
  const rows = new Map();
  for (const name of readdirSync(folder).filter((f) => f.endsWith('.json')).sort()) {
    for (const [number, row] of Object.entries(JSON.parse(readFileSync(path.join(folder, name), 'utf8')).steps)) {
      if (rows.has(Number(number))) throw new UsageError(`${name}: step ${number} has a row in another file too`);
      rows.set(Number(number), row);
    }
  }
  return rows;
}

/**
 * Compares the parts with the scenarios: { findings, failed, refused, counts }. scenarios:
 * [{ id, capability, numbers }]; modes: the rows; commit: the one that was tested.
 */
export function check(reports, scenarios, modes, commit) {
  const findings = [];
  const failed = [];
  const refused = [];
  const counts = new Map();
  const entries = new Map();
  for (const report of reports) {
    if (report.platform !== 'ios') findings.push(`platform: a report of ${report.platform}`);
    if (report.commit !== commit) findings.push(`commit: a report of ${report.commit}, not of ${commit}`);
    if (report.cases.length) findings.push('case: the model run has no cases');
    for (const s of report.scenarios) {
      const id = `${s.capability}: ${s.name}`;
      if (entries.has(id)) findings.push(`twice: ${id}`);
      entries.set(id, s);
    }
  }
  for (const s of scenarios) {
    const count = counts.get(s.capability) ?? { passed: 0, failed: 0, notRun: 0 };
    counts.set(s.capability, count);
    const entry = entries.get(s.id);
    entries.delete(s.id);
    if (!entry) {
      findings.push(`missing: ${s.id}`);
      continue;
    }
    const needs = s.numbers.filter((n) => modes.get(n)?.model === false);
    if (RAN_AS_WRITTEN.includes(entry.result)) {
      count[entry.result] += 1;
      if (needs.length) findings.push(`ran without the simulator: ${s.id}: step ${needs[0]} needs it`);
      if (entry.result === 'failed') failed.push(`${s.id}: step ${entry.failedStep?.index}: ${entry.failedStep?.message}`);
    } else if (entry.result !== 'skipped') findings.push(`${entry.result}: ${s.id}`);
    else {
      count.notRun += 1;
      if (!entry.message?.startsWith(NOT_RUN)) findings.push(`not run without a reason: ${s.id}: ${entry.message ?? 'no message'}`);
      else if (needs.length === 0) refused.push(`${s.id}: ${entry.message}`);
    }
  }
  for (const id of entries.keys()) findings.push(`unknown: ${id}`);
  return { findings, failed, refused, counts };
}

async function main(argv) {
  const args = parseArgs(argv, { values: ['commit', 'folder'], positional: true });
  if (args.positional.length === 0) throw new UsageError('at least one report');
  const reports = [];
  for (const file of args.positional) {
    const { report, problems } = readReport(readFileSync(file, 'utf8'));
    for (const p of problems) console.log(`invalid: ${file}: ${p}`);
    if (problems.length) return 1;
    reports.push(report);
  }
  const commit = args.commit ?? spawnSync('git', ['rev-parse', 'HEAD'], { cwd: args.root, encoding: 'utf8' }).stdout.trim();
  const numbers = stepNumbers(loadVocabulary(DEFAULT_ROOT));
  const scenarios = readFeatures(path.resolve(args.root, args.folder ?? FOLDER)).filter(isBehaviour)
    .map((s) => ({ ...s, numbers: numbers(s) }));
  const { findings, failed, refused, counts } = check(reports, scenarios, readModes(path.join(args.root, STEPS)), commit);
  const total = { passed: 0, failed: 0, notRun: 0 };
  for (const [capability, c] of counts) {
    console.log(`${capability}: ${c.passed} passed, ${c.failed} failed, ${c.notRun} not run`);
    for (const k of Object.keys(total)) total[k] += c[k];
  }
  for (const line of refused) console.log(`refused while it ran: ${line}`);
  for (const line of failed) console.log(`failed: ${line}`);
  for (const line of findings) console.log(line);
  console.log(`model report: ${total.passed} passed, ${total.failed} failed, ${total.notRun} not run of ${scenarios.length}; ${findings.length ? `incomplete: ${findings.length} findings` : 'complete'}`);
  if (findings.length) return 1;
  return failed.length ? 3 : 0;
}

await run(main, import.meta.url);
