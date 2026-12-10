/**
 * The test report of a run (TEST-7), in the platform-neutral format of `tools/report-format.md`.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { CaseResult } from './run-case';

export type EntryStatus = 'passed' | 'failed' | 'skipped' | 'pending' | 'expected-failure';

export interface ReportEntry {
  readonly kind: 'case' | 'scenario';
  readonly id: string;
  readonly status: EntryStatus;
  readonly details: unknown;
}

export interface Report {
  readonly platform: 'android' | 'ios' | 'web';
  readonly suite: string;
  readonly entries: readonly ReportEntry[];
}

/** A case's entry: its source folder always; for a failure, the errors and the failing fields. */
export function caseEntry(r: CaseResult): ReportEntry {
  const details =
    r.status === 'passed'
      ? { source: r.source }
      : {
          source: r.source,
          errors: r.errors,
          fields: r.fields
            .filter((f) => !f.passed)
            .map((f) => ({
              field: f.field,
              expected: f.expected,
              computed: f.computed ?? null,
              tolerance: f.tolerance,
              ...(f.message === undefined ? {} : { message: f.message }),
            })),
        };
  return { kind: 'case', id: r.id, status: r.status, details };
}

export function writeReport(path: string, report: Report): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(report, null, 2)}\n`);
}
