// The parameter types of openspec/STEPS.md 3.2 to 3.8, read once (D6.2), so that two definitions
// never read a type differently. Every reader takes the text of a capture as the matcher gives it
// (a `{text}` with its backticks) and throws on a text that is not of its type.
//
// The readers do no arithmetic of the app: a time becomes an instant with the zone rules of this
// Node (`Intl`), a position stays as written.

import type { Instant, LatLon, LocalDate, LocalTime, TileKey } from '../../src/core/types.ts';
import type { StepCall } from './registry.ts';
import { vocabulary } from './vocabulary.ts';

// --- the captures of a call -----------------------------------------------------------------------

/** The texts of the call's parameters of one type, in the order written. */
export function args(call: StepCall, type: string): string[] {
  const out: string[] = [];
  for (const c of call.captures) if ('type' in c && c.type === type) out.push(c.text);
  return out;
}

/** The text of the call's `index`-th parameter of a type, from 0; throws when it is not there. */
export function arg(call: StepCall, type: string, index = 0): string {
  const found = args(call, type)[index];
  if (found === undefined) throw new Error(`step ${call.number} "${call.text}" has no {${type}} number ${index + 1}`);
  return found;
}

/** The words chosen of the pattern's `a/b` alternatives, in order. */
export function alternatives(call: StepCall): string[] {
  const out: string[] = [];
  for (const c of call.captures) if ('alt' in c) out.push(c.alt);
  return out;
}

/** For each optional part of the pattern that the reading met, in order: whether it is written. */
export function optionals(call: StepCall): boolean[] {
  const out: boolean[] = [];
  for (const c of call.captures) if ('opt' in c) out.push(c.opt);
  return out;
}

// --- 3.2 -------------------------------------------------------------------------------------------

const bad = (type: string, raw: string): never => {
  throw new Error(`"${raw}" is no {${type}} (openspec/STEPS.md section 3)`);
};

function unquote(raw: string, type: string): string {
  if (raw.length < 3 || !raw.startsWith('`') || !raw.endsWith('`') || raw.slice(1, -1).includes('`')) bad(type, raw);
  return raw.slice(1, -1);
}

/** `{text}`: the characters between the backticks, exactly. */
export function text(raw: string): string {
  return unquote(raw, 'text');
}

/** `{label}`. */
export function label(raw: string): string {
  return unquote(raw, 'label');
}

/** The placeholders of 3.2 that exist on the web, replaced: `<version>` and `<origin>`. */
export function withPlaceholders(
  written: string,
  values: { readonly version: string; readonly origin: string },
): string {
  return written.replaceAll('<version>', values.version).replaceAll('<origin>', values.origin);
}

/** `{target}`: an element by its test id, or the innermost element whose whole visible text is the text. */
export type Target = { readonly kind: 'id'; readonly id: string } | { readonly kind: 'text'; readonly text: string };

export function target(raw: string): Target {
  const inner = unquote(raw, 'target');
  return inner.startsWith('#') ? { kind: 'id', id: inner.slice(1) } : { kind: 'text', text: inner };
}

/** A target as a step writes it, for messages. */
export function targetText(t: Target): string {
  return t.kind === 'id' ? `\`#${t.id}\`` : `\`${t.text}\``;
}

const NUMBER = String.raw`[-−]?\d+(?:\.\d+)?`;
const UNSIGNED = String.raw`\d+(?:\.\d+)?`;

/** `{n}`, `{zoom}`: a decimal number; `−` is a minus. */
export function num(raw: string): number {
  if (!new RegExp(`^${NUMBER}$`).test(raw)) bad('n', raw);
  return Number(raw.replace('−', '-'));
}

/** A whole number. */
export function whole(raw: string): number {
  const n = num(raw);
  if (!Number.isInteger(n)) bad('whole number', raw);
  return n;
}

