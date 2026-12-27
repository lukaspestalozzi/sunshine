import { expect, test } from './test.ts';

test('E02-REQ-03, E02-REQ-04: the iPhone’s swipe back beside a panel closes it, and the map stays where it was', async ({ sunshine }) => {
  await sunshine.becomePhoneApp();
  await sunshine.page.setViewportSize({ width: 1180, height: 820 });
  await sunshine.open();
  await expect(sunshine.coordinates).toHaveText('46.8182° N, 8.2275° E');
  await sunshine.settings.click();
  await expect(sunshine.front).toBeVisible();
  const send = (event: string) => sunshine.page.evaluate((name) => window.dispatchEvent(new Event(name)), event);
  const swipe = sunshine.fingers([(t) => [1 + 250 * t, 400]], 30, 0);
  await sunshine.frames(8);
  await expect(sunshine.coordinates).not.toHaveText('46.8182° N, 8.2275° E');
  await send('sunshineswipe');
  await expect(sunshine.coordinates).toHaveText('46.8182° N, 8.2275° E');
  await swipe;
  await send('sunshineback');
  await expect(sunshine.front).toHaveCount(0);
  await sunshine.rest();
  await expect(sunshine.coordinates).toHaveText('46.8182° N, 8.2275° E');
  expect(await sunshine.told('sunshineBack')).toEqual(['true', 'false']);
});
