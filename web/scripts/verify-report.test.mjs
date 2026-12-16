import assert from 'node:assert/strict';
import { test } from 'node:test';
import { verdict } from './verify-report.mjs';

const scenarios = [
  { capability: 'platform-web', name: 'The website works in Firefox', tags: ['@web', '@SITE-1', '@browser-firefox'] },
  { capability: 'platform-web', name: 'The website works in WebKit', tags: ['@web', '@SITE-1', '@browser-webkit'] },
  { capability: 'platform-web', name: 'The website works in Chromium', tags: ['@web', '@SITE-1', '@browser-chromium'] },
  { capability: 'time', name: 'A tap', tags: ['@web', '@CLOCK-1'] },
];
const passed = (s) => ({ capability: s.capability, name: s.name, result: 'passed', durationMs: 5 });
const failed = (s, message) => ({
  ...passed(s),
  result: 'failed',
  failedStep: { index: 1, text: 'the browser is `Firefox`', message },
});
const notInstalled = (s) =>
  failed(s, "browser not installed: Error: browserType.launch: Executable doesn't exist at /opt/x");
const report = (...entries) => ({ scenarios: entries, cases: [{ name: 'ref-1', result: 'passed' }] });
const [firefox, webkit, chromium, tap] = scenarios;
const local = (code, r, missing = ['firefox', 'webkit']) => verdict({ code, report: r, scenarios, missing, ci: false });

test('a complete and green report passes', () => {
  assert.deepEqual(local(0, report(passed(firefox), passed(webkit), passed(chromium), passed(tap))), {
    exit: 0,
    notes: [],
  });
});

test('outside CI the scenarios of a missing engine may fail, and are named', () => {
  const both = local(3, report(notInstalled(firefox), notInstalled(webkit), passed(chromium), passed(tap)));
  assert.equal(both.exit, 0);
  assert.deepEqual(both.notes, [
    'platform-web: The website works in Firefox (firefox)',
    'platform-web: The website works in WebKit (webkit)',
  ]);
  const one = local(3, report(notInstalled(firefox), passed(webkit), passed(chromium), passed(tap)), ['firefox']);
  assert.deepEqual(one, { exit: 0, notes: ['platform-web: The website works in Firefox (firefox)'] });
});

test('in CI nothing is tolerated', () => {
  const r = report(notInstalled(firefox), notInstalled(webkit), passed(chromium), passed(tap));
  assert.deepEqual(verdict({ code: 3, report: r, scenarios, missing: ['firefox', 'webkit'], ci: true }), {
    exit: 3,
    notes: [],
  });
});

test('any other failure is passed on', () => {
  const others = [
    // another scenario failed as well
    report(notInstalled(firefox), notInstalled(webkit), passed(chromium), failed(tap, 'found `x`')),
    // a scenario of an engine failed for another reason
    report(failed(firefox, 'found `Altitude 499 m`'), notInstalled(webkit), passed(chromium), passed(tap)),
    // a scenario without a missing engine says that its browser is not installed
    report(passed(firefox), passed(webkit), notInstalled(chromium), passed(tap)),
    report(passed(firefox), passed(webkit), passed(chromium), notInstalled(tap)),
  ];
  for (const r of others) assert.deepEqual(local(3, r), { exit: 3, notes: [] });
  // The engine is installed here, so its scenario has no reason to fail.
  const installed = report(notInstalled(firefox), passed(webkit), passed(chromium), passed(tap));
  assert.deepEqual(local(3, installed, ['webkit']), { exit: 3, notes: [] });
  assert.deepEqual(local(3, installed, []), { exit: 3, notes: [] });
  // A failed case.
  const withCase = {
    ...report(notInstalled(firefox), notInstalled(webkit)),
    cases: [{ name: 'ref-1', result: 'failed' }],
  };
  assert.deepEqual(local(3, withCase), { exit: 3, notes: [] });
});

test('an incomplete report, and a check that could not run, are passed on', () => {
  const r = report(notInstalled(firefox), notInstalled(webkit), passed(chromium), passed(tap));
  assert.deepEqual(local(1, r), { exit: 1, notes: [] });
  assert.deepEqual(local(2, null), { exit: 2, notes: [] });
  assert.deepEqual(local(3, null), { exit: 3, notes: [] });
});
