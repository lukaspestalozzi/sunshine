/**
 * The clock dialog's `OK` (TIME-7, UI-43) and the backdrop of the native dialogs (WEB-11): the time
 * unchanged keeps the selected instant however it is typed, also the second occurrence of a repeated
 * time; a text that is no time keeps the dialog open with its inline error.
 */
import { signal } from '@preact/signals';
import { describe, expect, it } from 'vitest';
import type { OverlaySelection } from '../../../src/app/app';
import { createTimeState } from '../../../src/app/time';
import type { StepMinutes } from '../../../src/core/time';
import { MINUTE_MS, clockText } from '../../../src/core/time';
import { isBackdropClick } from '../../../src/ui/dialogs/backdrop';
import { CLOCK_ERROR_TEXT, clockOk, parseClock } from '../../../src/ui/time/clock-dialog';

const ZH = 'Europe/Zurich';

/** What the dialog's `OK` does to the selected time. */
function ok(time: ReturnType<typeof createTimeState>, text: string, initial: string): 'invalid' | undefined {
  const answer = clockOk(text, initial);
  if (answer.kind === 'invalid') return 'invalid';
  if (answer.kind === 'set') time.selectClock(answer.hour, answer.minute);
  return undefined;
}

describe('the clock dialog (TIME-7)', () => {
  // 2025-10-26, Europe/Zurich: 02:30 occurs at 00:30 UTC (UTC+2) and again at 01:30 UTC (UTC+1).
  const secondOccurrence = Date.UTC(2025, 9, 26, 1, 30);

  it('keeps the second occurrence of a repeated time when OK confirms it unchanged, however typed', () => {
    for (const typed of ['02:30', '2:30', ' 2:30 ']) {
      const time = createTimeState({
        clock: { now: () => secondOccurrence },
        zone: ZH,
        overlay: signal<OverlaySelection>('off'),
        sunShadeStep: signal<StepMinutes>(5),
        probe: { selectedTime: () => undefined },
      });
      const initial = clockText(ZH, time.selected.peek());
      expect(initial).toBe('02:30');
      expect(ok(time, typed, initial)).toBeUndefined();
      expect(time.selected.peek()).toBe(secondOccurrence);
    }
  });

  it('sets a changed time, and finds no time in other texts', () => {
    expect(clockOk('2:31', '02:30')).toEqual({ kind: 'set', hour: 2, minute: 31 });
    expect(clockOk('14:05', '02:30')).toEqual({ kind: 'set', hour: 14, minute: 5 });
    for (const text of ['25:61', '24:00', '2:3', '', 'noon', '12.30'])
      expect(clockOk(text, '02:30')).toEqual({ kind: 'invalid' });
    expect(parseClock('23:59')).toEqual({ hour: 23, minute: 59 });
    expect(Date.UTC(2025, 9, 26, 0, 30) + 60 * MINUTE_MS).toBe(secondOccurrence);
  });

  it('names the form of a time in its inline error (UI-43)', () => {
    expect(CLOCK_ERROR_TEXT).toBe('Enter a time from 00:00 to 23:59.');
  });
});

describe('the backdrop of a native dialog (WEB-11)', () => {
  const dialog = { getBoundingClientRect: () => ({ left: 100, right: 300, top: 200, bottom: 400 }) };
  it('is a click on the dialog element outside its box', () => {
    expect(isBackdropClick(dialog, { target: dialog, clientX: 50, clientY: 300 })).toBe(true);
    expect(isBackdropClick(dialog, { target: dialog, clientX: 200, clientY: 401 })).toBe(true);
    expect(isBackdropClick(dialog, { target: dialog, clientX: 200, clientY: 300 })).toBe(false);
    expect(isBackdropClick(dialog, { target: {}, clientX: 50, clientY: 300 })).toBe(false);
  });
});