function coordinates(raw: string): LatLon | null {
  const m = new RegExp(`^(${UNSIGNED})° ([NS]), (${UNSIGNED})° ([EW])$`).exec(raw);
  if (!m) return null;
  return { lat: (m[2] === 'S' ? -1 : 1) * Number(m[1]), lon: (m[4] === 'W' ? -1 : 1) * Number(m[3]) };
}

/** `{position}`: coordinates, or a name of 3.7 with the coordinates that the vocabulary gives it. */
export function position(raw: string): LatLon {
  const written = coordinates(raw);
  if (written) return written;
  const named = vocabulary().namedPositions.find((p) => p.name === raw);
  const place = named ? coordinates(`${named.latitude}, ${named.longitude}`) : null;
  return place ?? bad('position', raw);
}

/** `{distance}`, `{height}`: metres. */
export function distance(raw: string): number {
  const m = new RegExp(`^(${NUMBER}) (m|km)$`).exec(raw);
  if (!m) return bad('distance', raw);
  return num(m[1]!) * (m[2] === 'km' ? 1000 : 1);
}
export const height = distance;

/** `{angle}`: degrees. */
export function angle(raw: string): number {
  if (!raw.endsWith('°')) bad('angle', raw);
  return num(raw.slice(0, -1));
}

const DURATION_MS: Readonly<Record<string, number>> = {
  ms: 1,
  s: 1000,
  min: 60_000,
  h: 3_600_000,
  day: 86_400_000,
  days: 86_400_000,
};

/** `{duration}`: milliseconds. */
export function duration(raw: string): number {
  const m = new RegExp(`^(${UNSIGNED}) (ms|s|min|h|days?)$`).exec(raw);
  if (!m) return bad('duration', raw);
  return Math.round(Number(m[1]) * DURATION_MS[m[2]!]! * 1000) / 1000;
}

/** `{date}`. */
export function date(raw: string): LocalDate {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!m) return bad('date', raw);
  const d = { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
  const back = new Date(Date.UTC(d.y, d.m - 1, d.d));
  if (back.getUTCFullYear() !== d.y || back.getUTCMonth() !== d.m - 1 || back.getUTCDate() !== d.d) bad('date', raw);
  return d;
}

/** `{time}`: a wall-clock time, with the UTC offset in minutes where one is written. */
export interface WallTime {
  readonly h: number;
  readonly min: number;
  readonly s: number;
  readonly offsetMin: number | null;
}

export function time(raw: string): WallTime {
  const m = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?(?: UTC(?:([+-])(\d{1,2})(?::([0-5]\d))?)?)?$/.exec(raw);
  if (!m) return bad('time', raw);
  const hasOffset = raw.includes(' UTC');
  const offset = (m[4] === '-' ? -1 : 1) * (Number(m[5] ?? 0) * 60 + Number(m[6] ?? 0));
  return { h: Number(m[1]), min: Number(m[2]), s: Number(m[3] ?? 0), offsetMin: hasOffset ? offset : null };
}

/** `{clock}`: a reading of the clock dialog. */
export function clock(raw: string): { readonly h: number; readonly min: number } {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(raw);
  if (!m) return bad('clock', raw);
  return { h: Number(m[1]), min: Number(m[2]) };
}

/** `{datetime}`. */
export interface WallDateTime {
  readonly date: LocalDate;
  readonly time: WallTime;
}

export function datetime(raw: string): WallDateTime {
  const at = raw.indexOf(' ');
  if (at < 0) return bad('datetime', raw);
  return { date: date(raw.slice(0, at)), time: time(raw.slice(at + 1)) };
}

/** `{instant}`: seconds since the scenario's start (5.1), a date and time, or a duration after a request. */
export type InstantSpec =
  | { readonly kind: 'elapsed'; readonly ms: number }
  | { readonly kind: 'datetime'; readonly at: WallDateTime }
  | { readonly kind: 'after'; readonly ms: number; readonly request: RequestRef };

