/**
 * The selected time (DOM-16) and what the user does with it: the date and clock dialogs (TIME-5,
 * TIME-7), `Now` (TIME-6), the tape's steps (TIME-8, DOM-19), `Earlier` and `Later` (TIME-12) and the
 * rounding while `Sun & shade` is selected (TIME-13). Kept while the app runs, never stored (TIME-4).
 *
 * Every change of the selected instant is reported to the probe (STEPS.md 4.6 item 10), also each
 * step that a gesture passes, so that the tests can see that none was skipped (TIME-10).
 */
import { computed, effect, signal } from '@preact/signals';
import type { ReadonlySignal } from '@preact/signals';
import type { CalendarDate, DayWindow, Instant, StepMinutes } from '../core/time';
import {
  dateAt,
  dayWindow,
  resolveWallTime,
  roundToStep,
  stepAfter,
  stepBefore,
  truncateToMinute,
  wallTimeAt,
} from '../core/time';
import type { Clock } from '../ports/clock';
import type { Probe } from '../ports/probe';
import type { OverlaySelection } from './app';

/** TIME-8: the tape's step while `Off` is selected. */
export const OFF_STEP_MINUTES: StepMinutes = 5;

export interface TimeDeps {
  readonly clock: Pick<Clock, 'now'>;
  /** The device's zone at launch (DOM-15). */
  readonly zone: string;
  readonly overlay: ReadonlySignal<OverlaySelection>;
  /** The `Sun & shade` step of the shade resolution selected now (SHADE-15). */
  readonly sunShadeStep: ReadonlySignal<StepMinutes>;
  readonly probe: Pick<Probe, 'selectedTime'>;
}

export interface TimeState {
  readonly zone: string;
  /** The selected instant (DOM-16). */
  readonly selected: ReadonlySignal<Instant>;
  /** Its wall-clock date in the device's zone. */
  readonly date: ReadonlySignal<CalendarDate>;
  /** The selected day (DOM-17). */
  readonly day: ReadonlySignal<DayWindow>;
  /** The tape's step size (TIME-8). */
  readonly stepMinutes: ReadonlySignal<StepMinutes>;
  /** TIME-13: the selected time is always one of the tape's steps. */
  readonly onSteps: ReadonlySignal<boolean>;
  /** S now, for the date chip's year (TIME-2). */
  now(): Instant;
  /** TIME-6. */
  returnToNow(): void;
  /** TIME-5: `OK` in the date dialog. */
  selectDate(date: CalendarDate): void;
  /** TIME-7: `OK` in the clock dialog with a changed hour or minute. */
  selectClock(hour: number, minute: number): void;
  /** TIME-12. */
  earlier(): void;
  later(): void;
  /** A gesture on the tape selected this instant of the selected day (TIME-10). */
  select(at: Instant): void;
  dispose(): void;
}

export function createTimeState(deps: TimeDeps): TimeState {
  const { clock, zone, overlay, sunShadeStep, probe } = deps;
  // TIME-4: the current time truncated to the minute; it does not follow the clock afterwards.
  const selected = signal(truncateToMinute(zone, clock.now()));
  // Dates are compared by value, so that a time change within the day keeps the same day object.
  const dateKey = computed(() => {
    const d = dateAt(zone, selected.value);
    return `${d.year}-${d.month}-${d.day}`;
  });
  const date = computed(() => {
    void dateKey.value;
    return dateAt(zone, selected.peek());
  });
  const day = computed(() => dayWindow(date.value, zone));
  const onSteps = computed(() => overlay.value === 'sun-shade');
  const stepMinutes = computed<StepMinutes>(() => (onSteps.value ? sunShadeStep.value : OFF_STEP_MINUTES));

  function set(at: Instant): void {
    if (at === selected.peek()) return;
    selected.value = at;
    probe.selectedTime(at);
  }

  /** TIME-13: on a step of its own day while `Sun & shade` is selected. */
  function rounded(at: Instant): Instant {
    if (!onSteps.peek()) return at;
    return roundToStep(dayWindow(dateAt(zone, at), zone), stepMinutes.peek(), at);
  }

  let lastOverlay = overlay.peek();
  let lastStep = sunShadeStep.peek();
  const stopRounding = effect(() => {
    const o = overlay.value;
    const s = sunShadeStep.value;
    const becameSelected = o === 'sun-shade' && lastOverlay !== 'sun-shade';
    const stepChanged = o === 'sun-shade' && s !== lastStep;
    lastOverlay = o;
    lastStep = s;
    if (becameSelected || stepChanged) set(rounded(selected.peek()));
  });

  return {
    zone,
    selected,
    date,
    day,
    stepMinutes,
    onSteps,
    now: () => clock.now(),
    returnToNow() {
      set(rounded(truncateToMinute(zone, clock.now())));
    },
    selectDate(d) {
      // The wall-clock time of day is kept (seconds aside: the selected time is on a minute).
      const w = wallTimeAt(zone, selected.peek());
      const at = resolveWallTime(zone, { ...d, hour: w.hour, minute: w.minute, second: 0, millisecond: 0 });
      set(rounded(at));
    },
    selectClock(hour, minute) {
      const d = date.peek();
      set(rounded(resolveWallTime(zone, { ...d, hour, minute, second: 0, millisecond: 0 })));
    },
    earlier() {
      set(stepBefore(day.peek(), stepMinutes.peek(), selected.peek()));
    },
    later() {
      set(stepAfter(day.peek(), stepMinutes.peek(), selected.peek()));
    },
    select: set,
    dispose: stopRounding,
  };
}
