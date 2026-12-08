// STEPS.md "Steps: requests". A request is one the page started, as the browser reports it, also
// when the browser's cache answers it (WEB-22); preflights and requests in progress are read where
// they reach the simulated servers. Times are on the simulated clock from the last clear.
// Trust-critical (PROJ-3).

import { Step } from '../support/fixtures';
import { check, fail } from '../support/helpers';
import { DEM_HOST, NET3_HOSTS } from '../support/network';
import type { PageRequest, World } from '../support/world';

function appRequests(world: World): PageRequest[] {
  return world.requests.filter((r) => r.fromApp);
}
function sent(world: World, url: string): PageRequest[] {
  return appRequests(world).filter((r) => r.url === url);
}
function toHost(world: World, host: string): PageRequest[] {
  return appRequests(world).filter((r) => r.host === host);
}
const demKey = (url: string) => /^https:\/\/tiles\.mapterhorn\.com\/(\d+\/\d+\/\d+)\.webp$/.exec(url)?.[1] ?? null;
function demRequests(world: World): { key: string; zoom: number; r: PageRequest }[] {
  return toHost(world, DEM_HOST)
    .map((r) => ({ key: demKey(r.url), r }))
    .filter((x): x is { key: string; r: PageRequest } => x.key !== null)
    .map((x) => ({ ...x, zoom: Number(x.key.split('/')[0]) }));
}

Step('the recorded requests are cleared', async ({ world }) => {
  await world.clearRecords();
});

Step('the request {string} was sent', async ({ world }, url: string) => {
  await world.tick();
  check(sent(world, url).length > 0, `the request ${url} was not sent`);
});

Step('the request {string} was not sent', async ({ world }, url: string) => {
  await world.tick();
  check(sent(world, url).length === 0, `the request ${url} was sent ${sent(world, url).length} times`);
});

Step('the request {string} was sent {int} times', async ({ world }, url: string, n: number) => {
  await world.tick();
  const k = sent(world, url).length;
  check(k === n, `the request ${url} was sent ${k} times, not ${n}`);
});

Step('the request {string} was cancelled', async ({ world }, url: string) => {
  await world.tick();
  const page = sent(world, url);
  check(page.length > 0, `the request ${url} was not sent`);
  const byPage = page.some((r) => r.failed !== null && /ABORTED/i.test(r.failed));
  const byServer = world.net.records.some((r) => r.url === url && r.cancelled && !r.preflight);
  check(byPage || byServer, `the request ${url} was not cancelled before its answer arrived`);
});

Step('{int} requests were sent to {string}', async ({ world }, n: number, host: string) => {
  await world.tick();
  const k = toHost(world, host).length;
  check(k === n, `${k} requests were sent to ${host}, not ${n}`);
});

Step('at most {int} requests were sent to {string}', async ({ world }, n: number, host: string) => {
  await world.tick();
  const k = toHost(world, host).length;
  check(k <= n, `${k} requests were sent to ${host}, more than ${n}`);
});

Step('no request was sent to {string}', async ({ world }, host: string) => {
  await world.tick();
  const r = toHost(world, host);
  check(r.length === 0, `${r.length} requests were sent to ${host}, e.g. ${r[0]?.url}`);
});

Step('every request went to a server of NET-3', async ({ world }) => {
  await world.tick();
  const bad = appRequests(world).find((r) => {
    const u = new URL(r.url);
    if (u.origin === world.origin) return false;
    return !(u.protocol === 'https:' && NET3_HOSTS.includes(u.hostname));
  });
  if (bad) fail(`the request ${bad.url} went elsewhere than to a server of NET-3 over HTTPS or the website's origin`);
});

function patternRegex(pattern: string): RegExp {
  const esc = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(
    '^' +
      esc
        .replace(/<z>|<x>|<y>/g, '\\d+')
        .replace(/<text>/g, '[^&]*') +
      '$',
  );
}

Step('every request to {string} matches {string}', async ({ world }, host: string, pattern: string) => {
  await world.tick();
  const re = patternRegex(pattern);
  const bad = toHost(world, host).find((r) => !re.test(r.url));
  if (bad) fail(`the request ${bad.url} does not match ${pattern}`);
});

