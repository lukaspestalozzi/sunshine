import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { CURVATURE_PER_M } from '../../../src/core/geo/line-of-sight';
import { metresPerPt } from '../../../src/core/geo/map-scale';
import { positionOfPixel } from '../../../src/core/geo/mercator';
import { visibleArea } from '../../../src/core/geo/visible-area';
import { agreementShare } from '../../../src/core/overlay/agreement';
import { lineOrigin, positionOnLine, sunFrame, toFrame } from '../../../src/core/overlay/frame';
import { layoutCells, outline, stripRange } from '../../../src/core/overlay/grid';
import { UpperHull } from '../../../src/core/overlay/hull';
import { CELL_SHADE, CELL_SUN, CELL_UNKNOWN, computeOverlayStep, upwindCutM } from '../../../src/core/overlay/step';
import { packHeights, type TileHeights } from '../../../src/core/elevation/dem-heights';
import { TileGridSampler, tileOfIndex } from '../../../src/core/elevation/tile-grid';
import type { HeightField } from '../../../src/core/ports/height-field';

describe('the upper hull of the sweep (C.3)', () => {
  it('gives every eye the largest elevation angle of the points at least 5 m upwind, as a brute force does', () => {
    fc.assert(
      fc.property(
        fc.array(fc.double({ min: -200, max: 3000, noNaN: true }), { minLength: 1, maxLength: 200 }),
        fc.double({ min: 0.5, max: 40, noNaN: true }),
        fc.array(fc.integer({ min: 0, max: 199 }), { minLength: 1, maxLength: 20 }),
        (heights, spacing, eyesAt) => {
          // Points at s = 10 000 − i·spacing, added from far upwind (large s) to near.
          const points = heights.map((h, i) => [10_000 - i * spacing, h] as const);
          const hull = new UpperHull(4);
          hull.reset(points.length);
          const eyes = [...new Set(eyesAt.filter((i) => i < points.length))].sort((a, b) => a - b);
          let added = 0;
          for (const e of eyes) {
            const sP = (points[e] as readonly [number, number])[0] - spacing / 3;
            const eye = (points[e] as readonly [number, number])[1] + 1.7;
            while (added < points.length && (points[added] as readonly [number, number])[0] >= sP + 5) {
              hull.add(...(points[added] as [number, number]));
              added++;
            }
            let brute = -Infinity;
            for (const [s, h] of points) {
              if (s < sP + 5) continue;
              const d = s - sP;
              brute = Math.max(brute, (h - eye - CURVATURE_PER_M * d * d) / d);
            }
            const got = hull.tangent(sP, eye);
            if (brute === -Infinity) expect(got).toBe(-Infinity);
            else expect(Math.abs(got - brute)).toBeLessThan(1e-9 * Math.max(1, Math.abs(brute)));
          }
        },
      ),
    );
  });

  it('finds the geometric horizon of a plain, where every sample is a vertex, as a brute force does', () => {
    // 30 km of a plain sampled 1.6 m apart (half a zoom-14 pixel), with a ridge 20 km upwind or
    // without: the tangent point lies about 5 km away (REF-45) or on the ridge.
    for (const ridge of [false, true]) {
      const spacing = 1.6;
      const points: [number, number][] = [];
      for (let s = 30_000; s >= 0; s -= spacing) points.push([s, ridge && Math.abs(s - 20_000) < 50 ? 1_500 : 800]);
      const hull = new UpperHull(4);
      hull.reset(points.length);
      let added = 0;
      for (const sP of [8_000, 3_000, 1_000, -2]) {
        while (added < points.length && (points[added] as [number, number])[0] >= sP + 5) {
          hull.add(...(points[added] as [number, number]));
          added++;
        }
        const eye = 801.7;
        let brute = -Infinity;
        for (const [s, h] of points.slice(0, added)) {
          const d = s - sP;
          brute = Math.max(brute, (h - eye - CURVATURE_PER_M * d * d) / d);
        }
        expect(Math.abs(hull.tangent(sP, eye) - brute)).toBeLessThan(1e-12);
      }
      if (!ridge) expect(hull.size).toBe(added);
    }
  });
});

