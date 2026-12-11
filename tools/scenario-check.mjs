#!/usr/bin/env node
// The scenario check of TEST-1. Trust-critical (PROJ-3).
//
// "The scenarios that run are exactly those in openspec/specs/": the check reads the feature files
// that a platform runs (for the web: the folder that playwright-bdd reads, which the generator
// tools/generate-features.mjs fills) with its own Gherkin reader (tools/lib/gherkin.mjs), not with
// the generator, and fails when the runnable copy of a scenario is
//   - missing: a scenario of the specs, not a manual check, has no copy;
//   - extra: a copy has no scenario in the specs (or a scenario has two copies);
//   - different: its feature (the capability), name, tags, or a step's keyword, text or data table
//     differs from what STEPS.md 2.7 says the copy holds (tools/lib/copies.mjs).
// It also fails on the format errors of STEPS.md 2.3 and 2.7 in the specs: a step that matches no
// pattern of STEPS.md section 6 or more than one, a data table where the pattern takes none or
// none where it takes one, a malformed data table, a duplicate scenario name in a file, a tag line
// not as 2.3 says, a keyword not in capitals or out of order, a case scenario that is not exactly
// the three steps of 2.5, and every line that tools/lib/specs.mjs cannot place. The steps of a
// manual check are plain English and are not matched (STEPS.md 2.6).
//
// What the runner itself runs. The feature files are what a runner reads, but a runner can still
// drop a scenario (a tag filter, a failure of playwright-bdd's generation, a test that is not
// collected). To catch that, give the check the runner's own list of tests as well:
//   cd web && npx bddgen && npx playwright test --list --reporter=json > ../build/playwright-list.json
//   node tools/scenario-check.mjs --platform web --list build/playwright-list.json build/features
// With --list, the check also fails when a scenario of the platform (tagged @web, not a manual
// check) is not in the list, when the list holds a test that is no such scenario, or when a test is
// listed twice in one Playwright project. A test's id is the title of its outermost describe (the
// feature, so the capability) and its own title (the scenario's name), as playwright-bdd makes
// them. The list may span several projects, such as the serial project of the @timing scenarios;
// a scenario must appear in at least one of them.
//
// Usage: node tools/scenario-check.mjs [--root <repository root>] [--platform <p> --list <json>] [<features-dir>]
//        (defaults: the current directory; build/features, relative to the root)
// Exit status: 0 pass, 1 fail, 2 could not run.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { isAbsolute, join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { copiesOf } from './lib/copies.mjs';
import { gherkinCells, parseFeature } from './lib/gherkin.mjs';
import {
  allScenarios,
  byCodeUnits,
  caseNameOf,
  PLATFORM_TAGS,
  readCapabilities,
  tagLineProblem,
} from './lib/specs.mjs';
import { matchStep, readVocabulary } from './lib/steps.mjs';

/** The three steps of a case scenario (STEPS.md 2.5), after its case's name. */
const CASE_STEPS = ['WHEN the case runs', 'THEN the result of the case is as expected'];

/** Format problems of the specs: [{ file, line, message }]. */
export function formatProblems(capabilities, vocabulary) {
  const problems = capabilities.flatMap((c) => c.problems);
  for (const c of capabilities) {
    for (const s of allScenarios([c])) {
      const at = (line, message) => problems.push({ file: c.file, line, message });
      const tags = tagLineProblem(s);
      if (tags) at(s.line, tags);
      if (s.manual) continue; // plain English (STEPS.md 2.6)
      for (const step of s.steps) {
        const hits = matchStep(vocabulary, step.text);
        if (hits.length !== 1) {
          const which =
            hits.length === 0 ? 'no pattern' : `${hits.length} patterns (steps ${hits.map((h) => h.num).join(', ')})`;
          at(step.line, `the step "${step.text}" matches ${which} of STEPS.md section 6`);
        } else if (hits[0].table !== (step.rows !== null)) {
          at(
            step.line,
            hits[0].table
              ? `the step "${step.text}" needs a data table`
              : `the step "${step.text}" takes no data table`,
          );
        }
      }
      if (caseNameOf(s)) {
        const form = s.steps.map((step) => `${step.keyword} ${step.text}`);
        if (
          form.length !== 3 ||
          !form[0].startsWith('GIVEN the case `') ||
          form[1] !== CASE_STEPS[0] ||
          form[2] !== CASE_STEPS[1]
        ) {
          at(s.line, 'a case scenario has exactly the three steps of STEPS.md 2.5');
        }
      }
    }
  }
  return problems;
}

