#!/usr/bin/env node
// The shards of the scenario suite (DX-4, D6.2): the scenarios sorted by their measured duration
// and dealt greedily into m shards, so that the shards take about equally long. Playwright's own
// `--shard` splits by count, not by duration, and is not used.
//
//   node scripts/shards.mjs [--shards <m>]     prints what each shard holds (default 6)
//
// tests/weights.json holds the measured durations in ms, by capability and scenario name:
//   { "<capability>": { "<scenario name>": 4200 } }
// A scenario without a weight counts as the median of the known ones. The scenarios that need
// Firefox or WebKit are in shard 1, so that only one job installs what they need to say.
// The case scenarios (`@case`) and the timing scenarios (`@timing`) are in no shard: the case
// runner and the timing job report them.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Capability and name identify a scenario (openspec/STEPS.md 2.3); as `tests/harness/run.ts` writes it. */
export const scenarioId = (s) => `${s.capability}\n${s.name}`;

const byCodeUnit = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** The scenarios of a list of features as `{ capability, name, tags }`, in the order of the files. */
export function scenariosOf(features) {
  return features.flatMap((f) => f.scenarios.map((s) => ({ capability: f.name, name: s.name, tags: [...s.tags] })));
}

/** The scenarios that the shards hold: all but the case scenarios and the timing scenarios. */
export function shardable(scenarios) {
  return scenarios.filter((s) => !s.tags.includes('@case') && !s.tags.includes('@timing'));
}

export function median(values) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Reads a weights file's content; fails on one that is not as the head of this file says. */
export function readWeights(text) {
  const raw = JSON.parse(text);
  const wrong = () =>
    new Error('weights.json holds, by capability and scenario name, a duration in ms that is 0 or more');
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw wrong();
  const out = new Map();
  for (const [capability, names] of Object.entries(raw)) {
    if (typeof names !== 'object' || names === null || Array.isArray(names)) throw wrong();
    for (const [name, ms] of Object.entries(names)) {
      if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) throw wrong();
      out.set(scenarioId({ capability, name }), ms);
    }
  }
  return out;
}

/**
 * Deals the scenarios into `count` shards. `weights` maps `scenarioId` to ms. Returns the shards, each a
 * list of scenarios; together they hold every scenario exactly once, and the same input gives the same
 * shards.
 */
export function dealShards(scenarios, weights, count) {
  if (!Number.isInteger(count) || count < 1)
    throw new Error(`the number of shards is a whole number from 1, not ${count}`);
  const ids = new Set();
  for (const s of scenarios) {
    if (ids.has(scenarioId(s))) throw new Error(`the scenario ${s.capability}: ${s.name} is listed twice`);
    ids.add(scenarioId(s));
  }
  const known = scenarios.map((s) => weights.get(scenarioId(s))).filter((w) => w !== undefined);
  const fallback = median(known) ?? 1;
  const weight = (s) => weights.get(scenarioId(s)) ?? fallback;
  const shards = Array.from({ length: count }, () => ({ load: 0, scenarios: [] }));
  const put = (shard, s) => {
    shard.scenarios.push(s);
    shard.load += weight(s);
  };
  const otherEngine = (s) => s.tags.includes('@browser-firefox') || s.tags.includes('@browser-webkit');
  for (const s of scenarios) if (otherEngine(s)) put(shards[0], s);
  const rest = scenarios
    .filter((s) => !otherEngine(s))
    .sort((a, b) => weight(b) - weight(a) || byCodeUnit(a.capability, b.capability) || byCodeUnit(a.name, b.name));
  for (const s of rest) {
    let lightest = shards[0];
    for (const shard of shards) if (shard.load < lightest.load) lightest = shard;
    put(lightest, s);
  }
  return shards.map((shard) => shard.scenarios);
}

/** `n/m` as `{ n, m }`; fails on anything else. */
export function parseShard(text) {
  const read = /^([1-9]\d*)\/([1-9]\d*)$/.exec(text ?? '');
  if (read === null || Number(read[1]) > Number(read[2]))
    throw new Error(`--shard is <n>/<m> with n from 1 to m, not ${text}`);
  return { n: Number(read[1]), m: Number(read[2]) };
}

export function weightsOfRepository() {
  return readWeights(readFileSync(path.join(WEB, 'tests', 'weights.json'), 'utf8'));
}

async function main(argv) {
  let count = 6;
  if (argv.length === 2 && argv[0] === '--shards' && /^[1-9]\d*$/.test(argv[1])) count = Number(argv[1]);
  else if (argv.length > 0) {
    console.error('usage: node scripts/shards.mjs [--shards <m>]');
    return 2;
  }
  const { readFeatures } = await import('../tests/harness/gherkin.ts');
  const features = readFeatures(path.join(WEB, 'tests', '.features'));
  if (features.length === 0) {
    console.error(
      'there are no feature files in tests/.features: a run of the scenarios writes them (pnpm test:scenarios)',
    );
    return 1;
  }
  const weights = weightsOfRepository();
  const scenarios = shardable(scenariosOf(features));
  const fallback = median(scenarios.map((s) => weights.get(scenarioId(s))).filter((w) => w !== undefined)) ?? 1;
  for (const [i, shard] of dealShards(scenarios, weights, count).entries()) {
    const load = shard.reduce((sum, s) => sum + (weights.get(scenarioId(s)) ?? fallback), 0);
    console.log(`shard ${i + 1}: ${shard.length} scenarios, weight ${Math.round(load)}`);
  }
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
