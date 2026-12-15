// The request log of openspec/STEPS.md 4.2: every request that the app sent to the three servers,
// with its instant of S, its address as sent, its headers and how it ended, and the queries of the
// request checks (6.13). Package 02 wrote the log and the selectors of 3.6; package 05 wrote the
// queries.
//
// The queries are pure functions of the logged requests, so that the unit tests can give them any
// log; the log's own methods apply them to the scenario's requests.

import type { Instant, LatLon, TileKey } from '../../src/core/types.ts';
import {
  ELEVATION_SERVER,
  MAP_SERVER,
  type RequestFilter,
  type RequestKind,
  type RequestRef,
  SEARCH_SERVER,
  SERVERS,
  type Server,
} from './params.ts';
import type { World, WorldPart } from './world.ts';

/** How a request ended for the app, and at which instant of S (4.2). */
export interface RequestEnd {
  readonly kind: 'answer' | 'failure' | 'cancellation' | 'offline';
  readonly at: Instant;
  /** The HTTP status of an answer. */
  readonly status?: number;
}

export interface LoggedRequest {
  /** The page load that sent it, from 1. */
  readonly load: number;
  /** Its place among the timers and requests of that page load (5.4): requests of one instant keep the order
   *  in which the app sent them. */
  readonly order: number;
  /** Its index in the page's own log of that page load (`TestHook.netLog`); requests of one page load are sent
   *  in the order of their index. Absent where a test made the request by hand. */
  readonly index?: number;
  readonly server: Server;
  /** The address as sent, percent-encoding included. */
  readonly url: string;
  readonly method: 'GET';
  /** The instant of S at which the app sent it. */
  readonly sentAt: Instant;
  /** The cache mode with which the website made the request (4.6 item 14). */
  readonly cacheMode: RequestCache;
  /** The headers that the page itself set (step 173). */
  readonly pageHeaders: Readonly<Record<string, string>>;
  /** The headers as the browser sent them, with lower-case names, and those that the cache added to a
   *  conditional request; null for a request that ended before it reached the harness. */
  headers: Readonly<Record<string, string>> | null;
  /** The tile that it asks for; null for a search and for an address that names no tile. */
  readonly tile: { readonly tiles: 'map' | 'elevation'; readonly key: TileKey } | null;
  /** The decoded `q` of a search; null for a tile. */
  readonly search: string | null;
  /** Null while it is in progress. */
  end: RequestEnd | null;
  /** Where the end lies among the requests of the same page load and instant: the index of the first request
   *  that was sent after it. The harness knows it for the answers and failures that it gives; null where the
   *  page ended the request by itself (a cancellation, a timeout of the app). */
  endBefore?: number | null;
  /** True for a request that the HTTP cache answered: it reached no server and is not in the log (4.2). */
  fromCache: boolean;
}

/** A CORS preflight (`OPTIONS`) that reached the harness's routes (step 173). Chromium's preflights are answered
 *  by Playwright itself and never reach a route; the harness records any that does. */
export interface Preflight {
  readonly server: Server;
  readonly url: string;
  readonly at: Instant;
}

/** What an address says about its request: null for an address of another host, or not over HTTPS. */
export function classify(url: string): Pick<LoggedRequest, 'server' | 'tile' | 'search'> | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' || parsed.port !== '') return null;
  const server = SERVERS.find((s) => s === parsed.hostname);
  if (server === undefined) return null;
  if (server === SEARCH_SERVER) return { server, tile: null, search: parsed.searchParams.get('q') };
  const m = /^\/(\d+)\/(\d+)\/(\d+)\.(png|webp)$/.exec(parsed.pathname);
  const fits = m !== null && (server === MAP_SERVER ? m[4] === 'png' : m[4] === 'webp');
  if (!fits) return { server, tile: null, search: null };
  return {
    server,
    tile: {
      tiles: server === MAP_SERVER ? 'map' : 'elevation',
      key: { z: Number(m[1]), x: Number(m[2]), y: Number(m[3]) },
    },
    search: null,
  };
}

/** Whether a request is one of those that a form of 3.6 names. */
export function matches(request: Pick<LoggedRequest, 'server' | 'tile' | 'search'>, filter: RequestFilter): boolean {
  switch (filter.kind) {
    case 'server':
      return request.server === filter.server;
    case 'tiles':
      return (
        request.server === (filter.tiles === 'map' ? MAP_SERVER : ELEVATION_SERVER) &&
        (filter.zooms === null || (request.tile !== null && filter.zooms.includes(request.tile.key.z)))
      );
    case 'tile':
      return (
        request.tile !== null &&
        request.tile.tiles === filter.tiles &&
        request.tile.key.z === filter.key.z &&
        request.tile.key.x === filter.key.x &&
        request.tile.key.y === filter.key.y
      );
    case 'searches':
      return request.server === SEARCH_SERVER && (filter.text === null || request.search === filter.text);
  }
}

