/**
 * The parameter types of STEPS.md 3.2 and the enumerations of 3.3, each as a regular expression
 * (what a step text may hold there) and a parser (what the text means). `steps/parameter-types.ts`
 * registers them with playwright-bdd under the names that STEPS.md uses, so that a pattern of
 * section 6 is written in the definitions exactly as STEPS.md writes it.
 *
 * The regular expressions hold no capturing group: the whole match goes to the parser. They accept
 * what STEPS.md 3.2/3.3 allow and nothing else; the parsers turn a match into values and fail on
 * nothing that the regular expression accepted, except where STEPS.md restricts a value further
 * (an IANA zone that does not exist, a date that is no date).
 */
import { HOSTS, type Host, type LatLon } from '../../../src/e2e/test-api';
import { PLACES } from './places';

const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// --- building blocks -----------------------------------------------------------------------------

export const RE = (() => {
  const N = '[-−]?\\d+(?:\\.\\d+)?';
  const BT = '`[^`]*`';
  const BT1 = '`[^`]+`';
  const TIME = '\\d{2}:\\d{2}(?::\\d{2})?(?: UTC(?:[+-]\\d{1,2}(?::\\d{2})?)?)?';
  const DATE = '\\d{4}-\\d{2}-\\d{2}';
  const DATETIME = `${DATE} ${TIME}`;
  const POSITION = `(?:\\d+(?:\\.\\d+)?° [NS], \\d+(?:\\.\\d+)?° [EW]|${PLACES.map((p) => esc(p.name)).join('|')})`;
  const DURATION = `${N} (?:ms|s|min|h|day|days)`;
  const DIST = `${N} (?:m|km)`;
  const SERVER = `\`(?:${HOSTS.map(esc).join('|')})\``;
  const KEY = '`\\d+/\\d+/\\d+`';
  const ZOOMS = '\\d+(?: (?:and|to) \\d+)?';
  const REQUEST = `the (?:first|last) request (?:to ${SERVER}|for the (?:map|elevation) tile ${KEY}|for the search ${BT})`;
  return { N, BT, BT1, TIME, DATE, DATETIME, POSITION, DURATION, DIST, SERVER, KEY, ZOOMS, REQUEST };
})();

/** A number of STEPS.md 3.2: a dot, and `-` or `−` (U+2212) for negative. */
export function parseN(text: string): number {
  const t = text.trim().replace('−', '-');
  if (!/^-?\d+(?:\.\d+)?$/.test(t)) throw new Error(`not a number: "${text}"`);
  return Number(t);
}

/** A whole number where a step says whole. */
export function parseWhole(text: string): number {
  const n = parseN(text);
  if (!Number.isInteger(n)) throw new Error(`not a whole number: "${text}"`);
  return n;
}

/** The text inside backticks. */
export function unquote(text: string): string {
  const m = /^`([^`]*)`$/.exec(text);
  if (!m) throw new Error(`not a text in backticks: ${text}`);
  return m[1]!;
}

/** Items of `{text-list}` and `{target-list}`: separated by `, `, the last by ` and ` or `, and `. */
export function splitList(text: string): string[] {
  const items = [...text.matchAll(/`[^`]*`/g)].map((m) => m[0]);
  const rebuilt = items.join(', ');
  // The separators between the items must be ", ", " and " or ", and " (STEPS.md 3.2).
  let rest = text;
  for (const [i, item] of items.entries()) {
    if (!rest.startsWith(item)) throw new Error(`malformed list: ${text}`);
    rest = rest.slice(item.length);
    if (i < items.length - 1) {
      const sep = /^(?:, and |, | and )/.exec(rest);
      if (!sep) throw new Error(`malformed list: ${text}`);
      rest = rest.slice(sep[0].length);
    }
  }
  if (rest !== '' || items.length === 0) throw new Error(`malformed list: ${text} (${rebuilt})`);
  return items.map(unquote);
}

// --- values ----------------------------------------------------------------------------------------

