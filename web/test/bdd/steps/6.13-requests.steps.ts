/**
 * STEPS.md 6.13 Request checks: steps 163–176 and 243. Counts and times come from the request log
 * (4.2) of the whole scenario, across launches (the seam's `net.log`, joined over launches by the
 * world); the page's requests to its own origin are recorded through Playwright (step 243).
 */
import { existsSync, statSync } from 'node:fs';
import { join, normalize, sep } from 'node:path';
import type { Host, LoggedRequest } from '../../../src/e2e/test-api';
import { then } from '../support/define';
import { E2E_ROOT } from '../support/fixtures';
import {
  countHolds,
  type Count,
  type Instant,
  type Position,
  type RequestKind,
  type RequestRef,
  type Tolerance,
} from '../support/params';
import { carries, coordinatePatterns, describeRef, formRegExp, ofKind, tileKeyOf } from '../support/requests';
import { describeInstant } from '../support/zone';
import type { ScenarioWorld } from '../support/world';

const MAP: Host = 'tile.opentopomap.org';

async function pick(w: ScenarioWorld, ref: RequestRef): Promise<LoggedRequest> {
  const r = w.pick(ref, await w.requests());
  if (!r) throw new Error(`${describeRef(ref)} has not been sent`);
  return r;
}

const at = (w: ScenarioWorld, t: number): string => describeInstant(t, w.appZone());

then(
  163,
  '{count} {request-kind} has/have been sent( between {instant} and {instant})',
  async (w, { p: [count, kind, a, b] }) => {
    let log = (await w.requests()).filter((r) => ofKind(kind as RequestKind, r));
    if (a !== undefined) {
      const [lo, hi] = [await w.instant(a as Instant), await w.instant(b as Instant)];
      log = log.filter((r) => r.sentAt >= lo && r.sentAt <= hi);
    }
    const n = 'different' in (kind as RequestKind) ? new Set(log.map((r) => tileKeyOf(r.url))).size : log.length;
    if (!countHolds(count as Count, n))
      throw new Error(
        `${n} have been sent, not ${(count as Count).text}: ${log
          .slice(0, 10)
          .map((r) => r.url)
          .join(', ')}`,
      );
  },
);

then(164, 'a request to {text} has been sent', async (w, { p: [s] }) => {
  const url = await w.resolveText(s as string);
  if (!(await w.requests()).some((r) => r.url === url)) throw new Error(`no request to ${url} has been sent`);
});

then(165, 'every request to {server} has an address of the form {text}', async (w, { p: [host, form] }) => {
  const re = formRegExp(await w.resolveText(form as string));
  const bad = (await w.requests()).filter((r) => r.host === host && !re.test(r.url));
  if (bad.length > 0) throw new Error(`${bad.length} requests to ${host} have another form, e.g. ${bad[0]!.url}`);
});

then(166, '{request} was {text}', async (w, { p: [ref, s] }) => {
  const r = await pick(w, ref as RequestRef);
  const url = await w.resolveText(s as string);
  if (r.url !== url) throw new Error(`${describeRef(ref as RequestRef)} was ${r.url}`);
});

/** A duration tolerance in ms; 0 without one. */
function msTolerance(tol: Tolerance | undefined): number {
  if (!tol) return 0;
  const f: Partial<Record<string, number>> = { ms: 1, s: 1000, min: 60_000 };
  const k = f[tol.unit];
  if (k === undefined) throw new Error(`an instant takes a tolerance in ms, s or min, not ${tol.text}`);
  return tol.value * k;
}

then(167, '{request} was sent at {instant}( {tolerance})', async (w, { p: [ref, i, tol] }) => {
  const r = await pick(w, ref as RequestRef);
  const t = await w.instant(i as Instant);
  const e = msTolerance(tol as Tolerance | undefined);
  if (Math.abs(r.sentAt - t) > e)
    throw new Error(`${describeRef(ref as RequestRef)} was sent at ${at(w, r.sentAt)}, not ${at(w, t)} (±${e} ms)`);
});

then(168, '{request} was sent at least {duration} after {request}', async (w, { p: [a, d, b] }) => {
  const [ra, rb] = [await pick(w, a as RequestRef), await pick(w, b as RequestRef)];
  if (ra.sentAt - rb.sentAt < (d as number))
    throw new Error(
      `${describeRef(a as RequestRef)} was sent ${(ra.sentAt - rb.sentAt) / 1000} s after ${describeRef(b as RequestRef)}`,
    );
});

then(
  169,
  'the requests for the map tile {key} were sent at least {duration} apart, the gaps never shrinking',
  async (w, { p: [key, d] }) => {
    const k = (key as { key: string }).key;
    const times = (await w.requests()).filter((r) => r.host === MAP && tileKeyOf(r.url) === k).map((r) => r.sentAt);
    for (let i = 1; i < times.length; i += 1) {
      const g = times[i]! - times[i - 1]!;
      if (g < (d as number)) throw new Error(`requests ${i} and ${i + 1} for ${k} were sent ${g / 1000} s apart`);
      if (i > 1 && g < times[i - 1]! - times[i - 2]!)
        throw new Error(`the gap before request ${i + 1} for ${k} (${g / 1000} s) is shorter than the one before it`);
    }
  },
);

