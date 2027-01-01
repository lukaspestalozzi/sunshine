import type { Locator } from '@playwright/test';
import type { MapPage } from './map-page.ts';
import { colour, size, styles } from './design.ts';
import { expect, test } from './test.ts';

const ALPS = '46.8182° N, 8.2275° E';

const page = (sunshine: MapPage, name: string) => sunshine.front.and(sunshine.page.getByRole('region', { name, exact: true }));
const box = async (locator: Locator) => {
  const place = await locator.boundingBox();
  if (!place) throw new Error(`Not on the screen: ${locator}`);
  return place;
};

test('E02-REQ-01, E02-REQ-07, E02-REQ-17: `Settings` opens the page with the entries of CFG-1 and their values', async ({ sunshine }) => {
  await sunshine.openMap();
  await sunshine.settings.click();
  await expect(page(sunshine, 'Settings')).toMatchAriaSnapshot(`
    - region "Settings":
      - /children: equal
      - button "Back"
      - heading "Settings" [level=1]
      - heading "Display" [level=2]
      - button "Coordinates Decimal"
      - switch "Keep screen on" [checked=false]
      - heading "Map" [level=2]
      - button "Start at Last view"
      - slider "Overlay opacity": "4"
      - heading "Calculation" [level=2]
      - button "Shade resolution Normal"
      - heading "Storage" [level=2]
      - button "Reuse searches for 30 days"
      - button "Clear saved places"
      - status
      - heading "Debug" [level=2]
      - switch "Timings" [checked=false]
      - switch "Tiles" [checked=false]
      - switch "Day state" [checked=false]
      - switch "Agreement check" [checked=false]
      - heading "About" [level=2]
      - paragraph: /^Sunshine \\d+\\.\\d+\\.\\d+$/
      - paragraph:
        - 'link "Licence: Apache-2.0"'
      - button "Sources and licences"
  `);
  // On a phone, nothing else can be reached.
  await expect(sunshine.page.locator('main > :not([inert])')).toHaveCount(1);
  await expect(page(sunshine, 'Settings')).toBeInViewport({ ratio: 1 });
  await expect(sunshine.page.getByRole('link', { name: 'Licence: Apache-2.0' })).toHaveAttribute('href', 'https://www.apache.org/licenses/LICENSE-2.0');
});

for (const [width, height] of [[390, 844], [844, 390]] as const) {
  test(`E02-REQ-02: at ${width} × ${height} a page fills the window`, async ({ sunshine }) => {
    await sunshine.page.setViewportSize({ width, height });
    await sunshine.openMap();
    await sunshine.settings.click();
    await expect.poll(() => box(page(sunshine, 'Settings'))).toEqual({ x: 0, y: 0, width, height });
    const shown = await sunshine.page.evaluate(([w, h]) => {
      const points = [0.05, 0.5, 0.95].flatMap((x) => [0.05, 0.5, 0.95].map((y) => [x * w, y * h] as const));
      return points.every(([x, y]) => document.elementFromPoint(x, y)?.closest('.page'));
    }, [width, height] as const);
    expect(shown).toBe(true);
  });
}

