// Stated horizons and the stated sun (openspec/STEPS.md 4.3, steps 23, 24 and 202; D5.3). Package 06.
//
// The seed of a page load carries them, and the hook takes a change while the app runs. A
// horizon is stated on TERR-4's grid of 1440 azimuths; the app takes it between grid azimuths as
// TERR-4 and TERR-5 say, wherever the crosshair is within 0.00015° of the location (4.3).

import type { LatLon } from '../../src/core/types.ts';
import type { HarnessSeed, SunPosition } from '../../src/testhook/contract.ts';
import { angle as readAngle } from './params.ts';
import { readAzimuths } from './terrain.ts';
import type { World, WorldPart } from './world.ts';

export type StatedHorizon = HarnessSeed['horizons'][number];

/** TERR-4: 1440 azimuths, every 0.25°. */
export const GRID_AZIMUTHS = 1440;
export const GRID_STEP_DEG = 0.25;

/** An angle of a horizon: from -90° to 90°. */
function checkAngle(deg: number, what: string): void {
  if (!(deg >= -90 && deg <= 90)) throw new Error(`${what}: a horizon's angle lies from -90° to 90°, not ${deg}°`);
}

/** Step 23: the same angle at every grid azimuth. */
export function completeProfile(at: LatLon, deg: number): StatedHorizon {
  checkAngle(deg, 'step 23');
  return { at, angles: new Array<number>(GRID_AZIMUTHS).fill(deg) };
}

/** The grid azimuths, as indices, that `azimuths` of step 24 names: `0°–359.75°`, `80°–100°` (clockwise, both
 *  included) or one grid azimuth. A single azimuth must be one of the grid. */
export function gridIndices(raw: string): number[] {
  const az = readAzimuths(raw);
  if (az.width === 0) {
    const i = az.from / GRID_STEP_DEG;
    if (Math.abs(i - Math.round(i)) > 1e-9) throw new Error(`${raw} is no grid azimuth of TERR-4 (every 0.25°)`);
    return [Math.round(i) % GRID_AZIMUTHS];
  }
  if (az.width >= 360) return Array.from({ length: GRID_AZIMUTHS }, (_, i) => i);
  const first = Math.ceil(az.from / GRID_STEP_DEG - 1e-9);
  const last = Math.floor((az.from + az.width) / GRID_STEP_DEG + 1e-9);
  const out: number[] = [];
  for (let i = first; i <= last; i++) out.push(i % GRID_AZIMUTHS);
  return out;
}

/**
 * Step 24: a profile by rows, later rows overriding earlier ones; together they cover every grid azimuth.
 * Columns `azimuths`, `angle` (the lower bound where `upper` is given) and `upper` (empty for a complete
 * azimuth). `upper` is in the profile only where a row gives one; a complete azimuth then has its angle as its
 * upper bound (TERR-5: complete where the upper bound is at or below the lower).
 */
export function profileFromTable(at: LatLon, table: readonly (readonly string[])[] | null): StatedHorizon {
  if (table === null || table.length < 2)
    throw new Error('step 24 takes a table with the columns azimuths, angle, upper and at least one row');
  const header = table[0]!.map((cell) => cell.trim());
  const known = ['azimuths', 'angle', 'upper'];
  for (const name of header) {
    if (!known.includes(name))
      throw new Error(`step 24: the table has no column "${name}" (its columns: ${known.join(', ')})`);
  }
  for (const name of ['azimuths', 'angle']) {
    if (!header.includes(name)) throw new Error(`step 24: the table needs the column ${name}`);
  }
  const angles = new Array<number>(GRID_AZIMUTHS).fill(Number.NaN);
  const upper = new Array<number | null>(GRID_AZIMUTHS).fill(null);
  let bounded = false;
  table.slice(1).forEach((cells, row) => {
    const cell = (name: string): string => {
      const i = header.indexOf(name);
      return i < 0 ? '' : (cells[i] ?? '').trim();
    };
    const where = `step 24, row ${row + 1}`;
    const lower = readAngle(cell('angle'));
    checkAngle(lower, where);
    const upperText = cell('upper');
    const high = upperText === '' ? null : readAngle(upperText);
    if (high !== null) {
      checkAngle(high, where);
      bounded = true;
    }
    for (const i of gridIndices(cell('azimuths'))) {
      angles[i] = lower;
      upper[i] = high;
    }
  });
  const missing = angles.flatMap((a, i) => (Number.isNaN(a) ? [i * GRID_STEP_DEG] : []));
  if (missing.length > 0) {
    throw new Error(
      `step 24: the rows cover every grid azimuth; ${missing.length} are missing, the first ${missing.slice(0, 5).join('°, ')}°`,
    );
  }
  return bounded ? { at, angles, upper: upper.map((u, i) => u ?? angles[i]!) } : { at, angles };
}

/** Step 202: the sun as the hook takes it. */
export function statedSun(azimuth: number, elevation: number): SunPosition {
  if (!Number.isFinite(azimuth)) throw new Error(`step 202: ${azimuth}° is no azimuth`);
  if (!(elevation >= -90 && elevation <= 90))
    throw new Error(`step 202: a geometric elevation lies from -90° to 90°, not ${elevation}°`);
  return { azimuth: azimuth >= 0 && azimuth < 360 ? azimuth : ((azimuth % 360) + 360) % 360, elevation };
}

export interface Horizons extends WorldPart {
  /** For the world: the horizons of the next page load's seed. */
  seedHorizons(): HarnessSeed['horizons'];
  /** For the world: the sun of the next page load's seed (step 202); null when none is stated. */
  seedSun(): SunPosition | null;
  /** States the horizon of a point, with 1440 angles (4.3); it holds from now on, also in the running app. A
   *  horizon stated again for the same position replaces the earlier one. */
  state(horizon: StatedHorizon): Promise<void>;
  /** Step 202: states the sun's position; it holds from now on, also in the running app. */
  stateSun(sun: SunPosition | null): Promise<void>;
}

export function createHorizons(world: World): Horizons {
  let horizons: StatedHorizon[] = [];
  let sun: SunPosition | null = null;
  return {
    seedHorizons: () => horizons,
    seedSun: () => sun,
    async state(horizon) {
      if (horizon.angles.length !== GRID_AZIMUTHS)
        throw new Error(`a stated horizon has ${GRID_AZIMUTHS} angles (4.3)`);
      horizons = [...horizons.filter((h) => h.at.lat !== horizon.at.lat || h.at.lon !== horizon.at.lon), horizon];
      if (world.running) await world.hook.setHorizons(horizons);
    },
    async stateSun(given) {
      sun = given;
      if (world.running) await world.hook.setSun(sun);
    },
  };
}
