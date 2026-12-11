/** The colour checks (support/colour.ts): classes of 6.12, contrast, step 136 and step 230. */
import { describe, expect, test } from 'vitest';
import {
  backgroundAndForeground,
  classHolds,
  contrast,
  frameColourFits,
  HATCH,
  hatchingHolds,
  isMix,
  over,
  SHADE,
  WHITE,
} from '../support/colour';
import type { Rgb } from '../support/params';

const round = (c: Rgb): Rgb => c.map(Math.round) as Rgb;

describe('overlay classes (6.12)', () => {
  test('sun, shade and unknown at an opacity', () => {
    const shade = round(over(SHADE, WHITE, 0.6));
    const hatch = round(over(HATCH, WHITE, 0.6));
    expect(classHolds([WHITE, [250, 252, 255]], 'sun', 0.6)).toBeNull();
    expect(classHolds([shade], 'shade', 0.6)).toBeNull();
    expect(classHolds([WHITE], 'shade', 0.6)).not.toBeNull();
    expect(classHolds([WHITE, hatch, round(over(hatch, WHITE, 0.5))], 'unknown', 0.6)).toBeNull();
    expect(classHolds([WHITE, WHITE], 'unknown', 0.6)).toMatch(/hatch colour/);
    expect(classHolds([], 'sun', 0.6)).toMatch(/no pixel/);
  });
  test('step 239: no blend of two overlays', () => {
    expect(frameColourFits(round(over(SHADE, WHITE, 0.6)), 0.6)).toBe(true);
    expect(frameColourFits(round(over(SHADE, WHITE, 0.3)), 0.6)).toBe(false);
  });
  test('mixes', () => {
    expect(isMix([128, 128, 128], [0, 0, 0], [255, 255, 255], 0)).toBe(true);
    expect(isMix([128, 0, 128], [0, 0, 0], [255, 255, 255], 8)).toBe(false);
  });
});

describe('steps 136 and 137', () => {
  test('background is the mode, foreground the mode of the others', () => {
    const px: Rgb[] = [...Array(10).fill([255, 255, 255]), ...Array(4).fill([20, 32, 43]), [100, 100, 100]];
    expect(backgroundAndForeground(px)).toEqual({ background: [255, 255, 255], foreground: [20, 32, 43] });
  });
  test('WCAG contrast', () => {
    expect(contrast([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 5);
    expect(contrast([0x14, 0x20, 0x2b], [0xe1, 0xe6, 0xeb])).toBeGreaterThan(7);
  });
});

/** A 32 × 32 px square of stripes rising to the right: x + y mod period < width is stripe. With
 *  `smooth`, the stripes' edge pixels are half mixes. */
function stripes(
  period: number,
  width: number,
  stripe: Rgb,
  ground: Rgb,
  smooth = false,
  dir: 'rising' | 'falling' | 'flat' = 'rising',
): Rgb[][] {
  return Array.from({ length: 32 }, (_, y) =>
    Array.from({ length: 32 }, (_, x) => {
      const k = dir === 'rising' ? x + y : dir === 'falling' ? x - y + 64 : y;
      const m = k % period;
      if (smooth && (m === width || m === period - 1)) return round(over(stripe, ground, 0.45));
      return m < width ? stripe : ground;
    }),
  );
}

describe('step 230', () => {
  const fog: Rgb = [0xe1, 0xe6, 0xeb];
  test('crisp stripes rising to the right, narrower than the gaps', () => {
    expect(hatchingHolds(stripes(8, 2, HATCH, fog), HATCH, fog, 2)).toBeNull();
    expect(hatchingHolds(stripes(8, 2, HATCH, fog), HATCH, fog, null)).toBeNull();
  });
  test('smoothed edges pass without a tolerance, not with one', () => {
    const g = stripes(10, 3, HATCH, fog, true);
    expect(hatchingHolds(g, HATCH, fog, null)).toBeNull();
    const half = round(over(HATCH, fog, 0.6));
    const g2 = g.map((row) => row.map((p) => (p[0] === round(over(HATCH, fog, 0.45))[0] ? half : p)));
    expect(hatchingHolds(g2, HATCH, fog, 2)).toMatch(/not crisp/);
  });
  test('falling or flat stripes fail', () => {
    expect(hatchingHolds(stripes(8, 2, HATCH, fog, false, 'falling'), HATCH, fog, null)).toMatch(/do not rise/);
    expect(hatchingHolds(stripes(8, 2, HATCH, fog, false, 'flat'), HATCH, fog, null)).toMatch(/do not rise/);
  });
  test('stripes as wide as the gaps fail', () => {
    expect(hatchingHolds(stripes(8, 4, HATCH, fog), HATCH, fog, null)).toMatch(/not narrower/);
  });
  test('another colour, or no gap, fails', () => {
    expect(hatchingHolds(stripes(8, 2, [255, 0, 0], fog), HATCH, fog, null)).toMatch(/no mix/);
    expect(hatchingHolds(stripes(8, 8, HATCH, fog), HATCH, fog, null)).toMatch(/no gap/);
  });
  test('left-out pixels are not counted', () => {
    const g: (Rgb | null)[][] = stripes(8, 2, HATCH, fog);
    for (let y = 0; y < 16; y += 1) for (let x = 0; x < 16; x += 1) g[y]![x] = null;
    expect(hatchingHolds(g, HATCH, fog, null)).toBeNull();
  });
});
