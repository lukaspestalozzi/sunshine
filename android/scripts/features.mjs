#!/usr/bin/env node
// The scenarios' compile for the Android harness (design D6.2, QA-1). Trust-critical (QA-8): it
// decides which step definition each step of each scenario runs.
//
//   node android/scripts/features.mjs [--root <repository>]
//
// 1. Runs the shared generator, `node tools/spec/generate.mjs --platform android`, into
//    android/build/features/ (the runnable copies of STEPS.md 2.7).
// 2. Reads every copy and every hand-written feature file of the self-test
//    (android/harness/src/main/assets/selftest/*.feature), and compiles each step with the shared
//    `loadVocabulary` and `matchStep` of tools/spec/lib/steps-doc.mjs: the step's number, its
//    settle flag, and its parameters as the shared matcher captured them. A step that matches no
//    row of section 6, or more than one, or one row in two readings, fails the compile, and so
//    does a step that section 6 does not give Android.
// 3. Writes android/build/scenarios.json (the generated copies) and android/build/selftest.json
//    (the self-test's files). The Kotlin runner reads only these: it holds no Gherkin parser and
//    no pattern matcher, so a step can only mean the row that the shared tool matched.
//
// Each file also holds the Android steps of the vocabulary (for `selftest --complete`), the commit
// that is tested (`git rev-parse HEAD`, for the report part), a run id that is new at every
// compile (the JVM's forks of one run write one part together), and for every scenario that the
// JVM's suite `scenarios` runs its shard for each count of shards from 1 to MAX_SHARDS
// (android/scripts/shards.mjs, by android/harness/weights.json).
// Each scenario of scenarios.json also says whether it is a device scenario (`device`, STEPS.md
// 4.8), copied from the shared listing `node tools/spec/list.mjs --platform android`.
//
// Exit codes: 0 compiled and written; 1 a step or a file does not compile (each problem on a
// line, nothing written); 2 the command could not run.

import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { assignShards, readWeights } from './shards.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ANDROID = path.resolve(HERE, '..');
export const ROOT = path.resolve(ANDROID, '..');

/** The format of the compiled files; the Kotlin reader (run/Compiled.kt) refuses another. */
export const FORMAT = 1;
/** Shards are precomputed for 1 to this many shards. */
export const MAX_SHARDS = 16;

const KEYWORDS = ['Given', 'When', 'Then', 'And'];

export class CompileError extends Error {
  constructor(problems) {
    super(`the scenarios do not compile:\n- ${problems.join('\n- ')}`);
    this.problems = problems;
  }
}

/** The shared vocabulary's code, loaded from the repository that is compiled. */
async function sharedTools(root) {
  const lib = path.join(root, 'tools', 'spec', 'lib', 'steps-doc.mjs');
  return import(pathToFileURL(lib).href);
}

/** Unescapes a cell of a data table: `\|` stands for `|` (STEPS.md 2.3). */
function cellText(cell) {
  return cell.replaceAll('\\|', '|');
}

/** Splits one table line into its cells, or null (the same rule as tools/spec/lib/markdown.mjs). */
export function tableCells(line) {
  const t = line.trim();
  if (t.length < 2 || !t.startsWith('|') || !t.endsWith('|') || t.endsWith('\\|')) return null;
  const cells = [];
  let cur = '';
  for (let i = 1; i < t.length; i++) {
    const c = t[i];
    if (c === '\\' && t[i + 1] === '|') {
      cur += '\\|';
      i++;
      continue;
    }
    if (c === '|') {
      cells.push(cellText(cur.trim()));
      cur = '';
      continue;
    }
    cur += c;
  }
  return cells;
}

/**
 * Reads a feature file in the form that the generator writes (tools/spec/README.md): `Feature:`,
 * then scenarios of a tag line, `Scenario:`, steps and data table lines. Hand-written self-test
 * files may indent their lines, and may put `# fails with: <text>` before a scenario's tag line:
 * the sentence that its `@fails-at-<n>` step must fail with. Other comments and blank lines are
 * ignored. Returns { feature, scenarios: [{ name, tags, line, failsWith, steps: [{ keyword, text,
 * line, table }] }] }; throws CompileError.
 */
