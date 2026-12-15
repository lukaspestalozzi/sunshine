import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  FAILED_STEP,
  plain,
  type ResultLike,
  reportPart,
  scenarioEntry,
  stepTitle,
  type TestLike,
} from './reporter.ts';

const STEPS = ['the app is launched', '`#altitude` shows `Altitude 568 m`', 'the state badge is sun'];
const result = (status: string, more: Partial<ResultLike> = {}): ResultLike => ({
  status,
  duration: 812.4,
  errors: [],
  attachments: [],
  steps: [],
  ...more,
});
const scenario = (results: ResultLike[], more: Partial<TestLike> = {}): TestLike => ({
  capability: 'selected-location',
  name: 'The altitude is shown in whole metres',
  expectedStatus: 'passed',
  annotations: [],
  results,
  ...more,
});
const entry = (test: TestLike) => scenarioEntry(test, STEPS, '/repo/web');
const handed = (index: number, message: string) => ({
  name: FAILED_STEP,
  body: Buffer.from(JSON.stringify({ index, text: STEPS[index - 1], message })),
});

test('a scenario that ran once and passed is passed', () => {
  assert.deepEqual(entry(scenario([result('passed')])), {
    capability: 'selected-location',
    name: 'The altitude is shown in whole metres',
    result: 'passed',
    durationMs: 812,
  });
});

test('a failed scenario names the step that the runner handed over, and its artifacts', () => {
  const failed = result('failed', {
    errors: [{ message: 'found `Altitude 567 m`' }],
    attachments: [
      handed(2, '\u001b[31mfound `Altitude 567 m`\u001b[39m'),
      { name: 'trace', path: '/repo/web/test-results/a/trace.zip' },
      { name: 'screenshot', path: '/repo/web/test-results/a/test-failed-1.png' },
    ],
  });
  assert.deepEqual(entry(scenario([failed])), {
    capability: 'selected-location',
    name: 'The altitude is shown in whole metres',
    result: 'failed',
    durationMs: 812,
    failedStep: { index: 2, text: '`#altitude` shows `Altitude 568 m`', message: 'found `Altitude 567 m`' },
    artifacts: ['test-results/a/trace.zip', 'test-results/a/test-failed-1.png'],
  });
});

test('a failure that the runner could not hand over names the step that Playwright saw fail', () => {
  const failed = result('failed', {
    errors: [{ message: 'page.goto: net::ERR_FAILED' }],
    steps: [
      { title: 'Before Hooks', category: 'hook' },
      { title: stepTitle(1, 'Given', STEPS[0] as string), category: 'test.step' },
      {
        title: stepTitle(2, 'Then', STEPS[1] as string),
        category: 'test.step',
        error: { message: 'the page crashed' },
      },
    ],
  });
  assert.deepEqual(entry(scenario([failed])).failedStep, { index: 2, text: STEPS[1], message: 'the page crashed' });
});

test('a scenario that Playwright ended at its limit is failed at the step it had reached', () => {
  const late = result('timedOut', {
    errors: [{ message: 'Test timeout of 60000ms exceeded.' }],
    steps: [
      { title: stepTitle(1, 'Given', STEPS[0] as string), category: 'test.step' },
      { title: stepTitle(2, 'Then', STEPS[1] as string), category: 'test.step' },
    ],
  });
  const written = entry(scenario([late]));
  assert.equal(written.result, 'failed');
  assert.equal(written.failedStep?.index, 2);
  assert.match(written.failedStep?.message ?? '', /did not end within its real-time limit \(5\.5\): Test timeout/);
  // The runner's own word, from its `afterEach`, counts first.
  const named = entry(scenario([{ ...late, attachments: [handed(3, 'the step did not end')] }]));
  assert.deepEqual(named.failedStep, { index: 3, text: STEPS[2], message: 'the step did not end' });
});

test('a browser that is not installed fails the scenario at its first step, in these words', () => {
  const missing = result('failed', {
    errors: [
      {
        message:
          "Error: browserType.launch: Executable doesn't exist at /opt/pw-browsers/firefox-1/firefox\nrun the install",
      },
    ],
  });
  assert.deepEqual(entry(scenario([missing])).failedStep, {
    index: 1,
    text: 'the app is launched',
    message:
      "browser not installed: Error: browserType.launch: Executable doesn't exist at /opt/pw-browsers/firefox-1/firefox",
  });
});

test('nothing but a scenario that ran once and passed is written as passed', () => {
  const resultOf = (test: TestLike): string => entry(test).result;
  assert.equal(resultOf(scenario([])), 'skipped');
  assert.equal(resultOf(scenario([result('skipped')])), 'skipped');
  assert.equal(resultOf(scenario([result('interrupted')])), 'skipped');
  assert.equal(resultOf(scenario([result('timedOut')])), 'failed');
  assert.equal(resultOf(scenario([result('failed'), result('passed')])), 'retried');
  assert.equal(resultOf(scenario([result('passed'), result('passed')])), 'retried');
  assert.equal(resultOf(scenario([result('passed')], { expectedStatus: 'failed' })), 'expected-to-fail');
  assert.equal(resultOf(scenario([result('failed')], { expectedStatus: 'failed' })), 'expected-to-fail');
  assert.equal(resultOf(scenario([result('passed')], { annotations: [{ type: 'fail' }] })), 'expected-to-fail');
  assert.equal(
    resultOf(scenario([result('skipped')], { expectedStatus: 'skipped', annotations: [{ type: 'fixme' }] })),
    'pending',
  );
  assert.equal(
    resultOf(scenario([result('skipped')], { expectedStatus: 'skipped', annotations: [{ type: 'skip' }] })),
    'skipped',
  );
  assert.equal(resultOf(scenario([result('passed')], { expectedStatus: 'skipped' })), 'skipped');
  // An outcome that the writer does not know stays Playwright's word, which the report's reader refuses.
  assert.equal(resultOf(scenario([result('flaky')])), 'flaky');
  for (const test of [scenario([]), scenario([result('skipped')]), scenario([result('failed'), result('passed')])]) {
    assert.equal(entry(test).failedStep, undefined);
  }
});

test('a part names itself and holds its scenarios sorted by capability and name', () => {
  const entries = [
    entry(scenario([result('passed')], { capability: 'time', name: 'B' })),
    entry(scenario([result('passed')], { capability: 'map-screen', name: 'Z' })),
    entry(scenario([result('passed')], { capability: 'time', name: 'A' })),
  ];
  const part = reportPart('shard-2', 'c'.repeat(40), entries);
  assert.deepEqual(part.parts, ['shard-2']);
  assert.deepEqual(
    part.scenarios.map((s) => `${s.capability}/${s.name}`),
    ['map-screen/Z', 'time/A', 'time/B'],
  );
  assert.deepEqual(
    { format: part.format, platform: part.platform, cases: part.cases },
    { format: 1, platform: 'web', cases: [] },
  );
});

test('a message loses the colours of a terminal and has a bounded length', () => {
  assert.equal(plain('\u001b[2mexpected\u001b[22m \u001b[32m1\u001b[39m\n'), 'expected 1');
  assert.equal(plain(undefined), '');
  assert.ok(plain('x'.repeat(10_000)).length < 4100);
});
