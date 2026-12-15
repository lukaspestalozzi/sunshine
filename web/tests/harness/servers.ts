// The three servers of SRC-1 as the world simulates them (openspec/STEPS.md 4.2, D5.4): the route
// of every request, its pairing with the page's log, the defaults of 4.1, and answers that come at
// once, after a duration of S, or never, as a mechanism. Package 02 wrote the mechanism and the
// rules it needs for its own tests; package 05 writes the rules of 6.2, the defects, the places,
// the validators and the `online` stand-in.
//
// A request's life (D5.4): the page calls `net.get`, and its log gets an entry with the next
// order. The route's handler receives the request. The two are paired by address: of the requests
// to one address, the first that is in progress takes the first route that arrived. Then the
// world decides the outcome: offline, the cache, a rule, else the default. `idle.ts` serves what
// is due, in the order of the requests, each complete before the next.

import { crc32, deflateSync } from 'node:zlib';
import type { Request, Route } from '@playwright/test';
import type { Instant } from '../../src/core/types.ts';
import type { NetLogEntry } from '../../src/testhook/contract.ts';
import type { CacheRequest } from './http-cache.ts';
import { ELEVATION_SERVER, MAP_SERVER, type RequestFilter, type RequestsSelector } from './params.ts';
import { classify, type LoggedRequest, matches } from './requests.ts';
import type { World, WorldPart } from './world.ts';

/** A whole answer: headers and body arrive together (4.2). */
export interface Answer {
  readonly status: number;
  /** Beside `Access-Control-Allow-Origin: *`, which every answer carries (4.1). */
  readonly headers: Readonly<Record<string, string>>;
  readonly body: Buffer | string;
}

/** What a server does with a request. */
export type Outcome =
  | { readonly kind: 'answer'; readonly answer: Answer }
  /** The server takes the request and sends nothing (step 10). */
  | { readonly kind: 'held' }
  /** The request fails without an answer (steps 5, 7 and 12). */
  | { readonly kind: 'network-error' };

/** One rule of 6.2 as a mechanism: it sets one or more aspects of the answers to the requests it names. */
export interface AnswerRule {
  readonly selector: RequestsSelector;
  /** The outcome aspect; without one the default of 4.1 answers. */
  readonly outcome?: Outcome;
  /** The delay aspect: the answer is due that long after the request was sent. */
  readonly delayMs?: number;
  /** The header aspect: added to the answers with status 200 and 304. */
  readonly headers?: Readonly<Record<string, string>>;
}

/** A request on its way through the world. */
export interface Exchange {
  readonly request: LoggedRequest;
  /** `route`: the page has sent it and the harness has not received it yet. `due`: it gets its outcome at
   *  `dueAt`. `held`: no answer until a release. `done`: it has ended, for the page or for good. */
  state: 'route' | 'due' | 'held' | 'done';
  dueAt: Instant;
}

export interface Servers extends WorldPart {
  /** Step 5 as a mechanism: while false, every request that the app starts fails at once and reaches no
   *  server. The `online` stand-in is package 05's. */
  online: boolean;
  /** Adds a rule: it applies to the requests sent from now on, and to held requests when they are answered. */
  addRule(rule: AnswerRule): void;
  /** Step 14 as a mechanism: removes every rule given for exactly these requests. */
  removeRules(selector: RequestsSelector): void;
  /** Step 13 as a mechanism: the held requests that the filter names are answered now, by their other rules. */
  release(filter: RequestFilter): Promise<void>;
  /** The requests that are in progress: sent, and neither answered nor failed nor cancelled. */
  inProgress(): LoggedRequest[];

  // For `world.ts` and `idle.ts`.
  /** A request of the context to one of the three servers; false for any other address. */
  arrived(route: Route, request: Request): Promise<boolean>;
  /** Reads what the page has sent and how its requests ended, and pairs the requests with their routes; waits
   *  in real time until every request in progress has reached the harness. */
  sync(): Promise<void>;
  /** The request whose outcome is due at or before S and that was sent first; null when none is due. */
  nextDue(now: Instant): Exchange | null;
  /** The earliest instant in (after, upTo] at which an outcome is due; null when none is. */
  earliestDue(after: Instant, upTo: Instant): Instant | null;
  /** The place of an exchange among the timers of its page load (5.4). */
  orderOf(exchange: Exchange): number;
  /** Gives a due request its outcome and waits until the page has taken it and is quiet again. */
  serve(exchange: Exchange, limitMs: number): Promise<void>;
}

