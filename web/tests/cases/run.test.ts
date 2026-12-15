import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadCalc } from './load.mjs';
import { REPOSITORY } from './pinned-source.ts';
import type { ReportPart } from './report.ts';
import { type CaseRef, failedFor, listCases, parseArgs, runCase, UsageError } from './run.ts';

const TMP = mkdtempSync(path.join(tmpdir(), 'sunshine-run-'));
after(() => rmSync(TMP, { recursive: true, force: true }));

const REF_25: CaseRef = { name: 'ref-25', dir: path.join(REPOSITORY, 'spec', 'cases', 'ref-25') };
const RUN = fileURLToPath(new URL('./run.ts', import.meta.url));

interface Parts {
  kind?: string;
  dem?: string;
  input?: string;
  expected?: string;
  tolerance?: string;
}

let made = 0;
/** A case in a folder of its own: ref-25 with the parts given. */
function makeCase(parts: Parts, root = TMP, folder = 'spec/extra-cases', name = `case-${++made}`): CaseRef {
  const dir = path.join(root, folder, name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    path.join(dir, 'case.toml'),
    `ref = ""
description = "A case of the runner's tests"
rules = ["TERR-1"]
kind = "${parts.kind ?? 'terrarium-decode'}"
dem = ${parts.dem ?? '[]'}

[input]
${parts.input ?? 'rgb = ["#800000", "#823800", "#7FFF80"]'}

[expected]
${parts.expected ?? 'heights_m = [0.0, 568.0, -0.5]'}

[tolerance]
${parts.tolerance ?? ''}
`,
  );
  return { name, dir };
}

test('the case ref-25 passes with the app calculations', async () => {
  const r = await runCase(REF_25);
  assert.equal(r.name, 'ref-25');
  assert.equal(r.kind, 'terrarium-decode');
  assert.equal(r.result, 'passed');
  assert.equal(r.message, undefined);
  assert.ok(r.durationMs >= 0);
  assert.deepEqual(r.findings, [
    { value: 'heights_m[0]', expected: 0, actual: 0, tolerance: 'exact', ok: true },
    { value: 'heights_m[1]', expected: 568, actual: 568, tolerance: 'exact', ok: true },
    { value: 'heights_m[2]', expected: -0.5, actual: -0.5, tolerance: 'exact', ok: true },
  ]);
});

test('a value outside the tolerance fails the case and is named; inside the case tolerance it passes', async () => {
  const off = await runCase(makeCase({ expected: 'heights_m = [0.0, 568.004, -0.5]' }));
  assert.equal(off.result, 'failed');
  assert.deepEqual(
    off.findings.filter((f) => !f.ok),
    [{ value: 'heights_m[1]', expected: 568.004, actual: 568, tolerance: 'exact', ok: false }],
  );
  assert.equal(off.message, undefined);
  const within = await runCase(
    makeCase({ expected: 'heights_m = [0.0, 568.004, -0.5]', tolerance: 'heights_m = 0.005' }),
  );
  assert.equal(within.result, 'passed');
  assert.equal(within.findings[1]!.tolerance, 0.005);
  const beyond = await runCase(
    makeCase({ expected: 'heights_m = [0.0, 568.006, -0.5]', tolerance: 'heights_m = 0.005' }),
  );
  assert.equal(beyond.result, 'failed');
  const fewer = await runCase(makeCase({ expected: 'heights_m = [0.0, 568.0]' }));
  assert.equal(fewer.result, 'failed');
  assert.deepEqual(fewer.findings, [
    { value: 'heights_m', expected: [0, 568], actual: [0, 568, -0.5], tolerance: 'exact', ok: false },
  ]);
});

test('a case of a kind that the runner does not know fails (QA-4)', async () => {
  const strange = await runCase(makeCase({ kind: 'moon-position' }));
  assert.equal(strange.result, 'failed');
  assert.equal(strange.kind, 'moon-position');
  assert.deepEqual(strange.findings, []);
  assert.equal(strange.message, 'unknown kind "moon-position": spec/cases/README.md section 3 has no such kind (QA-4)');
});

