#!/usr/bin/env node
// The report check of QA-3: compares a platform's test report with the platform's scenarios in
// openspec/specs/ (the manual checks excluded) and its cases in spec/cases/ and
// spec/extra-cases/. Trust-critical (QA-8). The report's format: docs/test-report.md.
//
//   node tools/checks/report-check.mjs --platform <android|ios|web> --report <file>
//        [--in-process <file>] [--only cases] [--commit <id>] [--summary <file>] [--root <repository>]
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
// --in-process <file>
//                the report of the platform's run without a device (Android: the JVM), for a pull
//                request (DX-4, STEPS.md 4.8). --report is then the device's report. A scenario's
//                result may come from the in-process report alone only when the scenario is no
//                device scenario, no timing scenario and no case scenario; a scenario in both must
//                have one result (the finding `runs-differ`). Every other finding applies to both
//                reports; a case counts from --report alone.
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
export function checkReport({ report, platform, expected, commit = null, only = null, inProcess = null }) {
  const findings = [];
  const add = (c, entry, message) => findings.push({ code: c, entry, message });
  for (const [r, name] of [[report, 'report'], [inProcess, 'in-process report']]) {
    if (r === null) continue;
    if (r.platform !== platform) add('platform', 'report', `the ${name} is of ${r.platform}, not of ${platform}`);
    if (commit !== null && r.commit !== commit) add('commit', 'report', `the ${name} is of the commit ${r.commit}, not of ${commit}: run the tests on the commit that is checked`);
  }

  const wanted = only === 'cases' ? expected.scenarios.filter((s) => s.kind === 'case') : expected.scenarios;
  const wantedByKey = new Map(wanted.map((s) => [scenarioKey(s), s]));
  const reported = new Map(report.scenarios.map((s) => [scenarioKey(s), s]));
  const reportedCases = new Map(report.cases.map((c) => [c.name, c]));
  const wantedCases = new Set(expected.cases);

  // --- scenarios ----------------------------------------------------------------------------
  const isTiming = (s) => s.generatedTags.includes('@timing');
  const isDevice = (s) => (s.device ?? []).includes(platform);
  const inProcessReported = new Map((inProcess?.scenarios ?? []).map((s) => [scenarioKey(s), s]));
  for (const s of wanted) {
    const key = scenarioKey(s);
    const other = inProcessReported.get(key);
    if (reported.has(key)) {
      const mine = reported.get(key);
      if (other && other.result !== mine.result) add('runs-differ', scenarioLabel(s), `${mine.result} in the device's report, ${other.result} in the in-process report`);
      continue;
    }
    if (inProcess === null) {
      add('missing-scenario', scenarioLabel(s), 'the report does not hold this scenario');
      continue;
    }
    // which run counts (STEPS.md 4.8, DX-4): the in-process run only for what no device decides
    const onDevice = s.kind === 'case' ? 'a case scenario' : isTiming(s) ? 'a timing scenario' : isDevice(s) ? 'a device scenario (STEPS.md 4.8)' : null;
    if (onDevice) add('missing-scenario', scenarioLabel(s), `${onDevice}: the device's report does not hold it${other ? ", and the in-process run's result does not count for it" : ''}`);
    else if (!other) add('missing-scenario', scenarioLabel(s), 'neither report holds this scenario');
  }
  const why = new Map();
  for (const s of expected.manualChecks) why.set(scenarioKey(s), 'a manual check, which the product owner runs and no report holds (QA-7)');
  for (const s of expected.otherPlatforms) why.set(scenarioKey(s), `no scenario of ${platform}: its tags are \`${s.tags.join(' ')}\``);
  if (only === 'cases') for (const s of expected.scenarios) if (s.kind !== 'case') why.set(scenarioKey(s), 'no case scenario: with --only cases the report holds the cases and their case scenarios alone');
  // every entry of a report, whichever run wrote it; `where` marks the in-process report's entries
  const entries = (r, where) => {
    const cases = new Map(r.cases.map((c) => [c.name, c]));
    for (const s of r.scenarios) {
      const key = scenarioKey(s);
      const label = `${scenarioLabel(s)}${where}`;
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
        const c = cases.get(spec.case);
        if (!wantedCases.has(spec.case)) add('case-scenario', label, `it names the case ${spec.case}, which is no case of ${platform}`);
        else if (c && c.result !== s.result) add('case-result', label, `its result is ${s.result}, but its case ${spec.case} is ${c.result}: a case scenario carries the result of its case (STEPS.md 2.5)`);
      }
    }
    for (const c of r.cases) {
      if (!wantedCases.has(c.name)) {
        add('extra-case', `${c.name}${where}`, `spec/cases/ and spec/extra-cases/ hold no case of this name for ${platform}`);
        continue;
      }
      if (!RAN_AS_WRITTEN.includes(c.result)) add(`${c.result}-case`, `${c.name}${where}`, NOT_AS_WRITTEN[c.result]);
    }
  };
  entries(report, '');
  if (inProcess !== null) entries(inProcess, ' (in-process)');

  // --- cases: from the report alone ------------------------------------------------------------
  for (const name of expected.cases) {
    if (!reportedCases.has(name)) add('missing-case', name, 'the report does not hold this case');
  }

  // --- the red tests ------------------------------------------------------------------------
  // A failed scenario that is no device scenario, in a report of the device alone: no pull request
  // ran it on the device (STEPS.md 4.8), so `main` is where it shows. Marked `plain` for the summary.
  const hasDevice = expected.scenarios.some(isDevice);
  const failures = [];
  for (const [r, where] of [[report, ''], [inProcess, ' (in-process)']]) {
    if (r === null) continue;
    for (const s of r.scenarios) {
      if (s.result !== 'failed') continue;
      const lines = [];
      if (s.failedStep) lines.push(`step ${s.failedStep.index}: ${s.failedStep.text}`, ...s.failedStep.message.split('\n'));
      if (s.message) lines.push(...s.message.split('\n'));
      for (const a of s.artifacts ?? []) lines.push(`kept: ${a}`);
      const spec = wantedByKey.get(scenarioKey(s));
      const plain = inProcess === null && only === null && hasDevice && spec !== undefined && spec.kind === 'behaviour' && !isTiming(spec) && !isDevice(spec);
      failures.push({ entry: `scenario ${scenarioLabel(s)}${where}`, lines, plain });
    }
    for (const c of r.cases) {
      if (c.result !== 'failed') continue;
      const lines = (c.values ?? []).map((v) => `${v.field}: expected ${show(v.expected)}, actual ${show(v.actual)}, tolerance ${show(v.tolerance)}`);
      if (c.message) lines.push(...c.message.split('\n'));
      failures.push({ entry: `case ${c.name}${where}`, lines, plain: false });
    }
  }
  const onlyInProcess = inProcess === null ? 0 : inProcess.scenarios.filter((s) => !reported.has(scenarioKey(s))).length;
  const scenarios = report.scenarios.length + onlyInProcess;
  const counts = { scenarios, cases: report.cases.length, tests: scenarios + report.cases.length, expectedScenarios: wanted.length, expectedCases: expected.cases.length };
  if (inProcess !== null) Object.assign(counts, { fromDevice: report.scenarios.length, fromInProcess: onlyInProcess });
  return { findings, failures, counts };
}

