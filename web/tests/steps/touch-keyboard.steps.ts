// STEPS.md "Steps: touch, keyboard and dialogs". On the website a tap is a primary pointer click
// (STEPS.md "Elements, positions and values"). Trust-critical (PROJ-3).

import { Step } from '../support/fixtures';
import { click, fail, gesture, tapPoint } from '../support/helpers';
import { scrollElementBy } from '../support/dom';
import type { World } from '../support/world';

const sel = (id: string) => `[data-testid="${id}"]`;

Step('the user taps {string}', async ({ world }, id: string) => {
  const [x, y] = await tapPoint(world, id);
  await click(world, x, y);
});

Step('the user taps {string} at {float} pt right of its centre', async ({ world }, id: string, dx: number) => {
  // A tap reaches only what is in the window: like `the user taps {string}`, the page is first
  // scrolled until the element is visible when it is not.
  await world.shownElement(id);
  await world
    .requirePage()
    .locator(`[data-testid="${id}"]`)
    .first()
    .evaluate((el) => el.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
  const e = await world.shownElement(id);
  const b = e.box!;
  await click(world, b.x + b.width / 2 + dx, b.y + b.height / 2);
});

async function pointerDrag(world: World, id: string, dx: number, fling: number | null) {
  const page = world.requirePage();
  const e = await world.shownElement(id);
  const b = e.box!;
  const x = b.x + b.width / 2;
  const y = b.y + b.height / 2;
  await gesture(world, async () => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    if (fling === null) {
      await page.mouse.move(x + dx, y, { steps: 10 });
    } else {
      // A fling: moves 16 ms of the simulated clock apart at this speed, released right after.
      for (let i = 1; i <= 6; i++) {
        await world.advance(16);
        await page.mouse.move(x + fling * 0.016 * i, y);
      }
    }
    await page.mouse.up();
    await world.afterInput();
  });
}

Step('the user drags {string} by {float} pt right', async ({ world }, id: string, dx: number) => {
  await pointerDrag(world, id, dx, null);
});

Step('the user flings {string} at {float} pt per s right', async ({ world }, id: string, v: number) => {
  await pointerDrag(world, id, 0, v);
});

Step('the user swipes {string} away sideways', async ({ world }, id: string) => {
  const page = world.requirePage();
  const e = await world.shownElement(id);
  const b = e.box!;
  const x = b.x + b.width / 2;
  const y = b.y + b.height / 2;
  const to = world.viewport.width + b.width;
  await gesture(world, async () => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let i = 1; i <= 6; i++) {
      await world.advance(16);
      await page.mouse.move(x + ((to - x) * i) / 6, y);
    }
    await page.mouse.up();
    await world.afterInput();
  });
});

Step('the user scrolls {string} by {float} pt', async ({ world }, id: string, dy: number) => {
  const ok = await world.requirePage().evaluate(scrollElementBy, { id, dy });
  if (!ok) fail(`no element "${id}" is present to scroll`);
  await world.afterInput();
});

async function typeText(world: World, text: string) {
  const page = world.requirePage();
  for (const ch of text) {
    await page.keyboard.type(ch);
    await world.afterInput();
  }
}

Step('the user types {string}', async ({ world }, text: string) => {
  await typeText(world, text);
});

Step('the user types {string} into {string}', async ({ world }, text: string, id: string) => {
  const [x, y] = await tapPoint(world, id);
  await click(world, x, y);
  await typeText(world, text);
});

Step('the user sets the text of {string} to {string}', async ({ world }, id: string, text: string) => {
  const page = world.requirePage();
  const loc = page.locator(sel(id)).first();
  const field = (await loc.evaluate((el) => el.matches('input, textarea, [contenteditable="true"]')))
    ? loc
    : loc.locator('input:not([type=hidden]), textarea, [contenteditable="true"]').first();
  await field.fill(text, { timeout: 10_000 });
  await world.afterInput();
});

Step('the user presses the key {string}', async ({ world }, key: string) => {
  const page = world.requirePage();
  // `+` alone is a key, not a modifier joint; `Shift+Tab` joins modifiers.
  const name = key === '+' ? '+' : key;
  await page.keyboard.press(name);
  await world.afterInput();
});

Step('the user goes back', async ({ world }) => {
  // The browser's back button: done when the page has handled the history step (`popstate`).
  const page = world.requirePage();
  await page.evaluate(() => {
    (window as any).__sunshineBack = false;
    window.addEventListener('popstate', () => ((window as any).__sunshineBack = true), { once: true });
  });
  await page.goBack({ waitUntil: 'commit', timeout: 10_000 }).catch(() => null);
  const handled = await page
    .waitForFunction(() => (window as any).__sunshineBack === true, null, { timeout: 10_000 })
    .then(() => true)
    .catch(() => false);
  if (!handled) fail('going back did not reach the app (no history step of the page)');
  await world.afterInput();
});

