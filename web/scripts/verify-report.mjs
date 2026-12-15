#!/usr/bin/env node
// The last step of the website's local check (GEN-9, D7, D9 gap 2): runs the report check on the
// merged test report and passes its exit code on, with one case. Trust-critical (QA-8).
//
//   node web/scripts/verify-report.mjs [--report <file>]     default web/reports/web-test-report.json
//
// The case: Firefox and WebKit are installed in CI only, and the local run never skips their
// scenarios (QA-3): where an engine's executable is missing, they fail with "browser not
// installed". Outside CI (the variable `CI` is not set), a report that is complete and whose only
// failures are exactly these scenarios of a missing engine passes, with a [NOTE] that names them.
// In CI, where the engines are installed, and for every other failure or finding, the report
// check's exit code is passed on unchanged: 0 complete, 3 complete but red, 1 incomplete, 2 the
// check could not run.

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPOSITORY = path.resolve(WEB, '..');

/** The engines that a scenario can name beside Chromium, by their device tag (openspec/STEPS.md 2.7). */
export const OTHER_ENGINES = ['firefox', 'webkit'];

/** What the runner's report writer says of a scenario whose engine is not installed. */
export const NOT_INSTALLED = 'browser not installed';

/**
 * The exit code of the local check and its notes.
 *   code      the report check's exit code
 *   report    the merged report as read, or null
 *   scenarios the website's scenarios as `{ capability, name, tags }`, the device tags included
 *   missing   the engines whose executable is not installed here
 *   ci        whether this is CI
 */
export function verdict({ code, report, scenarios, missing, ci }) {
  const passOn = { exit: code, notes: [] };
  // Only a complete report with failures can be this case; in CI nothing is tolerated.
  if (code !== 3 || ci || report === null || missing.length === 0) return passOn;
  const engineOf = new Map();
  for (const s of scenarios) {
    const engine = OTHER_ENGINES.find((e) => s.tags.includes(`@browser-${e}`));
    if (engine !== undefined) engineOf.set(`${s.capability}\n${s.name}`, engine);
  }
  if ((report.cases ?? []).some((c) => c.result !== 'passed')) return passOn;
  const failed = (report.scenarios ?? []).filter((s) => s.result !== 'passed');
  const notes = [];
  for (const s of failed) {
    const engine = engineOf.get(`${s.capability}\n${s.name}`);
    const message = s.failedStep?.message ?? '';
    if (
      s.result !== 'failed' ||
      engine === undefined ||
      !missing.includes(engine) ||
      !message.startsWith(NOT_INSTALLED)
    )
      return passOn;
    notes.push(`${s.capability}: ${s.name} (${engine})`);
  }
  if (notes.length === 0) return passOn;
  return { exit: 0, notes };
}

async function main(argv) {
  let file = path.join(WEB, 'reports', 'web-test-report.json');
  if (argv.length === 2 && argv[0] === '--report') file = path.resolve(argv[1]);
  else if (argv.length > 0) {
    console.error('usage: node web/scripts/verify-report.mjs [--report <file>]');
    return 2;
  }
  const check = spawnSync(
    process.execPath,
    [path.join(REPOSITORY, 'tools', 'checks', 'report-check.mjs'), '--platform', 'web', '--report', file],
    {
      cwd: REPOSITORY,
      stdio: 'inherit',
    },
  );
  const code = check.status ?? 2;
  if (code !== 3 || process.env.CI) return code;

  const { expectedEntries } = await import('../../tools/checks/lib/expected.mjs');
  const playwright = await import('@playwright/test');
  const missing = OTHER_ENGINES.filter((engine) => {
    try {
      return !existsSync(playwright[engine].executablePath());
    } catch {
      return true;
    }
  });
  let report = null;
  try {
    report = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    // The report check has said so.
  }
  const scenarios = expectedEntries(REPOSITORY, 'web').scenarios.map((s) => ({
    capability: s.capability,
    name: s.name,
    tags: s.generatedTags,
  }));
  const { exit, notes } = verdict({ code, report, scenarios, missing, ci: false });
  if (exit === 0) {
    console.log(
      `[NOTE] web: the only failed tests are the ${notes.length === 1 ? 'scenario' : `${notes.length} scenarios`} of a browser engine that is not installed here ` +
        `(${missing.join(', ')}); CI installs the engines and runs ${notes.length === 1 ? 'it' : 'them'} (D9 gap 2):`,
    );
    for (const note of notes) console.log(`[NOTE]   ${note}`);
  }
  return exit;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