export function instant(raw: string): InstantSpec {
  const after = raw.indexOf(' after ');
  if (after >= 0) return { kind: 'after', ms: duration(raw.slice(0, after)), request: request(raw.slice(after + 7)) };
  const elapsed = new RegExp(`^(${NUMBER}) s$`).exec(raw);
  if (elapsed) return { kind: 'elapsed', ms: Math.round(num(elapsed[1]!) * 1_000_000) / 1000 };
  return { kind: 'datetime', at: datetime(raw) };
}

/** `{zone}`. */
export function zone(raw: string): string {
  return unquote(raw, 'zone');
}

export const SERVERS = ['tile.opentopomap.org', 'tiles.mapterhorn.com', 'photon.komoot.io'] as const;
export type Server = (typeof SERVERS)[number];
export const MAP_SERVER: Server = 'tile.opentopomap.org';
export const ELEVATION_SERVER: Server = 'tiles.mapterhorn.com';
export const SEARCH_SERVER: Server = 'photon.komoot.io';

/** `{server}`. */
export function server(raw: string): Server {
  const inner = unquote(raw, 'server');
  return (SERVERS as readonly string[]).includes(inner) ? (inner as Server) : bad('server', raw);
}

function keyOf(inner: string, raw: string): TileKey {
  const m = /^(\d+)\/(\d+)\/(\d+)$/.exec(inner);
  if (!m) return bad('key', raw);
  return { z: Number(m[1]), x: Number(m[2]), y: Number(m[3]) };
}

/** `{key}`. */
export function key(raw: string): TileKey {
  return keyOf(unquote(raw, 'key'), raw);
}

/** `{zooms}`: the zooms named, in ascending order. */
export function zooms(raw: string): number[] {
  const range = /^(\d+) to (\d+)$/.exec(raw);
  if (range) {
    const [a, b] = [Number(range[1]), Number(range[2])];
    if (a >= b) bad('zooms', raw);
    return Array.from({ length: b - a + 1 }, (_, i) => a + i);
  }
  const two = /^(\d+) and (\d+)$/.exec(raw);
  if (two) return [Number(two[1]), Number(two[2])].sort((a, b) => a - b);
  if (!/^\d+$/.test(raw)) bad('zooms', raw);
  return [Number(raw)];
}

/** `{sets}`: the names of the tile sets. */
export function sets(raw: string): string[] {
  return raw.split(' and ').map((part) => unquote(part, 'sets'));
}