const DIALOGS = ['date-dialog', 'time-dialog', 'choice-dialog', 'delete-dialog'];

Step('the user taps outside the dialog', async ({ world }) => {
  let box = null;
  for (const id of DIALOGS) {
    const e = await world.element(id);
    if (e.shown) box = e.box;
  }
  if (!box) fail('no dialog is open');
  const W = world.viewport.width;
  const H = world.viewport.height;
  const candidates: [number, number][] = [
    [W / 2, Math.max(4, box.y / 2)],
    [W / 2, (box.y + box.height + H) / 2],
    [Math.max(4, box.x / 2), H / 2],
    [(box.x + box.width + W) / 2, H / 2],
  ];
  const p = candidates.find(([x, y]) => x < box.x || x > box.x + box.width || y < box.y || y > box.y + box.height);
  if (!p) fail('the dialog covers the whole window');
  await click(world, p[0], p[1]);
});

async function setDialogInput(world: World, dialog: string, type: string, value: string) {
  const page = world.requirePage();
  const e = await world.element(dialog);
  if (!e.shown) fail(`"${dialog}" is not open`);
  const input = page.locator(`${sel(dialog)} input[type="${type}"]`);
  if ((await input.count()) !== 1) fail(`"${dialog}" holds no single input of type ${type} (SEAMS.md)`);
  await input.fill(value, { timeout: 10_000 });
  await world.afterInput();
}

Step('the user picks the date {string} in the date dialog', async ({ world }, date: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) fail(`a date is written YYYY-MM-DD, not "${date}"`);
  await setDialogInput(world, 'date-dialog', 'date', date);
});

Step('the user sets the clock dialog to {string}', async ({ world }, time: string) => {
  if (!/^\d{2}:\d{2}$/.test(time)) fail(`the clock dialog is set to HH:mm, not "${time}"`);
  await setDialogInput(world, 'time-dialog', 'time', time);
});

/** Drags the slider's thumb along its track until its value text reads `value`, at that stop's middle. */
async function moveSlider(world: World, id: string, value: string, release: boolean) {
  const page = world.requirePage();
  const e = await world.shownElement(id);
  const valueId = `${id}-value`;
  const b = e.box!;
  const y = b.y + b.height / 2;
  const readValue = async () => (await world.element(valueId)).text;
  // Find the thumb: the slider's input of type range, or an element with role slider.
  const thumb = await page.evaluate((sid) => {
    const el = document.querySelector(`[data-testid="${sid}"]`)!;
    const t = el.matches('input[type=range], [role=slider]') ? el : el.querySelector('input[type=range], [role=slider]');
    if (!t) return null;
    const r = t.getBoundingClientRect();
    if (t instanceof HTMLInputElement) {
      const min = Number(t.min || 0);
      const max = Number(t.max || 100);
      const f = max > min ? (Number(t.value) - min) / (max - min) : 0;
      return { x: r.x + 10 + f * (r.width - 20), y: r.y + r.height / 2 };
    }
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  }, id);
  const start = thumb ?? { x: b.x + b.width / 2, y };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await world.afterInput();
  const hits: number[] = [];
  for (let x = b.x + 1; x <= b.x + b.width - 1; x += 1) {
    await page.mouse.move(x, start.y);
    await world.tick();
    if ((await readValue()) === value) hits.push(x);
    else if (hits.length) break;
  }
  if (!hits.length) {
    await page.mouse.up();
    fail(`no stop of "${id}" shows the value "${value}" in "${valueId}"`);
  }
  await page.mouse.move(hits[Math.floor(hits.length / 2)], start.y);
  await world.afterInput();
  if (release) {
    await page.mouse.up();
    await world.afterInput();
  }
}

Step('the user moves the slider {string} to {string}', async ({ world }, id: string, value: string) => {
  await moveSlider(world, id, value, true);
});

Step('the user moves the slider {string} to {string} and holds it', async ({ world }, id: string, value: string) => {
  await moveSlider(world, id, value, false);
});

Step('the user lets go of the slider {string}', async ({ world }, id: string) => {
  await world.shownElement(id);
  await world.requirePage().mouse.up();
  await world.afterInput();
});

const ACTION_KEYS: Record<string, string> = { Earlier: 'ArrowLeft', Later: 'ArrowRight', 'Zoom in': '+', 'Zoom out': '-' };

Step('the screen reader performs the action {string} on {string}', async ({ world }, action: string, id: string) => {
  // The web has no named accessibility actions; a screen reader acts through the element's keys
  // (WEB-11, TIME-12, UI-46). SEAMS.md.
  const key = ACTION_KEYS[action];
  if (!key) fail(`no web binding for the accessible action "${action}"`);
  const page = world.requirePage();
  const e = await world.element(id);
  if (!e.found) fail(`no element "${id}" is present`);
  await page.locator(sel(id)).first().focus();
  await page.keyboard.press(key);
  await world.afterInput();
});
