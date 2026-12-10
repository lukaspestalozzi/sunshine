/** The left-out surroundings of the crosshair (STEPS.md 6.12, UI-15, UI-23): its drawn strokes
 *  with a 2 pt margin, not its 32 x 32 pt box. Read from the same markup as the app's crosshair in
 *  the pinned Chromium. */
import { chromium, type Browser } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { installHelpersScript } from '../support/dom';
import { classHolds } from '../support/colour';
import { nearCrosshair, square16, type CrosshairMarks } from '../support/pixels';

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch();
});
afterAll(async () => {
  await browser.close();
});

const MARKUP = `
  <div data-testid="map" style="position:absolute;inset:0">
    <svg data-testid="crosshair" style="position:absolute;left:calc(50% - 16px);top:calc(50% - 16px);overflow:visible"
         viewBox="0 0 32 32" width="32" height="32">
      <path d="M16 3V29M3 16H29" fill="none" stroke="#ffffff" stroke-width="6" stroke-linecap="round"/>
      <path d="M16 3V29M3 16H29" fill="none" stroke="#14202b" stroke-width="3" stroke-linecap="round"/>
    </svg>
  </div>`;

async function marks(html = MARKUP): Promise<{ c: CrosshairMarks; centre: { x: number; y: number } }> {
  const page = await browser.newPage({ viewport: { width: 400, height: 600 } });
  await page.setContent(`<!doctype html><style>body{margin:0}</style>${html}`);
  await page.evaluate(installHelpersScript);
  const g = await page.evaluate(() => window.__sunshineBddHelpers!.mapMarks());
  await page.close();
  return { c: g.crosshair as CrosshairMarks, centre: { x: 200, y: 300 } };
}

describe('the crosshair in the counted pixels', () => {
  test('the lines and 2 pt around the Paper edge are left out, the rest of the box is counted', async () => {
    const { c, centre } = await marks();
    expect(c.box.width).toBe(32);
    expect(c.strokes.length).toBeGreaterThan(0);
    expect(nearCrosshair(centre, c)).toBe(true);
    expect(nearCrosshair({ x: centre.x + 10, y: centre.y + 4.9 }, c)).toBe(true); // 3 pt edge + 2 pt
    expect(nearCrosshair({ x: centre.x + 10, y: centre.y + 5.2 }, c)).toBe(false);
    expect(nearCrosshair({ x: centre.x + 8, y: centre.y + 8 }, c)).toBe(false); // inside the box
    expect(nearCrosshair({ x: centre.x + 17, y: centre.y }, c)).toBe(true); // the round cap's end, 13 + 3 + 2
    expect(nearCrosshair({ x: centre.x + 19, y: centre.y }, c)).toBe(false);
  });

  test('the 16 x 16 pt square at the crosshair keeps its four corners', async () => {
    const { c, centre } = await marks();
    const sq = square16(centre);
    let counted = 0;
    for (let x = sq.x + 0.5; x < sq.x + 16; x += 1)
      for (let y = sq.y + 0.5; y < sq.y + 16; y += 1) if (!nearCrosshair({ x, y }, c)) counted += 1;
    // Each quadrant keeps the points more than 5 pt from both axes: a 3 x 3 block of the 8 x 8.
    expect(counted).toBe(4 * 9);
  });

  test('a crosshair that draws no stroke leaves out its box', async () => {
    const { c, centre } = await marks(
      '<div data-testid="map" style="position:absolute;inset:0"><div data-testid="crosshair" style="position:absolute;left:184px;top:284px;width:32px;height:32px"></div></div>',
    );
    expect(c.strokes).toEqual([]);
    expect(nearCrosshair({ x: centre.x + 8, y: centre.y + 8 }, c)).toBe(true);
    expect(nearCrosshair({ x: centre.x + 19, y: centre.y }, c)).toBe(false);
  });

  test('an empty set of counted pixels does not pass step 144', () => {
    expect(classHolds([], 'shade', 0.6)).toMatch(/no pixel is counted/);
  });
});
