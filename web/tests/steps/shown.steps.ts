// STEPS.md "Steps: what is shown". Texts are read as STEPS.md "Elements, positions and values"
// defines them (support/dom.ts). Trust-critical (PROJ-3).

import { Step } from '../support/fixtures';
import { check, dayInstant, describeInstant, fail, notStep, selectedDate } from '../support/helpers';
import { iconInfo } from '../support/dom';
import { periodListsMatch } from '../cases/compare';
import { instantOn, naive, offsetMinutes, timesInText } from '../support/time';
import type { World } from '../support/world';

const q = (s: string) => JSON.stringify(s);

async function text(world: World, id: string): Promise<string> {
  const e = await world.element(id);
  if (!e.found) fail(`no element "${id}" is present`);
  if (!e.shown) fail(`"${id}" is not shown, so it has no visible text`);
  return e.text;
}

Step('{string} is shown', async ({ world }, id: string) => {
  const e = await world.element(id);
  check(e.found, `no element "${id}" is present`);
  check(e.shown, `"${id}" is present but not visible in the window`);
});

Step('{string} is not shown', async ({ world }, id: string) => {
  const e = await world.element(id);
  check(!e.shown, `"${id}" is shown`);
});

Step('{string} is shown within {float} s', async ({ world }, id: string, s: number) => {
  const ok = await world.within(s, async () => (await world.element(id)).shown);
  check(ok, `"${id}" was not shown within ${s} s`);
});

Step('{string} disappears within {float} s', async ({ world }, id: string, s: number) => {
  const ok = await world.within(s, async () => !(await world.element(id)).shown);
  check(ok, `"${id}" was still shown after ${s} s`);
});

Step('{string} is still shown after {float} s', async ({ world }, id: string, s: number) => {
  const end = world.simNow + Math.round(s * 1000);
  check((await world.element(id)).shown, `"${id}" is not shown`);
  while (world.simNow < end) {
    await world.advance(Math.min(100, end - world.simNow));
    await world.quiesce();
    check((await world.element(id)).shown, `"${id}" disappeared ${(s - (end - world.simNow) / 1000).toFixed(1)} s into the ${s} s`);
  }
});

Step('the text of {string} is {string}', async ({ world }, id: string, want: string) => {
  const got = await text(world, id);
  check(got === want, `the text of "${id}" is ${q(got)}, not ${q(want)}`);
});

Step('the text of {string} is not {string}', async ({ world }, id: string, want: string) => {
  const got = await text(world, id);
  check(got !== want, `the text of "${id}" is ${q(got)}`);
});

Step('the text of {string} contains {string}', async ({ world }, id: string, part: string) => {
  const got = await text(world, id);
  check(got.includes(part), `the text of "${id}" is ${q(got)}, without ${q(part)}`);
});

Step('the text of {string} does not contain {string}', async ({ world }, id: string, part: string) => {
  const e = await world.element(id);
  if (!e.found || !e.shown) return;
  check(!e.text.includes(part), `the text of "${id}" is ${q(e.text)}, which contains ${q(part)}`);
});

Step('the text of {string} becomes {string} within {float} s', async ({ world }, id: string, want: string, s: number) => {
  let last = '';
  const ok = await world.within(s, async () => {
    const e = await world.element(id);
    last = e.shown ? e.text : '(not shown)';
    return e.shown && e.text === want;
  });
  check(ok, `the text of "${id}" did not become ${q(want)} within ${s} s; it is ${q(last)}`);
});

/** A time of the text as an instant of the selected day, with the offset written after it if any. */
async function textInstant(world: World, t: { time: string; offset: string | null }): Promise<number> {
  return dayInstant(world, t.offset ? `${t.time} ${t.offset}` : t.time);
}

Step('the text of {string} shows the time {string} within {int} min', async ({ world }, id: string, want: string, tol: number) => {
  const got = await text(world, id);
  const times = timesInText(got);
  if (!times.length) fail(`the text of "${id}" is ${q(got)}, without a time HH:mm`);
  const a = await textInstant(world, times[0]);
  const b = await dayInstant(world, want);
  check(Math.abs(a - b) <= tol * 60000, `"${id}" shows ${describeInstant(world, a)} (${q(got)}), not ${describeInstant(world, b)} within ${tol} min`);
});

Step('the times in {string} are {string} within {int} min', async ({ world }, id: string, want: string, tol: number) => {
  const got = await text(world, id);
  const times = timesInText(got);
  const expected = want.split(',').map((s) => s.trim());
  check(times.length === expected.length, `the text of "${id}" is ${q(got)}: ${times.length} times, not ${expected.length}`);
  for (let i = 0; i < expected.length; i++) {
    const a = await textInstant(world, times[i]);
    const b = await dayInstant(world, expected[i]);
    check(Math.abs(a - b) <= tol * 60000, `time ${i + 1} of "${id}" (${q(got)}) is ${describeInstant(world, a)}, not ${describeInstant(world, b)} within ${tol} min`);
  }
});

