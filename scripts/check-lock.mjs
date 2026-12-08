#!/usr/bin/env node
// The lock of TEST-5: compares the head of a pull request with its base and fails, naming the
// files, when
//   - spec/SPEC.md changes, or a file in spec/testdata/ or spec/cases/ is added, changed or
//     deleted;
//   - a file in spec/extra-cases/ is changed or deleted, or is added to a case that exists.
// A new case in spec/extra-cases/ passes. A case that moves unchanged from
// spec/extra-cases/<name>/ to spec/cases/<name>/ (same name, same set of files, same content of
// every file) is no change; the job passes it and names it. The job has no way to accept a change.
//
//   node scripts/check-lock.mjs <base-ref> [<head-ref>]     (head defaults to HEAD)
//
// In CI the base is the pull request's base branch (decided by the product owner for the
// generation's test run: the lock compares a pull request with its own base branch).
// Trust-critical (PROJ-3).

import { execFileSync } from 'node:child_process';
import { ROOT } from './lib/specs.mjs';

const [base, head = 'HEAD'] = process.argv.slice(2);
if (!base) {
  console.error('usage: node scripts/check-lock.mjs <base-ref> [<head-ref>]');
  process.exit(2);
}

const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 });
const mergeBase = git('merge-base', base, head).trim();

/** path -> blob id of the files under spec/ at a commit. */
function tree(ref) {
  const out = new Map();
  for (const line of git('ls-tree', '-r', ref, '--', 'spec').split('\n')) {
    const m = /^\d+ blob ([0-9a-f]+)\t(.+)$/.exec(line);
    if (m) out.set(m[2], m[1]);
  }
  return out;
}

const before = tree(mergeBase);
const after = tree(head);
const changed = [];
for (const path of new Set([...before.keys(), ...after.keys()])) {
  const a = before.get(path);
  const b = after.get(path);
  if (a === b) continue;
  changed.push({ path, kind: !a ? 'added' : !b ? 'deleted' : 'changed' });
}

const caseDir = (p, root) => (p.startsWith(root + '/') ? p.slice(root.length + 1).split('/')[0] : null);
const filesOf = (t, root, name) =>
  [...t.entries()].filter(([p]) => p.startsWith(`${root}/${name}/`)).map(([p, id]) => [p.slice(root.length + name.length + 2), id]);

// Moves: spec/extra-cases/<name>/ deleted as a whole and spec/cases/<name>/ added with the same files.
const moved = new Set();
for (const name of new Set(changed.map((c) => caseDir(c.path, 'spec/cases')).filter(Boolean))) {
  const was = filesOf(before, 'spec/extra-cases', name);
  const now = filesOf(after, 'spec/cases', name);
  const existedInCases = filesOf(before, 'spec/cases', name).length > 0;
  const stillInExtra = filesOf(after, 'spec/extra-cases', name).length > 0;
  const same =
    was.length > 0 &&
    was.length === now.length &&
    was.every(([rel, id]) => now.some(([r2, id2]) => r2 === rel && id2 === id));
  if (same && !existedInCases && !stillInExtra) moved.add(name);
}

const failures = [];
for (const { path, kind } of changed.sort((x, y) => x.path.localeCompare(y.path))) {
  const inCases = caseDir(path, 'spec/cases');
  const inExtra = caseDir(path, 'spec/extra-cases');
  if (inCases && moved.has(inCases)) continue;
  if (inExtra && moved.has(inExtra)) continue;
  if (path === 'spec/SPEC.md') failures.push(`${path}: ${kind}`);
  else if (path.startsWith('spec/testdata/') || inCases) failures.push(`${path}: ${kind}`);
  else if (inExtra) {
    const caseExisted = filesOf(before, 'spec/extra-cases', inExtra).length > 0;
    if (kind !== 'added' || caseExisted) failures.push(`${path}: ${kind}${kind === 'added' ? ' to an existing case' : ''}`);
  }
}

for (const name of moved) console.log(`moved unchanged from spec/extra-cases/ to spec/cases/: ${name}`);
if (failures.length) {
  console.error('Locked files changed against ' + base + ' (TEST-5):');
  console.error(failures.map((f) => '  ' + f).join('\n'));
  console.error(`[FAIL] lock: ${failures.length} locked files changed`);
  process.exit(1);
}
console.log(`[PASS] lock: no locked file changed against ${base}`);
