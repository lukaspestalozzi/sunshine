/**
 * The web case runner (TEST-4, TEST-7): every case of the web platform in `spec/cases/` and
 * `spec/extra-cases/` runs as one test, named by its folder. After the run it writes
 * `web/test-results/cases-report.json` (format: tools/report-format.md).
 *
 * Run with `npm run test:cases` in `web/`.
 */
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, test } from 'vitest';
import { findCaseFolders, runsOn } from './engine/case-file';
import { installNetworkGuard } from './engine/network-guard';
import { caseEntry, writeReport } from './engine/report';
import { describeFailure, noteNetworkAttempt, runCase, strayNetworkAttempts, type CaseResult } from './engine/run-case';
import { readManifest } from './engine/tiles';
import { adapters } from './kinds';

/** The longest one case may compute; the Vitest test timeout is set above it. */
const CASE_TIMEOUT_MS = 300_000;

const specDir = fileURLToPath(new URL('../../../spec/', import.meta.url));
const reportPath = fileURLToPath(new URL('../../test-results/cases-report.json', import.meta.url));
const manifest = readManifest(join(specDir, 'testdata'));
const results: CaseResult[] = [];
let removeGuard: (() => void) | undefined;

beforeAll(() => {
  removeGuard = installNetworkGuard(noteNetworkAttempt);
});

afterAll(() => {
  removeGuard?.();
  writeReport(reportPath, { platform: 'web', suite: 'cases', entries: results.map(caseEntry) });
  if (strayNetworkAttempts.length > 0) {
    throw new Error(`network reached outside any case: ${strayNetworkAttempts.join('; ')}`);
  }
});

const names = new Set<string>();
for (const folder of findCaseFolders(specDir).filter((f) => runsOn(f, 'web'))) {
  // An added case must not take an approved case's name (TEST-4): it runs under its path and fails.
  const clash = names.has(folder.name);
  names.add(folder.name);
  const id = clash ? folder.source.replace(/^spec\//, '') : folder.name;

  test(id, async () => {
    const result: CaseResult = clash
      ? {
          id,
          source: folder.source,
          status: 'failed',
          errors: [`the name ${folder.name} is an approved case's`],
          fields: [],
        }
      : await runCase(folder, { adapters, manifest, timeoutMs: CASE_TIMEOUT_MS });
    results.push(result);
    if (result.status !== 'passed') throw new Error(describeFailure(result));
  });
}
