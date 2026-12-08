import { describe, expect, it } from 'vitest';
import { GRID, type HorizonProfile } from './horizon';
import { horizonAt, stateAt, stateFor, stripStates, sunPeriods } from './sunshine';
import { dayOf, parseDate, steps } from './time';
import { fastestMs } from './timing';

const LAT = 46.6863;
const LON = 7.8632;

function profile(angle: (i: number) => number, upper?: (i: number) => number, complete?: (i: number) => boolean): HorizonProfile {
  const a = Float32Array.from({ length: GRID }, (_, i) => angle(i));
  return {
    lat: LAT, lon: LON, ground: 500, eye: 501.7, heightBound: 4810,
    angle: a,
    upper: Float32Array.from({ length: GRID }, (_, i) => (upper ? upper(i) : a[i])),
    complete: Uint8Array.from({ length: GRID }, (_, i) => (complete ? (complete(i) ? 1 : 0) : 1)),
  };
}

describe('horizon between grid azimuths (PSUN-3)', () => {
  const p = profile((i) => i * 0.01, (i) => i * 0.01 + (i === 41 ? 5 : 0), (i) => i !== 41);
  it('takes a grid azimuth on its own', () => {
    expect(horizonAt(p, 10)).toEqual({ angle: p.angle[40], upper: p.upper[40], complete: true });
  });
  it('interpolates the angle, takes the larger upper bound, complete only if both are', () => {
    const h = horizonAt(p, 10.1);
    expect(h.angle).toBeCloseTo(0.404, 5);
    expect(h.upper).toBeCloseTo(p.upper[41], 5);
    expect(h.complete).toBe(false);
  });
  it('wraps from 359.75° to 0°', () => {
    const h = horizonAt(p, 359.875);
    expect(h.angle).toBeCloseTo((p.angle[1439] + p.angle[0]) / 2, 5);
  });
});

describe('sunshine state (DOM-26)', () => {
  const p = profile(() => 2, () => 12.09, () => false);
  it('is sun above the upper bound, unknown between, shade at or below the lower bound (REF-50)', () => {
    expect(stateFor(p, 90, 20)).toBe('sun');
    expect(stateFor(p, 90, 5)).toBe('unknown');
    expect(stateFor(p, 90, 2)).toBe('shade');
    expect(stateFor(p, 90, 12.09)).toBe('unknown');
  });
  it('compares with the angle where complete, at or below is shade', () => {
    const c = profile(() => 10);
    expect(stateFor(c, 0, 10)).toBe('shade');
    expect(stateFor(c, 0, 10.0001)).toBe('sun');
  });
  it('is unknown without a profile (HOR-8)', () => {
    expect(stateFor(null, 0, 50)).toBe('unknown');
  });
});

describe('sun periods (PSUN-6, PSUN-7)', () => {
  const day = dayOf(parseDate('2025-12-21'), 'Europe/Zurich');
  it('gives REF-21 above a constant 10° horizon within 20 s', () => {
    const r = sunPeriods(profile(() => 10), LAT, LON, day);
    expect(r.known).toBe(true);
    expect(r.periods.length).toBe(1);
    expect(Math.abs(r.periods[0][0] - Date.parse('2025-12-21T09:32:52+01:00'))).toBeLessThanOrEqual(20_000);
    expect(Math.abs(r.periods[0][1] - Date.parse('2025-12-21T15:20:40+01:00'))).toBeLessThanOrEqual(20_000);
  });
  it('covers the whole day under a horizon far below (all day)', () => {
    const summer = dayOf(parseDate('2025-06-21'), 'Europe/Oslo');
    const r = sunPeriods(profile(() => -90), 78.2232, 15.6267, summer);
    expect(r.periods).toEqual([[summer.start, summer.end]]);
  });
  it('is unknown when an instant that is not night is unknown', () => {
    const r = sunPeriods(profile(() => 2, () => 30, () => false), LAT, LON, day);
    expect(r.known).toBe(false);
  });
  it('is known when the only unknown instants are at night', () => {
    // Incomplete only in the north, where the sun is below the horizon in December.
    const r = sunPeriods(profile(() => 5, (i) => (i < 160 || i > 1280 ? 40 : 5), (i) => !(i < 160 || i > 1280)), LAT, LON, day);
    expect(r.known).toBe(true);
    expect(r.periods.length).toBe(1);
  });
  it('omits periods shorter than 1 min and finds a gap behind a narrow peak', () => {
    const s = (az: number) => Math.round(az * 4);
    const p = profile((i) => (i >= s(200) && i <= s(201) ? 30 : 5));
    const r = sunPeriods(p, LAT, LON, day);
    expect(r.periods.length).toBe(2);
    expect(r.periods[1][0] - r.periods[0][1]).toBeGreaterThan(60_000);
    for (const [a, b] of r.periods) expect(b - a).toBeGreaterThanOrEqual(60_000);
  });
  it('without a profile, unknown (HOR-8)', () => {
    expect(sunPeriods(null, LAT, LON, day).known).toBe(false);
  });
  it('places boundaries within 10 s of the change (property)', () => {
    for (const h of [0, 3, 7, 15]) {
      const p = profile(() => h);
      const r = sunPeriods(p, LAT, LON, day);
      for (const [a, b] of r.periods) {
        expect(stateAt(p, LAT, LON, a + 10_000)).toBe('sun');
        expect(stateAt(p, LAT, LON, a - 10_000)).not.toBe('sun');
        expect(stateAt(p, LAT, LON, b - 10_000)).toBe('sun');
        expect(stateAt(p, LAT, LON, b + 10_000)).not.toBe('sun');
      }
    }
  });
});

describe('the strip (TIME-14)', () => {
  it('shows night where the upper edge is at or below 0° (DOM-23 example)', () => {
    const day = dayOf(parseDate('2025-12-21'), 'Europe/Zurich');
    const st = steps(day, 5);
    const states = stripStates(profile(() => -1), LAT, LON, st);
    const first = st[states.findIndex((s) => s !== 'night')];
    const last = st[states.length - 1 - [...states].reverse().findIndex((s) => s !== 'night')];
    expect(first).toBeGreaterThanOrEqual(Date.parse('2025-12-21T08:05:00+01:00'));
    expect(first).toBeLessThanOrEqual(Date.parse('2025-12-21T08:15:00+01:00'));
    expect(last).toBeGreaterThanOrEqual(Date.parse('2025-12-21T16:35:00+01:00'));
    expect(last).toBeLessThanOrEqual(Date.parse('2025-12-21T16:45:00+01:00'));
    // An instant with the upper edge at −0.5° is night on the strip and sun in the state.
    const p = profile(() => -1);
    expect(stateFor(p, 130, -0.5)).toBe('sun');
  });
});

describe('PERF-6 and PERF-13 (CI)', () => {
  const p = profile((i) => 10 + 5 * Math.sin(i / 50));
  const day = dayOf(parseDate('2025-12-21'), 'Europe/Zurich');
  it('the state at a newly selected time within 1 ms', () => {
    let k = 0;
    expect(fastestMs(() => void stateAt(p, LAT, LON, day.start + 43_200_000 + k++ * 60_000))).toBeLessThanOrEqual(1);
  });
  it('the sun periods of a day from a profile within 50 ms', () => {
    expect(fastestMs(() => void sunPeriods(p, LAT, LON, day))).toBeLessThanOrEqual(50);
  });
  it('288 strip states from a profile within 20 ms', () => {
    const st = steps(day, 5);
    expect(st.length).toBe(288);
    expect(fastestMs(() => void stripStates(p, LAT, LON, st))).toBeLessThanOrEqual(20);
  });
});
