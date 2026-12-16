// The harness proof of GEN-13 point 2: "a wrong calculation fails a case" (design D6.5).
//
// The case `ref-25` runs through the case runner twice: with the app's calculations, and with the
// same calculations in which one function is deliberately wrong. Nothing else of the path
// differs: the same case file, the same kind, the same comparison, the same report writer. A
// runner that compared nothing, or compared a copy of the calculation instead of the app's own,
// would pass both runs.

import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { loadCalc } from '../cases/load.mjs';
import { REPOSITORY } from '../cases/pinned-source.ts';
import { buildPart, describeResult } from '../cases/report.ts';
import { type CaseRef, runCase } from '../cases/run.ts';

const REF_25: CaseRef = { name: 'ref-25', dir: path.join(REPOSITORY, 'spec', 'cases', 'ref-25') };
const COMMIT = '0'.repeat(40);
const SCENARIO = {
  capability: 'terrain',
  name: 'The Terrarium decoding of three colours',
  case: 'ref-25',
  resultStep: { index: 3, text: 'the result of the case is as expected' },
};

/** TERR-1 with one mistake: the blue channel is divided by 255, not by 256. */
const wrongHeight = (r: number, g: number, b: number): number => r * 256 + g + b / 255 - 32768;

test('harness proof (GEN-13 point 2): with the app calculations the case ref-25 passes', async () => {
  const result = await runCase(REF_25);
  assert.equal(result.result, 'passed');
  assert.equal(result.kind, 'terrarium-decode');
  // it passed because three values were compared, not because nothing was
  assert.deepEqual(
    result.findings.map((f) => [f.value, f.expected, f.actual, f.ok]),
    [
      ['heights_m[0]', 0, 0, true],
      ['heights_m[1]', 568, 568, true],
      ['heights_m[2]', -0.5, -0.5, true],
    ],
  );
  const part = buildPart([result], [SCENARIO], COMMIT);
  assert.deepEqual(
    part.cases.map((c) => ({ name: c.name, result: c.result })),
    [{ name: 'ref-25', result: 'passed' }],
  );
  assert.deepEqual(
    part.scenarios.map((s) => s.result),
    ['passed'],
  );
});

test('harness proof (GEN-13 point 2): a wrong calculation fails the case, and the value is named with expected, actual and tolerance', async () => {
  const calc = await loadCalc();
  assert.notEqual(calc.terrariumHeight, wrongHeight);
  const result = await runCase(REF_25, { calc: { ...calc, terrariumHeight: wrongHeight } });
  assert.equal(result.result, 'failed');

  // #800000 and #823800 have no blue: only the third colour, #7FFF80, shows the mistake.
  const actual = 0x7f * 256 + 0xff + 0x80 / 255 - 32768;
  assert.ok(Math.abs(actual - -0.5) > 0.001 && Math.abs(actual - -0.5) < 0.01);
  assert.deepEqual(
    result.findings.filter((f) => !f.ok),
    [{ value: 'heights_m[2]', expected: -0.5, actual, tolerance: 'exact', ok: false }],
  );

  // as the report holds it (docs/test-report.md) ...
  const part = buildPart([result], [SCENARIO], COMMIT);
  assert.deepEqual(
    part.cases.map((c) => ({ name: c.name, result: c.result, values: c.values })),
    [
      {
        name: 'ref-25',
        result: 'failed',
        values: [{ field: 'heights_m[2]', expected: -0.5, actual, tolerance: 'exact' }],
      },
    ],
  );
  assert.deepEqual(
    part.scenarios.map((s) => ({ name: s.name, result: s.result, failedStep: s.failedStep })),
    [
      {
        name: 'The Terrarium decoding of three colours',
        result: 'failed',
        failedStep: { index: 3, text: 'the result of the case is as expected', message: 'heights_m[2] differs' },
      },
    ],
  );
  // ... and as the runner prints it (DX-5)
  assert.deepEqual(describeResult(result).slice(1), [
    `      heights_m[2]: expected -0.5, actual ${actual}, tolerance "exact"`,
  ]);

  // The wrong function was no part of the app: with the app's calculations the case passes again.
  assert.equal((await runCase(REF_25)).result, 'passed');
});

test('harness proof (GEN-13 point 2): a case of an unknown kind fails (QA-4)', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'sunshine-proof-'));
  try {
    const unknown: CaseRef = { name: 'unknown-kind', dir: path.join(dir, 'unknown-kind') };
    mkdirSync(unknown.dir);
    // ref-25 in every field but its kind
    writeFileSync(
      path.join(unknown.dir, 'case.toml'),
      `ref = ""
description = "A case of a kind that no runner knows"
rules = ["TERR-1"]
kind = "terrarium-decode-2"
dem = []

[input]
rgb = ["#800000", "#823800", "#7FFF80"]

[expected]
heights_m = [0.0, 568.0, -0.5]

[tolerance]
`,
    );
    const result = await runCase(unknown);
    assert.equal(result.result, 'failed');
    assert.equal(
      result.message,
      'unknown kind "terrarium-decode-2": spec/cases/README.md section 3 has no such kind (QA-4)',
    );
    const part = buildPart([result], [], COMMIT);
    assert.deepEqual(part.cases, [
      { name: 'unknown-kind', result: 'failed', durationMs: result.durationMs, message: result.message },
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
