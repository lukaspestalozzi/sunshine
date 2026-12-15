#!/usr/bin/env node
// Runs the scenarios (D6.2, QA-1): writes the runnable copies of the specs' scenarios, the list of
// the step files and the builds that are missing or out of date, and starts Playwright Test with
// tests/harness/playwright.config.ts. Trust-critical (QA-8).
//
//   node scripts/scenarios.mjs                       the whole suite; writes reports/shard-1.json
//   node scripts/scenarios.mjs --shard <n>/<m>       shard n of m (DX-4); writes reports/shard-<n>.json
//   node scripts/scenarios.mjs --name "<scenario>"   the scenarios of exactly this name (DX-2)
//   node scripts/scenarios.mjs --rule <ID>           the scenarios of a rule, e.g. VIEW-11
//   node scripts/scenarios.mjs --capability <name>   the scenarios of a capability
//   node scripts/scenarios.mjs --failed              the scenarios that the parts in reports/ hold as not passed
//   node scripts/scenarios.mjs --case [...]          the case runner (scripts/cases.mjs) with the arguments after it
//   node scripts/scenarios.mjs --selftest            the self-test against the stub page; outside the report
//       [--feature <name>]                           only tests/selftest/<name>.feature
//       [--complete]                                 fails unless every web step of the vocabulary has a
//                                                    definition and ran in the self-test at least once
//   --workers <n>                                    Playwright's workers; with every form above
//   -- <arguments>                                   passed on to Playwright Test, e.g. -- --headed
//
// A targeted run (--name, --rule, --capability, --failed) writes reports/targeted.json: a part like
// any other, which is not complete and is not checked (docs/test-report.md section 6). The timing
// scenarios run alone with scripts/timing.mjs; a targeted run takes them along when it names them.
//
// Exit codes: 0 every scenario that ran passed; 1 a scenario failed, or the self-test found a
// fault; 2 the command could not run.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dealShards, parseShard, scenarioId, scenariosOf, shardable, weightsOfRepository } from './shards.mjs';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPOSITORY = path.resolve(WEB, '..');
const FEATURES = path.join(WEB, 'tests', '.features');
const CACHE = path.join(WEB, 'tests', '.cache');
const REPORTS = path.join(WEB, 'reports');

export class UsageError extends Error {}

/** Reads the arguments of this script. */
export function parseArgs(argv) {
  const out = {
    selftest: false,
    complete: false,
    failed: false,
    caseRun: null,
    feature: null,
    name: null,
    rule: null,
    capability: null,
    shard: null,
    workers: null,
    passOn: [],
  };
  const value = (i) => {
    if (argv[i + 1] === undefined || argv[i + 1].startsWith('--')) throw new UsageError(`${argv[i]} needs a value`);
    return argv[i + 1];
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') {
      out.passOn = argv.slice(i + 1);
      break;
    }
    if (a === '--case') {
      out.caseRun = argv.slice(i + 1);
      break;
    }
    if (a === '--selftest' || a === '--complete' || a === '--failed') out[a.slice(2)] = true;
    else if (a === '--feature' || a === '--name' || a === '--rule' || a === '--capability')
      out[a.slice(2)] = value(i++);
    else if (a === '--shard') {
      try {
        out.shard = parseShard(value(i++));
      } catch (error) {
        throw new UsageError(error.message);
      }
    } else if (a === '--workers') {
      out.workers = value(i++);
      if (!/^[1-9]\d*$/.test(out.workers)) throw new UsageError('--workers is a whole number from 1');
    } else throw new UsageError(`unknown argument ${a}`);
  }
  const targeted = [out.name, out.rule, out.capability].filter((v) => v !== null).length + (out.failed ? 1 : 0);
  if (out.selftest && (targeted > 0 || out.shard !== null))
    throw new UsageError('--selftest goes with --feature and --complete only');
  if (!out.selftest && (out.feature !== null || out.complete))
    throw new UsageError('--feature and --complete go with --selftest');
  if (out.complete && out.feature !== null)
    throw new UsageError('--complete needs the whole self-test, without --feature');
  if (targeted > 1) throw new UsageError('give one of --name, --rule, --capability and --failed');
  if (targeted > 0 && out.shard !== null) throw new UsageError('--shard goes with the whole suite only');
  return out;
}

/**
 * The scenarios that a run of the suite holds as not passed: of the report parts given, oldest first, the
 * last word on each scenario counts. Returns their `scenarioId`s.
 */
export function notPassed(parts) {
  const last = new Map();
  for (const part of parts) for (const s of part.scenarios ?? []) last.set(scenarioId(s), s.result);
  return [...last].filter(([, result]) => result !== 'passed').map(([id]) => id);
}

