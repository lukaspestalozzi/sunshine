/**
 * Wall-clock times in an IANA zone, for the `{time}`, `{datetime}` and `{clock}` parameters
 * (STEPS.md 3.2): which instants a wall-clock time names in a zone on a date, and the wall clock of
 * an instant. Uses only `Intl` with an explicit zone, never the process's own zone.
 */

export interface Wall {
  y: number;
  m: number;
  d: number;
  h: number;
  min: number;
  s: number;
}

const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(zone: string): Intl.DateTimeFormat {
  let f = formatters.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatters.set(zone, f);
  }
  return f;
}

/** The wall clock in `zone` at the instant `t` (epoch ms), to the second. */
export function wallOf(t: number, zone: string): Wall {
  const parts = Object.fromEntries(
    formatter(zone)
      .formatToParts(new Date(t))
      .map((p) => [p.type, p.value]),
  );
  return {
    y: Number(parts['year']),
    m: Number(parts['month']),
    d: Number(parts['day']),
    h: Number(parts['hour']),
    min: Number(parts['minute']),
    s: Number(parts['second']),
  };
}

const asUtc = (w: Wall): number => Date.UTC(w.y, w.m - 1, w.d, w.h, w.min, w.s);

/** The zone's offset from UTC at the instant `t`, in ms (to the second). */
export function offsetAt(t: number, zone: string): number {
  const whole = Math.floor(t / 1000) * 1000;
  return asUtc(wallOf(whole, zone)) - whole;
}

/** Every instant at which the wall clock of `zone` shows `w` (0, 1 or 2 of them), in order. */
export function instantsOf(w: Wall, zone: string): number[] {
  const local = asUtc(w);
  const out = new Set<number>();
  // The offsets in force within a day either side cover every transition that can apply.
  for (const probe of [local - 86_400_000, local - 43_200_000, local, local + 43_200_000, local + 86_400_000]) {
    const t = local - offsetAt(probe, zone);
    const back = wallOf(t, zone);
    if (asUtc(back) === local) out.add(t);
  }
  return [...out].sort((a, b) => a - b);
}

/** The one instant at which `zone` shows `w`; throws when the zone skips or repeats it. */
export function uniqueInstantOf(w: Wall, zone: string, written: string): number {
  const all = instantsOf(w, zone);
  if (all.length !== 1) {
    throw new Error(
      `the time ${written} occurs ${all.length} times on that date in ${zone}; STEPS.md 3.2 requires exactly once ` +
        '(write it with its UTC offset)',
    );
  }
  return all[0]!;
}

/** The instant of `w` read at a fixed UTC offset (minutes). */
export function instantAtOffset(w: Wall, offsetMin: number): number {
  return asUtc(w) - offsetMin * 60_000;
}

/** The start of the calendar day of `t` in `zone`, and its date. */
export function dateOf(t: number, zone: string): { y: number; m: number; d: number } {
  const w = wallOf(t, zone);
  return { y: w.y, m: w.m, d: w.d };
}

export const pad2 = (n: number): string => String(n).padStart(2, '0');

/** `YYYY-MM-DD HH:MM:SS` in the zone, with the instant, for messages. */
export function describeInstant(t: number, zone: string): string {
  const w = wallOf(t, zone);
  return `${w.y}-${pad2(w.m)}-${pad2(w.d)} ${pad2(w.h)}:${pad2(w.min)}:${pad2(w.s)} ${zone} (${t})`;
}
