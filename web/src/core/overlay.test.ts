import { describe, expect, it } from 'vitest';
import { CURV, latOfMercY, lonOfMercX, metresPerPt } from './geo';
import { computeProfile, GRID_STEP } from './horizon';
import { cellAt, codeAt, CODE_NO_GROUND, CODE_SHADE, CODE_SUN, CODE_UNKNOWN, frameOf, gridGeometry, lineOfCell, pointOf, setCode, viewMerc, type OverlayView } from './overlay-grid';
import { computeGridPart, nearZoom, type OverlaySun } from './overlay-sweep';
import { stateFor } from './sunshine';
import { fnTerrain } from './test-terrain';
import type { Terrain } from './terrain';

const INT = { lat: 46.6863, lon: 7.8632 };
const view = (lat: number, lon: number, width = 400, height = 850, zoom = 12): OverlayView => ({ lat, lon, zoom, width, height });
const rad = (d: number) => (d * Math.PI) / 180;
const inSector = (b: number, from: number, to: number) => b >= from && b <= to;
const STATE = ['sun', 'shade', 'unknown', 'unknown'];

/** Every cell's code with its sample point. */
async function cells(terrain: Terrain, v: OverlayView, sun: OverlaySun, cellPt = 2) {
  const g = gridGeometry(v, cellPt, sun.azimuth);
  const part = await computeGridPart(terrain, g, sun);
  const pt = new Float64Array(3);
  const out: { code: number; lat: number; lon: number; li: number; j: number }[] = [];
  for (let li = 0; li < g.nLines; li++) {
    for (let i = 0; i < g.count[li]; i++) {
      const j = g.j0[li] + i;
      pointOf(g, (g.kMin + li) * g.cs, j * g.cs, pt);
      out.push({ code: part.codes[g.offset[li] + i], lat: latOfMercY(pt[1]), lon: lonOfMercX(pt[0]), li, j });
    }
  }
  return { g, part, out };
}

function centreCode(g: ReturnType<typeof gridGeometry>, codes: Uint8Array): number {
  const i = cellAt(g, 0, 0);
  return codes[i];
}

describe('the grid (SHADE-1)', () => {
  it('covers every point of the visible area, reaching at most one cell beyond it', () => {
    for (const az of [0, 37, 90, 133.3, 215, 301]) {
      const v = view(46.5935, 7.9091);
      const g = gridGeometry(v, 2, az);
      const m = viewMerc(v);
      for (let i = 0; i <= 40; i++) {
        for (let j = 0; j <= 40; j++) {
          const mx = m.x0 + ((m.x1 - m.x0) * i) / 40;
          const my = m.y0 + ((m.y1 - m.y0) * j) / 40;
          const [u, vv] = frameOf(g, latOfMercY(my), lonOfMercX(mx));
          expect(cellAt(g, u, vv)).toBeGreaterThanOrEqual(0);
        }
      }
      // Every cell's centre lies within one cell side of the area (in pt at the centre's scale).
      const world = 512 * 2 ** v.zoom;
      const pt = new Float64Array(3);
      for (let li = 0; li < g.nLines; li++) {
        for (const i of [0, g.count[li] - 1]) {
          if (g.count[li] === 0) continue;
          pointOf(g, (g.kMin + li) * g.cs, (g.j0[li] + i) * g.cs, pt);
          const dx = Math.max(0, m.x0 - pt[0], pt[0] - m.x1) * world;
          const dy = Math.max(0, m.y0 - pt[1], pt[1] - m.y1) * world;
          expect(Math.hypot(dx, dy)).toBeLessThan(2 * 0.75);
        }
      }
    }
  });

  it('has cells of at most c pt at the centre and the map centre at a sample point', () => {
    const v = view(46.5935, 7.9091);
    const g = gridGeometry(v, 2, 215);
    expect(g.cellM).toBeCloseTo(2 * metresPerPt(v.lat, 12), 9);
    expect(g.cellM / 2).toBeCloseTo(13.1, 1); // REF-57
    const pt = new Float64Array(3);
    pointOf(g, 0, 0, pt);
    expect(latOfMercY(pt[1])).toBeCloseTo(v.lat, 10);
    expect(lonOfMercX(pt[0])).toBeCloseTo(v.lon, 10);
    expect(cellAt(g, 0, 0)).toBeGreaterThanOrEqual(0);
    // About 400 × 850 / 4 cells.
    expect(g.total).toBeGreaterThan(80_000);
    expect(g.total).toBeLessThan(95_000);
  });

  it('frames and points are inverse to each other', () => {
    const g = gridGeometry(view(60, 7.8632), 2, 123);
    const pt = new Float64Array(3);
    for (const [u, v] of [[0.001, -0.0004], [-0.002, 0.0017], [0.0235, 0.01]]) {
      pointOf(g, u, v, pt);
      const [u2, v2] = frameOf(g, latOfMercY(pt[1]), lonOfMercX(pt[0]));
      expect(u2).toBeCloseTo(u, 12);
      expect(v2).toBeCloseTo(v, 12);
    }
  });

  it('packs 2-bit codes and finds the line of a cell', () => {
    const codes = new Uint8Array(3);
    for (let i = 0; i < 10; i++) setCode(codes, i, i % 4);
    for (let i = 0; i < 10; i++) expect(codeAt(codes, i)).toBe(i % 4);
    const g = gridGeometry(view(46.6, 7.9, 100, 100), 4, 200);
    for (const idx of [0, 17, g.total - 1]) {
      const { li, j } = lineOfCell(g, idx);
      expect(g.offset[li] + j - g.j0[li]).toBe(idx);
    }
  });
});

