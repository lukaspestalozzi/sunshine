import { answerOf, answerTo, result } from '../photon-answers.ts';
import type { MapPage } from './map-page.ts';
import { ALONE, expect, test } from './test.ts';
import { boxOf, dress, overlap, WINDOWS } from './windows.ts';

const WENGEN = { lat: 46.58, lon: 7.964, zoom: 14 };
const PLACE = '46.5800° N, 7.9640° E';
const OFFLINE = 'Offline · showing saved places';
const FAILED = 'Search unavailable · showing saved places';
/** Longer than the pause after typing (GEN-3). */
const PAUSE = 1000;

/** What the entries say, each with its title, what it is and how far away it is. */
const entriesOf = (sunshine: MapPage) =>
  sunshine.entries.evaluateAll((all) =>
    all.map((entry) => {
      const [name, distance] = [...(entry.querySelector('button')?.children ?? [])] as HTMLElement[];
      return [name?.firstChild?.textContent, name?.querySelector('small')?.textContent, distance?.textContent ?? ''];
    }),
  );
const status = (sunshine: MapPage) => sunshine.searchPage.getByRole('status');

/** Opens the map near Wengen, without waiting for its tiles. */
async function openNear(sunshine: MapPage): Promise<void> {
  await sunshine.remember({ view: WENGEN });
  await sunshine.open();
  await expect(sunshine.coordinates).toHaveText(PLACE);
}

const openSearch = async (sunshine: MapPage) => {
  await sunshine.openSearch.click();
  await expect(sunshine.field).toBeFocused();
};

interface Question {
  /** When the text last changed before it. */
  typed: number;
  start: number;
  end?: number;
}

/** Notes the page's questions to Photon by the page's own clock: on a slow computer a test hears of them late. */
async function noteQuestions(sunshine: MapPage): Promise<() => Promise<Question[]>> {
  await sunshine.page.addInitScript(() => {
    const questions: Question[] = [];
    Object.assign(window, { questions });
    let typed = 0;
    addEventListener('input', () => { typed = performance.now(); }, true);
    const send = window.fetch;
    window.fetch = (address, options) => {
      if (String(address).includes('/api')) {
        const question: Question = { typed, start: performance.now() };
        questions.push(question);
        // The gate aborts every request, also after its answer.
        options?.signal?.addEventListener('abort', () => { question.end = performance.now(); });
      }
      return send(address, options);
    };
  });
  return () => sunshine.page.evaluate(() => (window as unknown as { questions: Question[] }).questions);
}

/** The ways out of the search without a choice (VIEW-2, SITE-3, SITE-4). */
const WAYS: Record<string, (sunshine: MapPage) => Promise<unknown>> = {
  'the arrow': (sunshine) => sunshine.back.click(),
  Escape: (sunshine) => sunshine.page.keyboard.press('Escape'),
  'the browser’s back': (sunshine) => sunshine.page.goBack(),
};

test('E05-REQ-01, INV-6: the pill opens an empty field, and still reads the coordinates', async ({ sunshine }) => {
  await openNear(sunshine);
  await expect(sunshine.pill).toMatchAriaSnapshot(`
    - button "Search places"
    - paragraph: ${PLACE}
    - button "Settings"
  `);
  const pill = await boxOf(sunshine.pill);
  const settings = await boxOf(sunshine.settings);
  // Anywhere but on the button of the settings.
  for (const [x, y] of [[pill.x + 4, pill.y + 24], [pill.x + pill.width / 2, pill.y + 2], [settings.x - 2, pill.bottom - 2]] as const) {
    await sunshine.page.mouse.click(x, y);
    await expect(sunshine.field).toBeFocused();
    await expect(sunshine.field).toHaveValue('');
    await expect(sunshine.front).toHaveAccessibleName('Search');
    await sunshine.back.click();
    await expect(sunshine.front).toHaveCount(0);
  }
  await sunshine.settings.click();
  await expect(sunshine.front).toHaveAccessibleName('Settings');
  await sunshine.back.click();
  await sunshine.openSearch.focus();
  await sunshine.page.keyboard.press('Enter');
  await expect(sunshine.field).toBeFocused();
  // On a phone, nothing else can be reached.
  await expect(sunshine.page.locator('main > :not([inert])')).toHaveCount(1);
});

