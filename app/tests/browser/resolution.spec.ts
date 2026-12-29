import { INTERLAKEN as AT_13, type MapPage } from './map-page.ts';
import { cellsAt, open, OverlayPage, samplesOf } from './overlay.ts';
import { expect, test } from './test.ts';

test.use({ timezoneId: 'Europe/Zurich' });

const INTERLAKEN = { ...AT_13, zoom: 12 };

const page = (sunshine: MapPage) => sunshine.page.locator('.page:not([inert])').and(sunshine.page.getByRole('region', { name: 'Custom resolution', exact: true }));
const cellSize = (sunshine: MapPage) => page(sunshine).getByRole('slider', { name: 'Cell size', exact: true });
const timeStep = (sunshine: MapPage) => page(sunshine).getByRole('slider', { name: 'Time step', exact: true });
/** The last overlay that was asked for. */
const lastJob = async (overlay: OverlayPage) => (await overlay.jobs()).filter(({ kind }) => kind === 'step').at(-1);

test('E04-REQ-35, E04-REQ-11, OVL-9: each resolution has its cells and its steps', async ({ sunshine }) => {
  const overlay = await open(sunshine, { time: '2025-12-21T12:05:00+01:00', settings: { dayState: true } });
  const view = await overlay.view(INTERLAKEN);
  for (const [name, cellPt, step, time] of [['Fast', 4, 10, '12:10'], ['Detailed', 1, 5, '12:10'], ['Normal', 2, 5, '12:10']] as const) {
    await sunshine.settings.click();
    await sunshine.choose('Shade resolution', name);
    await expect(sunshine.page.getByRole('dialog')).toHaveCount(0);
    await sunshine.page.keyboard.press('Escape');
    await expect(sunshine.front).toHaveCount(0);
    await sunshine.rest();
    await overlay.isThere();
    await expect(sunshine.time).toHaveText(time);
    expect(await sunshine.debugValue('Cell and step')).toBe(`${cellPt} pt, ${step} min`);
    const { points, looks } = samplesOf(await cellsAt(view, `2025-12-21T${time}:00+01:00`, { cellPt }), view, Math.round(13 / cellPt));
    await overlay.onlyTheMap();
    const seen = await overlay.looksAt(points);
    await overlay.onlyTheMap(false);
    expect(points.length).toBeGreaterThan(500);
    expect(seen.filter((look, i) => look !== looks[i])).toEqual([]);
  }
});

for (const [name, settings, minutes] of [
  ['Fast', { shadeResolution: 'Fast' }, 10],
  ['Custom', { shadeResolution: 'Custom', customCell: 8, customStep: 30 }, 30],
  ['Custom, with the switch off', { overlay: false, shadeResolution: 'Custom', customCell: 8, customStep: 30 }, 5],
] as const) {
  test(`E04-REQ-11, INFO-5: every way to another time goes by the steps of ${name}`, async ({ sunshine }) => {
    await open(sunshine, { settings });
    const after = (count: number) => {
      const all = 720 + count * minutes;
      return `${Math.floor(all / 60)}:${String(all % 60).padStart(2, '0')}`;
    };
    await sunshine.sun.press('ArrowRight');
    await expect(sunshine.time).toHaveText(after(1));
    await sunshine.sun.press('ArrowLeft');
    await sunshine.sun.press('ArrowLeft');
    await expect(sunshine.time).toHaveText(after(-1));
    await sunshine.page.getByRole('button', { name: 'Later', exact: true }).press('Enter');
    await sunshine.page.getByRole('button', { name: 'Later', exact: true }).press('Enter');
    await expect(sunshine.time).toHaveText(after(1));
    await sunshine.page.getByRole('button', { name: 'Earlier', exact: true }).press('Enter');
    await expect(sunshine.time).toHaveText(after(0));
    // Dragged over the picture, and a tap on it
    const { mouse } = sunshine.page;
    const { x, y } = await sunshine.page.locator('.grip').evaluate((grip) => grip.getBoundingClientRect().toJSON());
    const times = new Set<string>();
    await mouse.move(x + 24, y + 24);
    await mouse.down();
    for (let i = 1; i <= 60; i++) {
      await mouse.move(x + 24 + i, y + 24);
      await sunshine.frames(1);
      times.add(await sunshine.time.innerText());
    }
    await mouse.up();
    expect(times.size).toBeGreaterThan(2);
    const box = await sunshine.ridge.evaluate((ridge) => ridge.getBoundingClientRect().toJSON());
    for (const share of [0.31, 0.52, 0.77]) {
      await mouse.click(box.x + share * box.width, box.bottom - 60);
      times.add(await sunshine.time.innerText());
    }
    const wrong = [...times].filter((time) => (Number(time.slice(0, 2)) * 60 + Number(time.slice(3))) % minutes !== 0);
    expect(wrong).toEqual([]);
  });
}

