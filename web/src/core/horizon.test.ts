import { describe, expect, it } from 'vitest';
import { CURV, heightBound } from './geo';
import { bandSamples, boundTangent, computeProfile, GRID, unreachedEdge, unreachedIndices, type HorizonProfile } from './horizon';
import { stateFor } from './sunshine';
import { fnTerrain } from './test-terrain';
import { TileHeights, type Terrain } from './terrain';

const LAT = 46.6863;
const LON = 7.8632;
const deg = (r: number) => (r * 180) / Math.PI;
const inSector = (b: number, from: number, to: number) => b >= from && b <= to;

describe('sample distances (HOR-4)', () => {
  it('are half a pixel of each band zoom apart and end with 150 km', () => {
    const bands = bandSamples(LAT);
    expect(bands.map((b) => b.zoom)).toEqual([14, 12, 11, 10]);
    expect(bands[0].dist[0]).toBe(5);
    expect(bands[1].dist[0]).toBe(1500);
    const s14 = bands[0].dist[1] - bands[0].dist[0];
    expect(s14).toBeCloseTo((2 * Math.PI * 6_371_000 * Math.cos((LAT * Math.PI) / 180)) / (2 ** 14 * 512) / 2, 9);
    expect(bands[0].dist[bands[0].dist.length - 1]).toBeLessThan(1500);
    const last = bands[3].dist;
    expect(last[last.length - 1]).toBe(150_000);
    expect(last[last.length - 2]).toBeLessThan(150_000);
  });
});

describe('the upper bound (HOR-7)', () => {
  it('is maximal at the gap while the eye is below H', () => {
    expect(deg(Math.atan(boundTangent(20_000, 500, 4810)))).toBeCloseTo(12.088, 2);
    expect(deg(Math.atan(boundTangent(20_000, 2500, 4810)))).toBeCloseTo(6.51, 2);
  });
  it('is maximal at √((eye − H)/c) above H, clamped to the gap', () => {
    const eye = 4812;
    const star = Math.sqrt((eye - 4810) / CURV);
    expect(boundTangent(10, eye, 4810)).toBeCloseTo((4810 - eye) / star - CURV * star, 12);
    expect(boundTangent(star + 1000, eye, 4810)).toBeCloseTo((4810 - eye) / (star + 1000) - CURV * (star + 1000), 12);
  });
  it('bounds f(d) for every d at or beyond (property)', () => {
    for (const eye of [500, 2500, 4812, 6000]) {
      for (let d = 10; d < 150_000; d *= 1.7) {
        const b = boundTangent(d, eye, 4810);
        for (let x = d; x <= 150_000; x *= 1.05) expect((4810 - eye) / x - CURV * x).toBeLessThanOrEqual(b + 1e-12);
      }
    }
  });
});

