/**
 * The Playwright reporter of the web scenarios (TEST-7): one entry per scenario that this run
 * collected, in the format of tools/report-format.md, id `<capability>/<scenario name>`. Trust-
 * critical (PROJ-3): only a test that ran once, as written, and passed is `passed`.
 *
 *  - passed: the test's only result passed and it was expected to pass;
 *  - failed: it failed, timed out or was interrupted; or it passed only on a retry (a failure that
 *    came and went is reported, never hidden: 9.6);
 *  - skipped: Playwright skipped it (test.skip, a skip or fixme annotation, a skip tag), or it
 *    never ran (the run stopped before it: max failures, a crash, an interruption);
 *  - expected-failure: it was marked to fail (test.fail, the @fail tag).
 * The report check fails on every status but passed and failed, and on every scenario without an
 * entry, so a scenario that was not collected at all is caught there (TEST-7).
 *
 * Each run writes its part to test-results/scenarios/<projects>-<shard>.json with its run id
 * (SUNSHINE_RUN_ID, or a fresh one) and then merges the parts of its run id into
 * test-results/scenarios-report.json (merge-reports.mjs).
 */
import { randomUUID } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { FullConfig, FullResult, Reporter, Suite, TestCase, TestResult } from '@playwright/test/reporter';
import { mergeParts, PARTS_DIR } from './merge-reports.mjs';

type Status = 'passed' | 'failed' | 'skipped' | 'pending' | 'expected-failure';
interface Entry {
  kind: 'scenario';
  id: string;
  status: Status;
  details: Record<string, unknown> | null;
}

const stripAnsi = (s: string): string => s.replace(/\u001b\[[0-9;]*m/g, '');

/** The scenario id: the feature's title (the capability) and the test's title (the scenario's name). */
export function scenarioId(test: TestCase): string {
  // titlePath: ['', project, file, feature, (rule,) scenario]; the feature is the file's outermost describe.
  const path = test.titlePath();
  const feature = path[3];
  if (!feature) throw new Error(`the test "${test.title}" lies in no feature`);
  return `${feature}/${test.title}`;
}

/** The entry of one test from its results, as the header of this file says. */
export function entryOf(test: TestCase, project: string, rootDir: string): Entry {
  const id = scenarioId(test);
  const where = { project, file: relative(rootDir, test.location.file) };
  const annotations = test.annotations.map((a) => a.type);
  const results = test.results;
  const last: TestResult | undefined = results[results.length - 1];
  if (test.expectedStatus === 'failed' || annotations.includes('fail')) {
    return { kind: 'scenario', id, status: 'expected-failure', details: { ...where, reason: 'marked to fail' } };
  }
  if (annotations.includes('skip') || annotations.includes('fixme') || test.expectedStatus === 'skipped') {
    return {
      kind: 'scenario',
      id,
      status: 'skipped',
      details: { ...where, reason: `annotated ${annotations.join(', ')}` },
    };
  }
  if (!last) return { kind: 'scenario', id, status: 'skipped', details: { ...where, reason: 'did not run' } };
  if (last.status === 'skipped')
    return { kind: 'scenario', id, status: 'skipped', details: { ...where, reason: 'skipped while running' } };
  if (last.status === 'passed') {
    if (results.length === 1) return { kind: 'scenario', id, status: 'passed', details: where };
    return {
      kind: 'scenario',
      id,
      status: 'failed',
      details: {
        ...where,
        reason: `passed only at attempt ${results.length}: a failure that came and went`,
        errors: errorsOf(results),
      },
    };
  }
  return {
    kind: 'scenario',
    id,
    status: 'failed',
    details: { ...where, reason: last.status, errors: errorsOf([last]) },
  };
}

function errorsOf(results: TestResult[]): string[] {
  return results.flatMap((r) => r.errors.map((e) => stripAnsi(e.message ?? e.value ?? 'error').slice(0, 2000)));
}

export default class ScenarioReporter implements Reporter {
  private suite: Suite | undefined;
  private config: FullConfig | undefined;
  private readonly ran: TestCase[] = [];
  private readonly runId = process.env['SUNSHINE_RUN_ID'] ?? randomUUID();
  private partFile = '';

  printsToStdio(): boolean {
    return false;
  }

  onBegin(config: FullConfig, suite: Suite): void {
    // A listing (`playwright test --list`) runs no scenario: it writes no report and removes none.
    if (process.argv.includes('--list')) return;
    this.config = config;
    this.suite = suite;
    const projects = [...new Set(suite.allTests().map((t) => t.parent.project()?.name ?? 'none'))].sort();
    const shard = config.shard ? `shard-${config.shard.current}-of-${config.shard.total}` : 'all';
    this.partFile = join(PARTS_DIR, `${projects.join('+') || 'none'}-${shard}.json`);
    // This run's part replaces the one an earlier run of the same projects and shard left; it is
    // removed now, so that a run that dies before its end leaves no part of its own.
    rmSync(this.partFile, { force: true });
  }

  onTestEnd(test: TestCase): void {
    if (!this.ran.includes(test)) this.ran.push(test);
  }

  onEnd(_result: FullResult): void {
    if (!this.suite || !this.config) return;
    const all = this.suite.allTests();
    // In the order run; tests that never ran come last and are skipped.
    const order = [...this.ran, ...all.filter((t) => !this.ran.includes(t))];
    const rootDir = this.config.rootDir;
    const entries = order.map((t) => entryOf(t, t.parent.project()?.name ?? 'none', rootDir));
    const projects = [...new Set(all.map((t) => t.parent.project()?.name ?? 'none'))].sort();
    mkdirSync(PARTS_DIR, { recursive: true });
    writeFileSync(
      this.partFile,
      `${JSON.stringify(
        {
          runId: this.runId,
          projects,
          shard: this.config.shard ? `${this.config.shard.current}/${this.config.shard.total}` : 'all',
          writtenAt: new Date().toISOString(),
          entries,
        },
        null,
        2,
      )}\n`,
    );
    const merged = mergeParts({ runId: this.runId });
    console.log(
      `scenario report: ${entries.length} entries; run ${merged.runId}: ${merged.parts.join('; ')} -> ${merged.out}`,
    );
  }
}
