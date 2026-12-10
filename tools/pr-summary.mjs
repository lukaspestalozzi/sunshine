#!/usr/bin/env node
// The pull-request listing of spec 9.3 point 3: for a change from a base to a head, the
// trust-critical files (PROJ-3) and the scenarios that it adds, changes or removes, as Markdown for
// the job summary of CI ($GITHUB_STEP_SUMMARY). Trust-critical (PROJ-3).
//
// The change is what the head adds since its merge base with the base, as the lock compares it.
// The trust-critical paths are the globs in the fenced `trust-critical` block of
// `docs/trust-critical-files.md`, read at the head; `*` matches within one folder, `**` across
// folders. A scenario is named by its capability and name; it is changed when its requirement, tag
// line, steps or data tables differ. Tags are written in backticks, as GitHub notifies the account
// of a bare @name (STEPS.md 2.7).
//
// It lists and never judges: it always exits 0, also when git or a file cannot be read; then the
// summary says so.
//
// Usage: node tools/pr-summary.mjs [--root <repository root>] <base-ref> [<head-ref>]   (head: HEAD)

import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { allScenarios, byCodeUnits, parseCapability } from './lib/specs.mjs';

export const TRUST_DOC = 'docs/trust-critical-files.md';
const STATUS = { A: 'added', D: 'deleted', M: 'modified', T: 'type changed' };