for (const [width, height] of [[840, 900], [1280, 800], [840, 480]] as const) {
  test(`E02-REQ-02, INV-3: at ${width} × ${height} the map stays usable beside the page`, async ({ sunshine }) => {
    await sunshine.page.setViewportSize({ width, height });
    await sunshine.openMap();
    await expect(sunshine.altitude).toHaveText(/ m$/);
    await sunshine.settings.click();
    const map = { x: 0, y: 0, width: width - 400, height };
    await expect.poll(() => box(page(sunshine, 'Settings'))).toEqual({ x: map.width, y: 0, width: 400, height });
    await sunshine.rest();
    expect(await box(sunshine.map)).toEqual(map);
    // The layout stays the wide one, and what floats on the map stands at its edges.
    const crosshair = await box(sunshine.page.locator('.crosshair'));
    expect([crosshair.x + 12, crosshair.y + 12]).toEqual([map.width / 2, height * 0.4]);
    const button = await box(sunshine.settings);
    expect([button.x + button.width, button.y]).toEqual([map.width - 24, 24]);
    const [pill, label] = [await box(sunshine.pill), await box(sunshine.label)];
    expect(pill.x + pill.width).toBeLessThan(button.x);
    if (height > 480) expect(label.x - map.width / 2).toBeCloseTo(15, 0);
    else {
      // The map is narrow and low: the label stands below the crosshair, beside the location button. So it begins further to the left, clear of the ring.
      const location = await box(sunshine.location);
      expect(label.x).toBeLessThan(map.width / 2 + 15);
      expect(label.x + label.width).toBeLessThan(location.x);
      expect(label.y - height * 0.4).toBeCloseTo(13, 0);
    }

    // The place under the crosshair is the same, on the map, too.
    await expect(sunshine.coordinates).toHaveText(ALPS);
    const before = await sunshine.position();
    await sunshine.tap(map.width / 2, height * 0.4);
    await sunshine.rest();
    await sunshine.rest();
    await expect(sunshine.coordinates).toHaveText(ALPS);
    await sunshine.fingers([(t) => [300 - 100 * t, height / 2]]);
    await sunshine.rest();
    expect((await sunshine.position()).lon).toBeCloseTo(before.lon + (100 * 360) / (512 * 1024), 3);
    await expect(sunshine.altitude).toHaveText(/ m$/);
    await sunshine.map.focus();
    await sunshine.page.keyboard.press('+');
    await sunshine.rest();
    await expect(page(sunshine, 'Settings')).toBeVisible();

    await sunshine.back.click();
    await expect.poll(() => box(sunshine.map)).toEqual({ x: 0, y: 0, width, height });
    const centre = await box(sunshine.page.locator('.crosshair'));
    expect(centre.x + 12).toBe(width / 2);
  });
}

/** The ways back of the website (VIEW-2, SITE-3, SITE-4). */
const WAYS: Record<string, (sunshine: MapPage) => Promise<unknown>> = {
  'the button of the page': (sunshine) => sunshine.back.click(),
  Escape: (sunshine) => sunshine.page.keyboard.press('Escape'),
  'the browser’s back': (sunshine) => sunshine.page.goBack(),
};

for (const [way, goBack] of Object.entries(WAYS)) {
  for (const [width, height] of [[390, 844], [1280, 800]] as const) {
    test(`E02-REQ-03: ${way} leads up one level at ${width} × ${height}, and the focus follows`, async ({ sunshine }) => {
      await sunshine.page.setViewportSize({ width, height });
      await sunshine.openMap();
      await sunshine.settings.click();
      await expect(page(sunshine, 'Settings').getByRole('heading', { level: 1 })).toBeFocused();
      const sources = sunshine.entry('Sources and licences');
      await sources.click();
      await expect(page(sunshine, 'Sources and licences').getByRole('heading', { level: 1 })).toBeFocused();
      await expect(page(sunshine, 'Settings')).toHaveCount(0);
      await goBack(sunshine);
      await expect(page(sunshine, 'Sources and licences')).toHaveCount(0);
      await expect(sources).toBeFocused();
      await goBack(sunshine);
      await expect(page(sunshine, 'Settings')).toHaveCount(0);
      await expect(sunshine.settings).toBeFocused();
      await expect(sunshine.coordinates).toHaveText(ALPS);
    });
  }
}

const DIALOG_WAYS: Record<string, (sunshine: MapPage) => Promise<unknown>> = {
  '`Cancel`': (sunshine) => sunshine.page.getByRole('button', { name: 'Cancel' }).click(),
  Escape: (sunshine) => sunshine.page.keyboard.press('Escape'),
  'the browser’s back': (sunshine) => sunshine.page.goBack(),
  'a tap beside the dialog': (sunshine) => sunshine.page.mouse.click(12, 700),
};

