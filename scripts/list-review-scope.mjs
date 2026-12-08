#!/usr/bin/env node
// Lists, for a pull request, the trust-critical files (PROJ-3, docs/trust-critical-files.md) and
// the scenarios that it adds, changes or removes, so that the product owner sees what to review.
// In CI the list goes to the job summary.
//
//   node scripts/list-review-scope.mjs <base-ref> [<head-ref>]
// Trust-critical (PROJ-3).

import { execFileSync } from 'node:child_process';
import { readFileSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, parseCapability } from './lib/specs.mjs';

const [base, head = 'HEAD'] = process.argv.slice(2);
if (!base) {
  console.error('usage: node scripts/list-review-scope.mjs <base-ref> [<head-ref>]');
  process.exit(2);
}
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 });
const mb = git('merge-base', base, head).trim();
const changed = git('diff', '--name-status', '--no-renames', mb, head)
  .split('\n')
  .filter(Boolean)
  .map((l) => l.split('\t'));

// The patterns are the paths of docs/trust-critical-files.md: every line of its list that is a
// path in backticks (a trailing / names a folder, * any run of characters).
const doc = readFileSync(join(ROOT, 'docs/trust-critical-files.md'), 'utf8');
const patterns = [...doc.matchAll(/^- `([^`]+)`/gm)].map((m) => m[1]);
const toRe = (p) =>
  new RegExp('^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + (p.endsWith('/') ? '' : '$'));
const res = patterns.map(toRe);
const trust = changed.filter(([, p]) => res.some((r) => r.test(p)));

const show = (ref, path) => {
  try {
    return git('show', `${ref}:${path}`);
  } catch {
    return '';
  }
};
const scenarios = (text, path) => {
  const out = new Map();
  if (!text) return out;
  const cap = parseCapability(path.split('/')[2], text, path);
  for (const r of cap.requirements)
    for (const s of r.scenarios) out.set(`${cap.name}: ${s.name}`, JSON.stringify([s.platforms, s.steps.map((x) => x.keyword + ' ' + x.text)]));
  return out;
};
const scChanges = [];
for (const [, path] of changed.filter(([, p]) => /^openspec\/specs\/[^/]+\/spec\.md$/.test(p))) {
  const a = scenarios(show(mb, path), path);
  const b = scenarios(show(head, path), path);
  for (const [k, v] of b) if (!a.has(k)) scChanges.push(`added: ${k}`); else if (a.get(k) !== v) scChanges.push(`changed: ${k}`);
  for (const k of a.keys()) if (!b.has(k)) scChanges.push(`removed: ${k}`);
}

const out = [
  '## Trust-critical files changed',
  '',
  ...(trust.length ? trust.map(([s, p]) => `- ${s} \`${p}\``) : ['none']),
  '',
  '## Scenarios added, changed or removed',
  '',
  ...(scChanges.length ? scChanges.map((s) => `- ${s}`) : ['none']),
  '',
].join('\n');
console.log(out);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, out + '\n');
