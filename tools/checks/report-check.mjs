#!/usr/bin/env node
// The report check of QA-3: compares a platform's test report with the platform's scenarios in
// openspec/specs/ (the manual checks excluded) and its cases in spec/cases/ and
// spec/extra-cases/. Trust-critical (QA-8). The report's format: docs/test-report.md.
//
//   node tools/checks/report-check.mjs --platform <android|ios|web> --report <file>
//        [--only cases] [--commit <id>] [--summary <file>] [--root <repository>]
//
// Exit codes:
//   0  complete: every scenario and case of the platform is in the report, once, with the result
//      passed, and nothing else is.
//   3  complete, but red: as 0, except that at least one test failed. Each failure is printed.
//      The check never turns a red test green (QA-2).
//   1  incomplete: the report is missing, is not in the format, is of another platform or commit,
//      or holds an entry that is missing, extra, skipped, pending, marked as expected to fail or
//      retried, a case scenario whose result differs from its case's, or a failing step that the
//      scenario does not have. Each entry is named. Failed tests are printed too.
//   2  the check could not run: a wrong argument, specs with lint findings, a case that cannot be
//      read, no commit to compare with.
//
// --only cases   checks the report of the case runner alone (the fast CI job of DX-3): every case
//                of the platform, and of the scenarios exactly the case scenarios.
// --commit <id>  the commit the report must be of. Default: HEAD of the repository.
// --summary <f>  also appends the verdict as Markdown to this file (CI: "$GITHUB_STEP_SUMMARY").
//
// There is no option that accepts a finding.

import { appendFileSync, readFileSync } from 'node:fs';
import { parseArgs, run, UsageError } from '../spec/lib/cli.mjs';
import { ExpectedError, expectedEntries } from './lib/expected.mjs';
import { commitOf, GitError } from './lib/git.mjs';
import { code } from './lib/markdown.mjs';
import { PLATFORMS, RAN_AS_WRITTEN, readReport, scenarioKey, scenarioLabel } from './lib/report.mjs';

export const EXIT = { complete: 0, incomplete: 1, cannotRun: 2, red: 3 };

const NOT_AS_WRITTEN = {
  skipped: 'skipped: every test runs (QA-3)',
  pending: 'pending: every test runs (QA-3)',
  'expected-to-fail': 'marked as expected to fail: a test that disagrees with the code stays red (QA-2, QA-3)',
  retried: 'retried: a test runs once, as written; a result that comes and goes is reported, not repeated until green (QA-3, GEN-15)',
};

const show = (v) => JSON.stringify(v);

/**
 * Compares a valid report with what the platform must report.
 * expected: the result of expectedEntries(). commit: the commit the report must be of, or null.
 * only: null, or 'cases' for the report of the case runner alone.
 * Returns { findings: [{ code, entry, message }], failures: [{ entry, lines }], counts }.
 */
