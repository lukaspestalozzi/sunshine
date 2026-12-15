// The list of trust-critical files (QA-8): its globs, its format, its check, and the listing of
// what a pull request changes (trust.mjs).

import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { globRegExp, isGlob, matcher } from '../lib/glob.mjs';
import { code } from '../lib/markdown.mjs';
import { derivedKind, MARKER, parseList, PLATFORM_KINDS } from '../trust.mjs';
import { REPO, commit, git, gitRepo, put, remove, runTool, tmpDir } from './helpers.mjs';

// --- globs --------------------------------------------------------------------------------------

test('globs: ** is any number of folders, * and ? stay inside one name', () => {
  const m = (glob, file) => globRegExp(glob).test(file);
  assert.ok(m('tools/spec/**', 'tools/spec/lint.mjs'));
  assert.ok(m('tools/spec/**', 'tools/spec/test/fixtures/a/b.md'));
  assert.ok(!m('tools/spec/**', 'tools/spec'));
  assert.ok(!m('tools/spec/**', 'tools/specs/lint.mjs'));
  assert.ok(!m('tools/spec/**', 'x/tools/spec/lint.mjs'));
  assert.ok(m('**/package.json', 'package.json'));
  assert.ok(m('**/package.json', 'web/package.json'));
  assert.ok(m('**/package.json', 'a/b/package.json'));
  assert.ok(!m('**/package.json', 'a/b/xpackage.json'));
  assert.ok(m('web/**/steps/*.ts', 'web/steps/a.ts'));
  assert.ok(m('web/**/steps/*.ts', 'web/tests/e2e/steps/a.ts'));
  assert.ok(!m('web/**/steps/*.ts', 'web/tests/steps/sub/a.ts'));
  assert.ok(m('scripts/*.sh', 'scripts/verify-local.sh'));
  assert.ok(!m('scripts/*.sh', 'scripts/ci/verify.sh'));
  assert.ok(m('a/file-?.txt', 'a/file-1.txt'));
  assert.ok(!m('a/file-?.txt', 'a/file-10.txt'));
  assert.ok(!m('a/file-?.txt', 'a/file-/.txt'));
  assert.ok(m('package.json', 'package.json'));
  assert.ok(!m('package.json', 'web/package.json'));
  assert.ok(!m('package.json', 'packageXjson'), 'a dot is a dot');
  assert.ok(m('a/b+c/[x].md', 'a/b+c/[x].md'));
  assert.ok(m('**', 'anything/at/all'));
  assert.ok(matcher(['a/**', 'b.md'])('b.md') && !matcher(['a/**', 'b.md'])('c.md'));
});

test('globs: what is none', () => {
  for (const bad of ['', 'a//b', '/a', 'a/', 'a/**b', 'a**/b', './a', '../a', 'a b', 'a/../b']) assert.equal(isGlob(bad), false, bad);
  assert.throws(() => globRegExp('a/**b'), /not a glob/);
});

test('code(): a text as a code span, whatever it holds', () => {
  assert.equal(code('@web'), '`@web`');
  assert.equal(code('a `b` c'), '``a `b` c``');
  assert.equal(code('`b`'), '`` `b` ``');
  assert.equal(code('a ``b`` `c`'), '``` a ``b`` `c` ```');
  assert.equal(code('a | b'), '`a \\| b`');
  assert.equal(code('two\nlines'), '`two lines`');
});

// --- the list's format --------------------------------------------------------------------------

