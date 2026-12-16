import assert from 'node:assert/strict';
import { test } from 'node:test';
import { daySteps, dayWindow, zoneRules } from '../../core/time.ts';
import type { Instant } from '../../core/types.ts';
import { createFakePlatform, type FakePlatform } from '../../platform/testing.ts';
import {
  createTapeController,
  FLING_MS,
  flingAt,
  flingTarget,
  hourTicks,
  labelShown,
  MS_PER_PT,
  needleFor,
  releaseVelocity,
  stepNear,
  stripWidth,
  type TapeController,
  type TapeDay,
  timeAt,
  xOf,
} from './tape-gestures.ts';

const MIN = 60_000;
const at = (iso: string): number => Date.parse(iso);
const zurich = zoneRules('Europe/Zurich');
const DATE = { y: 2025, m: 12, d: 21 };
const DAY: TapeDay = { steps: daySteps(DATE, zurich, 5), stepMin: 5 };
const noon = at('2025-12-21T11:00:00Z');

test('the strip spans the day at 1 pt per minute (INFO-5)', () => {
  assert.equal(stripWidth(DAY), 24 * 60);
  assert.equal(xOf(noon, DAY), 12 * 60);
  assert.equal(timeAt(12 * 60 + 11, DAY), noon + 11 * MIN);
  assert.equal(MS_PER_PT, MIN);
});

test('a time between steps is at its place; after the last step the needle is at the last step (INFO-5)', () => {
  assert.equal(needleFor(noon + 2 * MIN, DAY), noon + 2 * MIN);
  assert.equal(needleFor(at('2025-12-21T22:58:00Z'), DAY), at('2025-12-21T22:55:00Z'));
  assert.equal(needleFor(at('2025-12-20T20:00:00Z'), DAY), at('2025-12-20T23:00:00Z'));
  assert.equal(stepNear(noon + 11 * MIN, DAY), noon + 10 * MIN);
  assert.equal(stepNear(noon + 14 * MIN, DAY), noon + 15 * MIN);
});

test('hour ticks every 60 real minutes carry the wall-clock hour (INFO-5)', () => {
  const labels = (y: number, m: number, d: number, zone = 'Europe/Zurich'): string =>
    hourTicks(dayWindow({ y, m, d }, zoneRules(zone)), zoneRules(zone))
      .map((t) => t.label)
      .join(' ');
  assert.equal(labels(2025, 12, 21), Array.from({ length: 24 }, (_, h) => h).join(' '));
  assert.equal(labels(2025, 3, 30), '0 1 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23');
  assert.equal(labels(2025, 10, 26), '0 1 2 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23');
  assert.equal(labels(2025, 3, 30, 'Asia/Beirut'), '1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23');
});

test('an hour label is shown only while it lies wholly inside the tape (LOOK-5)', () => {
  const tape = { left: 24, right: 376 };
  assert.equal(labelShown({ left: 100, right: 108 }, tape), true);
  assert.equal(labelShown({ left: 24, right: 32 }, tape), true);
  assert.equal(labelShown({ left: 368, right: 376 }, tape), true);
  // The label `0` at the day's start, half of it left of the tape: hidden.
  assert.equal(labelShown({ left: 20, right: 28 }, tape), false);
  assert.equal(labelShown({ left: 372, right: 384 }, tape), false);
  assert.equal(labelShown({ left: 400, right: 408 }, tape), false);
});

test('the speed at release is measured on S; moves at one instant have none', () => {
  assert.equal(
    releaseVelocity(
      [
        { t: 0, x: 200 },
        { t: 0, x: 100 },
      ],
      0,
    ),
    0,
  );
  const fling = [0, 0, 5, 10, 15, 20].map((t, i) => ({ t: 1000 + t, x: 300 - i * 20 }));
  assert.equal(releaseVelocity(fling, 1020), -5000);
  assert.equal(releaseVelocity(fling, 1200), 0, 'a finger that stood still');
});

test('a fling slows down evenly and stops on a step within the day (INFO-5, D8 decision 6)', () => {
  // 1000 pt/s to the left: 250 pt further, later; 4000 pt/s would leave the day and stops at its end.
  assert.equal(flingTarget(noon, -1000, DAY), noon + 250 * MIN);
  assert.equal(flingTarget(noon, 1000, DAY), noon - 250 * MIN);
  assert.equal(flingTarget(noon, -4000, DAY), at('2025-12-21T22:55:00Z'));
  assert.equal(flingTarget(noon, 4000, DAY), DAY.steps[0]);
  assert.equal(flingTarget(at('2025-12-21T22:50:00Z'), -4000, DAY), at('2025-12-21T22:55:00Z'));
  assert.equal(flingAt(0, 100, 0), 0);
  assert.equal(flingAt(0, 100, FLING_MS / 2), 75);
  assert.equal(flingAt(0, 100, FLING_MS), 100);
});