/** Runs git; on failure throws an error with git's own message. */
function git(root, ...args) {
  try {
    return execFileSync('git', args, {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 256 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (e) {
    throw new Error(`git ${args[0]}: ${(e.stderr ?? '').trim() || e.message}`);
  }
}

/** The globs of the fenced block ```trust-critical of the document. */
export function trustCriticalGlobs(docText) {
  const m = /^```trust-critical\n([\s\S]*?)^```/m.exec(docText);
  if (!m) throw new Error(`${TRUST_DOC} has no fenced block \`\`\`trust-critical`);
  return m[1]
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l !== '' && !l.startsWith('#'));
}

/** A glob as a regular expression: `**` any path, `*` any name part, `?` one character. */
export function globToRegex(glob) {
  let out = '';
  for (let i = 0; i < glob.length; i += 1) {
    const c = glob[i];
    if (glob.startsWith('**/', i)) {
      out += '(?:.*/)?';
      i += 2;
    } else if (glob.startsWith('**', i)) {
      out += '.*';
      i += 1;
    } else if (c === '*') out += '[^/]*';
    else if (c === '?') out += '[^/]';
    else out += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${out}$`);
}

/** Text safe for GitHub: every @word in backticks, so that it notifies nobody. */
export function quoteMentions(text) {
  return text
    .split('`')
    .map((part, i) => (i % 2 === 0 ? part.replace(/@[\w-]+/g, (m) => `\`${m}\``) : part))
    .join('`');
}

/** The scenarios of the capability files at a commit: Map `<capability>/<name>` -> signature. */
function scenariosAt(root, commit) {
  const paths = git(root, 'ls-tree', '-r', '--name-only', commit, '--', 'openspec/specs/')
    .split('\n')
    .filter((p) => /^openspec\/specs\/[^/]+\/spec\.md$/.test(p));
  const out = new Map();
  for (const path of paths) {
    const capability = path.split('/')[2];
    const parsed = parseCapability(git(root, 'show', `${commit}:${path}`), capability, path);
    for (const s of allScenarios([parsed])) {
      const signature = JSON.stringify([s.requirement, s.tagLine, s.steps.map((t) => [t.keyword, t.text, t.rows])]);
      out.set(`${capability}/${s.name}`, { capability, name: s.name, tags: s.tags, manual: s.manual, signature });
    }
  }
  return out;
}

/** The summary as Markdown lines. Throws when git cannot answer. */
export function prSummary(root, base, head = 'HEAD') {
  const baseCommit = git(root, 'rev-parse', '--verify', '--end-of-options', `${base}^{commit}`).trim();
  const headCommit = git(root, 'rev-parse', '--verify', '--end-of-options', `${head}^{commit}`).trim();
  const mergeBase = git(root, 'merge-base', baseCommit, headCommit).trim();
  const fields = git(root, 'diff-tree', '-r', '-z', '--no-renames', '--name-status', mergeBase, headCommit)
    .split('\0')
    .filter((f) => f !== '');
  const changes = [];
  for (let i = 0; i + 1 < fields.length; i += 2) changes.push({ status: fields[i], path: fields[i + 1] });

  const out = [
    `## Trust-critical files and scenarios of this change`,
    '',
    `From the merge base \`${mergeBase.slice(0, 12)}\` of \`${base}\` to \`${head}\` (spec 9.3, PROJ-3).`,
    '',
  ];

  // Trust-critical files.
  let globs;
  try {
    globs = trustCriticalGlobs(git(root, 'show', `${headCommit}:${TRUST_DOC}`)).map(globToRegex);
  } catch (e) {
    globs = null;
    out.push(
      `**The list of trust-critical paths could not be read:** ${quoteMentions(e.message.trim().split('\n')[0])}`,
      '',
    );
  }
  if (globs) {
    const critical = changes.filter((c) => globs.some((g) => g.test(c.path)));
    out.push(`### Trust-critical files (${critical.length})`, '');
    if (critical.length === 0) out.push(`None of the paths in \`${TRUST_DOC}\` changed.`);
    for (const c of critical) out.push(`- ${STATUS[c.status] ?? c.status}: \`${c.path}\``);
    out.push('');
  }

  // Scenarios.
  const before = scenariosAt(root, mergeBase);
  const after = scenariosAt(root, headCommit);
  const rows = [];
  for (const [id, s] of after) {
    if (!before.has(id)) rows.push({ ...s, change: 'added' });
    else if (before.get(id).signature !== s.signature) rows.push({ ...s, change: 'changed' });
  }
  for (const [id, s] of before) if (!after.has(id)) rows.push({ ...s, change: 'removed' });
  rows.sort((a, b) => byCodeUnits(a.capability, b.capability) || byCodeUnits(a.change, b.change));
  out.push(`### Scenarios in \`openspec/specs/\` (${rows.length})`, '');
  if (rows.length === 0) out.push('No scenario was added, changed or removed.');
  let capability = null;
  for (const r of rows) {
    if (r.capability !== capability) {
      capability = r.capability;
      out.push(`- **${capability}**`);
    }
    const tags = r.tags.map((t) => `\`${t}\``).join(' ');
    out.push(`  - ${r.change}: ${quoteMentions(r.name)}${tags ? ` (${tags})` : ''}`);
  }
  const deltas = changes.filter((c) => /^openspec\/changes\/.+\/specs\/.+\.md$/.test(c.path));
  if (deltas.length > 0) {
    out.push('', 'Spec deltas of OpenSpec changes (their scenarios reach `openspec/specs/` when archived):');
    for (const c of deltas) out.push(`- ${STATUS[c.status] ?? c.status}: \`${c.path}\``);
  }
  out.push('');
  return out;
}

function main(argv) {
  const args = [...argv];
  let root = '.';
  const r = args.indexOf('--root');
  if (r >= 0) [, root] = args.splice(r, 2);
  const [base, head = 'HEAD'] = args;
  if (root === undefined || !base || args.length > 2) {
    console.log('usage: node tools/pr-summary.mjs [--root <repository root>] <base-ref> [<head-ref>]');
    return 0;
  }
  try {
    console.log(prSummary(root, base, head).join('\n'));
  } catch (e) {
    const reason = quoteMentions(e.message.trim().split('\n')[0]);
    console.log(`## Trust-critical files and scenarios of this change\n\nThe listing could not be made: ${reason}\n`);
  }
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exitCode = main(process.argv.slice(2));