describe('cells of an area (SHADE-1)', () => {
  const view = { lat: 46.5935, lon: 7.9091, zoom: 12, widthPt: 400, heightPt: 850 };

  it('the sun frame maps positions on a line back to its s and v', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 360, noNaN: true }),
        fc.double({ min: -20_000, max: 20_000, noNaN: true }),
        fc.double({ min: -150_000, max: 150_000, noNaN: true }),
        (az, v, s) => {
          const f = sunFrame(view.lat, view.lon, az);
          const p = positionOnLine(f, lineOrigin(f, v), s);
          const back = toFrame(f, p.lat, p.lon);
          expect(back.s).toBeCloseTo(s, 4);
          expect(back.v).toBeCloseTo(v, 4);
        },
      ),
    );
  });

  it('a strip range equals that of the polygon clipped to the strip', () => {
    const clip = (poly: number[], bound: number, sign: number): number[] => {
      const out: number[] = [];
      for (let i = 0; i < poly.length / 2; i++) {
        const j = (i + 1) % (poly.length / 2);
        const [s1, v1, s2, v2] = [poly[2 * i], poly[2 * i + 1], poly[2 * j], poly[2 * j + 1]] as number[];
        const in1 = sign * ((v1 as number) - bound) >= 0;
        if (in1) out.push(s1 as number, v1 as number);
        if (in1 !== sign * ((v2 as number) - bound) >= 0) {
          const t = (bound - (v1 as number)) / ((v2 as number) - (v1 as number));
          out.push((s1 as number) + ((s2 as number) - (s1 as number)) * t, bound);
        }
      }
      return out;
    };
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 360, noNaN: true }),
        fc.double({ min: -7000, max: 7000, noNaN: true }),
        fc.double({ min: 1, max: 60, noNaN: true }),
        (az, v, w) => {
          const poly = outline(sunFrame(view.lat, view.lon, az), visibleArea(view));
          const clipped = clip(clip([...poly], v - w, 1), v + w, -1);
          const got = stripRange(poly, v - w, v + w);
          if (clipped.length === 0) expect(got).toBeUndefined();
          else {
            const ss = clipped.filter((_, i) => i % 2 === 0);
            expect(got?.[0]).toBeCloseTo(Math.min(...ss), 6);
            expect(got?.[1]).toBeCloseTo(Math.max(...ss), 6);
          }
        },
      ),
    );
  });

  it("lays every line out as stripRange of the line's strip gives it, to the bit", () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 360, noNaN: true }),
        fc.double({ min: -80, max: 80, noNaN: true }),
        fc.double({ min: -180, max: 180, noNaN: true }),
        fc.integer({ min: 11, max: 17 }),
        fc.integer({ min: 50, max: 2000 }),
        fc.integer({ min: 50, max: 2000 }),
        fc.double({ min: 0.5, max: 64, noNaN: true }),
        (az, lat, lon, zoom, widthPt, heightPt, cellPt) => {
          const v = { lat, lon, zoom, widthPt, heightPt };
          const area = visibleArea(v);
          const cellM = cellPt * metresPerPt(lat, zoom);
          const frame = sunFrame(lat, lon, az);
          const layout = layoutCells(frame, area, cellM);
          const poly = outline(frame, area);
          const h = cellM / 2;
          for (let l = 0; l < layout.lineCount; l++) {
            const line = (layout.firstLine + l) * cellM;
            const range = stripRange(poly, line - h, line + h);
            if (range === undefined) {
              expect([layout.kMin[l], layout.kMax[l]]).toEqual([0, -1]);
              expect(layout.exitS[l]).toBeNaN();
            } else {
              expect(layout.kMin[l]).toBe(Math.floor((range[0] - h) / cellM) + 1);
              expect(layout.kMax[l]).toBe(Math.ceil((range[1] + h) / cellM) - 1);
              expect(layout.exitS[l]).toBe(range[1]);
            }
          }
        },
      ),
    );
  });

  it('cover every point of the visible area and reach at most one cell beyond it', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 360, noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (az, fx, fy) => {
          const area = visibleArea(view);
          const cellM = 2 * metresPerPt(view.lat, view.zoom);
          const layout = layoutCells(sunFrame(view.lat, view.lon, az), area, cellM);
          const p = toFrame(
            layout.frame,
            area.south + (area.north - area.south) * fy,
            area.west + (area.east - area.west) * fx,
          );
          const l = Math.round(p.v / cellM) - layout.firstLine;
          const k = Math.round(p.s / cellM);
          expect(l).toBeGreaterThanOrEqual(0);
          expect(l).toBeLessThan(layout.lineCount);
          expect(k).toBeGreaterThanOrEqual(layout.kMin[l] as number);
          expect(k).toBeLessThanOrEqual(layout.kMax[l] as number);
          // The first and last cell of a line overlap the area: their centres lie within half a cell
          // diagonal of it, measured here in the frame of the line.
          const range = stripRange(
            outline(layout.frame, area),
            (l + layout.firstLine - 0.5) * cellM,
            (l + layout.firstLine + 0.5) * cellM,
          ) as [number, number];
          expect((layout.kMin[l] as number) * cellM).toBeGreaterThan(range[0] - cellM / 2 - 1e-6);
          expect((layout.kMax[l] as number) * cellM).toBeLessThan(range[1] + cellM / 2 + 1e-6);
        },
      ),
    );
  });
});

