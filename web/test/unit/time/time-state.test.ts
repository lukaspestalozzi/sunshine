/**
 * The selected time (DOM-16) and what changes it: launch (TIME-4), `Now` (TIME-6), the date and clock
 * dialogs (TIME-5, TIME-7), `Earlier` and `Later` (TIME-12) and the rounding of TIME-13.
 */
import { signal } from '@preact/signals';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { OverlaySelection } from '../../../src/app/app';
import { OFF_STEP_MINUTES, createTimeState } from '../../../src/app/time';
import { sunShadeResolution } from '../../../src/core/settings/resolution';
import { DEFAULT_SETTINGS } from '../../../src/core/settings/schema';
import type { StepMinutes } from '../../../src/core/time';
import { MINUTE_MS, STEP_MINUTES, clockText, daySteps, parseIsoDate, type CalendarDate } from '../../../src/core/time';

const ZH = 'Europe/Zurich';
const date = (text: string): CalendarDate => parseIsoDate(text) as CalendarDate;
/** An instant from a wall-clock reading and its UTC offset in minutes. */
const at = (d: string, hm: string, offsetMinutes: number): number =>
  Date.parse(`${d}T${hm}:00Z`) - offsetMinutes * MINUTE_MS;

function setup(now: number, zone = ZH, step: StepMinutes = 5) {
  let clockNow = now;
  const overlay = signal<OverlaySelection>('off');
  const sunShadeStep = signal<StepMinutes>(step);
  const recorded: number[] = [];
  const time = createTimeState({
    clock: { now: () => clockNow },
    zone,
    overlay,
    sunShadeStep,
    probe: { selectedTime: (t) => recorded.push(t) },
  });
  return {
    time,
    overlay,
    sunShadeStep,
    recorded,
    setNow: (t: number) => {
      clockNow = t;
    },
    shown: () => clockText(zone, time.selected.value),
  };
}

describe('selected time at launch (TIME-4, DOM-16)', () => {
  it('is the current time truncated to the minute, and is no change', () => {
    const { time, recorded } = setup(at('2025-12-21', '12:00', 60) + 59_999);
    expect(time.selected.value).toBe(at('2025-12-21', '12:00', 60));
    expect(time.date.value).toEqual(date('2025-12-21'));
    expect(time.stepMinutes.value).toBe(OFF_STEP_MINUTES);
    expect(recorded).toEqual([]);
  });

  it('does not follow the clock', () => {
    const { time, setNow } = setup(at('2025-12-21', '12:00', 60));
    setNow(at('2025-12-21', '12:30', 60));
    expect(time.selected.value).toBe(at('2025-12-21', '12:00', 60));
  });

  it('keeps the same day object while the time changes within the day', () => {
    const { time } = setup(at('2025-12-21', '12:00', 60));
    const day = time.day.value;
    time.later();
    expect(time.day.value).toBe(day);
  });
});

describe('Now (TIME-6)', () => {
  it('selects the current time truncated to the minute, also from another date', () => {
    const { time, setNow, shown, recorded } = setup(at('2025-12-21', '12:00', 60));
    time.selectDate(date('2026-06-21'));
    setNow(at('2025-12-21', '12:07', 60) + 30_000);
    time.returnToNow();
    expect(time.selected.value).toBe(at('2025-12-21', '12:07', 60));
    expect(shown()).toBe('12:07');
    expect(recorded.at(-1)).toBe(time.selected.value);
  });

  it('rounds while Sun & shade is selected', () => {
    const { time, overlay, setNow, shown } = setup(at('2025-12-21', '12:00', 60), ZH, 10);
    overlay.value = 'sun-shade';
    setNow(at('2025-12-21', '12:14', 60));
    time.returnToNow();
    expect(shown()).toBe('12:10');
    setNow(at('2025-12-21', '12:15', 60));
    time.returnToNow();
    expect(shown()).toBe('12:20');
  });
});

