/**
 * Coordinates written as the decimal they stand for (DOM-33): a longitude within range is not
 * moved by the wrapping of the camera's longitude (MAP-10), and a DMS entry's title writes the
 * typed seconds, rounded as typed (SRCH-25).
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { wrapLongitude as cameraWrap } from '../../../src/app/camera';
import { coordinateHalves, wrapLongitude as pillWrap } from '../../../src/app/coordinates';
import { recogniseCoordinates, wrapLongitude } from '../../../src/core/geo';

describe('the longitude of the camera, within −180° to 180° (DOM-1, MAP-10)', () => {
  it('is one function, which returns a longitude within range unchanged', () => {
    expect(cameraWrap).toBe(wrapLongitude);
    expect(pillWrap).toBe(wrapLongitude);
    expect(wrapLongitude(7.86325)).toBe(7.86325);
    fc.assert(
      fc.property(fc.double({ min: -180, max: 180, maxExcluded: true, noNaN: true }), (lon) => {
        expect(Object.is(wrapLongitude(lon), lon)).toBe(true);
      }),
    );
  });

  it('writes the pill as the search writes the title of the same typed decimal', () => {
    const typed = recogniseCoordinates('46.68635, 7.86325');
    expect(typed?.title).toBe('46.6864° N, 7.8633° E');
    expect(coordinateHalves(typed?.lat as number, typed?.lon as number, 'Decimal').join(' ')).toBe(typed?.title);
  });

  it('wraps a longitude past 180° by whole turns', () => {
    expect(wrapLongitude(180)).toBe(-180);
    expect(wrapLongitude(181.2)).toBeCloseTo(-178.8, 12);
    expect(wrapLongitude(-190)).toBeCloseTo(170, 12);
    expect(wrapLongitude(7.8632 + 720)).toBeCloseTo(7.8632, 9);
  });
});

describe('the title of typed degrees, minutes and seconds (SRCH-25)', () => {
  it('rounds the typed seconds half away from zero as the decimal typed', () => {
    expect(recogniseCoordinates('46°41′10.75″ N, 7°51′47.55″ E')?.title).toBe('46°41′10.8″ N, 7°51′47.6″ E');
    expect(recogniseCoordinates('46°41′10.25″ N, 7°51′47.55″ W')?.title).toBe('46°41′10.3″ N, 7°51′47.6″ W');
    expect(recogniseCoordinates('7°51′47.55″ E 46°41′10.25″ S')?.title).toBe('46°41′10.3″ S, 7°51′47.6″ E');
  });

  it('carries seconds that round to 60.0 into the minutes, and 60 minutes into the degrees', () => {
    expect(recogniseCoordinates('46°41′59.96″ N, 7°59′59.95″ E')?.title).toBe('46°42′00.0″ N, 8°00′00.0″ E');
  });

  it('writes a value that is zero with N or E', () => {
    expect(recogniseCoordinates('0°00′00.04″ S, 0°00′00.0″ W')?.title).toBe('0°00′00.0″ N, 0°00′00.0″ E');
  });

  it('keeps the typed values whatever their binary sum', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 84 }),
        fc.integer({ min: 0, max: 59 }),
        fc.integer({ min: 0, max: 5999 }),
        (deg, min, centis) => {
          const sec = `${String(Math.floor(centis / 100)).padStart(2, '0')}.${String(centis % 100).padStart(2, '0')}`;
          const title = recogniseCoordinates(`${deg}°${min}′${sec}″ N, 8°13′39.0″ E`)?.title as string;
          // Tenths of an arcsecond from the typed hundredths, a 5 rounding up (all values positive).
          const tenths = deg * 36_000 + min * 600 + Math.floor((centis + 5) / 10);
          const d = Math.floor(tenths / 36_000);
          const m = Math.floor((tenths % 36_000) / 600);
          const s = tenths % 600;
          const expected = `${d}°${String(m).padStart(2, '0')}′${String(Math.floor(s / 10)).padStart(2, '0')}.${s % 10}″ N`;
          expect(title.split(', ')[0]).toBe(expected);
        },
      ),
    );
  });
});
