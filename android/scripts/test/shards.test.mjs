// The tests of shards.mjs (design D6.2, DX-4): the shards hold every scenario once, the split is
// greedy by weight and the same every time, and the command prints one shard of the compiled file.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { assignShards, DEFAULT_MS, parseShard, readWeights, suiteIds } from '../shards.mjs';

const SCRIPT = fileURLToPath(new URL('../shards.mjs', import.meta.url));
const temps = [];
after(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

const ids = Array.from({ length: 97 }, (_, i) => `cap-${i % 7}: scenario ${i}`);

describe('the split', () => {
  for (const m of [1, 2, 3, 4, 10, 97, 120]) {
    it(`holds every scenario in exactly one of ${m} shards`, () => {
      const assigned = assignShards(ids, {}, m);
      assert.equal(assigned.size, ids.length);
      for (const id of ids) {
        const shard = assigned.get(id);
        assert.ok(Number.isInteger(shard) && shard >= 1 && shard <= m, `${id}: ${shard}`);
      }
      const union = [];
      for (let n = 1; n <= m; n++) union.push(...ids.filter((id) => assigned.get(id) === n));
      assert.deepEqual([...union].sort(), [...ids].sort());
    });
  }

  it('is greedy by weight, longest first, and balanced', () => {
    const weights = { a: 10, b: 9, c: 8, d: 7, e: 1 };
    const assigned = assignShards(['e', 'd', 'c', 'b', 'a'], weights, 2);
    // a -> 1 (10), b -> 2 (9), c -> 2 (17), d -> 1 (17), e -> 1 (18)
    assert.deepEqual(Object.fromEntries(assigned), { a: 1, b: 2, c: 2, d: 1, e: 1 });
  });

  it('weighs a scenario without a weight as the mean of the known ones', () => {
    const assigned = assignShards(['x', 'y', 'z'], { x: 100, y: 300 }, 2);
    // y -> 1 (300), z (200) -> 2, x (100) -> 2
    assert.deepEqual(Object.fromEntries(assigned), { y: 1, z: 2, x: 2 });
    assert.equal(DEFAULT_MS, 2500);
  });

  it('gives the same shards for the same input in any order', () => {
    const shuffled = [...ids].reverse();
    assert.deepEqual(Object.fromEntries(assignShards(ids, { [ids[3]]: 9000 }, 4)), Object.fromEntries(assignShards(shuffled, { [ids[3]]: 9000 }, 4)));
  });

  it('refuses a scenario given twice and a count that is no whole number', () => {
    assert.throws(() => assignShards(['a', 'a'], {}, 2), /twice/);
    assert.throws(() => assignShards(['a'], {}, 0), /whole number/);
    assert.throws(() => parseShard('3/2'), /n\/m/);
    assert.deepEqual(parseShard('2/4'), { n: 2, m: 4 });
  });
});

describe('the suites and the weights', () => {
  const scenarios = [
    { id: 'plain', emulator: false, isCase: false, timing: false },
    { id: 'emu', emulator: true, isCase: false, timing: false },
    { id: 'case', emulator: false, isCase: true, timing: false },
    { id: 'timing', emulator: false, isCase: false, timing: true },
    { id: 'journey', journey: true, emulator: false, isCase: false, timing: false },
    { id: 'emu journey', journey: true, emulator: true, isCase: false, timing: false },
  ];

  it('selects the scenarios of each suite', () => {
    assert.deepEqual(suiteIds(scenarios, 'scenarios'), ['plain', 'journey']);
    assert.deepEqual(suiteIds(scenarios, 'timing'), ['timing']);
    assert.deepEqual(suiteIds(scenarios, 'emulator'), ['journey', 'emu journey']);
    assert.throws(() => suiteIds(scenarios, 'other'), /--suite/);
  });

  it('reads weights and refuses a bad file', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'shards-'));
    temps.push(dir);
    assert.deepEqual(readWeights(path.join(dir, 'missing.json')), {});
    writeFileSync(path.join(dir, 'w.json'), '{"a: b": 120}');
    assert.deepEqual(readWeights(path.join(dir, 'w.json')), { 'a: b': 120 });
    writeFileSync(path.join(dir, 'bad.json'), '{"a: b": "slow"}');
    assert.throws(() => readWeights(path.join(dir, 'bad.json')), /no number/);
  });

  it('prints one shard of a compiled file, and every scenario in one of the shards', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'shards-'));
    temps.push(dir);
    const compiled = path.join(dir, 'scenarios.json');
    const many = ids.map((id) => ({ id, emulator: false, isCase: false, timing: false }));
    writeFileSync(compiled, JSON.stringify({ scenarios: [...many, ...scenarios.slice(1)] }));
    const printed = [];
    for (let n = 1; n <= 3; n++) {
      const r = spawnSync(process.execPath, [SCRIPT, '--shard', `${n}/3`, '--compiled', compiled], { encoding: 'utf8' });
      assert.equal(r.status, 0, r.stderr);
      printed.push(...r.stdout.split('\n').filter(Boolean));
    }
    assert.deepEqual([...printed].sort(), [...ids, 'journey'].sort());
    const usage = spawnSync(process.execPath, [SCRIPT, '--compiled', compiled], { encoding: 'utf8' });
    assert.equal(usage.status, 2);
    const missing = spawnSync(process.execPath, [SCRIPT, '--shard', '1/2', '--compiled', path.join(dir, 'none.json')], { encoding: 'utf8' });
    assert.equal(missing.status, 1);
  });
});