/** 4.1: a map tile is an opaque white PNG of 256 x 256 px. Made once. */
let white: Buffer | null = null;
export function whitePng(): Buffer {
  if (white !== null) return white;
  const size = 256;
  const chunk = (type: string, data: Buffer): Buffer => {
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8 bits per channel, RGB, no interlace
  const row = Buffer.alloc(1 + size * 3, 0xff);
  row[0] = 0; // filter: none
  const pixels = Buffer.concat(Array.from({ length: size }, () => row));
  white = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(pixels)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  return white;
}

/** 4.1: a search is answered with no places and `Cache-Control: max-age=3600`. */
export const NO_PLACES: Answer = {
  status: 200,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'max-age=3600' },
  body: '{"type":"FeatureCollection","features":[]}',
};

/** How long the harness waits in real time for a request of the page to arrive at its route. */
const ROUTE_LIMIT_MS = 15_000;
/** How long one look at the page lasts while the harness waits for it to take an answer. */
const TAKE_SLICE_MS = 250;

interface Arrival {
  readonly route: Route;
  readonly request: Request;
  taken: boolean;
  /** The browser has given the request up: the page cancelled it, or its page went away. */
  failed: boolean;
}

interface Live extends Exchange {
  arrival: Arrival | null;
  outcome: Outcome | null;
  /** How the request reaches the cache and the server. */
  cache: CacheRequest;
}

