import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { REPOSITORY } from './pinned-source.ts';
import {
  buildPart,
  type CaseResult,
  type CaseScenario,
  describeResult,
  headCommit,
  listCaseScenarios,
  reason,
  toJson,
  writePart,
} from './report.ts';

const COMMIT = 'a'.repeat(40);
const STEP = { index: 3, text: 'the result of the case is as expected' };
const passed = (name: string, kind = 'terrarium-decode'): CaseResult => ({
  name,
  kind,
  result: 'passed',
  durationMs: 2.5,
  findings: [{ value: 'heights_m[0]', expected: 0, actual: 0, tolerance: 'exact', ok: true }],
});
const failed: CaseResult = {
  name: 'ref-60',
  kind: 'sun-periods',
  result: 'failed',
  durationMs: 95,
  findings: [
    {
      value: 'periods[0][0]',
      expected: '10:09',
      actual: '2025-12-21 10:16:00 UTC+1',
      tolerance: { boundary_minutes: 5 },
      ok: false,
    },
    {
      value: 'periods[0][1]',
      expected: '14:51',
      actual: '2025-12-21 14:51:00 UTC+1',
      tolerance: { boundary_minutes: 5 },
      ok: true,
    },
  ],
};
const unknown: CaseResult = {
  name: 'ref-1',
  kind: 'sun-position',
  result: 'failed',
  durationMs: 1,
  findings: [],
  message: 'unknown kind "sun-position": there is no web/tests/cases/kinds/sun-position.ts (QA-4)',
};

test('the part holds one entry per case and one per case scenario, which takes its case result', () => {
  const scenarios: CaseScenario[] = [
    { capability: 'terrain', name: 'The Terrarium decoding of three colours', case: 'ref-25', resultStep: STEP },
    {
      capability: 'sun-and-sunshine',
      name: 'Interlaken has two sun periods on 21 December',
      case: 'ref-60',
      resultStep: STEP,
    },
    { capability: 'look', name: 'A second scenario of the same case', case: 'ref-60', resultStep: STEP },
    { capability: 'terrain', name: 'A scenario of a case that did not run', case: 'ref-61', resultStep: STEP },
  ];
  const part = buildPart([failed, passed('ref-25'), unknown], scenarios, COMMIT);
  assert.deepEqual(part, {
    format: 1,
    platform: 'web',
    commit: COMMIT,
    parts: ['cases'],
    scenarios: [
      {
        capability: 'look',
        name: 'A second scenario of the same case',
        result: 'failed',
        durationMs: 95,
        failedStep: { index: 3, text: 'the result of the case is as expected', message: 'periods[0][0] differs' },
      },
      {
        capability: 'sun-and-sunshine',
        name: 'Interlaken has two sun periods on 21 December',
        result: 'failed',
        durationMs: 95,
        failedStep: { index: 3, text: 'the result of the case is as expected', message: 'periods[0][0] differs' },
      },
      { capability: 'terrain', name: 'The Terrarium decoding of three colours', result: 'passed', durationMs: 2.5 },
    ],
    cases: [
      {
        name: 'ref-1',
        result: 'failed',
        durationMs: 1,
        message: 'unknown kind "sun-position": there is no web/tests/cases/kinds/sun-position.ts (QA-4)',
      },
      { name: 'ref-25', result: 'passed', durationMs: 2.5 },
      {
        name: 'ref-60',
        result: 'failed',
        durationMs: 95,
        values: [
          {
            field: 'periods[0][0]',
            expected: '10:09',
            actual: '2025-12-21 10:16:00 UTC+1',
            tolerance: { boundary_minutes: 5 },
          },
        ],
      },
    ],
  });
});

test('a failed case always names its values or says why; a case never has two results', () => {
  const silent: CaseResult = { name: 'ref-2', kind: 'sun-position', result: 'failed', durationMs: 1, findings: [] };
  const part = buildPart(
    [silent, { ...failed, message: "read a tile outside the case's sets: 12/1/1 (QA-4)" }],
    [],
    COMMIT,
  );
  assert.equal(part.cases[0]!.message, 'the case failed without a value that differs');
  assert.equal(part.cases[0]!.values, undefined);
  assert.equal(part.cases[1]!.message, "read a tile outside the case's sets: 12/1/1 (QA-4)");
  assert.equal(part.cases[1]!.values!.length, 1);
  assert.throws(() => buildPart([passed('ref-25'), passed('ref-25')], [], COMMIT), /two results/);
  // a passed case has no values and no message
  assert.deepEqual(buildPart([passed('ref-25')], [], COMMIT).cases, [
    { name: 'ref-25', result: 'passed', durationMs: 2.5 },
  ]);
});

test('the reason of a failed case names its message and the values that differ', () => {
  assert.equal(reason(failed), 'periods[0][0] differs');
  assert.equal(
    reason(unknown),
    'unknown kind "sun-position": there is no web/tests/cases/kinds/sun-position.ts (QA-4)',
  );
  const many: CaseResult = {
    ...failed,
    message: 'read a tile outside',
    findings: Array.from({ length: 8 }, (_, i) => ({
      value: `states[${i}]`,
      expected: 'sun',
      actual: 'shade',
      tolerance: 'exact',
      ok: false,
    })),
  };
  assert.equal(
    reason(many),
    'read a tile outside; states[0], states[1], states[2], states[3], states[4] and 3 more differ',
  );
  assert.equal(reason({ ...failed, findings: [] }), 'the case failed');
});

