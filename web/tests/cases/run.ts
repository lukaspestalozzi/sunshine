// The case runner (QA-4, design D6.1). Trust-critical (QA-8).
//
//   pnpm --dir web test:cases [--case <name>]... [--kind <kind>]... [--failed] [--weights]
//                             [--workers <n>] [--report <file>]
//
// Runs every case of spec/cases/ and spec/extra-cases/ whose platforms include the web, each with
// the app's own calculations, and writes the report part `cases` (docs/test-report.md).
//
//   --case <name>   only this case, by its folder name; may be given several times (DX-2)
//   --kind <kind>   only the cases of this kind; may be given several times
//   --failed        only the cases that failed in the last part
//   --weights       also writes the measured durations to tests/cases/weights.json
//   --workers <n>   the number of worker threads; default: one per core
//   --report <file> where the part is written; default: web/reports/cases.json
//
// Exit codes: 0 every case that ran passed; 1 a case failed; 2 the runner could not run.
// A run of some cases writes a part like any other run; it is not complete and is not checked.

import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { type CaseFile, MalformedCase, readCase } from './case-file.ts';
import { type Finding, fieldOf } from './compare.ts';
import { type Check, createContext } from './context.ts';
import { loadCalc, loadKind, UnknownKind } from './load.mjs';
import { REPOSITORY } from './pinned-source.ts';
import { longestFirst, runPool } from './pool.ts';
import {
  buildPart,
  type CaseResult,
  describeResult,
  headCommit,
  listCaseScenarios,
  type ReportPart,
  toJson,
  writePart,
} from './report.ts';

export type { CaseResult } from './report.ts';

/** A case: its folder name and its folder. */
export interface CaseRef {
  readonly name: string;
  readonly dir: string;
}

export const CASE_DIRS = ['spec/cases', 'spec/extra-cases'];
/** The longest a case may take. No case comes near it; one that hangs fails instead of holding the run. */
const CASE_TIMEOUT_MS = 20 * 60_000;
const WEIGHTS_FILE = fileURLToPath(new URL('./weights.json', import.meta.url));

/**
 * Every case of the web: each folder of spec/cases/ and spec/extra-cases/, but those whose
 * `platforms` leave the web out. A folder whose case.toml is missing or cannot be read is a case:
 * it runs, and fails. Sorted by name. The same name in both folders is an error.
 */