export function checkReport({ report, platform, expected, commit = null, only = null }) {
  const findings = [];
  const add = (c, entry, message) => findings.push({ code: c, entry, message });
  if (report.platform !== platform) add('platform', 'report', `the report is of ${report.platform}, not of ${platform}`);
  if (commit !== null && report.commit !== commit) add('commit', 'report', `the report is of the commit ${report.commit}, not of ${commit}: run the tests on the commit that is checked`);

  const wanted = only === 'cases' ? expected.scenarios.filter((s) => s.kind === 'case') : expected.scenarios;
  const wantedByKey = new Map(wanted.map((s) => [scenarioKey(s), s]));
  const reported = new Map(report.scenarios.map((s) => [scenarioKey(s), s]));
  const reportedCases = new Map(report.cases.map((c) => [c.name, c]));
  const wantedCases = new Set(expected.cases);

  // --- scenarios ----------------------------------------------------------------------------
  for (const s of wanted) {
    if (!reported.has(scenarioKey(s))) add('missing-scenario', scenarioLabel(s), 'the report does not hold this scenario');
  }
  const why = new Map();
  for (const s of expected.manualChecks) why.set(scenarioKey(s), 'a manual check, which the product owner runs and no report holds (QA-7)');
  for (const s of expected.otherPlatforms) why.set(scenarioKey(s), `no scenario of ${platform}: its tags are \`${s.tags.join(' ')}\``);
  if (only === 'cases') for (const s of expected.scenarios) if (s.kind !== 'case') why.set(scenarioKey(s), 'no case scenario: with --only cases the report holds the cases and their case scenarios alone');
  for (const s of report.scenarios) {
    const key = scenarioKey(s);
    const label = scenarioLabel(s);
    const spec = wantedByKey.get(key);
    if (!spec) {
      add('extra-scenario', label, why.get(key) ?? 'openspec/specs/ holds no scenario of this capability and name');
      continue;
    }
    if (!RAN_AS_WRITTEN.includes(s.result)) add(`${s.result}-scenario`, label, NOT_AS_WRITTEN[s.result]);
    if (s.failedStep) {
      const step = spec.steps[s.failedStep.index - 1];
      if (!step) add('failed-step', label, `the failing step is named as step ${s.failedStep.index}, but the scenario has ${spec.steps.length} steps`);
      else if (step.text !== s.failedStep.text) add('failed-step', label, `the failing step ${s.failedStep.index} is named as ${show(s.failedStep.text)}, but the scenario's step ${s.failedStep.index} is ${show(step.text)}`);
    }
    if (spec.kind === 'case') {
      const c = reportedCases.get(spec.case);
      if (!wantedCases.has(spec.case)) add('case-scenario', label, `it names the case ${spec.case}, which is no case of ${platform}`);
      else if (c && c.result !== s.result) add('case-result', label, `its result is ${s.result}, but its case ${spec.case} is ${c.result}: a case scenario carries the result of its case (STEPS.md 2.5)`);
    }
  }

  // --- cases --------------------------------------------------------------------------------
  for (const name of expected.cases) {
    if (!reportedCases.has(name)) add('missing-case', name, 'the report does not hold this case');
  }
  for (const c of report.cases) {
    if (!wantedCases.has(c.name)) {
      add('extra-case', c.name, `spec/cases/ and spec/extra-cases/ hold no case of this name for ${platform}`);
      continue;
    }
    if (!RAN_AS_WRITTEN.includes(c.result)) add(`${c.result}-case`, c.name, NOT_AS_WRITTEN[c.result]);
  }

  // --- the red tests ------------------------------------------------------------------------
  const failures = [];
  for (const s of report.scenarios) {
    if (s.result !== 'failed') continue;
    const lines = [];
    if (s.failedStep) lines.push(`step ${s.failedStep.index}: ${s.failedStep.text}`, ...s.failedStep.message.split('\n'));
    if (s.message) lines.push(...s.message.split('\n'));
    for (const a of s.artifacts ?? []) lines.push(`kept: ${a}`);
    failures.push({ entry: `scenario ${scenarioLabel(s)}`, lines });
  }
  for (const c of report.cases) {
    if (c.result !== 'failed') continue;
    const lines = (c.values ?? []).map((v) => `${v.field}: expected ${show(v.expected)}, actual ${show(v.actual)}, tolerance ${show(v.tolerance)}`);
    if (c.message) lines.push(...c.message.split('\n'));
    failures.push({ entry: `case ${c.name}`, lines });
  }
  const tests = report.scenarios.length + report.cases.length;
  return { findings, failures, counts: { scenarios: report.scenarios.length, cases: report.cases.length, tests, expectedScenarios: wanted.length, expectedCases: expected.cases.length } };
}

/** The exit code of a verdict. */
export function exitCode({ findings, failures }) {
  if (findings.length) return EXIT.incomplete;
  return failures.length ? EXIT.red : EXIT.complete;
}

const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function verdictLine(verdict) {
  const { findings, failures, counts } = verdict;
  const held = `${count(counts.scenarios, 'scenario')}, ${count(counts.cases, 'case')}`;
  const red = failures.length ? `${failures.length} of ${count(counts.tests, 'test')} failed` : null;
  if (findings.length) return `INCOMPLETE: ${count(findings.length, 'finding')}${red ? `; ${red}` : ''}`;
  if (red) return `COMPLETE, RED: ${red} (${held})`;
  return `COMPLETE: all ${count(counts.tests, 'test')} passed (${held})`;
}

const SUMMARY_ROWS = 200;