for (const [width, height] of [[390, 844], [1280, 800]] as const) {
  for (const [way, leave] of Object.entries(WAYS)) {
    test(`E05-REQ-03: ${way} shows the map as it was at ${width} × ${height}`, async ({ sunshine }) => {
      await sunshine.page.setViewportSize({ width, height });
      await openNear(sunshine);
      await openSearch(sunshine);
      await sunshine.searchFor('lau');
      await leave(sunshine);
      await expect(sunshine.front).toHaveCount(0);
      await expect(sunshine.coordinates).toHaveText(PLACE);
      await expect(sunshine.openSearch).toBeFocused();
      expect(await sunshine.zoom()).toBeCloseTo(14, 1);
      await openSearch(sunshine);
      await expect(sunshine.field).toHaveValue('');
    });
  }
}

test('E05-REQ-04: `Clear` empties the field, and is there only while there is text', async ({ sunshine }) => {
  await openNear(sunshine);
  await openSearch(sunshine);
  const clear = sunshine.front.getByRole('button', { name: 'Clear', exact: true });
  await expect(clear).toHaveCount(0);
  await sunshine.searchFor('lau');
  await clear.click();
  await expect(sunshine.field).toHaveValue('');
  await expect(sunshine.field).toBeFocused();
  await expect(clear).toHaveCount(0);
  await expect(sunshine.entries).toHaveCount(0);
});

test('E05-REQ-05: another size of the window keeps the text and its list, and asks for nothing', async ({ sunshine }) => {
  await openNear(sunshine);
  await openSearch(sunshine);
  await sunshine.searchFor('lau');
  const entries = await entriesOf(sunshine);
  for (const [width, height] of [[844, 390], [1280, 800], [390, 844]] as const) {
    await sunshine.page.setViewportSize({ width, height });
    await sunshine.page.waitForTimeout(PAUSE);
    await expect(sunshine.field).toHaveValue('lau');
    expect(await entriesOf(sunshine)).toEqual(entries);
  }
  expect(sunshine.searches.length).toBe(1);
});

