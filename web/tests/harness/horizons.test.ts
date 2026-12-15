// Tests of the stated horizons and the stated sun (openspec/STEPS.md 4.3, steps 23, 24 and 202).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { HarnessSeed, SunPosition } from '../../src/testhook/contract.ts';
import {
  completeProfile,
  createHorizons,
  GRID_AZIMUTHS,
  gridIndices,
  profileFromTable,
  statedSun,
} from './horizons.ts';
import type { World } from './world.ts';

const AT = { lat: 46.6863, lon: 7.8632 };
const rows = (...r: string[][]): string[][] => [['azimuths', 'angle', 'upper'], ...r];

test('step 23: the same angle at each of the 1440 grid azimuths', () => {
  const h = completeProfile(AT, 12.5);
  assert.equal(h.angles.length, GRID_AZIMUTHS);
  assert.ok(h.angles.every((a) => a === 12.5));
  assert.equal(h.upper, undefined);
  assert.deepEqual(h.at, AT);
  assert.throws(() => completeProfile(AT, 91));
});

test('step 24: azimuths name grid azimuths, clockwise, both ends included', () => {
  assert.equal(gridIndices('0°–359.75°').length, 1440);
  assert.deepEqual(gridIndices('80°–80.75°'), [320, 321, 322, 323]);
  assert.deepEqual(gridIndices('90.25°'), [361]);
  assert.deepEqual(gridIndices('359.5°–0.25°'), [1438, 1439, 0, 1]);
  assert.equal(gridIndices('330°–359.75°').length, 120);
  assert.equal(gridIndices('174°–174.25°').length, 2);
  assert.deepEqual(gridIndices('10.1°–10.6°'), [41, 42], 'a range takes the grid azimuths within it');
  assert.throws(() => gridIndices('90.1°'), /no grid azimuth/);
});

test('step 24: later rows override earlier ones; upper bounds where a row gives one', () => {
  const h = profileFromTable(AT, rows(['0°–359.75°', '-1°', ''], ['80°–100°', '10°', '30°'], ['90.25°', '40°', '']));
  assert.equal(h.angles[0], -1);
  assert.equal(h.angles[320], 10);
  assert.equal(h.angles[361], 40);
  assert.equal(h.angles[400], 10);
  assert.equal(h.angles[401], -1);
  assert.ok(h.upper);
  assert.equal(h.upper[320], 30);
  assert.equal(h.upper[361], 40, 'a complete azimuth: its angle as its upper bound');
  assert.equal(h.upper[0], -1);
  const complete = profileFromTable(AT, rows(['0°–359.75°', '0°', ''], ['165°–185°', '60°', '']));
  assert.equal(complete.upper, undefined);
  assert.equal(complete.angles[700], 60);
  // The column upper may be left out.
  assert.equal(
    profileFromTable(AT, [
      ['azimuths', 'angle'],
      ['0°–359.75°', '5°'],
    ]).angles[9],
    5,
  );
  // JSON carries every value: the seed goes to the page as JSON.
  assert.deepEqual(JSON.parse(JSON.stringify(h)), h);
});

test('step 24: rows that leave a grid azimuth out, or are no profile, fail', () => {
  assert.throws(
    () => profileFromTable(AT, rows(['0°–180°', '1°', ''])),
    /every grid azimuth; 719 are missing, the first 180.25°/,
  );
  assert.throws(() => profileFromTable(AT, rows(['0°–359.75°', '100°', ''])), /from -90° to 90°/);
  assert.throws(() => profileFromTable(AT, rows(['0°–359.75°', 'high', ''])));
  assert.throws(
    () =>
      profileFromTable(AT, [
        ['azimuth', 'angle'],
        ['0°–359.75°', '1°'],
      ]),
    /no column "azimuth"/,
  );
  assert.throws(() => profileFromTable(AT, rows()));
  assert.throws(() => profileFromTable(AT, null));
});

test('step 202: the azimuth around the circle, the elevation from -90° to 90°', () => {
  assert.deepEqual(statedSun(125, -0.2), { azimuth: 125, elevation: -0.2 });
  assert.deepEqual(statedSun(360, 3), { azimuth: 0, elevation: 3 });
  assert.deepEqual(statedSun(90.1, 30), { azimuth: 90.1, elevation: 30 }, 'as written');
  assert.throws(() => statedSun(90, 91));
});

test('the part: before a launch into the seed, while the app runs through the hook as well', async () => {
  const sent: { horizons: HarnessSeed['horizons'][]; sun: (SunPosition | null)[] } = { horizons: [], sun: [] };
  const world = {
    running: false,
    hook: {
      setHorizons: async (h: HarnessSeed['horizons']) => {
        sent.horizons.push(h);
      },
      setSun: async (s: SunPosition | null) => {
        sent.sun.push(s);
      },
    },
  };
  const part = createHorizons(world as unknown as World);
  assert.deepEqual(part.seedHorizons(), []);
  assert.equal(part.seedSun(), null);
  await part.state(completeProfile(AT, 80));
  await part.stateSun(statedSun(180, 30));
  assert.equal(sent.horizons.length, 0, 'no hook before a launch');
  assert.equal(part.seedHorizons().length, 1);
  assert.deepEqual(part.seedSun(), { azimuth: 180, elevation: 30 });
  world.running = true;
  const other = { lat: 78.2232, lon: 15.6267 };
  await part.state(completeProfile(other, 0));
  await part.state(completeProfile(AT, 10));
  assert.equal(part.seedHorizons().length, 2, 'the same position replaces, another adds');
  assert.equal(part.seedHorizons().find((h) => h.at === AT)?.angles[0], 10);
  assert.equal(sent.horizons.length, 2);
  assert.equal(sent.horizons[1]?.length, 2);
  await part.stateSun(statedSun(90, 8));
  assert.deepEqual(sent.sun, [{ azimuth: 90, elevation: 8 }]);
  await assert.rejects(part.state({ at: AT, angles: [1, 2] }), /1440 angles/);
});
