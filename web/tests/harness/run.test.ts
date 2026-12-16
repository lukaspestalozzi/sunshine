import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_RUN, parseRun, scenarioId } from './run.ts';

test("a run's file is read, and what it leaves out is null", () => {
  assert.deepEqual(parseRun('{"mode":"selftest","feature":"base","records":"/tmp/x"}'), {
    mode: 'selftest',
    part: null,
    report: null,
    select: null,
    feature: 'base',
    records: '/tmp/x',
  });
  const run = parseRun(
    JSON.stringify({ mode: 'scenarios', part: 'shard-2', report: '/r/shard-2.json', select: ['a\nb'] }),
  );
  assert.deepEqual(run.select, ['a\nb']);
  assert.equal(run.part, 'shard-2');
  assert.equal(DEFAULT_RUN.mode, 'scenarios');
});

test("a file that is no run's file is refused", () => {
  assert.throws(() => parseRun('{}'), /needs a mode/);
  assert.throws(() => parseRun('{"mode":"everything"}'), /needs a mode/);
  assert.throws(() => parseRun('{"mode":"scenarios","select":"all"}'), /list of scenarios/);
  assert.throws(() => parseRun('not json'));
});

test('capability and name identify a scenario', () => {
  assert.equal(scenarioId('time', 'A tap'), 'time\nA tap');
  assert.notEqual(scenarioId('time', 'A tap'), scenarioId('map-screen', 'A tap'));
});
