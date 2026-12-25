#!/usr/bin/env node
// The shards' weights from measured durations (design D6.2, D7). Trust-critical (QA-8): the weights
// decide which scenarios share a shard (android/scripts/shards.mjs). The emulator and the JVM have
// a file each: they run different scenarios, and a journey takes far longer on the emulator.
//
//   node android/scripts/weights.mjs [--jvm] [--out <file>] <round> [<round> ...]
//
// Each <round> is a folder that holds the downloaded artifacts of one CI run, oldest round first:
// the `<part>.timings.json` that emulator-run.mjs writes (the real time of each scenario in ms,
// pm clear, the resets and the instrumentation included) and, anywhere in the same folder, the
// part `<part>.json` and for the self-test the record `<part>.record.json`, which say whether each
// scenario passed (for the self-test: was as expected). A scenario's weight is the mean of its
// times in the rounds where it passed; one that passed in none takes its time of the latest round
// that measured it (a failure can be quicker or slower than the scenario); one that no round
// measured keeps the weight the file holds. The file (android/harness/weights.json unless --out)
// is written again, sorted by id. With --jvm the times are the `durationMs` of the JVM's parts
// (`jvm.json` or `jvm-shard-<n>.json`) and the file is android/harness/weights-jvm.json.
//
// Exit codes: 0 written; 1 a round holds no timings; 2 a usage error.

import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { readWeights } from './shards.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const WEIGHTS = path.resolve(HERE, '..', 'harness', 'weights.json');
/** The weights of the JVM's suite. */
export const JVM_WEIGHTS = path.resolve(HERE, '..', 'harness', 'weights-jvm.json');

const TIMINGS = /^(.+)\.timings\.json$/;
const JVM_PART = /^jvm(-shard-\d+)?\.json$/;

/** Every file below a folder, by its name (the first one found of a name). */
function filesByName(dir, out = new Map()) {
  for (const name of readdirSync(dir).sort()) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) filesByName(full, out);
    else if (!out.has(name)) out.set(name, full);
  }
  return out;
}

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

/**
 * One round: { times: Map id -> ms, passed: Set id }. A scenario counts as passed when its part
 * says `passed`, or for the self-test when its record's verdict is null (as expected).
 */
export function readRound(dir) {
  const files = filesByName(dir);
  const times = new Map();
  const passed = new Set();
  for (const [name, file] of files) {
    const m = TIMINGS.exec(name);
    if (!m) continue;
    const timings = readJson(file);
    if (!timings || typeof timings !== 'object') continue;
    for (const [id, ms] of Object.entries(timings)) if (typeof ms === 'number' && Number.isFinite(ms) && ms >= 0) times.set(id, ms);
    const record = files.has(`${m[1]}.record.json`) ? readJson(files.get(`${m[1]}.record.json`)) : null;
    const part = files.has(`${m[1]}.json`) ? readJson(files.get(`${m[1]}.json`)) : null;
    if (record) {
      for (const s of record.scenarios ?? []) if (s.verdict === null) passed.add(s.id);
    } else if (part) {
      for (const s of part.scenarios ?? []) if (s.result === 'passed') passed.add(`${s.capability}: ${s.name}`);
    }
  }
  return { times, passed };
}

/** One round of the JVM's suite, as readRound: the times are the entries' own durations. */
export function readJvmRound(dir) {
  const times = new Map();
  const passed = new Set();
  for (const [name, file] of filesByName(dir)) {
    if (!JVM_PART.test(name)) continue;
    for (const s of readJson(file)?.scenarios ?? []) {
      times.set(`${s.capability}: ${s.name}`, s.durationMs);
      if (s.result === 'passed') passed.add(`${s.capability}: ${s.name}`);
    }
  }
  return { times, passed };
}

/** The weights of the rounds (oldest first) over the weights before, as the header says. */
export function weightsOf(rounds, before = {}) {
  const out = { ...before };
  const ids = new Set(rounds.flatMap((r) => [...r.times.keys()]));
  for (const id of ids) {
    const measured = rounds.filter((r) => r.times.has(id));
    const good = measured.filter((r) => r.passed.has(id)).map((r) => r.times.get(id));
    const ms = good.length ? good.reduce((a, b) => a + b, 0) / good.length : measured.at(-1).times.get(id);
    out[id] = Math.round(ms);
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

export function main(argv, { log = console.log } = {}) {
  let out = null;
  let jvm = false;
  const dirs = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--jvm') jvm = true;
    else if (argv[i] === '--out') {
      out = argv[++i];
      if (!out) {
        console.error('weights.mjs: --out needs a file');
        return 2;
      }
    } else if (argv[i].startsWith('--')) {
      console.error(`weights.mjs: unknown argument "${argv[i]}"\nusage: node android/scripts/weights.mjs [--jvm] [--out <file>] <round> [<round> ...]`);
      return 2;
    } else dirs.push(argv[i]);
  }
  if (!dirs.length) {
    console.error('usage: node android/scripts/weights.mjs [--jvm] [--out <file>] <round> [<round> ...]');
    return 2;
  }
  out ??= jvm ? JVM_WEIGHTS : WEIGHTS;
  const rounds = [];
  for (const dir of dirs) {
    if (!existsSync(dir) || !statSync(dir).isDirectory()) {
      console.error(`weights.mjs: ${dir} is no folder`);
      return 2;
    }
    const round = jvm ? readJvmRound(dir) : readRound(dir);
    if (!round.times.size) {
      console.error(`weights.mjs: ${dir} holds no ${jvm ? 'part of the JVM' : '*.timings.json'}`);
      return 1;
    }
    log(`${dir}: ${round.times.size} scenarios measured, ${round.passed.size} passed or as expected`);
    rounds.push(round);
  }
  const weights = weightsOf(rounds, readWeights(out));
  writeFileSync(out, `${JSON.stringify(weights, null, 2)}\n`);
  const total = Object.values(weights).reduce((a, b) => a + b, 0);
  log(`${out}: ${Object.keys(weights).length} weights, ${Math.round(total / 60000)} min in all`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
