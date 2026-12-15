import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { expectedEntries } from '../../tools/checks/lib/expected.mjs';
import { mergeReports, readReport, reportText, validateReport } from '../../tools/checks/lib/report.mjs';
import { checkReport, EXIT, exitCode } from '../../tools/checks/report-check.mjs';
import { reportPart, scenarioEntry } from '../tests/harness/reporter.ts';
import { notPassed, parseArgs, probeFaults, selection, stepIndex, UsageError } from './scenarios.mjs';
import { dealShards, scenarioId, shardable } from './shards.mjs';

const REPOSITORY = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const COMMIT = 'a'.repeat(40);

const scenario = (capability, name, ...tags) => ({ capability, name, tags: ['@web', ...tags] });
const SUITE = [
  scenario('map-screen', 'A double tap zooms in', '@VIEW-6'),
  scenario('map-screen', 'A pinch zooms', '@VIEW-6'),
  scenario('time', 'A double tap zooms in', '@CLOCK-1'),
  scenario('platform-web', 'The website works in Firefox', '@SITE-1', '@browser-firefox'),
  scenario('performance', 'The overlay is fast', '@BUDGET-2', '@timing'),
  scenario('terrain', 'A case runs', '@TERR-5', '@case'),
];
const options = (...argv) => parseArgs(argv);

// --- the arguments ---

test('the arguments of DX-2 are read', () => {
  assert.equal(options('--name', 'A pinch zooms').name, 'A pinch zooms');
  assert.equal(options('--rule', 'VIEW-11').rule, 'VIEW-11');
  assert.equal(options('--capability', 'map-screen').capability, 'map-screen');
  assert.equal(options('--failed').failed, true);
  assert.deepEqual(options('--shard', '2/6').shard, { n: 2, m: 6 });
  assert.deepEqual(options('--case', '--name', 'ref-1').caseRun, ['--name', 'ref-1']);
  assert.deepEqual(options('--workers', '3', '--', '--headed').passOn, ['--headed']);
  assert.equal(options('--workers', '3').workers, '3');
  const selftest = options('--selftest', '--feature', 'base');
  assert.equal(selftest.selftest, true);
  assert.equal(selftest.feature, 'base');
  assert.equal(options('--selftest', '--complete').complete, true);
});

test('arguments that do not go together are refused', () => {
  for (const argv of [
    ['--nonsense'],
    ['--name'],
    ['--name', '--failed'],
    ['--name', 'x', '--rule', 'VIEW-1'],
    ['--failed', '--capability', 'time'],
    ['--shard', '7/6'],
    ['--shard', '1/6', '--name', 'x'],
    ['--selftest', '--name', 'x'],
    ['--selftest', '--shard', '1/6'],
    ['--feature', 'base'],
    ['--complete'],
    ['--selftest', '--complete', '--feature', 'base'],
    ['--workers', '0'],
  ]) {
    assert.throws(() => parseArgs(argv), UsageError, argv.join(' '));
  }
});

// --- what a run holds ---

test('the whole suite is the part shard-1 and names no scenario', () => {
  assert.deepEqual(selection(SUITE, options(), new Map()), { part: 'shard-1', select: null });
});

test('a shard holds its scenarios, and the shards together every scenario of the suite once', () => {
  const parts = [1, 2, 3].map((n) => selection(SUITE, options('--shard', `${n}/3`), new Map()));
  assert.deepEqual(
    parts.map((p) => p.part),
    ['shard-1', 'shard-2', 'shard-3'],
  );
  const held = parts.flatMap((p) => p.select).sort();
  assert.deepEqual(held, shardable(SUITE).map(scenarioId).sort());
  assert.ok(parts[0].select.includes(scenarioId(SUITE[3])), 'the scenario of another engine is in shard 1');
});

