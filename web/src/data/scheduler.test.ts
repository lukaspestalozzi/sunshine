import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AppContext } from '../app/context.ts';
import { createFakePlatform, DEFAULT_START, type FakePlatform, type FakePlatformOptions } from '../platform/testing.ts';
import { type Connectivity, createConnectivity } from './connectivity.ts';
import {
  createRequestScheduler,
  LIMITS,
  type Outcome,
  type RequestScheduler,
  retryAfterMs,
  SERVER_HOSTS,
  type Server,
} from './scheduler.ts';

const S0 = DEFAULT_START;

function setup(options: FakePlatformOptions = {}): { p: FakePlatform; s: RequestScheduler; ctx: AppContext } {
  const p = createFakePlatform(options);
  const ctx = { platform: p } as { platform: FakePlatform; connectivity?: Connectivity };
  ctx.connectivity = createConnectivity(ctx as unknown as AppContext);
  const s = createRequestScheduler(ctx as unknown as AppContext);
  return { p, s, ctx: ctx as unknown as AppContext };
}

const urls: Record<Server, (i: number) => string> = {
  map: (i) => `https://tile.opentopomap.org/13/${i}/0.png`,
  elevation: (i) => `https://tiles.mapterhorn.com/14/${i}/0.webp`,
  search: (i) => `https://photon.komoot.io/api/?q=q${i}&lat=46.7&lon=7.9&limit=10`,
};

/** The instants of S, relative to the start, at which the requests to a server were sent. */
const sentAt = (p: FakePlatform, server: Server): number[] =>
  p.net.log.filter((e) => new URL(e.url).host === SERVER_HOSTS[server]).map((e) => e.sentAt - S0);

const since = (p: FakePlatform): number => p.clock.now() - S0;

/** Notes each outcome with the instant at which it arrived. */
function note(outcome: Promise<Outcome>, p: FakePlatform): { value: Outcome | null; at: number | null } {
  const seen: { value: Outcome | null; at: number | null } = { value: null, at: null };
  void outcome.then((o) => {
    seen.value = o;
    seen.at = since(p);
  });
  return seen;
}

// --- NETW-4: requests in progress -----------------------------------------------------------------

for (const server of ['map', 'elevation', 'search'] as const) {
  const limit = LIMITS[server].inProgress;
  test(`at most ${limit} requests to ${SERVER_HOSTS[server]} are in progress; the next is sent when one ends`, async () => {
    const { p, s } = setup();
    const tickets = Array.from({ length: limit + 2 }, (_, i) => s.request({ server, url: urls[server](i) }));
    await p.settle();
    assert.equal(p.net.inProgress().length, limit);
    assert.equal(p.net.requests.length, limit);
    // Photon's window of 1 s holds its second request as well; let that pass first.
    if (server === 'search') await p.run(1000);
    p.net.requests[0]!.answer();
    await p.settle();
    assert.equal(p.net.requests.length, limit + 1);
    assert.equal(p.net.inProgress().length, limit);
    assert.equal((await tickets[0]!.outcome).kind, 'ok');
    assert.equal(p.net.requests.at(-1)!.url, urls[server](limit));
    assert.equal(p.net.requests.at(-1)!.sentAt, p.clock.now(), 'sent at the instant the place became free');
  });
}

// --- NETW-4: the web's windows --------------------------------------------------------------------

const tenSecond: [Server, number][] = [
  ['map', 150],
  ['elevation', 400],
];
for (const [server, max] of tenSecond) {
  test(`${SERVER_HOSTS[server]}: at most ${max} requests start in any 10 s; the rest start at the instant the window lets them`, async () => {
    const { p, s } = setup();
    p.net.on(() => true, {});
    for (let i = 0; i < max + 7; i++) s.request({ server, url: urls[server](i) });
    await p.settle();
    assert.equal(sentAt(p, server).length, max);
    await p.run(9999);
    assert.equal(sentAt(p, server).length, max, 'nothing more before 10 s');
    await p.run(1);
    const at = sentAt(p, server);
    assert.equal(at.length, max + 7);
    assert.deepEqual(at.slice(max), Array(7).fill(10_000));
  });
}

