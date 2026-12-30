import type { MapPage } from './map-page.ts';
import { colour, styles } from './design.ts';
import { expect, test } from './test.ts';
import { boxOf } from './windows.ts';

test.use({ timezoneId: 'Europe/Zurich' });

const NOON = '2025-12-21T12:03:20+01:00';
const PERIODS = 'Sun 10:09–14:51, 15:11–15:52';

const dialog = (sunshine: MapPage, name: 'Date' | 'Time') => sunshine.page.getByRole('dialog', { name, exact: true });
const button = (sunshine: MapPage, name: string) => sunshine.page.getByRole('dialog').getByRole('button', { name, exact: true });
/** The day that is chosen in the dialog. */
const chosen = (sunshine: MapPage) => sunshine.page.locator('dialog.date [aria-pressed=true]');
const list = (sunshine: MapPage, name: 'Month' | 'Year') => sunshine.page.getByRole('combobox', { name, exact: true });
const field = (sunshine: MapPage, name: 'Hour' | 'Minute') => sunshine.page.getByRole('textbox', { name, exact: true });
const shows = (sunshine: MapPage) => Promise.all([sunshine.date, sunshine.time, sunshine.headline, sunshine.periods].map((one) => one.innerText()));

test('E03-REQ-26, E03-REQ-31: from December to June and back, at the same wall-clock time and without a request', async ({ sunshine }) => {
  await sunshine.openAt(NOON);
  await expect(sunshine.periods).toHaveText(PERIODS);
  const requests = sunshine.elevation.requests.length;
  await sunshine.page.evaluate(() => {
    const seen = new Set<string>();
    Object.assign(window, { seen });
    const look = () => {
      seen.add(document.querySelector('.panel h2')?.textContent as string);
      requestAnimationFrame(look);
    };
    look();
  });
  const ridge = await sunshine.ridge.locator('.edge').getAttribute('d');
  await sunshine.date.click();
  await expect(dialog(sunshine, 'Date')).toBeVisible();
  await expect(chosen(sunshine)).toHaveAccessibleName('Sun 21 December 2025');
  await list(sunshine, 'Month').selectOption('June');
  // Another month takes the chosen day along.
  await expect(chosen(sunshine)).toHaveAccessibleName('Sat 21 June 2025');
  await expect(sunshine.date).toHaveText('Sun 21 Dec');
  await button(sunshine, 'OK').click();
  await expect(dialog(sunshine, 'Date')).toHaveCount(0);
  await expect(sunshine.date).toHaveText('Sat 21 Jun');
  await expect(sunshine.time).toHaveText('12:03');
  await expect(sunshine.headline).toHaveText('In the sun until 20:09');
  await expect(sunshine.periods).toHaveText('Sun 06:04–20:09');
  await expect(sunshine.date).toBeFocused();
  expect(await sunshine.ridge.locator('.edge').getAttribute('d')).not.toBe(ridge);

  await sunshine.date.click();
  await list(sunshine, 'Year').selectOption('2026');
  await list(sunshine, 'Month').selectOption('December');
  await button(sunshine, 'Mon 21 December 2026').click();
  await button(sunshine, 'OK').click();
  await expect(sunshine.date).toHaveText('Mon 21 Dec 2026');
  await expect(sunshine.time).toHaveText('12:03');
  await expect(sunshine.periods).toHaveText(/^Sun 10:(08|09|10)–14:5[0-2], 15:1[0-2]–15:5[1-3]$/);
  expect(sunshine.elevation.requests.length).toBe(requests);
  expect(await sunshine.page.evaluate(() => [...(window as unknown as { seen: Set<string> }).seen])).not.toContain('Sun …');
});

