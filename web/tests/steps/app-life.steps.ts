// STEPS.md "Steps: stored data and the app's life". The stored form is the one SEAMS.md gives.
// Trust-critical (PROJ-3).

import { Step } from '../support/fixtures';
import { fail, notStep } from '../support/helpers';
import { LAST_VIEW_KEY } from '../support/world';

Step('the app is freshly installed', async ({ world }) => {
  await world.freshInstall();
});

Step('the stored setting {string} is {string}', async ({ world }, label: string, value: string) => {
  world.storeSetting(label, value);
});

Step('the stored setting {string} holds a value of another type', async ({ world }, label: string) => {
  // Every stored setting is a text (SEAMS.md); a number is another type.
  world.storeSetting(label, 7);
});

Step('the stored settings cannot be read', async ({ world }) => {
  let seed = 0x5eed;
  let raw = '';
  for (let i = 0; i < 256; i++) {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
    raw += String.fromCharCode((seed >>> 16) & 255);
  }
  world.settingWrites = [];
  world.settingsRaw = raw;
});

Step('the stored last view is {float}, {float} at zoom {float}', async ({ world }, lat: number, lon: number, zoom: number) => {
  world.store(() => ({ [LAST_VIEW_KEY]: JSON.stringify({ lat, lon, zoom }) }));
});

Step('the stored last view has no zoom', async ({ world }) => {
  world.store(() => ({ [LAST_VIEW_KEY]: JSON.stringify({ lat: 46.6863, lon: 7.8632 }) }));
});

Step('the browser refuses storage for the site', async ({ world }) => {
  world.state.storageRefused = true;
  await world.pushState();
});

Step('the device holds the saved place {string} received {float} days ago', async ({ world }, result: string, days: number) => {
  world.placeFromResult(result, days);
});

Step(
  'the device holds a saved answer for {string} around {string} received {float} days ago, listing {string}',
  async ({ world }, text: string, around: string, days: number, listing: string) => {
    const m = /^(-?\d+(?:\.\d+)?), (-?\d+(?:\.\d+)?)$/.exec(around);
    if (!m) fail(`a rounded crosshair is written "lat, lon", not "${around}"`);
    const keys = listing.trim() === '' ? [] : listing.split(', ').map((k) => k.trim());
    for (const k of keys) if (!/^[NWR]\d+$/.test(k)) fail(`a saved place's key is N, W or R and a number, not "${k}"`);
    world.answerWrites.push(() => ({
      text,
      lat: Number(m[1]),
      lon: Number(m[2]),
      received: world.simNow - Math.round(days * 86400000),
      keys,
    }));
  },
);

Step('the elevation tiles of the set {string} are stored on the device', async ({ world: _world }, _p1: unknown) =>
  notStep('the elevation tiles of a set are stored on the device'),
);
Step('the map tile {string} is stored, received {float} s ago with the headers {string}', async ({ world: _world }, _p1: unknown, _p2: unknown, _p3: unknown) =>
  notStep('a map tile is stored with headers'),
);
Step('the elevation tile {string} is stored, received {float} s ago with the headers {string}', async ({ world: _world }, _p1: unknown, _p2: unknown, _p3: unknown) =>
  notStep('an elevation tile is stored with headers'),
);

Step("the app's version name is {string}", async ({ world }, name: string) => {
  world.state.appConfig.versionName = name;
  await world.pushState();
});

Step('the app is launched', async ({ world }) => {
  await world.launch();
});

Step('the page is reloaded', async ({ world }) => {
  await world.reload();
});

Step('the app goes to the background', async ({ world }) => {
  await world.setVisibility(true);
});

Step('the app returns to the foreground', async ({ world }) => {
  await world.setVisibility(false);
  await world.afterInput();
});

Step('the platform ends the app in the background and recreates it', async ({ world: _world }) =>
  notStep('the platform ends the app in the background and recreates it'),
);

Step('the user closes the app', async ({ world }) => {
  await world.closeApp();
});

Step("the app's process ends", async ({ world: _world }) => notStep("the app's process ends"));

Step('the stored elevation tile {string} cannot be removed', async ({ world: _world }, _p1: unknown) => notStep('a stored elevation tile cannot be removed'));