const sixtyMinute: [Server, number, number][] = [
  ['map', 3000, 150],
  ['elevation', 2000, 400],
];
for (const [server, max, per10s] of sixtyMinute) {
  test(`${SERVER_HOSTS[server]}: at most ${max} requests start in any 60 min, counted from the page load`, async () => {
    const { p, s } = setup();
    p.net.on(() => true, {});
    let i = 0;
    for (let batch = 0; batch < max / per10s; batch++) {
      for (let k = 0; k < per10s; k++) s.request({ server, url: urls[server](i++) });
      await p.run(10_000);
    }
    assert.equal(sentAt(p, server).length, max);
    s.request({ server, url: urls[server](i++) });
    await p.settle();
    assert.equal(sentAt(p, server).length, max, 'held by the 60 min window');
    // The first started at 0: the window lets the next one go at 60 min exactly.
    await p.run(3_600_000 - since(p) - 1);
    assert.equal(sentAt(p, server).length, max);
    await p.run(1);
    assert.deepEqual(sentAt(p, server).slice(max), [3_600_000]);
  });
}

test('photon.komoot.io: 1 request in any second; the second is sent exactly 1 s after the first', async () => {
  const { p, s } = setup();
  p.net.on(() => true, {});
  s.request({ server: 'search', url: urls.search(0) });
  await p.run(100);
  s.request({ server: 'search', url: urls.search(1) });
  await p.run(899);
  assert.deepEqual(sentAt(p, 'search'), [0]);
  await p.run(1);
  assert.deepEqual(sentAt(p, 'search'), [0, 1000]);
});

test('photon.komoot.io: at most 120 requests start in any 60 min (10 in 10 s follows from 1 in a second)', async () => {
  const { p, s } = setup();
  p.net.on(() => true, {});
  for (let i = 0; i < 121; i++) s.request({ server: 'search', url: urls.search(i) });
  await p.run(200_000);
  const at = sentAt(p, 'search');
  assert.equal(at.length, 120);
  assert.deepEqual(
    at,
    Array.from({ length: 120 }, (_, i) => i * 1000),
  );
  for (let w = 0; w + 10 < at.length; w++) assert.ok(at[w + 10]! - at[w]! >= 10_000, 'at most 10 in any 10 s');
  await p.run(3_600_000 - since(p));
  assert.equal(sentAt(p, 'search').at(-1), 3_600_000);
});

test('requests that fail while offline start at once, fail at once and count for the windows (5.4)', async () => {
  const { p, s } = setup({ env: { online: false } });
  p.net.on(() => true, { fail: true });
  const first = s.request({ server: 'map', url: urls.map(0) });
  for (let i = 1; i < 151; i++) s.request({ server: 'map', url: urls.map(i) });
  await p.settle();
  assert.deepEqual(await first.outcome, { kind: 'failed', why: 'offline' });
  assert.equal(sentAt(p, 'map').length, 150);
  await p.run(10_000);
  assert.equal(sentAt(p, 'map').length, 151);
});

test('a request answered by the browser cache counts like any other: every start counts', async () => {
  // The scheduler cannot tell a cache's answer from a server's; every request it hands to the network counts.
  const { p, s } = setup();
  p.net.on(() => true, { headers: { 'Cache-Control': 'max-age=86400' } });
  for (let i = 0; i < 151; i++) s.request({ server: 'map', url: urls.map(0) });
  await p.settle();
  assert.equal(sentAt(p, 'map').length, 150);
});

test('the windows of one server hold none of another', async () => {
  const { p, s } = setup();
  p.net.on(() => true, {});
  for (let i = 0; i < 151; i++) s.request({ server: 'map', url: urls.map(i) });
  s.request({ server: 'elevation', url: urls.elevation(0) });
  s.request({ server: 'search', url: urls.search(0) });
  await p.settle();
  assert.equal(sentAt(p, 'map').length, 150);
  assert.deepEqual(sentAt(p, 'elevation'), [0]);
  assert.deepEqual(sentAt(p, 'search'), [0]);
});

test('a waiting request that is no longer needed when it could start is dropped unsent and counts for nothing', async () => {
  const { p, s } = setup();
  p.net.on(() => true, {});
  for (let i = 0; i < 150; i++) s.request({ server: 'map', url: urls.map(i) });
  let wanted = true;
  const t = s.request({ server: 'map', url: urls.map(999), needed: () => wanted });
  const kept = s.request({ server: 'map', url: urls.map(1000) });
  await p.run(5000);
  wanted = false;
  await p.run(5000);
  assert.deepEqual(await t.outcome, { kind: 'dropped' });
  assert.equal((await kept.outcome).kind, 'ok');
  assert.ok(!p.net.log.some((e) => e.url === urls.map(999)));
  assert.equal(sentAt(p, 'map').length, 151);
});