export interface Colour {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

/** `{colour}`. */
export function colour(raw: string): Colour {
  const m = /^#([0-9A-F]{2})([0-9A-F]{2})([0-9A-F]{2})$/.exec(raw);
  if (!m) return bad('colour', raw);
  return { r: Number.parseInt(m[1]!, 16), g: Number.parseInt(m[2]!, 16), b: Number.parseInt(m[3]!, 16) };
}

/** `{tolerance}`: `unit` is `pt`, `m`, `ms`, `s`, `min`, `°`, `%`, `per channel`, or empty for a bare number. */
export interface Tolerance {
  readonly value: number;
  readonly unit: 'pt' | 'm' | 'ms' | 's' | 'min' | '°' | '%' | 'per channel' | '';
}

export function tolerance(raw: string): Tolerance {
  const m = new RegExp(`^\\(±(${UNSIGNED})(?: (pt|m|ms|s|min|%|per channel)|(°))?\\)$`).exec(raw);
  if (!m) return bad('tolerance', raw);
  return { value: Number(m[1]), unit: (m[2] ?? m[3] ?? '') as Tolerance['unit'] };
}

/** The items of a list: separated by `, `, the last optionally by ` and `. Backticks never hold a backtick, so
 *  the items are the backticked parts. */
function items(raw: string, type: string): string[] {
  const out: string[] = [];
  let at = 0;
  for (;;) {
    const end = raw[at] === '`' ? raw.indexOf('`', at + 1) : -1;
    if (end < 0) return bad(type, raw);
    out.push(raw.slice(at, end + 1));
    at = end + 1;
    if (at === raw.length) return out;
    if (raw.startsWith(', ', at)) at += 2;
    else if (raw.startsWith(' and ', at)) at += 5;
    else return bad(type, raw);
  }
}

/** `{text-list}`. */
export function textList(raw: string): string[] {
  return items(raw, 'text-list').map(text);
}

/** `{target-list}`. */
export function targetList(raw: string): Target[] {
  return items(raw, 'target-list').map(target);
}

// --- 3.5 -------------------------------------------------------------------------------------------

/** `{point}`. Offsets are pt, x to the right and y downwards. */
export type PointSpec =
  | { readonly kind: 'crosshair'; readonly dx: number; readonly dy: number }
  | { readonly kind: 'map-position'; readonly position: LatLon }
  | { readonly kind: 'tape-time'; readonly time: WallTime }
  | { readonly kind: 'needle'; readonly dx: number }
  | { readonly kind: 'centre'; readonly target: Target };

export function point(raw: string): PointSpec {
  if (raw === 'the crosshair') return { kind: 'crosshair', dx: 0, dy: 0 };
  let m = new RegExp(`^(${NUMBER}) pt (right of|left of|above|below) the crosshair$`).exec(raw);
  if (m) {
    const n = num(m[1]!);
    if (m[2] === 'right of') return { kind: 'crosshair', dx: n, dy: 0 };
    if (m[2] === 'left of') return { kind: 'crosshair', dx: -n, dy: 0 };
    return { kind: 'crosshair', dx: 0, dy: m[2] === 'above' ? -n : n };
  }
  m = new RegExp(`^\\((${NUMBER}), (${NUMBER})\\) pt from the crosshair$`).exec(raw);
  if (m) return { kind: 'crosshair', dx: num(m[1]!), dy: num(m[2]!) };
  if (raw.startsWith('the map position ')) return { kind: 'map-position', position: position(raw.slice(17)) };
  if (raw.startsWith('the time tape at ')) return { kind: 'tape-time', time: time(raw.slice(17)) };
  m = new RegExp(`^(${NUMBER}) pt (left|right) of the time tape's needle$`).exec(raw);
  if (m) return { kind: 'needle', dx: (m[2] === 'left' ? -1 : 1) * num(m[1]!) };
  if (raw.startsWith('the centre of ')) return { kind: 'centre', target: target(raw.slice(14)) };
  return bad('point', raw);
}

// --- 3.6 -------------------------------------------------------------------------------------------

/** Which requests a form of 3.6 names. */
export type RequestFilter =
  | { readonly kind: 'server'; readonly server: Server }
  | { readonly kind: 'tiles'; readonly tiles: 'map' | 'elevation'; readonly zooms: readonly number[] | null }
  | { readonly kind: 'tile'; readonly tiles: 'map' | 'elevation'; readonly key: TileKey }
  /** `text` null: every search; else those whose decoded `q` equals it. */
  | { readonly kind: 'searches'; readonly text: string | null };

/** `{requests}`: `next` is the n of `the next n`, which lapses once used; null for `every` and for one tile or search. */
export interface RequestsSelector {
  readonly filter: RequestFilter;
  readonly next: number | null;
}

/** `{request-kind}`: `distinct` counts the different tile keys among the requests instead of the requests. */
export interface RequestKind {
  readonly filter: RequestFilter;
  readonly distinct: boolean;
}

/** `{request}`. */
export interface RequestRef {
  readonly which: 'first' | 'last';
  readonly filter: RequestFilter;
}

const tilesOf = (word: string): 'map' | 'elevation' => (word === 'map' ? 'map' : 'elevation');

function tileOrSearch(raw: string, type: string): RequestFilter {
  let m = /^the (map|elevation) tile (`[^`]+`)$/.exec(raw);
  if (m) return { kind: 'tile', tiles: tilesOf(m[1]!), key: key(m[2]!) };
  m = /^the search (?:for )?(`[^`]+`)$/.exec(raw);
  if (m) return { kind: 'searches', text: text(m[1]!) };
  return bad(type, raw);
}

export function requests(raw: string): RequestsSelector {
  let m = /^every request to (`[^`]+`)$/.exec(raw);
  if (m) return { filter: { kind: 'server', server: server(m[1]!) }, next: null };
  m = /^the next (?:(\d+) requests|request) to (`[^`]+`)$/.exec(raw);
  if (m) return { filter: { kind: 'server', server: server(m[2]!) }, next: m[1] === undefined ? 1 : Number(m[1]) };
  m = /^every (map|elevation) tile(?: of zoom (.+))?$/.exec(raw);
  if (m)
    return {
      filter: { kind: 'tiles', tiles: tilesOf(m[1]!), zooms: m[2] === undefined ? null : zooms(m[2]) },
      next: null,
    };
  if (raw === 'every search') return { filter: { kind: 'searches', text: null }, next: null };
  return { filter: tileOrSearch(raw, 'requests'), next: null };
}

export function requestKind(raw: string): RequestKind {
  let m = /^requests? to (`[^`]+`)$/.exec(raw);
  if (m) return { filter: { kind: 'server', server: server(m[1]!) }, distinct: false };
  m = /^(map|elevation) tile requests?(?: of zoom (.+))?$/.exec(raw);
  if (m) {
    return {
      filter: { kind: 'tiles', tiles: tilesOf(m[1]!), zooms: m[2] === undefined ? null : zooms(m[2]) },
      distinct: false,
    };
  }
  if (/^search requests?$/.test(raw)) return { filter: { kind: 'searches', text: null }, distinct: false };
  m = /^requests? for (.+)$/.exec(raw);
  if (m) return { filter: tileOrSearch(m[1]!, 'request-kind'), distinct: false };
  m = /^different (map|elevation) tiles(?: of zoom (.+))?$/.exec(raw);
  if (m) {
    return {
      filter: { kind: 'tiles', tiles: tilesOf(m[1]!), zooms: m[2] === undefined ? null : zooms(m[2]) },
      distinct: true,
    };
  }
  return bad('request-kind', raw);
}

export function request(raw: string): RequestRef {
  const m = /^the (first|last) request (?:to (`[^`]+`)|for (.+))$/.exec(raw);
  if (!m) return bad('request', raw);
  const which = m[1] as 'first' | 'last';
  if (m[2] !== undefined) return { which, filter: { kind: 'server', server: server(m[2]) } };
  return { which, filter: tileOrSearch(m[3]!, 'request') };
}