export type Target = { kind: 'id'; id: string; raw: string } | { kind: 'text'; text: string; raw: string };

export function parseTarget(text: string): Target {
  const inner = unquote(text);
  if (inner.startsWith('#')) {
    const id = inner.slice(1);
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) throw new Error(`not a test id in kebab case: ${text}`);
    return { kind: 'id', id, raw: inner };
  }
  return { kind: 'text', text: inner, raw: inner };
}

export interface Position extends LatLon {
  /** As written in the step, for messages. */
  written: string;
}

export function parsePosition(text: string): Position {
  const place = PLACES.find((p) => p.name === text);
  if (place) return { lat: place.lat, lon: place.lon, written: text };
  const m = /^(\d+(?:\.\d+)?)° ([NS]), (\d+(?:\.\d+)?)° ([EW])$/.exec(text);
  if (!m) throw new Error(`not a position: ${text}`);
  const lat = Number(m[1]) * (m[2] === 'S' ? -1 : 1);
  const lon = Number(m[3]) * (m[4] === 'W' ? -1 : 1);
  return { lat, lon, written: text };
}

/** `{distance}`, `{height}`: metres. */
export function parseDistance(text: string): number {
  const m = new RegExp(`^(${RE.N}) (m|km)$`).exec(text);
  if (!m) throw new Error(`not a distance: ${text}`);
  return parseN(m[1]!) * (m[2] === 'km' ? 1000 : 1);
}

/** `{angle}`: degrees. */
export function parseAngle(text: string): number {
  const m = new RegExp(`^(${RE.N})°$`).exec(text);
  if (!m) throw new Error(`not an angle: ${text}`);
  return parseN(m[1]!);
}

const DURATION_MS: Record<string, number> = {
  ms: 1,
  s: 1000,
  min: 60_000,
  h: 3_600_000,
  day: 86_400_000,
  days: 86_400_000,
};

/** `{duration}`: milliseconds of S. A day is 24 h. */
export function parseDuration(text: string): number {
  const m = new RegExp(`^(${RE.N}) (ms|s|min|h|day|days)$`).exec(text);
  if (!m) throw new Error(`not a duration: ${text}`);
  return Math.round(parseN(m[1]!) * DURATION_MS[m[2]!]!);
}

export interface DateValue {
  y: number;
  m: number;
  d: number;
  text: string;
}

export function parseDate(text: string): DateValue {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!m) throw new Error(`not a date: ${text}`);
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const check = new Date(Date.UTC(y, mo - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) {
    throw new Error(`no such date: ${text}`);
  }
  return { y, m: mo, d, text };
}

export interface TimeValue {
  h: number;
  min: number;
  s: number;
  /** The UTC offset written after the time (DOM-18), in minutes; undefined when none. */
  offsetMin?: number;
  text: string;
}

/** Parses an offset of DOM-18: `UTC`, `UTC+2`, `UTC-5`, `UTC+5:30`. */
export function parseOffset(text: string): number {
  if (text === 'UTC') return 0;
  const m = /^UTC([+-])(\d{1,2})(?::(\d{2}))?$/.exec(text);
  if (!m) throw new Error(`not a UTC offset of DOM-18: ${text}`);
  const v = Number(m[2]) * 60 + Number(m[3] ?? 0);
  return m[1] === '-' ? -v : v;
}

export function parseTime(text: string): TimeValue {
  const m = /^(\d{2}):(\d{2})(?::(\d{2}))?(?: (UTC.*))?$/.exec(text);
  if (!m) throw new Error(`not a time: ${text}`);
  const [h, min, s] = [Number(m[1]), Number(m[2]), Number(m[3] ?? 0)];
  if (h > 23 || min > 59 || s > 59) throw new Error(`not a 24-hour time: ${text}`);
  const t: TimeValue = { h, min, s, text };
  if (m[4] !== undefined) t.offsetMin = parseOffset(m[4]);
  return t;
}

