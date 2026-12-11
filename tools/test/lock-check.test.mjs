// Self-tests of the lock of TEST-5 (tools/lock-check.mjs). Each test builds a throwaway git
// repository in a temp folder: a base branch `main` with a spec, test data, an approved case and
// an added case, then a branch `pr` with the change under test.
//
// Run with: node --test "tools/test/*.test.mjs"

import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { lockCheck } from '../lock-check.mjs';

const SCRIPT = fileURLToPath(new URL('../lock-check.mjs', import.meta.url));
const scratch = mkdtempSync(join(tmpdir(), 'lock-check-'));
after(() => rmSync(scratch, { recursive: true, force: true }));

const BASE_FILES = {
  'spec/SPEC.md': '# Spec\n',
  'spec/testdata/manifest.csv': 'z,x,y,status,bytes,sha256,sets\n',
  'spec/testdata/mapterhorn/12/1/1.webp': 'tile',
  'spec/cases/README.md': '# Cases\n',
  'spec/cases/ref-1/case.toml': 'kind = "sun-position"\n[expected]\nazimuth_deg = 173.5\n',
  'spec/cases/ref-1/NOTES.md': 'notes\n',
  'spec/extra-cases/x-1/case.toml': 'kind = "distance"\n[expected]\ndistances_m = [1.0]\n',
  'spec/extra-cases/x-1/NOTES.md': 'notes of x-1\n',
  'docs/readme.md': 'docs\n',
};

let count = 0;
/** A repository with BASE_FILES committed on `main`, checked out on a new branch `pr`. */
function repo() {
  const dir = join(scratch, `r${++count}`);
  mkdirSync(dir);
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.email', 'test@example.invalid');
  git(dir, 'config', 'user.name', 'test');
  git(dir, 'config', 'commit.gpgsign', 'false');
  for (const [path, text] of Object.entries(BASE_FILES)) write(dir, path, text);
  commit(dir, 'base');
  git(dir, 'checkout', '-q', '-b', 'pr');
  return dir;
}
function git(dir, ...args) {
  return execFileSync('git', args, { cwd: dir, encoding: 'utf8' });
}
function write(dir, path, text) {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text);
}
function commit(dir, message) {
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '--allow-empty', '-m', message);
}
/** Commits the change on `pr` and runs the lock against `main`. */
function check(dir, change) {
  change(dir);
  commit(dir, 'change');
  return lockCheck({ cwd: dir, base: 'main' });
}
const paths = (result) => result.violations.map((v) => v.path).sort();

test('a change outside the locked folders passes', () => {
  const r = check(repo(), (d) => write(d, 'docs/readme.md', 'more docs\n'));
  assert.deepEqual(r.violations, []);
});

test('a change of spec/SPEC.md fails and names it', () => {
  const r = check(repo(), (d) => write(d, 'spec/SPEC.md', '# Spec, changed\n'));
  assert.deepEqual(paths(r), ['spec/SPEC.md']);
});

test('9.3 self-test 3: a changed value in spec/cases/<x>/case.toml fails the lock', () => {
  const r = check(repo(), (d) =>
    write(d, 'spec/cases/ref-1/case.toml', 'kind = "sun-position"\n[expected]\nazimuth_deg = 173.6\n'),
  );
  assert.deepEqual(paths(r), ['spec/cases/ref-1/case.toml']);
});

test('adding or deleting a file of spec/cases/ fails, also a new case folder', () => {
  assert.deepEqual(paths(check(repo(), (d) => write(d, 'spec/cases/ref-1/extra.txt', 'x'))), [
    'spec/cases/ref-1/extra.txt',
  ]);
  assert.deepEqual(paths(check(repo(), (d) => write(d, 'spec/cases/ref-2/case.toml', 'x'))), [
    'spec/cases/ref-2/case.toml',
  ]);
  assert.deepEqual(paths(check(repo(), (d) => rmSync(join(d, 'spec/cases/ref-1/NOTES.md')))), [
    'spec/cases/ref-1/NOTES.md',
  ]);
});

