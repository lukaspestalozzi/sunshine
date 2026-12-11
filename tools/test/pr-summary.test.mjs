// Self-tests of the pull-request listing (tools/pr-summary.mjs, spec 9.3 point 3), and of the list
// of trust-critical paths in docs/trust-critical-files.md that it reads.
//
// Run with: node --test "tools/test/*.test.mjs"

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { globToRegex, quoteMentions, trustCriticalGlobs } from '../pr-summary.mjs';
import { REPO, edit, fixture, run, write } from './helpers.mjs';

const DOC = `# Trust-critical files\n\n\`\`\`trust-critical\ntools/**\n.github/**\nweb/*.config.*\n\`\`\`\n`;
const BASICS = 'openspec/specs/basics/spec.md';

function git(dir, ...args) {
  return execFileSync('git', args, { cwd: dir, encoding: 'utf8' });
}
/** The fixture as a git repository: `main` holds it, branch `pr` gets the change. */
function repo(change) {
  const dir = fixture();
  write(dir, 'docs/trust-critical-files.md', DOC);
  write(dir, 'tools/a-check.mjs', 'one\n');
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.email', 'test@example.invalid');
  git(dir, 'config', 'user.name', 'test');
  git(dir, 'config', 'commit.gpgsign', 'false');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'base');
  git(dir, 'checkout', '-q', '-b', 'pr');
  change(dir);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '--allow-empty', '-m', 'change');
  return dir;
}

test('it lists the trust-critical files and the scenarios added, changed and removed', () => {
  const dir = repo((d) => {
    write(d, 'tools/a-check.mjs', 'two\n');
    write(d, 'web/vite.config.ts', 'x\n');
    write(d, 'docs/other.md', 'not critical\n');
    edit(
      d,
      BASICS,
      '- THEN `#map` is shown\n',
      '- THEN `#map` is shown\n\n#### Scenario: The map is still shown\n@web\n- GIVEN the app is launched\n- THEN `#map` is shown\n',
    );
    edit(d, BASICS, '- WHEN 2 s pass', '- WHEN 3 s pass');
    edit(
      d,
      'openspec/specs/platforms/spec.md',
      "#### Scenario: The page is not indexed\n@web\n- GIVEN the app is launched\n- THEN the page's robots directive is `noindex, nofollow`\n\n",
      '',
    );
  });
  const r = run('pr-summary.mjs', ['--root', dir, 'main', 'pr']);
  assert.equal(r.status, 0, r.out);
  assert.match(
    r.out,
    /### Trust-critical files \(2\)\n\n- modified: `tools\/a-check\.mjs`\n- added: `web\/vite\.config\.ts`\n/,
  );
  assert.doesNotMatch(r.out, /docs\/other\.md/);
  assert.match(r.out, /### Scenarios in `openspec\/specs\/` \(3\)/);
  assert.match(
    r.out,
    /- \*\*basics\*\*\n {2}- added: The map is still shown \(`@web`\)\n {2}- changed: No search is sent at launch \(`@android` `@ios` `@web`\)/,
  );
  assert.match(r.out, /- \*\*platforms\*\*\n {2}- removed: The page is not indexed \(`@web`\)/);
  assert.doesNotMatch(r.out, /(^|[^`])@(web|ios|android)/); // every tag in backticks
});

test('a change that touches neither says so', () => {
  const dir = repo((d) => write(d, 'docs/other.md', 'x\n'));
  const r = run('pr-summary.mjs', ['--root', dir, 'main']);
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /Trust-critical files \(0\)\n\nNone of the paths/);
  assert.match(r.out, /No scenario was added, changed or removed\./);
});

test('it never fails: an unknown base still exits 0 and says why', () => {
  const dir = repo(() => {});
  const r = run('pr-summary.mjs', ['--root', dir, 'origin/nothing']);
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /The listing could not be made/);
});

test('globs: * within a folder, ** across folders', () => {
  assert.ok(globToRegex('tools/**').test('tools/lib/specs.mjs'));
  assert.ok(globToRegex('web/*.config.*').test('web/vitest.cases.config.ts'));
  assert.ok(!globToRegex('web/*.config.*').test('web/src/a.config.ts'));
  assert.ok(globToRegex('web/tsconfig*.json').test('web/tsconfig.json'));
  assert.ok(!globToRegex('package.json').test('web/package.json'));
  assert.ok(globToRegex('.claude/hooks/**').test('.claude/hooks/session-start.sh'));
});

test('mentions are quoted so that GitHub notifies nobody', () => {
  assert.equal(quoteMentions('ask @someone about `@web`'), 'ask `@someone` about `@web`');
});

test('docs/trust-critical-files.md: every path of its block is explained in its table and covers PROJ-3', () => {
  const text = readFileSync(join(REPO, 'docs/trust-critical-files.md'), 'utf8');
  const globs = trustCriticalGlobs(text);
  const table = text.slice(text.indexOf('| Path |'));
  for (const g of globs) assert.ok(table.includes(`\`${g}\``), `no table row for ${g}`);
  const covered = (path) => globs.some((g) => globToRegex(g).test(path));
  for (const path of [
    '.github/workflows/ci.yml',
    'scripts/verify-local.sh',
    'tools/lock-check.mjs',
    'tools/scenario-check.mjs',
    'tools/rule-check.mjs',
    'tools/report-check.mjs',
    'tools/generate-features.mjs',
    'tools/manual-checks-check.mjs',
    'tools/pr-summary.mjs',
    'openspec/STEPS.md',
    'web/test/bdd/steps.ts',
    'web/test/cases/engine/compare.ts',
    'web/test/cases/engine/report.ts',
    '.claude/settings.json',
    '.claude/hooks/session-start.sh',
    'package.json',
    'package-lock.json',
    '.nvmrc',
    'web/package.json',
    'web/package-lock.json',
    'web/vitest.cases.config.ts',
    'web/playwright.config.ts',
    'docs/trust-critical-files.md',
  ]) {
    assert.ok(covered(path), `${path} is not covered`);
  }
});
