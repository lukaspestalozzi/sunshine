// The report writer of the scenarios (QA-3, D6.4): a Playwright reporter that writes one part of
// the test report in the format of docs/test-report.md. Trust-critical (QA-8).
//
// The capability is the feature's name and the name the scenario's, both from the runnable copies
// (the runner titles its `describe` and its test with them). Playwright's outcomes are mapped as
// section 3 of that document says; nothing becomes `passed` except a test that ran once and
// passed, and an outcome that this file does not know is written as Playwright's own word, which
// the report's reader refuses.

import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { FullResult, Reporter, Suite, TestCase } from '@playwright/test/reporter';
import { readFeatures } from './gherkin.ts';
import { currentRun, FEATURES, type RunSpec, SELFTEST, scenarioId } from './run.ts';
import { REPOSITORY, WEB } from './vocabulary.ts';

/** The name of the attachment in which the runner hands the failing step to this reporter. */
export const FAILED_STEP = 'failed-step';

export interface FailedStep {
  /** The step's position among the scenario's steps, from 1. */
  readonly index: number;
  /** The step's text as written, without its keyword. */
  readonly text: string;
  readonly message: string;
}

export interface ScenarioEntry {
  capability: string;
  name: string;
  result: string;
  durationMs: number;
  failedStep?: FailedStep;
  message?: string;
  artifacts?: string[];
}

export interface ReportPart {
  format: 1;
  platform: 'web';
  commit: string;
  parts: string[];
  scenarios: ScenarioEntry[];
  cases: never[];
}

/** What this file reads of a Playwright step. */
export interface StepLike {
  readonly title: string;
  readonly category: string;
  readonly error?: { readonly message?: string } | undefined;
}

/** What this file reads of one attempt of a Playwright test. */
export interface ResultLike {
  readonly status: string;
  readonly duration: number;
  readonly errors: readonly { readonly message?: string }[];
  readonly attachments: readonly { readonly name: string; readonly path?: string; readonly body?: Buffer }[];
  readonly steps: readonly StepLike[];
}

/** What this file reads of a Playwright test. */
export interface TestLike {
  readonly capability: string;
  readonly name: string;
  readonly expectedStatus: string;
  readonly annotations: readonly { readonly type: string; readonly description?: string }[];
  readonly results: readonly ResultLike[];
}

/** The longest message that a part holds. */
const MESSAGE_LIMIT = 4000;

