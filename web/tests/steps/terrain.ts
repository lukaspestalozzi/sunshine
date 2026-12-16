// The steps of terrain, horizon and sun (openspec/STEPS.md 6.3): 20 to 24 and 202. Package 06.
//
// Each is a world step: it changes the world from now on, before a launch or while the app runs
// (4: "a world step later in a scenario changes it at that moment"). None takes S. All are
// available in every engine: they change what the routes answer and what the seed or the hook
// carries.

import { completeProfile, profileFromTable, statedSun } from '../harness/horizons.ts';
import { alternatives, angle, arg, height, position, sets } from '../harness/params.ts';
import { defineStep } from '../harness/registry.ts';
import { parseTerrainTable, pinnedTerrain, plainTerrain } from '../harness/terrain.ts';

// 20: the terrain is a plain at {height}
// Synthetic terrain: every position has that height, so every elevation tile is the one uniform tile of that
// height (encoded once per height). Replaces the terrain given before; tiles requested from now on are answered
// from it. The height must be one that Terrarium encodes (-32768 m to below 32768 m).
defineStep(20, async (world, call) => {
  world.terrain.set(plainTerrain(height(arg(call, 'height'))));
});

// 21: the terrain around {position} is:
// Synthetic terrain anchored at the position (4.3), read from the table by `parseTerrainTable`. What the row
// leaves to the definitions:
// - the columns are found by their names in the header row; a column that a row's part does not use is empty;
// - `ground` and `plain` give an absolute height; there is at most one of each;
// - a `sector` and `no heights` need `from` < `to`, both at or above 0 m; a band's `from` and `to` may be negative;
// - a range of azimuths that holds every grid azimuth of TERR-4 (`0°–359.75°`) is every direction;
// - a band's distance north is (latitude − the anchor's latitude) × 111 194.93 m per degree (the sphere of
//   EARTH-3), as spec/cases/README.md 2.5 measures n;
// - a tile is unavailable (HTTP 500) when its square, edges included, comes within 5 mm of a `no heights` part;
//   the heights of every other tile are the heights at its pixel centres, rounded to 1/256 m.
defineStep(21, async (world, call) => {
  world.terrain.set(parseTerrainTable(position(arg(call, 'position')), call.table));
});

// 22: the terrain is the pinned tile set/sets {sets}
// Real terrain: exactly the rows of spec/testdata/manifest.csv of the sets named (4.3). A set that the manifest
// does not have fails the step. From now on a request for an elevation tile outside the sets fails the scenario
// in the step during which it is sent (4.7), also when a rule of 6.2 or the cache answers it.
defineStep(22, async (world, call) => {
  const named = sets(arg(call, 'sets'));
  const word = alternatives(call)[0];
  if ((word === 'set') !== (named.length === 1))
    throw new Error(`step 22 writes "set" for one tile set and "sets" for more, here ${named.length}`);
  world.terrain.set(pinnedTerrain(named));
});

// 23: the horizon at {position} is complete at {angle} in every direction
// A complete profile: the angle at each of the 1440 grid azimuths (4.3). Before a launch it goes into the seed of
// every page load that follows; while the app runs the hook takes it at once (`setHorizons`). A horizon stated
// again for the same position replaces the earlier one; horizons of other positions stay.
defineStep(23, async (world, call) => {
  await world.horizons.state(completeProfile(position(arg(call, 'position')), angle(arg(call, 'angle'))));
});

// 24: the horizon at {position} is:
// A profile by rows (`profileFromTable`), later rows overriding earlier ones; the rows must cover every grid
// azimuth, or the step fails. A single azimuth must be a grid azimuth; a range takes every grid azimuth within
// it, clockwise, both ends included. Where any row gives `upper`, the profile carries the upper bounds of TERR-5
// beside the angles (`HarnessSeed.horizons[].upper`), and a complete azimuth has its angle as its upper bound.
// It reaches the app as step 23 says.
defineStep(24, async (world, call) => {
  await world.horizons.state(profileFromTable(position(arg(call, 'position')), call.table));
});

// 202: the sun at the crosshair is at the azimuth {angle} and the geometric elevation {angle}
// A synthetic sun (4.6 item 7): before a launch it goes into the seed, while the app runs the hook takes it at
// once (`setSun`); it shows from the app's next computation of the sun position, as the row says. The azimuth is
// taken around the circle (from 0° to below 360°); the elevation lies from -90° to 90°.
defineStep(202, async (world, call) => {
  await world.horizons.stateSun(statedSun(angle(arg(call, 'angle', 0)), angle(arg(call, 'angle', 1))));
});
