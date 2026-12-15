#!/usr/bin/env node
// Merges the partial test reports of one platform run into the platform's report (QA-3, DX-4):
// the shards of the scenario suite, the serial timing job and the case runner each write a part.
// Trust-critical (QA-8). The rules of the merge are in lib/report.mjs and docs/test-report.md.
//
//   node tools/checks/merge-reports.mjs --out <file> <part.json> [<part.json> …]
//
// Exit codes: 0 merged and written; 1 the parts cannot be merged (a part is missing, is no report
// in the format, is of another platform or commit, a part is given twice, or an entry is reported
// twice with different results): nothing is written; 2 the command could not run (usage).
//
// The merge only joins. Whether the merged report is complete is the report check's verdict
// (report-check.mjs).

import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs, run, UsageError } from '../spec/lib/cli.mjs';
import { mergeReports, readReport, reportText } from './lib/report.mjs';

/** Reads and merges the part files. Returns { report, problems }. */
export function mergeFiles(files) {
  const inputs = [];
  const problems = [];
  for (const file of files) {
    let text;
    try {
      text = readFileSync(file, 'utf8');
    } catch (e) {
      problems.push(`${file}: cannot be read (${e.code ?? e.message})`);
      continue;
    }
    const r = readReport(text);
    if (r.problems.length) problems.push(...r.problems.map((p) => `${file}: ${p}`));
    else inputs.push({ file, report: r.report });
  }
  if (problems.length) return { report: null, problems };
  return mergeReports(inputs);
}

async function main(argv) {
  const args = parseArgs(argv, { values: ['out'], positional: true });
  if (!args.out) throw new UsageError('--out <file> is needed');
  if (args.positional.length === 0) throw new UsageError('name at least one partial report');
  const { report, problems } = mergeFiles(args.positional);
  if (problems.length) {
    for (const p of problems) console.error(`merge-reports: ${p}`);
    console.error(`merge-reports: not merged: ${problems.length} problem${problems.length === 1 ? '' : 's'}; nothing written`);
    return 1;
  }
  writeFileSync(args.out, reportText(report));
  console.log(`merge-reports: ${args.out}: ${report.platform} at ${report.commit.slice(0, 12)}, parts ${report.parts.join(', ')}: ${report.scenarios.length} scenarios, ${report.cases.length} cases`);
  return 0;
}

run(main, import.meta.url);
