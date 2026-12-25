// Helpers of the tests of tools/checks: fixture repositories in temporary folders (built on the
// fixture of tools/spec), real git repositories, reports, and the commands.

import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeRoot, VALID } from '../../spec/test/helpers.mjs';
import { expectedEntries } from '../lib/expected.mjs';
import { exitCode, verdictLines, verdictOf } from '../report-check.mjs';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const TOOLS = path.resolve(HERE, '..');
export const REPO = path.resolve(HERE, '..', '..', '..');
export const COMMIT = 'a'.repeat(40);

/** The environment without what would point git at another repository (inside a git hook). */
export function cleanEnv(env = process.env) {
  const out = { ...env };
  for (const name of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_OBJECT_DIRECTORY', 'GIT_COMMON_DIR', 'GIT_PREFIX']) delete out[name];
  return out;
}

/** Runs a command of tools/checks. Returns { status, stdout, stderr, out }. */
export function runTool(name, args, { cwd, env } = {}) {
  const r = spawnSync(process.execPath, [path.join(TOOLS, name), ...args], { encoding: 'utf8', cwd, env: cleanEnv(env) });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, out: r.stdout + r.stderr };
}

// Every temporary folder of a test run is removed when the run ends.
const made = [];
process.on('exit', () => {
  for (const dir of made) rmSync(dir, { recursive: true, force: true });
});
const keep = (dir) => {
  made.push(dir);
  return dir;
};

export function tmpDir(prefix = 'checks-') {
  return keep(mkdtempSync(path.join(os.tmpdir(), prefix)));
}

/** Writes a file below a root, with its folders. content: a string or a Buffer. */
export function put(root, file, content, { mode } = {}) {
  const abs = path.join(root, file);
  mkdirSync(path.dirname(abs), { recursive: true });
  writeFileSync(abs, content);
  if (mode !== undefined) chmodSync(abs, mode);
}

export function remove(root, file) {
  rmSync(path.join(root, file), { recursive: true });
}

export function read(root, file) {
  return readFileSync(path.join(root, file), 'utf8');
}

// --- git ------------------------------------------------------------------------------------------

const GIT_ENV = { ...cleanEnv(), GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', GIT_AUTHOR_DATE: '2026-01-01T00:00:00Z', GIT_COMMITTER_DATE: '2026-01-01T00:00:00Z' };

/** Runs git in a test repository; throws when it fails. Returns stdout, trimmed. */
export function git(root, ...args) {
  const r = spawnSync('git', ['-C', root, '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', ...args], { encoding: 'utf8', env: GIT_ENV });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
}

/** A new git repository with the given files ({ path: content }) committed on the branch `base`. */
export function gitRepo(files = {}) {
  const root = tmpDir('checks-git-');
  git(root, 'init', '-q', '-b', 'base');
  for (const [file, content] of Object.entries(files)) put(root, file, content);
  commit(root, 'base');
  return root;
}

/** Commits everything in the working tree. Returns the commit's id. */
export function commit(root, message = 'change') {
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '--allow-empty', '-m', message);
  return git(root, 'rev-parse', 'HEAD');
}

/** A repository with `files` on `base`, and `change(root)` committed on the branch `work`. */
export function changed(files, change) {
  const root = gitRepo(files);
  git(root, 'checkout', '-q', '-b', 'work');
  change(root);
  commit(root, 'work');
  return root;
}

// --- the fixture of the report check ---------------------------------------------------------------

/** The scenarios of the fixture of tools/spec, by platform, without its manual check. */
export const FIXTURE = {
  capability: 'fixture',
  doubleTap: 'A double tap zooms in by one level about the tapped point',
  details: 'The details are expanded when they are stored so',
  emulator: 'Journey: A narrow window on the Android emulator shows the compact layout',
  caseScenario: 'The sun position at Interlaken at noon on 21 December',
  timing: 'The altitude is ready in under 0.1 ms with its tiles held',
  offline: 'The Offline maps entry opens its page',
  manual: 'Manual check: the Offline maps page opens within 100 ms',
  website: "The website's settings hold no Offline maps entry",
  case: 'ref-1',
};
const F = FIXTURE;
export const FIXTURE_SCENARIOS = {
  web: [F.doubleTap, F.details, F.caseScenario, F.timing, F.website],
  android: [F.doubleTap, F.details, F.emulator, F.caseScenario, F.timing, F.offline],
  ios: [F.doubleTap, F.details, F.caseScenario, F.timing, F.offline],
};

/**
 * A fixture repository (no git): the fixture capability of tools/spec, the real STEPS.md and
 * SPEC.md, and the cases given as { name: rules[] } (default: ref-1, which the fixture's case
 * scenario names). `extra-cases/<name>` puts a case into spec/extra-cases/.
 */
export function fixtureRoot({ cases = { 'ref-1': ['SKY-1'] }, specs = { fixture: VALID } } = {}) {
  return keep(makeRoot({ specs, cases }));
}

/** A complete, all-passed report of the fixture for a platform. */
export function fixtureReport(platform = 'web', { cases = [F.case] } = {}) {
  return {
    format: 1,
    platform,
    commit: COMMIT,
    parts: ['all'],
    scenarios: FIXTURE_SCENARIOS[platform].map((name) => ({ capability: F.capability, name, result: 'passed', durationMs: 12 })),
    cases: cases.map((name) => ({ name, result: 'passed' })),
  };
}

/** The scenario of a report by name. */
export function scenario(report, name) {
  const s = report.scenarios.find((x) => x.name === name);
  if (!s) throw new Error(`the report holds no scenario ${name}`);
  return s;
}

/** Writes a report (an object, or a text) to a temporary file and returns its path. */
export function reportFile(report, name = 'report.json') {
  const file = path.join(tmpDir('checks-report-'), name);
  writeFileSync(file, typeof report === 'string' ? report : `${JSON.stringify(report, null, 2)}\n`);
  return file;
}

const expectedCache = new Map();

/**
 * Runs the report check on a report (an object, or the file's text) against a root, with
 * --commit COMMIT. By default it runs inside this process, through the functions that the
 * command itself prints and exits with (the command's start-up dominates a test otherwise);
 * `cli: true`, or any option besides `--only cases`, runs the command itself.
 * Returns { status, stdout, stderr, out }.
 */
export function check(root, report, { platform = 'web', extra = [], cli = false } = {}) {
  const only = extra.length === 2 && extra[0] === '--only' && extra[1] === 'cases' ? 'cases' : null;
  if (cli || (extra.length > 0 && only === null)) {
    return runTool('report-check.mjs', ['--root', root, '--platform', platform, '--report', reportFile(report), '--commit', COMMIT, ...extra]);
  }
  const key = `${root}\u0000${platform}`;
  if (!expectedCache.has(key)) expectedCache.set(key, expectedEntries(root, platform));
  const text = typeof report === 'string' ? report : JSON.stringify(report);
  const verdict = verdictOf(text, { platform, expected: expectedCache.get(key), commit: COMMIT, only });
  const stdout = `${verdictLines(platform, verdict, { only }).join('\n')}\n`;
  return { status: exitCode(verdict), stdout, stderr: '', out: stdout };
}