const platformRows = (paths = MARKER, platforms = ['web', 'android', 'ios']) => platforms.flatMap((p) => PLATFORM_KINDS.map((k) => `| ${typeof paths === 'function' ? paths(p, k) : paths} | ${k}, and more words | ${p} |`));
const doc = (shared, platform = platformRows()) => ['# Trust-critical files', '', 'Text with a `glob/**` that is no row.', '', '## The list', '', '### Shared', '', '| Paths | Kind | Platform |', '| --- | --- | --- |', ...shared, '', '### Each platform', '', '| Paths | Kind | Platform |', '| --- | --- | --- |', ...platform, '', '## What is not on the list', '', '| `not/read/**` | after the list | shared |', ''].join('\n');
const SHARED = [
  '| `.github/**` | The CI configuration | shared |',
  '| `scripts/**` | The local check script | shared |',
  '| `tools/checks/**`, `tools/spec/**` | Checks | shared |',
  '| `openspec/STEPS.md` | The step vocabulary | shared |',
  '| `.claude/settings.json`, `.claude/hooks/**` | The agents\' settings and session hook | shared |',
  '| `package.json`, `pnpm-lock.yaml` | Pins | shared |',
  '| `docs/trust-critical-files.md` | This list | shared |',
];
const FILES = {
  '.github/workflows/ci.yml': 'name: CI\n',
  '.github/actions/setup-tools/action.yml': 'name: Set up\n',
  'scripts/verify-local.sh': '#!/bin/bash\n',
  'tools/spec/lint.mjs': '// lint\n',
  'tools/spec/test/package.json': '{}\n',
  'tools/checks/lock.mjs': '// lock\n',
  'openspec/STEPS.md': '# Steps\n',
  '.claude/settings.json': '{}\n',
  '.claude/hooks/session-start.sh': '#!/bin/bash\n',
  '.claude/skills/openspec': '../../.agents/skills/openspec\n',
  'package.json': '{}\n',
  'pnpm-lock.yaml': 'lockfileVersion: 9\n',
  '.gitignore': 'node_modules/\n',
  'README.md': '# Sunshine\n',
  'docs/trust-critical-files.md': doc(SHARED),
};

test('parseList reads the rows under "## The list", and nothing after the next heading', () => {
  const { rows, problems } = parseList(doc(SHARED));
  assert.deepEqual(problems, []);
  assert.equal(rows.length, SHARED.length + 12);
  assert.deepEqual(rows[2], { line: 13, globs: ['tools/checks/**', 'tools/spec/**'], marker: false, kind: 'Checks', platform: 'shared' });
  assert.deepEqual(rows[SHARED.length], { line: 23, globs: [], marker: true, kind: 'Step definitions, and more words', platform: 'web' });
  assert.ok(!rows.some((r) => r.globs.includes('not/read/**') || r.globs.includes('glob/**')));
});

test('parseList names what it cannot read', () => {
  const problems = (row) => parseList(doc([row])).problems.join('\n');
  assert.match(parseList('# Trust-critical files\n\n| `a` | b | shared |\n').problems[0], /the heading `## The list` is missing/);
  assert.match(problems('| `a/**` | Kind |'), /line 11: a row has three cells/);
  assert.match(problems('| `a/**` | Kind | windows |'), /line 11: the platform is `shared`, `web` or `android` or `ios`, found "windows"/);
  assert.match(problems('| a/** | Kind | shared |'), /line 11: Paths holds globs in backticks/);
  assert.match(problems('| `a/**` and `b` | Kind | shared |'), /line 11: Paths holds globs in backticks/);
  assert.match(problems('| `a/**b` | Kind | shared |'), /line 11: `a\/\*\*b` is no glob/);
  assert.match(problems('| `a/**` |  | shared |'), /line 11: the kind is empty/);
  assert.match(problems(`| ${MARKER} | Kind | shared |`), /line 11: only a platform's row may read/);
  assert.match(problems('| `a/**` | Kind | shared'), /line 11: a table line starts and ends with `\|`/);
  assert.match(parseList('## The list\n\nNo table.\n').problems[0], /no row under/);
});

// --- the check ----------------------------------------------------------------------------------

/** A git repository with FILES, changed by `change`, nothing committed after it. */
function repo(change) {
  const root = gitRepo(FILES);
  change?.(root);
  return root;
}
const trust = (root, ...args) => runTool('trust.mjs', ['--root', root, ...args]);

test('trust --check passes on the real repository', () => {
  const r = trust(REPO, '--check');
  assert.equal(r.status, 0, r.out);
  assert.match(r.stdout, /trust: docs\/trust-critical-files\.md lists \d+ globs, \d+ files/);
});

test('trust --check passes where every glob matches and every file of a derivable kind is listed', () => {
  const r = trust(repo(), '--check');
  assert.equal(r.status, 0, r.out);
  assert.match(r.stdout, /lists 10 globs, 12 files/);
});

test('trust --list prints the files that the list names', () => {
  const r = trust(repo(), '--list');
  assert.equal(r.status, 0, r.out);
  assert.deepEqual(r.stdout.trim().split('\n'), Object.keys(FILES).filter((f) => !['.claude/skills/openspec', '.gitignore', 'README.md'].includes(f)).sort());
});

test('trust --check fails when a listed glob matches nothing', () => {
  let r = trust(repo((root) => remove(root, 'pnpm-lock.yaml')), '--check');
  assert.equal(r.status, 1, r.out);
  assert.equal(r.stdout.trim(), 'docs/trust-critical-files.md:16: the glob `pnpm-lock.yaml` matches no file');
  r = trust(repo((root) => put(root, 'docs/trust-critical-files.md', doc([...SHARED, '| `web/tests/steps/**` | Steps | shared |']))), '--check');
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /docs\/trust-critical-files\.md:18: the glob `web\/tests\/steps\/\*\*` matches no file/);
});