describe('the date dialog (TIME-5)', () => {
  it('keeps the wall-clock time of day on the new date', () => {
    const { time } = setup(at('2025-12-21', '12:00', 60));
    time.selectDate(date('2026-06-21'));
    expect(time.selected.value).toBe(at('2026-06-21', '12:00', 120));
    expect(time.date.value).toEqual(date('2026-06-21'));
  });

  it('moves a time that the new date skips forward by the gap (DOM-16)', () => {
    const { time } = setup(at('2025-03-29', '02:30', 60));
    time.selectDate(date('2025-03-30'));
    expect(time.selected.value).toBe(at('2025-03-30', '03:30', 120));
  });

  it('takes the first occurrence of a time that the new date repeats (DOM-16)', () => {
    const { time } = setup(at('2025-10-25', '02:30', 120));
    time.selectDate(date('2025-10-26'));
    expect(time.selected.value).toBe(at('2025-10-26', '02:30', 120));
  });

  it('rounds the kept time to a step of the new date (Lord Howe, 20 min)', () => {
    const { time, overlay, shown } = setup(at('2025-10-04', '03:00', 630), 'Australia/Lord_Howe', 20);
    overlay.value = 'sun-shade';
    expect(shown()).toBe('03:00');
    time.selectDate(date('2025-10-05'));
    // 03:00 is 150 min after the 23.5 h day's start, halfway between 02:50 and 03:10 UTC+11.
    expect(time.selected.value).toBe(at('2025-10-05', '03:10', 660));
  });
});

describe('the clock dialog (TIME-7)', () => {
  it('sets the wall-clock time on the selected date', () => {
    const { time } = setup(at('2025-12-21', '12:00', 60));
    time.selectClock(7, 42);
    expect(time.selected.value).toBe(at('2025-12-21', '07:42', 60));
  });

  it('resolves a skipped time forward and a repeated time to its first occurrence', () => {
    const spring = setup(at('2025-03-30', '12:00', 120));
    spring.time.selectClock(2, 30);
    expect(spring.time.selected.value).toBe(at('2025-03-30', '03:30', 120));
    const fall = setup(at('2025-10-26', '12:00', 60));
    fall.time.selectClock(2, 30);
    expect(fall.time.selected.value).toBe(at('2025-10-26', '02:30', 120));
  });

  it('rounds while Sun & shade is selected: 15:32 → 15:30, 15:33 → 15:35', () => {
    const { time, overlay, shown } = setup(at('2025-12-21', '12:00', 60));
    overlay.value = 'sun-shade';
    time.selectClock(15, 32);
    expect(shown()).toBe('15:30');
    time.selectClock(15, 33);
    expect(shown()).toBe('15:35');
  });

  it('rounds by real time since the day start (DOM-19: Zurich 2025-03-30, 10 min)', () => {
    const { time, overlay } = setup(at('2025-03-30', '12:00', 120), ZH, 10);
    overlay.value = 'sun-shade';
    time.selectClock(3, 4);
    expect(time.selected.value).toBe(at('2025-03-30', '03:00', 120));
  });
});

