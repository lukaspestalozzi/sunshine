#!/usr/bin/env node
// The lock of QA-5: compares HEAD with its merge base with the base branch and fails, naming the
// files, when a locked expectation changes. Trust-critical (QA-8).
//
//   node tools/checks/lock.mjs --base <ref> [--root <repository>]
//
// It fails when, between the merge base and HEAD (the commits, not the working tree):
//   - spec/SPEC.md is added, changed or removed;
//   - a file in spec/testdata/ or spec/cases/ is added, changed or removed;
//   - a file in spec/extra-cases/ is changed, removed, added to a case that the merge base
//     already holds, or added outside a case folder;
//   - a new case in spec/extra-cases/ has the name of a case in spec/cases/ (QA-4: names that
//     cannot clash with approved ones; a runner that finds a case by its name would find two);
//   - any other file under spec/ is added, changed or removed (GEN-5: agents never change spec/
//     apart from adding new cases in spec/extra-cases/);
//   - a line that the merge base's openspec/STEPS.md holds is changed, deleted or moved.
// It passes:
//   - a new case in spec/extra-cases/: a folder spec/extra-cases/<name>/ of which the merge base
//     holds no file, with a name that spec/cases/ does not hold;
//   - a case that moves unchanged from spec/extra-cases/<name>/ to spec/cases/<name>/: the merge
//     base holds no spec/cases/<name>/, HEAD holds no spec/extra-cases/<name>/, and
//     spec/cases/<name>/ in HEAD holds exactly the files of spec/extra-cases/<name>/ in the merge
//     base, each with the same content and mode;
//   - lines added to openspec/STEPS.md.
// "Changed" is a change of content or of the file's mode (executable, symbolic link). A renamed
// file is removed in one place and added in the other.
//
// A line that the base holds: openspec/STEPS.md is read as bytes and cut at every line feed (a
// missing line feed at the end of the file changes no line). The check passes exactly when the
// lines of the merge base, every occurrence of each, in their order, are found in HEAD's file in
// the same order, that is, when HEAD's file is the base's file with lines inserted and nothing
// else. So a line that is edited (also in its white space or line ending), deleted, or moved to
// another place fails, and of a line that the base holds n times HEAD must hold the n
// occurrences, each between the same neighbours of the base as before. The lines named in the
// output are the base's lines outside a longest common subsequence of the two files.
//
// With several merge bases (a criss-cross history) HEAD is compared with each, and a finding
// against any of them fails.
//
// Exit codes: 0 nothing locked is changed; 1 findings, one per line, each starting with its file;
// 2 the check could not run (usage, an unknown base, no merge base as in a shallow clone).
//
// The check has no way to accept a change (QA-5): no option, no file, no environment variable.
// It is not a required check: the product owner merges such a change knowing that it fails.

import { parseArgs, run, UsageError } from '../spec/lib/cli.mjs';
import { blob, compareTrees, GitError, mergeBases, treeFiles } from './lib/git.mjs';

export const STEPS_FILE = 'openspec/STEPS.md';
const SPEC_FILE = 'spec/SPEC.md';
const TESTDATA = 'spec/testdata/';
const CASES = 'spec/cases/';
const EXTRA = 'spec/extra-cases/';

/** The lines of a file, as byte strings: cut at every line feed, the final one ending the last line. */
export function splitLines(buffer) {
  if (buffer.length === 0) return [];
  const lines = buffer.toString('latin1').split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  return lines;
}

/** True when `base` is found in `head` as a subsequence: head is base with lines inserted. */
export function holdsEveryLine(base, head) {
  let j = 0;
  for (const line of base) {
    while (j < head.length && head[j] !== line) j++;
    if (j === head.length) return false;
    j++;
  }
  return true;
}

const LCS_CELLS = 16_000_000;

/**
 * The lines of `base` that `head` does not hold in order: the base's lines outside a longest
 * common subsequence. Returns [{ line, text }] with the line's number in the base, from 1; empty
 * exactly when holdsEveryLine(base, head).
 */