test('adding, changing or deleting a file of spec/testdata/ fails', () => {
  assert.deepEqual(paths(check(repo(), (d) => rmSync(join(d, 'spec/testdata/mapterhorn/12/1/1.webp')))), [
    'spec/testdata/mapterhorn/12/1/1.webp',
  ]);
  assert.deepEqual(paths(check(repo(), (d) => write(d, 'spec/testdata/manifest.csv', 'changed\n'))), [
    'spec/testdata/manifest.csv',
  ]);
  assert.deepEqual(paths(check(repo(), (d) => write(d, 'spec/testdata/new.csv', 'new\n'))), ['spec/testdata/new.csv']);
});

test('a mode change of a locked file fails', () => {
  const r = check(repo(), (d) => chmodSync(join(d, 'spec/cases/ref-1/NOTES.md'), 0o755));
  assert.deepEqual(paths(r), ['spec/cases/ref-1/NOTES.md']);
});

test('a new case in spec/extra-cases/ passes and is named', () => {
  const r = check(repo(), (d) => {
    write(d, 'spec/extra-cases/x-2/case.toml', 'x');
    write(d, 'spec/extra-cases/x-2/NOTES.md', 'x');
  });
  assert.deepEqual(r.violations, []);
  assert.deepEqual(r.newExtraCases, ['x-2']);
});

test('adding a file to an existing case of spec/extra-cases/ fails', () => {
  const r = check(repo(), (d) => write(d, 'spec/extra-cases/x-1/more.toml', 'x'));
  assert.deepEqual(paths(r), ['spec/extra-cases/x-1/more.toml']);
});

test('changing or deleting a file of spec/extra-cases/ fails', () => {
  assert.deepEqual(paths(check(repo(), (d) => write(d, 'spec/extra-cases/x-1/NOTES.md', 'other\n'))), [
    'spec/extra-cases/x-1/NOTES.md',
  ]);
  assert.deepEqual(paths(check(repo(), (d) => rmSync(join(d, 'spec/extra-cases/x-1'), { recursive: true }))), [
    'spec/extra-cases/x-1/NOTES.md',
    'spec/extra-cases/x-1/case.toml',
  ]);
});

test('a file directly in spec/extra-cases/, outside a case folder, fails', () => {
  assert.deepEqual(paths(check(repo(), (d) => write(d, 'spec/extra-cases/README.md', 'x'))), [
    'spec/extra-cases/README.md',
  ]);
});

test('the exact move from spec/extra-cases/<name>/ to spec/cases/<name>/ passes and is named', () => {
  const r = check(repo(), (d) => git(d, 'mv', 'spec/extra-cases/x-1', 'spec/cases/x-1'));
  assert.deepEqual(r.violations, []);
  assert.deepEqual(r.moved, ['x-1']);
});

test('a move with one changed byte fails', () => {
  const r = check(repo(), (d) => {
    git(d, 'mv', 'spec/extra-cases/x-1', 'spec/cases/x-1');
    write(d, 'spec/cases/x-1/NOTES.md', 'notes of x-2\n');
  });
  assert.deepEqual(r.moved, []);
  assert.deepEqual(paths(r), [
    'spec/cases/x-1/NOTES.md',
    'spec/cases/x-1/case.toml',
    'spec/extra-cases/x-1/NOTES.md',
    'spec/extra-cases/x-1/case.toml',
  ]);
  assert.match(r.violations.find((v) => v.path === 'spec/cases/x-1/NOTES.md').reason, /NOTES\.md differs/);
});

test('a move with a file left out, a file added or a mode changed fails', () => {
  const leftOut = check(repo(), (d) => {
    git(d, 'mv', 'spec/extra-cases/x-1', 'spec/cases/x-1');
    rmSync(join(d, 'spec/cases/x-1/NOTES.md'));
  });
  assert.deepEqual(leftOut.moved, []);
  assert.ok(leftOut.violations.length > 0);
  const added = check(repo(), (d) => {
    git(d, 'mv', 'spec/extra-cases/x-1', 'spec/cases/x-1');
    write(d, 'spec/cases/x-1/extra.md', 'x');
  });
  assert.deepEqual(added.moved, []);
  assert.ok(paths(added).includes('spec/cases/x-1/extra.md'));
  const mode = check(repo(), (d) => {
    git(d, 'mv', 'spec/extra-cases/x-1', 'spec/cases/x-1');
    chmodSync(join(d, 'spec/cases/x-1/NOTES.md'), 0o755);
  });
  assert.deepEqual(mode.moved, []);
  assert.ok(mode.violations.length > 0);
});