/**
 * What a run of the generated scenarios holds. `scenarios` is every scenario of the feature files as
 * `{ capability, name, tags }`; `failedIds` what `--failed` found. Returns the part's name and the scenarios
 * that run as `scenarioId`s, or null for every scenario of the suite.
 */
export function selection(scenarios, options, weights, failedIds = []) {
  const runnable = scenarios.filter((s) => !s.tags.includes('@case'));
  const pick = (which, what) => {
    const found = runnable.filter(which);
    if (found.length === 0)
      throw new UsageError(`no scenario of the website ${what}; a case scenario runs with --case`);
    return { part: 'targeted', select: found.map(scenarioId) };
  };
  if (options.name !== null) return pick((s) => s.name === options.name, `has the name "${options.name}"`);
  if (options.rule !== null)
    return pick((s) => s.tags.includes(`@${options.rule}`), `belongs to the rule ${options.rule}`);
  if (options.capability !== null)
    return pick((s) => s.capability === options.capability, `is of the capability ${options.capability}`);
  if (options.failed) {
    const ids = new Set(failedIds);
    return pick((s) => ids.has(scenarioId(s)), 'is held as not passed by a part in web/reports/');
  }
  if (options.shard !== null) {
    const shards = dealShards(shardable(scenarios), weights, options.shard.m);
    return { part: `shard-${options.shard.n}`, select: shards[options.shard.n - 1].map(scenarioId) };
  }
  return { part: 'shard-1', select: null };
}

// --- what a run needs before it starts -------------------------------------------------------------

const run = (command, args, options = {}) => spawnSync(command, args, { cwd: WEB, stdio: 'inherit', ...options });

function generateFeatures() {
  const done = run(process.execPath, [
    path.join(REPOSITORY, 'tools', 'spec', 'generate.mjs'),
    '--platform',
    'web',
    '--out',
    FEATURES,
  ]);
  if (done.status !== 0) throw new Error('the feature files could not be generated (tools/spec/generate.mjs)');
}

/** Writes tests/.cache/steps.ts: one import per file of tests/steps/, so that a step package adds its file
 *  and nothing else. */
export function stepIndex(names) {
  const files = names
    .filter((name) => /\.ts$/.test(name) && !/\.test\.ts$/.test(name) && !/\.d\.ts$/.test(name))
    .sort();
  return `// Written by web/scripts/scenarios.mjs before a run: the step files of web/tests/steps/. Not committed.\n${files
    .map((name) => `import '../steps/${name}';\n`)
    .join('')}`;
}

function writeStepIndex() {
  mkdirSync(CACHE, { recursive: true });
  const file = path.join(CACHE, 'steps.ts');
  const text = stepIndex(readdirSync(path.join(WEB, 'tests', 'steps')));
  if (!existsSync(file) || readFileSync(file, 'utf8') !== text) writeFileSync(file, text);
}

/** The time of the newest file under the paths; folders of builds and of tools are left out. */
function newest(paths) {
  let latest = 0;
  const visit = (file) => {
    let stat;
    try {
      stat = statSync(file);
    } catch {
      return;
    }
    if (!stat.isDirectory()) latest = Math.max(latest, stat.mtimeMs);
    else if (!['node_modules', 'dist', '.cache', '.features'].includes(path.basename(file))) {
      for (const name of readdirSync(file)) visit(path.join(file, name));
    }
  };
  for (const p of paths) visit(p);
  return latest;
}

/** Builds what the run loads when it is missing or older than its sources: the website, or the stub page. */
function ensureBuilt(stub) {
  const shared = [
    path.join(WEB, 'package.json'),
    path.join(WEB, 'pnpm-lock.yaml'),
    path.join(REPOSITORY, 'openspec', 'STEPS.md'),
  ];
  const output = path.join(WEB, stub ? 'tests/stub/dist' : 'dist', 'index.html');
  const sources = stub
    ? [
        path.join(WEB, 'src', 'platform'),
        path.join(WEB, 'src', 'testhook'),
        path.join(WEB, 'src', 'core'),
        path.join(WEB, 'tests', 'stub'),
        path.join(WEB, 'vite.stub.config.ts'),
      ]
    : [
        path.join(WEB, 'src'),
        path.join(WEB, 'public'),
        path.join(WEB, 'index.html'),
        path.join(WEB, 'vite.config.ts'),
        path.join(WEB, 'scripts', 'notices.mjs'),
      ];
  if (existsSync(output) && statSync(output).mtimeMs >= newest([...sources, ...shared])) return;
  console.log(
    stub ? 'scenarios: building the stub page (pnpm build:stub)' : 'scenarios: building the website (pnpm build)',
  );
  const vite = path.join(WEB, 'node_modules', 'vite', 'bin', 'vite.js');
  if (!stub && run(process.execPath, [path.join(WEB, 'scripts', 'notices.mjs')]).status !== 0)
    throw new Error('the licence notices could not be written');
  const built = run(process.execPath, stub ? [vite, 'build', '--config', 'vite.stub.config.ts'] : [vite, 'build']);
  if (built.status !== 0) throw new Error(stub ? 'the stub page could not be built' : 'the website could not be built');
}

