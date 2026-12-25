#!/usr/bin/env node
// Checks the report of the job ios27: every journey on an iPhone 17 (`sim journeys`) ran on the newest
// iOS and passed, and no other. The report is not merged into the platform's, which holds each of
// these scenarios once, from iOS 26.5. Trust-critical (QA-8).
//
//   node ios/scripts/verify-ios27-report.mjs <report.json> [--folder <dir>] [--run <id> --repo <owner/name>]
//
// --folder: the generated features, by default ios/build/features (features.mjs).
// --run, --repo: the CI run of the job. Without a report it then asks GitHub (`gh`) about the job, and
// only warns when GitHub had no Mac for it: that says nothing about the app. A job that got a Mac and
// left no report still fails.
//
// Exit codes: 0 fine, or no Mac; 1 a scenario is missing or did not pass; 2 the command could not run.

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs, run, UsageError } from '../../tools/spec/lib/cli.mjs';
import { hadNoRunner, jobsOf } from './ci-rerun.mjs';
import { FOLDER } from './features.mjs';
import { journeysOf } from './simulator.mjs';

/** The job's name in the workflow. */
export const JOB = 'iOS: journeys on the newest iOS (27)';

/** What is wrong with a report, by the names of the list: a line each. */
export function findings(names, report) {
  const results = new Map(report.scenarios.map((s) => [`${s.capability}: ${s.name}`, s]));
  const out = [];
  for (const name of names) {
    const s = results.get(name);
    if (!s) out.push(`missing: ${name}`);
    else if (s.result !== 'passed') out.push(`${s.result}: ${name}: ${s.message ?? ''}`);
    results.delete(name);
  }
  for (const name of results.keys()) out.push(`no journey of the job: ${name}`);
  return out;
}

async function main(argv) {
  const args = parseArgs(argv, { values: ['folder', 'run', 'repo'], positional: true });
  if (args.positional.length !== 1) throw new UsageError('one report');
  if ((args.run === undefined) !== (args.repo === undefined)) throw new UsageError('--run and --repo go together');
  if (args.run !== undefined && !existsSync(args.positional[0]) && jobsOf(args.repo, args.run).some((j) => j.name === JOB && hadNoRunner(j))) {
    console.log('::warning title=The journeys did not run on iOS 27::GitHub had no Mac with Xcode 27 for this run. They ran on iOS 26.5 only.');
    return 0;
  }
  const names = journeysOf('journeys', path.resolve(args.root, args.folder ?? FOLDER));
  const found = findings(names, JSON.parse(readFileSync(args.positional[0], 'utf8')));
  for (const line of found) console.log(line);
  console.log(`ios27: ${found.length === 0 ? `all ${names.length} scenarios passed` : `${found.length} findings`}`);
  return found.length === 0 ? 0 : 1;
}

await run(main, import.meta.url);