describe('rounding when Sun & shade becomes selected or its step changes (TIME-13)', () => {
  it('rounds once on selection, again on a step change, and keeps the time on leaving', () => {
    const { time, overlay, sunShadeStep, shown, recorded } = setup(at('2025-12-21', '12:04', 60), ZH, 10);
    overlay.value = 'sun-shade';
    expect(shown()).toBe('12:00');
    time.selectClock(12, 5);
    expect(shown()).toBe('12:10'); // halfway: the later step
    sunShadeStep.value = 20;
    expect(shown()).toBe('12:20');
    expect(time.stepMinutes.value).toBe(20);
    overlay.value = 'off';
    expect(shown()).toBe('12:20');
    expect(time.stepMinutes.value).toBe(OFF_STEP_MINUTES);
    expect(recorded).toEqual([
      at('2025-12-21', '12:00', 60),
      at('2025-12-21', '12:10', 60),
      at('2025-12-21', '12:20', 60),
    ]);
  });

  it('does not round while Off, also on a step change', () => {
    const { overlay, sunShadeStep, shown } = setup(at('2025-12-21', '12:04', 60), ZH, 10);
    sunShadeStep.value = 30;
    expect(shown()).toBe('12:04');
    expect(overlay.value).toBe('off');
  });

  it('rounds a time after the last step to the last step', () => {
    const { overlay, shown } = setup(at('2025-12-21', '23:56', 60), ZH, 10);
    overlay.value = 'sun-shade';
    expect(shown()).toBe('23:50');
  });

  it('keeps the selected time on a step under any sequence of changes (property)', () => {
    type Op =
      | { op: 'now'; minute: number }
      | { op: 'clock'; hour: number; minute: number }
      | { op: 'date'; days: number }
      | { op: 'earlier' }
      | { op: 'later' }
      | { op: 'step'; step: StepMinutes };
    const op = fc.oneof(
      fc.record({ op: fc.constant('now' as const), minute: fc.integer({ min: 0, max: 3 * 24 * 60 }) }),
      fc.record({
        op: fc.constant('clock' as const),
        hour: fc.integer({ min: 0, max: 23 }),
        minute: fc.integer({ min: 0, max: 59 }),
      }),
      fc.record({ op: fc.constant('date' as const), days: fc.integer({ min: -400, max: 400 }) }),
      fc.record({ op: fc.constant('earlier' as const) }),
      fc.record({ op: fc.constant('later' as const) }),
      fc.record({ op: fc.constant('step' as const), step: fc.constantFrom(...STEP_MINUTES) }),
    );
    const zones = fc.constantFrom(ZH, 'America/New_York', 'Australia/Lord_Howe', 'Asia/Kolkata', 'UTC');
    fc.assert(
      fc.property(zones, fc.array(op, { maxLength: 20 }), (zone, ops: Op[]) => {
        const start = at('2025-03-29', '20:00', 0);
        const { time, overlay, sunShadeStep, setNow, recorded } = setup(start, zone, 15);
        overlay.value = 'sun-shade';
        for (const o of ops) {
          if (o.op === 'now') {
            setNow(start + o.minute * MINUTE_MS);
            time.returnToNow();
          } else if (o.op === 'clock') time.selectClock(o.hour, o.minute);
          else if (o.op === 'date') {
            const d = time.date.value;
            const next = new Date(Date.UTC(d.year, d.month - 1, d.day + o.days));
            time.selectDate({ year: next.getUTCFullYear(), month: next.getUTCMonth() + 1, day: next.getUTCDate() });
          } else if (o.op === 'earlier') time.earlier();
          else if (o.op === 'later') time.later();
          else sunShadeStep.value = o.step;
          expect(daySteps(time.day.value, time.stepMinutes.value)).toContain(time.selected.value);
        }
        // Every change is recorded, and only changes.
        for (let i = 1; i < recorded.length; i++) expect(recorded[i]).not.toBe(recorded[i - 1]);
        if (recorded.length > 0) expect(recorded.at(-1)).toBe(time.selected.value);
      }),
      { numRuns: 200 },
    );
  });
});

describe('Earlier and Later (TIME-12)', () => {
  it('select the neighbouring steps and stay within the day', () => {
    const { time, shown } = setup(at('2025-12-21', '12:02', 60));
    time.later();
    expect(shown()).toBe('12:05');
    time.earlier();
    expect(shown()).toBe('12:00');
    time.earlier();
    expect(shown()).toBe('11:55');
    time.selectClock(0, 0);
    time.earlier();
    expect(shown()).toBe('00:00');
    time.selectClock(23, 58);
    time.later();
    expect(shown()).toBe('23:55');
    time.earlier();
    expect(shown()).toBe('23:50');
  });
});

describe('the Sun & shade step of the shade resolution (SHADE-15)', () => {
  it('maps the presets and a custom step', () => {
    expect(sunShadeResolution({ ...DEFAULT_SETTINGS, shadeResolution: 'Fast' })).toEqual({
      cellPt: 4,
      stepMinutes: 10,
    });
    expect(sunShadeResolution({ ...DEFAULT_SETTINGS, shadeResolution: 'Normal' })).toEqual({
      cellPt: 2,
      stepMinutes: 5,
    });
    expect(sunShadeResolution({ ...DEFAULT_SETTINGS, shadeResolution: 'Detailed' })).toEqual({
      cellPt: 1,
      stepMinutes: 5,
    });
    expect(
      sunShadeResolution({ ...DEFAULT_SETTINGS, shadeResolution: 'Custom', customCellPt: 8, customStepMin: 20 }),
    ).toEqual({ cellPt: 8, stepMinutes: 20 });
  });
});
