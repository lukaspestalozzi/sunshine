// Shared parts of the step definitions: comparisons, the exposed drawn states of UI-54, the camera,
// pixels of screenshots, and the touch screen. Part of the step definitions (trust-critical, PROJ-3).

import type { Page } from '@playwright/test';
import { decodePng, pixel } from './images';
import { touchBox, type Box } from './dom';
import { StepError, type World } from './world';
import { dateOf, instantOn, show } from './time';

export const EPS = 1e-9;

export function fail(message: string): never {
  throw new StepError(message);
}

export function check(ok: boolean, message: string): void {
  if (!ok) fail(message);
}

/** `within x`: the difference is at most x (DOM-35). */
export function near(actual: number, expected: number, tol: number): boolean {
  return Number.isFinite(actual) && Math.abs(actual - expected) <= tol + EPS;
}

export function notStep(text: string): never {
  throw new StepError(`not a web step: ${text} (STEPS.md gives it a meaning for the apps only)`);
}

// ---- drawn states (UI-54) -------------------------------------------------------------------

export type StripStep = [number, string];

/** The strip's exposed steps of the selected day: [epoch ms, state] in order (SEAMS.md). */
export async function stripSteps(world: World): Promise<StripStep[]> {
  const e = await world.element('time-tape-strip');
  if (!e.found) fail('no element "time-tape-strip" is present');
  const raw = e.attrs['data-steps'];
  if (raw === undefined) fail('"time-tape-strip" exposes no data-steps (UI-54, SEAMS.md)');
  let steps: unknown;
  try {
    steps = JSON.parse(raw);
  } catch {
    fail(`"time-tape-strip" data-steps is not JSON: ${raw.slice(0, 200)}`);
  }
  if (!Array.isArray(steps)) fail('"time-tape-strip" data-steps is not a list');
  return steps.map((s: any) => {
    const step = Array.isArray(s) ? [s[0], s[1]] : s && typeof s === 'object' ? [s.t, s.state] : [];
    if (typeof step[0] !== 'number' || typeof step[1] !== 'string') {
      fail(`"time-tape-strip" data-steps holds ${JSON.stringify(s)}, not [epoch ms, state] or { t, state }`);
    }
    return step as StripStep;
  });
}

/** The selected date (DOM-16), read as the date of the strip's first step, the day's start. */
export async function selectedDate(world: World): Promise<string> {
  const steps = await stripSteps(world);
  if (!steps.length) fail('the strip exposes no steps, so the selected day is not known');
  return dateOf(steps[0][0], world.launchZone);
}

/** A step time (`HH:mm[:ss][ offset]`) as an instant of the selected day. */
export async function dayInstant(world: World, time: string): Promise<number> {
  return instantOn(await selectedDate(world), time, world.launchZone);
}

export function describeInstant(world: World, t: number): string {
  return show(t, world.launchZone);
}

// ---- the camera ------------------------------------------------------------------------------

export interface Camera {
  lat: number;
  lon: number;
  zoom: number;
  bearing: number;
  pitch: number;
}

export async function camera(world: World): Promise<Camera> {
  const c = await world.hooks((t) => t.camera());
  for (const k of ['lat', 'lon', 'zoom', 'bearing', 'pitch'] as const) {
    if (typeof (c as any)?.[k] !== 'number') fail(`__sunshineTest.camera() gives no number "${k}" (SEAMS.md)`);
  }
  return c as Camera;
}

/** The map element's box: the whole map, whose centre is the camera's centre (UI-10). */
export async function mapBox(world: World): Promise<Box> {
  const e = await world.element('map');
  if (!e.found || !e.box) fail('no element "map" is present');
  return e.box;
}

const R = 6371000;

/** Web Mercator (DOM-5, DOM-6): world pixel coordinates in pt at a map zoom. */
function project(lat: number, lon: number, zoom: number): [number, number] {
  const W = 512 * 2 ** zoom;
  const phi = (lat * Math.PI) / 180;
  return [((lon + 180) / 360) * W, ((1 - Math.log(Math.tan(phi) + 1 / Math.cos(phi)) / Math.PI) / 2) * W];
}
function unproject(x: number, y: number, zoom: number): [number, number] {
  const W = 512 * 2 ** zoom;
  const lon = (x / W) * 360 - 180;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / W))) * 180) / Math.PI;
  return [lat, lon];
}

/** The geographic position drawn at a point of the window, for a north-up, flat camera. */
export async function positionAt(world: World, x: number, y: number): Promise<[number, number]> {
  const c = await camera(world);
  const m = await mapBox(world);
  const [cx, cy] = project(c.lat, c.lon, c.zoom);
  const dx = x - (m.x + m.width / 2);
  const dy = y - (m.y + m.height / 2);
  const b = (-c.bearing * Math.PI) / 180;
  const rx = dx * Math.cos(b) - dy * Math.sin(b);
  const ry = dx * Math.sin(b) + dy * Math.cos(b);
  return unproject(cx + rx, cy + ry, c.zoom);
}

