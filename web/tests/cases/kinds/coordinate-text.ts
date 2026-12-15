// The kind `coordinate-text` (spec/cases/README.md 3.14): the text of a position in one of the
// coordinate formats of EARTH-5, as the app writes it. Input: `lat`, `lon`, `format` (the name of
// the `Coordinates` setting).

import { type CaseFile, MalformedCase } from '../case-file.ts';
import { compareExact, type Finding } from '../compare.ts';
import type { CaseContext } from '../context.ts';

type Core = typeof import('../../../src/core/coords.ts');
type Format = Parameters<Core['formatCoordinates']>[1];

/** The values of the setting `Coordinates` (CFG-1, EARTH-5) and the app's names for them. */
const FORMATS: Readonly<Record<string, Format>> = {
  Decimal: 'decimal',
  'Degrees, minutes, seconds': 'dms',
  'Swiss grid LV95': 'lv95',
};

export async function check(c: CaseFile, ctx: CaseContext<Core>): Promise<Finding[]> {
  const p = { lat: c.input.number('lat'), lon: c.input.number('lon') };
  const name = c.input.string('format');
  const format = FORMATS[name];
  if (format === undefined) throw new MalformedCase(`input.format ${JSON.stringify(name)} is no coordinate format`);
  return compareExact(c, 'text', ctx.calc.formatCoordinates(p, format));
}
