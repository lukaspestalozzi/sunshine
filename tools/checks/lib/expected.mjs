// What a platform's test report must hold (QA-3): its scenarios in openspec/specs/, without the
// manual checks, and its cases in spec/cases/ and spec/extra-cases/. Trust-critical (QA-8).

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { list } from '../../spec/list.mjs';
import { formatFinding } from '../../spec/lib/lint-core.mjs';
import { PLATFORMS } from './report.mjs';

/** The expected entries cannot be told: the specs or a case cannot be read as what they are. */
export class ExpectedError extends Error {}

export const CASE_DIRS = ['spec/cases', 'spec/extra-cases'];

/**
 * The platforms of a case, from the field `platforms` of its case.toml (spec/cases/README.md,
 * section 1): some of "android", "ios", "web"; omitted means all three. Only this one top-level
 * field is read; it stands before the first table.
 */
export function casePlatforms(text, where = 'case.toml') {
  const lines = text.split('\n');
  const end = lines.findIndex((l) => /^\s*\[\[?\s*[A-Za-z0-9_.-]+\s*\]\]?\s*(?:#.*)?$/.test(l));
  const head = (end < 0 ? lines : lines.slice(0, end)).join('\n');
  const starts = [...head.matchAll(/^[ \t]*platforms[ \t]*=/gm)];
  if (starts.length === 0) return [...PLATFORMS];
  if (starts.length > 1) throw new ExpectedError(`${where}: the field \`platforms\` is written twice`);
  const rest = head.slice(starts[0].index + starts[0][0].length);
  const m = /^\s*\[([^\]]*)\]/.exec(rest);
  if (!m) throw new ExpectedError(`${where}: cannot read the field \`platforms\`; it is an array of "android", "ios", "web"`);
  const inner = m[1].replace(/#[^\n]*/g, '').trim().replace(/,$/, '').trim();
  if (inner === '') return [];
  const out = [];
  for (const item of inner.split(',').map((s) => s.trim())) {
    const s = /^"([a-z]+)"$/.exec(item) ?? /^'([a-z]+)'$/.exec(item);
    if (!s || !PLATFORMS.includes(s[1])) throw new ExpectedError(`${where}: cannot read the entry ${item} of \`platforms\`; it is one of ${PLATFORMS.map((p) => `"${p}"`).join(', ')}`);
    if (out.includes(s[1])) throw new ExpectedError(`${where}: \`platforms\` names ${s[1]} twice`);
    out.push(s[1]);
  }
  return out;
}

/**
 * Every case of the repository: each folder of spec/cases/ and spec/extra-cases/ is one case,
 * named by its folder. Returns [{ name, dir, platforms }], sorted by name. A folder without a
 * case.toml is still a case (of every platform): its runner must report it, as failed. The same
 * name in both folders is an error: a report names a case by its name alone.
 */
export function allCases(root) {
  const byName = new Map();
  for (const dir of CASE_DIRS) {
    const abs = path.join(root, dir);
    if (!existsSync(abs)) continue;
    for (const name of readdirSync(abs).sort()) {
      const folder = path.join(abs, name);
      if (!statSync(folder).isDirectory()) continue;
      if (byName.has(name)) throw new ExpectedError(`the case ${name} is in ${byName.get(name).dir}/ and in ${dir}/: a case's name is unique (QA-4)`);
      const file = path.join(folder, 'case.toml');
      const platforms = existsSync(file) ? casePlatforms(readFileSync(file, 'utf8'), `${dir}/${name}/case.toml`) : [...PLATFORMS];
      byName.set(name, { name, dir, platforms });
    }
  }
  return [...byName.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

/**
 * What the report of a platform must hold. Returns { scenarios, cases, … }: the scenarios as
 * tools/spec/list.mjs lists them for the platform, without the manual checks (QA-7), and the
 * names of the platform's cases. Throws ExpectedError when the specs have lint findings: their
 * scenarios cannot be listed then.
 */
export function expectedEntries(root, platform) {
  if (!PLATFORMS.includes(platform)) throw new ExpectedError(`unknown platform ${platform}`);
  const { findings, scenarios: all } = list(root);
  if (findings.length) {
    throw new ExpectedError(`the specs have ${findings.length} lint finding${findings.length === 1 ? '' : 's'}, so their scenarios cannot be listed (node tools/spec/lint.mjs):\n${findings.slice(0, 20).map(formatFinding).join('\n')}`);
  }
  const own = all.filter((s) => s.platforms.includes(platform));
  return {
    scenarios: own.filter((s) => s.kind !== 'manual'),
    // what a report must not hold, kept to say why an extra entry is extra
    manualChecks: all.filter((s) => s.kind === 'manual'),
    otherPlatforms: all.filter((s) => s.kind !== 'manual' && !s.platforms.includes(platform)),
    cases: allCases(root).filter((c) => c.platforms.includes(platform)).map((c) => c.name),
  };
}
