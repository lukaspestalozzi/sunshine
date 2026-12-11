/**
 * The sun line's length (UI-16): nominally 30 % of the map's shorter side, ending before the first
 * floating element in its way, never shorter than 40 pt.
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { MIN_LENGTH_PT, entryDistance, sunLineLength } from '../../../src/ui/sun-line/sun-line-length';

const centre = { x: 200, y: 400 };

describe('the sun line length (UI-16)', () => {
  it('is 30 % of the shorter side with nothing in its way', () => {
    expect(sunLineLength(centre, 400, 135, [], 4)).toBeCloseTo(120, 9);
  });

  it('ends before a floating element in its way, with the clearance', () => {
    // A panel whose top is 100 pt below the centre: the line towards the south stops at 96 pt.
    const panel = { left: 0, top: 500, right: 400, bottom: 800 };
    expect(sunLineLength(centre, 400, 180, [panel], 4)).toBeCloseTo(96, 9);
    // Towards the north it is not in the way.
    expect(sunLineLength(centre, 400, 0, [panel], 4)).toBeCloseTo(120, 9);
  });

  it('is never shorter than 40 pt', () => {
    const near = { left: 0, top: 410, right: 400, bottom: 800 };
    expect(sunLineLength(centre, 400, 180, [near], 4)).toBe(MIN_LENGTH_PT);
  });

  it('never reaches into an element it ends before (property)', () => {
    const box = fc
      .record({
        x: fc.integer({ min: -50, max: 450 }),
        y: fc.integer({ min: -50, max: 850 }),
        w: fc.integer({ min: 1, max: 300 }),
        h: fc.integer({ min: 1, max: 300 }),
      })
      .map(({ x, y, w, h }) => ({ left: x, top: y, right: x + w, bottom: y + h }))
      .filter((b) => !(b.left <= centre.x && centre.x <= b.right && b.top <= centre.y && centre.y <= b.bottom));
    fc.assert(
      fc.property(fc.double({ min: 0, max: 359.99, noNaN: true }), fc.array(box, { maxLength: 4 }), (az, boxes) => {
        const length = sunLineLength(centre, 400, az, boxes, 4);
        expect(length).toBeGreaterThanOrEqual(MIN_LENGTH_PT);
        expect(length).toBeLessThanOrEqual(120 + 1e-9);
        if (length > MIN_LENGTH_PT + 1e-9) {
          const a = (az * Math.PI) / 180;
          for (const b of boxes) {
            const t = entryDistance(centre.x, centre.y, Math.sin(a), -Math.cos(a), b);
            if (t !== null) expect(t).toBeGreaterThanOrEqual(length - 1e-9);
          }
        }
      }),
    );
  });
});