for (const [way, goBack] of Object.entries(DIALOG_WAYS)) {
  test(`E02-REQ-03, E02-REQ-08: ${way} closes the dialog and changes nothing`, async ({ sunshine }) => {
    await sunshine.openMap();
    await sunshine.settings.click();
    // Twice, because the first way out must not leave anything behind.
    for (let i = 0; i < 2; i++) {
      await sunshine.entry('Coordinates').click();
      await expect(sunshine.page.getByRole('dialog', { name: 'Coordinates' })).toBeVisible();
      await expect(sunshine.page.getByRole('radio', { checked: true })).toBeFocused();
      await goBack(sunshine);
      await expect(sunshine.page.getByRole('dialog')).toHaveCount(0);
      await expect(sunshine.entry('Coordinates')).toBeFocused();
    }
    await expect(sunshine.entry('Coordinates')).toHaveText('CoordinatesDecimal');
    await sunshine.back.click();
    await expect(page(sunshine, 'Settings')).toHaveCount(0);
    await expect(sunshine.coordinates).toHaveText(ALPS);
  });
}

test('E02-REQ-03: going back quickly doesn’t leave the website', async ({ sunshine }) => {
  await sunshine.openMap();
  await sunshine.settings.click();
  await sunshine.back.evaluate((button: HTMLElement) => {
    for (let i = 0; i < 3; i++) button.click();
  });
  await expect(page(sunshine, 'Settings')).toHaveCount(0);
  await sunshine.rest();
  await expect(sunshine.coordinates).toHaveText(ALPS);
});

test('E02-REQ-03, SITE-3: the browser’s forward button opens the page again, and a reload is a launch', async ({ sunshine }) => {
  await sunshine.page.goto('about:blank');
  await sunshine.openMap();
  await sunshine.settings.click();
  await sunshine.page.goBack();
  await expect(page(sunshine, 'Settings')).toHaveCount(0);
  await sunshine.page.goForward();
  await expect(page(sunshine, 'Settings')).toBeVisible();
  await sunshine.entry('Sources and licences').click();
  await expect(page(sunshine, 'Sources and licences')).toBeVisible();

  await sunshine.page.reload();
  await expect(sunshine.coordinates).toHaveText(ALPS);
  await expect(sunshine.front).toHaveCount(0);
  await sunshine.rest();
  // The next step back leaves the website, without an empty one before it.
  await sunshine.page.goBack();
  await expect(sunshine.page).toHaveURL('about:blank');
});

test('E02-REQ-03: beside the panel, the button on the map leads to the settings, and the way back stays short', async ({ sunshine }) => {
  await sunshine.page.setViewportSize({ width: 1280, height: 800 });
  await sunshine.openMap();
  await sunshine.settings.click();
  await sunshine.settings.click();
  await expect(page(sunshine, 'Settings')).toBeVisible();
  await sunshine.entry('Sources and licences').click();
  await expect(page(sunshine, 'Sources and licences')).toBeVisible();
  await sunshine.settings.click();
  await expect(page(sunshine, 'Settings')).toBeVisible();
  await sunshine.back.click();
  await expect(sunshine.front).toHaveCount(0);
});

test('E02-REQ-04: the map is as it was left, with its zoom and the open card', async ({ sunshine }) => {
  await sunshine.openMap();
  await sunshine.fingers([(t) => [300 - 200 * t, 500 - 100 * t]]);
  await sunshine.map.focus();
  await sunshine.page.keyboard.press('+');
  await sunshine.information.click();
  await sunshine.rest();
  const view = await sunshine.coordinates.innerText();
  const zoom = await sunshine.zoom();
  const requests = sunshine.maps.requests.length;
  await sunshine.settings.click();
  await sunshine.entry('Sources and licences').click();
  // Keys move the map no longer.
  await sunshine.page.keyboard.press('ArrowRight');
  await sunshine.page.keyboard.press('+');
  await sunshine.back.click();
  await expect(page(sunshine, 'Settings')).toBeVisible();
  await sunshine.back.click();
  await expect(sunshine.card).toBeVisible();
  await sunshine.rest();
  expect(await sunshine.coordinates.innerText()).toBe(view);
  expect(sunshine.maps.requests.length).toBe(requests);
  expect(await sunshine.zoom()).toBeCloseTo(zoom, 2);
});