const openCustom = async (sunshine: MapPage) => {
  await sunshine.settings.click();
  await sunshine.choose('Shade resolution', 'Custom');
  await sunshine.entry('Custom resolution').click();
  await expect(page(sunshine)).toBeVisible();
};

for (const [how, leave] of [
  ['the arrow', (sunshine: MapPage) => sunshine.back.click()],
  ['the browser’s back', (sunshine: MapPage) => sunshine.page.goBack()],
  ['Escape', (sunshine: MapPage) => sunshine.page.keyboard.press('Escape')],
] as const) {
  test(`E04-REQ-36, E04-REQ-37: Custom starts with 2 pt and 5 min, and new values count once ${how} leaves the page`, async ({ sunshine }) => {
    const overlay = await open(sunshine, { settings: { dayState: true } });
    await sunshine.settings.click();
    await expect(sunshine.entry('Custom resolution')).toHaveCount(0);
    await sunshine.choose('Shade resolution', 'Custom');
    await expect(sunshine.entry('Custom resolution')).toHaveText('Custom resolution2 pt, 5 min');
    await sunshine.entry('Custom resolution').click();
    await expect(page(sunshine)).toMatchAriaSnapshot(`
      - region "Custom resolution":
        - /children: equal
        - button "Back"
        - heading "Custom resolution" [level=1]
        - slider "Cell size": "1"
        - slider "Time step": "0"
    `);
    await expect(cellSize(sunshine)).toHaveAttribute('aria-valuetext', '2 pt');
    await expect(timeStep(sunshine)).toHaveAttribute('aria-valuetext', '5 min');
    await cellSize(sunshine).press('End');
    await expect(cellSize(sunshine)).toHaveAttribute('aria-valuetext', '8 pt');
    await timeStep(sunshine).press('End');
    await expect(timeStep(sunshine)).toHaveAttribute('aria-valuetext', '30 min');
    await sunshine.page.waitForTimeout(300);
    expect(new Set((await overlay.jobs()).map(({ cellPt }) => cellPt))).toEqual(new Set([2]));
    await leave(sunshine);
    await expect(sunshine.entry('Custom resolution')).toHaveText('Custom resolution8 pt, 30 min');
    await expect.poll(async () => (await lastJob(overlay))?.cellPt).toBe(8);
    // After a reload, too
    await sunshine.page.reload();
    await sunshine.settings.click();
    await expect(sunshine.entry('Shade resolution')).toHaveText('Shade resolutionCustom');
    await expect(sunshine.entry('Custom resolution')).toHaveText('Custom resolution8 pt, 30 min');
  });
}

test('E04-REQ-36, INV-3: beside the page, the map computes with the old values until the page is left', async ({ sunshine }) => {
  await sunshine.page.setViewportSize({ width: 1024, height: 500 });
  const overlay = await open(sunshine, { settings: { dayState: true } });
  await openCustom(sunshine);
  await cellSize(sunshine).press('ArrowRight');
  await expect(cellSize(sunshine)).toHaveAttribute('aria-valuetext', '3 pt');
  const before = (await overlay.jobs()).length;
  await sunshine.fingers([(t) => [700 - 200 * t, 250]]);
  await sunshine.rest();
  await overlay.isThere();
  expect((await overlay.jobs()).length).toBeGreaterThan(before);
  expect((await lastJob(overlay))?.cellPt).toBe(2);
  await sunshine.page.getByRole('button', { name: 'Close', exact: true }).last().click();
  await expect.poll(async () => (await lastJob(overlay))?.cellPt).toBe(3);
});

test('E04-REQ-36, INV-6: one value a step, by the keyboard and by a finger, and turned, the page keeps them', async ({ sunshine }) => {
  await open(sunshine);
  await openCustom(sunshine);
  const says = async (slider: ReturnType<typeof cellSize>, text: string) => {
    await expect(slider).toHaveAttribute('aria-valuetext', text);
    await expect(page(sunshine)).toContainText(`${await slider.getAttribute('aria-label')} ${text}`);
  };
  await cellSize(sunshine).press('Home');
  for (const cell of [1, 2, 3, 4, 5, 6, 7, 8]) {
    await says(cellSize(sunshine), `${cell} pt`);
    await cellSize(sunshine).press('ArrowRight');
  }
  await says(cellSize(sunshine), '8 pt');
  await sunshine.page.keyboard.press('Tab');
  await expect(timeStep(sunshine)).toBeFocused();
  for (const step of [5, 10, 15, 20, 30]) {
    await says(timeStep(sunshine), `${step} min`);
    await sunshine.page.keyboard.press('ArrowRight');
  }
  const { x, y, width, height } = await timeStep(sunshine).evaluate((slider) => slider.getBoundingClientRect().toJSON());
  await sunshine.page.mouse.click(x + width / 2, y + height / 2);
  await says(timeStep(sunshine), '15 min');
  await sunshine.page.setViewportSize({ width: 844, height: 390 });
  await sunshine.rest();
  await says(cellSize(sunshine), '8 pt');
  await says(timeStep(sunshine), '15 min');
});
