/**
 * The definitions cover STEPS.md section 6 for the web: every step whose "On" column includes the
 * web (`all`, `web`, `web, android`) is defined exactly once, with its number and its pattern as
 * STEPS.md writes them, and no other step is defined. Read from the step files' source, so that
 * the test needs no browser.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { expand } from '../support/expand';
import { PARAM_TYPES } from '../support/params';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const stepsDir = fileURLToPath(new URL('../steps/', import.meta.url));

interface Row {
  num: number;
  pattern: string;
  on: string;
  section: string;
}

function stepsMdRows(): Row[] {
  const rows: Row[] = [];
  let section = '';
  for (const line of readFileSync(join(root, 'openspec/STEPS.md'), 'utf8').split('\n')) {
    if (line.startsWith('## ')) section = '';
    const h = /^### (6\.\d+) /.exec(line);
    if (h) section = h[1]!;
    const m = section ? /^\| (\d+) \| `([^`]*)` \|/.exec(line) : null;
    if (!m) continue;
    const cells = line.split(' | ');
    rows.push({
      num: Number(m[1]),
      pattern: m[2]!,
      on: cells[cells.length - 1]!.replace(/\s*\|\s*$/, '').trim(),
      section,
    });
  }
  return rows;
}

function definedSteps(): { num: number; pattern: string; file: string }[] {
  const out: { num: number; pattern: string; file: string }[] = [];
  for (const f of readdirSync(stepsDir).filter((x) => x.endsWith('.steps.ts'))) {
    const src = readFileSync(join(stepsDir, f), 'utf8');
    for (const m of src.matchAll(/\b(?:given|when|then)\(\s*(\d+),\s*(['"])(.*?)\2,/g)) {
      out.push({ num: Number(m[1]), pattern: m[3]!.replace(/\\'/g, "'"), file: f });
    }
  }
  return out;
}

const webOn = (on: string): boolean =>
  on
    .split(',')
    .map((s) => s.trim())
    .some((s) => s === 'all' || s === 'web');

describe('the definitions and STEPS.md section 6', () => {
  const rows = stepsMdRows();
  const defined = definedSteps();

  test('STEPS.md section 6 is read whole', () => {
    expect(rows.length).toBeGreaterThan(200);
    expect(new Set(rows.map((r) => r.num)).size).toBe(rows.length);
    for (const r of rows)
      expect(['all', 'apps', 'web', 'android', 'ios', 'web, android'], `step ${r.num}`).toContain(r.on);
  });

  test('every web step is defined once, with its pattern, in the file of its group', () => {
    for (const r of rows.filter((x) => webOn(x.on))) {
      const d = defined.filter((x) => x.num === r.num);
      expect(d, `step ${r.num} ${r.pattern}`).toHaveLength(1);
      expect(d[0]!.pattern, `step ${r.num}`).toBe(r.pattern);
      expect(
        d[0]!.file.startsWith(`${r.section.replace('6.', '6.').replace(/^6\.(\d)$/, '6.0$1')}-`),
        `step ${r.num} in ${d[0]!.file}`,
      ).toBe(true);
    }
  });

  test('no step that is not for the web is defined', () => {
    const web = new Set(rows.filter((x) => webOn(x.on)).map((x) => x.num));
    expect(defined.filter((d) => !web.has(d.num)).map((d) => d.num)).toEqual([]);
  });

  test('every pattern expands into Cucumber expressions with known parameter types', () => {
    const names = new Set(PARAM_TYPES.map((t) => t.name));
    for (const r of rows.filter((x) => webOn(x.on))) {
      const ex = expand(r.pattern);
      expect(ex.length, `step ${r.num}`).toBeGreaterThan(0);
      for (const e of ex) for (const n of e.paramNames) expect(names.has(n), `{${n}} of step ${r.num}`).toBe(true);
    }
  });
});