export function lostLines(base, head) {
  if (holdsEveryLine(base, head)) return [];
  let start = 0;
  while (start < base.length && start < head.length && base[start] === head[start]) start++;
  let endA = base.length;
  let endB = head.length;
  while (endA > start && endB > start && base[endA - 1] === head[endB - 1]) {
    endA--;
    endB--;
  }
  const n = endA - start;
  const m = endB - start;
  const lost = [];
  const lose = (i) => lost.push({ line: start + i + 1, text: Buffer.from(base[start + i], 'latin1').toString('utf8') });
  if (m === 0) {
    for (let i = 0; i < n; i++) lose(i);
    return lost;
  }
  if ((n + 1) * (m + 1) > LCS_CELLS) {
    // too large for the table: a common subsequence that need not be the longest, so more lines
    // than necessary may be named; the verdict is the same
    let j = start;
    for (let i = 0; i < n; i++) {
      let k = j;
      while (k < endB && head[k] !== base[start + i]) k++;
      if (k === endB) lose(i);
      else j = k + 1;
    }
    return lost;
  }
  // ids instead of strings, then the table of the longest common subsequence of the suffixes
  const ids = new Map();
  const id = (s) => {
    if (!ids.has(s)) ids.set(s, ids.size);
    return ids.get(s);
  };
  const a = Int32Array.from({ length: n }, (_, i) => id(base[start + i]));
  const b = Int32Array.from({ length: m }, (_, j) => id(head[start + j]));
  const w = m + 1;
  const t = new Uint32Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      t[i * w + j] = a[i] === b[j] ? t[(i + 1) * w + j + 1] + 1 : Math.max(t[(i + 1) * w + j], t[i * w + j + 1]);
    }
  }
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      i++;
      j++;
    } else if (t[(i + 1) * w + j] >= t[i * w + j + 1]) lose(i++);
    else j++;
  }
  while (i < n) lose(i++);
  return lost;
}

const under = (files, prefix) => {
  const out = new Map();
  for (const [file, entry] of files) if (file.startsWith(prefix)) out.set(file.slice(prefix.length), entry);
  return out;
};
const caseOf = (file, prefix) => {
  const rest = file.slice(prefix.length);
  const slash = rest.indexOf('/');
  return slash < 0 ? null : rest.slice(0, slash);
};

/**
 * Why spec/cases/<name>/ in HEAD is no unchanged move of spec/extra-cases/<name>/ of the base;
 * null when it is one.
 */
function notMoved(name, base, head) {
  const from = under(base, `${EXTRA}${name}/`);
  if (from.size === 0) return `the merge base holds no ${EXTRA}${name}/`;
  if (under(base, `${CASES}${name}/`).size) return `the merge base already holds ${CASES}${name}/`;
  if (under(head, `${EXTRA}${name}/`).size) return `${EXTRA}${name}/ is still there: a move takes the whole case away from it`;
  const to = under(head, `${CASES}${name}/`);
  for (const [rel, e] of from) {
    const moved = to.get(rel);
    if (!moved) return `${rel} did not move with it`;
    if (moved.oid !== e.oid || moved.mode !== e.mode) return `${rel} is changed`;
  }
  for (const rel of to.keys()) if (!from.has(rel)) return `${rel} is new`;
  return null;
}

/**
 * The findings of the lock for the files of two commits.
 * base, head: Map of path -> { mode, type, oid } of everything under spec/.
 * Returns [{ file, message }].
 */
export function lockedFileFindings(base, head) {
  const findings = [];
  const add = (file, message) => findings.push({ file, message });
  const moved = new Map(); // case name -> null when moved unchanged, else why not
  const whyNotMoved = (name) => {
    if (!moved.has(name)) moved.set(name, notMoved(name, base, head));
    return moved.get(name);
  };
  for (const { file, change } of compareTrees(base, head)) {
    if (file === SPEC_FILE) add(file, `${change}: the spec is the product owner's (GEN-1)`);
    else if (file.startsWith(TESTDATA)) add(file, `${change}: the pinned test data is locked`);
    else if (file.startsWith(CASES)) {
      const name = caseOf(file, CASES);
      if (name !== null && change === 'added' && whyNotMoved(name) === null) continue;
      const hint = name !== null && change === 'added' && under(base, `${EXTRA}${name}/`).size ? `; no unchanged move from ${EXTRA}${name}/: ${whyNotMoved(name)}` : '';
      add(file, `${change}: the approved cases are locked${hint}`);
    } else if (file.startsWith(EXTRA)) {
      const name = caseOf(file, EXTRA);
      if (name === null) add(file, `${change}: a file of ${EXTRA} outside a case folder; a generation adds whole new cases only`);
      else if (under(base, `${EXTRA}${name}/`).size === 0) {
        // a new case passes, unless it takes the name of an approved one
        if (under(head, `${CASES}${name}/`).size) add(file, `added: a new case with the name of the approved case ${CASES}${name}/; a new case's name cannot clash with an approved one (QA-4)`);
      }
      else if (change === 'removed' && whyNotMoved(name) === null) continue; // moved unchanged to spec/cases/
      else if (change === 'added') add(file, `added to the existing case ${name}`);
      else if (change === 'removed') add(file, `removed from the existing case ${name}; no unchanged move to ${CASES}${name}/: ${whyNotMoved(name)}`);
      else add(file, `changed: the case ${name} is locked since it was added`);
    } else if (file === 'spec' || file.startsWith('spec/')) add(file, `${change}: agents never change spec/, apart from new cases in ${EXTRA} (GEN-5)`);
  }
  return findings;
}