/** Starts Playwright Test for one run; returns its exit code. */
function playwright(spec, projects, options) {
  mkdirSync(CACHE, { recursive: true });
  const file = path.join(CACHE, `run-${process.pid}-${spec.mode}.json`);
  writeFileSync(file, JSON.stringify(spec));
  const args = [
    path.join(WEB, 'node_modules', '@playwright', 'test', 'cli.js'),
    'test',
    '--config',
    path.join(WEB, 'tests', 'harness', 'playwright.config.ts'),
    '--pass-with-no-tests',
    ...projects.flatMap((name) => ['--project', name]),
    ...(options.workers === null ? [] : ['--workers', options.workers]),
    ...options.passOn,
  ];
  try {
    const done = run(process.execPath, args, { env: { ...process.env, SUNSHINE_RUN: file } });
    return done.status ?? 1;
  } finally {
    rmSync(file, { force: true });
  }
}

/** The parts in web/reports/, oldest first; a file that is no report is left out. */
function reportParts() {
  let names = [];
  try {
    names = readdirSync(REPORTS);
  } catch {
    return [];
  }
  return names
    .filter((name) => name.endsWith('.json'))
    .map((name) => path.join(REPORTS, name))
    .sort((a, b) => statSync(a).mtimeMs - statSync(b).mtimeMs)
    .flatMap((file) => {
      try {
        const report = JSON.parse(readFileSync(file, 'utf8'));
        return Array.isArray(report.scenarios) ? [report] : [];
      } catch {
        return [];
      }
    });
}

/**
 * What the self-test's probe shows (D6.2): the scenarios tagged `@report-probe` ran apart and failed as
 * written; the part must hold each as failed, naming the step of its `@fails-at-<n>` by position and text.
 * Returns the faults found.
 */
export function probeFaults(features, part) {
  const faults = [];
  const entries = new Map((part?.scenarios ?? []).map((s) => [scenarioId(s), s]));
  for (const feature of features) {
    for (const scenario of feature.scenarios) {
      if (!scenario.tags.includes('@report-probe')) continue;
      const label = `${feature.name}: ${scenario.name}`;
      const n = Number(/^@fails-at-(\d+)$/.exec(scenario.tags.find((t) => t.startsWith('@fails-at-')) ?? '')?.[1]);
      const step = scenario.steps[n - 1];
      const entry = entries.get(scenarioId({ capability: feature.name, name: scenario.name }));
      if (step === undefined)
        faults.push(`${label}: a scenario tagged @report-probe names its failing step with @fails-at-<n>`);
      else if (entry === undefined) faults.push(`${label}: the part does not hold the scenario`);
      else if (entry.result !== 'failed')
        faults.push(`${label}: the part holds the scenario as ${entry.result}, not as failed`);
      else if (entry.failedStep?.index !== n || entry.failedStep?.text !== step.text) {
        faults.push(
          `${label}: the part names step ${entry.failedStep?.index} "${entry.failedStep?.text}" as failed, not step ${n} "${step.text}"`,
        );
      } else if (!entry.failedStep.message) faults.push(`${label}: the failing step has no message`);
    }
  }
  return faults;
}

