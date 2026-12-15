import assert from 'node:assert/strict';
import { test } from 'node:test';
import { project, unproject } from '../../core/earth.ts';
import { CELL_NIGHT, CELL_SHADE, CELL_SUN, CELL_UNKNOWN, hatchAt, type OverlayGrid } from '../../core/overlay.ts';
import { RGB } from '../look/tokens.ts';
import { overlayPixels, placement } from './overlay-paint.ts';

const grid: OverlayGrid = { zoom: 14, cellPt: 4, c0: 1000, r0: 2000, cols: 4, rows: 2 };
const cells = Uint8Array.of(
  CELL_SUN,
  CELL_SHADE,
  CELL_NIGHT,
  CELL_UNKNOWN,
  CELL_UNKNOWN,
  CELL_UNKNOWN,
  CELL_SUN,
  CELL_SHADE,
);

const rgbaAt = (p: { width: number; data: Uint8ClampedArray }, x: number, y: number): number[] => {
  const i = (y * p.width + x) * 4;
  return [...p.data.subarray(i, i + 4)];
};

test('the bitmap has one pixel per device pixel of the grid', () => {
  assert.deepEqual([overlayPixels({ grid, cells }, 1).width, overlayPixels({ grid, cells }, 1).height], [16, 8]);
  const p = overlayPixels({ grid, cells }, 2);
  assert.deepEqual([p.width, p.height], [32, 16]);
});

test('shade and night are Shade at full strength, sun is clear, with crisp cell edges', () => {
  const p = overlayPixels({ grid, cells }, 2);
  const shade = [...RGB.shade, 255];
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) assert.deepEqual(rgbaAt(p, x, y), [0, 0, 0, 0], 'sun');
    for (let x = 8; x < 16; x++) assert.deepEqual(rgbaAt(p, x, y), shade, 'shade');
    for (let x = 16; x < 24; x++) assert.deepEqual(rgbaAt(p, x, y), shade, 'night');
  }
});

test('unknown is Hatch stripes on Fog, fixed to the world', () => {
  const p = overlayPixels({ grid, cells }, 2);
  let stripes = 0;
  let ground = 0;
  for (let y = 8; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const wx = grid.c0 * 4 + (x + 0.5) / 2;
      const wy = grid.r0 * 4 + (y + 0.5) / 2;
      const want = hatchAt(wx, wy) ? RGB.hatch : RGB.fog;
      assert.deepEqual(rgbaAt(p, x, y), [...want, 255]);
      if (hatchAt(wx, wy)) stripes++;
      else ground++;
    }
  }
  assert.ok(stripes > 0 && ground > 0);
});

test('the grid is placed where the camera shows it, and scaled with the zoom', () => {
  const nw = unproject({ x: grid.c0 * 4, y: grid.r0 * 4 }, 14);
  const at = placement(grid, { centre: nw, zoom: 14 }, { widthPt: 400, heightPt: 850 }, project);
  assert.ok(Math.abs(at.x - 200) < 1e-6 && Math.abs(at.y - 425) < 1e-6);
  assert.equal(at.scale, 1);
  const half = placement(grid, { centre: nw, zoom: 13 }, { widthPt: 400, heightPt: 850 }, project);
  assert.equal(half.scale, 0.5);
  assert.ok(Math.abs(half.x - 200) < 1e-6 && Math.abs(half.y - 425) < 1e-6);
});

test('across the 180th meridian the nearest copy of the grid is placed', () => {
  const east: OverlayGrid = { zoom: 11, cellPt: 4, c0: 2 ** 20 / 4 - 10, r0: 1000, cols: 10, rows: 10 };
  const at = placement(
    east,
    { centre: { lat: unproject({ x: 0, y: 4000 }, 11).lat, lon: -179.99 }, zoom: 11 },
    { widthPt: 400, heightPt: 400 },
    project,
  );
  assert.ok(Math.abs(at.x) < 400, `x ${at.x}`);
});