const unlisted = [
  ['.github/workflows/release.yml', 'the CI configuration', SHARED.map((l) => l.replace('`.github/**`', '`.github/workflows/ci.yml`, `.github/actions/**`'))],
  ['.github/dependabot.yml', 'the CI configuration', SHARED.map((l) => l.replace('`.github/**`', '`.github/workflows/**`, `.github/actions/**`'))],
  ['scripts/verify-local.sh', 'the local check script', SHARED.map((l) => l.replace('`scripts/**`', '`.gitignore`'))],
  ['tools/spec/lint.mjs', 'a check, or what produces the runnable scenarios', SHARED.map((l) => l.replace(', `tools/spec/**`', ', `tools/spec/test/**`'))],
  ['tools/checks/lock.mjs', 'a check', SHARED.map((l) => l.replace('`tools/checks/**`, ', ''))],
  ['openspec/STEPS.md', 'the step vocabulary', SHARED.filter((l) => !l.includes('STEPS'))],
  ['.claude/settings.json', "the agents' settings and session hook", SHARED.map((l) => l.replace('`.claude/settings.json`, ', ''))],
  ['.claude/hooks/session-start.sh', "the agents' settings and session hook", SHARED.map((l) => l.replace(', `.claude/hooks/**`', ''))],
  ['.claude/settings.local.json', "the agents' settings and session hook", SHARED],
  ['.claude/agents/reviewer.md', "the agents' settings and session hook", SHARED],
  ['.mcp.json', "the agents' settings and session hook", SHARED],
  ['package.json', 'a file that pins tools and dependencies', SHARED.map((l) => l.replace('`package.json`, ', ''))],
  ['pnpm-lock.yaml', 'a file that pins tools and dependencies', SHARED.map((l) => l.replace(', `pnpm-lock.yaml`', ''))],
  ['docs/trust-critical-files.md', 'the list of trust-critical files', SHARED.filter((l) => !l.includes('This list'))],
  ['docs/tools/package.json', 'a file that pins tools and dependencies', SHARED],
  ['.nvmrc', 'a file that pins tools and dependencies', SHARED],
  ['.tool-versions', 'a file that pins tools and dependencies', SHARED],
];
for (const [file, kind, shared] of unlisted) {
  test(`trust --check fails when ${file} is not listed: ${kind}`, () => {
    const r = trust(repo((root) => {
      put(root, file, FILES[file] ?? 'x\n');
      put(root, 'docs/trust-critical-files.md', doc(shared));
    }), '--check');
    assert.equal(r.status, 1, r.out);
    assert.equal(r.stdout.trim(), `${file}: not listed in docs/trust-critical-files.md; it is ${kind} (QA-8)`);
    assert.match(r.stderr, /trust: 1 finding in the list of trust-critical files \(QA-8\)/);
  });
}

