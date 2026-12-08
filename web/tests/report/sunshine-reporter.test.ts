// The report writer (TEST-7) reports every test that ran, so that the report check can find a
// duplicate, and a retry of one test only once, with its final result.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FullResult, TestCase, TestResult } from '@playwright/test/reporter';
import { afterEach, describe, expect, it } from 'vitest';
import SunshineReporter from './sunshine-reporter';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const scenario = (id: string, feature: string, name: string) =>
  ({
    id,
    title: name,
    titlePath: () => ['', 'scenarios', 'x.feature.spec.js', feature, name],
    location: { file: '/w/.features-gen/x.feature.spec.js', line: 1, column: 1 },
    expectedStatus: 'passed',
    annotations: [],
  }) as unknown as TestCase;
const result = (status: TestResult['status']) => ({ status, errors: [] }) as unknown as TestResult;

function run(events: [TestCase, TestResult][]): { kind: string; id: string; status: string }[] {
  const dir = mkdtempSync(join(tmpdir(), 'sunshine-reporter-'));
  dirs.push(dir);
  const out = join(dir, 'report.json');
  const r = new SunshineReporter({ outputFile: out });
  for (const [t, res] of events) r.onTestEnd(t, res);
  r.onEnd({ status: 'passed' } as FullResult);
  return JSON.parse(readFileSync(out, 'utf8')).entries;
}

describe('the report writer', () => {
  it('reports two tests with the same feature and scenario name as two entries', () => {
    const entries = run([
      [scenario('a', 'domain', 'Twice'), result('passed')],
      [scenario('b', 'domain', 'Twice'), result('passed')],
    ]);
    expect(entries.filter((e) => e.id === 'domain: Twice')).toHaveLength(2);
  });

  it('reports a retried test once, with its final result', () => {
    const t = scenario('a', 'domain', 'Retried');
    const entries = run([
      [t, result('failed')],
      [t, result('passed')],
    ]);
    expect(entries).toEqual([{ kind: 'scenario', id: 'domain: Retried', status: 'passed' }]);
  });
});
