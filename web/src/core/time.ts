// Zone rules, the selected day, steps and wall-clock formats (CLOCK-1 to CLOCK-4, INFO-4; D4.1).
// A typed stub: package 14 writes the bodies. This is the only module of core/ that may use Intl.
// biome-ignore-all lint/correctness/noUnusedFunctionParameters: a stub names its parameters as D4 does

import type { Instant, LocalDate, LocalTime } from './types.ts';

export interface ZoneRules {
  readonly id: string;
  /** minutes east of UTC at t */
  offsetAt(t: Instant): number;
}

/** The only user of Intl in core. */
export function zoneRules(id: string): ZoneRules {
  throw new Error('not implemented: zoneRules');
}

export function toLocal(t: Instant, z: ZoneRules): LocalTime {
  throw new Error('not implemented: toLocal');
}

/** CLOCK-2: a skipped wall-clock time moves forward by the gap; a repeated one is its first occurrence. */
export function fromLocal(l: LocalTime, z: ZoneRules): Instant {
  throw new Error('not implemented: fromLocal');
}

/** CLOCK-3. */
export function dayWindow(date: LocalDate, z: ZoneRules): { start: Instant; end: Instant } {
  throw new Error('not implemented: dayWindow');
}

/** CLOCK-4. */
export function daySteps(date: LocalDate, z: ZoneRules, stepMin: number): Instant[] {
  throw new Error('not implemented: daySteps');
}

/** CLOCK-4, index. */
export function nearestStep(t: Instant, steps: readonly Instant[], stepMin: number): number {
  throw new Error('not implemented: nearestStep');
}

export function addDays(date: LocalDate, n: number): LocalDate {
  throw new Error('not implemented: addDays');
}

/** "HH:mm". */
export function formatClock(t: Instant, z: ZoneRules, opts?: { seconds?: boolean }): string {
  throw new Error('not implemented: formatClock');
}

/** INFO-4. */
export function formatDate(d: LocalDate, opts: { year: boolean }): string {
  throw new Error('not implemented: formatDate');
}

/** "UTC+1", "UTC+5:30". */
export function formatOffset(t: Instant, z: ZoneRules): string {
  throw new Error('not implemented: formatOffset');
}

/** "8 h 12 min". */
export function formatDuration(ms: number): string {
  throw new Error('not implemented: formatDuration');
}
