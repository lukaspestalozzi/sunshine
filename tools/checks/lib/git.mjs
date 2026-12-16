// What the checks read from git: commits, the merge base, the files of a commit and their
// content. Trust-critical (QA-8). Every path is read with -z, so no file name is quoted or cut.

import { spawnSync } from 'node:child_process';

/** The command could not run: git is missing, the folder is no repository, a ref is unknown. */
export class GitError extends Error {}

/** Runs git in a repository. Returns stdout as a Buffer; throws GitError when git fails. */
export function git(root, args, { allowFailure = false } = {}) {
  const r = spawnSync('git', ['-C', root, ...args], { maxBuffer: 1 << 30 });
  if (r.error) throw new GitError(`git cannot be run: ${r.error.message}`);
  if (r.status !== 0) {
    if (allowFailure) return null;
    throw new GitError(`git ${args.join(' ')} failed: ${r.stderr.toString('utf8').trim() || `exit code ${r.status}`}`);
  }
  return r.stdout;
}

/** The full id of a commit, or null when the ref names none. */
export function commitOf(root, ref) {
  const out = git(root, ['rev-parse', '--verify', '--quiet', '--end-of-options', `${ref}^{commit}`], { allowFailure: true });
  return out === null ? null : out.toString('utf8').trim();
}

/**
 * HEAD and its merge bases with a base ref. Returns { head, base, mergeBases }; throws GitError
 * when a ref is unknown or the two share no history (for example in a shallow clone).
 */
export function mergeBases(root, baseRef) {
  const head = commitOf(root, 'HEAD');
  if (head === null) throw new GitError(`${root} is no git repository with a commit`);
  const base = commitOf(root, baseRef);
  if (base === null) throw new GitError(`the base ${baseRef} is not known in this clone: fetch it, with its history (git fetch origin), or name another with --base`);
  const out = git(root, ['merge-base', '--all', base, head], { allowFailure: true });
  const list = out === null ? [] : out.toString('utf8').split('\n').filter(Boolean);
  if (list.length === 0) throw new GitError(`HEAD and ${baseRef} have no merge base in this clone: fetch the whole history (a shallow clone does not hold it)`);
  return { head, base, mergeBases: list };
}

/**
 * The files of a commit under the given paths: Map of path -> { mode, type, oid }. A path that
 * the commit does not hold gives no entry. Symbolic links and submodules are entries like files.
 */
export function treeFiles(root, commit, paths = []) {
  const out = git(root, ['ls-tree', '-r', '-z', '--full-tree', commit, '--', ...paths]);
  const files = new Map();
  for (const record of out.toString('latin1').split('\0')) {
    if (record === '') continue;
    const tab = record.indexOf('\t');
    const [mode, type, oid] = record.slice(0, tab).split(' ');
    files.set(Buffer.from(record.slice(tab + 1), 'latin1').toString('utf8'), { mode, type, oid });
  }
  return files;
}

/** The content of a file of a commit as a Buffer, or null when the commit does not hold it. */
export function blob(root, commit, file) {
  return git(root, ['cat-file', 'blob', `${commit}:${file}`], { allowFailure: true });
}

/**
 * What differs between the files of two commits, by path, without rename detection: a moved file
 * is deleted in one place and added in another. Returns [{ file, change }], sorted by path;
 * change is `added`, `changed` (content or mode) or `removed`.
 */
export function compareTrees(before, after) {
  const out = [];
  for (const [file, a] of after) {
    const b = before.get(file);
    if (!b) out.push({ file, change: 'added' });
    else if (b.oid !== a.oid || b.mode !== a.mode) out.push({ file, change: 'changed' });
  }
  for (const file of before.keys()) if (!after.has(file)) out.push({ file, change: 'removed' });
  return out.sort((x, y) => (x.file < y.file ? -1 : x.file > y.file ? 1 : 0));
}

/**
 * The files of the working tree that git tracks or would track (not ignored), that exist. For
 * checks that must give the same verdict before and after a commit.
 */
export function workingFiles(root) {
  const out = git(root, ['ls-files', '-z', '--cached', '--others', '--exclude-standard']);
  const tracked = [...new Set(out.toString('utf8').split('\0').filter(Boolean))];
  const gone = git(root, ['ls-files', '-z', '--deleted']);
  const deleted = new Set(gone.toString('utf8').split('\0').filter(Boolean));
  return tracked.filter((f) => !deleted.has(f)).sort();
}
