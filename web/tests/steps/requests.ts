// The request checks (openspec/STEPS.md 6.13): counts, addresses, instants, headers, preflights,
// concurrency, windows, coordinates, the origin's own files and query parameters, all read from the
// request log of the whole scenario across launches (4.2, `tests/harness/requests.ts`). A check reads
// the log as it stands when the app is idle after the step before; it never waits. Package 05.
//
// What the log holds: every request that the app sent to the three servers, with the instant of S
// at which it was sent; a request that the harness's HTTP cache answered reached no server and is
// not in it (4.2). The headers of a request are those that its route saw, with lower-case names, and
// those that the cache added to a conditional request.

import type { Instant } from '../../src/core/types.ts';
import { iso } from '../harness/idle.ts';
import {
  alternatives,
  arg,
  args,
  count,
  countHolds,
  duration,
  type InstantSpec,
  instant,
  key,
  optionals,
  position,
  request,
  requestKind,
  server,
  tolerance,
  wallInstant,
  whole,
} from '../harness/params.ts';
import { defineStep } from '../harness/registry.ts';
import {
  addressForm,
  carried,
  coordinatesIn,
  countKind,
  growingGaps,
  headerSpec,
  type LoggedRequest,
  maxInProgress,
  maxInWindow,
  preflightReason,
  queryDifferences,
  refText,
  requestText,
} from '../harness/requests.ts';
import type { World } from '../harness/world.ts';

/** An `{instant}` as an instant of S: elapsed time from the scenario's start (5.1), a date and time of the
 *  app's zone (3.2), or a duration after a request that must have been sent. */
function instantOf(world: World, spec: InstantSpec): Instant {
  if (spec.kind === 'elapsed') return world.clock.startOfScenario() + spec.ms;
  if (spec.kind === 'datetime')
    return wallInstant(spec.at.date, spec.at.time, world.device.appZone ?? world.device.zone);
  return world.requests.get(spec.request).sentAt + spec.ms;
}

/** An instant for messages: elapsed seconds and ISO 8601. */
function when(world: World, t: Instant): string {
  return `${(t - world.clock.startOfScenario()) / 1000} s (${iso(t)})`;
}

const toServer = (raw: string) => ({ kind: 'server', server: server(raw) }) as const;

/** The first few addresses of a list, for messages. */
function some(requests: readonly LoggedRequest[]): string {
  const shown = requests.slice(0, 5).map((r) => r.url);
  return requests.length > 5 ? `${shown.join(', ')} and ${requests.length - 5} more` : shown.join(', ');
}

// 163: {count} {request-kind} has/have been sent( between {instant} and {instant})
// `different ... tiles` counts the distinct tile keys among such requests.
defineStep(163, async (world, call) => {
  const expected = count(arg(call, 'count'));
  const kind = requestKind(arg(call, 'request-kind'));
  let range: { from: Instant; to: Instant } | null = null;
  if (optionals(call)[0] === true) {
    const [a, b] = args(call, 'instant').map((raw) => instantOf(world, instant(raw)));
    range = { from: a as Instant, to: b as Instant };
    if (range.to < range.from) throw new Error(`the range ends at ${when(world, range.to)}, before it starts`);
  }
  const found = countKind(world.requests.all(), kind, range);
  if (!countHolds(expected, found)) {
    const where = range === null ? '' : ` between ${when(world, range.from)} and ${when(world, range.to)}`;
    throw new Error(
      `${found} ${arg(call, 'request-kind')} ${found === 1 ? 'has' : 'have'} been sent${where}, not ${arg(call, 'count')}`,
    );
  }
});

// 164: a request to {text} has been sent
defineStep(164, async (world, call) => {
  const url = world.written(arg(call, 'text'));
  if (!world.requests.all().some((r) => r.url === url)) {
    throw new Error(`no request to ${url} has been sent; ${world.requests.all().length} requests were`);
  }
});

// 165: every request to {server} has an address of the form {text}
// `<name>` stands for one or more characters other than `/`, `?`, `&` and `=`; the rest is literal; the whole
// address must match. A server that got no request passes (there is no request whose form is wrong).
defineStep(165, async (world, call) => {
  const form = world.written(arg(call, 'text'));
  const pattern = addressForm(form);
  const wrong = world.requests.matching(toServer(arg(call, 'server'))).filter((r) => !pattern.test(r.url));
  if (wrong.length > 0) throw new Error(`${wrong.length} requests have another form than ${form}: ${some(wrong)}`);
});

// 166: {request} was {text}
defineStep(166, async (world, call) => {
  const ref = request(arg(call, 'request'));
  const url = world.written(arg(call, 'text'));
  const found = world.requests.get(ref);
  if (found.url !== url) throw new Error(`${refText(ref)} was ${found.url}, not ${url}`);
});

