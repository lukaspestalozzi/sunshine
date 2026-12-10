/**
 * The camera's arithmetic (MAP-1, DOM-2, DOM-5, MAP-8): pans, zooms about a point, the limits and
 * the projection of the test seam.
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { CameraView } from '../../../src/app/camera';
import {
  ALPS_OVERVIEW,
  MAX_LATITUDE,
  centreOn,
  clampView,
  metresPerPt,
  offsetFromCentre,
  panBy,
  positionAtOffset,
  sameView,
  startView,
  storedView,
  wrapLongitude,
  zoomAbout,
} from '../../../src/app/camera';

const INTERLAKEN: CameraView = { lat: 46.6863, lon: 7.8632, zoom: 12 };

const view = fc.record({
  lat: fc.double({ min: -80, max: 80, noNaN: true }),
  lon: fc.double({ min: -540, max: 540, noNaN: true }),
  zoom: fc.double({ min: 5, max: 17, noNaN: true }),
});
const offset = fc.double({ min: -1500, max: 1500, noNaN: true });

describe('DOM-5 projection', () => {
  it('measures the world as 512 · 2^z pt and the ground per pt by the cosine of the latitude', () => {
    // Half the world's width east is 180° of longitude.
    const v = { lat: 0, lon: 0, zoom: 5 };
    expect(positionAtOffset(v, 512 * 2 ** 5 * 0.25, 0).lon).toBeCloseTo(90, 9);
    expect(metresPerPt(0, 0)).toBeCloseTo((2 * Math.PI * 6_371_000) / 512, 6);
    expect(metresPerPt(12, 60)).toBeCloseTo((2 * Math.PI * 6_371_000 * 0.5) / (512 * 4096), 9);
  });

  it('projects and unprojects consistently, at the nearest copy of the world', () => {
    fc.assert(
      fc.property(view, offset, offset, (v, dx, dy) => {
        const at = positionAtOffset(v, dx, dy);
        const back = offsetFromCentre(v, at);
        expect(back.x).toBeCloseTo(dx, 5);
        expect(back.y).toBeCloseTo(dy, 5);
      }),
    );
  });
});

describe('MAP-1 gestures on the camera', () => {
  it('a drag moves the point under the finger with it', () => {
    fc.assert(
      fc.property(view, offset, offset, (v, dx, dy) => {
        const grabbed = positionAtOffset(v, 10, -20);
        const moved = panBy(v, dx, dy);
        fc.pre(Math.abs(moved.lat) < MAX_LATITUDE);
        const now = offsetFromCentre(moved, grabbed);
        expect(now.x).toBeCloseTo(10 + dx, 4);
        expect(now.y).toBeCloseTo(-20 + dy, 4);
      }),
    );
  });

  it('a zoom about a point keeps that point in place, also to fractional zooms', () => {
    fc.assert(
      fc.property(view, offset, offset, fc.double({ min: 5, max: 17, noNaN: true }), (v, ax, ay, z) => {
        const before = positionAtOffset(v, ax, ay);
        const after = zoomAbout(v, z, ax, ay);
        fc.pre(Math.abs(after.lat) < MAX_LATITUDE);
        expect(after.zoom).toBe(z);
        const there = offsetFromCentre(after, before);
        expect(there.x).toBeCloseTo(ax, 4);
        expect(there.y).toBeCloseTo(ay, 4);
      }),
    );
  });

  it('stops at the zoom limits 5 and 17', () => {
    expect(zoomAbout({ ...INTERLAKEN, zoom: 16.5 }, 18.5, 0, 0).zoom).toBe(17);
    expect(zoomAbout({ ...INTERLAKEN, zoom: 5.5 }, 3.5, 40, 40).zoom).toBe(5);
    // At a limit, a zoom about another point leaves the view unchanged.
    const top = { ...INTERLAKEN, zoom: 17 };
    expect(zoomAbout(top, 18, 100, 100)).toBe(top);
  });

  it('a tap centres the map on the tapped point (MAP-8)', () => {
    const target = positionAtOffset(INTERLAKEN, 80, -120);
    const centred = centreOn(INTERLAKEN, 80, -120);
    expect(centred.lat).toBeCloseTo(target.lat, 9);
    expect(centred.lon).toBeCloseTo(target.lon, 9);
    expect(centred.zoom).toBe(12);
  });
});

describe('DOM-2 latitude limit', () => {
  it('keeps the centre within ±85.0511287798°', () => {
    const north = { lat: 85, lon: 0, zoom: 5 };
    expect(panBy(north, 0, 100_000).lat).toBe(MAX_LATITUDE);
    expect(panBy({ lat: -85, lon: 0, zoom: 5 }, 0, -100_000).lat).toBe(-MAX_LATITUDE);
    expect(clampView({ lat: 89, lon: 3, zoom: 30 })).toEqual({ lat: MAX_LATITUDE, lon: 3, zoom: 17 });
  });
});

describe('DOM-14, MAP-5 views at launch', () => {
  it('starts at the stored view, clamped, or at the Alps overview', () => {
    expect(startView('Last view', { lat: 46.5, lon: 7.9, zoom: 13.25 })).toEqual({ lat: 46.5, lon: 7.9, zoom: 13.25 });
    expect(startView('Last view', { lat: 89, lon: 7.9, zoom: 30 })).toEqual({ lat: MAX_LATITUDE, lon: 7.9, zoom: 17 });
    expect(startView('Last view', null)).toBe(ALPS_OVERVIEW);
    expect(startView('Alps overview', { lat: 1, lon: 2, zoom: 9 })).toBe(ALPS_OVERVIEW);
    expect(startView('My location', { lat: 1, lon: 2, zoom: 9 })).toEqual({ lat: 1, lon: 2, zoom: 9 });
  });

  it('stores the longitude within −180° to 180°', () => {
    expect(storedView({ lat: 1, lon: 367.5, zoom: 8 })).toEqual({ lat: 1, lon: 7.5, zoom: 8 });
    expect(wrapLongitude(180)).toBe(-180);
    expect(wrapLongitude(-180)).toBe(-180);
    expect(wrapLongitude(7.8632)).toBe(7.8632);
    expect(sameView({ lat: 1, lon: 367.5, zoom: 8 }, { lat: 1, lon: 7.5, zoom: 8 })).toBe(true);
  });
});
