// The kind `day-steps` (spec/cases/README.md 3.3): the selected day (CLOCK-3) and its steps
// (CLOCK-4) for a date and zone, by the app's `dayWindow` and `daySteps`.

import { type CaseFile, MalformedCase } from '../case-file.ts';
import { compareExact, compareNumber, type Finding } from '../compare.ts';
import type { CaseContext } from '../context.ts';

type Core = typeof import('../../../src/core/time.ts');

const HOUR_MS = 3_600_000;

/** `YYYY-MM-DD` as a date of the calendar. */
export function localDate(text: string): { y: number; m: number; d: number } {
  const m = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(text);
  if (!m) throw new MalformedCase(`${JSON.stringify(text)} is no date YYYY-MM-DD`);
  return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
}

export async function check(c: CaseFile, ctx: CaseContext<Core>): Promise<Finding[]> {
  const date = localDate(c.input.string('date'));
  const zone = ctx.calc.zoneRules(c.input.string('zone'));
  const sizes = c.input.integers('step_minutes');
  const { start, end } = ctx.calc.dayWindow(date, zone);
  return [
    ...compareNumber(c, 'day_length_hours', (end - start) / HOUR_MS),
    ...compareExact(
      c,
      'step_counts',
      sizes.map((s) => ctx.calc.daySteps(date, zone, s).length),
    ),
  ];
}
