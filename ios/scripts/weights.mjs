#!/usr/bin/env node
// Writes how long each scenario takes, by which the shards are balanced (design D6.8), from the
// durations of a run's reports.
//
//   node ios/scripts/weights.mjs <report.json>... [--folder <dir>]
//
// A scenario that did not run keeps its weight; one that no longer exists loses it. A scenario
// without a weight counts as the median of those that have one. Writes ios/harness/weights.json.
// Exit codes: 0 written; 2 the command could not run.

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { RAN_AS_WRITTEN, readReport } from '../../tools/checks/lib/report.mjs';
import { parseArgs, run, UsageError } from '../../tools/spec/lib/cli.mjs';
import { FOLDER, isBehaviour, readFeatures } from './features.mjs';
import { WEIGHTS } from './shards.mjs';

/** The new weights: before, the reports, and the ids of today's scenarios. */
export function weights(before, reports, ids) {
  const measured = new Map(Object.entries(before.scenarios));
  for (const report of reports) {
    for (const s of report.scenarios) {
      if (RAN_AS_WRITTEN.includes(s.result)) measured.set(`${s.capability}: ${s.name}`, Math.max(10, Math.round(s.durationMs / 10) * 10));
    }
  }
  const kept = [...ids].sort().filter((id) => measured.has(id));
  const sorted = kept.map((id) => measured.get(id)).sort((a, b) => a - b);
  return {
    standard: sorted.length ? sorted[Math.floor(sorted.length / 2)] : before.standard,
    scenarios: Object.fromEntries(kept.map((id) => [id, measured.get(id)])),
  };
}

async function main(argv) {
  const args = parseArgs(argv, { values: ['folder'], positional: true });
  if (args.positional.length === 0) throw new UsageError('at least one report');
  const reports = args.positional.map((file) => {
    const { report, problems } = readReport(readFileSync(file, 'utf8'));
    if (problems.length) throw new UsageError(`${file}: ${problems[0]}`);
    return report;
  });
  const file = path.join(args.root, WEIGHTS);
  const ids = readFeatures(path.resolve(args.root, args.folder ?? FOLDER)).filter(isBehaviour).map((s) => s.id);
  const now = weights(JSON.parse(readFileSync(file, 'utf8')), reports, ids);
  writeFileSync(file, `${JSON.stringify(now, null, 2)}\n`);
  console.log(`weights: ${Object.keys(now.scenarios).length} of ${ids.length} scenarios, the others count ${now.standard} ms`);
  return 0;
}

await run(main, import.meta.url);