export function parseFeature(text, file) {
  const problems = [];
  const lines = text.split('\n');
  let feature = null;
  const scenarios = [];
  let tags = null;
  let tagLine = 0;
  let failsWith = null;
  let current = null;
  let lastStep = null;
  lines.forEach((raw, i) => {
    const n = i + 1;
    const line = raw.trim();
    const where = `${file}:${n}`;
    if (line === '') {
      lastStep = null;
      return;
    }
    if (line.startsWith('#')) {
      const m = line.match(/^#\s*fails with:\s*(.+)$/);
      if (m) {
        if (failsWith !== null) problems.push(`${where}: a second "# fails with:" before one scenario`);
        failsWith = m[1].trim();
      }
      return;
    }
    if (line.startsWith('Feature:')) {
      if (feature !== null) problems.push(`${where}: a second Feature line`);
      feature = line.slice('Feature:'.length).trim();
      if (!feature) problems.push(`${where}: a Feature without a name`);
      return;
    }
    if (line.startsWith('@')) {
      if (tags !== null) problems.push(`${where}: two tag lines before one scenario`);
      tags = line.split(/\s+/);
      for (const t of tags) if (!/^@\S+$/.test(t)) problems.push(`${where}: "${t}" is no tag`);
      tagLine = n;
      return;
    }
    if (line.startsWith('Scenario:')) {
      const name = line.slice('Scenario:'.length).trim();
      if (feature === null) problems.push(`${where}: a scenario before the Feature line`);
      if (!name) problems.push(`${where}: a scenario without a name`);
      if (tags === null) problems.push(`${where}: the scenario "${name}" has no tag line`);
      current = { name, tags: tags ?? [], line: n, tagLine, failsWith, steps: [] };
      scenarios.push(current);
      tags = null;
      failsWith = null;
      lastStep = null;
      return;
    }
    if (line.startsWith('|')) {
      const cells = tableCells(line);
      if (cells === null) problems.push(`${where}: a table line that does not start and end with "|"`);
      else if (lastStep === null) problems.push(`${where}: a table line that follows no step`);
      else lastStep.table.push(cells);
      return;
    }
    const m = line.match(/^(\S+) (.+)$/);
    if (m && KEYWORDS.includes(m[1])) {
      if (current === null) problems.push(`${where}: a step outside a scenario`);
      else {
        lastStep = { keyword: m[1], text: m[2], line: n, table: [] };
        current.steps.push(lastStep);
      }
      return;
    }
    problems.push(`${where}: cannot read "${line}"`);
  });
  if (tags !== null) problems.push(`${file}: a tag line without its scenario at the end`);
  if (feature === null) problems.push(`${file}: no Feature line`);
  const names = new Set();
  for (const sc of scenarios) {
    if (names.has(sc.name)) problems.push(`${file}:${sc.line}: the scenario name "${sc.name}" is used twice`);
    names.add(sc.name);
    if (sc.steps.length === 0) problems.push(`${file}:${sc.line}: the scenario "${sc.name}" has no step`);
  }
  if (problems.length) throw new CompileError(problems);
  return { feature, scenarios };
}

/**
 * Lays a reading of the shared matcher over the pattern's nodes: `args`, one per parameter of the
 * pattern in order (null where its optional part is absent), `alts`, one per alternative in order
 * (the word written, or null), and `opts`, one per optional part in order (whether it is written).
 */
export function structure(nodes, captures) {
  let i = 0;
  const args = [];
  const alts = [];
  const opts = [];
  const take = (kind) => {
    const c = captures[i++];
    if (c === undefined || !(kind in c)) throw new Error(`the reading does not fit the pattern at capture ${i}`);
    return c;
  };
  const walk = (list, present) => {
    for (const node of list) {
      if (node.t === 'lit') continue;
      if (node.t === 'alt') alts.push(present ? take('alt').alt : null);
      else if (node.t === 'param') {
        if (present) {
          const c = take('type');
          args.push({ type: c.type, text: c.text });
        } else args.push(null);
      } else if (node.t === 'opt') {
        const written = present ? take('opt').opt : false;
        opts.push(written);
        walk(node.nodes, written);
      }
    }
  };
  walk(nodes, true);
  if (i !== captures.length) throw new Error(`the reading has ${captures.length - i} captures more than the pattern`);
  return { args, alts, opts };
}

/** Compiles one step against the vocabulary: { number, settle, args, alts, opts } or a problem. */
export function compileStep(tools, vocabulary, text, platform = 'android') {
  const hits = tools.matchStep(vocabulary, text);
  if (hits.length === 0) return { problem: `matches no step of openspec/STEPS.md section 6` };
  if (hits.length > 1) return { problem: `matches ${hits.length} steps (${hits.map((h) => h.step.number).join(', ')}): no step text may match two (STEPS.md 3.1)` };
  const [{ step, readings }] = hits;
  if (readings.length > 1) return { problem: `matches step ${step.number} in ${readings.length} readings (STEPS.md 3.1)` };
  if (!step.on.includes(platform)) return { problem: `step ${step.number} is not available on ${platform} (its On column: ${step.on.join(', ')})` };
  const { args, alts, opts } = structure(step.nodes, readings[0]);
  return { number: step.number, settle: step.s.settle, advances: step.s.advances, args, alts, opts };
}

const RULE_TAG = /^@([A-Z]+-[0-9]+)$/;

/** What a scenario's tags say: its rule, and whether it is a case, timing or emulator scenario. */
export function tagInfo(tags) {
  const rule = tags.map((t) => t.match(RULE_TAG)?.[1]).find(Boolean) ?? null;
  return {
    rule,
    isCase: tags.includes('@case'),
    timing: tags.includes('@timing'),
    emulator: tags.includes('@emulator'),
  };
}

/** The JVM suite that runs a compiled scenario: `scenarios`, `timing`, `cases`, or null (emulator only). */
export function jvmSuite(scenario) {
  if (scenario.emulator) return null;
  if (scenario.isCase) return 'cases';
  if (scenario.timing) return 'timing';
  return 'scenarios';
}

/** Compiles parsed feature files: [{ file, feature, scenarios }] into the compiled scenarios; throws CompileError. */
export function compileFeatures(tools, vocabulary, parsed, { platform = 'android' } = {}) {
  const problems = [];
  const out = [];
  const ids = new Set();
  for (const { file, feature, scenarios } of parsed) {
    for (const sc of scenarios) {
      const id = `${feature}: ${sc.name}`;
      if (ids.has(id)) problems.push(`${file}:${sc.line}: the scenario "${id}" is in two files`);
      ids.add(id);
      const steps = sc.steps.map((st, index) => {
        const compiled = compileStep(tools, vocabulary, st.text, platform);
        if (compiled.problem) {
          problems.push(`${file}:${st.line}: "${st.text}" ${compiled.problem}`);
          return null;
        }
        const row = vocabulary.steps.find((s) => s.number === compiled.number);
        if (row.dataTable && st.table.length === 0) problems.push(`${file}:${st.line}: step ${compiled.number} takes a data table and has none`);
        if (!row.dataTable && st.table.length > 0) problems.push(`${file}:${st.line}: step ${compiled.number} takes no data table and has one`);
        return {
          index: index + 1,
          keyword: st.keyword,
          text: st.text,
          number: compiled.number,
          settle: compiled.settle,
          advances: compiled.advances,
          args: compiled.args,
          alts: compiled.alts,
          opts: compiled.opts,
          table: st.table,
        };
      });
      const info = tagInfo(sc.tags);
      out.push({
        id,
        capability: feature,
        name: sc.name,
        tags: sc.tags,
        file,
        line: sc.line,
        ...info,
        failsWith: sc.failsWith ?? null,
        steps,
      });
    }
  }
  if (problems.length) throw new CompileError(problems);
  return out;
}

/** The Android steps of the vocabulary, for `selftest --complete` and the registry's check. */
export function androidSteps(vocabulary) {
  return vocabulary.steps
    .filter((s) => s.on.includes('android'))
    .map((s) => ({ number: s.number, pattern: s.pattern, settle: s.s.settle, advances: s.s.advances, needsEmulator: s.needsEmulator, dataTable: s.dataTable !== null }))
    .sort((a, b) => a.number - b.number);
}

/** Reads every *.feature of a folder, in name order: [{ file, feature, scenarios }]. */
export function readFeatures(dir, relativeTo) {
  if (!existsSync(dir)) return [];
  const problems = [];
  const out = [];
  for (const name of readdirSync(dir).filter((n) => n.endsWith('.feature')).sort()) {
    const full = path.join(dir, name);
    const file = path.relative(relativeTo, full);
    try {
      out.push({ file, ...parseFeature(readFileSync(full, 'utf8'), file) });
    } catch (e) {
      if (!(e instanceof CompileError)) throw e;
      problems.push(...e.problems);
    }
  }
  if (problems.length) throw new CompileError(problems);
  return out;
}

/** The commit that is tested: `git rev-parse HEAD` of the repository, or null outside Git. */
export function headCommit(root) {
  const r = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' });
  const commit = r.status === 0 ? r.stdout.trim() : '';
  return /^[0-9a-f]{40}([0-9a-f]{24})?$/.test(commit) ? commit : null;
}

/** Adds each JVM-suite scenario's shard for 1 to MAX_SHARDS shards (`jvmShards[m - 1]`). */
export function addShards(scenarios, weights) {
  const jvm = scenarios.filter((s) => jvmSuite(s) === 'scenarios').map((s) => s.id);
  const byId = new Map(scenarios.map((s) => [s.id, s]));
  for (const s of scenarios) s.jvmShards = null;
  for (let m = 1; m <= MAX_SHARDS; m++) {
    const assigned = assignShards(jvm, weights, m);
    for (const [id, shard] of assigned) {
      const s = byId.get(id);
      s.jvmShards ??= [];
      s.jvmShards.push(shard);
    }
  }
}

/**
 * Adds to each scenario whether it is a device scenario of Android (STEPS.md 4.8): `device`, as
 * the shared listing of tools/spec computes it for the same scenario. The emulator's run of a
 * pull request selects by it (emulator-run.mjs --tier), and the report check reads the same
 * property from the same listing. Throws CompileError for a scenario that the listing does not hold.
 */
export function addDevice(scenarios, listing) {
  const listed = new Map(listing.map((s) => [`${s.capability}: ${s.name}`, s]));
  const problems = [];
  for (const s of scenarios) {
    const entry = listed.get(`${s.capability}: ${s.name}`);
    if (!entry) problems.push(`${s.id}: the listing of tools/spec does not hold the scenario`);
    else if (!Array.isArray(entry.device)) problems.push(`${s.id}: the listing of tools/spec does not say whether it is a device scenario`);
    else s.device = entry.device.includes('android');
  }
  if (problems.length) throw new CompileError(problems);
}

/** The compiled file's object. */
export function compiledFile({ source, vocabulary, scenarios, commit, runId }) {
  return {
    format: FORMAT,
    platform: 'android',
    source,
    commit,
    runId,
    vocabulary: { version: vocabulary.version, steps: androidSteps(vocabulary) },
    maxShards: MAX_SHARDS,
    scenarios,
  };
}

function writeJson(file, value) {
  mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.partial`;
  writeFileSync(temporary, `${JSON.stringify(value, null, 1)}\n`);
  renameSync(temporary, file);
}

/**
 * The scenarios that failed in the parts of the last runs (`android/reports/jvm*.json`,
 * `selftest.json`), by part: what `--failed` selects (DX-2). Read before a run replaces a part.
 * A part that cannot be read holds none.
 */
export function lastFailed(reports) {
  const out = {};
  if (!existsSync(reports)) return out;
  for (const name of readdirSync(reports).sort()) {
    const m = name.match(/^(jvm(?:-[a-z0-9.-]+)?|selftest)\.json$/);
    if (!m) continue;
    try {
      const part = JSON.parse(readFileSync(path.join(reports, name), 'utf8'));
      out[m[1]] = (part.scenarios ?? []).filter((s) => s.result === 'failed').map((s) => `${s.capability}: ${s.name}`);
    } catch {
      out[m[1]] = [];
    }
  }
  return out;
}

/** The whole compile; returns { scenarios, selftest } counts. Throws CompileError. */
export async function compileAll({ root = ROOT, android = path.join(root, 'android'), log = console.log } = {}) {
  const featuresDir = path.join(android, 'build', 'features');
  const generated = spawnSync(process.execPath, [path.join(root, 'tools/spec/generate.mjs'), '--platform', 'android', '--out', featuresDir, '--root', root], { encoding: 'utf8' });
  if (generated.status !== 0) throw new CompileError([`tools/spec/generate.mjs failed (exit ${generated.status}):\n${generated.stdout}${generated.stderr}`]);
  log(generated.stdout.trim());
  const tools = await sharedTools(root);
  const vocabulary = tools.loadVocabulary(root);
  const problems = [];
  let scenarios = [];
  let selftest = [];
  try {
    scenarios = compileFeatures(tools, vocabulary, readFeatures(featuresDir, android));
  } catch (e) {
    if (!(e instanceof CompileError)) throw e;
    problems.push(...e.problems);
  }
  try {
    selftest = compileFeatures(tools, vocabulary, readFeatures(path.join(android, 'harness/src/main/assets/selftest'), android));
  } catch (e) {
    if (!(e instanceof CompileError)) throw e;
    problems.push(...e.problems);
  }
  if (problems.length) throw new CompileError(problems);
  addShards(scenarios, readWeights(path.join(android, 'harness', 'weights.json')));
  const listed = (await import(pathToFileURL(path.join(root, 'tools', 'spec', 'list.mjs')).href)).list(root, { platform: 'android' });
  if (listed.findings.length) throw new CompileError([`tools/spec/list.mjs lists nothing: the specs have ${listed.findings.length} lint findings`]);
  addDevice(scenarios, listed.scenarios);
  const commit = headCommit(root);
  const runId = randomUUID();
  writeJson(path.join(android, 'build', 'scenarios.json'), compiledFile({ source: 'features', vocabulary, scenarios, commit, runId }));
  writeJson(path.join(android, 'build', 'selftest.json'), compiledFile({ source: 'selftest', vocabulary, scenarios: selftest, commit, runId }));
  writeJson(path.join(android, 'build', 'last-failed.json'), lastFailed(path.join(android, 'reports')));
  const count = (suite) => scenarios.filter((s) => jvmSuite(s) === suite).length;
  log(
    `features: ${scenarios.length} scenarios compiled into android/build/scenarios.json (JVM: ${count('scenarios')} scenarios, ${count('timing')} timing, ${count('cases')} case scenarios; ${scenarios.filter((s) => s.emulator).length} on the emulator only); ${selftest.length} self-test scenarios into android/build/selftest.json`,
  );
  return { scenarios: scenarios.length, selftest: selftest.length };
}

async function main(argv) {
  let root = ROOT;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--root' && argv[i + 1]) root = path.resolve(argv[++i]);
    else {
      console.error(`features.mjs: unknown argument "${argv[i]}"\nusage: node android/scripts/features.mjs [--root <repository>]`);
      return 2;
    }
  }
  try {
    await compileAll({ root });
    return 0;
  } catch (e) {
    if (e instanceof CompileError) {
      console.error(`features.mjs: ${e.message}`);
      return 1;
    }
    if (e && e.problems) {
      console.error(`features.mjs: ${e.message}`);
      return 2;
    }
    throw e;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (e) => {
      console.error(`features.mjs: ${e.stack ?? e}`);
      process.exitCode = 2;
    },
  );
}