test('E02-REQ-05: a new shape of the window keeps the page, its place and the dialog', async ({ sunshine }) => {
  await sunshine.openMap();
  await sunshine.settings.click();
  await sunshine.entry('Sources and licences').click();
  const sources = page(sunshine, 'Sources and licences');
  const notice = sources.getByText('preact 11', { exact: false }).first();
  await notice.click();
  await notice.scrollIntoViewIfNeeded();
  const isOpen = () => notice.evaluate((element) => element.closest('details')?.open);
  expect(await isOpen()).toBe(true);
  for (const [width, height] of [[844, 390], [1280, 800], [840, 900], [440, 900], [390, 844]] as const) {
    await sunshine.page.setViewportSize({ width, height });
    await expect(sources).toBeVisible();
    await sunshine.frames(3);
    expect(await isOpen()).toBe(true);
    expect(await sources.evaluate((element) => element.scrollTop)).toBeGreaterThan(200);
    // The crosshair belongs to the layout, also behind the page.
    const isWide = width >= 840 && height >= 480;
    const top = height < 480 ? 112 : height * (isWide ? 0.4 : 0.41);
    const crosshair = await box(sunshine.page.locator('.crosshair'));
    expect(crosshair.x + 12).toBe((width - (isWide ? 400 : 0)) / 2);
    expect(crosshair.y + 12).toBeCloseTo(top, 1);
  }
  await sunshine.back.click();
  await sunshine.entry('Coordinates').click();
  const dialog = sunshine.page.getByRole('dialog', { name: 'Coordinates' });
  for (const [width, height] of [[844, 390], [1280, 800], [390, 844]] as const) {
    await sunshine.page.setViewportSize({ width, height });
    await expect(dialog).toBeInViewport({ ratio: 1 });
  }
});

test('E02-REQ-06, LOOK-4: a page is there within 300 ms and can be used at once, without motion where the user wants none', async ({ sunshine }) => {
  await sunshine.openMap();
  /** The time until every transition of a page has ended, and how many there were. */
  const watch = () =>
    sunshine.page.evaluate(async () => {
      await new Promise(requestAnimationFrame);
      const all = document.getAnimations();
      const longest = Math.max(0, ...all.map((animation) => Number(animation.effect?.getComputedTiming().endTime)));
      await Promise.all(all.map((animation) => animation.finished.catch(() => undefined)));
      return { count: all.length, longest };
    });
  await sunshine.settings.click();
  const opening = await watch();
  expect(opening.count).toBeGreaterThan(0);
  expect(opening.longest).toBeLessThanOrEqual(300);
  await sunshine.back.click();
  expect((await watch()).longest).toBeLessThanOrEqual(300);

  // A tap in the very next moment counts.
  await sunshine.page.evaluate(async () => {
    (document.querySelector('.open-settings') as HTMLElement).click();
    await new Promise(requestAnimationFrame);
    (document.querySelector('.page [role=switch]') as HTMLElement).click();
  });
  await expect(sunshine.switch('Keep screen on')).toBeChecked();
  await sunshine.page.keyboard.press('Escape');
  await expect(page(sunshine, 'Settings')).toHaveCount(0);

  await sunshine.page.emulateMedia({ reducedMotion: 'reduce' });
  await sunshine.settings.click();
  expect((await watch()).count).toBe(0);
  await expect(page(sunshine, 'Settings')).toBeVisible();
});