async function selftest(options) {
  const { readFeatures } = await import('../tests/harness/gherkin.ts');
  const { completeness, readRecords } = await import('../tests/harness/selftest.ts');
  const { webStepNumbers } = await import('../tests/harness/vocabulary.ts');
  if (options.feature !== null && !existsSync(path.join(WEB, 'tests', 'selftest', `${options.feature}.feature`))) {
    throw new UsageError(`there is no feature file tests/selftest/${options.feature}.feature`);
  }
  ensureBuilt(true);
  const records = path.join(CACHE, 'selftest');
  rmSync(records, { recursive: true, force: true });
  mkdirSync(records, { recursive: true });
  const base = { part: null, report: null, select: null, feature: options.feature, records };
  let code = playwright({ ...base, mode: 'selftest' }, ['selftest'], options);

  // The probe: scenarios that fail as written, and the part that the reporter writes of them.
  const all = readFeatures(path.join(WEB, 'tests', 'selftest'));
  const features =
    options.feature === null ? all : all.filter((f) => path.basename(f.file, '.feature') === options.feature);
  if (features.some((f) => f.scenarios.some((s) => s.tags.includes('@report-probe')))) {
    const report = path.join(records, 'probe.json');
    console.log(
      '\nselftest: the probe; its scenarios fail as written, and their report part is read (no failure is printed)',
    );
    const probe = playwright({ ...base, mode: 'probe', part: 'probe', report }, ['selftest'], {
      ...options,
      passOn: ['--reporter', path.join(WEB, 'tests', 'harness', 'reporter.ts'), ...options.passOn],
    });
    let part = null;
    try {
      part = JSON.parse(readFileSync(report, 'utf8'));
    } catch {
      // No part: every probe scenario is a fault below.
    }
    const faults = probeFaults(features, part);
    if (probe === 0) faults.push('the probe passed: a scenario that fails must fail the run');
    for (const fault of faults) console.error(`selftest: [probe] ${fault}`);
    if (faults.length > 0) code = 1;
    else console.log('selftest: the report part names the failing step of each probe scenario');
  }

  // What each expected failure said, for whoever wants to see that a step failed for its scenario's reason.
  const expected = readRecords(records)
    .flatMap((record) => record.expected ?? [])
    .sort((a, b) => (a.scenario < b.scenario ? -1 : a.scenario > b.scenario ? 1 : 0));
  const expectedFile = path.join(records, 'expected-failures.txt');
  writeFileSync(
    expectedFile,
    expected.map((e) => `${e.scenario}\n  ${e.step}\n  ${e.message.split('\n').join('\n  ')}\n`).join('\n'),
  );
  console.log(
    `selftest: ${expected.length} steps failed as their scenarios expect; their messages: ${path.relative(REPOSITORY, expectedFile)}`,
  );

  const { undefinedSteps, notRun } = completeness(webStepNumbers(), readRecords(records));
  const total = webStepNumbers().length;
  console.log(
    `selftest: ${total - undefinedSteps.length} of the ${total} web steps have a definition; ` +
      `${total - undefinedSteps.length - notRun.length} ran in this self-test`,
  );
  if (options.complete) {
    if (undefinedSteps.length > 0)
      console.error(`selftest: [complete] steps without a web definition: ${undefinedSteps.join(', ')}`);
    if (notRun.length > 0)
      console.error(`selftest: [complete] steps that did not run in the self-test: ${notRun.join(', ')}`);
    if (undefinedSteps.length + notRun.length > 0) code = code || 1;
  }
  return code;
}

async function main(argv) {
  const options = parseArgs(argv);
  if (options.caseRun !== null) {
    const cases = path.join(WEB, 'scripts', 'cases.mjs');
    if (!existsSync(cases)) throw new Error('the case runner is not there (web/scripts/cases.mjs)');
    return run(process.execPath, [cases, ...options.caseRun]).status ?? 1;
  }
  generateFeatures();
  writeStepIndex();
  if (options.selftest) return selftest(options);

  const { readFeatures } = await import('../tests/harness/gherkin.ts');
  const scenarios = scenariosOf(readFeatures(FEATURES));
  const { part, select } = selection(
    scenarios,
    options,
    weightsOfRepository(),
    options.failed ? notPassed(reportParts()) : [],
  );
  ensureBuilt(false);
  const targeted = part === 'targeted';
  console.log(`scenarios: ${select === null ? 'the whole suite' : `${select.length} scenarios`}, part ${part}`);
  return playwright(
    { mode: 'scenarios', part, report: path.join(REPORTS, `${part}.json`), select, feature: null, records: null },
    // A targeted run takes a timing scenario along when it names one.
    targeted ? ['chromium', 'firefox', 'webkit', 'timing'] : ['chromium', 'firefox', 'webkit'],
    options,
  );
}

/** For scripts/timing.mjs: the timing scenarios, one after another; writes reports/timing.json. */
export function runTiming(passOn = []) {
  generateFeatures();
  writeStepIndex();
  ensureBuilt(false);
  return playwright(
    {
      mode: 'timing',
      part: 'timing',
      report: path.join(REPORTS, 'timing.json'),
      select: null,
      feature: null,
      records: null,
    },
    ['timing'],
    { workers: '1', passOn },
  );
}

/** Runs a script's main function and turns what it throws into the exit code 2. */
export async function exitWith(main) {
  try {
    process.exitCode = await main();
  } catch (error) {
    console.error(`${error instanceof UsageError ? 'usage error' : 'error'}: ${error.message}`);
    process.exitCode = 2;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await exitWith(() => main(process.argv.slice(2)));
}
