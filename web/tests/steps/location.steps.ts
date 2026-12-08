// STEPS.md "Steps: location and permissions": the browser's geolocation and its permission prompt
// (WEB-13), simulated in sim-script.ts and world.ts. A prompt without an arranged answer is
// answered `refused`. Trust-critical (PROJ-3).

import { Step } from '../support/fixtures';
import { check, fail, notStep } from '../support/helpers';

const ANSWERS = ['precise', 'approximate', 'allowed once', 'refused', 'refused for good'];

Step('location access is {string}', async ({ world }, access: string) => {
  world.applyAccess(access);
  await world.notifyPermission();
  await world.deliverPosition();
});

Step('location is switched off on the device', async ({ world }) => {
  world.locationOn = false;
  await world.deliverPosition();
});

Step('location is switched on on the device', async ({ world }) => {
  world.locationOn = true;
  await world.deliverPosition();
});

Step('the location dialog will be answered with {string}', async ({ world }, answer: string) => {
  if (!ANSWERS.includes(answer)) fail(`unknown answer "${answer}" of the location dialog`);
  world.dialogAnswers.push(answer);
});

Step('the location dialog was shown', async ({ world }) => {
  check(world.dialogsShown >= 1, 'the location dialog was not shown');
});

Step('the location dialog was not shown', async ({ world }) => {
  check(world.dialogsShown === 0, `the location dialog was shown ${world.dialogsShown} times`);
});

Step('the location dialog was shown {int} times', async ({ world }, n: number) => {
  check(world.dialogsShown === n, `the location dialog was shown ${world.dialogsShown} times, not ${n}`);
});

Step('the notification dialog will be answered with {string}', async ({ world: _world }, _p1: unknown) => notStep('the notification dialog will be answered'));
Step('the notification dialog was shown', async ({ world: _world }) => notStep('the notification dialog was shown'));
Step('the notification dialog was not shown', async ({ world: _world }) => notStep('the notification dialog was not shown'));

Step(
  'the device reports the position {float}, {float} with an accuracy of {float} m',
  async ({ world }, lat: number, lon: number, acc: number) => {
    world.position = { lat, lon, accuracy: acc, timestamp: world.simNow };
    await world.deliverPosition();
  },
);

Step('the device reports the position {float}, {float} without an accuracy', async ({ world }, lat: number, lon: number) => {
  world.position = { lat, lon, accuracy: null, timestamp: world.simNow };
  await world.deliverPosition();
});

Step(
  "the device's last known position is {float}, {float} with an accuracy of {float} m",
  async ({ world: _world }, _lat: number, _lon: number, _accuracy: number) => {
    // Web: browsers give a page no last known position (WEB-13); nothing the page can read.
  },
);

Step('the app receives position updates', async ({ world }) => {
  check(await world.receivesUpdates(), 'the app is not listening for position updates (no geolocation watch is active)');
});

Step('the app receives no position updates', async ({ world }) => {
  check(!(await world.receivesUpdates()), 'the app is listening for position updates (a geolocation watch is active)');
});

Step("the app's page in the system settings was opened", async ({ world: _world }) => notStep("the app's page in the system settings was opened"));
Step("the device's location settings were opened", async ({ world: _world }) => notStep("the device's location settings were opened"));
