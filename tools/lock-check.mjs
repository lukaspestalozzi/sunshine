#!/usr/bin/env node
// The lock of TEST-5: expected results are locked.
//
// Compares a pull request (head, default HEAD) with its base branch (default main) from their
// merge base, and fails, naming the files, when:
//   - spec/SPEC.md changes, or a file in spec/testdata/ or spec/cases/ is added, changed or
//     deleted;
//   - a file in spec/extra-cases/ is changed or deleted, or is added to a case that exists in
//     the base.
// A new case folder in spec/extra-cases/ passes. A case that moves unchanged from
// spec/extra-cases/<name>/ to spec/cases/<name>/ (same name, same set of files, same content and
// mode of every file) is no change: it passes and is named.
//
// There is no way to accept a change: no flag, no allow-list. A change by the product owner
// fails too, and the product owner merges knowing it (TEST-5).
//
// Usage: node tools/lock-check.mjs [base-ref] [head-ref]
// Exit status: 0 pass, 1 a locked file changed, 2 the check could not run.

import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const CASES = 'spec/cases/';
const EXTRA = 'spec/extra-cases/';

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
}

/** The commit a ref names; throws when there is none. */
function commitOf(cwd, ref) {
  return git(cwd, 'rev-parse', '--verify', '--quiet', '--end-of-options', `${ref}^{commit}`).trim();
}

/**
 * Every file that differs between two commits, as { status, path }, status A, D, M or T.
 * Rename detection is off: a renamed file is a deletion and an addition, so that a rename can
 * never hide a change. The one allowed move is recognised below by comparing the trees.
 */
function changedFiles(cwd, from, to) {
  const out = git(cwd, 'diff-tree', '-r', '-z', '--no-renames', '--no-ext-diff', '--name-status', from, to);
  const fields = out.split('\0').filter((f) => f !== '');
  const changes = [];
  for (let i = 0; i + 1 < fields.length; i += 2) changes.push({ status: fields[i], path: fields[i + 1] });
  return changes;
}

/** The files under a folder of a commit, as a Map: path inside the folder -> "mode blob". */
function filesUnder(cwd, commit, folder) {
  const out = git(cwd, 'ls-tree', '-r', '-z', '--full-tree', commit, '--', folder);
  const files = new Map();
  for (const line of out.split('\0').filter((l) => l !== '')) {
    const [meta, path] = line.split('\t');
    const [mode, , blob] = meta.split(' ');
    files.set(path.slice(folder.length), `${mode} ${blob}`);
  }
  return files;
}

/** The case folder name of a path under spec/cases/ or spec/extra-cases/, or undefined. */
function caseName(path, area) {
  const rest = path.slice(area.length);
  return rest.includes('/') ? rest.slice(0, rest.indexOf('/')) : undefined;
}

/** Why a case is not an unchanged move from spec/extra-cases/ to spec/cases/, or '' if it is. */
function moveProblem(cwd, base, head, name) {
  const before = filesUnder(cwd, base, `${EXTRA}${name}/`);
  if (before.size === 0) return `spec/extra-cases/${name}/ does not exist in the base`;
  if (filesUnder(cwd, base, `${CASES}${name}/`).size > 0) return `spec/cases/${name}/ exists in the base`;
  if (filesUnder(cwd, head, `${EXTRA}${name}/`).size > 0) return `spec/extra-cases/${name}/ still exists`;
  const after = filesUnder(cwd, head, `${CASES}${name}/`);
  for (const [file, id] of before) {
    if (!after.has(file)) return `${file} is missing`;
    if (after.get(file) !== id) return `${file} differs`;
  }
  for (const file of after.keys()) if (!before.has(file)) return `${file} is new`;
  return '';
}

/**
 * Runs the lock. Returns { mergeBase, violations: [{ path, status, reason }], moved: [name],
 * newExtraCases: [name] }; it passes when violations is empty. Throws when git cannot answer.
 */