describe('the sweep on synthetic terrain (B.6)', () => {
  it('REF-55: a flat plain is sun at 30° and shade at −10° in every cell', async () => {
    const t = fnTerrain(INT.lat, INT.lon, () => 500);
    const v = view(INT.lat, INT.lon, 120, 200);
    const sunny = await cells(t, v, { azimuth: 180, upperEdge: 30 });
    expect(sunny.out.every((c) => c.code === CODE_SUN)).toBe(true);
    const night = await cells(t, v, { azimuth: 180, upperEdge: -10 });
    expect(night.out.every((c) => c.code === CODE_SHADE)).toBe(true);
    expect(night.part.night).toBe(true);
    expect(night.part.samples).toBe(0);
  });

  it('flat ground just after sunset (above the night step) is terrain shade, swept', async () => {
    const t = fnTerrain(INT.lat, INT.lon, () => 500);
    const r = await cells(t, view(INT.lat, INT.lon, 60, 60), { azimuth: 240, upperEdge: -1 });
    expect(r.out.every((c) => c.code === CODE_SHADE)).toBe(true);
    expect(r.part.night).toBe(false);
  });

  it('REF-50: sun at 20°, unknown at 5° for the centre cell; the horizon is incomplete', async () => {
    const eye = 500;
    const t = fnTerrain(INT.lat, INT.lon, (d, b) => {
      if (d >= 20_000 && d < 25_000 && inSector(b, 80, 100)) return null;
      if (d < 5) return 498.3;
      if (d >= 5000 && d < 10_000 && inSector(b, 80, 100)) return eye + d * Math.tan(rad(2)) + d * d * CURV;
      return 498.3;
    });
    const v = view(INT.lat, INT.lon, 40, 40);
    for (const [e, want] of [[20, CODE_SUN], [5, CODE_UNKNOWN], [1.9, CODE_SHADE], [12.2, CODE_SUN], [12.0, CODE_UNKNOWN]] as const) {
      const g = gridGeometry(v, 2, 90);
      const p = await computeGridPart(t, g, { azimuth: 90, upperEdge: e });
      expect(centreCode(g, p.codes), `edge ${e}`).toBe(want);
    }
  });

  it('REF-54: a peak 100 km away shades at 1.80° and not at 2.00°', async () => {
    const t = fnTerrain(INT.lat, INT.lon, (d, b) => (d >= 100_000 && d < 100_100 && inSector(b, 80, 100) ? 501.7 + 4000 : 500));
    const v = view(INT.lat, INT.lon, 40, 40);
    for (const [e, want] of [[1.8, CODE_SHADE], [2.0, CODE_SUN]] as const) {
      const g = gridGeometry(v, 2, 90);
      const p = await computeGridPart(t, g, { azimuth: 90, upperEdge: e });
      expect(centreCode(g, p.codes), `edge ${e}`).toBe(want);
    }
  });

  it('REF-53: an east–west ridge shades the plain up to 2741 m north of its crest', async () => {
    const lat0 = 60;
    const t = fnTerrain(lat0, INT.lon, () => 0);
    const at = (lat: number) => {
      const n = (lat - lat0) * 111_194.93;
      return n >= -100 && n < 0 ? 1500 : 500;
    };
    const terrain: Terrain = { ...t, heightAtMerc: (_z, _mx, my) => at(latOfMercY(my)), heightAt: (_z, lat) => at(lat) };
    const v = view(lat0, INT.lon, 60, 850);
    const r = await cells(terrain, v, { azimuth: 180, upperEdge: 20 });
    const edge = r.g.cellM;
    let checked = 0;
    for (const c of r.out) {
      const n = (c.lat - lat0) * 111_194.93;
      if (n < edge) continue;
      if (Math.abs(n - 2741) <= edge) continue;
      checked++;
      expect(STATE[c.code], `n = ${n.toFixed(1)}`).toBe(n < 2741 ? 'shade' : 'sun');
    }
    expect(checked).toBeGreaterThan(1000);
  });

  it('a cell whose ground is missing is unknown (SHADE-4)', async () => {
    const t = fnTerrain(INT.lat, INT.lon, (d) => (d < 300 ? null : 500));
    const r = await cells(t, view(INT.lat, INT.lon, 40, 40), { azimuth: 90, upperEdge: 30 });
    expect(r.out.some((c) => c.code === CODE_NO_GROUND)).toBe(true);
    expect(r.out.some((c) => c.code === CODE_SUN)).toBe(true);
  });

  it('agrees with the point tracer on rough terrain (SHADE-6)', async () => {
    // Sine hills and a ridge: heights vary on scales of 200 m to 3 km.
    const lat0 = 46.6;
    const lon0 = 7.9;
    const h = (d: number, b: number) => {
      const x = d * Math.sin(rad(b));
      const y = d * Math.cos(rad(b));
      return 1200 + 300 * Math.sin(x / 700) * Math.cos(y / 900) + 120 * Math.sin((x + 2 * y) / 230);
    };
    const t = fnTerrain(lat0, lon0, h);
    const sun = { azimuth: 200, upperEdge: 9 };
    const r = await cells(t, view(lat0, lon0, 40, 80), sun);
    const nSun = r.out.filter((c) => c.code === CODE_SUN).length;
    let agree = 0;
    const i0 = Math.floor(sun.azimuth / GRID_STEP);
    for (const c of r.out) {
      const p = await computeProfile(t, c.lat, c.lon, { indices: [i0, (i0 + 1) % 1440] });
      if (stateFor(p, sun.azimuth, sun.upperEdge) === STATE[c.code]) agree++;
    }
    expect(r.out.length).toBeGreaterThan(300);
    expect(agree / r.out.length).toBeGreaterThanOrEqual(0.99);
    // Both states occur.
    expect([nSun, r.out.length - nSun, agree]).toEqual([nSun, r.out.length - nSun, agree]);
    expect(nSun).toBeGreaterThan(r.out.length * 0.1);
    expect(nSun).toBeLessThan(r.out.length * 0.9);
  }, 60_000);

  it('any split of the lines gives the same cells', async () => {
    const lat0 = 46.6;
    const t = fnTerrain(lat0, 7.9, (d, b) => 1000 + 400 * Math.sin((d * Math.sin(rad(b))) / 900) + 0.01 * d);
    const sun = { azimuth: 140, upperEdge: 6 };
    const g = gridGeometry(view(lat0, 7.9, 50, 60), 2, sun.azimuth);
    const whole = await computeGridPart(t, g, sun);
    const cut = Math.floor(g.nLines / 3);
    const a = await computeGridPart(t, g, sun, { l0: 0, l1: cut });
    const b = await computeGridPart(t, g, sun, { l0: cut, l1: g.nLines });
    expect([...a.codes, ...b.codes]).toEqual([...whole.codes]);
  });

  it('uses z_v = min(14, ⌊zoom⌋ + 2)', () => {
    expect(nearZoom(11)).toBe(13);
    expect(nearZoom(11.9)).toBe(13);
    expect(nearZoom(12)).toBe(14);
    expect(nearZoom(17)).toBe(14);
  });
});

