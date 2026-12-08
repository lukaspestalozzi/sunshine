// The case steps of TEST-4 (`the case …`, `the case runs`, `the result of the case is as
// expected`): runs a case as the case runner does (tests/cases/case-runner.spec.ts), with the app's
// own code on the harness page, in a fresh browser context with empty tile caches and only the
// tiles of the case's `dem` (support/tiles.ts), and compares with tests/cases/compare.ts.
// Trust-critical (PROJ-3).

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Browser } from '@playwright/test';
import { parse as parseToml } from 'smol-toml';
import { compareCase, MalformedCase, type CaseData } from '../cases/compare';
import { shade5AllowedTiles } from '../cases/shade5';
import { forbidNetwork, REPO, serveDemSets, type TileLog } from './tiles';

const KNOWN_KINDS = new Set([
  'sun-position', 'sun-events', 'day-steps', 'sun-periods', 'terrarium-decode', 'elevation',
  'horizon', 'height-bound', 'point-state', 'overlay', 'map-scale', 'wgs84-to-lv95',
  'lv95-to-wgs84', 'coordinate-text', 'coordinate-search', 'distance',
]);

export function readCase(name: string): CaseData {
  for (const sub of ['spec/cases', 'spec/extra-cases']) {
    const file = join(REPO, sub, name, 'case.toml');
    if (existsSync(file)) return parseToml(readFileSync(file, 'utf8')) as unknown as CaseData;
  }
  throw new Error(`no case folder spec/cases/${name}/ or spec/extra-cases/${name}/`);
}

/** Runs the case; returns the problems found (empty when the case passes, README 2.8). */
export async function runCase(browser: Browser, baseURL: string, name: string, data: CaseData): Promise<string[]> {
  if (!(data.platforms ?? ['android', 'ios', 'web']).includes('web')) {
    return [`case ${name} does not list the platform web`];
  }
  if (!KNOWN_KINDS.has(data.kind)) return [`case ${name}: unknown kind ${data.kind}`];
  const zone = data.input.zone ?? 'UTC';
  const context = await browser.newContext({ timezoneId: zone, serviceWorkers: 'block' });
  const log: TileLog = { requested: [], violations: [] };
  const origin = new URL(baseURL).origin;
  const pageErrors: string[] = [];
  let result: Record<string, any>;
  try {
    await forbidNetwork(context, origin, log);
    await serveDemSets(context, data.dem ?? [], log);
    const page = await context.newPage();
    page.on('pageerror', (e) => pageErrors.push(String(e)));
    await page.goto(new URL('/tests/cases/harness.html', baseURL).href);
    await page.waitForFunction(() => typeof (window as any).sunshineCase === 'function', undefined, { timeout: 60_000 });
    result = await page.evaluate((c) => (window as any).sunshineCase(c) as Promise<Record<string, any>>, data as any);
  } finally {
    await context.close();
  }
  if (data.kind === 'overlay' && 'shade5_tiles_only' in data.expected) {
    const allowed = shade5AllowedTiles(data.input, result.cell_side_pt);
    result.tiles_outside_shade5 = [...new Set<string>(result.tile_reads)].filter((k) => !allowed.has(k));
  }
  let failures;
  try {
    failures = compareCase(data, result);
  } catch (e) {
    if (e instanceof MalformedCase) return [`malformed case ${name}: ${e.message}`];
    throw e;
  }
  return [
    ...pageErrors.map((e) => `page error: ${e}`),
    ...log.violations.map((v) => `request outside the case's tile sets or origin: ${v}`),
    ...(result.harness_errors ?? []).map((e: string) => `harness: ${e}`),
    ...failures.map(
      (f) => `${f.field}: expected ${JSON.stringify(f.expected)}, computed ${JSON.stringify(f.computed)}${f.note ? ' (' + f.note + ')' : ''}`,
    ),
  ];
}