test('needed is asked when the request could start; false drops it at once', async () => {
  const { p, s } = setup();
  let asked = 0;
  const t = s.request({
    server: 'map',
    url: urls.map(0),
    needed: () => {
      asked++;
      return false;
    },
  });
  assert.deepEqual(await t.outcome, { kind: 'dropped' });
  assert.equal(asked, 1);
  await p.settle();
  assert.equal(p.net.log.length, 0);
});

test('of the waiting requests, a higher priority goes first, then the older', async () => {
  const { p, s } = setup();
  for (let i = 0; i < 5; i++) s.request({ server: 'elevation', url: urls.elevation(i) });
  s.request({ server: 'elevation', url: urls.elevation(10), priority: 1 });
  s.request({ server: 'elevation', url: urls.elevation(11), priority: 3 });
  s.request({ server: 'elevation', url: urls.elevation(12), priority: 1 });
  await p.settle();
  for (let k = 0; k < 3; k++) {
    p.net.inProgress()[0]!.answer();
    await p.settle();
  }
  assert.deepEqual(
    p.net.requests.slice(5).map((r) => r.url),
    [urls.elevation(11), urls.elevation(10), urls.elevation(12)],
  );
});

// --- cancel ---------------------------------------------------------------------------------------

test('cancelling a waiting request drops it unsent', async () => {
  const { p, s } = setup();
  for (let i = 0; i < 5; i++) s.request({ server: 'elevation', url: urls.elevation(i) });
  const t = s.request({ server: 'elevation', url: urls.elevation(5) });
  t.cancel();
  assert.deepEqual(await t.outcome, { kind: 'dropped' });
  p.net.requests[0]!.answer();
  await p.settle();
  assert.equal(p.net.requests.length, 5);
});

test('cancelling a request in progress ends it as a cancellation and gives its place to the next at that instant', async () => {
  const { p, s } = setup();
  const tickets = Array.from({ length: 6 }, (_, i) => s.request({ server: 'elevation', url: urls.elevation(i) }));
  await p.run(3000);
  tickets[2]!.cancel();
  assert.deepEqual(await tickets[2]!.outcome, { kind: 'dropped' });
  await p.settle();
  assert.equal(p.net.requests[2]!.state, 'cancelled');
  assert.deepEqual(p.net.log[2]!.end, { kind: 'cancellation', at: S0 + 3000 });
  assert.equal(p.net.requests.length, 6);
  assert.equal(p.net.requests[5]!.sentAt, S0 + 3000);
  assert.equal(p.net.inProgress().length, 5);
  tickets[2]!.cancel();
  tickets[5]!.cancel();
  await p.settle();
  assert.equal(p.busy.count(), 0);
});

test('cancelling an ended request does nothing', async () => {
  const { p, s } = setup();
  p.net.on(() => true, {});
  const t = s.request({ server: 'map', url: urls.map(0) });
  assert.equal((await t.outcome).kind, 'ok');
  t.cancel();
  await p.settle();
  assert.equal((await t.outcome).kind, 'ok');
});

// --- NETW-6: answers ------------------------------------------------------------------------------

test('a 2xx answer is ok, with its bytes and its headers', async () => {
  const { s, p } = setup();
  p.net.on(() => true, { status: 200, text: 'abc', headers: { 'Content-Type': 'image/png' } });
  const o = await s.request({ server: 'map', url: urls.map(0) }).outcome;
  assert.equal(o.kind, 'ok');
  if (o.kind !== 'ok') return;
  assert.deepEqual([...o.bytes], [97, 98, 99]);
  assert.equal(o.header('content-type'), 'image/png');
  assert.equal(o.header('etag'), null);
});

test('for a tile only a 404 is not published; for Photon a 404 is a failure', async () => {
  const { s, p } = setup();
  p.net.on(() => true, { status: 404 });
  assert.deepEqual(await s.request({ server: 'map', url: urls.map(0) }).outcome, { kind: 'not-published' });
  assert.deepEqual(await s.request({ server: 'elevation', url: urls.elevation(0) }).outcome, { kind: 'not-published' });
  assert.deepEqual(await s.request({ server: 'search', url: urls.search(0) }).outcome, {
    kind: 'failed',
    why: 'status',
    status: 404,
  });
});