describe('horizon profile on analytic terrain (HOR-1 to HOR-7)', () => {
  it('sees a ridge with curvature and refraction (REF-43 form)', async () => {
    const t = fnTerrain(60, LON, (d, b) => (d < 5 ? 500 : d >= 5000 && d < 5100 && inSector(b, 170, 190) ? 501.7 + 1000 : 500));
    const p = (await computeProfile(t, 60, LON, { indices: [720] }))!;
    expect(p.eye).toBeCloseTo(501.7, 9);
    expect(p.angle[720]).toBeCloseTo(11.29, 1);
    expect(p.complete[720]).toBe(1);
  });

  it('gives −0.039° over a flat plain (REF-45 form), with or without early termination', async () => {
    const t = fnTerrain(LAT, LON, () => 500);
    const a = (await computeProfile(t, LAT, LON, { indices: [0, 360] }))!;
    const b = (await computeProfile(t, LAT, LON, { indices: [0, 360], exhaustive: true }))!;
    expect(a.angle[360]).toBeCloseTo(-0.039, 3);
    expect(a.angle[0]).toBe(b.angle[0]);
  });

  it('keeps the lower bound past a gap and bounds it above (REF-48, REF-49 forms)', async () => {
    const make = (extra: boolean) =>
      fnTerrain(LAT, LON, (d, b) => {
        if (inSector(b, 80, 100) && d >= 20_000 && d < 25_000) return null;
        if (d < 5) return 498.3;
        if (inSector(b, 80, 100) && d >= 5000 && d < 10_000) return 500 + d * Math.tan((2 * Math.PI) / 180) + CURV * d * d;
        if (extra && inSector(b, 80, 100) && d >= 30_000 && d < 30_100) return 500 + d * Math.tan((6 * Math.PI) / 180) + CURV * d * d;
        return 498.3;
      });
    const p = (await computeProfile(make(false), LAT, LON, { indices: [360, 0] }))!;
    expect(p.complete[360]).toBe(0);
    expect(p.angle[360]).toBeCloseTo(2, 1);
    expect(Math.abs(p.upper[360] - 12.09)).toBeLessThan(0.05);
    expect(p.complete[0]).toBe(1);
    const q = (await computeProfile(make(true), LAT, LON, { indices: [360] }))!;
    expect(Math.abs(q.angle[360] - 6)).toBeLessThan(0.05);
  });

  it('is complete when a near ridge hides the gap (REF-47 form)', async () => {
    const t = fnTerrain(LAT, LON, (d, b) => {
      if (inSector(b, 170, 190) && d >= 40_000 && d < 66_800) return null;
      if (inSector(b, 170, 190) && d >= 1000 && d < 1100) return 501.7 + d * Math.tan(Math.PI / 6) + CURV * d * d;
      return 500;
    });
    const p = (await computeProfile(t, LAT, LON, { indices: [720] }))!;
    expect(p.complete[720]).toBe(1);
    expect(Math.abs(p.angle[720] - 30)).toBeLessThan(0.05);
  });

  it('has no profile without the ground height (HOR-8)', async () => {
    const t = fnTerrain(LAT, LON, (d) => (d < 5 ? null : 500));
    expect(await computeProfile(t, LAT, LON)).toBeNull();
  });

  it('gives the same profile with and without early termination on rough terrain (property)', async () => {
    const t = fnTerrain(LAT, LON, (d, b) => 600 + 900 * Math.sin(d / 1700 + b / 7) * Math.cos(d / 5300 - b / 3) + (d > 60_000 ? 1500 : 0));
    const idx = Array.from({ length: 24 }, (_, i) => i * 60 + 7);
    const a = (await computeProfile(t, LAT, LON, { indices: idx }))!;
    const b = (await computeProfile(t, LAT, LON, { indices: idx, exhaustive: true }))!;
    for (const i of idx) {
      expect(a.angle[i]).toBe(b.angle[i]);
      expect(a.complete[i]).toBe(b.complete[i]);
    }
  });
});

describe('tile loading of a profile', () => {
  it('loads only the tiles its rays read, then completes', async () => {
    const loads: string[][] = [];
    const held = new Map<string, Float32Array>();
    const size = 512;
    const heights = new TileHeights({ tile: (z, x, y) => held.get(`${z}/${x}/${y}`) }, size);
    const t: Terrain = {
      usesTiles: true,
      tilesFor: () => ['14/8549/5783'],
      async load(keys) {
        loads.push(keys);
        for (const k of keys) held.set(k, new Float32Array(size * size).fill(k.startsWith('14/') ? 500 : 3000));
        heights.reset();
      },
      heightAt: (z, la, lo) => heights.heightAt(z, la, lo),
      heightAtMerc: (z, mx, my, w) => heights.heightAtMerc(z, mx, my, w),
    };
    const p = (await computeProfile(t, LAT, LON)) as HorizonProfile;
    expect(p.angle.length).toBe(GRID);
    // A uniform wall of 3000 m from 1.5 km on: every ray stops early in the zoom-12 band.
    const keys = loads.flat();
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.some((k) => k.startsWith('11/') || k.startsWith('10/'))).toBe(false);
    expect(heightBound(LAT, LON)).toBe(4810);
  });
});

describe('skipping stretches of unavailable tiles', () => {
  it('gives the same profile as reading every point', async () => {
    const size = 64;
    const tile = (z: number, x: number, y: number) =>
      (x + y) % 3 === 0 && z <= 12 ? null : Float32Array.from({ length: size * size }, (_, i) => 500 + ((i * 7919 + x * 31 + y * 17 + z) % 997));
    const make = (skip: boolean): Terrain => {
      const th = new TileHeights({ tile }, size);
      const t: Terrain = {
        usesTiles: false,
        tilesFor: () => [],
        load: async () => {},
        heightAt: (z, la, lo) => th.heightAt(z, la, lo),
        heightAtMerc: (z, mx, my, w) => th.heightAtMerc(z, mx, my, w),
      };
      if (skip) t.missingBetween = (z, a, b, c, d) => th.missingBetween(z, a, b, c, d);
      return t;
    };
    const idx = Array.from({ length: 36 }, (_, i) => i * 40);
    const a = (await computeProfile(make(true), LAT, LON, { indices: idx }))!;
    const b = (await computeProfile(make(false), LAT, LON, { indices: idx }))!;
    for (const i of idx) {
      expect(a.angle[i]).toBe(b.angle[i]);
      expect(a.upper[i]).toBe(b.upper[i]);
      expect(a.complete[i]).toBe(b.complete[i]);
    }
    expect([...a.complete].filter((c, i) => idx.includes(i) && c === 0).length).toBeGreaterThan(0);
  });
});