test('the kinds that a path shows, for the files of each platform', () => {
  const pin = 'a file that pins tools and dependencies';
  for (const file of ['web/package.json', 'web/pnpm-lock.yaml', 'web/.npmrc', 'android/gradle/wrapper/gradle-wrapper.properties', 'android/gradle/wrapper/gradle-wrapper.jar', 'android/gradlew', 'android/gradle/libs.versions.toml', 'android/build.gradle.kts', 'android/app/build.gradle.kts', 'android/settings.gradle.kts', 'android/gradle.properties', 'android/gradle/verification-metadata.xml', 'android/app/gradle.lockfile', 'ios/Package.swift', 'ios/Package.resolved', 'ios/Sunshine.xcodeproj/project.xcworkspace/xcshareddata/swiftpm/Package.resolved', 'ios/.xcode-version', 'ios/Gemfile.lock', 'ios/Podfile.lock']) {
    assert.equal(derivedKind(file), pin, file);
  }
  for (const file of ['web/src/app.ts', 'web/tests/steps/map.ts', 'docs/README.md', 'CLAUDE.md', 'openspec/config.yaml', 'openspec/specs/map/spec.md', '.claude/skills/openspec', '.agents/skills/openspec/SKILL.md', 'spec/SPEC.md', 'spec/testdata/package.json', 'README.md', '.gitignore']) {
    assert.equal(derivedKind(file), null, file);
  }
});

test('trust --check: a platform\'s pin file must be matched by a glob of the list', () => {
  const withWeb = (shared, rows) => repo((root) => {
    put(root, 'web/package.json', '{}\n');
    put(root, 'web/tests/steps/map.ts', '// steps\n');
    put(root, 'docs/trust-critical-files.md', doc(shared, rows));
  });
  const webRows = [...platformRows('`web/tests/**`', ['web']), ...platformRows(MARKER, ['android', 'ios'])];
  let r = trust(withWeb(SHARED, webRows), '--check');
  assert.equal(r.status, 1, r.out);
  assert.equal(r.stdout.trim(), 'web/package.json: not listed in docs/trust-critical-files.md; it is a file that pins tools and dependencies (QA-8)');
  r = trust(withWeb([...SHARED, '| `web/package.json` | Pins | web |'], webRows), '--check');
  assert.equal(r.status, 0, r.out);
});

test('trust --check fails when a platform\'s folder exists and a kind still reads "added by the platform\'s generation"', () => {
  const root = repo((dir) => put(dir, 'web/src/app.ts', 'export {};\n'));
  let r = trust(root, '--check');
  assert.equal(r.status, 1, r.out);
  const lines = r.stdout.trim().split('\n');
  assert.equal(lines.length, 4);
  assert.equal(lines[0], `docs/trust-critical-files.md:23: the folder web/ exists, but the kind "Step definitions" of web still reads "${MARKER}": list its paths`);
  assert.match(lines[1], /the kind "Case runner" of web/);
  assert.match(lines[2], /the kind "Report writer" of web/);
  assert.match(lines[3], /the kind "Test configuration" of web/);
  // with the paths listed, Android and iOS may still wait
  put(root, 'web/tests/steps/map.ts', '// steps\n');
  put(root, 'docs/trust-critical-files.md', doc(SHARED, [...platformRows('`web/tests/**`', ['web']), ...platformRows(MARKER, ['android', 'ios'])]));
  r = trust(root, '--check');
  assert.equal(r.status, 0, r.out);
  // one kind may have several rows; one with paths is enough
  put(root, 'docs/trust-critical-files.md', doc(SHARED, [...platformRows('`web/tests/**`', ['web']), '| added by the platform\'s generation | Step definitions for WebKit | web |', ...platformRows(MARKER, ['android', 'ios'])]));
  assert.equal(trust(root, '--check').status, 0);
});

test('trust --check fails when a kind that every platform adds has no row', () => {
  const rows = platformRows().filter((l) => !(l.includes('Report writer') && l.endsWith('| ios |')));
  const r = trust(repo((root) => put(root, 'docs/trust-critical-files.md', doc(SHARED, rows))), '--check');
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout.trim(), /^docs\/trust-critical-files\.md: no row of the kind "Report writer" for ios; every platform lists it, or reads "added by the platform's generation" until its folder exists$/);
});