export interface ClockValue {
  h: number;
  min: number;
  text: string;
}

export function parseClock(text: string): ClockValue {
  const m = /^(\d{2}):(\d{2})$/.exec(text);
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) throw new Error(`not a clock reading HH:MM: ${text}`);
  return { h: Number(m[1]), min: Number(m[2]), text };
}

export interface DateTimeValue {
  date: DateValue;
  time: TimeValue;
  text: string;
}

export function parseDateTime(text: string): DateTimeValue {
  const i = text.indexOf(' ');
  return { date: parseDate(text.slice(0, i)), time: parseTime(text.slice(i + 1)), text };
}

export type RequestRef =
  | { which: 'first' | 'last'; to: Host }
  | { which: 'first' | 'last'; mapTile: string }
  | { which: 'first' | 'last'; demTile: string }
  | { which: 'first' | 'last'; search: string };

export function parseRequest(text: string): RequestRef {
  let m = /^the (first|last) request to `([^`]+)`$/.exec(text);
  const which = (m?.[1] ?? /^the (first|last) /.exec(text)?.[1]) as 'first' | 'last' | undefined;
  if (!which) throw new Error(`not a request: ${text}`);
  if (m) return { which, to: parseServer(`\`${m[2]}\``) };
  m = /^the (?:first|last) request for the (map|elevation) tile `(\d+\/\d+\/\d+)`$/.exec(text);
  if (m) return m[1] === 'map' ? { which, mapTile: m[2]! } : { which, demTile: m[2]! };
  m = /^the (?:first|last) request for the search `([^`]*)`$/.exec(text);
  if (m) return { which, search: m[1]! };
  throw new Error(`not a request: ${text}`);
}

export type Instant =
  | { kind: 'elapsed'; ms: number; text: string }
  | { kind: 'datetime'; at: DateTimeValue; text: string }
  | { kind: 'after'; ms: number; request: RequestRef; text: string };

export function parseInstant(text: string): Instant {
  let m = new RegExp(`^(${RE.N}) s$`).exec(text);
  if (m) return { kind: 'elapsed', ms: Math.round(parseN(m[1]!) * 1000), text };
  m = new RegExp(`^(${RE.DURATION}) after (${RE.REQUEST})$`).exec(text);
  if (m) return { kind: 'after', ms: parseDuration(m[1]!), request: parseRequest(m[2]!), text };
  return { kind: 'datetime', at: parseDateTime(text), text };
}

export function parseZone(text: string): string {
  const zone = unquote(text);
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
  } catch {
    throw new Error(`not an IANA time zone: ${text}`);
  }
  return zone;
}

export function parseServer(text: string): Host {
  const host = unquote(text) as Host;
  if (!HOSTS.includes(host)) throw new Error(`not a server of NET-3: ${text}`);
  return host;
}

export interface TileKeyValue {
  z: number;
  x: number;
  y: number;
  key: string;
}

export function parseKey(text: string): TileKeyValue {
  const m = /^`(\d+)\/(\d+)\/(\d+)`$/.exec(text);
  if (!m) throw new Error(`not a tile key: ${text}`);
  return { z: Number(m[1]), x: Number(m[2]), y: Number(m[3]), key: `${m[1]}/${m[2]}/${m[3]}` };
}

/** `{zooms}`: the zooms named, in increasing order: `12`, `13 and 14` (those two), `10 to 14` (each
 *  from 10 to 14, both included). */
export function parseZooms(text: string): number[] {
  let m = /^(\d+)$/.exec(text);
  if (m) return [Number(m[1])];
  m = /^(\d+) and (\d+)$/.exec(text);
  if (m && Number(m[1]) < Number(m[2])) return [Number(m[1]), Number(m[2])];
  m = /^(\d+) to (\d+)$/.exec(text);
  if (m && Number(m[1]) <= Number(m[2])) {
    const out: number[] = [];
    for (let z = Number(m[1]); z <= Number(m[2]); z += 1) out.push(z);
    return out;
  }
  throw new Error(`not zooms: ${text}`);
}

export function parseSets(text: string): string[] {
  const items = text.split(' and ').map(unquote);
  if (items.length === 0) throw new Error(`no tile sets: ${text}`);
  return items;
}

export type Rgb = [number, number, number];

export function parseColour(text: string): Rgb {
  const m = /^#([0-9A-F]{2})([0-9A-F]{2})([0-9A-F]{2})$/.exec(text);
  if (!m) throw new Error(`not a colour #RRGGBB: ${text}`);
  return [parseInt(m[1]!, 16), parseInt(m[2]!, 16), parseInt(m[3]!, 16)];
}

