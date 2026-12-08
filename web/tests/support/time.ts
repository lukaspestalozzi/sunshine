// Times as the steps write them (STEPS.md "Elements, positions and values"): wall-clock times of the
// device's time zone, `HH:mm` or `HH:mm:ss`, optionally followed by a UTC offset as DOM-18 writes
// it; dates `YYYY-MM-DD`. A wall time that occurs twice names its first occurrence and one that the
// zone skips moves forward by the gap (DOM-16). Independent of the app's own time code.
// Part of the step definitions (trust-critical, PROJ-3).

import { instantsOfWall, offsetMinutes, parseOffset, wallMs } from '../cases/times';

export { wallMs, offsetMinutes };

const TIME = /^(\d{2}):(\d{2})(?::(\d{2}))?(?: (UTC(?:[+-]\d{1,2}(?::\d{2})?)?))?$/;

export function naive(date: string, hh: number, mm: number, ss = 0): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) throw new Error(`bad date "${date}"`);
  return Date.UTC(+m[1], +m[2] - 1, +m[3], hh, mm, ss);
}

/** The instant of a step time on a date in a zone. */
export function instantOn(date: string, time: string, zone: string): number {
  const m = TIME.exec(time.trim());
  if (!m) throw new Error(`bad time "${time}"`);
  let hh = +m[1];
  const mm = +m[2];
  const ss = m[3] ? +m[3] : 0;
  let d = date;
  if (hh === 24 && mm === 0 && ss === 0) {
    d = new Date(naive(date, 0, 0) + 86400000).toISOString().slice(0, 10);
    hh = 0;
  }
  const n = naive(d, hh, mm, ss);
  if (m[4]) return n - parseOffset(m[4]) * 60000;
  return wallToInstant(n, zone);
}

/** The instant at which the zone's clock shows a naive wall time: the first, or after a gap. */
export function wallToInstant(n: number, zone: string): number {
  const all = instantsOfWall(n, zone);
  if (all.length) return all[0];
  const before = offsetMinutes(n - 86400000, zone);
  return n - before * 60000;
}

/** `YYYY-MM-DD HH:mm[:ss][ offset]` in the zone. */
export function instantOfDateTime(text: string, zone: string): number {
  const m = /^(\d{4}-\d{2}-\d{2}) (.+)$/.exec(text.trim());
  if (!m) throw new Error(`bad date and time "${text}"`);
  return instantOn(m[1], m[2], zone);
}

/** The zone's wall-clock date of an instant. */
export function dateOf(instant: number, zone: string): string {
  return new Date(wallMs(instant, zone)).toISOString().slice(0, 10);
}

/** For messages: the instant as the zone's wall clock with its offset. */
export function show(instant: number, zone: string): string {
  const w = new Date(wallMs(instant, zone)).toISOString().replace('T', ' ').slice(0, 19);
  const off = offsetMinutes(instant, zone);
  const a = Math.abs(off);
  return `${w} UTC${off < 0 ? '-' : '+'}${Math.floor(a / 60)}${a % 60 ? ':' + String(a % 60).padStart(2, '0') : ''}`;
}

/** The `HH:mm` times of a text, each with the offset written right after it, if any. */
export function timesInText(text: string): { time: string; offset: string | null }[] {
  const out: { time: string; offset: string | null }[] = [];
  const re = /(?<![\d:])(\d{2}:\d{2})(?![\d:])( UTC(?:[+-]\d{1,2}(?::\d{2})?)?)?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) out.push({ time: m[1], offset: m[2] ? m[2].trim() : null });
  return out;
}
