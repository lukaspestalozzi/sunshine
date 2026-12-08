// UI-36: the bundled font files cover every character the specification's texts use. The site
// bundles every subset file of @fontsource-variable/atkinson-hyperlegible-next and -mono (WEB-6);
// this checks that their unicode-ranges cover the required characters.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '../../node_modules/@fontsource-variable');

function ranges(pkg: string): [number, number][] {
  const css = readFileSync(join(ROOT, pkg, 'wght.css'), 'utf8');
  const out: [number, number][] = [];
  for (const m of css.matchAll(/unicode-range:\s*([^;]+);/g)) {
    for (const part of m[1].split(',')) {
      const r = /U\+([0-9A-Fa-f]+)(?:-([0-9A-Fa-f]+))?/.exec(part.trim());
      if (r) out.push([parseInt(r[1], 16), parseInt(r[2] ?? r[1], 16)]);
    }
  }
  return out;
}

const covered = (rs: [number, number][], cp: number) => rs.some(([a, b]) => cp >= a && cp <= b);

// The characters UI-36 names, those of DOM-34, the apostrophe forms of SRCH-22, and printable ASCII.
const REQUIRED = '−…·©°’–×\'"“”‘' + Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('');

describe('UI-36 font coverage', () => {
  for (const pkg of ['atkinson-hyperlegible-next', 'atkinson-hyperlegible-mono']) {
    it(`${pkg} covers every required character`, () => {
      const rs = ranges(pkg);
      const missing = [...REQUIRED].filter((ch) => !covered(rs, ch.codePointAt(0)!));
      expect(missing).toEqual([]);
    });
  }
});