test('trust --check fails when the list is missing or cannot be read', () => {
  let r = trust(repo((root) => remove(root, 'docs/trust-critical-files.md')), '--check');
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /docs\/trust-critical-files\.md: the file is missing \(QA-8, GEN-10\)/);
  r = trust(repo((root) => put(root, 'docs/trust-critical-files.md', doc([...SHARED, '| scripts | Kind | shared |']))), '--check');
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /docs\/trust-critical-files\.md: line 18: Paths holds globs in backticks/);
});

test('trust --check reads the working tree: a new file counts before it is committed, an ignored one never, a deleted one no more', () => {
  const root = repo((dir) => {
    put(dir, 'node_modules/x/package.json', '{}\n');
    put(dir, 'tools/checks/new.mjs', '// new, not added\n');
  });
  assert.equal(trust(root, '--check').status, 0);
  assert.match(trust(root, '--list').stdout, /^tools\/checks\/new\.mjs$/m);
  assert.doesNotMatch(trust(root, '--list').stdout, /node_modules/);
  put(root, 'tools/pins/.tool-versions', 'nodejs 22\n');
  assert.equal(trust(root, '--check').status, 1);
  remove(root, 'tools/pins/.tool-versions');
  remove(root, 'pnpm-lock.yaml');
  const r = trust(root, '--check');
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /the glob `pnpm-lock\.yaml` matches no file/);
});

test('trust.mjs: usage errors and a folder that is no repository: exit 2', () => {
  const root = repo();
  assert.equal(trust(root).status, 2);
  assert.equal(trust(root, '--check', '--list').status, 2);
  assert.equal(trust(root, '--changed').status, 2, '--changed without --base');
  assert.equal(trust(root, '--check', '--base', 'base').status, 2);
  assert.equal(trust(root, '--changed', '--base', 'base', '--max-bytes', 'many').status, 2);
  let r = trust(root, '--changed', '--base', 'origin/main');
  assert.equal(r.status, 2, r.out);
  assert.match(r.stderr, /trust: cannot run: the base origin\/main is not known/);
  const plain = tmpDir();
  put(plain, 'docs/trust-critical-files.md', doc(SHARED));
  r = runTool('trust.mjs', ['--root', plain, '--check'], { env: { ...process.env, GIT_CEILING_DIRECTORIES: path.dirname(plain) } });
  assert.equal(r.status, 2, r.out);
});

// --- what a pull request changes ----------------------------------------------------------------

const spec = (scenarios) => ['# map Specification', '', '## Purpose', '', 'The map of the fixture, for the tests of the listing of changed scenarios.', '', '## Requirements', '', '### Requirement: VIEW-6 Map', 'The map MUST be north up.', '', ...scenarios.flatMap(([name, tags, ...steps]) => [`#### Scenario: ${name}`, tags, ...steps, '']), '### Requirement: VIEW-7 Crosshair', 'A crosshair MUST mark the centre.', '', '#### Scenario: The crosshair marks the centre', '@android @ios @web', '- GIVEN the app is launched', '- THEN `#crosshair` is shown', ''].join('\n');
const LAUNCH = '- GIVEN the app is launched';
const BASE_SPEC = spec([
  ['The map is north up', '@android @ios @web', LAUNCH, '- THEN the map is north-up and flat'],
  ['A double tap zooms in', '@android @ios @web', LAUNCH, '- WHEN the user double-taps the map', '- THEN the map zoom is 13 (±0.01)'],
  ['The settings are stored', '@android @ios', '- GIVEN the stored settings are:', '  | setting | value |', '  | Details | expanded |', '- THEN `#details` is shown'],
  ['The wheel zooms', '@web', LAUNCH, '- THEN the map zoom is 12 (±0.01)'],
  ['A scenario that goes away', '@web', LAUNCH, '- THEN the map is north-up and flat'],
]);
const HEAD_SPEC = spec([
  ['The map is north up', '@android @ios @web', LAUNCH, '- THEN the map is north-up and flat'],
  ['A double tap zooms in', '@android @ios @web', LAUNCH, '- WHEN the user double-taps the map', '- THEN the map zoom is 14 (±0.01)'],
  ['The settings are stored', '@android @ios', '- GIVEN the stored settings are:', '  | setting | value |', '  | Details | collapsed |', '- THEN `#details` is shown'],
  ['The wheel zooms', '@android @web', LAUNCH, '- THEN the map zoom is 12 (±0.01)'],
  ['A new scenario with a `code` name | and a pipe', '@ios', LAUNCH, '- THEN the map is north-up and flat'],
]).replace('### Requirement: VIEW-7 Crosshair', '### Requirement: VIEW-7 Crosshair and selected location');