// 167: {request} was sent at {instant}( {tolerance})
// The tolerance is in `ms`, `s` or `min`; without one the instant is exact.
defineStep(167, async (world, call) => {
  const ref = request(arg(call, 'request'));
  const found = world.requests.get(ref);
  const expected = instantOf(world, instant(arg(call, 'instant')));
  let within = 0;
  if (optionals(call)[0] === true) {
    const t = tolerance(arg(call, 'tolerance'));
    const unit = { ms: 1, s: 1000, min: 60_000 }[t.unit as 'ms' | 's' | 'min'];
    if (unit === undefined) throw new Error(`${arg(call, 'tolerance')} is no tolerance of an instant (ms, s or min)`);
    within = t.value * unit;
  }
  if (Math.abs(found.sentAt - expected) > within + 1e-9) {
    throw new Error(`${refText(ref)} was sent at ${when(world, found.sentAt)}, not at ${when(world, expected)}`);
  }
});

// 168: {request} was sent at least {duration} after {request}
defineStep(168, async (world, call) => {
  const [laterRaw, earlierRaw] = args(call, 'request');
  const later = request(laterRaw as string);
  const earlier = request(earlierRaw as string);
  const gap = world.requests.get(later).sentAt - world.requests.get(earlier).sentAt;
  const least = duration(arg(call, 'duration'));
  if (gap < least) {
    throw new Error(
      `${refText(later)} was sent ${gap / 1000} s after ${refText(earlier)}, less than ${least / 1000} s`,
    );
  }
});

// 169: the requests for the map tile {key} were sent at least {duration} apart, each gap longer than the one
// before
// With fewer than two such requests there is no gap, and the step fails.
defineStep(169, async (world, call) => {
  const tile = key(arg(call, 'key'));
  const found = world.requests.matching({ kind: 'tile', tiles: 'map', key: tile });
  const wrong = growingGaps(found, duration(arg(call, 'duration')));
  if (wrong !== null) throw new Error(`the requests for the map tile ${arg(call, 'key')}: ${wrong}`);
});

/** The requests of a server whose headers the harness saw. A request that the browser gave up before it
 *  reached the routes has no known headers and is left out of steps 170 and 171. */
function withHeaders(world: World, raw: string): LoggedRequest[] {
  return world.requests.matching(toServer(raw)).filter((r) => r.headers !== null);
}

// 170: every/no request to {server} carried the header {text}
// `Name: value` (that value exactly, the name in any letter case) or `Name` (any value). With `every`, a
// server that got no request passes.
defineStep(170, async (world, call) => {
  const every = alternatives(call)[0] === 'every';
  const written = world.written(arg(call, 'text'));
  const spec = headerSpec(written);
  const found = withHeaders(world, arg(call, 'server'));
  const wrong = found.filter((r) => carried(r, spec) !== every);
  if (wrong.length > 0) {
    const shown = wrong
      .slice(0, 3)
      .map((r) => `${r.url} (${spec.name}: ${r.headers?.[spec.name] ?? 'none'})`)
      .join(', ');
    throw new Error(
      `${wrong.length} of ${found.length} requests to ${arg(call, 'server')} ${every ? 'did not carry' : 'carried'} the header ${written}: ${shown}`,
    );
  }
});

// 171: every request to {server} carried a header {text} that starts with {text}
defineStep(171, async (world, call) => {
  const [nameRaw, prefixRaw] = args(call, 'text');
  const name = world
    .written(nameRaw as string)
    .trim()
    .toLowerCase();
  const prefix = world.written(prefixRaw as string);
  const found = withHeaders(world, arg(call, 'server'));
  const wrong = found.filter((r) => {
    const value = r.headers?.[name];
    return value === undefined || !value.startsWith(prefix);
  });
  if (wrong.length > 0) {
    const shown = wrong
      .slice(0, 3)
      .map((r) => `${r.url} (${name}: ${r.headers?.[name] ?? 'none'})`)
      .join(', ');
    throw new Error(
      `${wrong.length} of ${found.length} requests to ${arg(call, 'server')} carried no header ${name} that starts with ${prefix}: ${shown}`,
    );
  }
});

// 172: {request} carried the/no header {text}
// As step 170, for one request; a request whose headers the harness never saw fails the step.
defineStep(172, async (world, call) => {
  const ref = request(arg(call, 'request'));
  const not = alternatives(call)[0] === 'no';
  const written = world.written(arg(call, 'text'));
  const spec = headerSpec(written);
  const found = world.requests.get(ref);
  const has = carried(found, spec);
  if (has === null) throw new Error(`${refText(ref)} ended before it reached the harness: its headers are not known`);
  if (has === not) {
    const actual = found.headers?.[spec.name];
    throw new Error(
      `${refText(ref)} carried ${actual === undefined ? `no header ${spec.name}` : `the header ${spec.name}: ${actual}`}; the step wants ${not ? 'no' : 'the'} header ${written}`,
    );
  }
});

