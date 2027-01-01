import type { Fields } from './kinds';
import type { CellRow } from './overlay';

/** Allowed on top of every tolerance, for binary floating point only (README 2.7). */
const FLOATING_POINT = 1e-9;

/** The fields whose order doesn't matter (README 3). */
const SETS = ['tiles'];

const MINUTE_MS = 60_000;

/** What a field's own comparison may use. */
interface Means {
  readonly computed: Fields;
  /** The tolerance of this name, or 0. */
  readonly allowed: (name: string) => number;
  /** The instant of a time of the case. */
  readonly instant: (time: string) => number;
}

type Own = (value: unknown, means: Means) => boolean;

const isWithin = (value: number, from: number, to: number) => value >= from - FLOATING_POINT && value <= to + FLOATING_POINT;

/** `sunrise = "05:34"`, `"present"` or `"absent"` (README 3.2) */
const event =
  (name: string): Own =>
  (value, { computed, allowed, instant }) => {
    const at = computed[name] as number | null;
    if (value === 'absent') return at === null;
    if (at === null) return false;
    const most = allowed('event_minutes') * MINUTE_MS;
    return value === 'present' || isWithin(at - instant(value as string), -most, most);
  };

const eventBetween =
  (name: string): Own =>
  (value, { computed, allowed, instant }) => {
    const at = computed[name] as number | null;
    const [from, to] = (value as [string, string]).map(instant) as [number, number];
    const most = allowed('event_minutes') * MINUTE_MS;
    return at !== null && isWithin(Math.round(at / MINUTE_MS) * MINUTE_MS, from - most, to + most);
  };

type Periods = readonly { readonly start: number; readonly end: number }[];

/** README 3.4 */
const periods: Own = (value, { computed, allowed, instant }) => {
  const actual = computed.periods as Periods | 'unknown';
  if (actual === 'unknown') return false;
  const wanted = (value as [string, string][]).map(([start, end]) => ({ start: instant(start), end: instant(end) }));
  const most = allowed('boundary_minutes') * MINUTE_MS + allowed('boundary_seconds') * 1000;
  const sliver = allowed('sliver_minutes') * MINUTE_MS;
  const isMatch = (a: Periods, b: Periods) =>
    a.length === b.length &&
    a.every(({ start, end }, i) => {
      const other = b[i] as Periods[number];
      return isWithin(start - other.start, -most, most) && isWithin(end - other.end, -most, most);
    });
  return withoutSlivers(actual, sliver).some((a) => withoutSlivers(wanted, sliver).some((b) => isMatch(a, b)));
};

/** The periods, and every list that comes from leaving out short periods and short gaps. */
function withoutSlivers(all: Periods, sliver: number): Periods[] {
  const shorter = all.flatMap((period, i) => {
    const next = all[i + 1];
    const lists: Periods[] = [];
    if (period.end - period.start < sliver) lists.push(all.toSpliced(i, 1));
    if (next && next.start - period.end < sliver) lists.push(all.toSpliced(i, 2, { start: period.start, end: next.end }));
    return lists;
  });
  return [all, ...shorter.flatMap((list) => withoutSlivers(list, sliver))];
}

interface Region {
  readonly north_from_m?: number;
  readonly north_to_m?: number;
  readonly state: string;
}

/** README 3.10 */
const regions: Own = (value, { computed, allowed }) => {
  const edge = allowed('edge_cells') * (computed.cell_m as number);
  return (value as Region[]).every(({ north_from_m: from = -Infinity, north_to_m: to = Infinity, state }) => {
    const rows = (computed.cell_rows as CellRow[]).filter(({ north_m }) => north_m > from + edge && north_m < to - edge);
    return rows.length > 0 && rows.every((row) => row.state === state);
  });
};

/** The four points of a hexadecimal digit, the first in the highest bit (README 3.17). */
const bitsOf = (digit: string) => [8, 4, 2, 1].map((bit) => (Number.parseInt(digit, 16) & bit) > 0);

/** The fields that a kind compares in its own way (README 2.7). */
const OWN: Readonly<Record<string, Own>> = {
  azimuth_deg: (value, { computed, allowed }) => {
    const apart = Math.abs((((computed.azimuth_deg as number) - (value as number) + 540) % 360) - 180);
    return isWithin(apart, 0, allowed('azimuth_deg'));
  },
  ...Object.fromEntries(
    ['civil_dawn', 'sunrise', 'sunset', 'civil_dusk'].flatMap((name) => [
      [name, event(name)],
      [`${name}_between`, eventBetween(name)],
    ]),
  ),
  order: (value, { computed }) => {
    const names = value as string[];
    return String((computed.order as string[]).filter((name) => names.includes(name))) === String(names);
  },
  periods,
  regions,
  over_30_deg: (value, { computed, allowed }) => {
    const bits = (rows: unknown) => (rows as string[]).flatMap((row) => [...row].flatMap((digit) => bitsOf(digit)));
    const [actual, wanted] = [bits(computed.over_30_deg), bits(value)];
    const differing = wanted.filter((bit, i) => bit !== actual[i]).length;
    return actual.length === wanted.length && isWithin((100 * differing) / wanted.length, 0, allowed('differing_percent'));
  },
  min_point_agreement_percent: (value, { computed }) => (computed.min_point_agreement_percent as number) >= (value as number),
  min_period_count: (value, { computed }) => (computed.min_period_count as number) >= (value as number),
};

/** What differs between the computed and the expected fields beyond the tolerance (README 2.7). */
export function compare(
  computed: Fields,
  expected: Fields,
  tolerance: Record<string, number>,
  instant: (time: string) => number,
): string[] {
  const unused = new Set(Object.keys(tolerance));
  const allowed = (name: string) => {
    unused.delete(name);
    return tolerance[name] ?? 0;
  };
  const wrong = Object.entries(expected).flatMap(([field, value]) => {
    const own = OWN[field];
    if (own) {
      if (own(value, { computed, allowed, instant })) return [];
      return [`${field}: ${JSON.stringify(computed)} in place of ${JSON.stringify(value)} within ${JSON.stringify(tolerance)}`];
    }
    if (!(field in computed)) return [`${field} can't be computed`];
    const limits = {
      below: allowed(field) + allowed(`${field}_below`),
      above: allowed(field) + allowed(`${field}_above`),
      percent: allowed(`${field}_percent`),
    };
    const matches = (actual: unknown, wanted: unknown): boolean => {
      if (Array.isArray(wanted)) {
        if (!Array.isArray(actual) || actual.length !== wanted.length) return false;
        if (SETS.includes(field) && wanted.every((item) => typeof item === 'string')) {
          return wanted.every((item) => actual.includes(item));
        }
        return wanted.every((item, i) => matches(actual[i], item));
      }
      if (typeof wanted !== 'number' || typeof actual !== 'number') return actual === wanted;
      const relative = (Math.abs(wanted) * limits.percent) / 100 + FLOATING_POINT;
      return actual >= wanted - limits.below - relative && actual <= wanted + limits.above + relative;
    };
    const texts = [computed[field], value, limits].map((part) => JSON.stringify(part));
    return matches(computed[field], value) ? [] : [`${field}: ${texts[0]} in place of ${texts[1]} within ${texts[2]}`];
  });
  return [...wrong, ...[...unused].map((name) => `The tolerance ${name} belongs to no field`)];
}
