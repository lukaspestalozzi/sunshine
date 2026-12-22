#!/usr/bin/env node
// Checks the report of the job ios27 (design D7.1): every scenario of ios/harness/ios27.txt ran on
// the newest iOS and passed, and no other. The report is not merged into the platform's, which holds
// each of these scenarios once, from iOS 26.5. Trust-critical (QA-8).
//
//   node ios/scripts/verify-ios27-report.mjs <report.json>
//
// Exit codes: 0 fine; 1 a scenario is missing or did not pass; 2 the command could not run.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs, run, UsageError } from '../../tools/spec/lib/cli.mjs';
import { IOS27, listed } from './simulator.mjs';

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
  for (const name of results.keys()) out.push(`not in the list: ${name}`);
  return out;
}

async function main(argv) {
  const args = parseArgs(argv, { positional: true });
  if (args.positional.length !== 1) throw new UsageError('one report');
  const names = listed(readFileSync(path.join(args.root, IOS27), 'utf8'));
  const found = findings(names, JSON.parse(readFileSync(args.positional[0], 'utf8')));
  for (const line of found) console.log(line);
  console.log(`ios27: ${found.length === 0 ? `all ${names.length} scenarios passed` : `${found.length} findings`}`);
  return found.length === 0 ? 0 : 1;
}

await run(main, import.meta.url);