test('a targeted run holds the scenarios of a name, a rule, a capability, or those not passed', () => {
  const ids = (...indexes) => indexes.map((i) => scenarioId(SUITE[i]));
  assert.deepEqual(selection(SUITE, options('--name', 'A double tap zooms in'), new Map()), {
    part: 'targeted',
    select: ids(0, 2),
  });
  assert.deepEqual(selection(SUITE, options('--rule', 'VIEW-6'), new Map()).select, ids(0, 1));
  assert.deepEqual(selection(SUITE, options('--capability', 'time'), new Map()).select, ids(2));
  // A timing scenario can be named; a case scenario is the case runner's.
  assert.deepEqual(selection(SUITE, options('--rule', 'BUDGET-2'), new Map()).select, ids(4));
  assert.throws(
    () => selection(SUITE, options('--name', 'A case runs'), new Map()),
    /a case scenario runs with --case/,
  );
  assert.throws(
    () => selection(SUITE, options('--name', 'a double tap zooms in'), new Map()),
    UsageError,
    'the name is exact',
  );
  assert.deepEqual(selection(SUITE, options('--failed'), new Map(), ids(1, 2)).select, ids(1, 2));
  assert.throws(() => selection(SUITE, options('--failed'), new Map(), []), UsageError);
});

test('--failed takes the last word of the parts on each scenario', () => {
  const entry = (s, result) => ({ capability: s.capability, name: s.name, result });
  const older = { scenarios: [entry(SUITE[0], 'failed'), entry(SUITE[1], 'failed'), entry(SUITE[2], 'passed')] };
  const newer = { scenarios: [entry(SUITE[0], 'passed'), entry(SUITE[3], 'skipped')] };
  assert.deepEqual(notPassed([older, newer]).sort(), [scenarioId(SUITE[1]), scenarioId(SUITE[3])].sort());
  assert.deepEqual(notPassed([]), []);
});

test('the list of the step files imports every step file by its name', () => {
  const text = stepIndex(['network.ts', 'base.ts', 'base.test.ts', 'types.d.ts', 'README.md']);
  assert.deepEqual(
    text.split('\n').filter((line) => line.startsWith('import')),
    ["import '../steps/base.ts';", "import '../steps/network.ts';"],
  );
});

// --- the probe of the self-test ---

test('the probe finds a part that does not name the failing step', () => {
  const features = [
    {
      name: 'base',
      scenarios: [
        {
          name: 'probe',
          tags: ['@web', '@report-probe', '@fails-at-2'],
          steps: [{ text: 'the app is launched' }, { text: '`#a` shows `b`' }],
        },
        { name: 'no probe', tags: ['@web'], steps: [{ text: 'the app is launched' }] },
      ],
    },
  ];
  const part = (entry) => ({ scenarios: [{ capability: 'base', name: 'probe', ...entry }] });
  const failed = { index: 2, text: '`#a` shows `b`', message: 'found `c`' };
  assert.deepEqual(probeFaults(features, part({ result: 'failed', failedStep: failed })), []);
  assert.match(probeFaults(features, null)[0], /does not hold the scenario/);
  assert.match(probeFaults(features, part({ result: 'passed' }))[0], /as passed, not as failed/);
  assert.match(
    probeFaults(features, part({ result: 'failed', failedStep: { ...failed, index: 1 } }))[0],
    /names step 1/,
  );
  assert.match(
    probeFaults(features, part({ result: 'failed', failedStep: { ...failed, text: 'the app is launched' } }))[0],
    /not step 2/,
  );
  assert.match(
    probeFaults(features, part({ result: 'failed', failedStep: { ...failed, message: '' } }))[0],
    /no message/,
  );
  const untagged = [{ name: 'base', scenarios: [{ name: 'probe', tags: ['@report-probe'], steps: [{ text: 'x' }] }] }];
  assert.match(probeFaults(untagged, part({ result: 'failed', failedStep: failed }))[0], /@fails-at-<n>/);
});

// --- the parts against docs/test-report.md and the report check ---

const expected = expectedEntries(REPOSITORY, 'web');
const asScenario = (s) => ({
  capability: s.capability,
  name: s.name,
  tags: s.generatedTags,
  steps: s.steps.map((step) => step.text),
});
const all = expected.scenarios.map(asScenario);
const passed = { status: 'passed', duration: 1200, errors: [], attachments: [], steps: [] };
const failedAt = (index, text) => ({
  status: 'failed',
  duration: 900,
  errors: [{ message: 'found `Altitude 567 m`' }],
  attachments: [
    { name: 'failed-step', body: Buffer.from(JSON.stringify({ index, text, message: 'found `Altitude 567 m`' })) },
  ],
  steps: [],
});
const entryOf = (s, result = passed) =>
  scenarioEntry(
    { capability: s.capability, name: s.name, expectedStatus: 'passed', annotations: [], results: [result] },
    s.steps,
    '/web',
  );