/** The verdict as Markdown for a CI job summary. Names stand in code spans (STEPS.md 2.7). */
export function summaryMarkdown(platform, verdict, { only = null } = {}) {
  const out = [`### Test report of ${platform}${only ? ` (${only} only)` : ''}: ${verdictLine(verdict)}`, ''];
  const listed = (items, row) => {
    for (const it of items.slice(0, SUMMARY_ROWS)) out.push(row(it));
    if (items.length > SUMMARY_ROWS) out.push(`- … and ${items.length - SUMMARY_ROWS} more; the job's log names them all`);
    out.push('');
  };
  if (verdict.findings.length) {
    out.push('The report is incomplete (QA-3):', '');
    listed(verdict.findings, (f) => `- ${code(f.code)} ${code(f.entry)}: ${code(f.message)}`);
  }
  if (verdict.failures.length) {
    out.push('Failed tests:', '');
    listed(verdict.failures, (f) => `- ${code(f.entry)}${f.lines.length ? `: ${code(f.lines.join(' / ').slice(0, 500))}` : ''}`);
  }
  return `${out.join('\n')}\n`;
}

const NO_COUNTS = { tests: 0, scenarios: 0, cases: 0 };

/**
 * The verdict on the text of a report file; text is null when the file cannot be read (why says
 * why). A report that is not in the format gives one finding per problem and is not compared.
 */
export function verdictOf(text, { platform, expected, commit = null, only = null, why = 'the file cannot be read' }) {
  if (text === null) return { report: null, findings: [{ code: 'invalid', entry: 'report', message: `${why}: the run wrote no report` }], failures: [], counts: NO_COUNTS };
  const { report, problems } = readReport(text);
  if (problems.length) return { report: null, findings: problems.map((p) => ({ code: 'invalid', entry: 'report', message: p })), failures: [], counts: NO_COUNTS };
  return { report, ...checkReport({ report, platform, expected, commit, only }) };
}

/** What the check prints: the report's head, each finding, each failed test, the verdict. */
export function verdictLines(platform, verdict, { only = null, file = 'report' } = {}) {
  const out = [];
  const { report } = verdict;
  if (report) out.push(`report-check: ${file}: ${report.platform} at ${report.commit.slice(0, 12)}, parts ${report.parts.join(', ')}`);
  for (const f of verdict.findings) out.push(`report-check: [${f.code}] ${f.entry === 'report' ? '' : `${f.entry}: `}${f.message}`);
  for (const f of verdict.failures) {
    out.push(`report-check: [failed] ${f.entry}`);
    for (const l of f.lines) out.push(`    ${l}`);
  }
  out.push(`report-check: ${platform}${only ? ` (${only} only)` : ''}: ${verdictLine(verdict)}`);
  return out;
}

async function main(argv) {
  const args = parseArgs(argv, { values: ['platform', 'report', 'only', 'commit', 'summary'] });
  if (!PLATFORMS.includes(args.platform)) throw new UsageError(`--platform must be one of ${PLATFORMS.join(', ')}`);
  if (!args.report) throw new UsageError('--report <file> is needed');
  if (args.only !== undefined && args.only !== 'cases') throw new UsageError('--only takes `cases`');
  const only = args.only ?? null;
  let expected;
  let commit = args.commit ?? null;
  try {
    expected = expectedEntries(args.root, args.platform);
    if (commit === null) {
      commit = commitOf(args.root, 'HEAD');
      if (commit === null) throw new ExpectedError(`${args.root} is no git repository with a commit: name the commit the report must be of with --commit`);
    } else if (!/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(commit)) throw new UsageError('--commit takes the full id of a commit, in lower case');
  } catch (e) {
    if (!(e instanceof ExpectedError || e instanceof GitError)) throw e;
    console.error(`report-check: cannot run: ${e.message}`);
    return EXIT.cannotRun;
  }

  let text = null;
  let why;
  try {
    text = readFileSync(args.report, 'utf8');
  } catch (e) {
    why = `${args.report} cannot be read (${e.code ?? e.message})`;
  }
  const verdict = verdictOf(text, { platform: args.platform, expected, commit, only, why });
  for (const line of verdictLines(args.platform, verdict, { only, file: args.report })) console.log(line);
  if (args.summary) appendFileSync(args.summary, summaryMarkdown(args.platform, verdict, { only }));
  return exitCode(verdict);
}

run(main, import.meta.url);