test('E02-REQ-27: page, switch and dialog look as DESIGN.md says', async ({ sunshine }) => {
  await sunshine.openMap();
  await sunshine.settings.click();
  const settings = page(sunshine, 'Settings');
  const looks = ['font-family', 'font-size', 'font-weight', 'line-height', 'color'];
  const text = (name: string, ink: string) => ({
    'font-family': expect.stringContaining('Atkinson Hyperlegible Next'),
    'font-size': size(name, 'fontSize'),
    'font-weight': size(name, 'fontWeight'),
    'line-height': size(name, 'lineHeight'),
    color: colour(ink),
  });
  expect(await styles(settings, ['background-color'])).toEqual({ 'background-color': colour('paper') });
  expect(await styles(settings.getByRole('heading', { level: 1 }), looks)).toEqual(text('headline', 'ink'));
  expect(await styles(settings.getByRole('heading', { name: 'Display' }), looks)).toEqual({ ...text('secondary', 'slate'), 'font-weight': '600' });
  const coordinates = sunshine.entry('Coordinates');
  expect(await styles(coordinates, looks)).toEqual(text('row', 'ink'));
  expect(await styles(coordinates.locator('small'), looks)).toEqual(text('secondary', 'slate'));

  const keep = sunshine.page.getByRole('switch', { name: 'Keep screen on' });
  expect(await styles(keep, ['border-top-width', 'border-top-color'])).toEqual({ 'border-top-width': '1px', 'border-top-color': colour('fog') });
  expect(await styles(coordinates, ['border-top-width'])).toEqual({ 'border-top-width': '0px' });
  const knob = () =>
    keep.locator('.switch').evaluate((element) => {
      const [own, inside] = [getComputedStyle(element), getComputedStyle(element, '::after')];
      const { width, height } = element.getBoundingClientRect();
      return { size: [width, height], back: own.backgroundColor, left: inside.left, knob: inside.backgroundColor, knobWidth: inside.width };
    });
  expect(await knob()).toEqual({ size: [48, 28], back: 'rgba(0, 0, 0, 0)', left: '4px', knob: colour('paper'), knobWidth: '16px' });
  await keep.click();
  expect(await knob()).toEqual({ size: [48, 28], back: colour('sun'), left: '24px', knob: colour('ink'), knobWidth: '16px' });

  await coordinates.click();
  const dialog = sunshine.page.getByRole('dialog', { name: 'Coordinates' });
  expect(await styles(dialog, ['background-color', 'border-radius'])).toEqual({ 'background-color': colour('paper'), 'border-radius': '20px' });
  expect(await dialog.evaluate((element) => getComputedStyle(element, '::backdrop').backgroundColor)).toBe('rgba(20, 32, 43, 0.4)');
  expect(await styles(dialog.getByRole('heading'), looks)).toEqual(text('headline', 'ink'));
  const place = await box(dialog);
  expect([place.x, place.width]).toEqual([24, 342]);
  expect(place.y + place.height / 2).toBeCloseTo(422, 0);
  const rings = await dialog.locator('.ring').evaluateAll((all) => all.map((ring) => getComputedStyle(ring).backgroundColor));
  expect(rings).toEqual([colour('sun'), 'rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0)']);
  await expect(dialog.getByRole('radio')).toHaveText([
    'Decimal46.8182° N, 8.2275° E',
    'Degrees, minutes, seconds46°49′05.5″ N, 8°13′39.0″ E',
    /^Swiss grid LV952'\d{3}'\d{3}, 1'\d{3}'\d{3}$/,
  ]);
});

