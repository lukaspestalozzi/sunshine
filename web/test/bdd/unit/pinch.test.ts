/** The planning of a pinch of the map (support/pinch.ts, STEPS.md step 66). */
import { describe, expect, test } from 'vitest';
import { choosePinch, fingersAt, MIN_FINGER_DISTANCE, PINCH_STEPS, pinchLayouts } from '../support/pinch';
import type { XY } from '../support/world';

const W = 400;
const H = 850;
const inWindow = (p: XY): boolean => p.x >= 0 && p.y >= 0 && p.x < W && p.y < H;

describe('step 66: the fingers of a pinch', () => {
  test('the distance changes by exactly the scale, about the centre', () => {
    const c = { x: 200, y: 400 };
    for (const scale of [2, 0.5, 2 ** 0.5, 4]) {
      for (const { u } of [{ u: { x: 0, y: 1 } }, { u: { x: Math.SQRT1_2, y: Math.SQRT1_2 } }]) {
        const start = 30 / Math.max(scale, 1 / scale);
        const [a0, b0] = fingersAt(c, u, start, scale, 0);
        const [a1, b1] = fingersAt(c, u, start, scale, PINCH_STEPS);
        expect(Math.hypot(b1.x - a1.x, b1.y - a1.y) / Math.hypot(b0.x - a0.x, b0.y - a0.y)).toBeCloseTo(scale, 9);
        expect((a1.x + b1.x) / 2).toBeCloseTo(c.x, 9);
        expect((a1.y + b1.y) / 2).toBeCloseTo(c.y, 9);
      }
    }
  });

  test('layouts run from large to small spans and keep the fingers apart', () => {
    const ls = pinchLayouts({ x: 200, y: 400 }, 2);
    expect(ls[0]!.axis).toBe('horizontal');
    expect(ls[0]!.endHalf).toBe(200);
    for (const l of ls) {
      for (const [a, b] of l.path)
        expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeGreaterThanOrEqual(MIN_FINGER_DISTANCE - 1e-9);
    }
    const ends = ls.map((l) => Math.max(l.startHalf, l.endHalf));
    expect([...ends].sort((p, q) => q - p)).toEqual(ends);
  });

  test('without covers the largest span wins: 200 pt each way, vertical at 400 x 850 pt (x = 400 is outside)', () => {
    const r = choosePinch({ x: 200, y: 400 }, 2 ** 0.5, inWindow);
    if (!('layout' in r)) throw new Error(r.reason);
    expect(r.layout.axis).toBe('vertical');
    expect(r.layout.endHalf).toBe(200);
  });

  test('a hint above and a panel below the centre push the pinch off the vertical axis', () => {
    // The fresh install of 400 x 850 pt: a hint over y < 300 and a sun panel over y > 560.
    const c = { x: 200, y: 425 };
    const onMap = (p: XY): boolean => inWindow(p) && p.y >= 300 && p.y <= 560;
    const r = choosePinch(c, 2 ** 0.5, onMap);
    if (!('layout' in r)) throw new Error(r.reason);
    for (const [a, b] of r.layout.path) {
      expect(onMap(a)).toBe(true);
      expect(onMap(b)).toBe(true);
    }
    expect(r.layout.axis).toBe('horizontal');
  });

  test('a covered path is rejected: every point of both paths counts, not the ends alone', () => {
    const c = { x: 200, y: 400 };
    // The ends are free, but a cover sits between the start and the end of the fingers.
    const r = choosePinch(
      c,
      2,
      (p) => inWindow(p) && !(p.x === c.x && Math.abs(p.y - c.y) > 120 && Math.abs(p.y - c.y) < 150),
    );
    if (!('layout' in r)) throw new Error(r.reason);
    expect(r.layout.axis).not.toBe('vertical');
  });

  test('with no room it fails with the reason', () => {
    const r = choosePinch({ x: 200, y: 400 }, 2, () => false);
    expect(r).toHaveProperty('reason');
    expect((r as { reason: string }).reason).toMatch(/on the map along their whole path/);
  });

  test('a scale too large for fingers 20 pt apart has no layout', () => {
    const r = choosePinch({ x: 200, y: 400 }, 2 ** 6, () => true);
    expect(r).toHaveProperty('reason');
  });
});