/** A repository whose branch `work` changes trust-critical files, other files and scenarios. */
function pullRequest() {
  const root = gitRepo({ ...FILES, 'openspec/specs/map/spec.md': BASE_SPEC, 'openspec/specs/gone/spec.md': spec([['Only here', '@web', LAUNCH, '- THEN the map is north-up and flat']]).replace('# map', '# gone'), 'openspec/specs/same/spec.md': BASE_SPEC.replace('# map', '# same'), 'src/app.js': 'export {};\n', 'tools/checks/old.mjs': '// old\n', 'extra/critical.sh': '#!/bin/bash\n', 'docs/trust-critical-files.md': doc([...SHARED, '| `extra/**` | A script | shared |']) });
  git(root, 'checkout', '-q', '-b', 'work');
  put(root, 'openspec/specs/map/spec.md', HEAD_SPEC);
  remove(root, 'openspec/specs/gone');
  put(root, 'openspec/specs/new/spec.md', spec([['Brand new', '@android', LAUNCH, '- THEN the map is north-up and flat']]).replace('# map', '# new'));
  put(root, 'src/app.js', 'export const a = 1;\n');
  put(root, 'README.md', '# Sunshine, changed\n');
  put(root, '.github/workflows/ci.yml', 'name: CI, changed\n');
  put(root, 'tools/checks/new.mjs', '// new\n');
  remove(root, 'tools/checks/old.mjs');
  put(root, 'web/package.json', '{}\n');
  // taken off the list and changed in the same pull request: still shown
  put(root, 'extra/critical.sh', '#!/bin/bash\nexit 0\n');
  put(root, 'docs/trust-critical-files.md', doc(SHARED));
  commit(root, 'work');
  return root;
}