/** A form of 3.6 as words, for messages. */
export function filterText(filter: RequestFilter): string {
  switch (filter.kind) {
    case 'server':
      return `requests to \`${filter.server}\``;
    case 'tiles':
      return `${filter.tiles} tile requests${filter.zooms === null ? '' : ` of zoom ${filter.zooms.join(', ')}`}`;
    case 'tile':
      return `requests for the ${filter.tiles} tile \`${filter.key.z}/${filter.key.x}/${filter.key.y}\``;
    case 'searches':
      return filter.text === null ? 'search requests' : `requests for the search \`${filter.text}\``;
  }
}

// --- the queries of 6.13 -----------------------------------------------------------------------------

/** Step 163: how many requests of a `{request-kind}` were sent, with S in [from, to] where a range is given,
 *  both ends included. `different ... tiles` counts the distinct keys. */
export function countKind(
  requests: readonly LoggedRequest[],
  kind: RequestKind,
  range: { readonly from: Instant; readonly to: Instant } | null,
): number {
  const found = requests.filter(
    (r) => matches(r, kind.filter) && (range === null || (r.sentAt >= range.from && r.sentAt <= range.to)),
  );
  if (!kind.distinct) return found.length;
  return new Set(found.filter((r) => r.tile !== null).map((r) => `${r.tile?.key.z}/${r.tile?.key.x}/${r.tile?.key.y}`))
    .size;
}

/** Step 165: the form of an address as a pattern: each `<name>` stands for one or more characters other than
 *  `/`, `?`, `&` and `=`; everything else is literal; the whole address must match. */
export function addressForm(form: string): RegExp {
  let source = '';
  let at = 0;
  for (const m of form.matchAll(/<[^<>]+>/g)) {
    source += `${escapeLiteral(form.slice(at, m.index))}[^/?&=]+`;
    at = (m.index ?? 0) + m[0].length;
  }
  return new RegExp(`^${source}${escapeLiteral(form.slice(at))}$`);
}

