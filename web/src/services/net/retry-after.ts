/**
 * NET-11: when a server's answer pauses it, and until when.
 */
import { PAUSE_WITHOUT_RETRY_AFTER_MS } from './servers';

/**
 * The instant of S given by a `Retry-After` value, seconds or an HTTP date (RFC 9110 10.2.3), or
 * null when the value is neither. An HTTP date is taken as an absolute instant; S is the device's
 * clock, so a date names the same instant to the server and to the app.
 */
export function retryAfterInstant(value: string, now: number): number | null {
  const trimmed = value.trim();
  if (/^\d+$/.test(trimmed)) return now + Number(trimmed) * 1000;
  // The three date forms of RFC 9110 all carry a weekday or a month name; plain numbers are not dates.
  if (!/[A-Za-z]/.test(trimmed)) return null;
  const instant = Date.parse(trimmed);
  return Number.isFinite(instant) ? instant : null;
}

/**
 * The end of the pause that an answer starts, or null when it starts none: a 429 pauses until its
 * `Retry-After`, or for 5 s without one; a 503 pauses only with a `Retry-After`. A header that the
 * page cannot read (CORS) is absent from `headers`, so it counts as missing (NET-11, web). A
 * `Retry-After` that cannot be parsed counts as missing too (architecture §11 D13).
 */
export function pauseEnd(status: number, headers: ReadonlyMap<string, string>, now: number): number | null {
  if (status !== 429 && status !== 503) return null;
  const header = headers.get('retry-after');
  const until = header === undefined ? null : retryAfterInstant(header, now);
  if (until !== null) return until;
  return status === 429 ? now + PAUSE_WITHOUT_RETRY_AFTER_MS : null;
}
