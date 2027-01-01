import { expect, test } from './test.ts';

const LIMITS = ['128 MiB', '256 MiB', '512 MiB', '1024 MiB', '2048 MiB'];

test('E02-REQ-07, PRIN-2: the website keeps no tiles, and offers nothing about them', async ({ sunshine }) => {
  await sunshine.openMap();
  await sunshine.settings.click();
  await expect(sunshine.entry('Coordinates')).toBeVisible();
  await expect(sunshine.front).not.toContainText(/Browsed tiles|browsed tiles/);
});

test('E02-REQ-07, E02-REQ-08, E02-REQ-19, E02-REQ-29: a phone app hears the limit at the start and when it is chosen', async ({ sunshine }) => {
  await sunshine.becomePhoneApp({ settings: { browsedTilesLimit: '256 MiB' } });
  await sunshine.openMap();
  expect(await sunshine.told('sunshineTilesLimit')).toEqual(['256']);
  await sunshine.settings.click();
  await expect(sunshine.front.locator('h2')).toHaveText(['Display', 'Map', 'Calculation', 'Storage', 'Debug', 'About']);
  const entry = sunshine.entry('Browsed tiles limit');
  await expect(entry).toHaveText('Browsed tiles limit256 MiB each for map, elevation and Swiss winter map');

  await entry.click();
  const dialog = sunshine.page.getByRole('dialog', { name: 'Browsed tiles limit' });
  await expect(dialog.getByRole('radio')).toHaveText(LIMITS);
  await expect(dialog.getByRole('radio', { checked: true })).toHaveText('256 MiB');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(entry).toHaveText('Browsed tiles limit256 MiB each for map, elevation and Swiss winter map');
  expect(await sunshine.told('sunshineTilesLimit')).toEqual(['256']);

  await entry.click();
  await dialog.getByRole('radio', { name: '2048 MiB' }).click();
  await expect(entry).toHaveText('Browsed tiles limit2048 MiB each for map, elevation and Swiss winter map');
  expect(await sunshine.told('sunshineTilesLimit')).toEqual(['256', '2048']);
  const [settings] = (await sunshine.told('sunshineSettings')).slice(-1);
  expect(JSON.parse(settings as string)).toMatchObject({ browsedTilesLimit: '2048 MiB' });
});

for (const [works, message] of [
  [true, 'Browsed tiles cleared'],
  [false, 'Browsed tiles could not be cleared'],
] as const) {
  test(`E02-REQ-20, E02-REQ-21, LOOK-5: clearing says “${message}” without moving the focus`, async ({ sunshine }) => {
    await sunshine.becomePhoneApp();
    await sunshine.openMap();
    await sunshine.page.evaluate((how) => Object.assign(window, { clears: how }), works);
    await sunshine.settings.click();
    const row = sunshine.front.getByRole('button', { name: 'Clear browsed tiles', exact: true });
    const status = sunshine.front.locator('.action', { hasText: 'Clear browsed tiles' }).getByRole('status');
    // The region is there before its text, so that a screen reader hears the text.
    await expect(status).toHaveText('');
    await row.focus();
    await sunshine.page.keyboard.press('Enter');
    await expect(status).toHaveText(message);
    await expect(row).toBeFocused();
    await expect(row).toHaveCount(1);
    expect(await sunshine.told('sunshineClearTiles')).toEqual(['']);

    // A second time, the words go and come again.
    await sunshine.page.evaluate(() => Object.assign(window, { clears: undefined }));
    await row.click();
    await expect(status).toHaveText('');
    await sunshine.page.evaluate(() => dispatchEvent(new CustomEvent('sunshinecleared', { detail: true })));
    await expect(status).toHaveText('Browsed tiles cleared');
    expect(await sunshine.told('sunshineClearTiles')).toEqual(['', '']);

    await sunshine.back.click();
    await expect(sunshine.front).toHaveCount(0);
    await sunshine.settings.click();
    await expect(status).toHaveText('');

    // Nor does an answer that comes after the page was left.
    await row.click();
    await sunshine.back.click();
    await sunshine.rest();
    await sunshine.page.evaluate(() => dispatchEvent(new CustomEvent('sunshinecleared', { detail: true })));
    await sunshine.settings.click();
    await sunshine.frames(2);
    await expect(status).toHaveText('', { timeout: 1 });
  });
}

test('E02-REQ-27, LOOK-5: the whole row clears, and it looks like the others', async ({ sunshine }) => {
  await sunshine.becomePhoneApp();
  await sunshine.openMap();
  await sunshine.settings.click();
  const row = sunshine.front.locator('.action', { hasText: 'Clear browsed tiles' });
  await row.scrollIntoViewIfNeeded();
  // Both widths in one look. The page may still slide in, and the width that Playwright works out from the corners of
  // a row on its way is off by a millionth of a point in WebKit.
  const other = await sunshine.entry('Browsed tiles limit').elementHandle();
  const { height, width, otherWidth, whole } = await row.evaluate((element, other) => {
    const { left, right, top, bottom, width, height } = element.getBoundingClientRect();
    const button = element.querySelector('button');
    const corners = [left + 1, right - 1].flatMap((x) => [top + 2, bottom - 1].map((y) => document.elementFromPoint(x, y)));
    const otherWidth = other!.getBoundingClientRect().width;
    return { width, height, otherWidth, whole: corners.every((corner) => corner === button) };
  }, other);
  expect({ height, whole }).toEqual({ height: 56, whole: true });
  expect(width).toBe(otherWidth);
  await row.click({ position: { x: width - 5, y: 50 } });
  await expect(row.getByRole('status')).toHaveText('Browsed tiles cleared');
  await sunshine.page.keyboard.press('Shift+Tab');
  await sunshine.page.keyboard.press('Tab');
  await expect(row.getByRole('button')).toBeFocused();
  const outline = await row.getByRole('button').evaluate((element) => getComputedStyle(element, '::after').outline);
  expect(outline).toContain('3px');
});