test('a malformed case fails, with the reason', async () => {
  const noFile: CaseRef = { name: 'empty', dir: path.join(TMP, 'empty') };
  mkdirSync(noFile.dir, { recursive: true });
  const none = await runCase(noFile);
  assert.equal(none.result, 'failed');
  assert.equal(none.kind, null);
  assert.equal(none.message, 'malformed case: the folder has no case.toml');
  const colour = await runCase(makeCase({ input: 'rgb = ["#800000", "823800"]' }));
  assert.equal(colour.result, 'failed');
  assert.equal(colour.message, 'malformed case: "823800" is no colour #RRGGBB');
  const type = await runCase(makeCase({ input: 'rgb = "#800000"' }));
  assert.match(type.message!, /^malformed case: input\.rgb must be an array of strings/);
  const missing = await runCase(makeCase({ input: 'colours = ["#800000"]' }));
  assert.match(missing.message!, /^malformed case: input\.rgb is missing/);
  const tolerance = await runCase(makeCase({ tolerance: 'heights_m = "exact"' }));
  assert.match(tolerance.message!, /^malformed case: tolerance\.heights_m must be a number/);
  const expected = await runCase(makeCase({ expected: 'heights_m = ["0.0", "568.0", "-0.5"]' }));
  assert.match(expected.message!, /^malformed case: expected\.heights_m\[0\] must be a number/);
  for (const r of [colour, type, missing, tolerance, expected]) assert.equal(r.result, 'failed');
});

test('a field of [expected] that the kind does not define fails the case', async () => {
  const r = await runCase(makeCase({ expected: 'heights_m = [0.0, 568.0, -0.5]\nslopes_deg = [0.0, 1.0, 2.0]' }));
  assert.equal(r.result, 'failed');
  assert.ok(r.findings.every((f) => f.ok));
  assert.equal(
    r.message,
    'the kind terrarium-decode did not compare expected.slopes_deg: a field that the kind does not define or cannot compute fails the case',
  );
  const nothing = await runCase(makeCase({ expected: '' }));
  assert.equal(nothing.result, 'failed');
  assert.equal(nothing.message, 'the case expects nothing');
});

test('a field of [input] that the kind does not know fails the case', async () => {
  const r = await runCase(makeCase({ input: 'rgb = ["#800000", "#823800", "#7FFF80"]\ngamma = 2.2' }));
  assert.equal(r.result, 'failed');
  assert.ok(r.findings.every((f) => f.ok));
  assert.equal(
    r.message,
    'the kind terrarium-decode does not know input.gamma: an unknown field of the input fails the case',
  );
});

test('with a calculation replaced, the same case fails; one that throws or is missing fails it too', async () => {
  const calc = await loadCalc();
  const wrong = await runCase(REF_25, {
    calc: { ...calc, terrariumHeight: (r: number, g: number, b: number) => r * 256 + g + b / 255 - 32768 },
  });
  assert.equal(wrong.result, 'failed');
  assert.deepEqual(
    wrong.findings.filter((f) => !f.ok).map((f) => f.value),
    ['heights_m[2]'],
  );
  const throwing = await runCase(REF_25, {
    calc: {
      ...calc,
      terrariumHeight: () => {
        throw new Error('not implemented: terrariumHeight');
      },
    },
  });
  assert.equal(throwing.result, 'failed');
  assert.equal(throwing.message, 'the case could not be computed: not implemented: terrariumHeight');
  const { terrariumHeight: _left, ...without } = calc;
  const missing = await runCase(REF_25, { calc: without });
  assert.equal(missing.result, 'failed');
  assert.match(missing.message!, /the case could not be computed: the app has no calculation named terrariumHeight/);
  const nan = await runCase(REF_25, { calc: { ...calc, terrariumHeight: () => Number.NaN } });
  assert.equal(nan.result, 'failed');
  assert.deepEqual(
    nan.findings.map((f) => f.actual),
    ['NaN', 'NaN', 'NaN'],
  );
  // and the app's own calculations pass it again afterwards
  assert.equal((await runCase(REF_25)).result, 'passed');
});

test('a result can be made a failure for a reason outside the case', () => {
  const base = { name: 'x', kind: 'k', durationMs: 1, findings: [] };
  assert.deepEqual(failedFor({ ...base, result: 'passed' }, 'the case reached for the network'), {
    ...base,
    result: 'failed',
    message: 'the case reached for the network',
  });
  assert.equal(failedFor({ ...base, result: 'failed', message: 'first' }, 'second').message, 'first; second');
});