for (const status of [301, 304, 400, 401, 403, 410, 500, 502, 503, 504]) {
  test(`HTTP ${status} is a failure for every server, never "not published"`, async () => {
    const { s, p } = setup();
    p.net.on(() => true, { status });
    for (const server of ['map', 'elevation', 'search'] as const) {
      assert.deepEqual(await s.request({ server, url: urls[server](0) }).outcome, {
        kind: 'failed',
        why: 'status',
        status,
      });
    }
    assert.equal(s.pausedUntil('elevation'), null);
  });
}

test('a network error is a failure; while the browser reports offline it is an offline failure', async () => {
  const { s, p } = setup();
  p.net.on(() => true, { fail: true });
  assert.deepEqual(await s.request({ server: 'elevation', url: urls.elevation(0) }).outcome, {
    kind: 'failed',
    why: 'network',
  });
  p.env.set({ online: false });
  assert.deepEqual(await s.request({ server: 'elevation', url: urls.elevation(1) }).outcome, {
    kind: 'failed',
    why: 'offline',
  });
});

// --- NETW-6: timeouts -----------------------------------------------------------------------------

const silence: [Server, number][] = [
  ['map', 10_000],
  ['elevation', 20_000],
];
for (const [server, ms] of silence) {
  test(`${SERVER_HOSTS[server]}: a request fails when nothing has arrived for ${ms / 1000} s`, async () => {
    const { p, s } = setup();
    const seen = note(s.request({ server, url: urls[server](0) }).outcome, p);
    await p.run(ms - 1);
    assert.equal(seen.value, null);
    await p.run(1);
    assert.deepEqual(seen.value, { kind: 'failed', why: 'timeout' });
    assert.equal(seen.at, ms);
    assert.deepEqual(p.net.log[0]!.end, { kind: 'cancellation', at: S0 + ms });
    assert.equal(p.busy.count(), 0);
  });

  test(`${SERVER_HOSTS[server]}: each part that arrives starts the ${ms / 1000} s again`, async () => {
    const { p, s } = setup();
    const seen = note(s.request({ server, url: urls[server](0) }).outcome, p);
    await p.run(ms - 1000);
    p.net.requests[0]!.progress();
    await p.run(ms - 1);
    assert.equal(seen.value, null);
    await p.run(1);
    assert.deepEqual(seen.value, { kind: 'failed', why: 'timeout' });
    assert.equal(seen.at, 2 * ms - 1000);
  });

  test(`${SERVER_HOSTS[server]}: an answer at the instant of the timeout arrives first (D9 gap 13)`, async () => {
    const { p, s } = setup();
    p.net.on(() => true, { afterMs: ms });
    const seen = note(s.request({ server, url: urls[server](0) }).outcome, p);
    await p.run(ms);
    assert.equal(seen.value?.kind, 'ok');
    assert.equal(seen.at, ms);
    assert.equal(p.net.requests[0]!.state, 'answered');
  });

  test(`${SERVER_HOSTS[server]}: an answer after ${(ms - 1000) / 1000} s is ok, and no timeout fires later`, async () => {
    const { p, s } = setup();
    p.net.on(() => true, { afterMs: ms - 1000 });
    const seen = note(s.request({ server, url: urls[server](0) }).outcome, p);
    await p.run(3 * ms);
    assert.equal(seen.value?.kind, 'ok');
    assert.equal(seen.at, ms - 1000);
    assert.equal(p.clock.waiting().length, 0);
  });
}

test('photon.komoot.io: a search fails when its answer is not complete within 10 s, also while parts arrive', async () => {
  const { p, s } = setup();
  const seen = note(s.request({ server: 'search', url: urls.search(0) }).outcome, p);
  for (let k = 0; k < 9; k++) {
    await p.run(1000);
    p.net.requests[0]!.progress();
  }
  await p.run(999);
  assert.equal(seen.value, null);
  await p.run(1);
  assert.deepEqual(seen.value, { kind: 'failed', why: 'timeout' });
  assert.equal(seen.at, 10_000);
});

