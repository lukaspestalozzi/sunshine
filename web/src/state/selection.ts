// The selected time and day, `Now` and the zone (CLOCK-1 to CLOCK-4, INFO-4, INFO-5, INFO-11; D4.10).
//
// - The zone is the browser's, read at the launch and at each return to the front (CLOCK-1). A change
//   keeps the selected instant; the selected date becomes that instant's date in the new zone.
// - The selected time is one instant, to the minute (CLOCK-2). At the launch and after `Now` it is the
//   clock's now truncated to the minute; it does not follow the clock (INFO-4). So nothing here sets a
//   timer: `followsNow` says only that the time was set by the launch or by `Now`, and no choice of the
//   user has changed it since.
// - The selected day is the window of the selected date (CLOCK-3); its steps are those of CLOCK-4 at the
//   step of INFO-5: 5 min with the overlay `Off`, the resolution's step (OVL-9) with `Sun & shade`.
// - While `Sun & shade` is selected the selected time is always on a step (INFO-5): `time` is the user's
//   choice moved to the nearest step, and the move sticks, so that `Off` does not bring the old time back.
//
// The overlay engine is built after this service (D4.5), so the overlay's state is linked once the app is
// composed, in a microtask; until then the overlay is `Off`, as it is at every launch (STATE-3).

import { batch, computed, effect, type ReadonlySignal, signal } from '@preact/signals';
import type { AppContext } from '../app/context.ts';
import { dayWindow, daySteps, fromLocal, nearestStep, toLocal, type ZoneRules, zoneRules } from '../core/time.ts';
import type { Instant, LocalDate } from '../core/types.ts';
import type { Settings } from '../data/settings-format.ts';

export interface TimeSelection {
  /** CLOCK-1: read at launch and at each return to the front. */
  readonly zone: ReadonlySignal<ZoneRules>;
  /** CLOCK-2 */
  readonly time: ReadonlySignal<Instant>;
  /** CLOCK-3 */
  readonly date: ReadonlySignal<LocalDate>;
  /** INFO-4 `Now` */
  readonly followsNow: ReadonlySignal<boolean>;
  /** OVL-9, from the settings. */
  readonly stepMin: ReadonlySignal<number>;
  /** CLOCK-4 */
  readonly steps: ReadonlySignal<readonly Instant[]>;
  setTime(t: Instant): void;
  setDate(d: LocalDate): void;
  setNow(): void;
}

const MINUTE_MS = 60_000;

/** An instant truncated to the minute. */
export const toMinute = (t: Instant): Instant => Math.floor(t / MINUTE_MS) * MINUTE_MS;

/** The date of an instant in a zone. */
export function dateOf(t: Instant, z: ZoneRules): LocalDate {
  const l = toLocal(t, z);
  return { y: l.y, m: l.m, d: l.d };
}

/** INFO-5 with OVL-9: the tape's step in minutes. */
export function stepMinOf(settings: Settings, overlayOn: boolean): number {
  if (!overlayOn) return 5;
  switch (settings.shadeResolution) {
    case 'fast':
      return 10;
    case 'custom':
      return settings.customStepMin;
    default:
      return 5;
  }
}

/** CLOCK-4: the step nearest to t (an exact half to the later one, after the last step the last one); t
 *  itself for a day without steps. */
export function snapToStep(t: Instant, steps: readonly Instant[], stepMin: number): Instant {
  const i = nearestStep(t, steps, stepMin);
  return i < 0 ? t : (steps[i] as Instant);
}

/** `Earlier` (INFO-5): the last step before t; the first step where there is none. */
export function earlierStep(t: Instant, steps: readonly Instant[]): Instant | null {
  let found: Instant | null = null;
  for (const s of steps) {
    if (s >= t) break;
    found = s;
  }
  return found ?? steps[0] ?? null;
}