export type ToleranceUnit = '°' | 'pt' | 'm' | 'ms' | 's' | 'min' | '%' | 'per channel' | '';

export interface Tolerance {
  value: number;
  unit: ToleranceUnit;
  text: string;
}

/** `(±{n} {unit})`, `(±{n} %)`, `(±{n} per channel)`, `(±{n}°)`, or a bare `(±{n})` for a value
 *  without a unit, such as a map zoom. */
export function parseTolerance(text: string): Tolerance {
  const m = new RegExp(`^\\(±(${RE.N})(°| pt| m| ms| s| min| %| per channel|)\\)$`).exec(text);
  if (!m) throw new Error(`not a tolerance: ${text}`);
  const value = parseN(m[1]!);
  if (value < 0) throw new Error(`a negative tolerance: ${text}`);
  return { value, unit: m[2]!.trim() as ToleranceUnit, text };
}

/**
 * The absolute tolerance of a step's `{tolerance}` for one expected value (STEPS.md 3.2): `(±{n}
 * {unit})` in the unit of the value, or `(±{n} %)` relative to the expected value; the default
 * applies when none is written. Any other unit is rejected with the reason.
 * @param unit the unit the step's value is in ('' for a value without one, such as a zoom)
 */
export function absoluteTolerance(
  tol: Tolerance | undefined,
  expected: number,
  unit: ToleranceUnit,
  dflt: number,
  what: string,
): number {
  if (!tol) return dflt;
  if (tol.unit === unit) return tol.value;
  if (tol.unit === '%') return (Math.abs(expected) * tol.value) / 100;
  throw new Error(`${what} takes a tolerance in ${unit === '' ? 'no unit' : unit} or %, not ${tol.text}`);
}

export type Point =
  | { kind: 'crosshair' }
  | { kind: 'offset'; dx: number; dy: number }
  | { kind: 'map'; at: Position }
  | { kind: 'tape'; time: TimeValue }
  | { kind: 'needle'; dx: number }
  | { kind: 'centre'; of: Target };