test('photon.komoot.io: an answer at 10 s exactly arrives before the timeout; one at 9 s is ok', async () => {
  const { p, s } = setup();
  p.net.on(urls.search(0), { afterMs: 10_000 });
  p.net.on(urls.search(1), { afterMs: 9_000 });
  const a = note(s.request({ server: 'search', url: urls.search(0) }).outcome, p);
  await p.run(10_000);
  assert.equal(a.value?.kind, 'ok');
  const b = note(s.request({ server: 'search', url: urls.search(1) }).outcome, p);
  await p.run(20_000);
  assert.equal(b.value?.kind, 'ok');
  assert.equal(b.at, 19_000);
});

test('a timed-out request frees its place for the next request at that instant', async () => {
  const { p, s } = setup();
  for (let i = 0; i < 6; i++) s.request({ server: 'elevation', url: urls.elevation(i) });
  await p.run(20_000);
  assert.equal(p.net.requests.length, 6);
  assert.equal(p.net.requests[5]!.sentAt, S0 + 20_000);
});

// --- NETW-9: pauses -------------------------------------------------------------------------------

test('a 429 fails its request and pauses its server for 5 s; the others go on; a waiting request goes at the end', async () => {
  const { p, s } = setup();
  p.net.on(() => true, {});
  p.net.on(urls.elevation(0), { status: 429 });
  const first = await s.request({ server: 'elevation', url: urls.elevation(0) }).outcome;
  assert.deepEqual(first, { kind: 'failed', why: 'status', status: 429 });
  assert.equal(s.pausedUntil('elevation'), S0 + 5000);
  assert.equal(s.pausedUntil('map'), null);
  await p.run(1000);
  const waiting = note(s.request({ server: 'elevation', url: urls.elevation(1) }).outcome, p);
  const map = note(s.request({ server: 'map', url: urls.map(1) }).outcome, p);
  await p.settle();
  assert.equal(map.value?.kind, 'ok');
  await p.run(3999);
  assert.equal(waiting.value, null, 'it has not failed: it waits');
  assert.deepEqual(sentAt(p, 'elevation'), [0]);
  await p.run(1);
  assert.deepEqual(sentAt(p, 'elevation'), [0, 5000], 'the request that got the 429 is not sent again');
  assert.equal((waiting.value as Outcome | null)?.kind, 'ok');
  assert.equal(s.pausedUntil('elevation'), null);
});

test('a request no longer needed when the pause ends is dropped unsent', async () => {
  const { p, s } = setup();
  p.net.on(urls.elevation(0), { status: 429 });
  await s.request({ server: 'elevation', url: urls.elevation(0) }).outcome;
  let wanted = true;
  const t = s.request({ server: 'elevation', url: urls.elevation(1), needed: () => wanted });
  await p.run(2000);
  wanted = false;
  await p.run(3000);
  assert.deepEqual(await t.outcome, { kind: 'dropped' });
  assert.deepEqual(sentAt(p, 'elevation'), [0]);
});

test('a 503 without a Retry-After that the page can read starts no pause', async () => {
  const { p, s } = setup();
  p.net.on(() => true, {});
  p.net.on(urls.elevation(0), { status: 503 });
  await s.request({ server: 'elevation', url: urls.elevation(0) }).outcome;
  assert.equal(s.pausedUntil('elevation'), null);
  assert.equal((await s.request({ server: 'elevation', url: urls.elevation(1) }).outcome).kind, 'ok');
  assert.deepEqual(sentAt(p, 'elevation'), [0, 0]);
});

test('a Retry-After that the page can read sets the pause of a 429 and of a 503 (seconds or a date)', async () => {
  const { p, s } = setup();
  p.net.on(urls.map(0), { status: 503, headers: { 'Retry-After': '30' } });
  p.net.on(urls.elevation(0), { status: 429, headers: { 'Retry-After': '12' } });
  p.net.on(urls.search(0), { status: 429, headers: { 'Retry-After': new Date(S0 + 7000).toUTCString() } });
  await s.request({ server: 'map', url: urls.map(0) }).outcome;
  await s.request({ server: 'elevation', url: urls.elevation(0) }).outcome;
  await s.request({ server: 'search', url: urls.search(0) }).outcome;
  assert.equal(s.pausedUntil('map'), S0 + 30_000);
  assert.equal(s.pausedUntil('elevation'), S0 + 12_000);
  assert.equal(s.pausedUntil('search'), S0 + 7000);
  p.net.on(() => true, {});
  s.request({ server: 'map', url: urls.map(1) });
  await p.run(29_999);
  assert.deepEqual(sentAt(p, 'map'), [0]);
  await p.run(1);
  assert.deepEqual(sentAt(p, 'map'), [0, 30_000]);
});

