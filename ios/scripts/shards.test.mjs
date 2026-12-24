// The tests of shards.mjs and weights.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { differences, shards } from './shards.mjs';
import { preparation, weights } from './weights.mjs';

const ids = Array.from({ length: 30 }, (_, i) => `a: s${i}`);
const known = { standard: 100, scenarios: { 'a: s3': 900, 'a: s4': 800, 'a: s5': 700 } };

test('every scenario is in one shard, and the shards take about as long', () => {
  const all = shards(ids, 3, known);
  assert.deepEqual(all.flatMap((s) => s.ids).sort(), [...ids].sort());
  assert.ok(Math.max(...all.map((s) => s.ms)) - Math.min(...all.map((s) => s.ms)) <= 100);
  assert.deepEqual(shards([...ids].reverse(), 3, known), all);
});

test('finds a scenario that a shard lacks, has beside its own or names twice', () => {
  const all = shards(ids, 2, known);
  const lists = all.map((s) => [...s.ids]);
  assert.deepEqual(differences(all, lists), []);
  const moved = lists[0].pop();
  lists[1].push(moved);
  assert.deepEqual(differences(all, lists), [`shard 1 lacks ${moved}`, `shard 2 has ${moved}, which is not its own`]);
  assert.deepEqual(differences(all, [[...all[0].ids, all[0].ids[0]], all[1].ids]), ['shard 1 names a scenario twice']);
});

test('weights come from what ran; the others keep theirs, and what is gone loses it', () => {
  const entry = (name, result, durationMs) => ({ capability: 'a', name, result, durationMs });
  const report = { scenarios: [entry('s1', 'passed', 204.4), entry('s2', 'failed', 3), entry('s3', 'skipped', 0)] };
  const before = { standard: 100, scenarios: { 'a: s3': 900, 'a: gone': 5 } };
  assert.deepEqual(weights(before, [report], ['a: s3', 'a: s1', 'a: s2', 'a: s4']), {
    standard: 200,
    scenarios: { 'a: s1': 200, 'a: s2': 10, 'a: s3': 900 },
  });
  assert.deepEqual(weights({ standard: 100, scenarios: {} }, [], ids), { standard: 100, scenarios: {} });
});

test('what a scenario waited for Hands and the first start of the app is no part of its weight', () => {
  const line = (id, spent) => `90000\tpassed\t${id}\t1 2\t${spent}`;
  const waited = preparation([
    line('a: s1', 'hands ping 1x 60000, simctl launch 2x 5000, simctl install 1x 1000, app idle 4x 100'),
    line('a: s2', 'hands ping 1x 40, simctl launch 1x 3000'),
    line('a: s3', ''),
  ].join('\n'));
  assert.deepEqual([...waited], [['a: s1', 66000]]);
  const report = { waited, scenarios: ['s1', 's2'].map((name) => ({ capability: 'a', name, result: 'passed', durationMs: 90000 })) };
  assert.deepEqual(weights({ standard: 1, scenarios: {} }, [report], ['a: s1', 'a: s2']).scenarios, { 'a: s1': 24000, 'a: s2': 90000 });
});
