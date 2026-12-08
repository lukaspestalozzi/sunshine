// STEPS.md "Steps: the map": touch gestures through the DevTools touch events, mouse gestures
// through Playwright's mouse. A drag lifts without speed: its events come at one instant of the
// simulated clock; a fling moves 16 ms of the clock apart (SEAMS.md). Trust-critical (PROJ-3).

import { Step } from '../support/fixtures';
import { crosshair, gesture, touch, touchDrag, touchFling } from '../support/helpers';

Step('the map is centred on {float}, {float} at zoom {float}', async ({ world }, lat: number, lon: number, zoom: number) => {
  await world.hooks((t, a) => t.setCamera(a.lat, a.lon, a.zoom), { lat, lon, zoom });
  await world.afterInput();
});

Step('the user drags the map by {float} pt right and {float} pt down', async ({ world }, dx: number, dy: number) => {
  await touchDrag(world, await crosshair(world), dx, dy, true);
});

Step(
  'the user drags the map by {float} pt right and {float} pt down and keeps the finger down',
  async ({ world }, dx: number, dy: number) => {
    await touchDrag(world, await crosshair(world), dx, dy, false);
  },
);

Step('the user lifts the finger', async ({ world }) => {
  await gesture(world, async () => {
    await touch(world, 'touchEnd', []);
    await world.afterInput();
  });
});

Step('the user flings the map at {float} pt per s right and {float} pt per s down', async ({ world }, vx: number, vy: number) => {
  await touchFling(world, await crosshair(world), vx, vy);
});

Step('the user drags the map with the mouse by {float} pt right and {float} pt down', async ({ world }, dx: number, dy: number) => {
  const page = world.requirePage();
  const [x, y] = await crosshair(world);
  await gesture(world, async () => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 10 });
    await page.mouse.up();
    await world.afterInput();
  });
});

Step('the user pinches the map by {float} zoom levels', async ({ world }, dz: number) => {
  const [x, y] = await crosshair(world);
  const d0 = 100;
  const d1 = d0 * 2 ** dz;
  await gesture(world, async () => {
    await touch(world, 'touchStart', [
      { x: x - d0 / 2, y, id: 1 },
      { x: x + d0 / 2, y, id: 2 },
    ]);
    const steps = 10;
    for (let i = 1; i <= steps; i++) {
      const d = d0 + ((d1 - d0) * i) / steps;
      await touch(world, 'touchMove', [
        { x: x - d / 2, y, id: 1 },
        { x: x + d / 2, y, id: 2 },
      ]);
    }
    await touch(world, 'touchEnd', []);
    await world.afterInput();
  });
});

Step('the user rotates the map with two fingers by {float}°', async ({ world }, deg: number) => {
  const [x, y] = await crosshair(world);
  const r = 60;
  const at = (a: number, id: number, sign: number) => {
    const rad = (a * Math.PI) / 180;
    return { x: x + sign * r * Math.cos(rad), y: y + sign * r * Math.sin(rad), id };
  };
  await gesture(world, async () => {
    await touch(world, 'touchStart', [at(0, 1, -1), at(0, 2, 1)]);
    const steps = 10;
    for (let i = 1; i <= steps; i++) {
      // Clockwise on the screen, whose y axis points down.
      const a = (deg * i) / steps;
      await touch(world, 'touchMove', [at(a, 1, -1), at(a, 2, 1)]);
    }
    await touch(world, 'touchEnd', []);
    await world.afterInput();
  });
});

Step('the user tilts the map with two fingers by {float}°', async ({ world }, deg: number) => {
  const [x, y] = await crosshair(world);
  // Two fingers side by side move up together; 2 pt of movement per degree of tilt.
  const dy = -2 * deg;
  await gesture(world, async () => {
    await touch(world, 'touchStart', [
      { x: x - 40, y, id: 1 },
      { x: x + 40, y, id: 2 },
    ]);
    const steps = 10;
    for (let i = 1; i <= steps; i++) {
      await touch(world, 'touchMove', [
        { x: x - 40, y: y + (dy * i) / steps, id: 1 },
        { x: x + 40, y: y + (dy * i) / steps, id: 2 },
      ]);
    }
    await touch(world, 'touchEnd', []);
    await world.afterInput();
  });
});

async function tapAt(world: any, dx: number, dy: number, times: number) {
  const [x, y] = await crosshair(world);
  await gesture(world, async () => {
    for (let i = 0; i < times; i++) {
      await touch(world, 'touchStart', [{ x: x + dx, y: y + dy, id: 1 }]);
      await touch(world, 'touchEnd', []);
      await world.tick();
    }
    await world.afterInput();
  });
}

Step('the user taps the map at {float} pt right and {float} pt down from the crosshair', async ({ world }, dx: number, dy: number) => {
  await tapAt(world, dx, dy, 1);
});

Step(
  'the user double-taps the map at {float} pt right and {float} pt down from the crosshair',
  async ({ world }, dx: number, dy: number) => {
    await tapAt(world, dx, dy, 2);
  },
);

Step(
  'the user clicks the map at {float} pt right and {float} pt down from the crosshair',
  async ({ world }, dx: number, dy: number) => {
    const [x, y] = await crosshair(world);
    await world.requirePage().mouse.click(x + dx, y + dy);
    await world.afterInput();
  },
);

Step(
  'the user double-clicks the map at {float} pt right and {float} pt down from the crosshair',
  async ({ world }, dx: number, dy: number) => {
    const [x, y] = await crosshair(world);
    await world.requirePage().mouse.dblclick(x + dx, y + dy);
    await world.afterInput();
  },
);

async function wheel(world: any, deltaY: number) {
  const [x, y] = await crosshair(world);
  const page = world.requirePage();
  await page.mouse.move(x, y);
  await page.mouse.wheel(0, deltaY);
  await world.afterInput();
}

Step('the user turns the mouse wheel forward over the map', async ({ world }) => {
  await wheel(world, -100);
});

Step('the user turns the mouse wheel backward over the map', async ({ world }) => {
  await wheel(world, 100);
});
