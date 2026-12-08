// STEPS.md "Steps: drawn states": the states UI-54 exposes for tests, as SEAMS.md names them.
// Trust-critical (PROJ-3).

import { Step } from '../support/fixtures';
import { angleDiff, camera, check, dayInstant, describeInstant, fail, metresPerPt, positionAt, stripSteps } from '../support/helpers';
import type { World } from '../support/world';

const STATES = ['sun', 'shade', 'night', 'unknown', 'not computed'];

async function attr(world: World, id: string, name: string): Promise<string> {
  const e = await world.element(id);
  if (!e.found) fail(`no element "${id}" is present`);
  const v = e.attrs[name];
  if (v === undefined) fail(`"${id}" exposes no ${name} (UI-54, SEAMS.md)`);
  return v;
}

Step('the state badge shows the state {string}', async ({ world }, want: string) => {
  if (!STATES.includes(want)) fail(`unknown state "${want}"`);
  const got = await attr(world, 'sun-state', 'data-state');
  check(got === want, `the state badge's state is "${got}", not "${want}"`);
});

async function stateAt(world: World, time: string): Promise<string> {
  const steps = await stripSteps(world);
  const t = await dayInstant(world, time);
  const s = steps.find(([at]) => at === t);
  if (!s) fail(`the strip has no step at ${describeInstant(world, t)}`);
  return s[1];
}

Step('the strip state at {string} is {string}', async ({ world }, time: string, want: string) => {
  if (!STATES.includes(want)) fail(`unknown state "${want}"`);
  const got = await stateAt(world, time);
  check(got === want, `the strip's step at ${time} is "${got}", not "${want}"`);
});

Step('the strip states from {string} to {string} are {string}', async ({ world }, from: string, to: string, want: string) => {
  if (!STATES.includes(want)) fail(`unknown state "${want}"`);
  const steps = await stripSteps(world);
  const a = await dayInstant(world, from);
  const b = await dayInstant(world, to);
  const inside = steps.filter(([t]) => t >= a && t <= b);
  check(inside.length > 0, `the strip has no step from ${from} to ${to}`);
  const bad = inside.find(([, s]) => s !== want);
  if (bad) fail(`the strip's step at ${describeInstant(world, bad[0])} is "${bad[1]}", not "${want}"`);
});

Step('the time tape strip has {int} steps', async ({ world }, n: number) => {
  const steps = await stripSteps(world);
  check(steps.length === n, `the strip exposes ${steps.length} steps, not ${n}`);
});

async function boundary(world: World, state: string, from: string, to: string, last: boolean) {
  const steps = await stripSteps(world);
  const others = steps.filter(([, s]) => s !== state);
  if (!others.length) fail(`every step of the strip is "${state}"`);
  const pick = last ? others[others.length - 1] : others[0];
  const a = await dayInstant(world, from);
  const b = await dayInstant(world, to);
  check(pick[0] >= a && pick[0] <= b, `the ${last ? 'last' : 'first'} step that is not "${state}" is at ${describeInstant(world, pick[0])}, not between ${from} and ${to}`);
}

Step('the first strip step that is not {string} is between {string} and {string}', async ({ world }, s: string, a: string, b: string) => {
  await boundary(world, s, a, b, false);
});

Step('the last strip step that is not {string} is between {string} and {string}', async ({ world }, s: string, a: string, b: string) => {
  await boundary(world, s, a, b, true);
});

Step('the time under the needle is {string}', async ({ world }, time: string) => {
  const got = Number(await attr(world, 'time-tape-needle', 'data-time'));
  const want = await dayInstant(world, time);
  check(Math.floor(got / 1000) === Math.floor(want / 1000), `the time under the needle is ${describeInstant(world, got)}, not ${describeInstant(world, want)}`);
});

Step('the sun line is {string}', async ({ world }, style: string) => {
  const got = await attr(world, 'sun-line', 'data-style');
  check(got === style, `the sun line is "${got}", not "${style}"`);
});

Step('the sun line points to {float}° within {float}°', async ({ world }, az: number, tol: number) => {
  const got = Number(await attr(world, 'sun-line', 'data-azimuth'));
  check(Number.isFinite(got) && angleDiff(got, az) <= tol + 1e-9, `the sun line points to ${got}°, not ${az}° within ${tol}°`);
});

Step('the sun line is {float} pt long within {float} pt', async ({ world }, len: number, tol: number) => {
  const got = Number(await attr(world, 'sun-line', 'data-length'));
  check(Number.isFinite(got) && Math.abs(got - len) <= tol + 1e-9, `the sun line is ${got} pt long, not ${len} pt within ${tol} pt`);
});

Step('the position dot is {string}', async ({ world }, state: string) => {
  const got = await attr(world, 'position-dot', 'data-state');
  check(got === state, `the position dot is "${got}", not "${state}"`);
});

Step('the position dot is at {float}, {float} within {float}°', async ({ world }, lat: number, lon: number, tol: number) => {
  const e = await world.shownElement('position-dot');
  const b = e.box!;
  const [plat, plon] = await positionAt(world, b.x + b.width / 2, b.y + b.height / 2);
  check(
    Math.abs(plat - lat) <= tol + 1e-9 && Math.abs(plon - lon) <= tol + 1e-9,
    `the position dot is drawn at ${plat.toFixed(6)}, ${plon.toFixed(6)}, not ${lat}, ${lon} within ${tol}°`,
  );
});

Step('the accuracy circle has a radius of {float} m within {float} %', async ({ world }, r: number, pct: number) => {
  const e = await world.shownElement('position-accuracy');
  const b = e.box!;
  const [lat] = await positionAt(world, b.x + b.width / 2, b.y + b.height / 2);
  const c = await camera(world);
  const got = (b.width / 2) * metresPerPt(lat, c.zoom);
  check(Math.abs(got - r) <= (r * pct) / 100 + 1e-9, `the accuracy circle's radius is ${got.toFixed(1)} m, not ${r} m within ${pct} %`);
});

Step('the time tape labels its hour ticks {string}', async ({ world }, want: string) => {
  const raw = await attr(world, 'time-tape', 'data-hour-labels');
  let labels: unknown;
  try {
    labels = JSON.parse(raw);
  } catch {
    fail(`"time-tape" data-hour-labels is not JSON: ${raw}`);
  }
  if (!Array.isArray(labels)) fail('"time-tape" data-hour-labels is not a list');
  const got = labels.join(', ');
  check(got === want, `the hour ticks are labelled "${got}", not "${want}"`);
});
