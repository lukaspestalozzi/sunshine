// The harness proof of GEN-13 point 2 for a sun case (design D6.5): "a wrong calculation fails a
// case". The case `ref-1` (kind `sun-position`) runs through the case runner with the app's
// calculations, and again with the same calculations in which `sunPosition` gives an elevation
// raised by 0.3°. Nothing else of the path differs: the same case file, kind, comparison and report
// writer. A runner that compared nothing, or a copy of the calculation, would pass both runs.

import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import type * as sun from '../../src/core/sun.ts';
import type { Instant, LatLon } from '../../src/core/types.ts';
import { loadCalc } from '../cases/load.mjs';
import { REPOSITORY } from '../cases/pinned-source.ts';
import { buildPart, describeResult } from '../cases/report.ts';
import { type CaseRef, runCase } from '../cases/run.ts';

const REF_1: CaseRef = { name: 'ref-1', dir: path.join(REPOSITORY, 'spec', 'cases', 'ref-1') };
const COMMIT = '0'.repeat(40);
const SCENARIO = {
  capability: 'sun-and-sunshine',
  name: 'The sun position at Interlaken at noon on 21 December',
  case: 'ref-1',
  resultStep: { index: 3, text: 'the result of the case is as expected' },
};
/** 2025-12-21 12:00 UTC+1, the instant of ref-1, and its position. */
const NOON = Date.parse('2025-12-21T11:00:00Z');
const INTERLAKEN = { lat: 46.6863, lon: 7.8632 };

type Sun = typeof sun;

test('harness proof (GEN-13 point 2): with the app calculations the sun case ref-1 passes', async () => {
  const result = await runCase(REF_1);
  assert.equal(result.result, 'passed');
  assert.equal(result.kind, 'sun-position');
  // it passed because two values were compared, not because nothing was
  assert.deepEqual(
    result.findings.map((f) => [f.value, f.expected, f.tolerance, f.ok]),
    [
      ['azimuth_deg', 173.5, 0.2, true],
      ['elevation_deg', 19.7, 0.1, true],
    ],
  );
  const part = buildPart([result], [SCENARIO], COMMIT);
  assert.deepEqual(
    part.scenarios.map((s) => s.result),
    ['passed'],
  );
});

test('harness proof (GEN-13 point 2): a sun elevation raised by 0.3° fails ref-1, named with expected, actual and tolerance', async () => {
  const calc = (await loadCalc()) as unknown as Sun;
  const raised = (t: Instant, p: LatLon): sun.SunPosition => {
    const right = calc.sunPosition(t, p);
    return { azimuth: right.azimuth, elevation: right.elevation + 0.3 };
  };
  const result = await runCase(REF_1, { calc: { ...calc, sunPosition: raised } });
  assert.equal(result.result, 'failed');

  // the shown elevation is the apparent one of the raised geometric elevation, about 19.96°
  const actual = calc.apparentElevation(calc.sunPosition(NOON, INTERLAKEN).elevation + 0.3);
  assert.ok(actual - 19.7 > 0.2 && actual - 19.7 < 0.35);
  assert.deepEqual(
    result.findings.filter((f) => !f.ok),
    [{ value: 'elevation_deg', expected: 19.7, actual, tolerance: 0.1, ok: false }],
  );
  // the azimuth was not changed, and still passes
  assert.deepEqual(
    result.findings.filter((f) => f.ok).map((f) => f.value),
    ['azimuth_deg'],
  );

  // as the report holds it (docs/test-report.md) ...
  const part = buildPart([result], [SCENARIO], COMMIT);
  assert.deepEqual(
    part.cases.map((c) => ({ name: c.name, result: c.result, values: c.values })),
    [{ name: 'ref-1', result: 'failed', values: [{ field: 'elevation_deg', expected: 19.7, actual, tolerance: 0.1 }] }],
  );
  assert.deepEqual(
    part.scenarios.map((s) => ({ name: s.name, result: s.result, failedStep: s.failedStep })),
    [
      {
        name: 'The sun position at Interlaken at noon on 21 December',
        result: 'failed',
        failedStep: { index: 3, text: 'the result of the case is as expected', message: 'elevation_deg differs' },
      },
    ],
  );
  // ... and as the runner prints it (DX-5)
  assert.deepEqual(describeResult(result).slice(1), [
    `      elevation_deg: expected 19.7, actual ${actual}, tolerance 0.1`,
  ]);

  // The wrong function was no part of the app: with the app's calculations the case passes again.
  assert.equal((await runCase(REF_1)).result, 'passed');
});