/** Every .feature file under a folder, as paths relative to it, sorted. */
function featureFiles(dir) {
  const files = [];
  const walk = (sub) => {
    for (const e of readdirSync(join(dir, sub), { withFileTypes: true })) {
      const path = sub ? `${sub}/${e.name}` : e.name;
      if (e.isDirectory()) walk(path);
      else if (e.name.endsWith('.feature')) files.push(path);
    }
  };
  walk('');
  return files.sort(byCodeUnits);
}

const tableOf = (rows) => (rows === null ? null : rows.map(gherkinCells));
const showTable = (table) => (table === null ? 'no table' : table.map((r) => `| ${r.join(' | ')} |`).join(' '));
const sorted = (tags) => [...tags].sort(byCodeUnits);

/** How a copy differs from what it should be, or [] when it does not. */
function differences(expected, actual) {
  const out = [];
  if (sorted(expected.tags).join(' ') !== sorted(actual.tags).join(' ')) {
    out.push(`its tags are "${actual.tags.join(' ')}", expected "${expected.tags.join(' ')}"`);
  }
  if (new Set(actual.tags).size !== actual.tags.length) out.push(`a tag occurs twice in "${actual.tags.join(' ')}"`);
  const count = Math.max(expected.steps.length, actual.steps.length);
  for (let i = 0; i < count; i += 1) {
    const e = expected.steps[i];
    const a = actual.steps[i];
    if (!e || !a) {
      out.push(
        e ? `step ${i + 1} "${e.keyword} ${e.text}" is missing` : `step ${i + 1} "${a.keyword} ${a.text}" is extra`,
      );
      continue;
    }
    if (e.keyword !== a.keyword || e.text !== a.text) {
      out.push(`step ${i + 1} is "${a.keyword} ${a.text}", expected "${e.keyword} ${e.text}"`);
    }
    const eTable = tableOf(e.rows);
    if (JSON.stringify(eTable) !== JSON.stringify(a.table)) {
      out.push(`the table of step ${i + 1} is ${showTable(a.table)}, expected ${showTable(eTable)}`);
    }
  }
  return out;
}

/**
 * Compares the copies in a folder of feature files with the specs.
 * Returns [{ kind: 'missing'|'extra'|'different'|'feature file', id, message }].
 */
export function compareCopies(capabilities, vocabulary, featuresDir) {
  const expected = new Map();
  for (const c of capabilities)
    for (const copy of copiesOf(c, vocabulary)) expected.set(`${copy.capability}/${copy.name}`, copy);
  const problems = [];
  const seen = new Map(); // id -> where its first copy is
  for (const path of featureFiles(featuresDir)) {
    const parsed = parseFeature(readFileSync(join(featuresDir, path), 'utf8'), path);
    for (const p of parsed.problems)
      problems.push({ kind: 'feature file', id: `${p.file}:${p.line}`, message: p.message });
    for (const s of parsed.scenarios) {
      const id = `${parsed.feature}/${s.name}`;
      const where = `${path}:${s.line}`;
      if (seen.has(id)) {
        problems.push({ kind: 'extra', id, message: `a second copy at ${where} (the first at ${seen.get(id)})` });
        continue;
      }
      seen.set(id, where);
      const e = expected.get(id);
      if (!e)
        problems.push({
          kind: 'extra',
          id,
          message: `at ${where}: no such scenario (or a manual check) in openspec/specs/`,
        });
      else for (const d of differences(e, s)) problems.push({ kind: 'different', id, message: `at ${where}: ${d}` });
    }
  }
  for (const id of expected.keys())
    if (!seen.has(id)) problems.push({ kind: 'missing', id, message: 'no runnable copy' });
  return problems;
}

/**
 * Compares Playwright's list of tests (`--list --reporter=json`) with the platform's scenarios.
 * Returns [{ kind, id, message }] as compareCopies does.
 */
