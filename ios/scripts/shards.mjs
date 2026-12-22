#!/usr/bin/env node
// Checks how the scenarios are divided between the parallel jobs (design D6.8). Trust-critical (QA-8).
//
//   node ios/scripts/shards.mjs --count <n> [--program <sunshine-test>] [--folder <dir>]
//
// Prints how many scenarios each shard has and how long they take by ios/harness/weights.json. The
// test program divides them itself (Runner/Selection.swift); with --program it is asked for every
// shard's list, which must be the one that this script computes: then every scenario is in exactly
// one shard. Exit codes: 0 fine; 1 a shard differs; 2 the command could not run.

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs, run, UsageError } from '../../tools/spec/lib/cli.mjs';
import { FOLDER, isBehaviour, readFeatures } from './features.mjs';

export const WEIGHTS = 'ios/harness/weights.json';

/**
 * The shards of the ids: the longest scenario first, each to the shard with the least so far, the
 * first one of equals. Returns [{ ids, ms }].
 */
export function shards(ids, count, weights) {
  const order = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  const weighed = ids.map((id) => ({ id, ms: weights.scenarios[id] ?? weights.standard }))
    .sort((a, b) => b.ms - a.ms || order(a.id, b.id));
  const out = Array.from({ length: count }, () => ({ ids: [], ms: 0 }));
  for (const { id, ms } of weighed) {
    const least = out.reduce((a, b) => (b.ms < a.ms ? b : a));
    least.ids.push(id);
    least.ms += ms;
  }
  return out;
}

/** Where a program's lists differ from the shards: a line each; empty when they are the same. */
export function differences(expected, lists) {
  const out = [];
  expected.forEach(({ ids }, i) => {
    const has = new Set(lists[i]);
    for (const id of ids) if (!has.delete(id)) out.push(`shard ${i + 1} lacks ${id}`);
    for (const id of has) out.push(`shard ${i + 1} has ${id}, which is not its own`);
    if (new Set(lists[i]).size !== lists[i].length) out.push(`shard ${i + 1} names a scenario twice`);
  });
  return out;
}

async function main(argv) {
  const args = parseArgs(argv, { values: ['count', 'program', 'folder'] });
  if (!/^[1-9]\d*$/.test(args.count ?? '')) throw new UsageError('--count <n> is required, from 1');
  const count = Number(args.count);
  const ids = readFeatures(path.resolve(args.root, args.folder ?? FOLDER)).filter(isBehaviour).map((s) => s.id);
  const weights = JSON.parse(readFileSync(path.join(args.root, WEIGHTS), 'utf8'));
  const expected = shards(ids, count, weights);
  expected.forEach((s, i) => console.log(`shard ${i + 1}/${count}: ${s.ids.length} scenarios, ${Math.round(s.ms / 1000)} s`));
  if (args.program === undefined) return 0;
  const lists = expected.map((_, i) => {
    const r = spawnSync(path.resolve(args.program), ['scenarios', '--list', '--allow-missing', '--shard', `${i + 1}/${count}`], { cwd: args.root, encoding: 'utf8', maxBuffer: 1 << 28 });
    if (r.status !== 0) throw new UsageError(`${args.program}: ${r.stderr || r.error?.message || `exit code ${r.status}`}`);
    return r.stdout.split('\n').filter((l) => l !== '');
  });
  const found = differences(expected, lists);
  for (const line of found) console.log(line);
  console.log(found.length === 0 ? `shards: ${ids.length} scenarios, each in one shard` : `shards: ${found.length} differences`);
  return found.length === 0 ? 0 : 1;
}

await run(main, import.meta.url);