export function listCases(root: string = REPOSITORY): CaseRef[] {
  const byName = new Map<string, CaseRef>();
  for (const folder of CASE_DIRS) {
    const abs = path.join(root, folder);
    if (!existsSync(abs)) continue;
    for (const name of readdirSync(abs).sort()) {
      const dir = path.join(abs, name);
      if (!statSync(dir).isDirectory()) continue;
      if (byName.has(name))
        throw new Error(`the case ${name} is in ${CASE_DIRS.join('/ and in ')}/: a case's name is unique (QA-4)`);
      let platforms: readonly string[] = ['web'];
      try {
        platforms = readCase(dir).platforms;
      } catch {
        // Malformed: it is reported as failed when it runs.
      }
      if (platforms.includes('web')) byName.set(name, { name, dir });
    }
  }
  return [...byName.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

const text = (error: unknown): string => (error instanceof Error ? error.message : String(error));

function isFinding(f: unknown): f is Finding {
  if (f === null || typeof f !== 'object') return false;
  const v = f as Record<string, unknown>;
  return (
    typeof v.value === 'string' &&
    v.value !== '' &&
    typeof v.ok === 'boolean' &&
    'expected' in v &&
    'actual' in v &&
    'tolerance' in v
  );
}

/**
 * What fails a case beside a value that differs (README 2.7, 2.8): a field of `[expected]` that
 * the kind did not compare, a finding for a value that the case does not expect, and a field of
 * `[input]` that the kind did not take.
 */
function unanswered(c: CaseFile, findings: readonly Finding[]): string[] {
  const compared = new Set(findings.map(fieldOf));
  const expected = Object.keys(c.expected);
  const missing = expected.filter((field) => !compared.has(field));
  const extra = [...compared].filter((field) => !expected.includes(field));
  const unused = c.input.unused();
  return [
    ...(missing.length > 0
      ? [
          `the kind ${c.kind} did not compare ${missing.map((f) => `expected.${f}`).join(', ')}: a field that the kind does not define or cannot compute fails the case`,
        ]
      : []),
    ...(extra.length > 0 ? [`the kind ${c.kind} compared ${extra.join(', ')}, which the case does not expect`] : []),
    ...(unused.length > 0
      ? [`the kind ${c.kind} does not know ${unused.join(', ')}: an unknown field of the input fails the case`]
      : []),
    ...(expected.length === 0 ? ['the case expects nothing'] : []),
  ];
}

export interface RunCaseOptions {
  /**
   * The namespace of the app's calculations; default: every export of web/src/core/*.ts. The
   * harness proof gives the same namespace with one function replaced.
   */
  readonly calc?: Readonly<Record<string, unknown>>;
}

/**
 * Runs one case in this thread: reads it, finds its kind by its name, lets the kind compute with
 * `ctx.calc` and compare with the case's expected values and tolerances. Never throws: whatever
 * goes wrong is the case's failure, with its reason.
 */
export async function runCase(ref: CaseRef, options: RunCaseOptions = {}): Promise<CaseResult> {
  const started = performance.now();
  let kind: string | null = null;
  let findings: Finding[] = [];
  const reasons: string[] = [];
  try {
    const c = readCase(ref.dir);
    kind = c.kind;
    const module = await loadKind(c.kind);
    const context = createContext(options.calc ?? (await loadCalc()));
    try {
      const returned: unknown = await (module.check as unknown as Check)(c, context);
      if (!Array.isArray(returned) || !returned.every(isFinding))
        throw new Error(`the kind ${c.kind} did not return a list of findings`);
      findings = returned;
      reasons.push(...unanswered(c, findings));
    } finally {
      // A tile outside the case's sets fails the case, whatever its values are and however the kind ended.
      reasons.push(...context.problems());
    }
  } catch (error) {
    if (error instanceof MalformedCase) reasons.unshift(`malformed case: ${error.message}`);
    else if (error instanceof UnknownKind) reasons.unshift(error.message);
    else reasons.unshift(`the case could not be computed: ${text(error)}`);
  }
  const result: CaseResult = {
    name: ref.name,
    kind,
    result: reasons.length === 0 && findings.every((f) => f.ok) ? 'passed' : 'failed',
    durationMs: Math.round((performance.now() - started) * 1000) / 1000,
    findings: findings.map((f) => ({
      value: f.value,
      expected: toJson(f.expected),
      actual: toJson(f.actual),
      tolerance: toJson(f.tolerance),
      ok: f.ok,
    })),
  };
  return reasons.length === 0 ? result : { ...result, message: reasons.join('; ') };
}

/** A result made a failure for a reason that the runner found outside the case's own run. */
export function failedFor(result: CaseResult, why: string): CaseResult {
  return { ...result, result: 'failed', message: [result.message, why].filter((s) => s !== undefined).join('; ') };
}

// --- the run ---------------------------------------------------------------------------------------

export interface RunOptions {
  readonly root?: string;
  /** Only these cases, by name. */
  readonly cases?: readonly string[];
  /** Only the cases of these kinds. */
  readonly kinds?: readonly string[];
  /** Only the cases that failed in the last part. */
  readonly failed?: boolean;
  /** Also write the measured durations to the weights file. */
  readonly weights?: boolean;
  readonly workers?: number;
  readonly reportFile?: string;
  readonly weightsFile?: string;
  readonly log?: (line: string) => void;
}

export interface RunSummary {
  readonly results: readonly CaseResult[];
  readonly part: ReportPart;
  readonly reportFile: string;
  /** 0 every case passed; 1 a case failed. */
  readonly code: 0 | 1;
}

/** The runner cannot run as asked: a wrong option, an unknown case, no last part. */
export class UsageError extends Error {
  override name = 'UsageError';
}

function readWeights(file: string): Record<string, number> {
  if (!existsSync(file)) return {};
  const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed))
    throw new Error(`${file} must hold an object of durations by case`);
  return parsed as Record<string, number>;
}

function kindOf(ref: CaseRef): string | null {
  try {
    return readCase(ref.dir).kind;
  } catch {
    return null;
  }
}

function select(all: readonly CaseRef[], options: RunOptions, reportFile: string): CaseRef[] {
  let chosen = [...all];
  if (options.cases && options.cases.length > 0) {
    const unknown = options.cases.filter((name) => !all.some((c) => c.name === name));
    if (unknown.length > 0)
      throw new UsageError(
        `no case of the web is named ${unknown.join(', ')} (the cases are the folders of ${CASE_DIRS.join('/ and ')}/)`,
      );
    chosen = chosen.filter((c) => options.cases!.includes(c.name));
  }
  if (options.kinds && options.kinds.length > 0) {
    const kinds = new Map(chosen.map((c) => [c.name, kindOf(c)]));
    const unknown = options.kinds.filter((k) => ![...kinds.values()].includes(k));
    if (unknown.length > 0) throw new UsageError(`no case has the kind ${unknown.join(', ')}`);
    chosen = chosen.filter((c) => options.kinds!.includes(kinds.get(c.name) ?? ''));
  }
  if (options.failed) {
    if (!existsSync(reportFile)) throw new UsageError(`--failed: there is no last part ${reportFile}`);
    const last = JSON.parse(readFileSync(reportFile, 'utf8')) as { cases?: { name: string; result: string }[] };
    if (!Array.isArray(last.cases)) throw new UsageError(`--failed: ${reportFile} is no report part`);
    const failed = new Set(last.cases.filter((c) => c.result !== 'passed').map((c) => c.name));
    chosen = chosen.filter((c) => failed.has(c.name));
  }
  return chosen;
}