/**
 * An analytic field around a centre: a plain at 500 m with Gaussian hills placed by distance and
 * bearing from it, on a local plane (cheap, and any field will do).
 */
function hills(lat: number, lon: number, missing?: (d: number, b: number) => boolean): HeightField {
  const mPerDeg = (Math.PI / 180) * 6_371_000;
  const list = [
    { d: 200, b: 190, rise: 100, w: 80 },
    { d: 250, b: 120, rise: 60, w: 60 },
    { d: 180, b: 260, rise: 40, w: 40 },
    { d: 220, b: 330, rise: 50, w: 50 },
    { d: 6000, b: 200, rise: 800, w: 1500 },
  ].map((k) => ({ ...k, x: k.d * Math.sin((k.b * Math.PI) / 180), y: k.d * Math.cos((k.b * Math.PI) / 180) }));
  return {
    tileSize: 512,
    tiled: false,
    load: () => Promise.resolve(),
    has: () => true,
    sampler: (zoom) => ({
      at(gx, gy) {
        const p = positionOfPixel(gx, gy, zoom);
        const x = (p.lon - lon) * mPerDeg * Math.cos((lat * Math.PI) / 180);
        const y = (p.lat - lat) * mPerDeg;
        if (missing?.(Math.hypot(x, y), ((Math.atan2(x, y) * 180) / Math.PI + 360) % 360)) return NaN;
        let h = 500;
        for (const k of list) h += k.rise * Math.exp(-((x - k.x) ** 2 + (y - k.y) ** 2) / (k.w * k.w));
        return h;
      },
    }),
  };
}

