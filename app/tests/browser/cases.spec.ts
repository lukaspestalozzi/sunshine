import { expect, test } from './test.ts';

/** Kinds of cases that later epics build. The approved plan of an epic says which ones it adds. */
const LATER = ['coordinate-search', 'distance', 'lv95-to-wgs84'];

test('INV-2, E01-REQ-16, E02-REQ-10, E03-REQ-03, E03-REQ-04, E04-REQ-05, E04-REQ-06, E04-REQ-07: the approved cases', async ({ sunshine }) => {
  await sunshine.open('http://localhost:4174/cases.html');
  await expect(sunshine.page).toHaveTitle('done', { timeout: 50_000 });
  const results = Object.entries<string>(JSON.parse(await sunshine.page.locator('body').innerText()));
  const later = results.map(([, result]) => /^No code for the kind (.+)$/.exec(result)?.[1]).filter((kind) => kind !== undefined);
  expect([...new Set(later)].sort()).toEqual(LATER);
  const run = results.filter(([, result]) => !result.startsWith('No code'));
  expect(run.filter(([, result]) => result !== 'pass')).toEqual([]);
  expect(run.length).toBe(91);
  expect(sunshine.others).toEqual([]);
  // With the tiles in memory, one height takes less than 0.1 ms.
  const ms = Number(await sunshine.page.locator('body').getAttribute('data-ms-for-one-height'));
  expect(ms).toBeGreaterThan(0);
  expect(ms).toBeLessThan(0.1);
});
