// Locale-independent formats and rounding (DOM-32, DOM-33) and the texts built from them: times,
// durations, distances (SRCH-15), sizes (STORE-3), sun details (SUN-8). Pure.

import { offsetMinutes, offsetText, wallOf } from './time';

/**
 * Removes the binary noise of a decimal computation (e.g. 466863.49999999994 → 466863.5) so that
 * the rounding rules act on the decimal value a person reads.
 */
function clean(x: number): number {
  return Number(x.toPrecision(15));
}

/** Half up (DOM-33): ⌊x + 0.5⌋ at the given number of decimals; halves go towards +∞. */
export function roundHalfUp(x: number, decimals = 0): number {
  const f = 10 ** decimals;
  return Math.floor(clean(x * f) + 0.5) / f;
}

/** Half away from zero (DOM-33). */
export function roundHalfAway(x: number, decimals = 0): number {
  const f = 10 ** decimals;
  const r = Math.floor(clean(Math.abs(x) * f) + 0.5) / f;
  return x < 0 ? -r : r;
}

/** Down (DOM-33): ⌊x⌋ at the given decimals. */
export function roundDown(x: number, decimals = 0): number {
  const f = 10 ** decimals;
  return Math.floor(clean(x * f)) / f;
}

/** Up (DOM-33): ⌈x⌉ at the given decimals. */
export function roundUp(x: number, decimals = 0): number {
  const f = 10 ** decimals;
  return Math.ceil(clean(x * f)) / f;
}

/** Nearest minute (DOM-33): 30 s and more round up, on the exact instant (epoch ms). */
export function nearestMinute(instant: number): number {
  return Math.floor((instant + 30_000) / 60_000) * 60_000;
}

/**
 * A number with a fixed number of decimals, ASCII digits, a dot, a hyphen-minus for negative values
 * and never `-0` (DOM-32). The value must already be rounded.
 */
export function fixed(x: number, decimals: number): string {
  const s = Math.abs(x).toFixed(decimals);
  const zero = /^0(\.0*)?$/.test(s);
  return x < 0 && !zero ? `-${s}` : s;
}

/** `HH:mm` of an instant in a zone, as is (the caller rounds). */
export function hhmm(instant: number, zone: string): string {
  const w = wallOf(instant, zone);
  return `${String(w.hour).padStart(2, '0')}:${String(w.minute).padStart(2, '0')}`;
}

/**
 * An event or period time (SUN-8, PSUN-9): `HH:mm` rounded to the nearest minute, followed by a
 * space and its UTC offset when that differs from the reference offset (the selected time's).
 */
export function eventTime(instant: number, zone: string, referenceOffset: number): string {
  const r = nearestMinute(instant);
  const off = offsetMinutes(r, zone);
  return off === referenceOffset ? hhmm(r, zone) : `${hhmm(r, zone)} ${offsetText(off)}`;
}

/** A duration as `<hours> h <minutes> min`, rounded to the nearest minute (SUN-8). */
export function hoursMinutes(ms: number): string {
  const total = Math.floor((ms + 30_000) / 60_000);
  return `${Math.floor(total / 60)} h ${total % 60} min`;
}

/** A distance (SRCH-15), rounded half up: tens of metres below 1000 m, then 0.1 km below 10 km, then whole km. */
export function distanceText(m: number): string {
  const tens = roundHalfUp(m / 10) * 10;
  if (tens < 1000) return `${fixed(tens, 0)} m`;
  const tenths = roundHalfUp(m / 1000, 1);
  if (tenths < 10) return `${fixed(tenths, 1)} km`;
  return `${fixed(roundHalfUp(m / 1000), 0)} km`;
}

/** A size in whole MiB, rounded half up (STORE-3). */
export function mibText(bytes: number): string {
  return `${fixed(roundHalfUp(bytes / 1_048_576), 0)} MiB`;
}

/** The 8-point compass direction of a rounded azimuth (SUN-8). */
export function compass(rounded: number): string {
  const a = rounded % 360;
  if (a >= 338 || a <= 22) return 'N';
  if (a <= 67) return 'NE';
  if (a <= 112) return 'E';
  if (a <= 157) return 'SE';
  if (a <= 202) return 'S';
  if (a <= 247) return 'SW';
  if (a <= 292) return 'W';
  return 'NW';
}

/** Azimuth text (SUN-8): whole degrees half up (360 shown as 0), `°`, a space, the compass direction. */
export function azimuthText(azimuth: number): string {
  const r = roundHalfUp(azimuth) % 360;
  return `${r}° ${compass(r)}`;
}

/** Elevation text (SUN-8): one decimal, half away from zero, then `°`. */
export function elevationText(elevation: number): string {
  return `${fixed(roundHalfAway(elevation, 1), 1)}°`;
}

/** Thousands separated by `'` (LV95, DOM-32), for a whole non-negative number. */
export function apostropheGroups(n: number): string {
  const s = String(Math.abs(n));
  const groups: string[] = [];
  for (let i = s.length; i > 0; i -= 3) groups.unshift(s.slice(Math.max(0, i - 3), i));
  return (n < 0 ? '-' : '') + groups.join("'");
}
