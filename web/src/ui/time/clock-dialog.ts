/**
 * The clock dialog's field (TIME-7, UI-43): a 24-hour `HH:MM` text field (architecture §11 D1), what
 * `OK` does with its text, and the inline error of a text that is no time (D59).
 */

/** UI-43: the inline error under the field when `OK` finds no time in it (D59). */
export const CLOCK_ERROR_TEXT = 'Enter a time from 00:00 to 23:59.';

/** `HH:MM` of the 24-hour clock, the hour also with one digit, or undefined. */
export function parseClock(text: string): { hour: number; minute: number } | undefined {
  const m = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(text);
  if (m === null) return undefined;
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  return hour <= 23 && minute <= 59 ? { hour, minute } : undefined;
}

export type ClockOk =
  | { readonly kind: 'keep' }
  | { readonly kind: 'invalid' }
  | { readonly kind: 'set'; readonly hour: number; readonly minute: number };

/**
 * What `OK` does (TIME-7). The field opened with `initial`, the selected time as `HH:mm`. The same
 * hour and minute, however typed (`2:30` for `02:30`), is the time unchanged: the selected instant
 * stays, also when it is the second occurrence of a repeated time; a changed time is set.
 */
export function clockOk(text: string, initial: string): ClockOk {
  const clock = parseClock(text);
  if (clock === undefined) return { kind: 'invalid' };
  const opened = parseClock(initial);
  if (opened !== undefined && opened.hour === clock.hour && opened.minute === clock.minute) return { kind: 'keep' };
  return { kind: 'set', hour: clock.hour, minute: clock.minute };
}