function duration(s: string): number | null {
  const m = /(\d+) h (\d+) min/.exec(s);
  return m ? +m[1] * 60 + +m[2] : null;
}

Step('the text of {string} shows the duration {string} within {int} min', async ({ world }, id: string, want: string, tol: number) => {
  const got = await text(world, id);
  const a = duration(got);
  const b = duration(want);
  if (b === null) fail(`a duration is written "<h> h <m> min", not ${q(want)}`);
  check(a !== null && Math.abs(a - b) <= tol, `the text of "${id}" is ${q(got)}, not the duration ${q(want)} within ${tol} min`);
});

function firstNumber(s: string): number | null {
  const m = /-?\d+(?:\.\d+)?/.exec(s);
  return m ? Number(m[0]) : null;
}

Step('the number in {string} is {float} within {float}', async ({ world }, id: string, want: number, tol: number) => {
  const got = await text(world, id);
  const n = firstNumber(got);
  check(n !== null && Math.abs(n - want) <= tol + 1e-9, `the text of "${id}" is ${q(got)}: its number is not ${want} within ${tol}`);
});

Step('the text of {string} is shown on {int} lines', async ({ world }, id: string, n: number) => {
  const e = await world.shownElement(id);
  check(e.lines.length === n, `"${id}" is laid out on ${e.lines.length} lines (${JSON.stringify(e.lines)}), not ${n}`);
});

Step('line {int} of {string} is {string}', async ({ world }, n: number, id: string, want: string) => {
  const e = await world.shownElement(id);
  const got = e.lines[n - 1];
  check(got === want, `line ${n} of "${id}" is ${got === undefined ? 'absent' : q(got)}, not ${q(want)} (lines ${JSON.stringify(e.lines)})`);
});

Step('{int} entries {string} are shown', async ({ world }, n: number, id: string) => {
  for (let i = 1; i <= n; i++) {
    const e = await world.element(`${id}-${i}`);
    check(e.shown, `"${id}-${i}" is not shown`);
  }
  const extra = await world.element(`${id}-${n + 1}`);
  check(!extra.shown, `"${id}-${n + 1}" is shown too`);
});

Step('{string} is enabled', async ({ world }, id: string) => {
  const e = await world.shownElement(id);
  check(e.enabled, `"${id}" does not react to taps`);
});

Step('{string} is disabled', async ({ world }, id: string) => {
  const e = await world.shownElement(id);
  check(!e.enabled, `"${id}" reacts to taps`);
});

Step('{string} is selected', async ({ world }, id: string) => {
  const e = await world.shownElement(id);
  check(e.selected, `"${id}" is not selected`);
});

Step('{string} is not selected', async ({ world }, id: string) => {
  const e = await world.shownElement(id);
  check(!e.selected, `"${id}" is selected`);
});

Step('{string} has the keyboard focus', async ({ world }, id: string) => {
  const e = await world.element(id);
  check(e.found && e.focused, `"${id}" does not have the keyboard focus`);
});

async function keyboardShown(world: World): Promise<boolean> {
  return world.requirePage().evaluate(() => {
    const a = document.activeElement as HTMLElement | null;
    if (!a) return false;
    if (a.isContentEditable || a.tagName === 'TEXTAREA') return true;
    return a.tagName === 'INPUT' && /^(text|search|email|url|tel|number|password|)$/.test((a as HTMLInputElement).type);
  });
}

Step('the keyboard is shown', async ({ world }) => {
  check(await keyboardShown(world), 'the focus is not in a text field, so no keyboard is shown');
});

Step('the keyboard is not shown', async ({ world }) => {
  check(!(await keyboardShown(world)), 'the focus is in a text field');
});

Step('{string} shows the icon {string}', async ({ world }, id: string, name: string) => {
  await world.shownElement(id);
  const i = await world.requirePage().evaluate(iconInfo, id);
  check(i.names.includes(name), `"${id}" shows the icons ${JSON.stringify(i.names)}, not "${name}" (data-icon, SEAMS.md)`);
});

Step('the icon of {string} pulses', async ({ world }, id: string) => {
  await world.shownElement(id);
  const i = await world.requirePage().evaluate(iconInfo, id);
  check(i.name !== null, `"${id}" has no icon (data-icon, SEAMS.md)`);
  check(i.pulsing, `the icon of "${id}" runs no animation of its opacity`);
});