// 173: no request to {server} needed a CORS preflight
// Chromium's preflights never reach a route (Playwright answers them itself), so the request itself is
// checked (6.13): its method, and the headers that the page set, by the page's own log and as the route saw
// them beside those that a browser sets by itself, are those of a simple request. A preflight that does reach
// a route (another engine) fails the step too.
defineStep(173, async (world, call) => {
  const target = server(arg(call, 'server'));
  const preflights = world.requests.preflights().filter((p) => p.server === target);
  if (preflights.length > 0) throw new Error(`a CORS preflight reached ${target}: OPTIONS ${preflights[0]?.url}`);
  for (const r of world.requests.matching({ kind: 'server', server: target })) {
    const reason = preflightReason(r);
    if (reason !== null) throw new Error(`the request ${r.url} needed a CORS preflight: ${reason}`);
  }
});

// 174: at most {n} requests to {server} were in progress at the same time
// In progress from the sending to the end (5.4); at one instant the ends and sendings keep their order (see
// `maxInProgress` in requests.ts).
defineStep(174, async (world, call) => {
  const most = whole(arg(call, 'n'));
  const found = maxInProgress(world.requests.matching(toServer(arg(call, 'server'))));
  if (found.most > most) {
    throw new Error(
      `${found.most} requests to ${arg(call, 'server')} were in progress at ${when(world, found.at as Instant)}, more than ${most}`,
    );
  }
});

// 175: at most {n} requests to {server} were sent in any {duration} window
// Per page load (NETW-4 on the web); a window is [t, t + duration): a request sent exactly one duration after
// another falls into the next window.
defineStep(175, async (world, call) => {
  const most = whole(arg(call, 'n'));
  const found = maxInWindow(world.requests.matching(toServer(arg(call, 'server'))), duration(arg(call, 'duration')));
  if (found.most > most) {
    throw new Error(
      `${found.most} requests to ${arg(call, 'server')} were sent in the ${arg(call, 'duration')} from ${when(world, found.from as Instant)} (page load ${found.load}), more than ${most}`,
    );
  }
});

// 176: no request contained the coordinates of {position}
// Searched: the address of every request to the three servers, as sent and percent-decoded, its headers, and
// the address of every request to the website's origin (GET only: no request has a body). A latitude or
// longitude counts when a number writes it with 2 or more decimals, rounded or cut off, whatever its sign.
defineStep(176, async (world, call) => {
  const at = position(arg(call, 'position'));
  const texts = [
    ...world.requests.all().map((r) => ({ url: r.url, text: requestText(r) })),
    ...world.originRequests.map((r) => ({ url: r.url, text: requestText({ url: r.url, headers: null }) })),
  ];
  for (const { url, text } of texts) {
    const found = coordinatesIn(text, at);
    if (found !== null)
      throw new Error(`the request ${url} contains ${found}, a coordinate of ${arg(call, 'position')}`);
  }
});

// 243: every request to the website's origin was for one of its built files
// Each request that the page sent to its own origin (the harness's own `/__harness/` pages left out) was a GET
// without a query that a file of the build answered.
defineStep(243, async (world) => {
  for (const r of world.originRequests) {
    if (r.method !== 'GET') throw new Error(`the page sent ${r.method} ${r.url} to its origin`);
    if (new URL(r.url).search !== '') throw new Error(`the page sent data to its origin: ${r.url}`);
    if (r.file === null)
      throw new Error(`the page asked its origin for ${r.url}, which is no file of the build (HTTP ${r.status})`);
  }
});

// 262: {request} had the query parameters:
// Columns `name` and `value`. Values are decoded as a server reads a query (`+` is a space); a value written
// as a number is compared as a number.
defineStep(262, async (world, call) => {
  const ref = request(arg(call, 'request'));
  if (call.table === null) throw new Error('step 262 needs its table of query parameters');
  const [header, ...rows] = call.table;
  const names = (header ?? []).map((c) => c.trim());
  const ni = names.indexOf('name');
  const vi = names.indexOf('value');
  if (ni < 0 || vi < 0 || names.length !== 2) throw new Error('the table of step 262 has the columns name and value');
  const expected = rows.map((row) => ({ name: (row[ni] ?? '').trim(), value: (row[vi] ?? '').trim() }));
  const found = world.requests.get(ref);
  const wrong = queryDifferences(found.url, expected);
  if (wrong.length > 0) throw new Error(`${refText(ref)} (${found.url}): ${wrong.join('; ')}`);
});
