/**
 * Fresh and old positions (LOC-12, decision D10): a position received while the map screen was
 * visible is fresh for F = 30 s, counted on S from its arrival. Time in the background does not
 * count (the page hidden, DOM-30, WEB-13): the age stands still while the page is hidden and goes on
 * when it is visible again. Time on a page over the map counts, as the map screen is not in the
 * background then.
 */

/** LOC-12: F, within 20–60 s (PROJ-14, D10). */
export const FRESH_MS = 30_000;

/** A position's age: what it has accrued, and since when it accrues (null while the page is hidden). */
export interface Age {
  readonly accruedMs: number;
  readonly since: number | null;
}

/** The age of a position that arrived at `arrivedAt` and is taken at `now` (≥ arrivedAt). */
export function ageFrom(arrivedAt: number, now: number, visible: boolean): Age {
  const accruedMs = Math.max(0, now - arrivedAt);
  return { accruedMs, since: visible ? now : null };
}

export function ageMs(age: Age, now: number): number {
  return age.accruedMs + (age.since === null ? 0 : Math.max(0, now - age.since));
}

/** The page turns hidden: the age stops. */
export function pause(age: Age, now: number): Age {
  return age.since === null ? age : { accruedMs: ageMs(age, now), since: null };
}

/** The page is visible again: the age goes on from where it stopped. */
export function resume(age: Age, now: number): Age {
  return age.since !== null ? age : { accruedMs: age.accruedMs, since: now };
}

/** LOC-12: received at most F ago. */
export function isFresh(age: Age, now: number, freshMs = FRESH_MS): boolean {
  return ageMs(age, now) <= freshMs;
}

/**
 * How long from `now` until the position turns old, the first whole millisecond after F; null while
 * the age stands still (it cannot turn old then).
 */
export function msUntilOld(age: Age, now: number, freshMs = FRESH_MS): number | null {
  if (age.since === null) return null;
  return Math.max(0, freshMs + 1 - ageMs(age, now));
}
