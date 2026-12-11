/** Page helpers and the accessible value, checked in the pinned Chromium (PLAYWRIGHT_BROWSERS_PATH
 *  is /root/.cache/ms-playwright): step 186 (accessible value), step 132 (cut-off texts, UI-47). */
import { chromium, type Browser, type Page } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { accessibleValue, type ValueNode } from '../support/ax-value';
import { installHelpersScript } from '../support/dom';

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch();
});
afterAll(async () => {
  await browser.close();
});

async function open(html: string, width = 400, height = 600): Promise<Page> {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent(`<!doctype html><meta charset=utf-8><style>body{margin:0}</style>${html}`);
  await page.evaluate(installHelpersScript);
  return page;
}

async function valueOf(page: Page, selector: string): Promise<string> {
  const cdp = await page.context().newCDPSession(page);
  const { result } = await cdp.send('Runtime.evaluate', {
    expression: `document.querySelector(${JSON.stringify(selector)})`,
  });
  const { nodes } = await cdp.send('Accessibility.getPartialAXTree', {
    objectId: result.objectId!,
    fetchRelatives: false,
  });
  return accessibleValue(cdp, nodes[0] as unknown as ValueNode, result.objectId!);
}

describe('step 186: the accessible value', () => {
  test('aria-valuetext wins over the number, on ARIA sliders and native ranges', async () => {
    const page = await open(`
      <div id=a role=slider tabindex=0 aria-valuemin=0 aria-valuemax=100 aria-valuenow=60 aria-valuetext="12:00"></div>
      <input id=b type=range min=0 max=4 value=2 aria-valuetext="2 stops">
      <input id=c type=range min=0 max=4 value=2>
      <div id=d role=slider tabindex=0 aria-valuenow=7></div>`);
    expect(await valueOf(page, '#a')).toBe('12:00');
    expect(await valueOf(page, '#b')).toBe('2 stops');
    expect(await valueOf(page, '#c')).toBe('2');
    expect(await valueOf(page, '#d')).toBe('7');
    await page.close();
  });
  test('an empty aria-valuetext falls back to the value', async () => {
    const page = await open('<input id=a type=range min=0 max=4 value=3 aria-valuetext="">');
    expect(await valueOf(page, '#a')).toBe('3');
    await page.close();
  });
});

describe('step 132: text in a scroll container', () => {
  const cut = (page: Page): Promise<string[]> => page.evaluate(() => window.__sunshineBddHelpers!.cutTexts());
  test('text below the fold of an inner scroller is whole, not cut off', async () => {
    const page = await open(
      `<div id=s style="height:600px;overflow-y:auto"><p style="margin:0;height:900px">top</p><p id=low style="margin:0">low text</p></div>`,
    );
    expect(await cut(page)).toEqual([]);
    await page.close();
  });
  test('text clipped by a hidden ancestor inside the scroller is still cut off', async () => {
    const page = await open(
      `<div style="height:600px;overflow-y:auto"><div style="height:20px;overflow:hidden"><p style="margin:0;padding-top:30px">hidden</p></div></div>`,
    );
    expect((await cut(page)).join()).toMatch(/hidden/);
    await page.close();
  });
  test('text below the fold with no scroller is cut off by the window, and so is text right of it', async () => {
    const page = await open(
      `<div style="position:fixed;top:590px;left:0;height:60px">low</div><div style="position:fixed;top:0;left:395px;white-space:nowrap">wide text</div>`,
    );
    const got = (await cut(page)).join();
    expect(got).toMatch(/low/);
    expect(got).toMatch(/wide text/);
    await page.close();
  });
  test('an ellipsis is still a truncation inside a scroller', async () => {
    const page = await open(
      `<div style="height:600px;overflow-y:auto"><div style="width:50px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">a long long text</div></div>`,
    );
    expect((await cut(page)).join()).toMatch(/truncated/);
    await page.close();
  });
  test('a text that the document scrolls is whole', async () => {
    const page = await open('<div style="height:900px">top</div><p>low text</p>');
    expect(await cut(page)).toEqual([]);
    await page.close();
  });
});