export function parsePoint(text: string): Point {
  if (text === 'the crosshair') return { kind: 'crosshair' };
  let m = new RegExp(`^(${RE.N}) pt (right of|left of|above|below) the crosshair$`).exec(text);
  if (m) {
    const n = parseN(m[1]!);
    const side = m[2]!;
    return side === 'right of'
      ? { kind: 'offset', dx: n, dy: 0 }
      : side === 'left of'
        ? { kind: 'offset', dx: -n, dy: 0 }
        : side === 'above'
          ? { kind: 'offset', dx: 0, dy: -n }
          : { kind: 'offset', dx: 0, dy: n };
  }
  m = new RegExp(`^\\((${RE.N}), (${RE.N})\\) pt from the crosshair$`).exec(text);
  if (m) return { kind: 'offset', dx: parseN(m[1]!), dy: parseN(m[2]!) };
  m = /^the map position (.+)$/.exec(text);
  if (m) return { kind: 'map', at: parsePosition(m[1]!) };
  m = /^the time tape at (.+)$/.exec(text);
  if (m) return { kind: 'tape', time: parseTime(m[1]!) };
  m = new RegExp(`^(${RE.N}) pt (left|right) of the time tape's needle$`).exec(text);
  if (m) return { kind: 'needle', dx: parseN(m[1]!) * (m[2] === 'left' ? -1 : 1) };
  m = /^the centre of (`[^`]+`)$/.exec(text);
  if (m) return { kind: 'centre', of: parseTarget(m[1]!) };
  throw new Error(`not a point: ${text}`);
}

/** `{requests}` of STEPS.md 3.6, as the seam's RequestMatch. */
export type Requests =
  | { every: Host }
  | { next: Host; count: number }
  | { mapTiles: true; zooms?: number[]; key?: string }
  | { demTiles: true; zooms?: number[]; key?: string }
  | { searches: true; q?: string };

export function parseRequests(text: string): Requests {
  let m = /^every request to (`[^`]+`)$/.exec(text);
  if (m) return { every: parseServer(m[1]!) };
  m = /^the next request to (`[^`]+`)$/.exec(text);
  if (m) return { next: parseServer(m[1]!), count: 1 };
  m = new RegExp(`^the next (${RE.N}) requests to (\`[^\`]+\`)$`).exec(text);
  if (m) return { next: parseServer(m[2]!), count: parseWhole(m[1]!) };
  m = /^every (map|elevation) tile(?: of zoom (.+))?$/.exec(text);
  if (m) {
    const zooms = m[2] === undefined ? undefined : parseZooms(m[2]);
    const base = m[1] === 'map' ? { mapTiles: true as const } : { demTiles: true as const };
    return zooms ? { ...base, zooms } : base;
  }
  m = /^the (map|elevation) tile (`[^`]+`)$/.exec(text);
  if (m) {
    const key = parseKey(m[2]!).key;
    return m[1] === 'map' ? { mapTiles: true, key } : { demTiles: true, key };
  }
  if (text === 'every search') return { searches: true };
  m = /^the search for (`[^`]*`)$/.exec(text);
  if (m) return { searches: true, q: unquote(m[1]!) };
  throw new Error(`not requests: ${text}`);
}

/** `{request-kind}` of STEPS.md 3.6: what a count counts. */
export type RequestKind =
  | { to: Host }
  | { tiles: 'map' | 'dem'; zooms?: number[] }
  | { searches: true }
  | { tile: 'map' | 'dem'; key: string }
  | { search: string }
  | { different: 'map' | 'dem'; zooms?: number[] };

