import { describe, expect, it } from 'vitest';
import {
  azimuthText, distanceText, elevationText, eventTime, fixed, hoursMinutes, mibText, nearestMinute, roundDown, roundHalfAway, roundHalfUp, roundUp,
} from './format';

describe('rounding rules (DOM-33)', () => {
  it('half up goes towards +∞', () => {
    expect(roundHalfUp(2.5)).toBe(3);
    expect(roundHalfUp(-2.5)).toBe(-2);
    expect(roundHalfUp(46.68635, 4)).toBe(46.6864);
    expect(roundHalfUp(-0.05, 1) === 0).toBe(true);
  });
  it('half away from zero', () => {
    expect(roundHalfAway(2.5)).toBe(3);
    expect(roundHalfAway(-2.5)).toBe(-3);
    expect(roundHalfAway(-46.68635, 4)).toBe(-46.6864);
  });
  it('down and up', () => {
    expect(roundDown(2.9)).toBe(2);
    expect(roundDown(-2.1)).toBe(-3);
    expect(roundUp(2.1)).toBe(3);
    expect(roundUp(24.7)).toBe(25);
  });
  it('nearest minute: 30 s and more round up, on the exact instant', () => {
    expect(nearestMinute(29_999)).toBe(0);
    expect(nearestMinute(30_000)).toBe(60_000);
    expect(nearestMinute(89_500)).toBe(60_000);
  });
  it('agree with each other on non-halves (property)', () => {
    for (let i = 0; i < 1000; i++) {
      const x = (i * 7.31) % 200 - 100 + 0.123;
      expect(roundHalfUp(x) === Math.round(x)).toBe(true);
      expect(Math.abs(roundHalfAway(x))).toBe(Math.round(Math.abs(x)));
    }
  });
});

describe('formats (DOM-32)', () => {
  it('never writes -0', () => {
    expect(fixed(-0, 1)).toBe('0.0');
    expect(fixed(roundHalfAway(-0.04, 1), 1)).toBe('0.0');
    expect(elevationText(-0.04)).toBe('0.0°');
    expect(elevationText(-0.725)).toBe('-0.7°');
  });
  it('writes distances (SRCH-15)', () => {
    expect(distanceText(4)).toBe('0 m');
    expect(distanceText(168.7)).toBe('170 m');
    expect(distanceText(996)).toBe('1.0 km');
    expect(distanceText(1497)).toBe('1.5 km');
    expect(distanceText(9960)).toBe('10 km');
    expect(distanceText(16_249)).toBe('16 km');
  });
  it('writes sizes (STORE-3)', () => {
    expect(mibText(183.4 * 1_048_576)).toBe('183 MiB');
    expect(mibText(183.5 * 1_048_576)).toBe('184 MiB');
  });
  it('writes azimuths with compass directions (SUN-8)', () => {
    expect(azimuthText(173.488)).toBe('173° S');
    expect(azimuthText(359.6)).toBe('0° N');
    expect(azimuthText(22.5)).toBe('23° NE');
    expect(azimuthText(337.4)).toBe('337° NW');
  });
  it('writes durations and event times (SUN-5, SUN-8)', () => {
    expect(hoursMinutes((22 * 60 + 30) * 60_000)).toBe('22 h 30 min');
    expect(hoursMinutes(8 * 3_600_000 + 33 * 60_000 + 29_000)).toBe('8 h 33 min');
    const t = Date.UTC(2025, 2, 30, 0, 0, 10); // 01:00:10 UTC+1
    expect(eventTime(t, 'Europe/Zurich', 120)).toBe('01:00 UTC+1');
    expect(eventTime(t, 'Europe/Zurich', 60)).toBe('01:00');
  });
});
