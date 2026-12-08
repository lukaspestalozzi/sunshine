// Hermetic elevation and map tiles for the tests (TEST-6, spec/cases/README.md 2.4): the pinned
// Mapterhorn tiles of spec/testdata/, served to the page through Playwright's request routing.
// Only the tiles of the named sets of B.11 are served; any other request is recorded as a
// violation, answered with an error, and fails the test. Trust-critical (PROJ-3).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BrowserContext, Page, Route } from '@playwright/test';

export const REPO = join(import.meta.dirname, '../../..');
const TESTDATA = join(REPO, 'spec/testdata');

interface Row {
  z: number;
  x: number;
  y: number;
  status: number;
  sets: string[];
}

let manifest: Map<string, Row> | null = null;
export function readManifest(): Map<string, Row> {
  if (manifest) return manifest;
  manifest = new Map();
  const lines = readFileSync(join(TESTDATA, 'manifest.csv'), 'utf8').trim().split('\n');
  const head = lines.shift()!.split(',');
  for (const line of lines) {
    const cols = line.split(',');
    const rec = Object.fromEntries(head.map((h, i) => [h, cols[i]]));
    const row: Row = { z: +rec.z, x: +rec.x, y: +rec.y, status: +rec.status, sets: rec.sets.split(' ') };
    manifest.set(`${row.z}/${row.x}/${row.y}`, row);
  }
  return manifest;
}

export const MAPTERHORN = /^https:\/\/tiles\.mapterhorn\.com\/(\d+)\/(\d+)\/(\d+)\.webp$/;

export interface TileLog {
  requested: string[];
  violations: string[];
}

/** Serves the tiles of `sets` at tiles.mapterhorn.com; anything else there is a violation. */
export async function serveDemSets(target: Page | BrowserContext, sets: string[], log: TileLog): Promise<void> {
  const rows = readManifest();
  await target.route(MAPTERHORN, async (route: Route) => {
    const m = MAPTERHORN.exec(route.request().url())!;
    const key = `${m[1]}/${m[2]}/${m[3]}`;
    log.requested.push(key);
    const row = rows.get(key);
    if (!row || !row.sets.some((s) => sets.includes(s))) {
      log.violations.push(key);
      await route.fulfill({ status: 599, body: 'tile outside the case sets' });
      return;
    }
    const headers = { 'access-control-allow-origin': '*', 'cache-control': 'no-store' };
    if (row.status === 404) {
      await route.fulfill({ status: 404, headers, body: '' });
      return;
    }
    await route.fulfill({
      status: 200,
      headers: { ...headers, 'content-type': 'image/webp' },
      body: readFileSync(join(TESTDATA, 'mapterhorn', String(row.z), String(row.x), `${row.y}.webp`)),
    });
  });
}

/** Every request that leaves for a host other than the page's own origin fails the test. */
export async function forbidNetwork(target: Page | BrowserContext, allowedOrigin: string, log: TileLog): Promise<void> {
  await target.route(
    (url) => url.origin !== allowedOrigin,
    async (route) => {
      log.violations.push(route.request().url());
      await route.abort('blockedbyclient');
    },
  );
}
