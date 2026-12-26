import { expect, test } from './test.ts';

/** Kinds of cases that later epics build. The approved plan of an epic says which ones it adds. */
const LATER = [
  'coordinate-search', 'coordinate-text', 'day-steps', 'distance', 'height-bound', 'horizon', 'lv95-to-wgs84',
  'overlay', 'point-state', 'sun-events', 'sun-periods', 'sun-position', 'wgs84-to-lv95',
];

test('INV-2, E01-REQ-16: the approved cases on heights and on the map scale', async ({ sunshine }) => {
  await sunshine.open('http://localhost:4174/cases.html');
  await expect(sunshine.page).toHaveTitle('done', { timeout: 50_000 });
  const results = Object.entries<string>(JSON.parse(await sunshine.page.locator('body').innerText()));
  const later = results.map(([, result]) => /^No code for the kind (.+)$/.exec(result)?.[1]).filter((kind) => kind !== undefined);
  expect([...new Set(later)].sort()).toEqual(LATER);
  const run = results.filter(([, result]) => !result.startsWith('No code'));
  expect(run.filter(([, result]) => result !== 'pass')).toEqual([]);
  expect(run.length).toBe(24);
  expect(sunshine.others).toEqual([]);
  // With the tiles in memory, one height takes less than 0.1 ms.
  const ms = Number(await sunshine.page.locator('body').getAttribute('data-ms-for-one-height'));
  expect(ms).toBeGreaterThan(0);
  expect(ms).toBeLessThan(0.1);
});
