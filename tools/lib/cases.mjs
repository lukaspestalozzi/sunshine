// The cases of TEST-4: the folders of `spec/cases/` and `spec/extra-cases/`, and the platforms each
// runs on. Trust-critical (PROJ-3): the rule check and the report check read the cases here.
//
// Which cases a platform runs follows the platform's case runner (for the web,
// web/test/cases/engine/case-file.ts) and `spec/cases/README.md` 1: every folder is a case (files
// such as README.md are not); `platforms` absent means all three platforms; a case whose
// `platforms` cannot be read, is empty or names an unknown platform runs everywhere (and fails
// there). An added case whose name is an approved case's runs under the id `extra-cases/<name>`
// (tools/report-format.md).
//
// Only the top-level `platforms = [...]` of case.toml is read, by the small reader below; the
// runners read the whole file. A case.toml that a full TOML reader rejects but this reader reads
// counts here for the platforms it names, while the runners run it everywhere: its report entry
// is then missing or extra on another platform, so the difference is not silent.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { byCodeUnits } from './specs.mjs';

const PLATFORMS = ['android', 'ios', 'web'];

/**
 * The `platforms` of a case.toml as an array, or null when the case runs on every platform
 * (absent, empty, unreadable, or naming an unknown platform).
 */
export function platformsOf(toml) {
  const top = toml.split(/^\s*\[/m)[0]; // the keys before the first [table]
  const m = /^\s*platforms\s*=\s*\[([^\]]*)\]/m.exec(top);
  if (!m) return null;
  const items = m[1]
    .replace(/#.*$/gm, '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s !== '');
  const names = items.map((s) => /^"([^"]*)"$|^'([^']*)'$/.exec(s)).map((x) => (x ? (x[1] ?? x[2]) : null));
  if (names.length === 0 || names.some((p) => !PLATFORMS.includes(p))) return null;
  return names;
}

/** Every case: [{ name, area: 'cases'|'extra-cases', source, platforms }], approved cases first. */
export function readCases(root) {
  const cases = [];
  for (const area of ['cases', 'extra-cases']) {
    const dir = join(root, 'spec', area);
    if (!existsSync(dir)) continue;
    const names = readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => e.name);
    for (const name of names.sort(byCodeUnits)) {
      const file = join(dir, name, 'case.toml');
      const platforms = existsSync(file) ? platformsOf(readFileSync(file, 'utf8')) : null;
      cases.push({ name, area, source: `spec/${area}/${name}`, platforms });
    }
  }
  return cases;
}

/** The report ids of the cases that a platform runs (tools/report-format.md). */
export function caseIdsOf(cases, platform) {
  const ids = [];
  const names = new Set();
  for (const c of cases) {
    if (c.platforms !== null && !c.platforms.includes(platform)) continue;
    ids.push(names.has(c.name) ? `${c.area}/${c.name}` : c.name);
    names.add(c.name);
  }
  return ids;
}