test('a value is written as plain JSON', () => {
  assert.equal(toJson(undefined), null);
  assert.equal(toJson(null), null);
  assert.equal(toJson(Number.NaN), 'NaN');
  assert.equal(toJson(Number.POSITIVE_INFINITY), 'Infinity');
  assert.equal(toJson(-0.5), -0.5);
  assert.equal(toJson('10:09'), '10:09');
  assert.equal(toJson(true), true);
  assert.equal(toJson(12n), '12');
  assert.deepEqual(toJson(new Float32Array([1, 0.5])), [1, 0.5]);
  assert.deepEqual(toJson(new Set(['b', 'a'])), ['b', 'a']);
  assert.deepEqual(toJson(new Map([['a', Number.NaN]])), { a: 'NaN' });
  assert.deepEqual(toJson({ a: [undefined, { b: Number.NEGATIVE_INFINITY }] }), { a: [null, { b: '-Infinity' }] });
  assert.equal(toJson(new Date(Date.UTC(2025, 11, 21, 9))), '2025-12-21T09:00:00.000Z');
  assert.equal(toJson(new Error('no')), 'Error: no');
  assert.equal(
    toJson(() => 1),
    '[function]',
  );
  const loop: Record<string, unknown> = {};
  loop.self = loop;
  assert.equal(JSON.stringify(toJson(loop)).includes('[too deep]'), true);
  // what is written can be read again
  const value = toJson({ a: Number.NaN, b: [new Float32Array([568])], c: undefined });
  assert.deepEqual(JSON.parse(JSON.stringify(value)), value);
});

test('a result is printed with each value that differs: expected, actual and tolerance (DX-5)', () => {
  assert.deepEqual(describeResult(passed('ref-25')), ['pass  ref-25 (terrarium-decode)  3 ms']);
  assert.deepEqual(describeResult(failed), [
    'FAIL  ref-60 (sun-periods)  95 ms',
    '      periods[0][0]: expected "10:09", actual "2025-12-21 10:16:00 UTC+1", tolerance {"boundary_minutes":5}',
  ]);
  assert.deepEqual(describeResult(unknown), [
    'FAIL  ref-1 (sun-position)  1 ms',
    '      unknown kind "sun-position": there is no web/tests/cases/kinds/sun-position.ts (QA-4)',
  ]);
  const many: CaseResult = {
    ...failed,
    findings: Array.from({ length: 30 }, (_, i) => ({
      value: `states[${i}]`,
      expected: 'sun',
      actual: 'shade',
      tolerance: 'exact',
      ok: false,
    })),
  };
  const lines = describeResult(many);
  assert.equal(lines.length, 22);
  assert.equal(lines[21], '      ... and 10 more values; the report part holds them all');
  assert.deepEqual(describeResult({ ...failed, kind: null, message: 'malformed case: x', findings: [] }), [
    'FAIL  ref-60  95 ms',
    '      malformed case: x',
  ]);
});

test('the commit is HEAD of the repository; the case scenarios are those of the specs', () => {
  assert.match(headCommit(REPOSITORY), /^[0-9a-f]{40}$/);
  assert.throws(() => headCommit(tmpdir()), /cannot tell the commit/);
  const scenarios = listCaseScenarios(REPOSITORY);
  // the approved cases and their scenarios; a generation may add cases under spec/extra-cases (QA-4)
  assert.ok(scenarios.length >= 185, `${scenarios.length} case scenarios`);
  assert.ok(new Set(scenarios.map((s) => s.case)).size >= 96);
  for (const s of scenarios) assert.deepEqual(s.resultStep, STEP, `${s.capability}: ${s.name}`);
  const decode = scenarios.filter((s) => s.case === 'ref-25');
  assert.ok(decode.some((s) => s.capability === 'terrain'));
});

test('the report check takes a part of every case as complete, and as complete but red with a failed case', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'sunshine-part-'));
  try {
    const scenarios = listCaseScenarios(REPOSITORY);
    const names = [...new Set(scenarios.map((s) => s.case))];
    const check = (results: CaseResult[]): { status: number | null; out: string } => {
      const file = path.join(dir, 'cases.json');
      writePart(file, buildPart(results, scenarios, headCommit(REPOSITORY)));
      assert.equal(readFileSync(file, 'utf8').endsWith('}\n'), true);
      const run = spawnSync(
        process.execPath,
        [
          path.join(REPOSITORY, 'tools', 'checks', 'report-check.mjs'),
          '--platform',
          'web',
          '--report',
          file,
          '--only',
          'cases',
        ],
        { encoding: 'utf8' },
      );
      return { status: run.status, out: run.stdout + run.stderr };
    };
    const green = check(names.map((n) => passed(n)));
    assert.equal(green.status, 0, green.out);
    const red = check(names.map((n) => (n === 'ref-60' ? failed : n === 'ref-1' ? unknown : passed(n))));
    assert.equal(red.status, 3, red.out);
    assert.match(red.out, /periods\[0\]\[0\]/);
    assert.match(red.out, /unknown kind "sun-position"/);
    // a case left out is an incomplete report
    const short = check(names.filter((n) => n !== 'ref-65').map((n) => passed(n)));
    assert.equal(short.status, 1, short.out);
    assert.match(short.out, /missing-case/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