test.describe('in a browser set to German', () => {
  test.use({ locale: 'de-CH' });

  test('E05-REQ-08, E05-REQ-14, E05-REQ-34: one request after a pause, with nothing but the four things', async ({ sunshine }) => {
    sunshine.answerSearch = () => ({ text: answerTo('lauterbrunnen') });
    await openNear(sunshine);
    await openSearch(sunshine);
    await sunshine.field.pressSequentially('la');
    await sunshine.page.waitForTimeout(PAUSE);
    expect(sunshine.searches).toEqual([]);
    await sunshine.field.fill('');
    // In the page, where a slow computer holds up the letters and the pause alike.
    await sunshine.field.evaluate(async (field: HTMLInputElement) => {
      for (const letter of ' Lauter  BRUNNEN ') {
        field.value += letter;
        field.dispatchEvent(new Event('input', { bubbles: true }));
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
    });
    await expect(sunshine.found('Lauterbrunnen')).toBeVisible();
    await sunshine.page.waitForTimeout(PAUSE);
    expect(sunshine.searches.map(({ question }) => [...question])).toEqual([
      [['q', 'lauter brunnen'], ['lat', '46.6'], ['lon', '8.0'], ['limit', '10'], ['lang', 'default']],
    ]);
    expect(sunshine.searches[0]?.headers.cookie).toBeUndefined();
    expect(sunshine.searches[0]?.headers.referer).toBe('http://localhost:4173/');
    expect(sunshine.others).toEqual([]);
  });
});

test('E05-REQ-08: Enter asks without the pause', ALONE, async ({ sunshine }) => {
  const questions = await noteQuestions(sunshine);
  await openNear(sunshine);
  await openSearch(sunshine);
  for (const text of ['lau', 'laut', 'laute']) {
    await sunshine.field.fill(text);
    await sunshine.page.keyboard.press('Enter');
    // Until the gate lets the next one through at once.
    await sunshine.page.waitForTimeout(PAUSE + 100);
  }
  const waited = (await questions()).map(({ typed, start }) => start - typed);
  expect(waited.length).toBe(3);
  // The pause is 400 ms.
  expect(Math.min(...waited)).toBeLessThan(400);
});

test('E05-REQ-09, E05-REQ-35, INV-4: ten letters bring one request at a time, and never an old answer', async ({ sunshine }) => {
  const place = (name: string) => result(7.9, 46.6, { name, osm_type: 'N', osm_id: name.length });
  sunshine.answerSearch = (text) => ({ delay: 700, text: answerOf([place(text)]) });
  const questions = await noteQuestions(sunshine);
  await openNear(sunshine);
  await openSearch(sunshine);
  let shown: string | undefined;
  for (const letter of 'lauterbrun') {
    await sunshine.field.press(letter);
    await sunshine.page.waitForTimeout(letter === 'e' ? 1500 : 450);
    const typed = await sunshine.field.inputValue();
    [shown] = (await entriesOf(sunshine)).map(([title]) => title as string);
    if (shown) expect(shown).toBe(typed);
  }
  await expect(sunshine.found('lauterbrun')).toBeVisible();
  const asked = await questions();
  expect(asked.length).toBeGreaterThan(1);
  asked.forEach(({ start }, i) => {
    const before = asked[i - 1];
    if (!before) return;
    expect(start - before.start).toBeGreaterThanOrEqual(1000);
    expect(start).toBeGreaterThanOrEqual(before.end ?? Number.POSITIVE_INFINITY);
  });
});

test('E05-REQ-10, E05-REQ-11, E05-REQ-12, E05-REQ-36: the page says what goes on, and asks again with the network', async ({ sunshine }) => {
  sunshine.answerSearch = () => ({ hang: true });
  await openNear(sunshine);
  await openSearch(sunshine);
  await expect(status(sunshine)).toHaveText('');
  await sunshine.field.fill('lauterbrunnen');
  await expect(status(sunshine)).toHaveText('Searching…');
  // The page says so before the request has reached the test.
  await expect.poll(() => sunshine.searches.length).toBe(1);

  sunshine.answerSearch = () => ({ hangUp: true });
  await sunshine.field.fill('lauterbrunne');
  await expect(status(sunshine)).toHaveText(`${FAILED}No places found`);
  await sunshine.page.keyboard.press('Enter');
  await sunshine.page.waitForTimeout(3000);
  expect(sunshine.searches.length).toBe(2);

  await sunshine.page.context().setOffline(true);
  await expect(status(sunshine)).toHaveText(`${OFFLINE}No places found`);
  await sunshine.page.waitForTimeout(PAUSE);
  sunshine.answerSearch = () => ({});
  await sunshine.page.context().setOffline(false);
  await expect(sunshine.found('Lauterbrunnen')).toBeVisible();
  // For a screen reader alone, which would not hear the list come.
  const count = await sunshine.entries.count();
  await expect(status(sunshine)).toHaveText(count === 1 ? '1 place found' : `${count} places found`);
  await expect(status(sunshine).locator('.quiet')).toHaveCount(1);
  expect(sunshine.searches.length).toBe(3);

  await sunshine.field.fill('xyzxyz');
  await expect(status(sunshine)).toHaveText('No places found');
  await expect(sunshine.entries).toHaveCount(0);
});

for (const [what, answer] of [
  ['an answer 503', { status: 503 }],
  ['an answer 429 with a pause of 3 s', { status: 429, headers: { 'Retry-After': '3', 'Access-Control-Expose-Headers': 'Retry-After' } }],
  ['an answer that is no JSON', { text: '<html>' }],
  ['an answer that is something else', { text: '{"error":"?"}' }],
] as const) {
  test(`E05-REQ-35, E05-REQ-11: ${what} is a failed request`, async ({ sunshine }) => {
    sunshine.answerSearch = () => answer;
    await openNear(sunshine);
    await openSearch(sunshine);
    await sunshine.field.fill('lauterbrunnen');
    await expect(status(sunshine)).toHaveText(`${FAILED}No places found`);
    sunshine.answerSearch = () => ({});
    await sunshine.field.fill('lauterbrunne');
    await expect(sunshine.found('Lauterbrunnen')).toBeVisible();
    const starts = sunshine.searches.map(({ start }) => start) as [number, number];
    if ('headers' in answer) expect(starts[1] - starts[0]).toBeGreaterThan(2950);
    expect(starts.length).toBe(2);
  });
}

test('E05-REQ-13, E05-REQ-15, E05-REQ-16, E05-REQ-17: the list for `lau`, in Photon’s order, with its source', async ({ sunshine }) => {
  await openNear(sunshine);
  await openSearch(sunshine);
  await sunshine.searchFor('lau');
  expect(await entriesOf(sunshine)).toEqual([
    ['Lauterbrunnen', 'village · Bern/Berne, CH', '4.6 km'],
    ['Lauberhorn', 'peak · Grindelwald, Bern/Berne, CH', '1.9 km'],
    ['Lauteraarhorn', 'peak · Guttannen, Bern/Berne, CH', '13 km'],
    ['Lauteraar Rothörner', 'peak · Guttannen, Bern/Berne, CH', '15 km'],
    ['Lauperswil', 'village · Bern/Berne, CH', '46 km'],
    ['Lauteraargletscher', 'glacier · Guttannen, Bern/Berne, CH', '15 km'],
    ['Laufkraftwerk am Schiffahrtskanal - EW Zentrale', 'building · Interlaken, Bern/Berne, CH', '14 km'],
    ['Lauteraarhütte', 'alpine hut · Guttannen, Bern/Berne, CH', '20 km'],
  ]);
  await expect(sunshine.found('Lauberhorn')).toHaveAccessibleName('Lauberhorn peak · Grindelwald, Bern/Berne, CH 1.9 km');
  const line = sunshine.searchPage.locator('.found > p');
  await expect(line).toHaveText('Search: Photon by komoot, © OpenStreetMap contributors');
  await expect(line.getByRole('link')).toHaveText(['Photon', 'OpenStreetMap']);
  for (const [name, to] of [['Photon', 'https://photon.komoot.io'], ['OpenStreetMap', 'https://www.openstreetmap.org/copyright']] as const) {
    await expect(line.getByRole('link', { name })).toHaveAttribute('href', to);
    await expect(line.getByRole('link', { name })).toHaveAttribute('target', '_blank');
  }
  await sunshine.field.fill('');
  await expect(line).toHaveCount(0);
});

test('E05-REQ-13, E05-REQ-15: a street, a house without a name, and a place that the map doesn’t show', async ({ sunshine }) => {
  const at = { osm_type: 'W', street: 'Dorfstrasse', city: 'Wengen', countrycode: 'CH' };
  sunshine.answerSearch = () => ({
    text: answerOf([
      result(7.9641, 46.58, { ...at, osm_id: 1, osm_key: 'highway', osm_value: 'residential', type: 'street', name: 'Dorfstrasse' }),
      result(7.9645, 46.58, { ...at, osm_id: 2, osm_key: 'building', osm_value: 'house', type: 'house', housenumber: '7' }),
      result(7.97, 89, { ...at, osm_id: 3, name: 'Dorf am Pol' }),
    ]),
  });
  await openNear(sunshine);
  await openSearch(sunshine);
  await sunshine.searchFor('dorfstrasse');
  expect(await entriesOf(sunshine)).toEqual([
    ['Dorfstrasse', 'street · Wengen, CH', '10 m'],
    ['Dorfstrasse 7', 'address · Wengen, CH', '40 m'],
  ]);
});

test('E05-REQ-18: `Sources and licences` names the search', async ({ sunshine }) => {
  await openNear(sunshine);
  await sunshine.settings.click();
  await sunshine.entry('Sources and licences').click();
  await expect(sunshine.front.locator('p').filter({ hasText: 'Search:' })).toHaveText('Search: Photon by komoot, © OpenStreetMap contributors');
});

test('E05-REQ-19, E05-REQ-21: typed coordinates are one entry, without a request, and lead there', async ({ sunshine }) => {
  await openNear(sunshine);
  await openSearch(sunshine);
  for (const [typed, distance] of [
    ["2'632'479 1'170'652", '14 km'],
    ['-33.8568, 151.2153', '16628 km'],
    ['46°35′37.9″N 7°54′28.1″E', '4.6 km'],
  ] as const) {
    await sunshine.field.fill(`  ${typed} `);
    await expect.poll(() => entriesOf(sunshine)).toEqual([[typed, 'coordinates', distance]]);
    await sunshine.page.waitForTimeout(PAUSE);
  }
  await sunshine.entries.getByRole('button').click();
  await expect(sunshine.front).toHaveCount(0);
  await expect(sunshine.coordinates).toHaveText('46.5939° N, 7.9078° E');
  // The key that searches leads there, too: there is nothing else to choose.
  await openSearch(sunshine);
  await sunshine.field.fill('46.4985, 7.7268');
  await expect(sunshine.entries).toHaveCount(1);
  await sunshine.field.press('Enter');
  await expect(sunshine.front).toHaveCount(0);
  await expect(sunshine.coordinates).toHaveText('46.4985° N, 7.7268° E');
  expect(sunshine.searches).toEqual([]);
});

test('E05-REQ-21, E05-REQ-22, E05-REQ-23: a choice shows the place at once, with the same time and switch', async ({ sunshine }) => {
  await sunshine.openAt('2026-06-21T10:15:00Z', { ...WENGEN, zoom: 9, settings: { overlay: true } });
  const time = await sunshine.time.innerText();
  // The map still glides when the search opens and the choice comes.
  await sunshine.fingers([(t) => [195 + 150 * t, 300]], 6, 0);
  await sunshine.openSearch.click();
  await sunshine.searchFor('oeschinensee');
  const isThere = sunshine.page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        document.querySelector('.found button')?.addEventListener('click', () => {
          requestAnimationFrame(() => requestAnimationFrame(() => resolve(document.querySelector('.coordinates')?.textContent ?? '')));
        });
      }),
  );
  await sunshine.found('Oeschinensee').click();
  expect(await isThere).toBe('46.4985° N, 7.7268° E');
  await expect(sunshine.front).toHaveCount(0);
  await expect(sunshine.openSearch).toBeFocused();
  await sunshine.rest();
  await expect(sunshine.coordinates).toHaveText('46.4985° N, 7.7268° E');
  expect(await sunshine.zoom()).toBeCloseTo(13, 1);
  await expect(sunshine.time).toHaveText(time);
  await expect(sunshine.page.getByRole('switch', { name: 'Sun and shade' })).toBeChecked();
});

