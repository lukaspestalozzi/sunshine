// The website's case runner (TEST-4): reads every case of the web platform in spec/cases/ and
// spec/extra-cases/, computes the kind's result with the app's own code in Chromium (the page
// tests/cases/harness.html, which binds the app's modules: harness-entry.ts), and compares each
// value within the tolerance that the case gives, and no other (compare.ts). Tiles come only from
// the pinned sets the case names (support/tiles.ts); each case starts with empty tile caches (a new
// browser context); the browser's time zone is the case's zone. Trust-critical (PROJ-3).

import { test, expect } from '@playwright/test';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseToml } from 'smol-toml';
import { compareCase, type CaseData, MalformedCase } from './compare';
import { REPO, serveDemSets, forbidNetwork, type TileLog } from '../support/tiles';
import { shade5AllowedTiles } from './shade5';

function readAllCases(): { name: string; data: CaseData }[] {
  const out: { name: string; data: CaseData }[] = [];
  for (const sub of ['spec/cases', 'spec/extra-cases']) {
    const dir = join(REPO, sub);
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir).sort()) {
      const file = join(dir, name, 'case.toml');
      if (!existsSync(file)) continue;
      out.push({ name, data: parseToml(readFileSync(file, 'utf8')) as unknown as CaseData });
    }
  }
  return out;
}

const KNOWN_KINDS = new Set([
  'sun-position', 'sun-events', 'day-steps', 'sun-periods', 'terrarium-decode', 'elevation',
  'horizon', 'height-bound', 'point-state', 'overlay', 'map-scale', 'wgs84-to-lv95',
  'lv95-to-wgs84', 'coordinate-text', 'coordinate-search', 'distance',
]);

const cases = readAllCases().filter((c) => (c.data.platforms ?? ['android', 'ios', 'web']).includes('web'));

for (const { name, data } of cases) {
  test(`case ${name}`, { annotation: { type: 'case', description: name } }, async ({ browser, baseURL }) => {
    test.setTimeout(10 * 60 * 1000);
    expect(KNOWN_KINDS.has(data.kind), `unknown kind ${data.kind}`).toBe(true);
    const zone = data.input.zone ?? 'UTC';
    const context = await browser.newContext({ timezoneId: zone, serviceWorkers: 'block' });
    const log: TileLog = { requested: [], violations: [] };
    const origin = new URL(baseURL!).origin;
    await forbidNetwork(context, origin, log);
    await serveDemSets(context, data.dem ?? [], log);
    const page = await context.newPage();
    const pageErrors: string[] = [];
    page.on('pageerror', (e) => pageErrors.push(String(e)));
    await page.goto('/tests/cases/harness.html');
    await page.waitForFunction(() => typeof (window as any).sunshineCase === 'function');

    const result = await page.evaluate(
      (c) => (window as any).sunshineCase(c) as Promise<Record<string, any>>,
      data as any,
    );
    await context.close();

    if (data.kind === 'overlay' && 'shade5_tiles_only' in data.expected) {
      const allowed = shade5AllowedTiles(data.input, result.cell_side_pt);
      result.tiles_outside_shade5 = [...new Set<string>(result.tile_reads)].filter((k) => !allowed.has(k));
    }

    let failures;
    try {
      failures = compareCase(data, result);
    } catch (e) {
      if (e instanceof MalformedCase) throw new Error(`malformed case ${name}: ${e.message}`);
      throw e;
    }
    const problems = [
      ...pageErrors.map((e) => `page error: ${e}`),
      ...log.violations.map((v) => `request outside the case's tile sets or origin: ${v}`),
      ...(result.harness_errors ?? []).map((e: string) => `harness: ${e}`),
      ...failures.map(
        (f) => `${f.field}: expected ${JSON.stringify(f.expected)}, computed ${JSON.stringify(f.computed)}${f.note ? ' (' + f.note + ')' : ''}`,
      ),
    ];
    expect(problems, `case ${name} (${data.ref}): ${data.description}`).toEqual([]);
  });
}