/** Metres on the ground per pt at a latitude and map zoom (DOM-5). */
export function metresPerPt(lat: number, zoom: number): number {
  return (2 * Math.PI * R * Math.cos((lat * Math.PI) / 180)) / (512 * 2 ** zoom);
}

export function angleDiff(a: number, b: number): number {
  const d = Math.abs((((a - b) % 360) + 360) % 360);
  return Math.min(d, 360 - d);
}

// ---- pixels ----------------------------------------------------------------------------------

export function parseColour(text: string): [number, number, number] {
  const m = /^#([0-9A-Fa-f]{2})([0-9A-Fa-f]{2})([0-9A-Fa-f]{2})$/.exec(text);
  if (!m) fail(`a colour is written #RRGGBB, not "${text}"`);
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
}

export function hex(c: [number, number, number]): string {
  return '#' + c.map((v) => v.toString(16).padStart(2, '0').toUpperCase()).join('');
}

/** A screenshot of a region of the window, in device pixels. */
export async function capture(page: Page, x: number, y: number, w: number, h: number, dpr: number) {
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const png = await page.screenshot({
    clip: { x: x0, y: y0, width: Math.ceil(x + w) - x0, height: Math.ceil(y + h) - y0 },
    scale: 'device',
    animations: 'allow',
    caret: 'initial',
  });
  const bmp = decodePng(png);
  return {
    /** The device pixel that holds the point (px, py) pt of the window. */
    at(px: number, py: number): [number, number, number] {
      const ix = Math.min(bmp.width - 1, Math.max(0, Math.floor(px * dpr) - x0 * dpr));
      const iy = Math.min(bmp.height - 1, Math.max(0, Math.floor(py * dpr) - y0 * dpr));
      return pixel(bmp, ix, iy);
    },
    bmp,
    x0,
    y0,
  };
}

// ---- input -----------------------------------------------------------------------------------

/** The centre of the element's touch box (UI-45), or of its box when no point reaches it. */
export async function tapPoint(world: World, id: string): Promise<[number, number]> {
  const page = world.requirePage();
  await page
    .locator(`[data-testid="${id}"]`)
    .first()
    .evaluate((el) => el.scrollIntoView({ block: 'nearest', inline: 'nearest' }))
    .catch(() => {});
  const e = await world.element(id);
  if (!e.found || !e.box) fail(`no element "${id}" is present to tap`);
  const tb = await page.evaluate(touchBox, { id, margin: 30 });
  const b = tb ?? e.box;
  return [b.x + b.width / 2, b.y + b.height / 2];
}

export async function click(world: World, x: number, y: number): Promise<void> {
  const page = world.requirePage();
  await page.mouse.click(x, y);
  await world.afterInput();
}

export interface TouchPoint {
  x: number;
  y: number;
  id: number;
}

export async function touch(world: World, type: 'touchStart' | 'touchMove' | 'touchEnd', points: TouchPoint[]): Promise<void> {
  if (!world.cdp) fail('the app is not running');
  await world.cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: points.map((p) => ({ x: p.x, y: p.y, id: p.id, radiusX: 1, radiusY: 1, force: 1 })),
  });
}

/** Records the gesture's real-time window for the frame-interval step. */
export async function gesture(world: World, body: () => Promise<void>): Promise<void> {
  const page = world.requirePage();
  const t0: number = await page.evaluate(() => (window as any).__sunshineSim.realNow());
  await body();
  const t1: number = await page.evaluate(() => (window as any).__sunshineSim.realNow()).catch(() => t0);
  world.gestureWindows.push([t0, t1]);
}

/** The crosshair: the centre of the whole map (UI-10). */
export async function crosshair(world: World): Promise<[number, number]> {
  const m = await mapBox(world);
  return [m.x + m.width / 2, m.y + m.height / 2];
}

/** A one-finger drag that lifts without speed: every move at one instant of the clock, then a frame. */
export async function touchDrag(world: World, from: [number, number], dx: number, dy: number, lift: boolean): Promise<void> {
  await gesture(world, async () => {
    const steps = 10;
    await touch(world, 'touchStart', [{ x: from[0], y: from[1], id: 1 }]);
    for (let i = 1; i <= steps; i++) {
      await touch(world, 'touchMove', [{ x: from[0] + (dx * i) / steps, y: from[1] + (dy * i) / steps, id: 1 }]);
    }
    if (lift) await touch(world, 'touchEnd', []);
    await world.afterInput();
  });
}

/** A fling: moves 16 ms of the simulated clock apart at this speed, lifted right after the last. */
export async function touchFling(world: World, from: [number, number], vx: number, vy: number): Promise<void> {
  await gesture(world, async () => {
    const frames = 6;
    await touch(world, 'touchStart', [{ x: from[0], y: from[1], id: 1 }]);
    for (let i = 1; i <= frames; i++) {
      await world.advance(16);
      await touch(world, 'touchMove', [{ x: from[0] + vx * 0.016 * i, y: from[1] + vy * 0.016 * i, id: 1 }]);
    }
    await touch(world, 'touchEnd', []);
    await world.afterInput();
  });
}
