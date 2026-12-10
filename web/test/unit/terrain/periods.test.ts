import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { emptyProfile, setAzimuth, uniformProfile } from '../../../src/core/horizon/profile';
import { sunPeriods } from '../../../src/core/sunshine/periods';
import { pointSunshine, sunshineOf } from '../../../src/core/sunshine/state';

const START = Date.UTC(2025, 11, 20, 23);
const END = START + 86_400_000;
const HOUR = 3_600_000;

/** A synthetic sun: the upper edge a cosine over the day, peaking at noon; the azimuth sweeping 0° to 360°. */
function sun(peak: number, amplitude: number) {
  return (t: number) => {
    const x = (t - START) / 86_400_000;
    return { azimuthDeg: (x * 360) % 360, upperEdgeDeg: peak - amplitude * (1 - Math.cos(2 * Math.PI * (x - 0.5))) };
  };
}
/** The instants at which the cosine sun crosses an angle, analytically. */
function crossings(peak: number, amplitude: number, angle: number): [number, number] {
  const c = Math.acos(1 - (peak - angle) / amplitude) / (2 * Math.PI);
  return [START + (0.5 - c) * 86_400_000, START + (0.5 + c) * 86_400_000];
}

describe('sun periods (PSUN-6, PSUN-7)', () => {
  it('finds each period with boundaries within a second of the change of state', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 11, max: 60, noNaN: true }),
        fc.double({ min: 5, max: 70, noNaN: true }),
        (peak, amplitude) => {
          const periods = sunPeriods(uniformProfile(10), sun(peak, amplitude), START, END);
          expect(periods).not.toBe('unknown');
          const list = periods as [number, number][];
          if (peak - 2 * amplitude > 10) {
            expect(list).toEqual([[START, END]]);
            return;
          }
          const [a, b] = crossings(peak, amplitude, 10);
          if (b - a < 60_000) return; // PSUN-6 omits a period under a minute
          expect(list.length).toBe(1);
          expect(Math.abs((list[0] as [number, number])[0] - a)).toBeLessThan(1000);
          expect(Math.abs((list[0] as [number, number])[1] - b)).toBeLessThan(1000);
        },
      ),
    );
  });

  it('omits periods shorter than a minute and keeps one of two minutes', () => {
    // A peak just above 10°: the period lasts 2·c days.
    const short = sunPeriods(uniformProfile(10), sun(10.00002, 40), START, END);
    expect(short).toEqual([]);
    const amplitude = 40;
    const peak = 10 + amplitude * (1 - Math.cos((2 * Math.PI * 60_000) / 86_400_000));
    const two = sunPeriods(uniformProfile(10), sun(peak, amplitude), START, END) as [number, number][];
    expect(two.length).toBe(1);
    expect((two[0] as [number, number])[1] - (two[0] as [number, number])[0]).toBeGreaterThan(110_000);
  });

  it('is unknown when the state is unknown with the upper edge above 0°, and without a profile', () => {
    const p = emptyProfile(500, 501.7, 4810);
    for (let i = 0; i < 1440; i++) setAzimuth(p, i, { angleDeg: 5, lowerDeg: 5, upperDeg: 5, complete: true });
    setAzimuth(p, 720, { angleDeg: 2, lowerDeg: 2, upperDeg: 30, complete: false });
    expect(sunPeriods(p, sun(20, 30), START, END)).toBe('unknown');
    // The same gap at an azimuth the sun passes only at night (upper edge ≤ 0°) counts as no sun.
    expect(
      sunPeriods(
        p,
        (t) => ({ ...sun(20, 30)(t), upperEdgeDeg: Math.min(-0.1, sun(20, 30)(t).upperEdgeDeg) }),
        START,
        END,
      ),
    ).toEqual([]);
    expect(sunPeriods(undefined, sun(20, 30), START, END)).toBe('unknown');
  });

  it('DOM-26: sun above a complete horizon, shade at or below; unknown between the bounds', () => {
    const complete = { angleDeg: 10, lowerDeg: 10, upperDeg: 10, complete: true };
    expect(sunshineOf(complete, 10)).toBe('shade');
    expect(sunshineOf(complete, 10.0001)).toBe('sun');
    const open = { angleDeg: 2, lowerDeg: 2, upperDeg: 12.09, complete: false };
    expect(sunshineOf(open, 2)).toBe('shade');
    expect(sunshineOf(open, 5)).toBe('unknown');
    expect(sunshineOf(open, 12.09)).toBe('unknown');
    expect(sunshineOf(open, 20)).toBe('sun');
    expect(pointSunshine(undefined, { azimuthDeg: 0, upperEdgeDeg: 50 })).toBe('unknown');
  });

  it('a period that runs to the end of the day ends at the next midnight', () => {
    const late = (t: number) => ({ azimuthDeg: 180, upperEdgeDeg: t > START + 20 * HOUR ? 20 : 0 });
    const periods = sunPeriods(uniformProfile(10), late, START, END) as [number, number][];
    expect(periods.length).toBe(1);
    expect((periods[0] as [number, number])[1]).toBe(END);
    expect(Math.abs((periods[0] as [number, number])[0] - (START + 20 * HOUR))).toBeLessThan(1000);
  });
});