test('a Retry-After that the browser hides counts as absent: a 429 pauses for 5 s', async () => {
  // In the browser a cross-origin answer gives null for a header that the server does not expose.
  const { p, s } = setup();
  p.net.on(() => true, { status: 429 });
  await s.request({ server: 'elevation', url: urls.elevation(0) }).outcome;
  assert.equal(s.pausedUntil('elevation'), S0 + 5000);
  await p.run(5000);
  assert.equal(s.pausedUntil('elevation'), null);
});

test('retryAfterMs reads seconds and HTTP dates; anything else is absent', () => {
  assert.equal(retryAfterMs(null, 0), null);
  assert.equal(retryAfterMs('30', 0), 30_000);
  assert.equal(retryAfterMs(' 0 ', 0), 0);
  assert.equal(retryAfterMs('soon', 0), null);
  assert.equal(retryAfterMs('-5', 0), null);
  assert.equal(retryAfterMs('Sun, 21 Dec 2025 11:00:30 GMT', S0), 30_000);
  assert.equal(retryAfterMs('Sun, 21 Dec 2025 10:00:00 GMT', S0), 0);
});

// --- STATE-2: slowed ------------------------------------------------------------------------------

test('slowed shows once a window has held a needed request for 2 s, and goes when it is sent', async () => {
  const { p, s } = setup();
  p.net.on(() => true, {});
  for (let i = 0; i < 151; i++) s.request({ server: 'map', url: urls.map(i) });
  await p.settle();
  assert.equal(s.slowed.value, false);
  await p.run(1999);
  assert.equal(s.slowed.value, false);
  await p.run(1);
  assert.equal(s.slowed.value, true);
  await p.run(7999);
  assert.equal(s.slowed.value, true);
  await p.run(1);
  assert.equal(s.slowed.value, false);
  assert.equal(p.clock.waiting().length, 0);
});

test('slowed does not show for a request held by the limit in progress or by a pause', async () => {
  const { p, s } = setup();
  for (let i = 0; i < 30; i++) s.request({ server: 'map', url: urls.map(i) });
  p.net.on(urls.elevation(0), { status: 429 });
  await s.request({ server: 'elevation', url: urls.elevation(0) }).outcome;
  s.request({ server: 'elevation', url: urls.elevation(1) });
  await p.run(4000);
  assert.equal(s.slowed.value, false);
});

test('slowed does not show for a held request that is no longer needed; that request is dropped', async () => {
  const { p, s } = setup();
  p.net.on(() => true, {});
  for (let i = 0; i < 150; i++) s.request({ server: 'map', url: urls.map(i) });
  let wanted = true;
  const t = s.request({ server: 'map', url: urls.map(999), needed: () => wanted });
  await p.run(1000);
  wanted = false;
  await p.run(1000);
  assert.equal(s.slowed.value, false);
  assert.deepEqual(await t.outcome, { kind: 'dropped' });
});

test('slowed goes when the last held request is cancelled', async () => {
  const { p, s } = setup();
  p.net.on(() => true, {});
  for (let i = 0; i < 150; i++) s.request({ server: 'map', url: urls.map(i) });
  const t = s.request({ server: 'map', url: urls.map(999) });
  await p.run(2000);
  assert.equal(s.slowed.value, true);
  t.cancel();
  await p.settle();
  assert.equal(s.slowed.value, false);
});

test('slowed stays while a window releases some requests and holds the rest without a break', async () => {
  const { p, s } = setup();
  p.net.on(() => true, {});
  // 150 start now; 300 more wait from 1 s: 150 start at 10 s, when the first leave the window, the rest at 20 s.
  for (let i = 0; i < 150; i++) s.request({ server: 'map', url: urls.map(i) });
  await p.run(1000);
  for (let i = 150; i < 450; i++) s.request({ server: 'map', url: urls.map(i) });
  await p.run(3000);
  assert.equal(s.slowed.value, true);
  await p.run(6000);
  // At 10 s: 150 more start, 150 still wait.
  assert.equal(sentAt(p, 'map').length, 300);
  assert.equal(s.slowed.value, true);
  await p.run(10_000);
  assert.equal(sentAt(p, 'map').length, 450);
  assert.equal(s.slowed.value, false);
});