Step('the icon of {string} does not pulse', async ({ world }, id: string) => {
  await world.shownElement(id);
  const i = await world.requirePage().evaluate(iconInfo, id);
  check(i.name !== null, `"${id}" has no icon (data-icon, SEAMS.md)`);
  check(!i.pulsing, `the icon of "${id}" runs an animation of its opacity`);
});

Step('the icon of {string} is drawn at {int} % opacity', async ({ world }, id: string, p: number) => {
  await world.shownElement(id);
  const i = await world.requirePage().evaluate(iconInfo, id);
  check(i.name !== null, `"${id}" has no icon (data-icon, SEAMS.md)`);
  check(Math.abs(i.opacity * 100 - p) <= 0.5, `the icon of "${id}" is drawn at ${(i.opacity * 100).toFixed(1)} % opacity, not ${p} %`);
});

Step('the link {string} was opened outside the app', async ({ world }, url: string) => {
  await world.tick();
  const norm = (u: string) => {
    try {
      return new URL(u).href;
    } catch {
      return u;
    }
  };
  check(world.links.some((l) => norm(l) === norm(url)), `the link ${url} was not opened in a new tab (opened: ${JSON.stringify(world.links)})`);
  check(!(await world.appNavigatedAway()), "the app's own tab did not stay as it was: it navigated");
});

Step('no link was opened', async ({ world }) => {
  await world.tick();
  check(world.links.length === 0, `links were opened: ${JSON.stringify(world.links)}`);
  check(!(await world.appNavigatedAway()), "the app's own tab navigated away");
});

Step('the download notification shows the title {string} and the progress {string}', async ({ world: _world }, _p1: unknown, _p2: unknown) =>
  notStep('the download notification'),
);
Step('no download notification is shown', async ({ world: _world }) => notStep('no download notification is shown'));

async function wakeLocks(world: World): Promise<number> {
  return world.requirePage().evaluate(() => {
    const sim = (window as any).__sunshineSim;
    return document.visibilityState === 'visible' ? sim.wakeLocksHeld() : 0;
  });
}

Step('the app keeps the screen on', async ({ world }) => {
  check((await wakeLocks(world)) > 0, 'the page holds no screen wake lock');
});

Step('the app lets the screen turn off', async ({ world }) => {
  check((await wakeLocks(world)) === 0, 'the page holds a screen wake lock');
});

/** The periods `<start>–<end>` of a headline (PSUN-9) as instants of the selected day. */
function periodsOf(s: string, date: string, zone: string, selectedOffset: string): [number, number][] {
  const out: [number, number][] = [];
  const re = /(\d{2}:\d{2})( UTC(?:[+-]\d{1,2}(?::\d{2})?)?)?–(\d{2}:\d{2})( UTC(?:[+-]\d{1,2}(?::\d{2})?)?)?/g;
  let m: RegExpExecArray | null;
  const at = (t: string, off: string | undefined, end: boolean) => {
    if (end && t === '00:00') return instantOn(date, '24:00', zone);
    return instantOn(date, `${t} ${off ? off.trim() : selectedOffset}`, zone);
  };
  while ((m = re.exec(s))) out.push([at(m[1], m[2], false), at(m[3], m[4], true)]);
  return out;
}

Step(
  'the sun periods in {string} match {string} within {int} min, ignoring periods and gaps shorter than {int} min',
  async ({ world }, id: string, want: string, boundary: number, sliver: number) => {
    const got = await text(world, id);
    const zone = world.launchZone;
    const sel = await world.element('selected-time');
    const d = await selectedDate(world);
    // The selected time's offset: that of the selected time shown on the time chip.
    const tm = /(\d{2}):(\d{2})/.exec(sel.text);
    const selInstant = tm ? instantOn(d, `${tm[1]}:${tm[2]}`, zone) : naive(d, 12, 0);
    const off = offsetMinutes(selInstant, zone);
    const a = Math.abs(off);
    const selectedOffset = off === 0 ? 'UTC' : `UTC${off < 0 ? '-' : '+'}${Math.floor(a / 60)}${a % 60 ? ':' + String(a % 60).padStart(2, '0') : ''}`;
    const gotPeriods = periodsOf(got, d, zone, selectedOffset);
    if (!gotPeriods.length) fail(`the text of "${id}" is ${q(got)}: it holds no sun period`);
    const wantPeriods = periodsOf(want, d, zone, selectedOffset);
    if (!wantPeriods.length) fail(`no expected period in ${q(want)}`);
    check(
      periodListsMatch(wantPeriods, gotPeriods, boundary * 60000, sliver * 60000),
      `the sun periods of "${id}" (${q(got)}) do not match ${q(want)} within ${boundary} min, ignoring slivers under ${sliver} min`,
    );
  },
);