then(170, 'every/no request to {server} carried the header {text}', async (w, { p: [host, h], alt: [which] }) => {
  const header = await w.resolveText(h as string);
  const log = (await w.requests()).filter((r) => r.host === host);
  const bad = which === 'every' ? log.filter((r) => !carries(r, header)) : log.filter((r) => carries(r, header));
  if (bad.length > 0)
    throw new Error(
      `${bad.length} requests to ${host} ${which === 'every' ? 'did not carry' : 'carried'} ${header}, e.g. ${bad[0]!.url}: ${JSON.stringify(bad[0]!.wire.headers)}`,
    );
});

then(
  171,
  'every request to {server} carried a header {text} that starts with {text}',
  async (w, { p: [host, name, prefix] }) => {
    const start = await w.resolveText(prefix as string);
    const n = (name as string).toLowerCase();
    const bad = (await w.requests()).filter((r) => {
      if (r.host !== host) return false;
      const v = Object.entries(r.wire.headers).find(([k]) => k.toLowerCase() === n)?.[1];
      return v === undefined || !v.startsWith(start);
    });
    if (bad.length > 0)
      throw new Error(
        `${bad.length} requests to ${host} carried no ${name} starting with ${start}, e.g. ${bad[0]!.url}: ${JSON.stringify(bad[0]!.wire.headers)}`,
      );
  },
);

then(172, '{request} carried the/no header {text}', async (w, { p: [ref, h], alt: [which] }) => {
  const r = await pick(w, ref as RequestRef);
  const header = await w.resolveText(h as string);
  if (carries(r, header) !== (which === 'the'))
    throw new Error(
      `${describeRef(ref as RequestRef)} ${which === 'the' ? 'did not carry' : 'carried'} ${header}: ${JSON.stringify(r.wire.headers)}`,
    );
});

then(173, 'no request to {server} needed a CORS preflight', async (w, { p: [host] }) => {
  const bad = (await w.requests()).filter((r) => r.host === host && r.wire.preflight);
  if (bad.length > 0) throw new Error(`${bad.length} requests to ${host} needed a CORS preflight, e.g. ${bad[0]!.url}`);
});

then(174, 'at most {n} requests to {server} were in progress at the same time', async (w, { p: [n, host] }) => {
  // A request is in progress from its sending until its end (5.4); the most at once is reached
  // right after a sending, which the log records with each request (inProgressAtSend).
  const most = Math.max(0, ...(await w.requests()).filter((r) => r.host === host).map((r) => r.inProgressAtSend));
  if (most > (n as number)) throw new Error(`${most} requests to ${host} were in progress at the same time`);
});

then(175, 'at most {n} requests to {server} were sent in any {duration} window', async (w, { p: [n, host, d] }) => {
  // Within each launch (web: each page load, WEB-22). A window [t, t + d) is half-open: requests
  // sent d apart fall in different windows. The fullest window starts at a sending.
  const log = (await w.requests()).filter((r) => r.host === host);
  for (const launch of new Set(log.map((r) => r.launch))) {
    const times = log
      .filter((r) => r.launch === launch)
      .map((r) => r.sentAt)
      .sort((a, b) => a - b);
    for (let i = 0; i < times.length; i += 1) {
      const inWindow = times.filter((t) => t >= times[i]! && t < times[i]! + (d as number)).length;
      if (inWindow > (n as number))
        throw new Error(
          `${inWindow} requests to ${host} were sent in the ${(d as number) / 1000} s from ${at(w, times[i]!)}`,
        );
    }
  }
});

then(176, 'no request contained the coordinates of {position}', async (w, { p: [pos] }) => {
  const p = pos as Position;
  const patterns = [...coordinatePatterns(p.lat), ...coordinatePatterns(p.lon)];
  for (const r of await w.requests()) {
    let decoded = r.url;
    try {
      decoded = decodeURIComponent(r.url.replace(/\+/g, ' '));
    } catch {
      // keep the address as sent
    }
    const texts = [r.url, decoded, ...Object.entries(r.wire.headers).map(([k, v]) => `${k}: ${v}`), r.body ?? ''];
    for (const t of texts) {
      const m = patterns.find((re) => re.test(t));
      if (m)
        throw new Error(`a request contained the coordinates of ${p.lat}, ${p.lon} (${m.source}): ${t.slice(0, 200)}`);
    }
  }
});

then(243, "every request to the website's origin was for one of its built files", async (w) => {
  // A GET of a file in the served build output (E2E_ROOT); `/` and a folder are its index.html.
  // No query: a query could carry the page's data.
  for (const r of w.ownOrigin) {
    const u = new URL(r.url);
    if (r.method !== 'GET') throw new Error(`the page sent ${r.method} ${r.url} to its origin`);
    if (u.search !== '') throw new Error(`the page sent ${r.url} to its origin, with a query`);
    let path = decodeURIComponent(u.pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(E2E_ROOT, path));
    if (!file.startsWith(E2E_ROOT + sep) || !existsSync(file) || !statSync(file).isFile()) {
      throw new Error(`the page asked its origin for ${u.pathname}, which is no file of the build`);
    }
  }
});
