/**
 * The time tape's geometry (TIME-8 to TIME-11, UI-19) and its fling (TIME-10).
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { HOUR_MS, MINUTE_MS, STEP_MINUTES, dayWindow, parseIsoDate, type CalendarDate } from '../../../src/core/time';
import {
  PT_PER_HOUR,
  clampToSteps,
  hourTicks,
  lastStep,
  nearestStep,
  offsetOf,
  stepPosition,
  stepTime,
  steps,
  stepsPassed,
  timeAtOffset,
  type TapeDay,
} from '../../../src/ui/time/tape-geometry';
import {
  FLING_MAX_IDLE_MS,
  FLING_MIN_PT_PER_S,
  easeOut,
  flingDurationMs,
  releaseVelocity,
} from '../../../src/ui/time/tape-motion';

const ZH = 'Europe/Zurich';
const date = (text: string): CalendarDate => parseIsoDate(text) as CalendarDate;
const tape = (d: string, stepMinutes = 5, zone = ZH): TapeDay => ({ day: dayWindow(date(d), zone), stepMinutes });

describe('the scale (UI-19, TIME-9)', () => {
  it('is 70 pt per hour on the real timeline', () => {
    expect(offsetOf(0, HOUR_MS)).toBeCloseTo(PT_PER_HOUR, 9);
    expect(timeAtOffset(1000, -70)).toBeCloseTo(1000 - HOUR_MS, 3);
    const spring = tape('2025-03-30');
    expect(offsetOf(spring.day.start, spring.day.end)).toBeCloseTo(23 * 70, 6);
    const fall = tape('2025-10-26');
    expect(offsetOf(fall.day.start, fall.day.end)).toBeCloseTo(25 * 70, 6);
  });

  it('labels every hour of the real timeline with its wall-clock hour, skipping or repeating one', () => {
    expect(
      hourTicks(tape('2025-12-21').day, ZH)
        .map((t) => t.label)
        .join(' '),
    ).toBe('0 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23');
    expect(
      hourTicks(tape('2025-03-30').day, ZH)
        .map((t) => t.label)
        .join(' '),
    ).toBe('0 1 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23');
    expect(
      hourTicks(tape('2025-10-26').day, ZH)
        .map((t) => t.label)
        .join(' '),
    ).toBe('0 1 2 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23');
  });
});

describe('steps and the needle (TIME-10, TIME-11)', () => {
  it('has the steps of DOM-19 and clamps the needle to them', () => {
    const t = tape('2025-12-21');
    expect(steps(t)).toBe(288);
    expect(lastStep(t)).toBe(t.day.end - 5 * MINUTE_MS);
    expect(clampToSteps(t, t.day.end - MINUTE_MS)).toBe(lastStep(t));
    expect(clampToSteps(t, t.day.start - MINUTE_MS)).toBe(t.day.start);
    expect(clampToSteps(t, t.day.start + 7 * MINUTE_MS)).toBe(t.day.start + 7 * MINUTE_MS);
  });

  it('selects the nearest step, the later one at exactly halfway, within the day', () => {
    const t = tape('2025-12-21');
    expect(nearestStep(t, t.day.start + 2 * MINUTE_MS)).toBe(0);
    expect(nearestStep(t, t.day.start + 2.5 * MINUTE_MS)).toBe(1);
    expect(nearestStep(t, t.day.start - HOUR_MS)).toBe(0);
    expect(nearestStep(t, t.day.end + HOUR_MS)).toBe(287);
  });

  it('passes every step between two positions, in order, ending on the target (property)', () => {
    fc.assert(
      fc.property(fc.double({ min: -5, max: 300, noNaN: true }), fc.integer({ min: 0, max: 287 }), (from, to) => {
        const passed = stepsPassed(from, to);
        if (passed.length === 0) return;
        expect(passed.at(-1)).toBe(to);
        const dir = Math.sign(to - from);
        for (let i = 1; i < passed.length; i++) expect((passed[i] as number) - (passed[i - 1] as number)).toBe(dir);
        // The first step passed is the first whole step beyond the start.
        const first = passed[0] as number;
        expect(dir > 0 ? first > from && first - 1 <= from : first < from && first + 1 >= from).toBe(true);
      }),
    );
  });

  it('maps an instant to its step position and back on every step size (property)', () => {
    fc.assert(
      fc.property(fc.constantFrom(...STEP_MINUTES), fc.integer({ min: 0, max: 287 }), (s, k) => {
        const t = tape('2025-10-26', s);
        const n = steps(t);
        const i = k % n;
        expect(stepPosition(t, stepTime(t, i))).toBe(i);
        expect(nearestStep(t, stepTime(t, i))).toBe(i);
      }),
    );
  });
});

describe('the fling (TIME-10)', () => {
  it('takes the velocity of the last moves, and none after a pause or below the threshold', () => {
    const fast = [0, 8, 16, 24, 32, 40, 48].map((t, i) => ({ t, x: 400 - 40 * i }));
    expect(releaseVelocity(fast, 48)).toBeCloseTo(-5000, 6);
    expect(releaseVelocity(fast, 48 + FLING_MAX_IDLE_MS + 1)).toBe(0);
    const slow = [0, 100, 200].map((t, i) => ({ t, x: i * 20 }));
    expect(Math.abs(20 / 0.1)).toBeLessThan(FLING_MIN_PT_PER_S);
    expect(releaseVelocity(slow, 200)).toBe(0);
    expect(releaseVelocity([], 0)).toBe(0);
  });

  it('slows down monotonically to its end', () => {
    expect(easeOut(0)).toBe(0);
    expect(easeOut(1)).toBe(1);
    for (let u = 0; u < 1; u += 0.05) expect(easeOut(u + 0.05)).toBeGreaterThanOrEqual(easeOut(u));
    expect(easeOut(2)).toBe(1);
  });

  it('lasts between 150 ms and 1.2 s', () => {
    expect(flingDurationMs(100, 0)).toBe(0);
    expect(flingDurationMs(10, 5000)).toBe(150);
    expect(flingDurationMs(1000, 1500)).toBe(1200);
    expect(flingDurationMs(500, 3000)).toBeCloseTo(500, 6);
  });
});
