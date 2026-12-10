/**
 * The check of spec 9.6 on the app's own headline: the text of `#sunshine-headline` (PSUN-9) read
 * back as sun periods and compared with the expected periods of an approved `sun-periods` case
 * (REF-60), boundary by boundary within the case's `boundary_minutes`. Pure: no browser, no files.
 *
 * The comparison is strict on the number of periods: 9.6 asks for "the two sun periods of REF-60",
 * so the sliver rule of PSUN-8, which the case runner applies, does not excuse a missing or an extra
 * period here.
 */
import { parseCaseTime, type Instant } from '../cases/engine/times';

const MINUTE = 60_000;
const PREFIX = 'Sunshine ';
/** PSUN-9's texts that are not a list of periods. */
const NO_PERIODS = ['all day', 'none this day', '…', 'unknown'] as const;

export type Period = readonly [Instant, Instant];

export type HeadlineReading =
  | { readonly kind: 'periods'; readonly periods: readonly Period[] }
  | { readonly kind: 'no periods'; readonly text: (typeof NO_PERIODS)[number] }
  | { readonly kind: 'unreadable'; readonly problem: string };

/**
 * Reads a headline of PSUN-9 on the selected date in the zone: `Sunshine <start>–<end>, …`, each
 * time `HH:mm` with its DOM-18 offset where it differs from the selected time's. A period that
 * ends at the end of the day ends at `00:00`.
 */
export function readHeadline(text: string, date: string, zone: string): HeadlineReading {
  if (!text.startsWith(PREFIX)) return { kind: 'unreadable', problem: `it does not start with "${PREFIX}"` };
  const body = text.slice(PREFIX.length);
  const special = NO_PERIODS.find((s) => s === body);
  if (special !== undefined) return { kind: 'no periods', text: special };
  const periods: Period[] = [];
  for (const part of body.split(', ')) {
    const ends = part.split('–');
    if (ends.length !== 2) return { kind: 'unreadable', problem: `"${part}" is not <start>–<end>` };
    try {
      const start = parseCaseTime(ends[0]!, date, zone);
      let end = parseCaseTime(ends[1]!, date, zone);
      // PSUN-9: the end of the day is written 00:00.
      if (end <= start && /^00:00(?: |$)/.test(ends[1]!)) end = parseCaseTime('24:00', date, zone);
      periods.push([start, end]);
    } catch (e) {
      return { kind: 'unreadable', problem: `"${part}": ${(e as Error).message}` };
    }
  }
  return { kind: 'periods', periods };
}

/** The expected periods of a case, `[["HH:MM", "HH:MM"], …]`, read like the case runner reads them. */
export function expectedPeriods(periods: unknown, date: string, zone: string): Period[] {
  if (!Array.isArray(periods)) throw new Error('the case has no list of expected periods');
  return periods.map((p) => {
    if (!Array.isArray(p) || p.length !== 2 || !p.every((t) => typeof t === 'string'))
      throw new Error(`an expected period is not ["HH:MM", "HH:MM"]: ${JSON.stringify(p)}`);
    return [parseCaseTime(p[0] as string, date, zone), parseCaseTime(p[1] as string, date, zone)] as const;
  });
}

/**
 * Undefined when the headline shows exactly the expected periods, each boundary within
 * `toleranceMin` minutes; else what differs.
 */
export function headlineProblem(
  reading: HeadlineReading,
  expected: readonly Period[],
  toleranceMin: number,
): string | undefined {
  if (reading.kind === 'unreadable') return `the headline is not a headline of PSUN-9: ${reading.problem}`;
  if (reading.kind === 'no periods') return `the headline shows "${reading.text}", not ${expected.length} periods`;
  const shown = reading.periods;
  if (shown.length !== expected.length)
    return `the headline shows ${shown.length} period(s), the case expects ${expected.length}`;
  const off: string[] = [];
  shown.forEach((p, i) => {
    const e = expected[i]!;
    ([0, 1] as const).forEach((k) => {
      const which = k === 0 ? 'start' : 'end';
      const diffMin = (p[k] - e[k]) / MINUTE;
      if (Math.abs(diffMin) > toleranceMin)
        off.push(
          `period ${i + 1} ${which} is ${diffMin > 0 ? '+' : ''}${diffMin} min off (tolerance ±${toleranceMin} min)`,
        );
    });
  });
  return off.length === 0 ? undefined : off.join('; ');
}