for (const [name, open, change] of [
  ['Date', 'date', (sunshine: MapPage) => button(sunshine, 'Wed 24 December 2025').click()],
  ['Time', 'time', (sunshine: MapPage) => field(sunshine, 'Hour').fill('9')],
] as const) {
  test(`E03-REQ-28: ways out of the dialog \`${name}\` that change nothing`, async ({ sunshine }) => {
    await sunshine.openAt(NOON);
    const before = await shows(sunshine);
    expect(before[1]).toBe('12:03');
    const { page } = sunshine;
    for (const [way, isChanged] of [
      [() => button(sunshine, 'Cancel').click(), true],
      [() => page.keyboard.press('Escape'), true],
      [() => page.mouse.click(4, 400), true],
      [() => page.goBack(), true],
      // The time stays to the minute, although no field was touched.
      [() => button(sunshine, 'OK').click(), false],
    ] as const) {
      await sunshine[open].click();
      await expect(dialog(sunshine, name)).toBeVisible();
      if (isChanged) await change(sunshine);
      await way();
      await expect(dialog(sunshine, name)).toHaveCount(0);
      expect(await shows(sunshine)).toEqual(before);
      await expect(sunshine[open]).toBeFocused();
    }
    // The browser's way forward opens it again, as with a page, with the selected values.
    await page.goForward();
    await expect(dialog(sunshine, name)).toBeVisible();
    await button(sunshine, 'Cancel').click();
    expect(await shows(sunshine)).toEqual(before);
  });
}