/** `Later` (INFO-5): the first step after t; the last step where there is none. */
export function laterStep(t: Instant, steps: readonly Instant[]): Instant | null {
  for (const s of steps) if (s > t) return s;
  return steps[steps.length - 1] ?? null;
}

/** INFO-4: the wall-clock time `h:min` on a date, as CLOCK-2 resolves a skipped or repeated one. */
export function wallTimeOn(date: LocalDate, h: number, min: number, z: ZoneRules): Instant {
  return fromLocal({ y: date.y, m: date.m, d: date.d, h, min, s: 0 }, z);
}

/** The zone's rules for the browser's zone; UTC where the engine does not know its id. */
function rulesOf(id: string): ZoneRules {
  try {
    return zoneRules(id);
  } catch {
    return zoneRules('UTC');
  }
}

/** How often the link to the overlay engine is tried again while the app is being composed. */
const LINK_TRIES = 3;

export function createTimeSelection(ctx: AppContext): TimeSelection {
  const { clock, env } = ctx.platform;
  const settings = ctx.settings.values;

  const zone = signal<ZoneRules>(rulesOf(env.zone()));
  const launch = toMinute(clock.now());
  /** The user's choice; `time` is it, moved to a step while `Sun & shade` is selected. */
  const chosen = signal<Instant>(launch);
  const date = signal<LocalDate>(dateOf(launch, zone.value));
  const followsNow = signal(true);
  const overlayOn = signal(false);

  const stepMin = computed(() => stepMinOf(settings.value, overlayOn.value));
  const steps = computed<readonly Instant[]>(() => daySteps(date.value, zone.value, stepMin.value));
  const time = computed<Instant>(() =>
    overlayOn.value ? snapToStep(chosen.value, steps.value, stepMin.value) : chosen.value,
  );
  // The move to a step sticks (INFO-5: "the selected time is always on a step" while `Sun & shade` is
  // selected; after `Off` it stays where it was moved).
  effect(() => {
    const t = time.value;
    if (t !== chosen.peek()) chosen.value = t;
  });

  // CLOCK-1: the zone of the browser is read again at each return to the front; the instant stays.
  env.onVisible((visible) => {
    if (!visible) return;
    const next = rulesOf(env.zone());
    if (next.id === zone.peek().id) return;
    batch(() => {
      zone.value = next;
      date.value = dateOf(time.peek(), next);
    });
  });

  // The overlay's state, once the overlay engine exists (D4.5: it is built after this service).
  let tries = 0;
  const link = (): void => {
    let on: ReadonlySignal<boolean>;
    try {
      on = ctx.overlay.on;
    } catch {
      if (++tries < LINK_TRIES) void Promise.resolve().then(link);
      return;
    }
    effect(() => {
      overlayOn.value = on.value;
    });
  };
  void Promise.resolve().then(link);

  return {
    zone,
    time,
    date,
    followsNow,
    stepMin,
    steps,
    setTime(t: Instant): void {
      const minute = toMinute(t);
      batch(() => {
        const window = dayWindow(date.peek(), zone.peek());
        if (minute < window.start || minute >= window.end) date.value = dateOf(minute, zone.peek());
        chosen.value = minute;
        followsNow.value = false;
      });
    },
    setDate(d: LocalDate): void {
      const z = zone.peek();
      // INFO-4: the date changes and the wall-clock time stays (CLOCK-2 resolves it on the new date).
      const wall = toLocal(time.peek(), z);
      const window = dayWindow(d, z);
      const t = wallTimeOn(d, wall.h, wall.min, z);
      batch(() => {
        date.value = { y: d.y, m: d.m, d: d.d };
        chosen.value = Math.min(Math.max(t, window.start), window.end - MINUTE_MS);
        followsNow.value = false;
      });
    },
    setNow(): void {
      const now = toMinute(clock.now());
      batch(() => {
        date.value = dateOf(now, zone.peek());
        chosen.value = now;
        followsNow.value = true;
      });
    },
  };
}