export function compareRunnerList(capabilities, platform, list) {
  const expected = new Set(
    allScenarios(capabilities)
      .filter((s) => !s.manual && s.tags.includes(`@${platform}`))
      .map((s) => `${s.capability}/${s.name}`),
  );
  const problems = [];
  for (const e of list.errors ?? [])
    problems.push({ kind: 'runner', id: 'list', message: `the runner reported: ${e.message ?? JSON.stringify(e)}` });
  const listed = new Map(); // id -> projects, with repeats
  const walk = (suite, describes) => {
    for (const spec of suite.specs ?? []) {
      const id = `${describes[0] ?? ''}/${spec.title}`;
      const projects = (spec.tests ?? []).map((t) => t.projectName ?? '');
      listed.set(id, [...(listed.get(id) ?? []), ...(projects.length > 0 ? projects : [''])]);
    }
    for (const child of suite.suites ?? []) walk(child, [...describes, child.title]);
  };
  // The top-level suites are the test files; the suites inside them are the describes.
  for (const file of list.suites ?? []) {
    for (const spec of file.specs ?? [])
      problems.push({ kind: 'extra', id: spec.title, message: `a test outside a feature in ${file.title}` });
    for (const child of file.suites ?? []) walk(child, [child.title]);
  }
  for (const [id, projects] of listed) {
    if (!expected.has(id))
      problems.push({
        kind: 'extra',
        id,
        message: `listed by the runner, but no ${platform} scenario of openspec/specs/`,
      });
    const twice = projects.filter((p, i) => projects.indexOf(p) !== i);
    if (twice.length > 0) problems.push({ kind: 'extra', id, message: `listed twice in the project "${twice[0]}"` });
  }
  for (const id of expected)
    if (!listed.has(id)) problems.push({ kind: 'missing', id, message: "not in the runner's list of tests" });
  return problems;
}

function main(argv) {
  const args = [...argv];
  const option = (name) => {
    const i = args.indexOf(name);
    return i < 0 ? null : (args.splice(i, 2)[1] ?? '');
  };
  const root = option('--root') ?? '.';
  const platform = option('--platform');
  const listFile = option('--list');
  const usage = 'usage: node tools/scenario-check.mjs [--root <dir>] [--platform <p> --list <json>] [<features-dir>]';
  if (
    args.length > 1 ||
    args.some((a) => a.startsWith('-')) ||
    root === '' ||
    (platform === null) !== (listFile === null) ||
    (platform !== null && !PLATFORM_TAGS.includes(`@${platform}`))
  ) {
    console.error(usage);
    return 2;
  }
  const featuresArg = args[0] ?? 'build/features';
  const resolve = (p) => (isAbsolute(p) ? p : join(root, p));
  const featuresDir = resolve(featuresArg);

  let capabilities;
  let format;
  let copies;
  let list = [];
  try {
    if (!existsSync(featuresDir) || !statSync(featuresDir).isDirectory())
      throw new Error(`no folder ${featuresArg}: run tools/generate-features.mjs first`);
    const vocabulary = readVocabulary(root);
    capabilities = readCapabilities(root);
    format = formatProblems(capabilities, vocabulary);
    copies = compareCopies(capabilities, vocabulary, featuresDir);
    if (listFile !== null)
      list = compareRunnerList(capabilities, platform, JSON.parse(readFileSync(resolve(listFile), 'utf8')));
  } catch (e) {
    console.error(`scenario-check: cannot run: ${e.message}`);
    return 2;
  }

  const scenarios = allScenarios(capabilities);
  const runnable = scenarios.filter((s) => !s.manual).length;
  console.log(
    `scenario-check (TEST-1): ${capabilities.length} capability file(s), ${scenarios.length} scenario(s), ` +
      `${runnable} runnable; copies in ${relative(root, featuresDir) || '.'}` +
      (listFile ? `; runner list ${listFile} (${platform})` : ''),
  );
  for (const p of format) console.log(`  format: ${p.file}:${p.line}: ${p.message}`);
  for (const p of [...copies, ...list]) console.log(`  ${p.kind}: ${p.id}: ${p.message}`);
  const total = format.length + copies.length + list.length;
  if (total === 0) {
    console.log('scenario-check: PASS, every runnable scenario has exactly one copy, as written');
    return 0;
  }
  console.log(
    `scenario-check: FAIL, ${format.length} format problem(s), ${copies.length + list.length} copy problem(s)`,
  );
  return 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exitCode = main(process.argv.slice(2));
