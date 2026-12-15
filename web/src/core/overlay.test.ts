import assert from 'node:assert/strict';
import { test } from 'node:test';
import { metresPerPt, project } from './earth.ts';
import { computeHorizon, HORIZON_AZIMUTHS } from './horizon.ts';
import {
  CELL_NIGHT,
  CELL_SHADE,
  CELL_SUN,
  CELL_UNKNOWN,
  cellPoint,
  computeOverlayStep,
  hatchAt,
  type OverlayGrid,
  overlayGrid,
  overlaySun,
  RESOLUTIONS,
} from './overlay.ts';
import { sunPosition } from './sun.ts';
import { pointState, type StatedSun } from './sunshine.ts';
import { type Terrain, TileNotEnsuredError } from './terrain.ts';
import type { LatLon, TileKey } from './types.ts';

const INTERLAKEN = { lat: 46.6863, lon: 7.8632 };
const sun = (azimuth: number, edge: number): StatedSun => ({ azimuth, elevation: edge, upperEdge: edge });
const id = (k: TileKey): string => `${k.z}/${k.x}/${k.y}`;

/**
 * Terrain given by a function of metres east and north of an anchor (on its Mercator plane, which is
 * close enough over the tests' few kilometres); NaN is missing data. `strict` throws for a tile that
 * was not ensured, as the app's terrain does.
 */