/** The parts of a run of everything: six shards and the timing part of this package's writer, and a part of
 *  the cases as the case runner writes one. `result` gives the Playwright result of a scenario. */
function partsOfRun(result = () => passed) {
  const shards = dealShards(shardable(all), new Map(), 6);
  const parts = shards.map((shard, i) =>
    reportPart(
      `shard-${i + 1}`,
      COMMIT,
      shard.map((s) => entryOf(s, result(s))),
    ),
  );
  const timing = all.filter((s) => s.tags.includes('@timing'));
  parts.push(
    reportPart(
      'timing',
      COMMIT,
      timing.map((s) => entryOf(s, result(s))),
    ),
  );
  parts.push({
    format: 1,
    platform: 'web',
    commit: COMMIT,
    parts: ['cases'],
    scenarios: all
      .filter((s) => s.tags.includes('@case'))
      .map((s) => ({ capability: s.capability, name: s.name, result: 'passed', durationMs: 3 })),
    cases: expected.cases.map((name) => ({ name, result: 'passed', durationMs: 3 })),
  });
  return parts;
}

const merged = (parts) => mergeReports(parts.map((report) => ({ file: `${report.parts[0]}.json`, report })));
const verdict = (report) => exitCode(checkReport({ report, platform: 'web', expected, commit: COMMIT }));

test('the specs hold scenarios of each kind that the parts are made of', () => {
  assert.ok(shardable(all).length > 500);
  assert.ok(all.some((s) => s.tags.includes('@timing')));
  assert.ok(all.some((s) => s.tags.includes('@case')));
  assert.ok(all.some((s) => s.tags.includes('@browser-firefox')));
});

test('a part of the reporter is a report in the format of docs/test-report.md', () => {
  for (const part of partsOfRun((s) => (s.name.length % 5 === 0 ? failedAt(1, s.steps[0]) : passed))) {
    assert.deepEqual(validateReport(part), [], part.parts[0]);
    assert.deepEqual(readReport(reportText(part)).problems, []);
  }
});

test('the report check accepts the merged parts of a run whose tests all ran and passed', () => {
  const { report, problems } = merged(partsOfRun());
  assert.deepEqual(problems, []);
  assert.equal(report.scenarios.length, expected.scenarios.length);
  assert.equal(verdict(report), EXIT.complete);
});

test('a failed scenario leaves the merged report complete and red, with its failing step', () => {
  const victim = shardable(all)[10];
  const { report } = merged(
    partsOfRun((s) => (s === victim ? failedAt(victim.steps.length, victim.steps.at(-1)) : passed)),
  );
  assert.equal(verdict(report), EXIT.red);
  const entry = report.scenarios.find((s) => s.capability === victim.capability && s.name === victim.name);
  assert.deepEqual(entry.failedStep, {
    index: victim.steps.length,
    text: victim.steps.at(-1),
    message: 'found `Altitude 567 m`',
  });
});

test('a shard that wrote no part, and a scenario that did not run as written, leave the report incomplete', () => {
  const parts = partsOfRun();
  assert.equal(verdict(merged(parts.filter((p) => p.parts[0] !== 'shard-4')).report), EXIT.incomplete);
  const victim = shardable(all)[10];
  for (const status of ['skipped', 'interrupted']) {
    const result = { ...passed, status };
    assert.equal(verdict(merged(partsOfRun((s) => (s === victim ? result : passed))).report), EXIT.incomplete, status);
  }
  // A failing step that the scenario does not have at that position.
  const wrong = merged(partsOfRun((s) => (s === victim ? failedAt(1, 'another step') : passed))).report;
  assert.equal(verdict(wrong), EXIT.incomplete);
});
