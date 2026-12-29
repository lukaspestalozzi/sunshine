import { tileColour } from '../tile-picture.ts';
import { expect, test } from './test.ts';

const ALPS = '46.8182° N, 8.2275° E';

test('E01-REQ-28: a new visit opens the last view with the card closed', async ({ sunshine }) => {
  await sunshine.openMap();
  await sunshine.fingers([(t) => [300 - 200 * t, 500 - 100 * t]]);
  await sunshine.page.keyboard.press('Tab');
  await sunshine.page.keyboard.press('+');
  await sunshine.information.click();
  await sunshine.rest();
  const [view, zoom] = [await sunshine.coordinates.innerText(), await sunshine.zoom()];
  expect(view).not.toBe(ALPS);
  await sunshine.rest();
  expect(await sunshine.coordinates.innerText()).toBe(view);

  // The coordinates of the first frame, and all that come after it.
  await sunshine.page.addInitScript(() => {
    const seen = new Set<string>();
    Object.assign(window, { seen });
    const look = () => {
      const now = document.querySelector('.coordinates')?.textContent;
      if (now) seen.add(now);
      requestAnimationFrame(look);
    };
    look();
  });
  const before = sunshine.maps.requests.length;
  await sunshine.page.reload();
  await expect(sunshine.coordinates).toHaveText(view);
  await expect(sunshine.card).toHaveCount(0);
  await sunshine.tilesArrive();
  expect(await sunshine.page.evaluate(() => [...(window as unknown as { seen: Set<string> }).seen])).toEqual([view]);
  // Nothing was asked for the Alps overview.
  expect(new Set(sunshine.maps.requests.slice(before).map(({ z }) => z))).toEqual(new Set([12]));
  expect(await sunshine.zoom()).toBeCloseTo(zoom, 2);
});

test('E01-REQ-28, STATE-4: damaged storage opens the Alps overview', async ({ sunshine }) => {
  sunshine.knowsHint = false;
  await sunshine.openMap();
  const names = await sunshine.page.evaluate(() => Object.keys(localStorage));
  // What the website before this one stored may still be there (AD-10).
  expect(names.every((name) => name.startsWith('sunshine2:'))).toBe(true);
  expect(names.length).toBe(1);
  for (const wrong of ['', 'nonsense', '{"view":{"lat":91,"lon":8,"zoom":10}}']) {
    // The page keeps its state once more when it goes.
    await sunshine.page.addInitScript(([name, value]) => localStorage.setItem(name as string, value as string), [names[0], wrong]);
    await sunshine.page.reload();
    await expect(sunshine.coordinates).toHaveText(ALPS);
  }
});

test('E01-REQ-01: the map is there when the look of the page arrives after its code', async ({ sunshine }) => {
  // The iPhone does it by itself, about once in forty starts.
  const links: string[] = [];
  await sunshine.page.route('**/sunshine/', async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(/<link rel="stylesheet"[^>]*href="([^"]+)">/, (_, address) => {
      links.push(address);
      return '';
    });
    await route.fulfill({ response, body });
  });
  await sunshine.open();
  await expect(sunshine.coordinates).toHaveText(ALPS);
  await sunshine.page.addStyleTag({ url: links[0] as string });
  await sunshine.tilesArrive();
  expect(await sunshine.colourAt(180, 330)).toEqual(tileColour(11, 1070, 721));
});

for (const [how, get] of Object.entries({
  'that refuses storage': (): never => {
    throw new DOMException('The user forbids it', 'SecurityError');
  },
  // As the web view in another app does.
  'that has no storage': (): null => null,
})) {
  test(`E01-REQ-28, STATE-4: in a browser ${how} the website works, too`, async ({ sunshine }) => {
    sunshine.knowsHint = false;
    await sunshine.page.addInitScript(`Object.defineProperty(window, 'localStorage', { get: ${get} })`);
    const errors: Error[] = [];
    sunshine.page.on('pageerror', (error) => errors.push(error));
    await sunshine.openMap();
    await sunshine.page.getByRole('button', { name: 'Got it' }).click();
    await sunshine.fingers([(t) => [300 - 200 * t, 500]]);
    await sunshine.rest();
    await expect(sunshine.coordinates).not.toHaveText(ALPS);
    expect(errors).toEqual([]);
    expect(await sunshine.colourAt(180, 330)).toEqual(tileColour(11, 1071, 721));
  });
}