export function createServers(world: World): Servers {
  const rules: { rule: AnswerRule; left: number | null }[] = [];
  /** The exchanges of the current page load, by their index in the page's log; null for an entry that is no
   *  request to one of the three servers. */
  let current: (Live | null)[] = [];
  let firstOpen = 0;
  const arrivals = new Map<string, Arrival[]>();
  let arrivalSeen: (() => void) | null = null;

  const defaultAnswer = async (request: LoggedRequest): Promise<Answer> => {
    if (request.server === MAP_SERVER)
      return { status: 200, headers: { 'Content-Type': 'image/png' }, body: whitePng() };
    if (request.server === ELEVATION_SERVER) {
      if (request.tile === null) return { status: 404, headers: { 'Content-Type': 'text/plain' }, body: '' };
      return world.terrain.tile(request.tile.key);
    }
    return NO_PLACES;
  };

  /** The outcome and the delay by the rules that hold now: for each aspect the latest rule that matches. */
  const byRules = async (request: LoggedRequest, held: boolean): Promise<{ outcome: Outcome; delayMs: number }> => {
    let outcome: Outcome | undefined;
    let delayMs: number | undefined;
    let headers: Readonly<Record<string, string>> | undefined;
    for (let i = rules.length - 1; i >= 0; i--) {
      const entry = rules[i]!;
      if (entry.left === 0 || !matches(request, entry.rule.selector.filter)) continue;
      const { rule } = entry;
      let used = false;
      // A request that was held is answered "by its other rules" (step 13).
      if (outcome === undefined && rule.outcome !== undefined && !(held && rule.outcome.kind === 'held')) {
        outcome = rule.outcome;
        used = true;
      }
      if (delayMs === undefined && rule.delayMs !== undefined) {
        delayMs = rule.delayMs;
        used = true;
      }
      if (headers === undefined && rule.headers !== undefined) {
        headers = rule.headers;
        used = true;
      }
      // `the next n` lapses once used.
      if (used && entry.left !== null) entry.left--;
    }
    outcome ??= { kind: 'answer', answer: await defaultAnswer(request) };
    if (outcome.kind === 'answer' && headers !== undefined && [200, 304].includes(outcome.answer.status)) {
      outcome = { kind: 'answer', answer: { ...outcome.answer, headers: { ...outcome.answer.headers, ...headers } } };
    }
    return { outcome, delayMs: delayMs ?? 0 };
  };

  /** Decides what happens to a request that has reached the harness (D5.4, steps 1 to 3 of its life). */
  const decide = async (x: Live): Promise<void> => {
    const { request } = x;
    if (!servers.online) {
      x.outcome = { kind: 'network-error' };
      x.dueAt = request.sentAt;
      x.state = 'due';
      return;
    }
    const lookup = world.cache.lookup(x.cache);
    if (lookup.kind === 'hit' || lookup.kind === 'failure') {
      request.fromCache = lookup.kind === 'hit';
      x.outcome = lookup.kind === 'hit' ? { kind: 'answer', answer: lookup.answer } : { kind: 'network-error' };
      x.dueAt = request.sentAt;
      x.state = 'due';
      return;
    }
    if (lookup.kind === 'conditional') request.headers = { ...request.headers, ...lowerCase(lookup.headers) };
    const { outcome, delayMs } = await byRules(request, false);
    x.outcome = outcome;
    x.dueAt = request.sentAt + delayMs;
    x.state = outcome.kind === 'held' ? 'held' : 'due';
  };

  const open = (entry: NetLogEntry): Live | null => {
    const kind = classify(entry.url);
    if (kind === null) return null;
    const request: LoggedRequest = {
      load: world.load,
      order: entry.order,
      ...kind,
      url: entry.url,
      method: entry.method,
      sentAt: entry.sentAt,
      cacheMode: entry.cache,
      pageHeaders: entry.headers,
      headers: null,
      end: null,
      fromCache: false,
    };
    world.requests.add(request);
    return {
      request,
      state: 'route',
      dueAt: entry.sentAt,
      arrival: null,
      outcome: null,
      cache: { url: entry.url, mode: entry.cache, now: entry.sentAt },
    };
  };

  /** The page's own view of the end: an answer, a failure, or a cancellation by the app. */
  const ended = (x: Live, end: NonNullable<NetLogEntry['end']>): void => {
    if (x.request.end === null) {
      const offline = !servers.online && end.kind === 'failure' && x.outcome?.kind === 'network-error';
      x.request.end = end.status === undefined ? { kind: offline ? 'offline' : end.kind, at: end.at } : { ...end };
    }
    if (x.state !== 'done') {
      // The app gave the request up before its outcome came.
      x.state = 'done';
      void x.arrival?.route.abort('aborted').catch(() => {});
    }
  };

  const freeArrival = (url: string): Arrival | null => {
    for (const arrival of arrivals.get(url) ?? []) if (!arrival.taken && !arrival.failed) return arrival;
    return null;
  };

  /** Pairs what can be paired; returns whether a request in progress still waits for its route. */
  const pair = async (): Promise<boolean> => {
    let waiting = false;
    for (const x of current) {
      if (x === null || x.state !== 'route') continue;
      const arrival = freeArrival(x.request.url);
      if (arrival === null) {
        waiting = true;
        continue;
      }
      arrival.taken = true;
      x.arrival = arrival;
      x.request.headers = lowerCase(arrival.request.headers());
      await decide(x);
    }
    return waiting;
  };

  const nextArrival = (limitMs: number): Promise<boolean> =>
    new Promise((resolve) => {
      const timer = setTimeout(() => {
        arrivalSeen = null;
        resolve(false);
      }, limitMs);
      arrivalSeen = () => {
        clearTimeout(timer);
        arrivalSeen = null;
        resolve(true);
      };
    });

  const sync = async (): Promise<void> => {
    if (!world.running) return;
    const deadline = Date.now() + Math.min(ROUTE_LIMIT_MS, Math.max(0, world.timeLeft()));
    for (;;) {
      const from = firstOpen;
      const entries = await world.hook.netLog(from);
      for (const [i, entry] of entries.entries()) {
        const index = from + i;
        if (index >= current.length) current[index] = open(entry);
        const x = current[index] ?? null;
        if (x !== null && entry.end !== null) ended(x, entry.end);
      }
      while (firstOpen < current.length && (current[firstOpen] === null || current[firstOpen]?.request.end))
        firstOpen++;
      if (!(await pair())) return;
      // A request in progress has not arrived yet: it is on its way from the browser.
      const left = deadline - Date.now();
      if (left <= 0 || !(await nextArrival(Math.min(left, TAKE_SLICE_MS)))) {
        if (deadline - Date.now() > 0) continue;
        const missing = current.filter((x): x is Live => x !== null && x.state === 'route').map((x) => x.request.url);
        throw new Error(
          `requests of the page did not reach the harness within ${ROUTE_LIMIT_MS / 1000} s: ${missing.join(', ')}`,
        );
      }
    }
  };

  const fulfil = async (x: Live): Promise<void> => {
    const route = x.arrival?.route;
    const outcome = x.outcome;
    if (!route || !outcome || outcome.kind === 'held')
      throw new Error(`the request ${x.request.url} has no outcome to give`);
    try {
      if (outcome.kind === 'network-error') {
        await route.abort(servers.online ? 'failed' : 'internetdisconnected');
      } else {
        const answer = world.cache.received(x.cache, outcome.answer);
        await route.fulfill({
          status: answer.status,
          headers: { ...answer.headers, 'Access-Control-Allow-Origin': '*' },
          body: answer.body,
        });
      }
    } catch {
      // The browser has given the request up meanwhile; the page's log says how it ended.
    }
  };

  const serve = async (exchange: Exchange, limitMs: number): Promise<void> => {
    const x = exchange as Live;
    const deadline = Date.now() + limitMs;
    x.state = 'done';
    await fulfil(x);
    for (;;) {
      const snap = await world.hook.netSettled(
        x.request.order,
        Math.max(0, Math.min(TAKE_SLICE_MS, deadline - Date.now())),
      );
      const taken = !snap.doing.some((doing) => doing === `request ${x.request.order} has not ended`);
      if (taken && snap.idle) return;
      if (!taken && x.arrival?.failed) {
        // The route was that of an earlier request to the same address, which the app had cancelled while its
        // route was on its way. This request's own route is the next one.
        const again =
          freeArrival(x.request.url) ?? ((await nextArrival(TAKE_SLICE_MS)) ? freeArrival(x.request.url) : null);
        if (again !== null) {
          again.taken = true;
          x.arrival = again;
          await fulfil(x);
        }
      }
      if (Date.now() >= deadline) {
        throw new Error(
          taken
            ? `the app was not idle within the real-time limit after the answer to ${x.request.url}; it was still doing: ${snap.doing.join(', ')}`
            : `the page did not take the answer to ${x.request.url} within the real-time limit`,
        );
      }
    }
  };

  const servers: Servers = {
    online: true,
    addRule(rule) {
      rules.push({ rule, left: rule.selector.next });
    },
    removeRules(selector) {
      const same = JSON.stringify(selector.filter);
      for (let i = rules.length - 1; i >= 0; i--) {
        if (JSON.stringify(rules[i]?.rule.selector.filter) === same) rules.splice(i, 1);
      }
    },
    async release(filter) {
      for (const x of current) {
        if (x === null || x.state !== 'held' || !matches(x.request, filter)) continue;
        const { outcome } = await byRules(x.request, true);
        x.outcome = outcome;
        x.dueAt = world.clock.now();
        x.state = 'due';
      }
    },
    inProgress() {
      return current.filter((x): x is Live => x !== null && x.request.end === null).map((x) => x.request);
    },
    async arrived(route, request) {
      if (classify(request.url()) === null) return false;
      const list = arrivals.get(request.url()) ?? [];
      list.push({ route, request, taken: false, failed: false });
      arrivals.set(request.url(), list);
      arrivalSeen?.();
      return true;
    },
    sync,
    nextDue(now) {
      let found: Live | null = null;
      for (const x of current) {
        if (x === null || x.state !== 'due' || x.dueAt > now) continue;
        if (found === null || x.request.order < found.request.order) found = x;
      }
      return found;
    },
    earliestDue(after, upTo) {
      let found: Instant | null = null;
      for (const x of current) {
        if (x === null || x.state !== 'due' || x.dueAt <= after || x.dueAt > upTo) continue;
        if (found === null || x.dueAt < found) found = x.dueAt;
      }
      return found;
    },
    orderOf: (exchange) => exchange.request.order,
    serve,
    contextMade(context) {
      context.on('requestfailed', (request) => {
        for (const arrival of arrivals.get(request.url()) ?? []) if (arrival.request === request) arrival.failed = true;
        arrivalSeen?.();
      });
    },
    pageGone() {
      // The page's requests end with it: for the log they were cancelled at this instant.
      const at = world.clock.now();
      for (const x of current) {
        if (x === null) continue;
        x.request.end ??= { kind: 'cancellation', at };
        if (x.state !== 'done') void x.arrival?.route.abort('aborted').catch(() => {});
        x.state = 'done';
      }
      current = [];
      firstOpen = 0;
      arrivals.clear();
    },
  };
  return servers;
}

function lowerCase(headers: Readonly<Record<string, string>>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, value] of Object.entries(headers)) out[name.toLowerCase()] = value;
  return out;
}