test('E05-REQ-22: a large place is seen from zoom 12', async ({ sunshine }) => {
  await openNear(sunshine);
  await openSearch(sunshine);
  await sunshine.searchFor('lauterbrunnen');
  await sunshine.found('Lauterbrunnen').click();
  await expect(sunshine.coordinates).toHaveText('46.5939° N, 7.9078° E');
  expect(await sunshine.zoom()).toBeCloseTo(12, 1);
});

for (const [width, height] of [[840, 600], [1280, 800], [1920, 1080]] as const) {
  test(`E05-REQ-02, E05-REQ-38: at ${width} × ${height} the pill grows to a card over a map that can be used`, async ({ sunshine }) => {
    await sunshine.page.setViewportSize({ width, height });
    await openNear(sunshine);
    const pill = await boxOf(sunshine.pill);
    await openSearch(sunshine);
    const card = () => boxOf(sunshine.searchPage);
    expect(await card()).toMatchObject({ x: pill.x, y: pill.y, height: 48, width: Math.min(400, width / 2 - 48) });
    const map = await boxOf(sunshine.map);
    expect([map.x, map.width]).toEqual([0, width]);
    await expect(sunshine.pill).toBeHidden();

    for (const text of ['oeschinensee', 'lau']) {
      await sunshine.searchFor(text);
      await sunshine.rest();
      const [list, line, crosshair, panel] = [
        await card(), await boxOf(sunshine.information), await boxOf(sunshine.page.locator('.crosshair')), await boxOf(sunshine.ridge),
      ];
      expect(line.y - list.bottom).toBeCloseTo(8, 0);
      expect(list.right).toBeLessThanOrEqual(crosshair.x + 12 - 24);
      expect(line.bottom).toBeLessThan(panel.y);
      await expect(sunshine.information).toBeInViewport({ ratio: 1 });
    }
    // Its list scrolls under the field.
    await sunshine.entries.last().scrollIntoViewIfNeeded();
    await expect(sunshine.entries.last()).toBeInViewport({ ratio: 1 });
    await expect(sunshine.field).toBeInViewport({ ratio: 1 });

    await sunshine.fingers([(t) => [width - 200 - 100 * t, height / 4]]);
    await sunshine.rest();
    expect((await sunshine.position()).lon).toBeCloseTo(WENGEN.lon + (100 * 360) / (512 * 2 ** 14), 3);
    await expect(sunshine.field).toHaveValue('lau');
    expect((await entriesOf(sunshine))[0]).toEqual(['Lauterbrunnen', 'village · Bern/Berne, CH', '4.6 km']);
    await sunshine.information.click();
    await expect(sunshine.card).toBeVisible();
    await sunshine.information.click();
    await sunshine.back.click();
    await expect(sunshine.pill).toBeVisible();
    await expect.poll(async () => (await boxOf(sunshine.information)).y).toBe(80);
  });
}

