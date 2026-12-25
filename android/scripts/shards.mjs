#!/usr/bin/env node
// The shards of the Android scenario runs (design D6.2, DX-2, DX-4). Trust-critical (QA-8): a
// scenario that no shard holds would never run.
//
//   node android/scripts/shards.mjs --shard n/m [--suite scenarios|timing|emulator] [--compiled <file>]
//
// Prints the ids (`<capability>: <name>`) of the scenarios of shard n of m, one per line, from the
// compiled scenarios (android/build/scenarios.json, which android/scripts/features.mjs writes).
// The suites: `scenarios` (the JVM's suite: no @emulator, @case or @timing scenario; the default),
// `timing` (the @timing scenarios that the JVM runs), `emulator` (the journeys, for the emulator's
// shards).
//
// The split is greedy by measured duration: the scenarios, longest first (equal ones by id), each
// go to the shard whose total is smallest so far (equal totals: the lowest shard). Durations come
// from android/harness/weights.json for the suite `emulator` and from weights-jvm.json for the
// others, `{ "<capability>: <name>": <ms>, ... }`; a scenario without a
// weight counts as the mean of the known ones, or DEFAULT_MS when none is known. Every scenario
// is in exactly one shard, and the same input always gives the same shards.
//
// Exit codes: 0 printed; 1 the compiled file cannot be read; 2 a usage error.

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ANDROID = path.resolve(HERE, '..');

/** The weight of a scenario that has none and no other has one, in ms. */
export const DEFAULT_MS = 2500;

/** Reads a weights file: a JSON object of id -> ms; a missing file is no weights. Throws on a bad file. */
export function readWeights(file) {
  if (!existsSync(file)) return {};
  const value = JSON.parse(readFileSync(file, 'utf8'));
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${file}: the weights are an object of "<capability>: <name>" to milliseconds`);
  for (const [id, ms] of Object.entries(value)) {
    if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) throw new Error(`${file}: the weight of "${id}" is no number of milliseconds`);
  }
  return value;
}

/**
 * Splits the ids into m shards: a Map of id -> shard (1 to m). Greedy, longest first, as the file
 * header says.
 */
export function assignShards(ids, weights, m) {
  if (!Number.isInteger(m) || m < 1) throw new Error(`the number of shards is a whole number of 1 or more, found ${m}`);
  const unique = [...new Set(ids)];
  if (unique.length !== ids.length) throw new Error('a scenario id is given twice');
  const known = unique.map((id) => weights[id]).filter((w) => typeof w === 'number');
  const fallback = known.length ? known.reduce((a, b) => a + b, 0) / known.length : DEFAULT_MS;
  const weightOf = (id) => (typeof weights[id] === 'number' ? weights[id] : fallback);
  const order = [...unique].sort((a, b) => weightOf(b) - weightOf(a) || (a < b ? -1 : a > b ? 1 : 0));
  const totals = new Array(m).fill(0);
  const out = new Map();
  for (const id of order) {
    let best = 0;
    for (let i = 1; i < m; i++) if (totals[i] < totals[best]) best = i;
    totals[best] += weightOf(id);
    out.set(id, best + 1);
  }
  return out;
}

/** The ids of a suite's scenarios in a compiled file's scenarios, in their order. */
export function suiteIds(scenarios, suite) {
  const keep = {
    scenarios: (s) => !s.emulator && !s.isCase && !s.timing,
    timing: (s) => !s.emulator && !s.isCase && s.timing,
    emulator: (s) => s.journey,
  }[suite];
  if (!keep) throw new Error(`--suite is scenarios, timing or emulator, found "${suite}"`);
  return scenarios.filter(keep).map((s) => s.id);
}

/** Parses `n/m`; throws on anything else. */
export function parseShard(text) {
  const m = /^(\d+)\/(\d+)$/.exec(text ?? '');
  if (!m || Number(m[1]) < 1 || Number(m[1]) > Number(m[2])) throw new Error(`--shard is n/m with 1 <= n <= m, found "${text}"`);
  return { n: Number(m[1]), m: Number(m[2]) };
}

function main(argv) {
  let shard = null;
  let suite = 'scenarios';
  let compiled = path.join(ANDROID, 'build', 'scenarios.json');
  try {
    for (let i = 0; i < argv.length; i++) {
      const a = argv[i];
      if (a === '--shard') shard = parseShard(argv[++i]);
      else if (a === '--suite') suite = argv[++i];
      else if (a === '--compiled') compiled = path.resolve(argv[++i] ?? '');
      else throw new Error(`unknown argument "${a}"`);
    }
    if (shard === null) throw new Error('--shard n/m is required');
    suiteIds([], suite);
  } catch (e) {
    console.error(`shards.mjs: ${e.message}\nusage: node android/scripts/shards.mjs --shard n/m [--suite scenarios|timing|emulator] [--compiled <file>]`);
    return 2;
  }
  let scenarios;
  try {
    scenarios = JSON.parse(readFileSync(compiled, 'utf8')).scenarios;
    if (!Array.isArray(scenarios)) throw new Error('no scenarios');
  } catch (e) {
    console.error(`shards.mjs: cannot read the compiled scenarios ${compiled} (run android/scripts/features.mjs first): ${e.message}`);
    return 1;
  }
  const weights = readWeights(path.join(ANDROID, 'harness', suite === 'emulator' ? 'weights.json' : 'weights-jvm.json'));
  const assigned = assignShards(suiteIds(scenarios, suite), weights, shard.m);
  for (const [id, s] of assigned) if (s === shard.n) console.log(id);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