/** The exit code of a verdict. */
export function exitCode({ findings, failures }) {
  if (findings.length) return EXIT.incomplete;
  return failures.length ? EXIT.red : EXIT.complete;
}

const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function verdictLine(verdict) {
  const { findings, failures, counts } = verdict;
  const runs = counts.fromDevice === undefined ? '' : `; ${count(counts.fromDevice, 'scenario')} from the device's report, ${counts.fromInProcess} from the in-process report`;
  const held = `${count(counts.scenarios, 'scenario')}, ${count(counts.cases, 'case')}${runs}`;
  const red = failures.length ? `${failures.length} of ${count(counts.tests, 'test')} failed` : null;
  if (findings.length) return `INCOMPLETE: ${count(findings.length, 'finding')}${red ? `; ${red}` : ''}`;
  if (red) return `COMPLETE, RED: ${red} (${held})`;
  return `COMPLETE: all ${count(counts.tests, 'test')} passed (${held})`;
}

const SUMMARY_ROWS = 200;
const PLAIN_HEADING = 'Failed on the device, and no device scenarios: a pull request did not run them on the device (STEPS.md 4.8):';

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
  const plain = verdict.failures.filter((f) => f.plain);
  if (plain.length) {
    out.push(PLAIN_HEADING, '');
    listed(plain, (f) => `- ${code(f.entry)}`);
  }
  return `${out.join('\n')}\n`;
}

