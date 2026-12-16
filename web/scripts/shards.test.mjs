import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dealShards, median, parseShard, readWeights, scenarioId, scenariosOf, shardable } from './shards.mjs';

const scenario = (capability, name, ...tags) => ({ capability, name, tags: ['@web', ...tags] });

/** A suite of n scenarios in 3 capabilities, with the two of another engine among them. */
function suite(n) {
  const out = [
    scenario('platform-web', 'The website works in Firefox', '@browser-firefox'),
    scenario('platform-web', 'The website works in WebKit', '@browser-webkit'),
  ];
  for (let i = 0; i < n; i++) out.push(scenario(['map', 'time', 'terrain'][i % 3], `Scenario ${i}`));
  return out;
}

test('the shards together hold every scenario exactly once', () => {
  for (const count of [1, 2, 6, 7, 40]) {
    for (const n of [0, 1, 5, 100]) {
      const scenarios = suite(n);
      const weights = new Map(
        scenarios.filter((_, i) => i % 4 !== 0).map((s, i) => [scenarioId(s), (i * 7919) % 6000]),
      );
      const shards = dealShards(scenarios, weights, count);
      assert.equal(shards.length, count);
      const dealt = shards.flat().map(scenarioId).sort();
      assert.deepEqual(dealt, scenarios.map(scenarioId).sort(), `${n} scenarios in ${count} shards`);
    }
  }
});

test('the scenarios of another engine are in shard 1', () => {
  const shards = dealShards(suite(50), new Map(), 6);
  const first = shards[0].map((s) => s.name);
  assert.ok(first.includes('The website works in Firefox'));
  assert.ok(first.includes('The website works in WebKit'));
  for (const shard of shards.slice(1))
    assert.ok(shard.every((s) => !s.tags.some((t) => /^@browser-(firefox|webkit)$/.test(t))));
});

test('the shards are dealt by duration, not by count', () => {
  const scenarios = [scenario('a', 'long'), ...Array.from({ length: 9 }, (_, i) => scenario('a', `short ${i}`))];
  const weights = new Map(scenarios.map((s) => [scenarioId(s), s.name === 'long' ? 9000 : 1000]));
  const shards = dealShards(scenarios, weights, 2);
  const loads = shards.map((shard) => shard.reduce((sum, s) => sum + weights.get(scenarioId(s)), 0));
  assert.deepEqual(loads, [9000, 9000]);
  assert.deepEqual(
    shards[0].map((s) => s.name),
    ['long'],
  );
});

test('a scenario without a weight counts as the median of the known ones', () => {
  const scenarios = [scenario('a', 'x'), scenario('a', 'y'), scenario('a', 'z'), scenario('a', 'unknown')];
  const weights = new Map([
    [scenarioId(scenarios[0]), 100],
    [scenarioId(scenarios[1]), 300],
    [scenarioId(scenarios[2]), 5000],
  ]);
  // 5000 | 300 + 300 (the unknown one, as the median) + 100
  const shards = dealShards(scenarios, weights, 2);
  assert.deepEqual(
    shards.map((shard) => shard.map((s) => s.name)),
    [['z'], ['unknown', 'y', 'x']],
  );
  assert.equal(median([]), null);
  assert.equal(median([4, 1, 3]), 3);
  assert.equal(median([4, 1, 3, 2]), 2.5);
});

test('the same scenarios give the same shards in any order', () => {
  const scenarios = suite(30);
  const a = dealShards(scenarios, new Map(), 4);
  const b = dealShards([...scenarios].reverse(), new Map(), 4);
  const names = (shards) => shards.map((shard) => shard.map(scenarioId).sort());
  assert.deepEqual(names(a), names(b));
});

test('a scenario listed twice and a wrong number of shards are refused', () => {
  assert.throws(() => dealShards([scenario('a', 'x'), scenario('a', 'x')], new Map(), 2), /listed twice/);
  assert.throws(() => dealShards([], new Map(), 0), /number of shards/);
  assert.throws(() => dealShards([], new Map(), 1.5), /number of shards/);
});

test('the case scenarios and the timing scenarios are in no shard', () => {
  const features = [
    {
      name: 'performance',
      scenarios: [
        { name: 'timed', tags: ['@web', '@timing'] },
        { name: 'a case', tags: ['@web', '@case'] },
        { name: 'plain', tags: ['@web'] },
      ],
    },
  ];
  assert.deepEqual(shardable(scenariosOf(features)), [{ capability: 'performance', name: 'plain', tags: ['@web'] }]);
});

test('weights are read by capability and name, and a wrong file is refused', () => {
  assert.equal(readWeights('{}').size, 0);
  const weights = readWeights('{"map": {"A tap": 1200, "A drag": 0}}');
  assert.equal(weights.get(scenarioId({ capability: 'map', name: 'A tap' })), 1200);
  assert.equal(weights.get(scenarioId({ capability: 'map', name: 'A drag' })), 0);
  for (const wrong of ['[]', '{"map": 3}', '{"map": {"x": -1}}', '{"map": {"x": "1"}}', 'null']) {
    assert.throws(() => readWeights(wrong), /weights\.json holds/, wrong);
  }
});

test('--shard is n/m', () => {
  assert.deepEqual(parseShard('2/6'), { n: 2, m: 6 });
  for (const wrong of ['0/6', '7/6', '2', '2/0', 'a/b', undefined])
    assert.throws(() => parseShard(wrong), /--shard is/);
});