function escapeLiteral(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Step 169: the gaps between the requests (in the order sent), and the first that is too short or not longer
 *  than the one before; null when all hold. Fewer than two requests have no gap and do not hold. */
export function growingGaps(requests: readonly LoggedRequest[], minMs: number): string | null {
  const times = requests.map((r) => r.sentAt).sort((a, b) => a - b);
  if (times.length < 2)
    return `${times.length} such request${times.length === 1 ? ' was' : 's were'} sent: there is no gap`;
  const gaps = times.slice(1).map((t, i) => t - (times[i] as number));
  for (const [i, gap] of gaps.entries()) {
    if (gap < minMs) return `gap ${i + 1} is ${gap / 1000} s, shorter than ${minMs / 1000} s (gaps: ${seconds(gaps)})`;
    if (i > 0 && gap <= (gaps[i - 1] as number)) {
      return `gap ${i + 1} is ${gap / 1000} s, not longer than the gap before it (gaps: ${seconds(gaps)})`;
    }
  }
  return null;
}

const seconds = (gaps: readonly number[]): string => gaps.map((g) => `${g / 1000} s`).join(', ');

/** A header, `Name: value` or `Name`, as steps 170 to 172 write it. */
export interface HeaderSpec {
  readonly name: string;
  /** Null: any value. */
  readonly value: string | null;
}

export function headerSpec(written: string): HeaderSpec {
  const at = written.indexOf(':');
  if (at < 0) return { name: written.trim().toLowerCase(), value: null };
  return { name: written.slice(0, at).trim().toLowerCase(), value: written.slice(at + 1).trim() };
}

/** Whether a request carried a header; null when the harness never saw its headers. */
export function carried(request: LoggedRequest, header: HeaderSpec): boolean | null {
  if (request.headers === null) return null;
  const value = request.headers[header.name];
  if (value === undefined) return false;
  return header.value === null || value === header.value;
}

/** The headers that a browser sets on a request by itself, which the page cannot set (Fetch standard:
 *  forbidden request headers, and those that the network stack and the HTTP cache add), with lower-case
 *  names. A header of the route's request beyond these and the CORS-safelisted ones was set by the page. */
const BROWSER_SET = new Set([
  'accept-charset',
  'accept-encoding',
  'access-control-request-headers',
  'access-control-request-method',
  'cache-control',
  'connection',
  'content-length',
  'cookie',
  'date',
  'dnt',
  'host',
  'if-modified-since',
  'if-none-match',
  'keep-alive',
  'origin',
  'pragma',
  'priority',
  'referer',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'upgrade-insecure-requests',
  'user-agent',
  'via',
]);

/** Fetch standard: a CORS-safelisted request header (name and value). */
export function safelisted(name: string, value: string): boolean {
  const lower = name.toLowerCase();
  if (value.length > 128) return false;
  switch (lower) {
    case 'accept':
      return [...value].every((c) => {
        const code = c.charCodeAt(0);
        return !'"():<>?@[\\]{}'.includes(c) && code !== 0x7f && (code === 0x09 || code >= 0x20);
      });
    case 'accept-language':
    case 'content-language':
      return /^[0-9A-Za-z *,\-.;=]*$/.test(value);
    case 'content-type': {
      const essence = value.split(';')[0]?.trim().toLowerCase() ?? '';
      return ['application/x-www-form-urlencoded', 'multipart/form-data', 'text/plain'].includes(essence);
    }
    case 'range':
      return /^bytes=\d+-\d*$/.test(value);
    default:
      return false;
  }
}

/** Step 173: why a request needs a CORS preflight, or null when it is a simple request: its method is `GET`,
 *  `HEAD` or `POST`, and no header that the page set, by its own record or as the route saw it, is other than
 *  a CORS-safelisted one. */
export function preflightReason(request: LoggedRequest): string | null {
  if (!['GET', 'HEAD', 'POST'].includes(request.method)) return `its method is ${request.method}`;
  for (const [name, value] of Object.entries(request.pageHeaders)) {
    if (!safelisted(name, value)) return `the page set the header ${name}: ${value}`;
  }
  for (const [name, value] of Object.entries(request.headers ?? {})) {
    const lower = name.toLowerCase();
    if (BROWSER_SET.has(lower) || lower.startsWith('sec-') || lower.startsWith('proxy-')) continue;
    if (!safelisted(lower, value)) return `it carried the header ${lower}: ${value}`;
  }
  return null;
}

/** Step 174: the most requests that were in progress at the same time, and when. A request is in progress
 *  from its sending to its end (5.4); one that has not ended still is. At one instant, events keep the order
 *  in which they happened: requests in the order sent; an end that the harness gave (an answer, a failure) at
 *  its place among them (`endBefore`); an end that the page made by itself before the requests sent at the
 *  same instant, as the page ends a request before it sends the one that takes its place. */
export function maxInProgress(requests: readonly LoggedRequest[]): {
  readonly most: number;
  readonly at: Instant | null;
} {
  type Event = { t: Instant; load: number; pos: number; delta: 1 | -1 };
  const events: Event[] = [];
  for (const [i, r] of requests.entries()) {
    const index = r.index ?? i;
    events.push({ t: r.sentAt, load: r.load, pos: index, delta: 1 });
    if (r.end === null) continue;
    const pos =
      r.end.at === r.sentAt
        ? Math.max(r.endBefore == null ? Number.NEGATIVE_INFINITY : r.endBefore - 0.5, index + 0.25)
        : r.endBefore == null
          ? Number.NEGATIVE_INFINITY
          : r.endBefore - 0.5;
    events.push({ t: r.end.at, load: r.load, pos, delta: -1 });
  }
  events.sort((a, b) => a.t - b.t || a.load - b.load || a.pos - b.pos || a.delta - b.delta);
  let now = 0;
  let most = 0;
  let at: Instant | null = null;
  for (const e of events) {
    now += e.delta;
    if (now > most) {
      most = now;
      at = e.t;
    }
  }
  return { most, at };
}

/** Step 175: the most requests that one page load sent in any window of `ms`, a window being [t, t + ms): a
 *  request sent exactly `ms` after another is in the next window. */
export function maxInWindow(
  requests: readonly LoggedRequest[],
  ms: number,
): { readonly most: number; readonly from: Instant | null; readonly load: number | null } {
  const byLoad = new Map<number, Instant[]>();
  for (const r of requests) {
    const list = byLoad.get(r.load) ?? [];
    list.push(r.sentAt);
    byLoad.set(r.load, list);
  }
  let best = { most: 0, from: null as Instant | null, load: null as number | null };
  for (const [load, times] of byLoad) {
    times.sort((a, b) => a - b);
    let j = 0;
    for (const [i, t] of times.entries()) {
      while (j < times.length && (times[j] as number) < t + ms) j++;
      if (j - i > best.most) best = { most: j - i, from: t, load };
    }
  }
  return best;
}

/** Step 176: the first number in a text that writes the latitude or the longitude with 2 or more decimals,
 *  rounded or cut off; null when there is none. A number counts whatever its sign: `-46.69` and `46.69` both
 *  write a latitude of ±46.6863. */
export function coordinatesIn(text: string, at: LatLon): string | null {
  for (const m of text.matchAll(/\d+\.(\d{2,})/g)) {
    const written = Number(m[0]);
    const decimals = (m[1] as string).length;
    const step = 10 ** -decimals;
    for (const value of [Math.abs(at.lat), Math.abs(at.lon)]) {
      // Rounded: within half a step; cut off: up to one step below. A little room for binary fractions.
      const eps = step * 1e-6;
      if (written > value - step + eps && written <= value + step / 2 + eps) return m[0];
    }
  }
  return null;
}

/** The text of a request in which step 176 looks: its address, decoded where it can be, and its headers. */
export function requestText(request: Pick<LoggedRequest, 'url' | 'headers'>): string {
  let decoded = request.url;
  try {
    decoded = decodeURIComponent(request.url);
  } catch {
    // An address that is not well percent-encoded is searched as it is.
  }
  const headers = Object.entries(request.headers ?? {}).map(([name, value]) => `${name}: ${value}`);
  return [request.url, decoded, ...headers].join('\n');
}

/** Step 262: the differences between a request's query parameters and a table of `name`, `value`; empty when
 *  they agree. Each parameter must be there once; values are compared after decoding as a server reads a query
 *  (`application/x-www-form-urlencoded`), a value written as a number as a number. */
export function queryDifferences(url: string, expected: readonly { name: string; value: string }[]): string[] {
  const params = new URL(url).searchParams;
  const out: string[] = [];
  const names = [...params.keys()];
  for (const { name, value } of expected) {
    const found = params.getAll(name);
    if (found.length === 0) out.push(`it has no parameter ${name}`);
    else if (found.length > 1) out.push(`it has the parameter ${name} ${found.length} times`);
    else if (!sameValue(found[0] as string, value)) out.push(`its ${name} is "${found[0]}", not "${value}"`);
  }
  const wanted = new Set(expected.map((e) => e.name));
  for (const name of new Set(names))
    if (!wanted.has(name)) out.push(`it has the parameter ${name}=${params.get(name)}`);
  return out;
}

const NUMERIC = /^[-−]?\d+(?:\.\d+)?$/;

function sameValue(actual: string, expected: string): boolean {
  if (NUMERIC.test(expected)) {
    return NUMERIC.test(actual) && Number(actual.replace('−', '-')) === Number(expected.replace('−', '-'));
  }
  return actual === expected;
}

// --- the log ---------------------------------------------------------------------------------------

export interface RequestLog extends WorldPart {
  /** Every request of the scenario, across launches, in the order sent; those that the cache answered are
   *  left out (4.2). */
  all(): readonly LoggedRequest[];
  /** The requests that a form of 3.6 names, in the order sent. */
  matching(filter: RequestFilter): LoggedRequest[];
  /** `{request}`: the first or the last such request sent so far; null when none was. */
  find(ref: RequestRef): LoggedRequest | null;
  /** `{request}` that must have been sent: throws, naming it, when it was not. */
  get(ref: RequestRef): LoggedRequest;
  /** For the servers: takes a request into the log at its sending. */
  add(request: LoggedRequest): void;
  /** The preflights that reached the routes (step 173). */
  preflights(): readonly Preflight[];
  /** For the servers: records a preflight. */
  addPreflight(preflight: Preflight): void;
}

/** A `{request}` as words, for messages. */
export function refText(ref: RequestRef): string {
  const what = filterText(ref.filter)
    .replace(/^requests to /, 'request to ')
    .replace(/^requests for /, 'request for ');
  return `the ${ref.which} ${what}`;
}

export function createRequestLog(_world: World): RequestLog {
  const log: LoggedRequest[] = [];
  const preflights: Preflight[] = [];
  const all = (): LoggedRequest[] => log.filter((r) => !r.fromCache);
  const matching = (filter: RequestFilter): LoggedRequest[] => all().filter((r) => matches(r, filter));
  const find = (ref: RequestRef): LoggedRequest | null => {
    const found = matching(ref.filter);
    return (ref.which === 'first' ? found[0] : found[found.length - 1]) ?? null;
  };
  return {
    all,
    matching,
    find,
    get(ref) {
      const found = find(ref);
      if (found === null) throw new Error(`${refText(ref)} has not been sent: no such request is in the log`);
      return found;
    },
    add(request) {
      log.push(request);
    },
    preflights: () => preflights,
    addPreflight(preflight) {
      preflights.push(preflight);
    },
  };
}