for (const [width, height, covered] of [
  [390, 844, [47, 0, 34]],
  [844, 390, [0, 47, 21]],
  [1280, 800, [0, 0, 0]],
  [320, 568, [20, 0, 0]],
] as const) {
  for (const percent of [100, 200, 312]) {
    test(`E02-REQ-27, INV-6: at ${width} × ${height} and ${percent} % every control has 48 pt, and nothing is cut off`, async ({ sunshine }) => {
      const [top, side, bottom] = covered;
      await sunshine.page.setViewportSize({ width, height });
      await sunshine.openMap();
      await sunshine.page.evaluate((style) => {
        for (const [name, value] of Object.entries(style)) document.documentElement.style.setProperty(name, value);
      }, { 'font-size': `${percent}%`, '--inset-top': `${top}px`, '--inset-right': `${side}px`, '--inset-bottom': `${bottom}px`, '--inset-left': `${side}px` });
      /** What is wrong in a page or a dialog: in reach, big enough, inside of the free part of the window, and not cut. */
      const check = (surface: Locator, edges: { top: number; side: number; bottom: number }) =>
        surface.evaluate((element, free) => {
          const wrong: string[] = [];
          if (element.scrollWidth > element.clientWidth) wrong.push(`wider than the window: ${element.scrollWidth}`);
          for (const part of element.querySelectorAll<HTMLElement>('button, input, a, summary, p, h1, h2, small')) {
            // In a notice that is closed.
            if (!part.checkVisibility()) continue;
            const name = part.innerText || part.ariaLabel;
            part.scrollIntoView({ block: 'center' });
            const { left, right, top: above, bottom: below, width: wide, height: high } = part.getBoundingClientRect();
            if (left < free.side || right > innerWidth - free.side) wrong.push(`${name}: from ${left} to ${right}`);
            if (high < innerHeight / 2 && (above < free.top - 1 || below > innerHeight - free.bottom + 1)) wrong.push(`${name}: ${above} to ${below}`);
            if (part.scrollWidth > part.clientWidth + 1 && getComputedStyle(part).display !== 'inline') wrong.push(`${name}: cut off`);
            const least = part.matches('button, input, summary') ? 48 : part.matches('a') ? 24 : 0;
            // The whole row takes the tap.
            const row = part.matches('.action button') ? (part.closest('.action') as Element).getBoundingClientRect() : { width: wide, height: high };
            if (row.width < least || row.height < least) wrong.push(`${name}: ${row.width} × ${row.height}`);
          }
          return wrong;
        }, edges);
      const free = { top, side: width >= 840 && height >= 480 ? 0 : side, bottom };
      await sunshine.layers.click();
      const maps = sunshine.page.getByRole('dialog', { name: 'Map', exact: true });
      await expect(maps).toBeInViewport({ ratio: 1 });
      expect(await check(maps, free)).toEqual([]);
      await sunshine.page.keyboard.press('Escape');
      await expect(maps).toHaveCount(0);
      await sunshine.settings.click();
      await sunshine.rest();
      expect(await check(page(sunshine, 'Settings'), free)).toEqual([]);
      for (const name of ['Coordinates', 'Start at', 'Shade resolution', 'Reuse searches for']) {
        await sunshine.entry(name).click();
        const dialog = sunshine.page.getByRole('dialog', { name });
        await expect(dialog).toBeInViewport({ ratio: 1 });
        const place = await box(dialog);
        expect(place.y).toBeGreaterThanOrEqual(top);
        expect(place.y + place.height).toBeLessThanOrEqual(height - bottom);
        expect(await check(dialog, free)).toEqual([]);
        await sunshine.page.keyboard.press('Escape');
        await expect(dialog).toHaveCount(0);
      }
      await sunshine.choose('Shade resolution', 'Custom');
      await sunshine.entry('Custom resolution').click();
      await sunshine.rest();
      expect(await check(page(sunshine, 'Custom resolution'), free)).toEqual([]);
      await sunshine.page.keyboard.press('Escape');
      expect(await check(page(sunshine, 'Settings'), free)).toEqual([]);
      await sunshine.entry('Sources and licences').click();
      await sunshine.rest();
      const sources = page(sunshine, 'Sources and licences');
      await sources.getByText('preact 11').click();
      expect(await check(sources, free)).toEqual([]);
    });
  }
}

