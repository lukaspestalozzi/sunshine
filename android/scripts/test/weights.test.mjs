// The tests of weights.mjs: the rounds' times and results, the mean of the passed times, the
// latest time of a scenario that never passed, and the weights that no round measured.

import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';

import { main, readJvmRound, readRound, weightsOf } from '../weights.mjs';

const dirs = [];
after(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

function temp() {
  const d = mkdtempSync(path.join(tmpdir(), 'weights-test-'));
  dirs.push(d);
  return d;
}

function write(file, value) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(value));
}

const part = (name, entries) => ({ format: 1, platform: 'android', commit: 'a'.repeat(40), parts: [name], scenarios: entries.map(([capability, n, result]) => ({ capability, name: n, result })), cases: [] });

/** A round as CI's artifacts lay it out: the logs' folder apart from the part. */
function round(dir, { shard = {}, results = [], selftest = {}, verdicts = [] }) {
  write(path.join(dir, 'android-emulator-shard-1/emulator/shard-1.timings.json'), shard);
  write(path.join(dir, 'android-report-part-shard-1/shard-1.json'), part('shard-1', results));
  write(path.join(dir, 'android-emulator-selftest-1/emulator/emulator-selftest-1.timings.json'), selftest);
  write(path.join(dir, 'android-selftest-part-1/emulator/emulator-selftest-1.record.json'), { format: 1, part: 'emulator-selftest-1', scenarios: verdicts.map(([id, verdict]) => ({ id, verdict, ran: [] })) });
  return dir;
}

describe('weights.mjs', () => {
  it("reads a round's times and which scenarios passed, the self-test's by its record", () => {
    const dir = round(temp(), {
      shard: { 'a: one': 7000, 'a: two': 300000 },
      results: [['a', 'one', 'passed'], ['a', 'two', 'failed']],
      selftest: { 'selftest-base: x': 4000, 'selftest-base: y': 900 },
      // y fails at its step as its @fails-at tag expects: as expected, so it counts as passed.
      verdicts: [['selftest-base: x', 'it failed at step 2, expected step 3'], ['selftest-base: y', null]],
    });
    const r = readRound(dir);
    assert.deepEqual(Object.fromEntries(r.times), { 'a: one': 7000, 'a: two': 300000, 'selftest-base: x': 4000, 'selftest-base: y': 900 });
    assert.deepEqual([...r.passed].sort(), ['a: one', 'selftest-base: y']);
  });

  it('takes the mean of the passed times, else the latest time, and keeps what no round measured', () => {
    const old = { times: new Map([['a: one', 6000], ['a: two', 301000], ['a: three', 2000]]), passed: new Set(['a: one']) };
    const late = { times: new Map([['a: one', 8000], ['a: two', 8000], ['a: three', 290000]]), passed: new Set(['a: one', 'a: three']) };
    assert.deepEqual(weightsOf([old, late], { 'a: four': 1234, 'a: one': 1 }), { 'a: four': 1234, 'a: one': 7000, 'a: three': 290000, 'a: two': 8000 });
  });

  it('writes the file sorted, and refuses a round without timings', () => {
    const r1 = round(temp(), { shard: { 'b: z': 5000, 'a: y': 3000 }, results: [['b', 'z', 'passed'], ['a', 'y', 'passed']] });
    const out = path.join(temp(), 'weights.json');
    writeFileSync(out, JSON.stringify({ 'c: kept': 42 }));
    const lines = [];
    assert.equal(main(['--out', out, r1], { log: (l) => lines.push(l) }), 0);
    const text = readFileSync(out, 'utf8');
    assert.deepEqual(Object.keys(JSON.parse(text)), ['a: y', 'b: z', 'c: kept']);
    assert.ok(text.endsWith('}\n'));
    assert.match(lines.join('\n'), /2 scenarios measured, 2 passed/);
    assert.equal(main(['--out', out, temp()], { log: () => {} }), 1);
    assert.equal(main(['--out', out], { log: () => {} }), 2);
  });

  it("reads the JVM's durations from its parts with --jvm, and nothing of the emulator's", () => {
    const dir = round(temp(), { shard: { 'a: one': 7000 }, results: [['a', 'one', 'passed']] });
    const entries = [{ capability: 'a', name: 'one', result: 'passed', durationMs: 700 }, { capability: 'a', name: 'two', result: 'failed', durationMs: 900 }];
    write(path.join(dir, 'android-jvm-part-shard-2/jvm-shard-2.json'), { ...part('jvm-shard-2', []), scenarios: entries });
    const r = readJvmRound(dir);
    assert.deepEqual(Object.fromEntries(r.times), { 'a: one': 700, 'a: two': 900 });
    assert.deepEqual([...r.passed], ['a: one']);
    const out = path.join(temp(), 'weights-jvm.json');
    assert.equal(main(['--jvm', '--out', out, dir], { log: () => {} }), 0);
    assert.deepEqual(JSON.parse(readFileSync(out, 'utf8')), { 'a: one': 700, 'a: two': 900 });
  });
});
