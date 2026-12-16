import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Colour } from './params.ts';
import {
  differ,
  hatchingDifference,
  hex,
  mixDistance,
  type Pixmap,
  pixelAt,
  pixelOfPoint,
  pointOfPixel,
} from './pixels.ts';

const HATCH: Colour = { r: 0x66, g: 0x71, b: 0x7d };
const FOG: Colour = { r: 0xe1, g: 0xe6, b: 0xeb };

function pixmap(width: number, height: number, colourOf: (i: number, j: number) => Colour, scale = 1): Pixmap {
  const rgba = new Uint8Array(width * height * 4);
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const c = colourOf(i, j);
      rgba.set([c.r, c.g, c.b, 255], (j * width + i) * 4);
    }
  }
  return { width, height, rgba, box: { x: 10, y: 20, width: width / scale, height: height / scale }, scale };
}

const mix = (t: number): Colour => ({
  r: Math.round(FOG.r + t * (HATCH.r - FOG.r)),
  g: Math.round(FOG.g + t * (HATCH.g - FOG.g)),
  b: Math.round(FOG.b + t * (HATCH.b - FOG.b)),
});
const all = (): boolean => true;

test('a point of the window has its pixel, also at 2 pixels per pt', () => {
  const map = pixmap(4, 4, () => FOG, 2);
  assert.deepEqual(pixelOfPoint(map, 10, 20), { i: 0, j: 0 });
  assert.deepEqual(pixelOfPoint(map, 11.6, 21.2), { i: 3, j: 2 });
  assert.equal(pixelOfPoint(map, 12, 20), null);
  assert.deepEqual(pointOfPixel(map, 1, 3), { x: 10.75, y: 21.75 });
  assert.equal(hex(pixelAt(map, 1, 1)), '#E1E6EB');
});

test('pixmaps differ only by more than the tolerance', () => {
  const a = pixmap(2, 2, () => FOG);
  const b = pixmap(2, 2, (i) => (i === 1 ? { ...FOG, r: FOG.r - 8 } : FOG));
  const c = pixmap(2, 2, (i) => (i === 1 ? { ...FOG, r: FOG.r - 9 } : FOG));
  assert.equal(differ(a, b, 8), false);
  assert.equal(differ(a, c, 8), true);
});

test('a mix of the two colours is at its distance', () => {
  assert.ok(mixDistance(mix(0.37), HATCH, FOG) <= 1);
  assert.equal(mixDistance(HATCH, HATCH, FOG), 0);
  assert.ok(mixDistance({ r: 0x3a, g: 0x64, b: 0x96 }, HATCH, FOG) > 8);
});

test('diagonal stripes of 2 in every 8 pass, in both directions and smoothed', () => {
  assert.equal(
    hatchingDifference(
      pixmap(16, 16, (i, j) => ((i + j) % 8 < 2 ? HATCH : FOG)),
      all,
      HATCH,
      FOG,
      0,
    ),
    null,
  );
  assert.equal(
    hatchingDifference(
      pixmap(16, 16, (i, j) => ((i - j + 64) % 8 < 2 ? HATCH : FOG)),
      all,
      HATCH,
      FOG,
      null,
    ),
    null,
  );
  const smooth = pixmap(16, 16, (i, j) => {
    const k = (i + j) % 8;
    return k < 2 ? HATCH : k === 2 || k === 7 ? mix(0.6) : FOG;
  });
  assert.equal(hatchingDifference(smooth, all, HATCH, FOG, null), null);
  assert.match(hatchingDifference(smooth, all, HATCH, FOG, 0) ?? '', /not #66717D/);
});

test('level, upright, plain or noisy pixels fail, and so do foreign colours', () => {
  const level = pixmap(16, 16, (_i, j) => (j % 8 < 2 ? HATCH : FOG));
  const upright = pixmap(16, 16, (i) => (i % 8 < 2 ? HATCH : FOG));
  assert.match(hatchingDifference(level, all, HATCH, FOG, null) ?? '', /not diagonal/);
  assert.match(hatchingDifference(upright, all, HATCH, FOG, null) ?? '', /not diagonal/);
  assert.match(
    hatchingDifference(
      pixmap(16, 16, () => FOG),
      all,
      HATCH,
      FOG,
      null,
    ) ?? '',
    /no stripe/,
  );
  assert.match(
    hatchingDifference(
      pixmap(16, 16, () => HATCH),
      all,
      HATCH,
      FOG,
      null,
    ) ?? '',
    /no gap/,
  );
  let seed = 7;
  const noise = pixmap(16, 16, () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed % 2 === 0 ? HATCH : FOG;
  });
  assert.match(hatchingDifference(noise, all, HATCH, FOG, null) ?? '', /not diagonal/);
  const shade = pixmap(16, 16, (i, j) => ((i + j) % 8 < 2 ? { r: 0x3a, g: 0x64, b: 0x96 } : FOG));
  assert.match(hatchingDifference(shade, all, HATCH, FOG, null) ?? '', /no mix/);
});

test('pixels that are not counted are left out', () => {
  const map = pixmap(16, 16, (i, j) => (i < 4 ? { r: 0, g: 0, b: 0 } : (i + j) % 8 < 2 ? HATCH : FOG));
  assert.equal(
    hatchingDifference(map, (i) => i >= 4, HATCH, FOG, null),
    null,
  );
  assert.match(hatchingDifference(map, () => false, HATCH, FOG, null) ?? '', /no pixel/);
});
