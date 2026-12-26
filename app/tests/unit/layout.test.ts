import { expect, test, vi } from 'vitest';

vi.stubGlobal('innerWidth', 390);
vi.stubGlobal('innerHeight', 844);
const { layoutOf } = await import('../../src/ui/layout');

/** DESIGN.md, Layout & Spacing */
test.each([
  [390, 844, 346.04],
  [844, 390, 112],
  [1280, 800, 320],
  [820, 1180, 483.8],
  [390, 420, 112],
])('VIEW-7: the crosshair in a window of %i × %i', (width, height, top) => {
  expect(layoutOf(width, height).crosshairTop).toBeCloseTo(top, 6);
});
