// The kind `sun-events` (spec/cases/README.md 3.2): the sun events of the selected day, the day
// length and the whole-day class, for an observer at sea level without terrain (SKY-3, CLOCK-3).
// Input: `lat`, `lon`, `date`, `zone`.

import { type CaseFile, MalformedCase } from '../case-file.ts';
import { caseInstant, showInstant } from '../case-time.ts';
import { compareExact, compareNumber, compareTime, expects, type Finding, ownFinding } from '../compare.ts';
import type { CaseContext } from '../context.ts';

type Core = typeof import('../../../src/core/sun.ts') & typeof import('../../../src/core/time.ts');
type Events = ReturnType<Core['sunEvents']>;

/** The events by their names in a case, with the app's names. */
const EVENTS = {
  civil_dawn: 'civilDawn',
  sunrise: 'sunrise',
  sunset: 'sunset',
  civil_dusk: 'civilDusk',
} as const satisfies Record<string, keyof Events>;
type EventName = keyof typeof EVENTS;
const isEvent = (name: unknown): name is EventName => typeof name === 'string' && Object.hasOwn(EVENTS, name);

const MINUTE_MS = 60_000;

/** `YYYY-MM-DD` as a date of the calendar. */
function localDate(text: string): { y: number; m: number; d: number } {
  const m = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(text);
  if (!m) throw new MalformedCase(`${JSON.stringify(text)} is no date YYYY-MM-DD`);
  return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
}

/**
 * `event_minutes` in milliseconds, for the kind's own comparison of the windows (README 3.2: it
 * "widens each `…_between` window at both ends"); 0 where the case gives none.
 */
function widening(c: CaseFile): number {
  if (!Object.hasOwn(c.tolerance, 'event_minutes')) return 0;
  const v = c.tolerance.event_minutes;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0)
    throw new MalformedCase(`tolerance.event_minutes must be a number, 0 or more, found ${JSON.stringify(v)}`);
  return v * MINUTE_MS;
}

export async function check(c: CaseFile, ctx: CaseContext<Core>): Promise<Finding[]> {
  const p = { lat: c.input.number('lat'), lon: c.input.number('lon') };
  const dateText = c.input.string('date');
  const zone = c.input.string('zone');
  const events = ctx.calc.sunEvents(localDate(dateText), p, ctx.calc.zoneRules(zone));
  const at = (name: EventName): number | null => events[EVENTS[name]];
  const shown = (t: number | null): string => (t === null ? 'absent' : showInstant(t, zone));

  const findings: Finding[] = [];
  for (const name of Object.keys(EVENTS) as EventName[]) {
    const t = at(name);
    // an event: a time, `"present"` or `"absent"`
    if (expects(c, name)) {
      const expected = c.expected[name];
      if (expected === 'present' || expected === 'absent')
        findings.push(ownFinding(c, name, (t !== null) === (expected === 'present'), shown(t)));
      else findings.push(...compareTime(c, name, t, { tolerance: 'event_minutes' }));
    }
    // a window: the event as the app shows it, rounded to the minute, within the widened window
    const field = `${name}_between`;
    if (expects(c, field)) {
      const window = c.expected[field];
      const [first, last] = Array.isArray(window) ? window : [];
      if (!Array.isArray(window) || window.length !== 2 || typeof first !== 'string' || typeof last !== 'string')
        throw new MalformedCase(`expected.${field} must be two times`);
      const from = caseInstant(dateText, first, zone) - widening(c);
      const to = caseInstant(dateText, last, zone) + widening(c);
      const minute = t === null ? null : Math.floor(t / MINUTE_MS + 0.5) * MINUTE_MS;
      const ok = minute !== null && from <= minute && minute <= to;
      findings.push(ownFinding(c, field, ok, shown(t), { tolerance: ['event_minutes'] }));
    }
  }

  findings.push(...compareNumber(c, 'day_length_minutes', events.dayLengthMs / MINUTE_MS));
  findings.push(...compareExact(c, 'whole_day', events.wholeDay ?? 'neither'));

  if (expects(c, 'order')) {
    const order = c.expected.order;
    if (!Array.isArray(order) || !order.every(isEvent))
      throw new MalformedCase(`expected.order must be a list of event names (${Object.keys(EVENTS).join(', ')})`);
    const times = order.map((name) => at(name));
    const ok = times.every((t, i) => t !== null && (i === 0 || (times[i - 1] as number) < t));
    // the events that occur, in the order in which they occur
    const actual = (Object.keys(EVENTS) as EventName[])
      .filter((name) => at(name) !== null)
      .sort((a, b) => (at(a) as number) - (at(b) as number));
    findings.push(ownFinding(c, 'order', ok, actual));
  }
  return findings;
}