test('a move under another name, or a copy that keeps the added case, fails', () => {
  const renamed = check(repo(), (d) => git(d, 'mv', 'spec/extra-cases/x-1', 'spec/cases/x-9'));
  assert.deepEqual(renamed.moved, []);
  assert.equal(renamed.violations.length, 4);
  const copied = check(repo(), (d) => {
    write(d, 'spec/cases/x-1/case.toml', BASE_FILES['spec/extra-cases/x-1/case.toml']);
    write(d, 'spec/cases/x-1/NOTES.md', BASE_FILES['spec/extra-cases/x-1/NOTES.md']);
  });
  assert.deepEqual(copied.moved, []);
  assert.deepEqual(paths(copied), ['spec/cases/x-1/NOTES.md', 'spec/cases/x-1/case.toml']);
});

test('a rename inside or out of the locked folders counts as a deletion and an addition', () => {
  const inside = check(repo(), (d) => git(d, 'mv', 'spec/cases/ref-1', 'spec/cases/ref-1b'));
  assert.deepEqual(paths(inside), [
    'spec/cases/ref-1/NOTES.md',
    'spec/cases/ref-1/case.toml',
    'spec/cases/ref-1b/NOTES.md',
    'spec/cases/ref-1b/case.toml',
  ]);
  const out = check(repo(), (d) => git(d, 'mv', 'spec/cases/ref-1/NOTES.md', 'docs/notes.md'));
  assert.deepEqual(paths(out), ['spec/cases/ref-1/NOTES.md']);
  // A path that differs only in letter case is locked too.
  assert.deepEqual(paths(check(repo(), (d) => write(d, 'spec/Cases/ref-7/case.toml', 'x'))), [
    'spec/Cases/ref-7/case.toml',
  ]);
});

test('the comparison starts at the merge base: changes made on the base branch do not count', () => {
  const d = repo();
  git(d, 'checkout', '-q', 'main');
  write(d, 'spec/SPEC.md', '# Spec, revised by the product owner\n');
  commit(d, 'spec revision on main');
  git(d, 'checkout', '-q', 'pr');
  write(d, 'docs/readme.md', 'work\n');
  commit(d, 'work');
  assert.deepEqual(lockCheck({ cwd: d, base: 'main' }).violations, []);
  git(d, 'merge', '-q', '--no-edit', 'main'); // the branch takes in main: still no change of its own
  assert.deepEqual(lockCheck({ cwd: d, base: 'main' }).violations, []);
});

test('a move and another change: the change fails, the move is still named', () => {
  const r = check(repo(), (d) => {
    git(d, 'mv', 'spec/extra-cases/x-1', 'spec/cases/x-1');
    write(d, 'spec/SPEC.md', 'changed\n');
  });
  assert.deepEqual(r.moved, ['x-1']);
  assert.deepEqual(paths(r), ['spec/SPEC.md']);
});

test('the command line: base ref as an argument, exit status, files named, no override', () => {
  const d = repo();
  git(d, 'branch', 'web-generation-2', 'main');
  write(d, 'spec/cases/ref-1/NOTES.md', 'changed\n');
  commit(d, 'change');
  const run = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd: d, encoding: 'utf8' });
  const failed = run('web-generation-2');
  assert.equal(failed.status, 1);
  assert.match(failed.stdout, /spec\/cases\/ref-1\/NOTES\.md/);
  assert.equal(run().status, 1); // default base: main
  assert.equal(run('pr', 'pr').status, 0);
  assert.equal(run('--force').status, 2);
  assert.equal(run('main', 'HEAD', 'extra').status, 2);
  assert.equal(run('no-such-branch').status, 2);
});