test('E05-REQ-02, LOOK-4: with reduced motion, the card is there and gone at once', async ({ sunshine }) => {
  await sunshine.page.setViewportSize({ width: 1280, height: 800 });
  await openNear(sunshine);
  await sunshine.page.evaluate(() => document.addEventListener('transitionrun', () => performance.mark('motion')));
  const motions = () => sunshine.page.evaluate(() => performance.getEntriesByName('motion').length);
  const openAndClose = async () => {
    await sunshine.openSearch.click();
    await sunshine.rest();
    await expect(sunshine.searchPage).toBeVisible();
    await sunshine.back.click();
    await sunshine.rest();
  };
  await openAndClose();
  const before = await motions();
  expect(before).toBeGreaterThan(0);
  await sunshine.reduceMotion();
  await openAndClose();
  expect(await motions()).toBe(before);
  await expect(sunshine.searchPage).toBeHidden();
});

test('E05-REQ-02, INFO-10: the line to the sun ends before the open search, and nowhere else before it', async ({ sunshine }) => {
  await sunshine.page.setViewportSize({ width: 1000, height: 700 });
  // The sun stands in the west.
  await sunshine.openAt('2025-06-21T18:30:00+02:00');
  const disc = sunshine.sunLine.locator('.disc');
  const before = await boxOf(disc);
  await openSearch(sunshine);
  await sunshine.searchFor('lau');
  await sunshine.rest();
  const search = await boxOf(sunshine.searchPage);
  expect(overlap(before, search)).toBe(true);
  expect((await disc.count()) > 0 && overlap(await boxOf(disc), search)).toBe(false);
  await sunshine.back.click();
  await sunshine.rest();
  expect(await boxOf(disc)).toEqual(before);
});