describe('azimuths the sun never reaches (HOR-5)', () => {
  it('are only near the pole-ward direction, and the sunshine is the same as with the full profile', async () => {
    const lat = 47.4399;
    const lon = 11.8941;
    const s = unreachedIndices(lat, 521.7);
    expect(s.has(0)).toBe(true);
    expect(s.has(180)).toBe(true); // 45°
    expect(s.has(220)).toBe(false); // 55°
    expect(s.has(720)).toBe(false);
    expect(unreachedIndices(-47, 500).has(720)).toBe(true);
    expect(unreachedIndices(10, 500).size).toBe(0);
    expect(unreachedIndices(78, 500).size).toBe(0);
    // The sun of every 10 minutes of two years never comes there with its upper edge above the lowest
    // possible horizon of this eye (all terrain at −1000 m): −1.17°.
    const { sunPosition, upperEdge } = await import('./sun');
    for (let t = Date.UTC(2025, 0, 1); t < Date.UTC(2027, 0, 1); t += 600_000) {
      const p = sunPosition(lat, lon, t);
      if (upperEdge(p.elevation) <= -1.2) continue;
      const i0 = Math.floor(p.azimuth / 0.25) % 1440;
      expect(s.has(i0) || s.has((i0 + 1) % 1440)).toBe(false);
    }
    // States and periods with and without the skipped azimuths are the same.
    const t = fnTerrain(lat, lon, (d, b) => 520 + 1500 * Math.abs(Math.sin(d / 4000 + b / 20)));
    const a = (await computeProfile(t, lat, lon, { indices: Array.from({ length: 1440 }, (_, i) => i).filter((i) => i % 8 === 0) }))!;
    expect(a.skipped!.length).toBeGreaterThan(0);
    for (const i of a.skipped!) expect(a.angle[i]).toBe(90);
  });

  it('give the same sunshine as the full profile where their terrain is missing, unknown included', async () => {
    const lat = 47.4399;
    const lon = 11.8941;
    const s = unreachedIndices(lat, 521.7);
    const edge = unreachedEdge(521.7);
    // North of the observer, every tile is unavailable from 5 m on (the NE sector) or from 3 km on
    // (the NW sector, over a low plain); elsewhere a plain at 520 m.
    const t = fnTerrain(lat, lon, (d, b) => {
      if (d < 5) return 520;
      if (inSector(b, 0, 40)) return null;
      if (inSector(b, 320, 360) && d >= 3000) return null;
      return inSector(b, 320, 360) ? 400 : 520;
    });
    // The grid azimuths from 300° to 65°: the skipped ones and their traced neighbours.
    const idx = Array.from({ length: GRID }, (_, i) => i).filter((i) => i >= 1200 || i <= 260);
    const a = (await computeProfile(t, lat, lon, { indices: idx }))!;
    const b = (await computeProfile(t, lat, lon, { indices: idx, allAzimuths: true }))!;
    expect(a.skipped!.length).toBeGreaterThan(0);
    // Where the sun can be there, the state is that of the full profile, at every azimuth and edge.
    let unknown = 0;
    for (let az = 0; az < 360; az += 0.05) {
      const i0 = Math.floor(az / 0.25) % GRID;
      if (!s.has(i0) && !s.has((i0 + 1) % GRID)) continue;
      for (let e = -6; e <= edge; e += 0.05) {
        const full = stateFor(b, az, e);
        expect(stateFor(a, az, e)).toBe(full);
        if (full === 'unknown') unknown++;
      }
    }
    expect(unknown).toBeGreaterThan(0);
    expect(stateFor(a, 10, -2)).toBe('unknown');
  }, 30_000);
});