test('E02-REQ-27, SITE-4: everything can be done with the keyboard, and the focus is always seen', async ({ sunshine }) => {
  await sunshine.openMap();
  const { keyboard } = sunshine.page;
  const ring = { 'outline-style': 'solid', 'outline-width': '3px' };
  const isAt = async (control: Locator) => {
    await expect(control).toBeFocused();
    expect(await styles(control, Object.keys(ring))).toEqual(ring);
  };
  await keyboard.press('Tab');
  await keyboard.press('Tab');
  await expect(sunshine.openSearch).toBeFocused();
  // The ring stands around the whole pill.
  const outline = await sunshine.openSearch.evaluate((element) => getComputedStyle(element, '::after').outline);
  expect(outline).toContain('3px');
  await keyboard.press('Tab');
  await isAt(sunshine.settings);
  await keyboard.press('Enter');
  await expect(page(sunshine, 'Settings').getByRole('heading', { level: 1 })).toBeFocused();
  await keyboard.press('Tab');
  await isAt(sunshine.entry('Coordinates'));
  await keyboard.press('Enter');
  const option = (name: string) => sunshine.page.getByRole('radio', { name });
  await isAt(option('Decimal'));
  // An arrow moves the focus and chooses nothing.
  await keyboard.press('ArrowUp');
  await isAt(option('Swiss grid LV95'));
  await keyboard.press('ArrowDown');
  await isAt(option('Decimal'));
  await expect(option('Decimal')).toBeChecked();
  await keyboard.press('ArrowDown');
  await keyboard.press('Enter');
  await isAt(sunshine.entry('Coordinates'));
  await expect(sunshine.entry('Coordinates')).toHaveAccessibleName('Coordinates Degrees, minutes, seconds');
  await keyboard.press('Tab');
  await isAt(sunshine.switch('Keep screen on'));
  await keyboard.press('Space');
  await expect(sunshine.switch('Keep screen on')).toBeChecked();
  await keyboard.press('Escape');
  await isAt(sunshine.settings);
});

test('SITE-4: on the map alone, Escape stays the browser’s own, which may leave its full screen with it', async ({ sunshine }) => {
  await sunshine.openMap();
  await sunshine.page.evaluate(() => {
    const taken: boolean[] = [];
    Object.assign(window, { taken });
    window.addEventListener('keydown', (event) => taken.push(event.defaultPrevented));
  });
  await sunshine.settings.click();
  await sunshine.page.keyboard.press('Escape');
  await expect(sunshine.front).toHaveCount(0);
  await sunshine.page.keyboard.press('Escape');
  expect(await sunshine.page.evaluate(() => (window as unknown as { taken: boolean[] }).taken)).toEqual([true, false]);
});

for (const [width, height] of [[390, 844], [844, 390], [1280, 800]] as const) {
  test(`E02-REQ-27, SITE-4: at ${width} × ${height} no control hides under the header when the keyboard goes back to it`, async ({ sunshine }) => {
    await sunshine.page.setViewportSize({ width, height });
    await sunshine.openMap();
    await sunshine.settings.click();
    await sunshine.entry('Sources and licences').click();
    await expect(page(sunshine, 'Sources and licences')).toBeVisible();
    await sunshine.front.locator('summary').last().focus();
    const hidden = [];
    for (let isUp = true; isUp; ) {
      const { name, top, header } = await sunshine.front.evaluate((element) => {
        const control = document.activeElement as HTMLElement;
        const bottom = element.querySelector('header')?.getBoundingClientRect().bottom as number;
        return { name: control.closest('header') ? null : control.innerText, top: control.getBoundingClientRect().top, header: bottom };
      });
      isUp = name !== null;
      if (isUp && top < header) hidden.push([name, top, header]);
      await sunshine.page.keyboard.press('Shift+Tab');
    }
    expect(hidden).toEqual([]);
  });
}

