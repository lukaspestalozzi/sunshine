// STEPS.md "Steps: stored values": the site's storage, in the form SEAMS.md gives.
// Trust-critical (PROJ-3).

import { Step } from '../support/fixtures';
import { check, fail, notStep } from '../support/helpers';
import { ANSWERS_KEY, LAST_VIEW_KEY, PLACES_KEY, SETTINGS_KEY, type World } from '../support/world';

async function json(world: World, key: string): Promise<any> {
  const s = await world.readStorage();
  if (!(key in s)) return undefined;
  try {
    return JSON.parse(s[key]);
  } catch {
    fail(`the stored ${key} is not JSON: ${s[key].slice(0, 100)}`);
  }
}

Step('the setting {string} is stored as {string}', async ({ world }, label: string, value: string) => {
  const s = (await json(world, SETTINGS_KEY)) ?? {};
  check(s[label] === value, `the setting "${label}" is stored as ${JSON.stringify(s[label])}, not "${value}"`);
});

Step('the last view is stored as {float}, {float} at zoom {float}', async ({ world }, lat: number, lon: number, zoom: number) => {
  const v = await json(world, LAST_VIEW_KEY);
  if (!v) fail('no last view is stored');
  check(
    Math.abs(v.lat - lat) <= 0.0001 + 1e-9 && Math.abs(v.lon - lon) <= 0.0001 + 1e-9 && Math.abs(v.zoom - zoom) <= 0.01 + 1e-9,
    `the last view is stored as ${v.lat}, ${v.lon} at zoom ${v.zoom}`,
  );
});

Step('no last view is stored', async ({ world }) => {
  const s = await world.readStorage();
  check(!(LAST_VIEW_KEY in s), `a last view is stored: ${s[LAST_VIEW_KEY]}`);
});

Step('the saved place {string} is stored', async ({ world }, key: string) => {
  const p = (await json(world, PLACES_KEY)) ?? {};
  check(Object.prototype.hasOwnProperty.call(p, key), `no saved place ${key} is stored (stored: ${Object.keys(p).join(', ')})`);
});

Step('{int} saved places are stored', async ({ world }, n: number) => {
  const p = (await json(world, PLACES_KEY)) ?? {};
  const k = Object.keys(p).length;
  check(k === n, `${k} saved places are stored, not ${n}`);
});

Step('{int} saved answers are stored', async ({ world }, n: number) => {
  const a = (await json(world, ANSWERS_KEY)) ?? [];
  check(Array.isArray(a), `the stored ${ANSWERS_KEY} is not a list`);
  check(a.length === n, `${a.length} saved answers are stored, not ${n}`);
});

Step('the map tile {string} is stored', async ({ world: _world }, _p1: unknown) => notStep('the map tile … is stored'));
Step('the map tile {string} is not stored', async ({ world: _world }, _p1: unknown) => notStep('the map tile … is not stored'));
Step('the elevation tile {string} is stored', async ({ world: _world }, _p1: unknown) => notStep('the elevation tile … is stored'));
Step('the elevation tile {string} is not stored', async ({ world: _world }, _p1: unknown) => notStep('the elevation tile … is not stored'));
Step('the elevation tile {string} is stored as not published', async ({ world: _world }, _p1: unknown) => notStep('the elevation tile … is stored as not published'));