describe('the overlay of one instant (SHADE-2 to SHADE-6)', () => {
  const view = { lat: 46.6863, lon: 7.8632, zoom: 15, widthPt: 90, heightPt: 90 };

  it('SHADE-6: the cells agree with the point sunshine at their sample points', async () => {
    for (const sun of [
      { azimuthDeg: 190, upperEdgeDeg: 26 },
      { azimuthDeg: 120, upperEdgeDeg: 14 },
      { azimuthDeg: 255, upperEdgeDeg: 9 },
      { azimuthDeg: 200, upperEdgeDeg: 7.6 },
    ]) {
      const f = hills(view.lat, view.lon);
      const grid = await computeOverlayStep(f, { view, cellPt: 4, sun });
      const share = await agreementShare(f, grid, sun);
      expect(share.percent).toBeGreaterThanOrEqual(99.5);
      if (sun.upperEdgeDeg > 8) {
        expect(grid.states.some((s) => s === CELL_SUN)).toBe(true);
        expect(grid.states.some((s) => s === CELL_SHADE)).toBe(true);
      }
    }
  });

  it('SHADE-4: missing data upwind makes cells unknown between the bounds, as the point says', async () => {
    const f = hills(view.lat, view.lon, (d, b) => d > 4000 && d < 6000 && b > 300);
    const sun = { azimuthDeg: 330, upperEdgeDeg: 15 };
    const grid = await computeOverlayStep(f, { view, cellPt: 4, sun });
    expect(grid.states.some((s) => s === CELL_UNKNOWN)).toBe(true);
    expect(grid.states.some((s) => s === CELL_SHADE)).toBe(true);
    expect((await agreementShare(f, grid, sun)).percent).toBeGreaterThanOrEqual(99.5);
  });

  it('SHADE-5: at night every cell with known ground is shade, and only the z_v tiles of the area are loaded', async () => {
    const loads: number[] = [];
    const base = hills(view.lat, view.lon);
    const f: HeightField = { ...base, tiled: true, load: (zoom) => (loads.push(zoom), Promise.resolve()) };
    const grid = await computeOverlayStep(f, { view, cellPt: 2, sun: { azimuthDeg: 30, upperEdgeDeg: -3.6 } });
    expect(grid.nightOnly).toBe(true);
    expect(grid.states.every((s) => s === CELL_SHADE)).toBe(true);
    expect(new Set(loads)).toEqual(new Set([Math.min(14, 15 + 2)]));
  });

  it('skipping terrain that cannot reach the sun, and stopping once every cell is shade, changes no state', async () => {
    // The same tiles sampled with and without `maxIn`: from high sun to twilight, with a gap.
    const suns = [
      { azimuthDeg: 190, upperEdgeDeg: 26 },
      { azimuthDeg: 120, upperEdgeDeg: 6 },
      { azimuthDeg: 250, upperEdgeDeg: 1.2 },
      { azimuthDeg: 135, upperEdgeDeg: 0.3 },
      { azimuthDeg: 230, upperEdgeDeg: -0.4 },
      { azimuthDeg: 125, upperEdgeDeg: -2.5 },
    ];
    for (const missing of [undefined, (d: number, b: number) => d > 4000 && d < 6000 && b > 300]) {
      const tiled = tiledField(hills(view.lat, view.lon, missing));
      const plain: HeightField = {
        ...tiled,
        sampler: (zoom) => {
          const s = tiled.sampler(zoom);
          return { at: (x, y) => s.at(x, y) };
        },
      };
      for (const sun of missing === undefined ? suns : [{ azimuthDeg: 330, upperEdgeDeg: 15 }, ...suns]) {
        const fast = await computeOverlayStep(tiled, { view, cellPt: 4, sun });
        const full = await computeOverlayStep(plain, { view, cellPt: 4, sun });
        expect(Array.from(fast.states)).toEqual(Array.from(full.states));
      }
    }
  });

  it('SHADE-5 with a longitude counted past the world: the area still lies where H is 4810 m', async () => {
    const f = hills(view.lat, view.lon + 360);
    const night = { azimuthDeg: 30, upperEdgeDeg: -3.6 };
    const grid = await computeOverlayStep(f, { view: { ...view, lon: view.lon + 360 }, cellPt: 4, sun: night });
    expect(grid.nightOnly).toBe(true);
    expect(grid.states.every((s) => s === CELL_SHADE)).toBe(true);
  });

  it("C.3's upwind cut: no terrain beyond it reaches the sun's upper edge", () => {
    fc.assert(
      fc.property(
        fc.double({ min: -3, max: 60, noNaN: true }),
        fc.double({ min: 1, max: 9000, noNaN: true }),
        (e, rise) => {
          const tanE = Math.tan((e * Math.PI) / 180);
          const cut = upwindCutM(tanE, rise);
          for (const d of [cut + 1, cut * 1.5 + 10, cut * 3 + 100]) {
            expect((rise - CURVATURE_PER_M * d * d) / d).toBeLessThan(tanE + 1e-12);
          }
        },
      ),
    );
  });
});

/** The field's heights at pixel centres as tiles of 64 pixels, made when loaded, sampled bilinearly. */
function tiledField(f: HeightField): HeightField {
  const size = 64;
  const tiles = new Map<string, TileHeights>();
  return {
    tileSize: size,
    tiled: true,
    async load(zoom, indices) {
      // 64-pixel tiles at zoom z have the pixel grid of 512-pixel tiles at zoom z − 3.
      const exact = f.sampler(zoom - 3);
      for (const i of indices) {
        const key = `${zoom}/${i}`;
        if (tiles.has(key)) continue;
        const { x, y } = tileOfIndex(i, zoom);
        const h = new Float64Array(size * size);
        for (let r = 0; r < size; r++)
          for (let c = 0; c < size; c++) h[r * size + c] = exact.at(x * size + c, y * size + r);
        tiles.set(key, packHeights(h, size));
      }
      return Promise.resolve();
    },
    has: (zoom, i) => tiles.has(`${zoom}/${i}`),
    sampler: (zoom) => new TileGridSampler(zoom, size, (i) => tiles.get(`${zoom}/${i}`)),
  };
}