function header(h: string): [string, string] {
  const i = h.indexOf(':');
  if (i <= 0) fail(`a header is written "Name: value", not "${h}"`);
  return [h.slice(0, i).trim().toLowerCase(), h.slice(i + 1).trim()];
}

Step('the request {string} carried the header {string}', async ({ world }, url: string, h: string) => {
  await world.tick();
  const [name, value] = header(h);
  const reqs = sent(world, url);
  check(reqs.length > 0, `the request ${url} was not sent`);
  const values = await Promise.all(reqs.map(async (r) => (await r.headers)[name]));
  check(values.some((v) => v === value), `the request ${url} carried ${name}: ${JSON.stringify(values)}, not ${JSON.stringify(value)}`);
});

Step('every request to {string} carried the header {string}', async ({ world }, host: string, h: string) => {
  await world.tick();
  const [name, value] = header(h);
  for (const r of toHost(world, host)) {
    const v = (await r.headers)[name];
    check(v === value, `the request ${r.url} carried ${name}: ${JSON.stringify(v)}, not ${JSON.stringify(value)}`);
  }
});

Step('no request to {string} carried a header named {string}', async ({ world }, host: string, name: string) => {
  await world.tick();
  for (const r of toHost(world, host)) {
    const hs = await r.headers;
    check(!(name.toLowerCase() in hs), `the request ${r.url} carried the header ${name}: ${hs[name.toLowerCase()]}`);
  }
});

Step('every request to {string} carried a header named {string}', async ({ world }, host: string, name: string) => {
  await world.tick();
  for (const r of toHost(world, host)) {
    const hs = await r.headers;
    check(name.toLowerCase() in hs, `the request ${r.url} carried no header ${name}`);
  }
});

Step('no request contained the text {string}', async ({ world }, text: string) => {
  await world.tick();
  for (const r of world.requests) {
    const hs = await r.headers;
    const all = [r.url, ...Object.entries(hs).map(([k, v]) => `${k}: ${v}`), r.body ?? ''].join('\n');
    check(!all.includes(text), `the request ${r.url} contains ${JSON.stringify(text)}`);
  }
});

Step('at most {int} requests to {string} were in progress at once', async ({ world }, n: number, host: string) => {
  await world.tick();
  // Sent and not yet answered, failed or cancelled, where the requests reach the server.
  // Order by arrival and by the moment each ended, as the server saw them.
  const recs = world.net.records.filter((r) => r.host === host && !r.preflight);
  let max = 0;
  const timeline: { at: number; d: number }[] = [];
  for (const r of recs) {
    timeline.push({ at: r.seq, d: 1 });
    if (r.endSeq !== null) timeline.push({ at: r.endSeq, d: -1 });
  }
  timeline.sort((a, b) => a.at - b.at || a.d - b.d);
  let cur = 0;
  for (const e of timeline) {
    cur += e.d;
    max = Math.max(max, cur);
  }
  check(max <= n, `${max} requests to ${host} were in progress at once, more than ${n}`);
});

Step('at most {int} requests to {string} were started in any {float} s', async ({ world }, n: number, host: string, s: number) => {
  await world.tick();
  const times = toHost(world, host).map((r) => r.sentAt).sort((a, b) => a - b);
  const w = Math.round(s * 1000);
  let j = 0;
  for (let i = 0; i < times.length; i++) {
    while (times[i] - times[j] >= w) j++;
    check(i - j + 1 <= n, `${i - j + 1} requests to ${host} were started within ${s} s (up to ${world.secondsOf(times[i]).toFixed(3)} s)`);
  }
});

Step('no request was sent to {string} from {float} s to {float} s', async ({ world }, host: string, a: number, b: number) => {
  await world.tick();
  const bad = toHost(world, host).find((r) => {
    const t = world.secondsOf(r.sentAt);
    return t >= a - 1e-9 && t <= b + 1e-9;
  });
  if (bad) fail(`the request ${bad.url} was sent at ${world.secondsOf(bad.sentAt).toFixed(3)} s`);
});