describe('the tile-array fast path', () => {
  it('gives the same cells as heights through heightAtMerc', async () => {
    const { TileHeights, tilesFor } = await import('./terrain');
    const tiles = new Map<string, Float32Array>();
    const table = {
      tile: (z: number, x: number, y: number) => {
        const k = `${z}/${x}/${y}`;
        let t = tiles.get(k);
        if (!t) {
          t = new Float32Array(512 * 512);
          const n = 512 * 2 ** z;
          for (let r = 0; r < 512; r++)
            for (let c = 0; c < 512; c++) {
              const gx = ((x * 512 + c) / n) * 4e7;
              const gy = ((y * 512 + r) / n) * 4e7;
              t[r * 512 + c] = 1500 + 700 * Math.sin(gx / 1900) * Math.cos(gy / 2600) + 150 * Math.sin((gx + gy) / 430);
            }
          tiles.set(k, t);
        }
        return t;
      },
    };
    const h = new TileHeights(table);
    const base: Terrain = {
      usesTiles: true,
      tilesFor: (z, la, lo) => tilesFor(z, la, lo),
      load: async () => {},
      heightAt: (z, la, lo) => h.heightAt(z, la, lo),
      heightAtMerc: (z, mx, my, w) => h.heightAtMerc(z, mx, my, w),
    };
    const fast = { ...base, tileSize: 512, tileArray: (z: number, x: number, y: number) => table.tile(z, x, y) };
    const v = view(46.6, 7.9, 60, 80);
    const seen = new Set<number>();
    for (const sun of [{ azimuth: 215, upperEdge: 25 }, { azimuth: 120, upperEdge: 4 }, { azimuth: 200, upperEdge: 14 }]) {
      const g = gridGeometry(v, 2, sun.azimuth);
      const a = await computeGridPart(base, g, sun);
      const b = await computeGridPart(fast, g, sun);
      expect([...b.codes]).toEqual([...a.codes]);
      for (const c of a.codes) seen.add(c);
    }
    expect(seen.has(CODE_SUN) && seen.has(CODE_SHADE)).toBe(true);
  }, 60_000);
});
