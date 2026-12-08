// Writes the website's test report (TEST-7): every case and every scenario that ran, with its
// result, as test-results/report.json in the form scripts/check-report.mjs reads. A case test is
// titled "case <name>"; a scenario test belongs to a feature file of openspec/features/ and is
// identified as "<feature name>: <scenario name>". Retries count by their final result; a test that
// Playwright skipped, or that was marked as expected to fail, is reported as such and fails the
// report check. Trust-critical (PROJ-3).

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { FullResult, Reporter, TestCase, TestResult } from '@playwright/test/reporter';

interface Entry {
  kind: 'case' | 'scenario';
  id: string;
  status: string;
  message?: string;
}

export default class SunshineReporter implements Reporter {
  // Keyed by Playwright's test id, not by the reported id: a retry of a test replaces its result,
  // while two tests with the same reported id stay two entries, so that the report check finds the
  // duplicate.
  private entries = new Map<string, Entry>();
  private out: string;

  constructor(options: { outputFile?: string } = {}) {
    this.out = options.outputFile ?? join(process.cwd(), 'test-results/report.json');
  }

  private identify(test: TestCase): { kind: 'case' | 'scenario'; id: string } | null {
    const caseMatch = /^case (\S+)$/.exec(test.title);
    if (caseMatch) return { kind: 'case', id: caseMatch[1] };
    // playwright-bdd: the describe block is the feature's name, the test the scenario's name.
    const path = test.titlePath().filter(Boolean);
    if (path.length >= 2 && /\.feature\.spec\.js$/.test(test.location.file)) {
      return { kind: 'scenario', id: `${path[path.length - 2]}: ${path[path.length - 1]}` };
    }
    return null;
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    const ident = this.identify(test);
    if (!ident) return;
    let status: string;
    if (test.expectedStatus === 'failed') status = 'expected-to-fail';
    else if (result.status === 'skipped') status = test.annotations.some((a) => a.type === 'fixme') ? 'pending' : 'skipped';
    else if (result.status === 'passed') status = 'passed';
    else status = 'failed';
    const message = result.errors.map((e) => e.message ?? '').join('\n').slice(0, 4000) || undefined;
    this.entries.set(test.id, { ...ident, status, message });
  }

  onEnd(_result: FullResult): void {
    mkdirSync(dirname(this.out), { recursive: true });
    const entries = [...this.entries.values()].sort((a, b) => (a.kind + a.id).localeCompare(b.kind + b.id));
    writeFileSync(this.out, JSON.stringify({ platform: 'web', entries }, null, 1) + '\n');
  }
}