class PlaneTerrain implements Terrain {
  readonly tilesRead = new Set<string>();
  readonly ensured = new Set<string>();
  reads = 0;
  readonly #x0: number;
  readonly #y0: number;
  readonly #mPerUnit: number;
  readonly height: (east: number, north: number) => number;
  readonly strict: boolean;
  constructor(anchor: LatLon, height: (east: number, north: number) => number, strict = false) {
    this.height = height;
    this.strict = strict;
    const w = project(anchor, 0);
    this.#x0 = w.x / 512;
    this.#y0 = w.y / 512;
    this.#mPerUnit = 2 * Math.PI * 6_371_000 * Math.cos((anchor.lat * Math.PI) / 180);
  }
  async ensure(keys: readonly TileKey[]): Promise<void> {
    for (const k of keys) {
      this.ensured.add(id(k));
      this.tilesRead.add(id(k));
    }
  }
  heightAt(z: number, px: number, py: number): number {
    this.reads++;
    if (this.strict) {
      const k = { z, x: Math.floor(px) >> 9, y: Math.floor(py) >> 9 };
      if (!this.ensured.has(id(k))) throw new TileNotEnsuredError(k);
    }
    const n = 512 * 2 ** z;
    const east = ((px + 0.5) / n - this.#x0) * this.#mPerUnit;
    const north = -((py + 0.5) / n - this.#y0) * this.#mPerUnit;
    return this.height(east, north);
  }
}

const view = (centre: LatLon, zoom: number, widthPt = 400, heightPt = 850) => ({ centre, zoom, widthPt, heightPt });

test('OVL-3: the grid covers the view with at most the cells its edge cuts, on a lattice fixed to the world', () => {
  const g = overlayGrid(view(INTERLAKEN, 12), 2);
  const c = project(INTERLAKEN, 12);
  assert.ok(g.c0 * 2 <= c.x - 200 && (g.c0 + g.cols) * 2 >= c.x + 200);
  assert.ok(g.r0 * 2 <= c.y - 425 && (g.r0 + g.rows) * 2 >= c.y + 425);
  assert.ok(g.cols <= 201 && g.rows <= 426);
  assert.deepEqual(g.centre, INTERLAKEN);
  // A view moved by a few pt: the same lattice, shifted by whole cells (OVL-8).
  const moved = overlayGrid(view({ lat: INTERLAKEN.lat + 0.0003, lon: INTERLAKEN.lon + 0.0011 }, 12), 2);
  const a = cellPoint(g, 10, 10);
  const b = cellPoint(moved, 10 + g.c0 - moved.c0, 10 + g.r0 - moved.r0);
  assert.ok(Math.abs(a.lat - b.lat) < 1e-12 && Math.abs(a.lon - b.lon) < 1e-12);
  assert.deepEqual(RESOLUTIONS.Normal, { cellPt: 2, stepMin: 5 });
});

test('OVL-3: a cell is decided at its centre, and the sun is that of the view centre', () => {
  const g = overlayGrid(view(INTERLAKEN, 14, 40, 40), 4);
  const p = cellPoint(g, 0, 0);
  const w = project(p, 14);
  assert.ok(Math.abs(w.x - (g.c0 + 0.5) * 4) < 1e-6 && Math.abs(w.y - (g.r0 + 0.5) * 4) < 1e-6);
  const t = Date.parse('2025-12-21T11:00:00Z');
  assert.deepEqual(overlaySun(g, t), sunPosition(t, INTERLAKEN));
});

test('LOOK-3: the hatching is diagonal, 2 pt of every 8 pt across, and continuous across cells', () => {
  let stripes = 0;
  for (let i = 0; i < 800; i++) if (hatchAt(i / 10, 0)) stripes++;
  // Along x the period is 8·√2 pt, of which 2·√2 are stripe.
  assert.ok(Math.abs(stripes / 800 - 0.25) < 0.01);
  assert.equal(hatchAt(1, 0), hatchAt(0, 1), 'constant along the diagonal x + y');
  assert.notEqual(hatchAt(0.5, 0.5), hatchAt(3, 3));
  assert.equal(hatchAt(-1, 0), hatchAt(0, -1));
});

test('SKY-4: at night every cell is night and no tile is read', async () => {
  const terrain = new PlaneTerrain(INTERLAKEN, () => Number.NaN);
  const g = overlayGrid(view(INTERLAKEN, 12), 2);
  const cells = await computeOverlayStep(terrain, g, Date.parse('2025-12-21T01:00:00Z'));
  assert.equal(cells.length, g.cols * g.rows);
  assert.ok(cells.every((c) => c === CELL_NIGHT));
  assert.equal(terrain.tilesRead.size, 0);
  assert.equal(terrain.reads, 0);
  const edge = await computeOverlayStep(terrain, g, 0, { sun: sun(180, 0) });
  assert.ok(
    edge.every((c) => c === CELL_NIGHT),
    'an upper edge at 0° is night',
  );
});

test('LIGHT-1: a plain is in sun by day; cells without ground are unknown', async () => {
  const plain = new PlaneTerrain(INTERLAKEN, () => 500);
  const g = overlayGrid(view(INTERLAKEN, 13, 100, 100), 4);
  const cells = await computeOverlayStep(plain, g, 0, { sun: sun(135, 3) });
  assert.ok(cells.every((c) => c === CELL_SUN));
  const half = new PlaneTerrain(INTERLAKEN, (east) => (east < 0 ? Number.NaN : 500));
  const mixed = await computeOverlayStep(half, g, 0, { sun: sun(90, 30) });
  for (let r = 0; r < g.rows; r++)
    for (let c = 0; c < g.cols; c++) {
      const east = cellPoint(g, c, r).lon > INTERLAKEN.lon;
      assert.equal(mixed[r * g.cols + c], east ? CELL_SUN : CELL_UNKNOWN, `cell ${c}, ${r}`);
    }
});

test('OVL-3: a ridge casts its shadow as far as the sun reaches (the situation of ref-53)', async () => {
  const centre = { lat: 60, lon: 7.8632 };
  // A plain at 500 m with a ridge at 1500 m from 100 m south of the centre's parallel up to it.
  const terrain = new PlaneTerrain(centre, (_e, n) => (n >= -100 && n < 0 ? 1500 : 500));
  const g = overlayGrid(view(centre, 12), 2);
  const cells = await computeOverlayStep(terrain, g, 0, { sun: sun(180, 20) });
  const cellM = 2 * metresPerPt(60, 12);
  let checked = 0;
  for (let r = 0; r < g.rows; r++)
    for (let c = 0; c < g.cols; c++) {
      const n = (cellPoint(g, c, r).lat - 60) * 111_194.93;
      // The edge seen from the ground at 500 m: atan((1000 − C·x²) / x) = 20° at x = 2746 m.
      if (n < cellM || Math.abs(n - 2746) < cellM) continue;
      assert.equal(cells[r * g.cols + c], n < 2746 ? CELL_SHADE : CELL_SUN, `north ${n.toFixed(1)} m`);
      checked++;
    }
  assert.ok(checked > 30_000);
});

test('TERR-5: a gap towards the sun is unknown between the bounds and sun above them (the situation of ref-50)', async () => {
  // Terrain at 2° from 5 to 10 km east, and no data from 20 to 25 km east.
  const C = 0.87 / (2 * 6_371_000);
  const terrain = new PlaneTerrain(INTERLAKEN, (e, n) => {
    if (Math.abs(n) < 3000 && e >= 20_000 && e < 25_000) return Number.NaN;
    if (Math.abs(n) < 3000 && e >= 5000 && e < 10_000) return 498.3 + e * Math.tan((2 * Math.PI) / 180) + C * e * e;
    return 498.3;
  });
  const g = overlayGrid(view(INTERLAKEN, 14, 40, 40), 2);
  const states = async (edge: number) => [...new Set(await computeOverlayStep(terrain, g, 0, { sun: sun(90, edge) }))];
  assert.deepEqual(await states(1.9), [CELL_SHADE]);
  assert.deepEqual(await states(5), [CELL_UNKNOWN]);
  assert.deepEqual(await states(20), [CELL_SUN]);
});

test('OVL-4: the cells agree with the sunshine of their sample points on hilly terrain', async () => {
  const centre = { lat: 46.6, lon: 7.9 };
  const hills = (e: number, n: number): number =>
    1200 + 500 * Math.sin(e / 900) * Math.cos(n / 1300) + 300 * Math.sin((e + 2 * n) / 400) + 40 * Math.cos(e / 37);
  const terrain = new PlaneTerrain(centre, hills);
  const g: OverlayGrid = overlayGrid(view(centre, 13, 160, 200), 4);
  const s = sun(213, 14);
  const cells = await computeOverlayStep(terrain, g, 0, { sun: s });
  const step = 360 / HORIZON_AZIMUTHS;
  const i = Math.floor(s.azimuth / step);
  let agree = 0;
  for (let r = 0; r < g.rows; r++)
    for (let c = 0; c < g.cols; c++) {
      const p = cellPoint(g, c, r);
      const h = await computeHorizon(terrain, p, { azimuthIndices: [i, i + 1] });
      const point = pointState(0, p, h, s);
      const cell = ['sun', 'shade', 'unknown', 'night'][cells[r * g.cols + c] as number];
      if (cell === point) agree++;
    }
  const share = agree / cells.length;
  assert.ok(share >= 0.99, `${(share * 100).toFixed(2)} % agree`);
  assert.ok(new Set(cells).size === 2, 'sun and shade both occur');
});

test('the tiles are asked for before they are read; one met unasked is asked for and the cells go on', async () => {
  const terrain = new PlaneTerrain(INTERLAKEN, (e, n) => 800 + 200 * Math.sin(e / 500) * Math.cos(n / 700), true);
  const g = overlayGrid(view(INTERLAKEN, 12, 300, 300), 2);
  const loose = new PlaneTerrain(INTERLAKEN, terrain.height);
  const t = Date.parse('2025-12-21T13:00:00Z');
  const a = await computeOverlayStep(terrain, g, t);
  const b = await computeOverlayStep(loose, g, t);
  assert.deepEqual(a, b);
  assert.ok(terrain.ensured.size > 0);
  assert.ok(
    [...terrain.ensured].every((k) => /^1[0-4]\//.test(k)),
    'DEM zooms 10 to 14 only',
  );
});

test('an aborted overlay rejects with the reason', async () => {
  const terrain = new PlaneTerrain(INTERLAKEN, () => 500);
  const g = overlayGrid(view(INTERLAKEN, 12), 2);
  const controller = new AbortController();
  controller.abort(new Error('newer cause'));
  await assert.rejects(
    computeOverlayStep(terrain, g, 0, { sun: sun(180, 20), signal: controller.signal }),
    /newer cause/,
  );
});