test('E05-REQ-02: of the settings and the search only one is open, and one step leads back to the map', async ({ sunshine }) => {
  await sunshine.page.setViewportSize({ width: 1280, height: 800 });
  await openNear(sunshine);
  await openSearch(sunshine);
  await sunshine.settings.click();
  await expect(sunshine.front).toHaveAccessibleName('Settings');
  await expect(sunshine.front.getByRole('heading', { level: 1 })).toBeFocused();
  await expect(sunshine.searchPage).toBeHidden();
  await sunshine.entry('Sources and licences').click();
  await expect(sunshine.front).toHaveAccessibleName('Sources and licences');
  await sunshine.openSearch.click();
  await expect(sunshine.front).toHaveCount(1);
  await expect(sunshine.front).toHaveAccessibleName('Search');
  await expect(sunshine.field).toBeFocused();
  await sunshine.page.waitForTimeout(300);
  await sunshine.page.goBack();
  await expect(sunshine.front).toHaveCount(0);
  await expect(sunshine.openSearch).toBeFocused();
  await sunshine.settings.click();
  await sunshine.openSearch.click();
  await sunshine.settings.click();
  await expect(sunshine.front).toHaveAccessibleName('Settings');
  await sunshine.back.click();
  await expect(sunshine.front).toHaveCount(0);
});

test.describe('on a screen with 2.625 pixels for each point', () => {
  test.use({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625 });

  test('E05-REQ-40: the map reaches the last column of pixels', async ({ sunshine }) => {
    await sunshine.page.addInitScript(() => {
      document.addEventListener('DOMContentLoaded', () => {
        // Q's phone: 1080 × 2400 pixels.
        Object.assign(document.body.style, { right: 'auto', bottom: 'auto', width: '411.43px', height: '914.29px' });
      });
    });
    await openNear(sunshine);
    await sunshine.tilesArrive();
    const crosshair = await boxOf(sunshine.page.locator('.crosshair'));
    expect(crosshair.x + 12).toBeCloseTo(411.43 / 2, 1);
    const canvas = await boxOf(sunshine.page.locator('.map canvas'));
    expect(canvas.right).toBeGreaterThanOrEqual(411.43);
    expect(canvas.bottom).toBeGreaterThanOrEqual(914.29);
    const picture = await sunshine.page.screenshot();
    const columns = await sunshine.page.evaluate(async (base64) => {
      const image = await createImageBitmap(new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))]));
      const context = new OffscreenCanvas(3, 1).getContext('2d') as OffscreenCanvasRenderingContext2D;
      context.drawImage(image, -1077, -700);
      const { data } = context.getImageData(0, 0, 3, 1);
      return [0, 4, 8].map((at) => [...data.slice(at, at + 3)]);
    }, picture.toString('base64'));
    // The last three of the 1080 have the colour of the tile.
    expect(columns[2]).toEqual(columns[0]);
    expect(columns[2]).not.toEqual([0xe1, 0xe6, 0xeb]);
  });
});