/** Runs the cases in the pool, prints each result and writes the report part. */
export async function runCases(options: RunOptions = {}): Promise<RunSummary> {
  const root = options.root ?? REPOSITORY;
  const log = options.log ?? ((line: string) => console.log(line));
  const reportFile = options.reportFile ?? path.join(root, 'web', 'reports', 'cases.json');
  const weightsFile = options.weightsFile ?? WEIGHTS_FILE;
  const size = options.workers ?? availableParallelism();
  if (!Number.isInteger(size) || size < 1) throw new UsageError(`--workers takes a whole number from 1, found ${size}`);

  const all = listCases(root);
  const chosen = select(all, options, reportFile);
  // Before any case runs: a part cannot be written without them.
  const commit = headCommit(root);
  const scenarios = listCaseScenarios(root);
  const weights = readWeights(weightsFile);

  const started = performance.now();
  const threads = Math.min(size, Math.max(chosen.length, 1));
  log(`cases: running ${chosen.length} of ${all.length} in ${threads} worker thread${threads === 1 ? '' : 's'}`);
  const results = await runPool<CaseRef, CaseResult>(longestFirst(chosen, weights), {
    size,
    worker: new URL('./worker.ts', import.meta.url),
    timeoutMs: CASE_TIMEOUT_MS,
    failed: (task, reason, durationMs) => ({
      name: task.name,
      kind: kindOf(task),
      result: 'failed',
      durationMs: Math.round(durationMs),
      findings: [],
      message: reason,
    }),
    onResult: (_task, result) => {
      for (const line of describeResult(result)) log(line);
    },
  });
  const seconds = (performance.now() - started) / 1000;

  const part = buildPart(results, scenarios, commit);
  writePart(reportFile, part);
  if (options.weights) {
    // Of the cases whose kind ran: a case that failed before its calculation measured nothing.
    for (const r of results)
      if (r.kind !== null && !r.message?.startsWith('unknown kind'))
        weights[r.name] = Math.max(1, Math.round(r.durationMs));
    const sorted = Object.fromEntries(Object.entries(weights).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
    writeFileSync(weightsFile, `${JSON.stringify(sorted, null, 2)}\n`);
  }

  const failed = results
    .filter((r) => r.result !== 'passed')
    .map((r) => r.name)
    .sort();
  log('');
  log(
    `cases: ${results.length - failed.length} passed, ${failed.length} failed, of ${results.length} that ran (${all.length} cases in all), in ${seconds.toFixed(1)} s`,
  );
  if (failed.length > 0) log(`cases: failed: ${failed.join(' ')}`);
  log(
    `cases: the report part is ${path.relative(process.cwd(), reportFile) || reportFile}${options.weights ? `; the weights are ${path.relative(process.cwd(), weightsFile)}` : ''}`,
  );
  return { results, part, reportFile, code: failed.length === 0 ? 0 : 1 };
}

const USAGE =
  'usage: pnpm --dir web test:cases [--case <name>]... [--kind <kind>]... [--failed] [--weights] [--workers <n>] [--report <file>]';

/** The options of a command line. Throws UsageError. */
export function parseArgs(argv: readonly string[]): RunOptions {
  const cases: string[] = [];
  const kinds: string[] = [];
  const flags = { failed: false, weights: false };
  let workers: number | undefined;
  let reportFile: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    // pnpm hands a lone `--` on where one is typed before the options.
    if (arg === '--' && i === 0) continue;
    if (arg === '--failed' || arg === '--weights') {
      flags[arg.slice(2) as 'failed' | 'weights'] = true;
      continue;
    }
    if (arg !== '--case' && arg !== '--kind' && arg !== '--workers' && arg !== '--report')
      throw new UsageError(`unknown option ${arg}`);
    const value = argv[++i];
    if (value === undefined || value.startsWith('--')) throw new UsageError(`${arg} takes a value`);
    if (arg === '--case') cases.push(value);
    else if (arg === '--kind') kinds.push(value);
    else if (arg === '--report') reportFile = path.resolve(value);
    else {
      if (!/^[1-9][0-9]*$/.test(value)) throw new UsageError(`--workers takes a whole number from 1, found ${value}`);
      workers = Number(value);
    }
  }
  return {
    cases,
    kinds,
    ...flags,
    ...(workers === undefined ? {} : { workers }),
    ...(reportFile === undefined ? {} : { reportFile }),
  };
}

/** The command: returns the exit code. */
export async function main(argv: readonly string[]): Promise<number> {
  try {
    return (await runCases(parseArgs(argv))).code;
  } catch (error) {
    if (error instanceof UsageError) console.error(`cases: ${error.message}\n${USAGE}`);
    else
      console.error(
        `cases: the runner could not run: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`,
      );
    return 2;
  }
}
