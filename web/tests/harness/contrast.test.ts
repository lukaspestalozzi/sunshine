import assert from 'node:assert/strict';
import { test } from 'node:test';
import { colours, contrastRatio, innerClip } from './contrast.ts';
import type { Colour } from './params.ts';
import { hex, type Pixmap } from './pixels.ts';

const INK: Colour = { r: 0x14, g: 0x20, b: 0x2b };
const PAPER: Colour = { r: 255, g: 255, b: 255 };

function pixmap(pixels: readonly Colour[]): Pixmap {
  const rgba = new Uint8Array(pixels.length * 4);
  pixels.forEach((c, k) => {
    rgba.set([c.r, c.g, c.b, 255], k * 4);
  });
  return { width: pixels.length, height: 1, rgba };
}
const times = (n: number, c: Colour): Colour[] => Array.from({ length: n }, () => c);
const blend = (t: number, a: Colour, b: Colour): Colour => ({
  r: Math.round(b.r + t * (a.r - b.r)),
  g: Math.round(b.g + t * (a.g - b.g)),
  b: Math.round(b.b + t * (a.b - b.b)),
});

test('the background is the most common colour', () => {
  const { background } = colours(pixmap([...times(10, PAPER), ...times(4, INK)]));
  assert.equal(hex(background), '#FFFFFF');
});

test('the foreground is read through the antialiased blends', () => {
  const text = [
    ...times(40, PAPER),
    ...times(3, blend(0.97, INK, PAPER)),
    blend(0.5, INK, PAPER),
    blend(0.2, INK, PAPER),
  ];
  const { foreground } = colours(pixmap(text));
  assert.ok(foreground);
  // The farthest blend in each channel: 0.97 of the way from Paper to Ink.
  assert.equal(hex(foreground), hex(blend(0.97, INK, PAPER)));
});

test('an edge in another colour is left out', () => {
  const red: Colour = { r: 0xd4, g: 0x2a, b: 0x20 };
  const pixels = [...times(40, PAPER), ...times(5, INK), ...times(2, red)];
  const { foreground } = colours(pixmap(pixels));
  assert.equal(hex(foreground!), '#14202B');
});

test('pixels within 8 of the background give no foreground', () => {
  const { foreground } = colours(pixmap([...times(10, PAPER), { r: 247, g: 250, b: 255 }]));
  assert.equal(foreground, null);
});

test('the seed is the most common colour among the farthest, and blends reach 8 beyond it', () => {
  const far = { r: 0x10, g: 0x1c, b: 0x27 };
  const pixels = [...times(30, PAPER), ...times(4, INK), far];
  // `far` is 4 beyond the seed Ink in each channel, so it is a blend and sets the foreground.
  assert.equal(hex(colours(pixmap(pixels)).foreground!), '#101C27');
});

test('the contrast ratio is that of WCAG 2', () => {
  assert.equal(contrastRatio(PAPER, { r: 0, g: 0, b: 0 }), 21);
  assert.equal(contrastRatio(PAPER, PAPER), 1);
  assert.equal(Math.round(contrastRatio(INK, PAPER) * 100) / 100, 16.52);
  assert.ok(contrastRatio({ r: 0x4a, g: 0x58, b: 0x66 }, PAPER) >= 7);
});

test('the clip of an element keeps its whole pt', () => {
  assert.deepEqual(innerClip({ x: 10.4, y: 2, width: 20.2, height: 10.9 }), { x: 11, y: 2, width: 19, height: 10 });
  assert.deepEqual(innerClip({ x: 10.4, y: 2, width: 0.3, height: 10 }), { x: 10.4, y: 2, width: 0.3, height: 10 });
});