for (const { width, height, covered, percents } of WINDOWS) {
  for (const percent of percents) {
    test(`E05-REQ-37, INV-6: the search at ${width} × ${height} and ${percent} %, also above the keyboard`, async ({ sunshine }) => {
      await sunshine.page.setViewportSize({ width, height });
      await openNear(sunshine);
      await dress(sunshine, covered, percent);
      await openSearch(sunshine);
      const cut = () =>
        sunshine.searchPage.evaluate((page) =>
          [...page.querySelectorAll('.query, .typed span, .found button, .found p, .found small')]
            .filter((part) => part.scrollWidth > part.clientWidth + 1 && getComputedStyle(part).display !== 'inline')
            .map((part) => part.textContent),
        );
      expect(await cut()).toEqual([]);
      await sunshine.searchFor('lau');
      expect(await cut()).toEqual([]);
      // The one of a tablet on its side covers about half of the window.
      const keyboard = Math.round(height * (width >= 840 && height >= 480 ? 0.5 : 0.4));
      await sunshine.searchPage.evaluate((page, pt) => page.style.setProperty('--keyboard', `${pt}px`), keyboard);
      const field = await boxOf(sunshine.field);
      for (const entry of await sunshine.entries.getByRole('button').all()) {
        await entry.focus();
        await entry.evaluate((element) => element.scrollIntoView({ block: 'end' }));
        const box = await boxOf(entry);
        expect(box.height).toBeGreaterThanOrEqual(48);
        expect(box.bottom).toBeLessThanOrEqual(height - Math.max(keyboard, covered[2]) + 1);
        // Its last line at least stands between the field and the keyboard.
        expect(box.bottom).toBeGreaterThan(field.bottom);
      }
      for (const button of await sunshine.searchPage.locator('.query button').all()) {
        const box = await boxOf(button);
        expect([box.width, box.height]).toEqual([48, 48]);
      }
    });
  }
}

test('E05-REQ-37: the picture’s look', async ({ sunshine }) => {
  await openNear(sunshine);
  await openSearch(sunshine);
  await sunshine.searchFor('oeschinensee');
  const query = await boxOf(sunshine.searchPage.locator('.query'));
  expect(query).toMatchObject({ x: 12, y: 12, width: 366, height: 48 });
  const entry = await boxOf(sunshine.entries.first());
  expect([entry.x, entry.width]).toEqual([20, 350]);
  expect(entry.height).toBeGreaterThanOrEqual(56);
});

for (const format of ['Decimal', 'Degrees, minutes, seconds', 'Swiss grid LV95']) {
  for (const { width, height, covered, percents } of WINDOWS) {
    test(`E05-REQ-37: the pill at ${width} × ${height} shows ${format} whole`, async ({ sunshine }) => {
      await sunshine.page.setViewportSize({ width, height });
      await sunshine.remember({ settings: { coordinates: format }, view: WENGEN });
      await sunshine.open();
      for (const percent of percents) {
        await dress(sunshine, covered, percent);
        await sunshine.frames(3);
        const [pill, text, settings] = [await boxOf(sunshine.pill), await boxOf(sunshine.coordinates), await boxOf(sunshine.settings)];
        const inside = await sunshine.coordinates.evaluate((element) => {
          const range = document.createRange();
          range.selectNodeContents(element);
          const { left, right, top, bottom } = range.getBoundingClientRect();
          return { x: left, y: top, right, bottom, width: right - left, height: bottom - top };
        });
        expect(inside.x).toBeGreaterThanOrEqual(pill.x);
        expect(inside.right).toBeLessThanOrEqual(pill.right + 0.01);
        expect(inside.bottom).toBeLessThanOrEqual(pill.bottom);
        expect(overlap(inside, settings)).toBe(false);
        expect(text.right).toBeLessThanOrEqual(width - 12);
      }
    });
  }
}