Step(
  'the request {string} was sent {float} s after the request {string} within {float} s',
  async ({ world }, a: string, d: number, b: string, tol: number) => {
    await world.tick();
    const ra = sent(world, a)[0];
    const rb = sent(world, b)[0];
    check(!!ra, `the request ${a} was not sent`);
    check(!!rb, `the request ${b} was not sent`);
    const got = (ra.sentAt - rb.sentAt) / 1000;
    check(Math.abs(got - d) <= tol + 1e-9, `the request ${a} was sent ${got.toFixed(3)} s after ${b}, not ${d} s within ${tol} s`);
  },
);

Step('the elevation tile {string} was requested', async ({ world }, key: string) => {
  await world.tick();
  check(demRequests(world).some((x) => x.key === key), `the elevation tile ${key} was not requested`);
});

Step('the elevation tile {string} was not requested', async ({ world }, key: string) => {
  await world.tick();
  check(!demRequests(world).some((x) => x.key === key), `the elevation tile ${key} was requested`);
});

Step('an elevation tile of zoom {int} was requested', async ({ world }, z: number) => {
  await world.tick();
  check(demRequests(world).some((x) => x.zoom === z), `no elevation tile of zoom ${z} was requested`);
});

Step('no elevation tile of zoom {int} was requested', async ({ world }, z: number) => {
  await world.tick();
  const bad = demRequests(world).find((x) => x.zoom === z);
  if (bad) fail(`the elevation tile ${bad.key} of zoom ${z} was requested`);
});

Step('at most {int} elevation tiles were requested', async ({ world }, n: number) => {
  await world.tick();
  const k = new Set(demRequests(world).map((x) => x.key)).size;
  check(k <= n, `${k} elevation tiles were requested, more than ${n}`);
});

Step('every elevation tile requested is of zoom {int} to {int}', async ({ world }, a: number, b: number) => {
  await world.tick();
  const bad = demRequests(world).find((x) => x.zoom < a || x.zoom > b);
  if (bad) fail(`the elevation tile ${bad.key} is not of zoom ${a} to ${b}`);
});

Step('no elevation tile was read', async ({ world }) => {
  await world.tick();
  const reqs = demRequests(world);
  if (reqs.length) fail(`the elevation tile ${reqs[0].key} was requested`);
  const reads = await world.elevationReads();
  check(reads === 0, `the app read ${reads} elevation tiles (__sunshineTest.elevationTileReads(), SEAMS.md)`);
});

Step('no preflight request was sent to {string}', async ({ world }, host: string) => {
  await world.tick();
  const p = world.net.records.find((r) => r.host === host && r.preflight);
  if (p) fail(`a CORS preflight was sent to ${host} for ${p.url} (headers ${p.headers['access-control-request-headers'] ?? ''})`);
  const opt = appRequests(world).find((r) => r.host === host && r.method === 'OPTIONS');
  if (opt) fail(`an OPTIONS request was sent to ${host}: ${opt.url}`);
});

Step(
  'the requests {string} were sent at intervals of {string} s within {float} s',
  async ({ world }, url: string, intervals: string, tol: number) => {
    await world.tick();
    const want = intervals.split(',').map((s) => Number(s.trim()));
    const times = sent(world, url).map((r) => r.sentAt);
    check(times.length >= want.length + 1, `the request ${url} was sent ${times.length} times, fewer than ${want.length + 1}`);
    want.forEach((w, i) => {
      const got = (times[i + 1] - times[i]) / 1000;
      check(Math.abs(got - w) <= tol + 1e-9, `interval ${i + 1} of ${url} is ${got.toFixed(3)} s, not ${w} s within ${tol} s`);
    });
  },
);

Step(
  'at most {int} elevation tiles were requested for the overlay of the selected time',
  async ({ world }, n: number) => {
    await world.tick();
    const mark = world.marks.find((m) => m.name === 'overlay-drawn');
    if (!mark) fail('the overlay of the selected time was not drawn since the records were cleared (mark "overlay-drawn", SEAMS.md)');
    const before = world.requests.slice(0, mark.requestIndex).filter((r) => r.fromApp && demKey(r.url) !== null);
    const k = new Set(before.map((r) => demKey(r.url))).size;
    check(k <= n, `${k} elevation tiles were requested before the overlay of the selected time was drawn, more than ${n}`);
  },
);
