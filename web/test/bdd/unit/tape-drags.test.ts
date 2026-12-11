/** The planning of the drags of step 75 (support/tape-drags.ts, STEPS.md 1.2). */
import fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { longestTapeDrag, planTapeDrags, STRIP_EDGE_MARGIN_PT } from '../support/tape-drags';

/** The strip of the default 400 × 850 pt window (UI-19). */
const STRIP = 368;

describe('step 75: the drags of the time tape', () => {
  test('a drag keeps 2 pt from each edge of the strip: 364 pt on the 368 pt strip', () => {
    expect(STRIP_EDGE_MARGIN_PT).toBe(2);
    expect(longestTapeDrag(STRIP)).toBe(364);
  });

  test('12:00 to 02:00 at 70 pt per hour, 700 pt to the right, is 2 drags of 350 pt', () => {
    expect(planTapeDrags(700, STRIP)).toEqual([350, 350]);
  });

  test('02:00 to 22:00, 1400 pt to the left, is 4 drags of 350 pt to the left', () => {
    expect(planTapeDrags(-1400, STRIP)).toEqual([-350, -350, -350, -350]);
  });

  test('a distance that fits on the strip is one drag; the longest that fits is one drag', () => {
    expect(planTapeDrags(210, STRIP)).toEqual([210]);
    expect(planTapeDrags(-70, STRIP)).toEqual([-70]);
    expect(planTapeDrags(364, STRIP)).toEqual([364]);
    expect(planTapeDrags(364.5, STRIP)).toEqual([182.25, 182.25]);
  });

  test('no drag when the time is already under the needle', () => {
    expect(planTapeDrags(0, STRIP)).toEqual([]);
  });

  test('a strip too narrow for a drag, or a distance that is no number, fails', () => {
    expect(() => planTapeDrags(100, 4)).toThrow(/holds no drag/);
    expect(() => planTapeDrags(Number.NaN, STRIP)).toThrow(/no drag covers/);
  });

  test('for any distance and strip: the fewest equal drags that fit, with the sign of the distance, adding up to it', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -5000, max: 5000, noNaN: true }),
        fc.double({ min: 20, max: 2000, noNaN: true }),
        (d, w) => {
          const plan = planTapeDrags(d, w);
          const longest = longestTapeDrag(w);
          if (d === 0) return plan.length === 0;
          const sum = plan.reduce((a, b) => a + b, 0);
          return (
            plan.length >= 1 &&
            plan.length <= Math.ceil(Math.abs(d) / longest) + 1 &&
            (plan.length === 1 || Math.abs(d) > longest * (plan.length - 1)) &&
            plan.every((p) => p === plan[0] && Math.sign(p) === Math.sign(d) && Math.abs(p) <= longest) &&
            Math.abs(sum - d) <= 1e-9 * Math.max(1, Math.abs(d))
          );
        },
      ),
      { numRuns: 2000 },
    );
  });

  test('with two or more drags every drag is longer than half the longest, so none is a short tap', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0.001, max: 5000, noNaN: true }),
        fc.double({ min: 20, max: 2000, noNaN: true }),
        (d, w) => {
          const plan = planTapeDrags(d, w);
          return plan.length < 2 || plan.every((p) => p > longestTapeDrag(w) / 2);
        },
      ),
      { numRuns: 2000 },
    );
  });
});