test('the cases of the web are the folders of spec/cases and spec/extra-cases, but those of other platforms', () => {
  const all = listCases();
  // the 96 approved cases; a generation may add cases under spec/extra-cases (QA-4)
  assert.ok(all.length >= 96, `${all.length} cases`);
  assert.deepEqual(
    all.map((c) => c.name),
    [...all.map((c) => c.name)].sort(),
  );
  assert.ok(all.some((c) => c.name === 'ref-25' && c.dir === REF_25.dir));
  assert.ok(all.every((c) => c.name !== 'README.md'));

  const root = mkdtempSync(path.join(TMP, 'root-'));
  assert.deepEqual(listCases(root), []);
  makeCase({}, root, 'spec/cases', 'ref-1');
  makeCase({}, root, 'spec/extra-cases', 'extra-b');
  makeCase({ dem: '[]\nplatforms = ["android", "ios"]' }, root, 'spec/extra-cases', 'apps-only');
  makeCase({ dem: '[]\nplatforms = ["web"]' }, root, 'spec/extra-cases', 'web-only');
  // a folder that cannot be read is a case of the web: it runs, and fails
  mkdirSync(path.join(root, 'spec/cases/ref-2'));
  writeFileSync(path.join(root, 'spec/cases/ref-3-broken'), 'a file, no case');
  assert.deepEqual(
    listCases(root).map((c) => c.name),
    ['extra-b', 'ref-1', 'ref-2', 'web-only'],
  );
  makeCase({}, root, 'spec/extra-cases', 'ref-1');
  assert.throws(() => listCases(root), /the case ref-1 is in spec\/cases\/ and in spec\/extra-cases\//);
});

test('the options of the command', () => {
  assert.deepEqual(parseArgs([]), { cases: [], kinds: [], failed: false, weights: false });
  assert.deepEqual(parseArgs(['--case', 'ref-25']), { cases: ['ref-25'], kinds: [], failed: false, weights: false });
  assert.deepEqual(
    parseArgs([
      '--',
      '--case',
      'ref-25',
      '--case',
      'ref-60',
      '--kind',
      'elevation',
      '--failed',
      '--weights',
      '--workers',
      '3',
    ]),
    {
      cases: ['ref-25', 'ref-60'],
      kinds: ['elevation'],
      failed: true,
      weights: true,
      workers: 3,
    },
  );
  assert.equal(parseArgs(['--report', 'x/cases.json']).reportFile, path.resolve('x/cases.json'));
  for (const bad of [
    ['--cases'],
    ['ref-25'],
    ['--case'],
    ['--case', '--failed'],
    ['--workers', '0'],
    ['--workers', 'four'],
    ['--skip', 'ref-65'],
    ['--update'],
  ]) {
    assert.throws(() => parseArgs(bad), UsageError, bad.join(' '));
  }
});

// What `pnpm --dir web test:cases` runs (scripts/cases.mjs): `main` with the command's arguments.
const MAIN = `import { main } from ${JSON.stringify(RUN)}; process.exitCode = await main(process.argv.slice(1));`;
const command = (...args: string[]): { status: number | null; out: string } => {
  const run = spawnSync(process.execPath, ['--input-type=module', '-e', MAIN, '--', ...args], {
    encoding: 'utf8',
    cwd: REPOSITORY,
  });
  return { status: run.status, out: run.stdout + run.stderr };
};
const readPart = (file: string): ReportPart => JSON.parse(readFileSync(file, 'utf8')) as ReportPart;

test('the command runs one case in the pool and writes the part (DX-2)', () => {
  const report = path.join(TMP, 'one', 'cases.json');
  const run = command('--case', 'ref-25', '--report', report);
  assert.equal(run.status, 0, run.out);
  assert.match(run.out, /cases: running 1 of [0-9]+ in 1 worker thread\n/);
  assert.match(run.out, /pass {2}ref-25 \(terrarium-decode\) {2}[0-9]+ ms/);
  assert.match(run.out, /cases: 1 passed, 0 failed, of 1 that ran \([0-9]+ cases in all\)/);
  const part = readPart(report);
  assert.equal(part.format, 1);
  assert.equal(part.platform, 'web');
  assert.deepEqual(part.parts, ['cases']);
  assert.match(part.commit, /^[0-9a-f]{40}$/);
  assert.deepEqual(
    part.cases.map((c) => [c.name, c.result]),
    [['ref-25', 'passed']],
  );
  assert.ok(part.scenarios.length >= 1);
  assert.ok(part.scenarios.every((s) => s.result === 'passed' && s.failedStep === undefined));
});

test('`pnpm --dir web test:cases` is the command, with its options and its exit code', () => {
  const report = path.join(TMP, 'pnpm', 'cases.json');
  const web = path.join(REPOSITORY, 'web');
  const pass = spawnSync('pnpm', ['--dir', web, 'test:cases', '--case', 'ref-25', '--report', report], {
    encoding: 'utf8',
    cwd: REPOSITORY,
  });
  assert.equal(pass.status, 0, pass.stdout + pass.stderr);
  assert.match(pass.stdout, /pass {2}ref-25 \(terrarium-decode\)/);
  assert.deepEqual(
    readPart(report).cases.map((c) => [c.name, c.result]),
    [['ref-25', 'passed']],
  );
  const wrong = spawnSync('pnpm', ['--dir', web, 'test:cases', '--case', 'ref-0'], {
    encoding: 'utf8',
    cwd: REPOSITORY,
  });
  assert.notEqual(wrong.status, 0, wrong.stdout + wrong.stderr);
  assert.match(wrong.stdout + wrong.stderr, /no case of the web is named ref-0/);
});

test('the command runs the cases of a kind, then the failed ones of the last part', () => {
  const report = path.join(TMP, 'kinds', 'cases.json');
  const kinds = command('--kind', 'terrarium-decode', '--kind', 'day-steps', '--report', report, '--workers', '2');
  // day-steps has no file with this package: its three cases fail as of an unknown kind
  const first = readPart(report);
  assert.deepEqual(
    first.cases.map((c) => c.name),
    ['ref-22-fall-back', 'ref-22-spring-forward', 'ref-22-winter', 'ref-25'],
  );
  const failed = first.cases.filter((c) => c.result === 'failed').map((c) => c.name);
  assert.equal(kinds.status, failed.length === 0 ? 0 : 1, kinds.out);
  assert.equal(first.cases.find((c) => c.name === 'ref-25')!.result, 'passed');
  for (const c of first.cases.filter((x) => x.result === 'failed')) {
    assert.ok(c.message !== undefined || (c.values?.length ?? 0) > 0, `${c.name} says why it failed`);
  }
  for (const s of first.scenarios) assert.equal(s.failedStep === undefined, s.result === 'passed');
  const again = command('--failed', '--report', report);
  assert.equal(again.status, failed.length === 0 ? 0 : 1, again.out);
  assert.deepEqual(
    readPart(report).cases.map((c) => c.name),
    failed,
  );
  assert.match(again.out, new RegExp(`cases: running ${failed.length} of [0-9]+ `));
});

test('the command refuses what it cannot run, with exit code 2', () => {
  const report = path.join(TMP, 'none', 'cases.json');
  for (const [args, why] of [
    [['--case', 'ref-0'], /no case of the web is named ref-0/],
    [['--kind', 'moon-position'], /no case has the kind moon-position/],
    [['--failed', '--report', report], /there is no last part/],
    [['--skip', 'ref-65'], /unknown option --skip/],
    [['--workers', '0'], /--workers takes a whole number from 1/],
  ] as const) {
    const run = command(...args);
    assert.equal(run.status, 2, run.out);
    assert.match(run.out, why);
    assert.match(run.out, /usage: pnpm --dir web test:cases/);
  }
});

test('--weights writes the measured durations of the cases whose kind ran, by name', () => {
  const report = path.join(TMP, 'weights', 'cases.json');
  const weights = path.join(TMP, 'weights', 'weights.json');
  mkdirSync(path.dirname(weights), { recursive: true });
  writeFileSync(weights, '{\n  "ref-99": 12,\n  "ref-1": 7\n}\n');
  const script = `import { runCases } from ${JSON.stringify(RUN)};
const s = await runCases({ cases: ['ref-25', 'ref-1'], weights: true, reportFile: ${JSON.stringify(report)}, weightsFile: ${JSON.stringify(weights)}, log: () => {} });
process.exitCode = s.code;`;
  const run = spawnSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8', cwd: REPOSITORY });
  const written = JSON.parse(readFileSync(weights, 'utf8')) as Record<string, number>;
  assert.deepEqual(Object.keys(written), [...Object.keys(written)].sort());
  assert.equal(written['ref-99'], 12);
  assert.ok(Number.isInteger(written['ref-25']) && written['ref-25']! >= 1, run.stdout + run.stderr);
  // ref-1's kind has no file with this package: its weight stays as it was until its kind runs
  if (
    readPart(report)
      .cases.find((c) => c.name === 'ref-1')!
      .message?.startsWith('unknown kind')
  )
    assert.equal(written['ref-1'], 7);
  assert.equal(readFileSync(weights, 'utf8').endsWith('}\n'), true);
});