export function lockCheck({ cwd = process.cwd(), base = 'main', head = 'HEAD' } = {}) {
  const root = git(cwd, 'rev-parse', '--show-toplevel').trim();
  const baseCommit = commitOf(root, base);
  const headCommit = commitOf(root, head);
  const mergeBase = git(root, 'merge-base', baseCommit, headCommit).trim();
  const changes = changedFiles(root, mergeBase, headCommit);

  // Cases added to spec/cases/: each one is either the allowed move or a violation.
  const moveChecked = new Map();
  for (const { status, path } of changes) {
    const name = path.startsWith(CASES) ? caseName(path, CASES) : undefined;
    if (status === 'A' && name !== undefined && !moveChecked.has(name)) {
      moveChecked.set(name, moveProblem(root, mergeBase, headCommit, name));
    }
  }
  const moved = [...moveChecked].filter(([, problem]) => problem === '').map(([name]) => name);
  const isMove = (path, area) => path.startsWith(area) && moved.includes(caseName(path, area));
  const existedInBase = (name) => filesUnder(root, mergeBase, `${EXTRA}${name}/`).size > 0;

  const violations = [];
  const newExtraCases = new Set();
  for (const { status, path } of changes) {
    // Paths are compared without letter case, so that `spec/Cases/` cannot pass on a
    // case-insensitive disk; a folder replaced by a file of its name is caught too.
    const p = path.toLowerCase();
    const under = (folder) => p === folder || p.startsWith(`${folder}/`);
    const fail = (reason) => violations.push({ status, path, reason });
    if (p === 'spec/spec.md') fail('the spec changed');
    else if (under('spec/testdata')) fail('pinned test data changed');
    else if (under('spec/cases')) {
      if (status === 'A' && isMove(path, CASES)) continue;
      const problem = path.startsWith(CASES) ? moveChecked.get(caseName(path, CASES)) : undefined;
      fail(problem ? `an approved case changed (not an unchanged move: ${problem})` : 'an approved case changed');
    } else if (under('spec/extra-cases')) {
      const name = path.startsWith(EXTRA) ? caseName(path, EXTRA) : undefined;
      if (name === undefined) fail('a file in spec/extra-cases/ outside a case folder');
      else if (status === 'D' && isMove(path, EXTRA)) continue;
      else if (status !== 'A')
        fail(status === 'D' ? 'a file of an added case deleted' : 'a file of an added case changed');
      else if (existedInBase(name)) fail(`a file added to the existing case ${name}`);
      else newExtraCases.add(name);
    }
  }
  return { mergeBase, violations, moved, newExtraCases: [...newExtraCases] };
}

function main(argv) {
  if (argv.some((a) => a.startsWith('-')) || argv.length > 2) {
    console.error('usage: node tools/lock-check.mjs [base-ref] [head-ref]   (defaults: main HEAD)');
    return 2;
  }
  const [base = 'main', head = 'HEAD'] = argv;
  let result;
  try {
    result = lockCheck({ base, head });
  } catch (e) {
    console.error(`lock-check: cannot compare ${head} with ${base}: ${e.message.trim()}`);
    return 2;
  }
  const { mergeBase, violations, moved, newExtraCases } = result;
  console.log(`lock-check (TEST-5): ${head} against ${base}, from their merge base ${mergeBase.slice(0, 12)}`);
  for (const name of moved) console.log(`  moved unchanged from spec/extra-cases/ to spec/cases/: ${name}`);
  for (const name of newExtraCases) console.log(`  new case in spec/extra-cases/: ${name}`);
  if (violations.length === 0) {
    console.log('lock-check: PASS, no locked file changed');
    return 0;
  }
  console.log(`lock-check: FAIL, ${violations.length} locked file(s) changed:`);
  for (const v of violations) console.log(`  ${v.status} ${v.path}: ${v.reason}`);
  return 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exitCode = main(process.argv.slice(2));
