import { type CalendarDate, clockMinutes, dayOf, offsetIn, offsetText } from '../src/core/time';

export function dateOf(text: string): CalendarDate {
  const [year, month, day] = text.split('-').map(Number) as [number, number, number];
  return { year, month, day };
}

/** The instant of a time of a case, `HH:MM[:SS][ UTC+1]` or `24:00`. One that isn't clear makes the case malformed (README 2.3). */
export function instantOf(text: string, date: string, zone: string): number {
  const day = dayOf(dateOf(date), zone);
  if (text === '24:00') return day.end;
  const [clock, offset] = text.split(' ') as [string, string?];
  const [hours, minutes, seconds = 0] = clock.split(':').map(Number) as [number, number, number?];
  const found: number[] = [];
  for (let instant = day.start; instant < day.end; instant += 60_000) {
    if (clockMinutes(day, instant) !== hours * 60 + minutes) continue;
    if (offset === undefined || offset === offsetText(offsetIn(day, instant))) found.push(instant + seconds * 1000);
  }
  const [instant] = found;
  if (instant === undefined || found.length > 1) throw new Error(`${text} occurs ${found.length} times on ${date} in ${zone}`);
  return instant;
}