test('trust --changed lists the trust-critical files that HEAD changes against the merge base', () => {
  const root = pullRequest();
  const r = trust(root, '--changed', '--base', 'base');
  assert.equal(r.status, 0, r.out);
  assert.match(r.stdout, /^## Changes for the product owner's review \(QA-8\)\n\nHEAD `[0-9a-f]{12}` against `[0-9a-f]{12}`, its merge base with `base`\.\n/);
  const section = r.stdout.slice(r.stdout.indexOf('### Trust-critical files'), r.stdout.indexOf('### Scenarios'));
  assert.equal(section, [
    '### Trust-critical files: 6 changed',
    '',
    '| File | Change |',
    '| --- | --- |',
    '| `.github/workflows/ci.yml` | changed |',
    '| `docs/trust-critical-files.md` | changed |',
    '| `extra/critical.sh` | changed |',
    '| `tools/checks/new.mjs` | added |',
    '| `tools/checks/old.mjs` | removed |',
    '| `web/package.json` | added |',
    '',
    '',
  ].join('\n'));
});

test('trust --changed lists the scenarios that HEAD adds, changes and removes, by capability and name', () => {
  const r = trust(pullRequest(), '--changed', '--base', 'base');
  assert.equal(r.status, 0, r.out);
  const section = r.stdout.slice(r.stdout.indexOf('### Scenarios'));
  assert.equal(section, [
    '### Scenarios: 3 added, 4 changed, 3 removed',
    '',
    '| Capability | Scenario | Change | Tags |',
    '| --- | --- | --- | --- |',
    '| `gone` | `Only here` | removed | `@web` |',
    '| `gone` | `The crosshair marks the centre` | removed | `@android @ios @web` |',
    '| `map` | ``A new scenario with a `code` name \\| and a pipe`` | added | `@ios` |',
    '| `map` | `A double tap zooms in` | changed: steps | `@android @ios @web` |',
    '| `map` | `The crosshair marks the centre` | changed: requirement | `@android @ios @web` |',
    '| `map` | `The settings are stored` | changed: steps | `@android @ios` |',
    '| `map` | `The wheel zooms` | changed: tags | `@android @web`, before `@web` |',
    '| `map` | `A scenario that goes away` | removed | `@web` |',
    '| `new` | `Brand new` | added | `@android` |',
    '| `new` | `The crosshair marks the centre` | added | `@android @ios @web` |',
    '',
  ].join('\n'));
});

test('trust --changed writes every tag in backticks (STEPS.md 2.7)', () => {
  const r = trust(pullRequest(), '--changed', '--base', 'base');
  assert.match(r.stdout, /@android/);
  const outside = r.stdout.split('\n').map((line) => line.replace(/(`+)(?:(?!\1).)+\1/g, '')).join('\n');
  assert.doesNotMatch(outside, /@/);
  assert.doesNotMatch(outside, /`/);
});

test('trust --changed with nothing to review says so', () => {
  const root = gitRepo(FILES);
  git(root, 'checkout', '-q', '-b', 'work');
  put(root, 'README.md', '# Changed\n');
  commit(root, 'work');
  const r = trust(root, '--changed', '--base', 'base');
  assert.equal(r.status, 0, r.out);
  assert.match(r.stdout, /### Trust-critical files: 0 changed\n\nNone\.\n\n### Scenarios: 0 added, 0 changed, 0 removed\n\nNone\.\n$/);
});

test('trust --changed compares with the merge base, and says when a commit holds no list', () => {
  const root = gitRepo({ 'README.md': '# Sunshine\n', 'scripts/verify-local.sh': '#!/bin/bash\n' });
  git(root, 'checkout', '-q', '-b', 'work');
  put(root, 'package.json', '{}\n');
  commit(root, 'work');
  git(root, 'checkout', '-q', 'base');
  put(root, 'scripts/verify-local.sh', '#!/bin/bash\n# changed on the base after the fork\n');
  commit(root, 'base goes on');
  git(root, 'checkout', '-q', 'work');
  const r = trust(root, '--changed', '--base', 'base');
  assert.equal(r.status, 0, r.out);
  assert.match(r.stdout, /HEAD holds no `docs\/trust-critical-files\.md`: for it, only the kinds that a path shows are counted\./);
  assert.match(r.stdout, /### Trust-critical files: 1 changed\n\n\| File \| Change \|\n\| --- \| --- \|\n\| `package\.json` \| added \|\n/);
});

test('trust --changed --max-bytes cuts the table of scenarios and counts what is left out', () => {
  const root = pullRequest();
  const all = trust(root, '--changed', '--base', 'base');
  const cut = trust(root, '--changed', '--base', 'base', '--max-bytes', '900');
  assert.equal(cut.status, 0, cut.out);
  assert.ok(Buffer.byteLength(cut.stdout) < Buffer.byteLength(all.stdout));
  assert.match(cut.stdout, /### Scenarios: 3 added, 4 changed, 3 removed/);
  assert.equal(cut.stdout.split('\n').filter((l) => l.startsWith('| `')).length - 6 + Number(/… and (\d+) more/.exec(cut.stdout)[1]), 10, 'the rows shown and the rows left out are all rows');
  assert.match(cut.stdout, /\n… and \d more scenarios, left out for the size of a job summary: `node tools\/checks\/trust\.mjs --changed --base <ref>` lists them all\.\n$/);
  assert.ok(Buffer.byteLength(cut.stdout.slice(0, cut.stdout.indexOf('\n\n… and'))) <= 900, 'the text up to the last row shown');
  assert.equal(trust(root, '--changed', '--base', 'base', '--max-bytes', '900000').stdout, all.stdout);
});