/** A message without the colours of a terminal, and of bounded length. */
export function plain(message: string | undefined): string {
  // biome-ignore lint/suspicious/noControlCharactersInRegex: the escape sequences of a terminal start with this character
  const text = (message ?? '').replace(/\u001b\[[0-9;]*m/g, '').trim();
  return text.length > MESSAGE_LIMIT ? `${text.slice(0, MESSAGE_LIMIT)} …` : text;
}

/** The title of the `test.step` of a scenario's step: its position, its keyword and its text. */
export function stepTitle(index: number, keyword: string, text: string): string {
  return `${index}. ${keyword} ${text}`;
}

function failedStepOf(result: ResultLike, steps: readonly string[] | null): FailedStep {
  const handed = result.attachments.find((a) => a.name === FAILED_STEP);
  if (handed?.body) {
    const read = JSON.parse(handed.body.toString('utf8')) as FailedStep;
    return { index: read.index, text: read.text, message: plain(read.message) || 'the step failed' };
  }
  const error = plain(result.errors[0]?.message);
  // A failure that the runner could not hand over: the step that Playwright saw fail, else the first step,
  // before which the failure then lies (a browser that does not start, a world that cannot be made).
  let index = 1;
  let message = error;
  for (const step of result.steps) {
    const at = /^(\d+)\. /.exec(step.title);
    if (step.category !== 'test.step' || at === null) continue;
    index = Number(at[1]);
    if (step.error) {
      message = plain(step.error.message) || error;
      break;
    }
  }
  if (/Executable doesn't exist/.test(error)) message = `browser not installed: ${error.split('\n')[0]}`;
  else if (result.status === 'timedOut')
    message = `the scenario did not end within its real-time limit (5.5)${message ? `: ${message}` : ''}`;
  return { index, text: steps?.[index - 1] ?? '', message: message || 'the scenario failed without a message' };
}

/**
 * The report's entry of one scenario. `steps` are the texts of the scenario's steps in the runnable copy;
 * `root` is the folder to which the paths of the artifacts are relative.
 */
export function scenarioEntry(test: TestLike, steps: readonly string[] | null, root: string): ScenarioEntry {
  const entry: ScenarioEntry = {
    capability: test.capability,
    name: test.name,
    result: 'skipped',
    durationMs: Math.max(0, Math.round(test.results.reduce((sum, r) => sum + r.duration, 0))),
  };
  const last = test.results[test.results.length - 1];
  const marked = (type: string): boolean => test.annotations.some((a) => a.type === type);
  if (last === undefined) {
    entry.message = 'the scenario was selected and did not run';
  } else if (test.results.length > 1) {
    entry.result = 'retried';
    entry.message = `the scenario ran ${test.results.length} times; its last attempt was ${last.status}`;
  } else if (marked('fixme')) {
    entry.result = 'pending';
  } else if (test.expectedStatus === 'failed' || marked('fail')) {
    entry.result = 'expected-to-fail';
  } else if (test.expectedStatus === 'skipped' || marked('skip') || last.status === 'skipped') {
    entry.message = 'the scenario was skipped';
  } else if (last.status === 'interrupted') {
    entry.message = 'the run was interrupted before the scenario ended';
  } else if (last.status === 'passed') {
    entry.result = 'passed';
  } else if (last.status === 'failed' || last.status === 'timedOut') {
    entry.result = 'failed';
    entry.failedStep = failedStepOf(last, steps);
    const artifacts = last.attachments
      .filter((a) => a.path !== undefined && a.name !== FAILED_STEP)
      .map((a) =>
        path
          .relative(root, a.path as string)
          .split(path.sep)
          .join('/'),
      );
    if (artifacts.length > 0) entry.artifacts = artifacts;
  } else {
    // An outcome that this writer does not know: Playwright's own word, which the reader refuses.
    entry.result = last.status;
  }
  return entry;
}

/** A part of the report with these entries, sorted as the merged report sorts them. */
export function reportPart(part: string, commit: string, scenarios: readonly ScenarioEntry[]): ReportPart {
  const byCodeUnit = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
  return {
    format: 1,
    platform: 'web',
    commit,
    parts: [part],
    scenarios: [...scenarios].sort((a, b) => byCodeUnit(a.capability, b.capability) || byCodeUnit(a.name, b.name)),
    cases: [],
  };
}

/** The texts of the steps of every scenario of a folder of features, by `scenarioId`. */
export function stepTexts(dir: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const feature of readFeatures(dir)) {
    for (const scenario of feature.scenarios) {
      out.set(
        scenarioId(feature.name, scenario.name),
        scenario.steps.map((s) => s.text),
      );
    }
  }
  return out;
}

export default class PartReporter implements Reporter {
  private readonly run: RunSpec = currentRun();
  private suite: Suite | null = null;

  onBegin(_config: unknown, suite: Suite): void {
    this.suite = suite;
  }

  onEnd(_result: FullResult): void {
    const { part, report } = this.run;
    if (part === null || report === null || this.suite === null) return;
    const steps = stepTexts(this.run.mode === 'probe' || this.run.mode === 'selftest' ? SELFTEST : FEATURES);
    const entries = this.suite.allTests().map((test: TestCase) => {
      const like: TestLike = {
        capability: test.parent.title,
        name: test.title,
        expectedStatus: test.expectedStatus,
        annotations: test.annotations,
        results: test.results,
      };
      return scenarioEntry(like, steps.get(scenarioId(like.capability, like.name)) ?? null, WEB);
    });
    const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: REPOSITORY, encoding: 'utf8' }).trim();
    mkdirSync(path.dirname(report), { recursive: true });
    writeFileSync(report, `${JSON.stringify(reportPart(part, commit, entries), null, 2)}\n`);
    const count = (result: string): number => entries.filter((e) => e.result === result).length;
    const others = entries.length - count('passed') - count('failed');
    console.log(
      `report part ${part}: ${entries.length} scenarios, ${count('passed')} passed, ${count('failed')} failed` +
        `${others > 0 ? `, ${others} neither` : ''}: ${path.relative(REPOSITORY, report)}`,
    );
  }

  /** In the self-test's probe this reporter is the only one, so that the failures that the probe expects are
   *  not printed as if they were faults; in every other run a reporter beside it prints the results. */
  printsToStdio(): boolean {
    return this.run.mode === 'probe';
  }
}