test('E03-REQ-28: a drag that begins in the dialog and ends beside it doesn’t close it', async ({ sunshine }) => {
  await sunshine.openAt(NOON);
  await sunshine.time.click();
  const hour = field(sunshine, 'Hour');
  await hour.fill('9');
  // As when the mouse selects the text of a field and is let go beside the dialog.
  const { x, y, width, height } = await boxOf(hour);
  const { page } = sunshine;
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(4, 400, { steps: 5 });
  await page.mouse.up();
  await expect(dialog(sunshine, 'Time')).toBeVisible();
  await expect(hour).toHaveValue('9');
  // And one that begins beside it and ends in it.
  await page.mouse.move(4, 400);
  await page.mouse.down();
  await page.mouse.move(x + width / 2, y + height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(dialog(sunshine, 'Time')).toBeVisible();
  await page.mouse.click(4, 400);
  await expect(dialog(sunshine, 'Time')).toHaveCount(0);
});

test('E03-REQ-26: the months, their first weekday, and the first and the last one', async ({ sunshine }) => {
  await sunshine.openAt(NOON);
  await sunshine.date.click();
  const days = async () => {
    const all = await sunshine.page.locator('dialog.date tbody tr').evaluateAll((weeks) =>
      weeks.map((week) => [...week.children].map((cell) => Number(cell.textContent) || 0)),
    );
    expect(all.every((week) => week.length === 7)).toBe(true);
    const flat = all.flat();
    return { first: flat.indexOf(1), last: Math.max(...flat) };
  };
  await expect(sunshine.page.locator('dialog.date th')).toHaveText(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
  // 1 December 2025 was a Monday.
  expect(await days()).toEqual({ first: 0, last: 31 });
  await expect(sunshine.page.locator('dialog.date [aria-current=date]')).toHaveAccessibleName('Sun 21 December 2025');
  await button(sunshine, 'Next month').click();
  await expect(list(sunshine, 'Year')).toHaveValue('2026');
  // 1 January 2026 is a Thursday.
  expect(await days()).toEqual({ first: 3, last: 31 });
  await button(sunshine, 'Previous month').click();
  await button(sunshine, 'Previous month').click();
  await expect(list(sunshine, 'Month').locator('option:checked')).toHaveText('November');
  // 1 November 2025 was a Saturday.
  expect(await days()).toEqual({ first: 5, last: 30 });
  await expect(sunshine.page.locator('dialog.date [aria-current=date]')).toHaveCount(0);
  await list(sunshine, 'Month').selectOption('February');
  expect(await days()).toEqual({ first: 5, last: 28 });
  await list(sunshine, 'Year').selectOption('2028');
  // 1 February 2028 is a Tuesday.
  expect(await days()).toEqual({ first: 1, last: 29 });

  await list(sunshine, 'Year').selectOption('2000');
  await list(sunshine, 'Month').selectOption('January');
  await expect(button(sunshine, 'Previous month')).toBeDisabled();
  // 1 January 2000 was a Saturday.
  expect(await days()).toEqual({ first: 5, last: 31 });
  await button(sunshine, 'Sat 1 January 2000').click();
  await sunshine.page.keyboard.press('ArrowLeft');
  await expect(chosen(sunshine)).toHaveAccessibleName('Sat 1 January 2000');
  await button(sunshine, 'OK').click();
  await expect(sunshine.date).toHaveText('Sat 1 Jan 2000');
  await sunshine.date.click();
  await list(sunshine, 'Year').selectOption('2100');
  await list(sunshine, 'Month').selectOption('December');
  await expect(button(sunshine, 'Next month')).toBeDisabled();
  await button(sunshine, 'Fri 31 December 2100').click();
  await sunshine.page.keyboard.press('ArrowDown');
  await expect(chosen(sunshine)).toHaveAccessibleName('Fri 31 December 2100');
  await button(sunshine, 'OK').click();
  await expect(sunshine.date).toHaveText('Fri 31 Dec 2100');
  await expect(sunshine.time).toHaveText('12:03');
});

test('E03-REQ-26: another month or year keeps the day of the month, or the month’s last one, and `OK` takes it', async ({ sunshine }) => {
  await sunshine.openAt(NOON);
  await sunshine.date.click();
  await button(sunshine, 'Wed 31 December 2025').click();
  await button(sunshine, 'Next month').click();
  await expect(chosen(sunshine)).toHaveAccessibleName('Sat 31 January 2026');
  await button(sunshine, 'Next month').click();
  await expect(chosen(sunshine)).toHaveAccessibleName('Sat 28 February 2026');
  await list(sunshine, 'Year').selectOption('2028');
  await expect(chosen(sunshine)).toHaveAccessibleName('Mon 28 February 2028');
  await button(sunshine, 'Previous month').click();
  await expect(chosen(sunshine)).toHaveAccessibleName('Fri 28 January 2028');
  // Tab reaches the chosen day.
  await expect(chosen(sunshine)).toHaveAttribute('tabindex', '0');
  await button(sunshine, 'OK').click();
  await expect(sunshine.date).toHaveText('Fri 28 Jan 2028');
  await expect(sunshine.time).toHaveText('12:03');
  // `Cancel` leaves the day as it was.
  await sunshine.date.click();
  await list(sunshine, 'Month').selectOption('July');
  await button(sunshine, 'Cancel').click();
  await expect(sunshine.date).toHaveText('Fri 28 Jan 2028');
});

test('INV-6, LOOK-5: the arrows of the dialogs say what they changed, and the first and last month keep the focus', async ({ sunshine }) => {
  await sunshine.openAt(NOON);
  await sunshine.date.click();
  const said = sunshine.page.getByRole('dialog').locator('.quiet[role=status]');
  await expect(said).toBeEmpty();
  await button(sunshine, 'Next month').click();
  await expect(said).toHaveText('January 2026');
  await button(sunshine, 'Previous month').click();
  await expect(said).toHaveText('December 2025');
  // The lists say their value themselves.
  await list(sunshine, 'Year').selectOption('2000');
  await list(sunshine, 'Month').selectOption('February');
  await expect(said).toHaveText('December 2025');
  const previous = button(sunshine, 'Previous month');
  await previous.focus();
  await sunshine.page.keyboard.press('Enter');
  await expect(said).toHaveText('January 2000');
  await expect(previous).toBeDisabled();
  await expect(previous).toBeFocused();
  await sunshine.page.keyboard.press('Enter');
  await expect(list(sunshine, 'Month').locator('option:checked')).toHaveText('January');
  await expect(list(sunshine, 'Year')).toHaveValue('2000');
  await button(sunshine, 'Cancel').click();

  await sunshine.time.click();
  await expect(said).toBeEmpty();
  await button(sunshine, 'Hour up').click();
  await expect(said).toHaveText('13:03');
  await button(sunshine, 'Minute down').click();
  await expect(said).toHaveText('13:02');
  await field(sunshine, 'Minute').press('ArrowUp');
  await expect(said).toHaveText('13:03');
  // Typing says nothing more than the keyboard itself.
  await field(sunshine, 'Hour').fill('7');
  await expect(said).toHaveText('13:03');
});

test('E03-REQ-26, INV-6: the date by the keyboard', async ({ sunshine }) => {
  await sunshine.openAt(NOON);
  const { keyboard } = sunshine.page;
  await sunshine.date.focus();
  await keyboard.press('Enter');
  await expect(chosen(sunshine)).toBeFocused();
  for (const [key, day] of [
    ['ArrowRight', 'Mon 22 December 2025'],
    ['ArrowDown', 'Mon 29 December 2025'],
    ['ArrowDown', 'Mon 5 January 2026'],
    ['ArrowLeft', 'Sun 4 January 2026'],
    ['ArrowUp', 'Sun 28 December 2025'],
  ] as const) {
    await keyboard.press(key);
    await expect(chosen(sunshine)).toHaveAccessibleName(day);
    await expect(chosen(sunshine)).toBeFocused();
  }
  // Tab goes round in the dialog and never to what lies behind it.
  for (let i = 0; i < 12; i++) {
    await keyboard.press('Tab');
    const place = await sunshine.page.evaluate(() => {
      const active = document.activeElement;
      return !active || active === document.body ? 'the browser' : active.closest('dialog') ? 'the dialog' : active.outerHTML.slice(0, 80);
    });
    expect(['the browser', 'the dialog']).toContain(place);
  }
  await chosen(sunshine).focus();
  await keyboard.press('Tab');
  await expect(button(sunshine, 'Cancel')).toBeFocused();
  await keyboard.press('Tab');
  await keyboard.press('Enter');
  await expect(sunshine.date).toHaveText('Sun 28 Dec');
  await expect(sunshine.date).toBeFocused();
});

test('E03-REQ-27: 15:30, typed or chosen with the arrows', async ({ sunshine }) => {
  await sunshine.openAt(NOON);
  const { keyboard } = sunshine.page;
  const [hour, minute] = [field(sunshine, 'Hour'), field(sunshine, 'Minute')];
  await sunshine.time.click();
  await expect(hour).toHaveValue('12');
  await expect(minute).toHaveValue('03');
  await hour.focus();
  await keyboard.type('15');
  await keyboard.press('Tab');
  await minute.focus();
  await keyboard.type('30');
  await keyboard.press('Enter');
  await expect(dialog(sunshine, 'Time')).toHaveCount(0);
  await expect(sunshine.time).toHaveText('15:30');
  await expect(sunshine.date).toHaveText('Sun 21 Dec');
  await expect(sunshine.headline).toHaveText('In the sun until 15:52');

  // The arrows go round, in the fields and beside them.
  await sunshine.time.click();
  await hour.fill('23');
  await hour.press('ArrowUp');
  await expect(hour).toHaveValue('00');
  await button(sunshine, 'Hour down').click();
  await expect(hour).toHaveValue('23');
  await minute.fill('0');
  await minute.press('ArrowDown');
  await expect(minute).toHaveValue('59');
  await button(sunshine, 'Minute up').click();
  await expect(minute).toHaveValue('00');
  await expect(hour).toHaveValue('23');
  // One digit is enough.
  await hour.fill('9');
  await minute.focus();
  await expect(hour).toHaveValue('09');
  await button(sunshine, 'OK').click();
  await expect(sunshine.time).toHaveText('09:00');
});

test('E03-REQ-27, E03-REQ-29: `OK` waits for a time that a clock can show', async ({ sunshine }) => {
  await sunshine.openAt(NOON);
  await sunshine.time.click();
  const [hour, minute] = [field(sunshine, 'Hour'), field(sunshine, 'Minute')];
  const says = dialog(sunshine, 'Time').locator('p [role=status]');
  for (const [part, wrong] of [[hour, ''], [hour, '24'], [hour, '99'], [hour, '-1'], [hour, '1a'], [minute, ''], [minute, '60'], [minute, '99']] as const) {
    await hour.fill('12');
    await minute.fill('00');
    await expect(button(sunshine, 'OK')).toBeEnabled();
    await expect(says).toBeEmpty();
    await part.fill(wrong);
    await expect(button(sunshine, 'OK')).toBeDisabled();
    await expect(says).toHaveText('From 00:00 to 23:59');
    await expect(part).toHaveAttribute('aria-invalid', 'true');
    await part.press('Enter');
    await expect(dialog(sunshine, 'Time')).toBeVisible();
  }
  // Nothing moves when the line about the clock comes and goes, at the usual and at large text.
  for (const percent of [100, 200]) {
    await sunshine.page.evaluate((size) => document.documentElement.style.setProperty('font-size', size), `${percent}%`);
    await hour.fill('12');
    await field(sunshine, 'Minute').fill('03');
    const line = sunshine.page.getByRole('dialog').locator('p [role=status]');
    await expect(line).toBeEmpty();
    const filled = await Promise.all([boxOf(hour), boxOf(button(sunshine, 'OK'))]);
    await hour.fill('');
    await expect(line).toHaveText('From 00:00 to 23:59');
    expect(await Promise.all([boxOf(hour), boxOf(button(sunshine, 'OK'))])).toEqual(filled);
  }
  await sunshine.page.evaluate(() => document.documentElement.style.removeProperty('font-size'));
  // Typing goes on no further than two digits.
  await hour.fill('');
  await hour.pressSequentially('123');
  await expect(hour).toHaveValue('12');
  await button(sunshine, 'Cancel').click();
  await expect(sunshine.time).toHaveText('12:03');
});

test('E03-REQ-30: a time that a clock change skips or repeats', async ({ sunshine }) => {
  await sunshine.openAt('2026-03-29T12:00:00+02:00');
  const select = async (hour: string, minute: string) => {
    await sunshine.time.click();
    await field(sunshine, 'Hour').fill(hour);
    await field(sunshine, 'Minute').fill(minute);
    await button(sunshine, 'OK').click();
  };
  await select('02', '30');
  await expect(sunshine.time).toHaveText('03:30 UTC+2');

  await sunshine.page.clock.setFixedTime(new Date('2026-10-25T12:00:00+01:00'));
  await sunshine.now.click();
  await expect(sunshine.time).toHaveText('12:00 UTC+1');
  await select('02', '30');
  await expect(sunshine.time).toHaveText('02:30 UTC+2');
  // The second 02:30 stays the second one when `OK` changes nothing.
  await sunshine.page.clock.setFixedTime(new Date('2026-10-25T02:30:00+01:00'));
  await sunshine.now.click();
  await expect(sunshine.time).toHaveText('02:30 UTC+1');
  for (const [part, name] of [[sunshine.time, 'Time'], [sunshine.date, 'Date']] as const) {
    await part.click();
    await expect(dialog(sunshine, name)).toBeVisible();
    await button(sunshine, 'OK').click();
    await expect(sunshine.time).toHaveText('02:30 UTC+1');
  }
});

test('E03-REQ-29: in a phone app, the phone’s own pickers ask, and the page takes their answer', async ({ sunshine }) => {
  await sunshine.page.clock.setFixedTime(new Date(NOON));
  await sunshine.becomePhoneApp();
  await sunshine.open();
  const answer = (detail: string | null) =>
    sunshine.page.evaluate((picked) => dispatchEvent(new CustomEvent('sunshinepicked', { detail: picked })), detail);
  await sunshine.date.click();
  expect(await sunshine.told('sunshinePickDate')).toEqual(['2025-12-21 2000-01-01 2100-12-31']);
  await answer(null);
  await expect(sunshine.date).toHaveText('Sun 21 Dec');
  await sunshine.date.click();
  await answer('2026-06-21');
  await expect(sunshine.date).toHaveText('Sun 21 Jun 2026');
  await expect(sunshine.time).toHaveText('12:03');
  await sunshine.time.click();
  expect(await sunshine.told('sunshinePickTime')).toEqual(['12:03']);
  await answer('15:30');
  await expect(sunshine.time).toHaveText('15:30');
  await sunshine.time.click();
  await answer(null);
  await expect(sunshine.time).toHaveText('15:30');
  // Two taps, one after the other: the phone opens the first picker only, and its answer isn't a time.
  await sunshine.date.click();
  await sunshine.time.click();
  await answer('2026-06-22');
  await expect(sunshine.date).toHaveText('Mon 22 Jun 2026');
  await expect(sunshine.time).toHaveText('15:30');
  await expect(sunshine.page.getByRole('dialog')).toHaveCount(0);
});

test('E03-REQ-37: where the arrows of the months find no room beside the lists, both stand below them', async ({ sunshine }) => {
  await sunshine.page.setViewportSize({ width: 320, height: 568 });
  await sunshine.openAt(NOON);
  await sunshine.date.click();
  const tops = async (...names: string[]) => {
    const boxes = await Promise.all(names.map((name) => boxOf(sunshine.page.getByRole('dialog').getByLabel(name, { exact: true }))));
    return boxes.map(({ y, height }) => Math.round(y + height / 2));
  };
  const [month, year] = await tops('Month', 'Year');
  const [previous, next] = await tops('Previous month', 'Next month');
  expect(year).toBe(month);
  expect(next).toBe(previous);
  expect(previous).toBeGreaterThan(month as number);
});

test('LOOK-5: a label that can’t be used stands 5:1 against the paper, in the colour of DESIGN.md', async ({ sunshine }) => {
  await sunshine.openAt(NOON);
  await sunshine.time.click();
  await field(sunshine, 'Hour').fill('');
  await expect(button(sunshine, 'OK')).toBeDisabled();
  const { color } = await styles(button(sunshine, 'OK'), ['color']);
  expect(color).toBe(colour('disabled'));
  const light = (rgb: string) => {
    const [r, g, b] = (rgb.match(/\d+/g) ?? []).map((part) => {
      const share = Number(part) / 255;
      return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  expect((light(colour('paper')) + 0.05) / (light(color as string) + 0.05)).toBeGreaterThanOrEqual(5);
});

for (const [width, height, percent] of [
  [390, 844, 100], [390, 844, 200], [844, 390, 100], [844, 390, 200], [390, 480, 100], [640, 360, 100], [640, 360, 200], [1280, 800, 100], [1280, 800, 200],
] as const) {
  test(`E03-REQ-37, INV-6: the dialogs at ${width} × ${height} and ${percent} % can be used in full`, async ({ sunshine }) => {
    await sunshine.page.setViewportSize({ width, height });
    await sunshine.openAt(NOON);
    await sunshine.page.evaluate((size) => document.documentElement.style.setProperty('font-size', size), `${percent}%`);
    for (const [name, open] of [['Date', sunshine.date], ['Time', sunshine.time]] as const) {
      await open.click();
      const box = await boxOf(dialog(sunshine, name));
      expect([box.x >= 0, box.y >= 0, box.right <= width, box.bottom <= height]).toEqual([true, true, true, true]);
      const found = await dialog(sunshine, name).evaluate((all) => {
        const small: string[] = [];
        const cut: string[] = [];
        for (const part of all.querySelectorAll<HTMLElement>('button, select, input')) {
          const { width: w, height: h } = part.getBoundingClientRect();
          // Seven days share the width of a phone: 40 pt at least, and 48 pt high.
          const [least, high] = part.closest('tbody') ? [40, 40] : [48, 48];
          if (w < least || h < high) small.push(`${part.ariaLabel ?? part.textContent} ${w} × ${h}`);
        }
        for (const part of all.querySelectorAll<HTMLElement>('h2, button, th, p')) {
          if (part.scrollWidth > part.clientWidth + 1) cut.push(part.ariaLabel ?? (part.textContent as string));
        }
        return { small, cut, isWider: all.scrollWidth > all.clientWidth, width: Math.round(all.getBoundingClientRect().width) };
      });
      expect(found).toEqual({ small: [], cut: [], isWider: false, width: expect.any(Number) });
      // DESIGN.md
      if (percent === 100) expect(found.width).toBe(name === 'Date' ? 366 : 296);
      // What doesn't fit scrolls under `Cancel` and `OK`, which stay in view. What takes the focus comes out from under them.
      const ok = button(sunshine, 'OK');
      const last = await boxOf(ok);
      expect([last.y >= box.y, last.bottom <= box.bottom]).toEqual([true, true]);
      const covered = () =>
        dialog(sunshine, name).evaluate((all) => {
          const [focused, answers] = [document.activeElement as HTMLElement, all.querySelector('.answers') as HTMLElement];
          // After the last control, the focus leaves the page for the browser's own, and comes back to the dialog as a whole.
          if (focused === all || !all.contains(focused) || answers.contains(focused)) return 0;
          return Math.round(focused.getBoundingClientRect().bottom - answers.getBoundingClientRect().top);
        });
      // Down the weeks of the month, and through all that the dialog has.
      for (const key of [...(name === 'Date' ? ['ArrowDown', 'ArrowDown'] : []), ...Array<string>(8).fill('Tab')]) {
        await sunshine.page.keyboard.press(key);
        expect(await covered()).toBeLessThanOrEqual(0);
      }
      await ok.click();
      await expect(dialog(sunshine, name)).toHaveCount(0);
    }
  });
}