export function parseRequestKind(text: string): RequestKind {
  let m = /^requests? to (`[^`]+`)$/.exec(text);
  if (m) return { to: parseServer(m[1]!) };
  m = /^(map|elevation) tile requests?(?: of zoom (.+))?$/.exec(text);
  if (m) {
    const tiles = m[1] === 'map' ? ('map' as const) : ('dem' as const);
    return m[2] === undefined ? { tiles } : { tiles, zooms: parseZooms(m[2]) };
  }
  if (/^search requests?$/.test(text)) return { searches: true };
  m = /^requests? for the (map|elevation) tile (`[^`]+`)$/.exec(text);
  if (m) return { tile: m[1] === 'map' ? 'map' : 'dem', key: parseKey(m[2]!).key };
  m = /^requests? for the search (`[^`]*`)$/.exec(text);
  if (m) return { search: unquote(m[1]!) };
  m = /^different (map|elevation) tiles(?: of zoom (.+))?$/.exec(text);
  if (m) {
    const different = m[1] === 'map' ? ('map' as const) : ('dem' as const);
    return m[2] === undefined ? { different } : { different, zooms: parseZooms(m[2]) };
  }
  throw new Error(`not a request kind: ${text}`);
}

// --- enumerations (STEPS.md 3.3) ---------------------------------------------------------------------

export type Count = { op: 'exactly' | 'at most' | 'at least'; n: number; text: string };

/** `{count}`: `no` is exactly 0. */
export function parseCount(text: string): Count {
  if (text === 'no') return { op: 'exactly', n: 0, text };
  const m = /^(exactly|at most|at least) (\d+)$/.exec(text);
  if (!m) throw new Error(`not a count: ${text}`);
  return { op: m[1] as Count['op'], n: Number(m[2]), text };
}

export function countHolds(c: Count, actual: number): boolean {
  return c.op === 'exactly' ? actual === c.n : c.op === 'at most' ? actual <= c.n : actual >= c.n;
}

export type Dir = 'left' | 'right' | 'up' | 'down';
export type Side = 'above' | 'below' | 'left of' | 'right of';
export type StripState = 'sun' | 'shade' | 'night' | 'unknown' | 'not computed';
export type AccessValue =
  'not decided' | 'precise' | 'approximate' | 'precise for this session only' | 'refused' | 'refused for good';
export type AnswerValue =
  | 'allows precise access'
  | 'allows approximate access'
  | 'allows access once'
  | 'refuses'
  | 'refuses for good'
  | 'closes the prompt without deciding';
/** `{accuracy}`: metres, or null for `without an accuracy`. */
export type AccuracyValue = number | null;
export type SettingValue = 'reduce-motion setting' | 'screen reader' | 'dark mode' | '12-hour clock';

export function parseAccuracy(text: string): AccuracyValue {
  if (text === 'without an accuracy') return null;
  const m = /^with an accuracy of (.+)$/.exec(text);
  if (!m) throw new Error(`not an accuracy: ${text}`);
  return parseDistance(m[1]!);
}

/** `{insets}`: `T {n} pt` and so on, joined by `and`; the others 0. */
export function parseInsets(text: string): { top: number; bottom: number; left: number; right: number } {
  const out = { top: 0, bottom: 0, left: 0, right: 0 };
  const seen = new Set<string>();
  for (const part of text.split(' and ')) {
    const m = new RegExp(`^([TBLR]) (${RE.N}) pt$`).exec(part);
    if (!m || seen.has(m[1]!)) throw new Error(`not insets: ${text}`);
    seen.add(m[1]!);
    const v = parseN(m[2]!);
    if (m[1] === 'T') out.top = v;
    else if (m[1] === 'B') out.bottom = v;
    else if (m[1] === 'L') out.left = v;
    else out.right = v;
  }
  return out;
}

export type DefectValue =
  'unreadable-body' | 'undecodable-file' | { imagePx: [number, number] } | { topLeftHeightM: number };

export function parseDefect(text: string): DefectValue {
  if (text === 'an unreadable body') return 'unreadable-body';
  if (text === 'an undecodable file') return 'undecodable-file';
  let m = /^an image of (\d+) × (\d+) px$/.exec(text);
  if (m) return { imagePx: [Number(m[1]), Number(m[2])] };
  m = /^a pixel of (.+)$/.exec(text);
  if (m) return { topLeftHeightM: parseDistance(m[1]!) };
  throw new Error(`not a defect: ${text}`);
}

export type TextTolerance =
  { kind: 'time'; min: number } | { kind: 'number'; abs: number } | { kind: 'percent'; pct: number };

export function parseTextTolerance(text: string): TextTolerance {
  let m = new RegExp(`^with each time ±(${RE.N}) min$`).exec(text);
  if (m) return { kind: 'time', min: parseN(m[1]!) };
  m = new RegExp(`^with each number ±(${RE.N}) % of its value$`).exec(text);
  if (m) return { kind: 'percent', pct: parseN(m[1]!) };
  m = new RegExp(`^with each number ±(${RE.N})$`).exec(text);
  if (m) return { kind: 'number', abs: parseN(m[1]!) };
  throw new Error(`not a text tolerance: ${text}`);
}

export type RoleValue =
  | 'a button'
  | 'a switch'
  | 'a slider'
  | 'an adjustable control'
  | 'a link'
  | 'a heading'
  | 'a text field'
  | 'a group of single choices';

export type WorkValue =
  'sun' | 'altitude' | 'horizon' | 'sun-periods' | 'overlay' | 'fresh-day' | 'day-after-pan' | 'fresh-day-after-pan';

const WORKS: Record<string, WorkValue> = {
  "the sun position, events and day length at the timed view's centre": 'sun',
  "the altitude at the timed view's centre": 'altitude',
  "the horizon at the timed view's centre": 'horizon',
  "the sun periods at the timed view's centre": 'sun-periods',
  'the overlay of the timed view': 'overlay',
  'a fresh day of the timed view': 'fresh-day',
  'the day of the timed view after a pan by half its width to the east': 'day-after-pan',
  'a fresh day of the timed view after a pan by half its width to the east': 'fresh-day-after-pan',
};

export type ComputationValue = 'sun-shade' | 'horizon';

// --- the table of types ----------------------------------------------------------------------------

export interface ParamType<T> {
  /** The name STEPS.md uses, e.g. `text-list`. */
  name: string;
  regexp: string;
  parse: (text: string) => T;
}

const enumType = <T extends string>(name: string, values: readonly T[]): ParamType<T> => ({
  name,
  regexp: `(?:${values.map(esc).join('|')})`,
  parse: (t) => {
    if (!(values as readonly string[]).includes(t)) throw new Error(`not a value of {${name}}: ${t}`);
    return t as T;
  },
});

/** Every type of STEPS.md 3.2 and enumeration of 3.3, by its name. */
export const PARAM_TYPES: readonly ParamType<unknown>[] = [
  // 3.2
  { name: 'text', regexp: RE.BT, parse: unquote },
  { name: 'target', regexp: RE.BT1, parse: parseTarget },
  { name: 'position', regexp: RE.POSITION, parse: parsePosition },
  { name: 'n', regexp: RE.N, parse: parseN },
  { name: 'zoom', regexp: RE.N, parse: parseN },
  { name: 'distance', regexp: RE.DIST, parse: parseDistance },
  { name: 'height', regexp: RE.DIST, parse: parseDistance },
  { name: 'angle', regexp: `${RE.N}°`, parse: parseAngle },
  { name: 'duration', regexp: RE.DURATION, parse: parseDuration },
  { name: 'date', regexp: RE.DATE, parse: parseDate },
  { name: 'time', regexp: RE.TIME, parse: parseTime },
  { name: 'clock', regexp: '\\d{2}:\\d{2}', parse: parseClock },
  { name: 'datetime', regexp: RE.DATETIME, parse: parseDateTime },
  {
    name: 'instant',
    regexp: `(?:${RE.N} s|${RE.DATETIME}|${RE.DURATION} after ${RE.REQUEST})`,
    parse: parseInstant,
  },
  { name: 'zone', regexp: RE.BT1, parse: parseZone },
  { name: 'server', regexp: RE.SERVER, parse: parseServer },
  { name: 'key', regexp: RE.KEY, parse: parseKey },
  { name: 'zooms', regexp: RE.ZOOMS, parse: parseZooms },
  { name: 'sets', regexp: `${RE.BT1}(?: and ${RE.BT1})*`, parse: parseSets },
  { name: 'colour', regexp: '#[0-9A-F]{6}', parse: parseColour },
  { name: 'tolerance', regexp: '\\(±[^)]*\\)', parse: parseTolerance },
  { name: 'label', regexp: RE.BT1, parse: unquote },
  { name: 'text-list', regexp: `${RE.BT}(?:(?:, |,? and )${RE.BT})*`, parse: splitList },
  {
    name: 'target-list',
    regexp: `${RE.BT1}(?:(?:, |,? and )${RE.BT1})*`,
    parse: (t) => splitList(t).map((i) => parseTarget(`\`${i}\``)),
  },
  {
    name: 'point',
    regexp:
      `(?:the crosshair|${RE.N} pt (?:right of|left of|above|below) the crosshair` +
      `|\\(${RE.N}, ${RE.N}\\) pt from the crosshair|the map position ${RE.POSITION}` +
      `|the time tape at ${RE.TIME}|${RE.N} pt (?:left|right) of the time tape's needle|the centre of ${RE.BT1})`,
    parse: parsePoint,
  },
  {
    name: 'requests',
    regexp:
      `(?:every request to ${RE.SERVER}|the next request to ${RE.SERVER}|the next ${RE.N} requests to ${RE.SERVER}` +
      `|every map tile(?: of zoom ${RE.ZOOMS})?|the map tile ${RE.KEY}` +
      `|every elevation tile(?: of zoom ${RE.ZOOMS})?|the elevation tile ${RE.KEY}` +
      `|every search|the search for ${RE.BT})`,
    parse: parseRequests,
  },
  {
    name: 'request-kind',
    regexp:
      `(?:requests? to ${RE.SERVER}|(?:map|elevation) tile requests?(?: of zoom ${RE.ZOOMS})?|search requests?` +
      `|requests? for the (?:map|elevation) tile ${RE.KEY}|requests? for the search ${RE.BT}` +
      `|different (?:map|elevation) tiles(?: of zoom ${RE.ZOOMS})?)`,
    parse: parseRequestKind,
  },
  { name: 'request', regexp: RE.REQUEST, parse: parseRequest },
  // 3.3
  { name: 'count', regexp: '(?:no|exactly \\d+|at most \\d+|at least \\d+)', parse: parseCount },
  enumType('dir', ['left', 'right', 'up', 'down'] as const),
  enumType('side', ['above', 'below', 'left of', 'right of'] as const),
  enumType('state', ['sun', 'shade', 'night', 'unknown', 'not computed'] as const),
  enumType('access', [
    'not decided',
    'precise',
    'approximate',
    'precise for this session only',
    'refused',
    'refused for good',
  ] as const),
  enumType('answer', [
    'allows precise access',
    'allows approximate access',
    'allows access once',
    'refuses',
    'refuses for good',
    'closes the prompt without deciding',
  ] as const),
  { name: 'accuracy', regexp: `(?:with an accuracy of ${RE.DIST}|without an accuracy)`, parse: parseAccuracy },
  enumType('setting', ['reduce-motion setting', 'screen reader', 'dark mode', '12-hour clock'] as const),
  { name: 'insets', regexp: `[TBLR] ${RE.N} pt(?: and [TBLR] ${RE.N} pt)*`, parse: parseInsets },
  {
    name: 'defect',
    regexp: `(?:an unreadable body|an undecodable file|an image of \\d+ × \\d+ px|a pixel of ${RE.DIST})`,
    parse: parseDefect,
  },
  enumType('stored', ['the saved places', 'some browsed tiles'] as const),
  enumType('settings-page', ["the app's page", 'the location settings'] as const),
  {
    name: 'text-tolerance',
    regexp: `(?:with each time ±${RE.N} min|with each number ±${RE.N}|with each number ±${RE.N} % of its value)`,
    parse: parseTextTolerance,
  },
  enumType('identity', ['application id', 'bundle identifier', 'name'] as const),
  enumType('bound', ['at most', 'less than'] as const),
  enumType('role', [
    'a button',
    'a switch',
    'a slider',
    'an adjustable control',
    'a link',
    'a heading',
    'a text field',
    'a group of single choices',
  ] as const),
  {
    name: 'work',
    regexp: `(?:${Object.keys(WORKS).map(esc).join('|')})`,
    parse: (t) => {
      const w = WORKS[t];
      if (!w) throw new Error(`not a work of STEPS.md 6.16: ${t}`);
      return w;
    },
  },
  {
    name: 'computation',
    regexp: '(?:Sun & shade computations?|horizon computations?)',
    parse: (t): ComputationValue => (t.startsWith('Sun & shade') ? 'sun-shade' : 'horizon'),
  },
];

export function paramType(name: string): ParamType<unknown> {
  const t = PARAM_TYPES.find((p) => p.name === name);
  if (!t) throw new Error(`no parameter type {${name}} (STEPS.md 3.2, 3.3)`);
  return t;
}