interface Rig {
  platform: FakePlatform;
  tape: TapeController;
  time(): Instant;
  sets: Instant[];
}

function rig(reduced = false): Rig {
  const platform = createFakePlatform({ start: noon });
  let time = noon;
  const sets: Instant[] = [];
  const tape = createTapeController({
    clock: platform.clock,
    reducedMotion: () => reduced,
    day: () => DAY,
    time: () => time,
    setTime: (t) => {
      time = t;
      sets.push(t);
    },
  });
  return { platform, tape, time: () => time, sets };
}

const stripAt = (x: number): Instant => timeAt(x, DAY);

test('a drag moves the needle exactly and selects the nearest step; the release keeps it (INFO-5)', () => {
  const r = rig();
  r.tape.down(1, 300);
  r.tape.move(1, 290);
  assert.equal(r.tape.moving.value, noon + 10 * MIN, '10 pt to the left: 10 min later');
  r.tape.move(1, 278);
  assert.equal(r.tape.moving.value, noon + 22 * MIN);
  assert.equal(r.time(), noon + 20 * MIN);
  r.tape.up(1, 278, stripAt);
  assert.equal(r.tape.moving.value, null);
  assert.equal(r.time(), noon + 20 * MIN);
  assert.deepEqual(r.platform.clock.waiting(), [], 'no fling');
});

test('a drag to the right goes earlier and stops at the first step (INFO-5)', () => {
  const r = rig();
  r.tape.down(1, 0);
  r.tape.move(1, 2000);
  assert.equal(r.tape.moving.value, DAY.steps[0]);
  r.tape.up(1, 2000, stripAt);
  assert.equal(r.time(), DAY.steps[0]);
});

test('a short touch is a tap: the step nearest the tapped point (INFO-5)', () => {
  const r = rig();
  r.tape.down(1, 731);
  r.tape.move(1, 733);
  r.tape.up(1, 733, stripAt);
  assert.equal(r.time(), DAY.steps[0]! + 735 * MIN, '12:13 is nearest to 12:15');
});

test('a fling glides on S for 500 ms and stops on a step; reduced motion is there at once (D8 decision 6)', async () => {
  const r = rig();
  r.tape.down(1, 300);
  r.tape.move(1, 280);
  for (let i = 0; i < 4; i++) {
    r.platform.advance(5);
    r.tape.move(1, 260 - i * 20);
  }
  r.tape.up(1, 200, stripAt);
  assert.notEqual(r.tape.moving.value, null);
  await r.platform.run(FLING_MS + 50);
  assert.equal(r.tape.moving.value, null);
  const end = r.time();
  assert.equal((end - DAY.steps[0]!) % (5 * MIN), 0, 'on a step');
  assert.ok(end > noon + 100 * MIN, 'further than the drag');

  const reduced = rig(true);
  reduced.tape.down(1, 300);
  for (let i = 0; i < 5; i++) {
    reduced.platform.advance(5);
    reduced.tape.move(1, 280 - i * 20);
  }
  reduced.tape.up(1, 200, stripAt);
  assert.equal(reduced.tape.moving.value, null);
  assert.deepEqual(reduced.platform.clock.waiting(), []);
  assert.ok(reduced.time() > noon + 100 * MIN);
});

test('a touch on a gliding tape stops it where it is', async () => {
  const r = rig();
  r.tape.down(1, 300);
  for (let i = 0; i < 5; i++) {
    r.platform.advance(5);
    r.tape.move(1, 280 - i * 20);
  }
  r.tape.up(1, 200, stripAt);
  r.platform.advance(100);
  const gliding = r.tape.moving.value;
  assert.ok(gliding !== null);
  r.tape.down(2, 50);
  r.tape.up(2, 50, stripAt);
  await r.platform.run(FLING_MS);
  assert.deepEqual(r.platform.clock.waiting(), []);
});

test('Earlier and Later move one step each and stop at the ends (INFO-5, SITE-4)', () => {
  const r = rig();
  r.tape.step('later');
  assert.equal(r.time(), noon + 5 * MIN);
  r.tape.step('earlier');
  r.tape.step('earlier');
  assert.equal(r.time(), noon - 5 * MIN);
});