const NO_COUNTS = { tests: 0, scenarios: 0, cases: 0 };

/**
 * The verdict on the text of a report file; text is null when the file cannot be read (why says
 * why). A report that is not in the format gives one finding per problem and is not compared.
 */
export function verdictOf(text, { platform, expected, commit = null, only = null, why = 'the file cannot be read', inProcess = undefined }) {
  const invalid = [];
  const read = (t, reason, name) => {
    if (t === null) {
      invalid.push({ code: 'invalid', entry: 'report', message: `${reason}: the run wrote no ${name}` });
      return null;
    }
    const { report, problems } = readReport(t);
    for (const p of problems) invalid.push({ code: 'invalid', entry: 'report', message: name === 'report' ? p : `the ${name}: ${p}` });
    return problems.length ? null : report;
  };
  const report = read(text, why, 'report');
  // inProcess: undefined without --in-process, else { text, why }
  const other = inProcess === undefined ? null : read(inProcess.text, inProcess.why ?? 'the file cannot be read', 'in-process report');
  if (invalid.length) return { report: null, findings: invalid, failures: [], counts: NO_COUNTS };
  return { report, inProcess: other, ...checkReport({ report, platform, expected, commit, only, inProcess: other }) };
}

/** What the check prints: the report's head, each finding, each failed test, the verdict. */
export function verdictLines(platform, verdict, { only = null, file = 'report' } = {}) {
  const out = [];
  const { report } = verdict;
  if (report) out.push(`report-check: ${file}: ${report.platform} at ${report.commit.slice(0, 12)}, parts ${report.parts.join(', ')}`);
  if (verdict.inProcess) out.push(`report-check: in-process: ${verdict.inProcess.platform} at ${verdict.inProcess.commit.slice(0, 12)}, parts ${verdict.inProcess.parts.join(', ')}`);
  for (const f of verdict.findings) out.push(`report-check: [${f.code}] ${f.entry === 'report' ? '' : `${f.entry}: `}${f.message}`);
  for (const f of verdict.failures) {
    out.push(`report-check: [failed] ${f.entry}`);
    for (const l of f.lines) out.push(`    ${l}`);
  }
  const plain = verdict.failures.filter((f) => f.plain).length;
  if (plain) out.push(`report-check: ${count(plain, 'failed scenario')} of these ${plain === 1 ? 'is no device scenario' : 'are no device scenarios'}: a pull request did not run ${plain === 1 ? 'it' : 'them'} on the device (STEPS.md 4.8)`);
  out.push(`report-check: ${platform}${only ? ` (${only} only)` : ''}: ${verdictLine(verdict)}`);
  return out;
}

async function main(argv) {
  const args = parseArgs(argv, { values: ['platform', 'report', 'only', 'commit', 'summary', 'in-process'] });
  if (!PLATFORMS.includes(args.platform)) throw new UsageError(`--platform must be one of ${PLATFORMS.join(', ')}`);
  if (!args.report) throw new UsageError('--report <file> is needed');
  if (args.only !== undefined && args.only !== 'cases') throw new UsageError('--only takes `cases`');
  const only = args.only ?? null;
  if (only !== null && args['in-process'] !== undefined) throw new UsageError('--in-process is for the whole report, not with --only cases');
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
  let inProcess;
  if (args['in-process'] !== undefined) {
    inProcess = { text: null };
    try {
      inProcess.text = readFileSync(args['in-process'], 'utf8');
    } catch (e) {
      inProcess.why = `${args['in-process']} cannot be read (${e.code ?? e.message})`;
    }
  }
  const verdict = verdictOf(text, { platform: args.platform, expected, commit, only, why, inProcess });
  for (const line of verdictLines(args.platform, verdict, { only, file: args.report })) console.log(line);
  if (args.summary) appendFileSync(args.summary, summaryMarkdown(args.platform, verdict, { only }));
  return exitCode(verdict);
}

run(main, import.meta.url);
