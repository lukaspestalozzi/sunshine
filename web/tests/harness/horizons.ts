// Stated horizons and the stated sun (openspec/STEPS.md 4.3, step 202; D5.3): the seed of a page
// load carries them, and the hook takes a change while the app runs. Package 02 wrote the part
// with nothing stated; package 06 owns the file.

import type { HarnessSeed, SunPosition } from '../../src/testhook/contract.ts';
import { unwritten } from './unwritten.ts';
import type { World, WorldPart } from './world.ts';

export type StatedHorizon = HarnessSeed['horizons'][number];

export interface Horizons extends WorldPart {
  /** For the world: the horizons of the next page load's seed. */
  seedHorizons(): HarnessSeed['horizons'];
  /** For the world: the sun of the next page load's seed (step 202); null when none is stated. */
  seedSun(): SunPosition | null;
  /** States the horizon of a point, with 1440 angles (4.3); it holds from now on, also in the running app. */
  state(horizon: StatedHorizon): Promise<void>;
  /** Step 202: states the sun's position; it holds from now on, also in the running app. */
  stateSun(sun: SunPosition | null): Promise<void>;
}

export function createHorizons(_world: World): Horizons {
  return {
    seedHorizons: () => [],
    seedSun: () => null,
    state: unwritten('stated horizons', '06'),
    stateSun: unwritten('stated sun', '06'),
  };
}
