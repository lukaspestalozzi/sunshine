// The report part `cases` (docs/test-report.md): one entry per case and one per case scenario,
// which takes its case's result. Trust-critical (QA-8): this is the code that writes the report.
//
// Only `passed` and `failed` are ever written here: a case runs once, to its end, or it fails.

import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Finding } from './compare.ts';

/** The result of one case, as the runner gives it. Every value in it is plain JSON. */
export interface CaseResult {
  /** The case's folder name. */
  readonly name: string;
  /** The case's kind; null where the case could not be read. */
  readonly kind: string | null;
  readonly result: 'passed' | 'failed';
  readonly durationMs: number;
  /** Every compared value, passed or not. */
  readonly findings: readonly Finding[];
  /** Why the case failed without a comparison, or beside one (README 2.8). */
  readonly message?: string;
}

/** A case scenario of the specs: the three steps of openspec/STEPS.md 2.5, naming a case. */
export interface CaseScenario {
  readonly capability: string;
  readonly name: string;
  readonly case: string;
  /** The text of its last step, "the result of the case is as expected", and its position from 1. */
  readonly resultStep: { readonly index: number; readonly text: string };
}

interface CaseEntry {
  name: string;
  result: 'passed' | 'failed';
  durationMs: number;
  values?: { field: string; expected: unknown; actual: unknown; tolerance: unknown }[];
  message?: string;
}

interface ScenarioEntry {
  capability: string;
  name: string;
  result: 'passed' | 'failed';
  durationMs: number;
  failedStep?: { index: number; text: string; message: string };
}

export interface ReportPart {
  format: 1;
  platform: 'web';
  commit: string;
  parts: ['cases'];
  scenarios: ScenarioEntry[];
  cases: CaseEntry[];
}

/**
 * A value as plain JSON, for a finding: what JSON cannot hold is written as text (`"NaN"`,
 * `"Infinity"`), a missing value as null, typed arrays and sets as arrays.
 */
export function toJson(value: unknown, depth = 0): unknown {
  if (value === undefined || value === null) return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : String(value);
  if (typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'bigint') return String(value);
  if (typeof value === 'function' || typeof value === 'symbol') return `[${typeof value}]`;
  if (depth > 20) return '[too deep]';
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? 'Invalid Date' : value.toISOString();
  if (value instanceof Error) return `${value.name}: ${value.message}`;
  if (ArrayBuffer.isView(value) && !(value instanceof DataView))
    return Array.from(value as unknown as ArrayLike<number>, (v) => toJson(v, depth + 1));
  if (Array.isArray(value)) return value.map((v) => toJson(v, depth + 1));
  if (value instanceof Set) return [...value].map((v) => toJson(v, depth + 1));
  if (value instanceof Map) return Object.fromEntries([...value].map(([k, v]) => [String(k), toJson(v, depth + 1)]));
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, toJson(v, depth + 1)]));
}

const byCodeUnit = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** In one line, why a case failed: its message, or the values that differ. */
export function reason(r: CaseResult): string {
  const failed = r.findings.filter((f) => !f.ok).map((f) => f.value);
  const values =
    failed.length === 0
      ? ''
      : `${failed.slice(0, 5).join(', ')}${failed.length > 5 ? ` and ${failed.length - 5} more` : ''} ${failed.length === 1 ? 'differs' : 'differ'}`;
  return [r.message, values].filter((s) => s !== undefined && s !== '').join('; ') || 'the case failed';
}

function caseEntry(r: CaseResult): CaseEntry {
  const entry: CaseEntry = { name: r.name, result: r.result, durationMs: r.durationMs };
  if (r.result !== 'failed') return entry;
  const values = r.findings
    .filter((f) => !f.ok)
    .map((f) => ({
      field: f.value,
      expected: toJson(f.expected),
      actual: toJson(f.actual),
      tolerance: toJson(f.tolerance),
    }));
  if (values.length > 0) entry.values = values;
  // A failed case names its values or says why it failed (DX-5); it never has neither.
  if (r.message !== undefined && r.message.trim() !== '') entry.message = r.message;
  else if (values.length === 0) entry.message = 'the case failed without a value that differs';
  return entry;
}

