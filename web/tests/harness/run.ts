// What one run of the scenarios is: `web/scripts/scenarios.mjs` writes it to a file and names the
// file in the environment; the Playwright configuration, the runner and the reporter read it.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { WEB } from './vocabulary.ts';

/** The runnable copies of the specs' scenarios (2.7), written by the generator; not committed. */
export const FEATURES = path.join(WEB, 'tests', '.features');
/** The hand-written features of the self-test (D6.2). */
export const SELFTEST = path.join(WEB, 'tests', 'selftest');
/** What a run writes beside its report; not committed. */
export const CACHE = path.join(WEB, 'tests', '.cache');

/** The environment variable that names the run's file. */
export const RUN_VARIABLE = 'SUNSHINE_RUN';

export interface RunSpec {
  /** `scenarios`: the generated features against the build. `timing`: the `@timing` scenarios. `selftest`:
   *  the features of `tests/selftest/` against the stub. `probe`: the self-test's scenarios tagged
   *  `@report-probe`, which fail as written, so that the self-test can read their report part. */
  readonly mode: 'scenarios' | 'timing' | 'selftest' | 'probe';
  /** The name of the report part that the run writes (docs/test-report.md section 4); null: none. */
  readonly part: string | null;
  /** The file of the part. */
  readonly report: string | null;
  /** The scenarios that run, as `scenarioId` gives them; null: every scenario of the mode. */
  readonly select: readonly string[] | null;
  /** The self-test: the one feature file that runs, by its name without `.feature`; null: all. */
  readonly feature: string | null;
  /** The self-test: where the workers record which steps ran. */
  readonly records: string | null;
}

export const DEFAULT_RUN: RunSpec = {
  mode: 'scenarios',
  part: null,
  report: null,
  select: null,
  feature: null,
  records: null,
};

/** Capability and name identify a scenario (2.3). */
export function scenarioId(capability: string, name: string): string {
  return `${capability}\n${name}`;
}

/** Reads a run's file as written; fails on a file that is none. */
export function parseRun(text: string): RunSpec {
  const raw = JSON.parse(text) as Partial<RunSpec>;
  const modes = ['scenarios', 'timing', 'selftest', 'probe'];
  if (typeof raw !== 'object' || raw === null || !modes.includes(raw.mode as string)) {
    throw new Error(`a run's file needs a mode, one of ${modes.join(', ')}`);
  }
  if (raw.select != null && !(Array.isArray(raw.select) && raw.select.every((id) => typeof id === 'string'))) {
    throw new Error("a run's `select` is a list of scenarios");
  }
  return {
    mode: raw.mode as RunSpec['mode'],
    part: raw.part ?? null,
    report: raw.report ?? null,
    select: raw.select ?? null,
    feature: raw.feature ?? null,
    records: raw.records ?? null,
  };
}

let read: RunSpec | null = null;

/** The run that the environment names; without one, every scenario of the specs and no report. */
export function currentRun(): RunSpec {
  if (read === null) {
    const file = process.env[RUN_VARIABLE];
    read = file ? parseRun(readFileSync(file, 'utf8')) : DEFAULT_RUN;
  }
  return read;
}
