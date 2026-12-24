#!/usr/bin/env node
// Writes how long each scenario takes, by which the shards are balanced (design D6.8), from the
// durations of a run's reports.
//
//   node ios/scripts/weights.mjs <report.json>... [--folder <dir>]
//
// A scenario that did not run keeps its weight; one that no longer exists loses it. A scenario
// without a weight counts as the median of those that have one. Where the report has its times beside
// it (`<part>.times.txt`), what a scenario waited for the job's preparation is not its own: the start of
// Hands, and with it the first start of the app. Writes ios/harness/weights.json.
// Exit codes: 0 written; 2 the command could not run.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { RAN_AS_WRITTEN, readReport } from '../../tools/checks/lib/report.mjs';
import { parseArgs, run, UsageError } from '../../tools/spec/lib/cli.mjs';
import { FOLDER, isBehaviour, readFeatures } from './features.mjs';
import { WEIGHTS } from './shards.mjs';

/** Only the wait for Hands takes so long: the job's first one, or one after Hands or the device had gone. */
const HANDS_STARTS_MS = 10_000;

/** The ms that each scenario waited for the job's preparation, by its id, from the text of `<part>.times.txt`. */
export function preparation(times) {
  const out = new Map();
  for (const line of times.split('\n')) {
    const [, , id, , spent = ''] = line.split('\t');
    const ms = Object.fromEntries([...spent.matchAll(/([a-z]+ [\w-]+) \d+x (\d+)/gi)].map(([, name, n]) => [name, Number(n)]));
    if (!(ms['hands ping'] >= HANDS_STARTS_MS)) continue;
    out.set(id, ['hands ping', 'simctl launch', 'simctl install', 'simctl get_app_container'].reduce((sum, name) => sum + (ms[name] ?? 0), 0));
  }
  return out;
}

/** The new weights: before, the reports (each may have the `waited` of `preparation`), and the ids of today's scenarios. */
export function weights(before, reports, ids) {
  const measured = new Map(Object.entries(before.scenarios));
  for (const report of reports) {
    for (const s of report.scenarios) {
      const id = `${s.capability}: ${s.name}`;
      const ms = s.durationMs - (report.waited?.get(id) ?? 0);
      if (RAN_AS_WRITTEN.includes(s.result)) measured.set(id, Math.max(10, Math.round(ms / 10) * 10));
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
    const times = file.replace(/\.json$/, '.times.txt');
    if (existsSync(times)) report.waited = preparation(readFileSync(times, 'utf8'));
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
