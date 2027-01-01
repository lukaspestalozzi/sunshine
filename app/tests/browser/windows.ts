import type { Locator } from '@playwright/test';
import type { MapPage } from './map-page.ts';

export const boxOf = async (locator: Locator) => {
  const box = await locator.boundingBox();
  if (!box) throw new Error(`Not on the screen: ${locator}`);
  return { ...box, right: box.x + box.width, bottom: box.y + box.height };
};
export type Box = Awaited<ReturnType<typeof boxOf>>;
/** Firefox rounds the edges of two boxes that touch to within a hair of each other. */
const HAIR = 0.01;
export const overlap = (a: Box, b: Box) =>
  a.x < b.right - HAIR && b.x < a.right - HAIR && a.y < b.bottom - HAIR && b.y < a.bottom - HAIR;

/** What a phone covers of the window: at the top, at both sides and at the bottom. */
type Covered = readonly [top: number, side: number, bottom: number];

/** Windows with the edges that a phone covers: at the top, at both sides and at the bottom. */
export const WINDOWS: readonly {
  readonly width: number;
  readonly height: number;
  readonly covered: Covered;
  readonly percents: readonly number[];
}[] = [
  { width: 390, height: 844, covered: [0, 0, 0], percents: [100, 200] },
  { width: 844, height: 390, covered: [0, 0, 0], percents: [100, 200] },
  { width: 1280, height: 800, covered: [0, 0, 0], percents: [100, 200] },
  { width: 840, height: 900, covered: [0, 0, 0], percents: [100, 200] },
  { width: 390, height: 480, covered: [0, 0, 0], percents: [100, 200] },
  // The location button stands at the height of the label.
  { width: 375, height: 560, covered: [0, 0, 0], percents: [100] },
  { width: 640, height: 360, covered: [0, 0, 0], percents: [100, 200] },
  { width: 640, height: 320, covered: [0, 0, 0], percents: [100, 200] },
  { width: 1024, height: 500, covered: [0, 0, 0], percents: [200] },
  { width: 360, height: 720, covered: [24, 0, 0], percents: [200] },
  { width: 360, height: 800, covered: [24, 0, 0], percents: [160, 200] },
  // An iPhone 17 and an iPhone SE with some of Apple's sizes of text, up to the largest one.
  { width: 402, height: 874, covered: [62, 0, 34], percents: [100, 160, 194, 235, 312] },
  { width: 874, height: 402, covered: [0, 62, 21], percents: [100, 235, 312] },
  { width: 375, height: 667, covered: [20, 0, 0], percents: [100, 194, 312] },
];

/** Gives the open page the covered edges, a size of the text, and the longest text at the crosshair. */
export async function dress(sunshine: MapPage, [top, side, bottom]: Covered, percent: number): Promise<void> {
  await sunshine.page.evaluate((style) => {
    for (const [name, value] of Object.entries(style)) document.documentElement.style.setProperty(name, value);
    const slope = document.querySelector('.slope')?.lastChild;
    if (slope) slope.nodeValue = 'unknown';
  }, {
    'font-size': `${percent}%`,
    '--inset-top': `${top}px`,
    '--inset-right': `${side}px`,
    '--inset-bottom': `${bottom}px`,
    '--inset-left': `${side}px`,
  });
}
