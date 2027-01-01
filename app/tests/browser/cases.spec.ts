import { expect, test } from './test.ts';

const REQUIREMENTS = 'E01-REQ-16, E02-REQ-10, E03-REQ-03, E03-REQ-04, E04-REQ-05, E04-REQ-06, E04-REQ-07, E05-REQ-13, E05-REQ-19, E08-REQ-03';

test(`INV-2, ${REQUIREMENTS}: the approved cases`, async ({ sunshine }) => {
  await sunshine.open('http://localhost:4174/cases.html');
  await expect(sunshine.page).toHaveTitle('done', { timeout: 50_000 });
  const results = Object.entries<string>(JSON.parse(await sunshine.page.locator('body').innerText()));
  expect(results.filter(([, result]) => result !== 'pass')).toEqual([]);
  expect(results.length).toBe(98);
  expect(sunshine.others).toEqual([]);
  // With the tiles in memory, one height takes less than 0.1 ms.
  const ms = Number(await sunshine.page.locator('body').getAttribute('data-ms-for-one-height'));
  expect(ms).toBeGreaterThan(0);
  expect(ms).toBeLessThan(0.1);
});