/**
 * The part of a run: the cases that ran, and each case scenario that names one of them, with its
 * case's result. A failed case scenario names its last step as the failing one.
 */
export function buildPart(
  results: readonly CaseResult[],
  scenarios: readonly CaseScenario[],
  commit: string,
): ReportPart {
  const byName = new Map<string, CaseResult>();
  for (const r of results) {
    if (byName.has(r.name)) throw new Error(`the case ${r.name} has two results`);
    byName.set(r.name, r);
  }
  const entries: ScenarioEntry[] = [];
  for (const s of scenarios) {
    const r = byName.get(s.case);
    if (!r) continue;
    const entry: ScenarioEntry = { capability: s.capability, name: s.name, result: r.result, durationMs: r.durationMs };
    if (r.result === 'failed')
      entry.failedStep = { index: s.resultStep.index, text: s.resultStep.text, message: reason(r) };
    entries.push(entry);
  }
  entries.sort((a, b) => byCodeUnit(a.capability, b.capability) || byCodeUnit(a.name, b.name));
  const cases = [...byName.values()].sort((a, b) => byCodeUnit(a.name, b.name)).map(caseEntry);
  return { format: 1, platform: 'web', commit, parts: ['cases'], scenarios: entries, cases };
}

export function writePart(file: string, part: ReportPart): void {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(part, null, 2)}\n`);
}

/** The commit that is tested: `git rev-parse HEAD` of the repository. */
export function headCommit(root: string): string {
  const git = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' });
  const commit = git.status === 0 ? git.stdout.trim() : '';
  if (!/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(commit))
    throw new Error(
      `cannot tell the commit that is tested (git rev-parse HEAD in ${root}): ${git.stderr?.trim() || git.error?.message || commit}`,
    );
  return commit;
}

/** The case scenarios of the web, as `node tools/spec/list.mjs --platform web --kind case` names them. */
export function listCaseScenarios(root: string): CaseScenario[] {
  const tool = path.join(root, 'tools', 'spec', 'list.mjs');
  const run = spawnSync(process.execPath, [tool, '--platform', 'web', '--kind', 'case', '--root', root], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (run.status !== 0)
    throw new Error(`cannot list the case scenarios (node tools/spec/list.mjs):\n${run.stderr || run.error?.message}`);
  const listed = JSON.parse(run.stdout) as {
    capability: string;
    name: string;
    case: string | null;
    steps: { text: string; step: number }[];
  }[];
  return listed.map((s) => {
    if (typeof s.case !== 'string' || s.steps.length === 0)
      throw new Error(`the case scenario ${s.capability}: ${s.name} names no case`);
    return {
      capability: s.capability,
      name: s.name,
      case: s.case,
      resultStep: { index: s.steps.length, text: s.steps[s.steps.length - 1]!.text },
    };
  });
}

const shown = (v: unknown): string => {
  const s = JSON.stringify(toJson(v));
  return s.length > 200 ? `${s.slice(0, 197)}...` : s;
};

/** The lines that the runner prints for a case: its result, and for a failed case each value that differs (DX-5). */
export function describeResult(r: CaseResult, limit = 20): string[] {
  const head = `${r.result === 'passed' ? 'pass' : 'FAIL'}  ${r.name}${r.kind === null ? '' : ` (${r.kind})`}  ${Math.round(r.durationMs)} ms`;
  if (r.result === 'passed') return [head];
  const failed = r.findings.filter((f) => !f.ok);
  return [
    head,
    ...(r.message === undefined ? [] : [`      ${r.message}`]),
    ...failed
      .slice(0, limit)
      .map(
        (f) =>
          `      ${f.value}: expected ${shown(f.expected)}, actual ${shown(f.actual)}, tolerance ${shown(f.tolerance)}`,
      ),
    ...(failed.length > limit
      ? [`      ... and ${failed.length - limit} more values; the report part holds them all`]
      : []),
  ];
}
