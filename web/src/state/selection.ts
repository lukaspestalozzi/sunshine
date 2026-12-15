// The selected time and day, `Now` and the zone (CLOCK-1 to CLOCK-4, INFO-4, INFO-11; D4.10).
// A typed stub: package 23 writes it.
// biome-ignore-all lint/correctness/noUnusedFunctionParameters: a stub names its parameters as D4 does

import { type ReadonlySignal, signal } from '@preact/signals';
import type { AppContext } from '../app/context.ts';
import type { ZoneRules } from '../core/time.ts';
import type { Instant, LocalDate } from '../core/types.ts';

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

/** Inert: the clock's now, truncated to the minute (INFO-4), and nothing changes it. Until package 23
 *  writes the selection, the zone has the browser's id and no offset, the date is the time's date in UTC,
 *  and the day has no steps. */
export function createTimeSelection(ctx: AppContext): TimeSelection {
  const now = ctx.platform.clock.now();
  const time = now - (((now % MINUTE_MS) + MINUTE_MS) % MINUTE_MS);
  const utc = new Date(time);
  return {
    zone: signal<ZoneRules>({ id: ctx.platform.env.zone(), offsetAt: () => 0 }),
    time: signal<Instant>(time),
    date: signal<LocalDate>({ y: utc.getUTCFullYear(), m: utc.getUTCMonth() + 1, d: utc.getUTCDate() }),
    followsNow: signal(true),
    stepMin: signal(5),
    steps: signal<readonly Instant[]>([]),
    setTime(): void {},
    setDate(): void {},
    setNow(): void {},
  };
}
