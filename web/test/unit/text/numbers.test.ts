import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  distanceText,
  formatFixed,
  groupThousands,
  roundRatio,
  roundToDecimals,
  type RoundingRule,
} from '../../../src/core/text/numbers';

describe('rounding rules (DOM-33)', () => {
  it('half up: halves towards +∞; half away from zero: halves away from 0', () => {
    expect(roundToDecimals(0.5, 0, 'half up')).toBe(1n);
    expect(roundToDecimals(-0.5, 0, 'half up')).toBe(0n);
    expect(roundToDecimals(-1.5, 0, 'half up')).toBe(-1n);
    expect(roundToDecimals(0.5, 0, 'half away from zero')).toBe(1n);
    expect(roundToDecimals(-0.5, 0, 'half away from zero')).toBe(-1n);
    expect(roundToDecimals(-1.4, 0, 'half away from zero')).toBe(-1n);
  });

  it('down and up', () => {
    expect(roundToDecimals(-1.2, 0, 'down')).toBe(-2n);
    expect(roundToDecimals(1.8, 0, 'down')).toBe(1n);
    expect(roundToDecimals(-1.8, 0, 'up')).toBe(-1n);
    expect(roundToDecimals(1.2, 0, 'up')).toBe(2n);
  });

  it('rounds the decimal a number stands for, so decimal ties go the way the rule names', () => {
    // In binary 0.125 × 100 is exact, but 1.005, 2.675 and 0.285 lie just below their ties.
    expect(formatFixed(1.005, 2, 'half up')).toBe('1.01');
    expect(formatFixed(2.675, 2, 'half up')).toBe('2.68');
    expect(formatFixed(0.285, 2, 'half away from zero')).toBe('0.29');
    expect(formatFixed(-0.285, 2, 'half away from zero')).toBe('-0.29');
    expect(formatFixed(-0.285, 2, 'half up')).toBe('-0.28');
    expect(formatFixed('2632479.50', 0, 'half up')).toBe('2632480');
    expect(formatFixed(1e-7, 7, 'half up')).toBe('0.0000001');
    expect(formatFixed(1.5e21, 0, 'half up')).toBe('1500000000000000000000');
  });

  it('never writes -0 (DOM-32)', () => {
    expect(formatFixed(-0.04, 1, 'half away from zero')).toBe('0.0');
    expect(formatFixed(-0, 0, 'half up')).toBe('0');
    expect(formatFixed(-0.05, 1, 'half away from zero')).toBe('-0.1');
    expect(formatFixed(-0.4, 0, 'half up')).toBe('0');
  });

  it('ratios: x × num / den', () => {
    expect(roundRatio(46.6863, 36_000n, 1n, 'half away from zero')).toBe(1_680_707n);
    expect(roundRatio(1497, 1n, 100n, 'half up')).toBe(15n);
  });

  const rules: RoundingRule[] = ['half up', 'half away from zero', 'down', 'up'];
  const value = fc.double({ min: -1e9, max: 1e9, noNaN: true });

  it('the result is within half a unit (nearest rules) or one unit (down, up) of the value', () => {
    fc.assert(
      fc.property(value, fc.integer({ min: 0, max: 6 }), fc.constantFrom(...rules), (x, d, rule) => {
        const r = Number(roundToDecimals(x, d, rule)) / 10 ** d;
        const bound = rule === 'down' || rule === 'up' ? 1 : 0.5;
        expect(Math.abs(r - x)).toBeLessThanOrEqual(bound * 10 ** -d + Math.abs(x) * 1e-15 + 1e-12);
        if (rule === 'down') expect(r).toBeLessThanOrEqual(x + Math.abs(x) * 1e-15);
        if (rule === 'up') expect(r).toBeGreaterThanOrEqual(x - Math.abs(x) * 1e-15);
      }),
    );
  });

  it('half away from zero is symmetric; up is minus down of minus', () => {
    fc.assert(
      fc.property(value, fc.integer({ min: 0, max: 6 }), (x, d) => {
        expect(roundToDecimals(-x, d, 'half away from zero')).toBe(-roundToDecimals(x, d, 'half away from zero'));
        expect(roundToDecimals(x, d, 'up')).toBe(-roundToDecimals(-x, d, 'down'));
      }),
    );
  });

  it('every decimal tie of 1 to 3 decimals goes up (half up) and away from zero', () => {
    fc.assert(
      fc.property(fc.integer({ min: -100_000, max: 100_000 }), fc.integer({ min: 1, max: 3 }), (k, d) => {
        // The tie (k + 0.5) units of 10^−d is 5 · (2k + 1) · 10^−(d + 1), written as a decimal.
        const m = 5 * (2 * k + 1);
        const digits = String(Math.abs(m)).padStart(d + 2, '0');
        const x = Number(`${m < 0 ? '-' : ''}${digits.slice(0, -(d + 1))}.${digits.slice(-(d + 1))}`);
        expect(roundToDecimals(x, d, 'half up')).toBe(BigInt(k + 1));
        expect(roundToDecimals(x, d, 'half away from zero')).toBe(BigInt(k >= 0 ? k + 1 : k));
      }),
    );
  });
});

describe('texts', () => {
  it('groups LV95 metres with apostrophes', () => {
    expect(groupThousands(2_632_479n)).toBe("2'632'479");
    expect(groupThousands(999n)).toBe('999');
    expect(groupThousands(1000n)).toBe("1'000");
  });

  it('SRCH-15: the distance examples', () => {
    expect(distanceText(4)).toBe('0 m');
    expect(distanceText(168.7)).toBe('170 m');
    expect(distanceText(995)).toBe('1.0 km');
    expect(distanceText(996)).toBe('1.0 km');
    expect(distanceText(994.9)).toBe('990 m');
    expect(distanceText(1497)).toBe('1.5 km');
    expect(distanceText(9960)).toBe('10 km');
    expect(distanceText(9949)).toBe('9.9 km');
    expect(distanceText(16_249)).toBe('16 km');
    expect(distanceText(16_500)).toBe('17 km');
  });
});