const MAX_LINES_NAMED = 40;

/** The findings for openspec/STEPS.md. baseText, headText: Buffer, or null when the file is absent. */
export function stepsFindings(baseText, headText) {
  if (baseText === null) return [];
  const base = splitLines(baseText);
  if (headText === null) return [{ file: STEPS_FILE, message: `removed: every one of the ${base.length} lines of the base is deleted` }];
  const lost = lostLines(base, splitLines(headText));
  const cut = (s) => (s.length > 120 ? `${s.slice(0, 117)}…` : s);
  const findings = lost.slice(0, MAX_LINES_NAMED).map((l) => ({ file: `${STEPS_FILE}:${l.line}`, message: `a line of the base is changed, deleted or moved: ${cut(l.text) === '' ? '(an empty line)' : cut(l.text)}` }));
  if (lost.length > MAX_LINES_NAMED) findings.push({ file: STEPS_FILE, message: `… and ${lost.length - MAX_LINES_NAMED} more lines of the base are changed, deleted or moved` });
  return findings;
}

/** Runs the lock in a repository against a base ref. Returns { findings, head, mergeBases }. */
export function lock(root, baseRef) {
  const { head, mergeBases: bases } = mergeBases(root, baseRef);
  const paths = ['spec', STEPS_FILE];
  const headFiles = treeFiles(root, head, paths);
  const headSteps = headFiles.has(STEPS_FILE) ? blob(root, head, STEPS_FILE) : null;
  const seen = new Set();
  const findings = [];
  for (const mergeBase of bases) {
    const baseFiles = treeFiles(root, mergeBase, paths);
    const baseSteps = baseFiles.has(STEPS_FILE) ? blob(root, mergeBase, STEPS_FILE) : null;
    for (const f of [...lockedFileFindings(baseFiles, headFiles), ...stepsFindings(baseSteps, headSteps)]) {
      const key = `${f.file}\u0000${f.message}`;
      if (seen.has(key)) continue;
      seen.add(key);
      findings.push(f);
    }
  }
  return { findings, head, mergeBases: bases };
}

async function main(argv) {
  const args = parseArgs(argv, { values: ['base'] });
  if (!args.base) throw new UsageError('--base <ref> is needed: the base branch, for example origin/main');
  let result;
  try {
    result = lock(args.root, args.base);
  } catch (e) {
    if (!(e instanceof GitError)) throw e;
    console.error(`lock: cannot run: ${e.message}`);
    return 2;
  }
  const against = `${result.mergeBases.map((b) => b.slice(0, 12)).join(', ')}, the merge base of ${args.base} and HEAD (${result.head.slice(0, 12)})`;
  if (result.findings.length === 0) {
    console.log(`lock: nothing locked is changed against ${against}`);
    return 0;
  }
  for (const f of result.findings) console.log(`${f.file}: ${f.message}`);
  const files = new Set(result.findings.map((f) => f.file.replace(/:\d+$/, '')));
  console.error(`lock: ${files.size} locked file${files.size === 1 ? ' is' : 's are'} changed against ${against} (QA-5). This check has no way to accept a change: the product owner merges it knowing that the check fails.`);
  return 1;
}

run(main, import.meta.url);