test('E02-REQ-27: a page doesn’t scroll back to its control with the focus when the window gets the focus again', async ({ sunshine }) => {
  await sunshine.page.setViewportSize({ width: 411, height: 500 });
  await sunshine.open();
  await sunshine.settings.click();
  await sunshine.page.keyboard.press('Tab');
  const focused = sunshine.page.locator('.page :focus-visible');
  await expect(focused).toHaveAttribute('data-opens', 'coordinates');
  await sunshine.page.locator('[data-opens=sources]').scrollIntoViewIfNeeded();
  await expect(focused).not.toBeInViewport();
  // The first touch of a phone's page after a return does it, too, and the tap would meet something else.
  await focused.dispatchEvent('focusin', { bubbles: true, relatedTarget: null });
  await sunshine.frames(2);
  await expect(focused).not.toBeInViewport();
});

test('E02-REQ-10: the coordinates have one line in every format, also beside the panel', async ({ sunshine }) => {
  await sunshine.openMap();
  const broken = [];
  for (const [width, height] of [[390, 844], [844, 390], [840, 900], [1280, 800]] as const) {
    await sunshine.page.setViewportSize({ width, height });
    await sunshine.settings.click();
    for (const format of ['Swiss grid LV95', 'Degrees, minutes, seconds', 'Decimal']) {
      await sunshine.choose('Coordinates', format);
      await sunshine.rest();
      const tops = await sunshine.coordinates.locator('span').evaluateAll((parts) => parts.map((part) => part.getBoundingClientRect().top));
      if (tops[0] !== tops[1]) broken.push([width, height, format, tops]);
    }
    await sunshine.back.click();
    await expect(page(sunshine, 'Settings')).toHaveCount(0);
  }
  expect(broken).toEqual([]);
});

for (const width of [840, 900]) {
  for (const percent of [150, 200]) {
    test(`E02-REQ-10, VIEW-10: beside the panel at ${width} pt and ${percent} % the coordinates end before the button`, async ({ sunshine }) => {
      await sunshine.page.setViewportSize({ width, height: 800 });
      await sunshine.openMap();
      await sunshine.page.evaluate((size) => {
        document.documentElement.style.fontSize = size;
      }, `${percent}%`);
      await sunshine.settings.click();
      for (const format of ['Swiss grid LV95', 'Degrees, minutes, seconds', 'Decimal']) {
        await sunshine.choose('Coordinates', format);
        await sunshine.rest();
        const [pill, button] = [await box(sunshine.pill), await box(sunshine.settings)];
        expect(pill.x + pill.width).toBeLessThan(button.x);
        const isCut = await sunshine.coordinates.evaluate((element) => element.scrollWidth > element.clientWidth);
        expect(isCut).toBe(false);
      }
    });
  }
}

for (const [takes, preventsFocus] of [['takes', false], ['doesn’t take (Safari)', true]] as const) {
  test(`E02-REQ-27: after a tap no ring stands around anything, when a button ${takes} the focus`, async ({ sunshine }) => {
    await sunshine.openMap();
    if (preventsFocus) {
      await sunshine.page.evaluate(() => addEventListener('mousedown', (event) => event.preventDefault()));
    }
    await sunshine.settings.click();
    const rings = () =>
      sunshine.page.evaluate(() => (document.activeElement?.matches(':focus-visible') ? document.activeElement.outerHTML.slice(0, 80) : null));
    expect(await rings()).toBeNull();
    await sunshine.entry('Coordinates').click();
    expect(await rings()).toBeNull();
    await sunshine.page.getByRole('button', { name: 'Cancel' }).click();
    await expect(sunshine.page.getByRole('dialog')).toHaveCount(0);
    expect(await rings()).toBeNull();
    await sunshine.back.click();
    await expect(page(sunshine, 'Settings')).toHaveCount(0);
    expect(await rings()).toBeNull();
  });
}