// --- 3.3: the enumerations that hold parameters ---------------------------------------------------

/** `{count}`. */
export interface Count {
  readonly kind: 'exactly' | 'at most' | 'at least';
  readonly n: number;
}

export function count(raw: string): Count {
  if (raw === 'no') return { kind: 'exactly', n: 0 };
  const m = /^(exactly|at most|at least) (\d+)$/.exec(raw);
  if (!m) return bad('count', raw);
  return { kind: m[1] as Count['kind'], n: Number(m[2]) };
}

/** Whether a number found meets a `{count}` (3.8: compared exactly). */
export function countHolds(c: Count, found: number): boolean {
  if (c.kind === 'exactly') return found === c.n;
  return c.kind === 'at most' ? found <= c.n : found >= c.n;
}

/** `{insets}`, in pt; a side that is not written is 0. */
export interface Insets {
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
}

export function insets(raw: string): Insets {
  const out = { top: 0, bottom: 0, left: 0, right: 0 };
  const sides = { T: 'top', B: 'bottom', L: 'left', R: 'right' } as const;
  for (const part of raw.split(' and ')) {
    const m = new RegExp(`^([TBLR]) (${UNSIGNED}) pt$`).exec(part);
    if (!m) return bad('insets', raw);
    out[sides[m[1] as keyof typeof sides]] = Number(m[2]);
  }
  return out;
}

/** `{accuracy}`: metres, or null for `without an accuracy`. */
export function accuracy(raw: string): number | null {
  if (raw === 'without an accuracy') return null;
  if (!raw.startsWith('with an accuracy of ')) return bad('accuracy', raw);
  return distance(raw.slice(20));
}

