#!/usr/bin/env node
// The audit of isolation (design D6.5 point 5): compares two runs of the scenarios, of which one had a new
// process of the app for each scenario. A scenario with another result depends on what ran before it.
//
//   node ios/scripts/compare-reports.mjs <usual run> <other run>
//
// Each is a report or a folder; of a folder every `shard-*.json` below it counts, such as CI's artifacts
// `ios-report-part-shard-*`. A scenario that the other run does not have is named too.
//
// Exit codes: 0 no difference; 1 differences, a line each; 2 the command could not run.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { parseArgs, run, UsageError } from '../../tools/spec/lib/cli.mjs';

/** The scenarios of a run by their names, with their results. */
export function results(reports) {
  const all = new Map();
  for (const s of reports.flatMap((r) => r.scenarios)) all.set(`${s.capability}: ${s.name}`, s);
  return all;
}

/** A line for each scenario of the usual run that ended differently in the other one. */
export function differences(usual, other) {
  const out = [];
  for (const [name, s] of usual) {
    const t = other.get(name);
    if (t?.result === s.result) continue;
    const failed = [s, t].find((x) => x?.failedStep);
    const why = failed ? `: ${failed.failedStep.text}: ${failed.failedStep.message}` : '';
    out.push(`${name}: ${s.result}, then ${t?.result ?? 'not there'}${why}`);
  }
  for (const name of other.keys()) if (!usual.has(name)) out.push(`${name}: not in the usual run`);
  return out;
}

function read(place) {
  const files = statSync(place).isDirectory()
    ? readdirSync(place, { recursive: true }).filter((f) => /^shard-\d+\.json$/.test(path.basename(f))).map((f) => path.join(place, f))
    : [place];
  if (files.length === 0) throw new UsageError(`${place} has no shard-*.json`);
  return results(files.map((f) => JSON.parse(readFileSync(f, 'utf8'))));
}

async function main(argv) {
  const { positional } = parseArgs(argv, { positional: true });
  if (positional.length !== 2) throw new UsageError('two runs');
  const [usual, other] = positional.map(read);
  const found = differences(usual, other);
  for (const line of found) console.log(line);
  console.log(`${usual.size} scenarios, ${found.length} with another result in a process of their own`);
  return found.length === 0 ? 0 : 1;
}

await run(main, import.meta.url);
