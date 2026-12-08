import { describe, expect, it } from 'vitest';
import {
  CURV, destination, distance, heightBound, initialBearing, latOfMercY, mercX, mercY, metresPerPt, pixelSizeM, tileOf,
} from './geo';

// A small deterministic generator for property checks.
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

describe('earth model (DOM-3)', () => {
  it('has the curvature and refraction factor 0.87 / (2R)', () => {
    expect(CURV).toBeCloseTo(6.828e-8, 10);
  });

  it('gives REF-80 distances by haversine', () => {
    expect(distance(46.6863, 7.8632, 46.57763, 8.00547)).toBeCloseTo(16249, -0.3);
    expect(Math.abs(distance(46.6863, 7.8632, 46.68377, 7.84393) - 1497)).toBeLessThan(1);
  });

  it('is symmetric and zero on itself (property)', () => {
    const r = rng(1);
    for (let i = 0; i < 500; i++) {
      const a = [r() * 170 - 85, r() * 360 - 180];
      const b = [r() * 170 - 85, r() * 360 - 180];
      expect(Math.abs(distance(a[0], a[1], b[0], b[1]) - distance(b[0], b[1], a[0], a[1]))).toBeLessThan(1e-6);
      expect(distance(a[0], a[1], a[0], a[1])).toBe(0);
    }
  });

  it('destination and initial bearing invert each other (property)', () => {
    const r = rng(2);
    for (let i = 0; i < 500; i++) {
      const lat = r() * 140 - 70;
      const lon = r() * 360 - 180;
      const b = r() * 360;
      const d = 5 + r() * 150_000;
      const [la, lo] = destination(lat, lon, b, d);
      expect(Math.abs(distance(lat, lon, la, lo) - d)).toBeLessThan(1e-3);
      const back = initialBearing(lat, lon, la, lo);
      const diff = Math.abs(((back - b + 540) % 360) - 180);
      expect(diff).toBeLessThan(1e-6);
    }
  });

  it('one degree of latitude is 111.19 km', () => {
    expect(distance(46, 8, 47, 8)).toBeCloseTo(111_194.93, 1);
  });
});

describe('Web Mercator and tiles (DOM-2, DOM-6)', () => {
  it('maps the limit to the world edges', () => {
    expect(mercY(85.0511287798)).toBeCloseTo(0, 9);
    expect(mercY(-85.0511287798)).toBeCloseTo(1, 9);
    expect(mercX(-180)).toBe(0);
    expect(mercX(180)).toBe(1);
  });

  it('inverts mercY (property)', () => {
    const r = rng(3);
    for (let i = 0; i < 200; i++) {
      const lat = r() * 170 - 85;
      expect(latOfMercY(mercY(lat))).toBeCloseTo(lat, 10);
    }
  });

  it('finds the zoom-12 tile of Interlaken (REF-27) and wraps at 180°', () => {
    expect(tileOf(12, 46.6863, 7.8632)).toEqual({ z: 12, x: 2137, y: 1445 });
    expect(tileOf(12, 46.6863, 180)).toEqual({ z: 12, x: 0, y: 1445 });
    expect(tileOf(12, 85.1, 0)).toBeNull();
  });
});

describe('scales (DOM-5, ELEV-3)', () => {
  it('gives REF-57: 400 pt at zoom 12 at Lauterbrunnen are 5.2466 km', () => {
    expect(metresPerPt(46.5935, 12) * 400).toBeCloseTo(5246.6, 0);
  });
  it('gives a zoom-10 tile 26.8 km wide at 46.7° N (C.2)', () => {
    expect(pixelSizeM(10, 46.7) * 512).toBeCloseTo(26_800, -2);
  });
});

describe('height bound (DOM-25, REF-52)', () => {
  it('is 4810 m in the box, bounds included, else 8849 m', () => {
    expect(heightBound(46.7, 7.9)).toBe(4810);
    expect(heightBound(59.9, 8.6)).toBe(4810);
    expect(heightBound(27.9, 86.9)).toBe(8849);
    expect(heightBound(43.35, 42.44)).toBe(8849);
    expect(heightBound(35, -25)).toBe(4810);
    expect(heightBound(72, 35)).toBe(4810);
    expect(heightBound(34.9999, 0)).toBe(8849);
    expect(heightBound(50, 35.0001)).toBe(8849);
  });
});