/** `{defect}`. */
export type Defect =
  | { readonly kind: 'unreadable-body' }
  | { readonly kind: 'undecodable-file' }
  | { readonly kind: 'image-size'; readonly width: number; readonly height: number }
  | { readonly kind: 'pixel-height'; readonly height: number };

export function defect(raw: string): Defect {
  if (raw === 'an unreadable body') return { kind: 'unreadable-body' };
  if (raw === 'an undecodable file') return { kind: 'undecodable-file' };
  const image = new RegExp(`^an image of (${UNSIGNED}) × (${UNSIGNED}) px$`).exec(raw);
  if (image) return { kind: 'image-size', width: Number(image[1]), height: Number(image[2]) };
  if (raw.startsWith('a pixel of ')) return { kind: 'pixel-height', height: height(raw.slice(11)) };
  return bad('defect', raw);
}

/** `{text-tolerance}`: by how much each `HH:mm` time (minutes) or each number (absolute, or per cent of the
 *  expected number) may differ. */
export interface TextTolerance {
  readonly kind: 'time' | 'number' | 'percent';
  readonly value: number;
}

export function textTolerance(raw: string): TextTolerance {
  let m = new RegExp(`^with each time ±(${UNSIGNED}) min$`).exec(raw);
  if (m) return { kind: 'time', value: Number(m[1]) };
  m = new RegExp(`^with each number ±(${UNSIGNED})( % of its value)?$`).exec(raw);
  if (m) return { kind: m[2] === undefined ? 'number' : 'percent', value: Number(m[1]) };
  return bad('text-tolerance', raw);
}

// --- times as instants (3.2 `{time}`, CLOCK-1) -----------------------------------------------------

const formats = new Map<string, Intl.DateTimeFormat>();

/** The wall-clock reading of an instant in a zone, by the zone rules of this Node. */
export function localOf(t: Instant, zoneId: string): LocalTime {
  let format = formats.get(zoneId);
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', {
      timeZone: zoneId,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    formats.set(zoneId, format);
  }
  const parts: Record<string, number> = {};
  for (const part of format.formatToParts(new Date(t)))
    if (part.type !== 'literal') parts[part.type] = Number(part.value);
  return { y: parts.year!, m: parts.month!, d: parts.day!, h: parts.hour!, min: parts.minute!, s: parts.second! };
}

const asUtc = (l: LocalTime): number => Date.UTC(l.y, l.m - 1, l.d, l.h, l.min, l.s);

/** Minutes east of UTC at an instant in a zone. */
export function offsetMinutes(t: Instant, zoneId: string): number {
  const whole = Math.floor(t / 1000) * 1000;
  return (asUtc(localOf(whole, zoneId)) - whole) / 60_000;
}

/** The instant of a wall-clock time on a date (3.2): with an offset, the instant at which a clock at that
 *  offset shows it; without one, the instant at which the zone's clock shows it, which must be exactly one. */
export function wallInstant(on: LocalDate, at: WallTime, zoneId: string): Instant {
  const wall = Date.UTC(on.y, on.m - 1, on.d, at.h, at.min, at.s);
  if (at.offsetMin !== null) return wall - at.offsetMin * 60_000;
  const found = new Set<number>();
  for (const probe of [wall - 86_400_000, wall, wall + 86_400_000]) {
    const t = wall - offsetMinutes(probe, zoneId) * 60_000;
    if (asUtc(localOf(t, zoneId)) === wall) found.add(t);
  }
  if (found.size !== 1) {
    const written = `${on.y}-${String(on.m).padStart(2, '0')}-${String(on.d).padStart(2, '0')} ${String(at.h).padStart(2, '0')}:${String(at.min).padStart(2, '0')}`;
    throw new Error(
      `${written} occurs ${found.size === 0 ? 'never' : 'twice'} in ${zoneId}: a {time} without an offset occurs exactly once on its date (3.2)`,
    );
  }
  return [...found][0]!;
}
