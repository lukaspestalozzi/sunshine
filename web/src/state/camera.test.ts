import assert from 'node:assert/strict';
import { test } from 'node:test';
import { signal } from '@preact/signals';
import type { AppContext } from '../app/context.ts';
import { MAX_LATITUDE, project } from '../core/earth.ts';
import { DEFAULT_KEPT, DEFAULT_SETTINGS, type Kept, type Settings } from '../data/settings-format.ts';
import { createFakePlatform, type FakePlatform } from '../platform/testing.ts';
import {
  ALPS_OVERVIEW,
  type Camera,
  clamp,
  createCameraController,
  fitCamera,
  flingDuration,
  latLonToScreenOf,
  MOVE_MS,
  moveContent,
  REST_MS,
  screenToLatLonOf,
  startView,
  ZOOM_STEP_MS,
  zoomAbout,
} from './camera.ts';

const INTERLAKEN = { lat: 46.6863, lon: 7.8632 };
const SIZE = { widthPt: 400, heightPt: 850 };
const near = (a: number, b: number, eps: number, what = ''): void =>
  assert.ok(Math.abs(a - b) <= eps, `${what} ${a} is not within ${eps} of ${b}`);

function make(options: { settings?: Partial<Settings>; kept?: Partial<Kept>; reducedMotion?: boolean } = {}) {
  const platform: FakePlatform = createFakePlatform({ env: { reducedMotion: options.reducedMotion ?? false } });
  const values = signal<Settings>({ ...DEFAULT_SETTINGS, ...options.settings });
  const kept = signal<Kept>({ ...DEFAULT_KEPT, ...options.kept });
  const keeps: Kept['lastView'][] = [];
  const page = signal<'map' | 'settings'>('map');
  const ctx = {
    platform,
    settings: {
      values,
      kept,
      set() {},
      keep<K extends keyof Kept>(key: K, value: Kept[K]) {
        if (key === 'lastView') keeps.push(value as Kept['lastView']);
        kept.value = { ...kept.value, [key]: value };
      },
      unsaved: false,
    },
    router: { page },
  } as unknown as AppContext;
  const camera = createCameraController(ctx);
  camera.setViewSize(SIZE.widthPt, SIZE.heightPt);
  return { platform, camera, keeps, page, kept };
}

// --- pure geometry -------------------------------------------------------------------------------------

test('clamp keeps the zoom within 5 to 17 and the latitude within the literal of EARTH-2', () => {
  assert.deepEqual(clamp({ centre: { lat: 89, lon: 10 }, zoom: 25 }), {
    centre: { lat: MAX_LATITUDE, lon: 10 },
    zoom: 17,
  });
  assert.deepEqual(clamp({ centre: { lat: -89, lon: 190 }, zoom: 1 }), {
    centre: { lat: -MAX_LATITUDE, lon: -170 },
    zoom: 5,
  });
  assert.deepEqual(clamp({ centre: { lat: Number.NaN, lon: 7 }, zoom: Number.NaN }), {
    centre: { lat: ALPS_OVERVIEW.centre.lat, lon: 7 },
    zoom: ALPS_OVERVIEW.zoom,
  });
});

test('the start view: the last view, the Alps overview by the setting or without one (VIEW-9)', () => {
  const last = { lat: 46.6863, lon: 7.8632, zoom: 12.4 };
  assert.deepEqual(startView('last-view', last), { centre: INTERLAKEN, zoom: 12.4 });
  assert.deepEqual(startView('my-location', last), { centre: INTERLAKEN, zoom: 12.4 });
  assert.deepEqual(startView('alps-overview', last), ALPS_OVERVIEW);
  assert.deepEqual(startView('last-view', null), ALPS_OVERVIEW);
  assert.equal(startView('last-view', { lat: 89, lon: 10, zoom: 12 }).centre.lat, MAX_LATITUDE);
});

test('a point of the screen and its position go both ways', () => {
  const c: Camera = { centre: INTERLAKEN, zoom: 12 };
  // EARTH-4: 100 pt of a world 512 · 2^12 pt wide.
  const p = screenToLatLonOf(c, SIZE, 300, 425);
  near(p.lon, 7.8632 + (100 / (512 * 4096)) * 360, 1e-9, 'longitude');
  near(p.lat, 46.6863, 1e-9, 'latitude');
  const back = latLonToScreenOf(c, SIZE, p);
  near(back.x, 300, 1e-6);
  near(back.y, 425, 1e-6);
  // The copy of the world nearest the centre.
  const east = latLonToScreenOf({ centre: { lat: 0, lon: 179.9 }, zoom: 5 }, SIZE, { lat: 0, lon: -179.9 });
  assert.ok(east.x > 200 && east.x < 250, `x ${east.x}`);
});

test('the content follows a drag, and the centre stops at the latitude limit', () => {
  const c: Camera = { centre: INTERLAKEN, zoom: 12 };
  const left = moveContent(c, -100, 0);
  near(left.centre.lon, 7.880366, 0.000001);
  const down = moveContent(c, 0, 100);
  near(down.centre.lat, 46.698075, 0.000001);
  let polar: Camera = { centre: { lat: 85.04, lon: 10 }, zoom: 12 };
  for (let i = 0; i < 3; i++) polar = moveContent(polar, 0, 300);
  assert.equal(polar.centre.lat, MAX_LATITUDE);
});

test('a zoom about a point keeps the position under it (VIEW-6 double tap)', () => {
  const c: Camera = { centre: INTERLAKEN, zoom: 12 };
  const z = zoomAbout(c, 13, { x: 300, y: 425 }, SIZE);
  assert.equal(z.zoom, 13);
  near(z.centre.lon, 7.871783, 0.000001);
  near(z.centre.lat, 46.6863, 1e-9);
  const off = zoomAbout(c, 13, { x: 280, y: 385 }, SIZE);
  near(off.centre.lat, 46.688655, 0.000002);
  near(off.centre.lon, 7.870067, 0.000002);
  // At a limit the zoom stops and the point stays.
  const top = zoomAbout({ centre: INTERLAKEN, zoom: 16 }, 18, { x: 300, y: 425 }, SIZE);
  assert.equal(top.zoom, 17);
});

test('fit: the largest zoom at which an extent fits the whole view, and its middle (FIND-7)', () => {
  const c = fitCamera([7.8, 46.7, 7.9, 46.6], SIZE);
  const a = project({ lat: 46.7, lon: 7.8 }, c.zoom);
  const b = project({ lat: 46.6, lon: 7.9 }, c.zoom);
  near(b.x - a.x, 400, 1e-6, 'width');
  assert.ok(b.y - a.y <= 850 + 1e-6);
  near(c.centre.lon, 7.85, 1e-9);
  assert.equal(fitCamera([7.8, 46.7, 7.8, 46.7], SIZE).zoom, 17);
});

test('a fling lasts at most 500 ms, and a slow release is none', () => {
  assert.equal(flingDuration(100), 0);
  assert.ok(flingDuration(4000) > 0 && flingDuration(4000) <= 500);
  assert.equal(flingDuration(1e9), 500);
});

// --- the controller ------------------------------------------------------------------------------------

test('the camera starts at the start view and at rest', () => {
  const { camera } = make({ kept: { lastView: { lat: 46.6863, lon: 7.8632, zoom: 12.4 } } });
  assert.deepEqual(camera.camera.value, { centre: INTERLAKEN, zoom: 12.4 });
  assert.deepEqual(camera.resting.value, { centre: INTERLAKEN, zoom: 12.4 });
  assert.equal(camera.movedByUser?.value, false);
  const alps = make({ settings: { startAt: 'alps-overview' }, kept: { lastView: { lat: 46, lon: 7, zoom: 12 } } });
  assert.deepEqual(alps.camera.camera.value, ALPS_OVERVIEW);
});

test('the camera rests 200 ms of S after its last move, also while a gesture holds it, and keeps the view', () => {
  const { platform, camera, keeps } = make({ kept: { lastView: { lat: 46.6863, lon: 7.8632, zoom: 12 } } });
  const c0 = camera.camera.value;
  camera.gestureMove(moveContent(c0, -50, 0));
  assert.equal(camera.resting.value, null);
  assert.equal(camera.movedByUser?.value, true);
  platform.advance(150);
  camera.gestureMove(moveContent(c0, -100, 0));
  platform.advance(REST_MS - 1);
  assert.equal(camera.resting.value, null);
  platform.advance(1);
  assert.deepEqual(camera.resting.value, camera.camera.value);
  near(camera.camera.value.centre.lon, 7.880366, 0.000001);
  assert.equal(keeps.length, 1);
  assert.deepEqual(keeps[0], { lat: camera.camera.value.centre.lat, lon: camera.camera.value.centre.lon, zoom: 12 });
  // The end of a gesture without a fling changes nothing.
  camera.gestureEnd();
  platform.advance(1000);
  assert.equal(keeps.length, 1);
});

test('a move to a place takes 300 ms of S, eases out, and ends exactly there', () => {
  const { platform, camera } = make({ kept: { lastView: { lat: 46.6863, lon: 7.8632, zoom: 12 } } });
  const to = { lat: 46.5935, lon: 7.9091 };
  camera.moveTo({ centre: to });
  assert.deepEqual(camera.destination?.(), { centre: to, zoom: 12 });
  platform.advance(MOVE_MS / 2);
  const half = camera.camera.value.centre;
  assert.ok(half.lat < 46.6863 && half.lat > 46.5935);
  assert.equal(camera.resting.value, null);
  platform.advance(MOVE_MS);
  assert.deepEqual(camera.camera.value, { centre: to, zoom: 12 });
  assert.equal(camera.resting.value, null);
  platform.advance(REST_MS);
  assert.deepEqual(camera.resting.value, { centre: to, zoom: 12 });
  assert.equal(camera.movedByUser?.value, false, 'a move that the user did not make on the map');
});

test('a zoom step about a point takes 200 ms and keeps the point all along', () => {
  const { platform, camera } = make({ kept: { lastView: { lat: 46.6863, lon: 7.8632, zoom: 12 } } });
  const at = { x: 300, y: 425 };
  const under = camera.screenToLatLon(at.x, at.y);
  camera.moveTo({ zoom: 13 }, { aboutPt: at, user: true });
  assert.equal(camera.movedByUser?.value, true);
  platform.advance(ZOOM_STEP_MS / 2);
  const mid = camera.camera.value;
  assert.ok(mid.zoom > 12 && mid.zoom < 13);
  const still = camera.latLonToScreen(under);
  near(still.x, at.x, 1e-6);
  near(still.y, at.y, 1e-6);
  platform.advance(ZOOM_STEP_MS);
  assert.equal(camera.camera.value.zoom, 13);
  near(camera.camera.value.centre.lon, 7.871783, 0.000001);
});

test('with reduced motion a move happens at once (LOOK-4)', () => {
  const { platform, camera } = make({ reducedMotion: true });
  camera.moveTo({ centre: INTERLAKEN, zoom: 12 });
  assert.deepEqual(camera.camera.value, { centre: INTERLAKEN, zoom: 12 });
  assert.equal(camera.resting.value, null);
  platform.advance(REST_MS);
  assert.deepEqual(camera.resting.value, { centre: INTERLAKEN, zoom: 12 });
});

test('a jump has no motion; a gesture stops a running motion', () => {
  const { platform, camera } = make();
  camera.jumpTo({ zoom: 12 });
  assert.equal(camera.camera.value.zoom, 12);
  camera.moveTo({ centre: INTERLAKEN });
  platform.advance(50);
  const during = camera.camera.value;
  camera.gestureMove(during);
  platform.advance(1000);
  assert.deepEqual(camera.camera.value, during);
});

test('a fling goes on after the release and slows down, within 500 ms', () => {
  const { platform, camera } = make({ kept: { lastView: { lat: 46.6863, lon: 7.8632, zoom: 12 } } });
  const c0 = camera.camera.value;
  camera.gestureEnd({ vxPtPerS: -4000, vyPtPerS: 0 });
  const dest = camera.destination?.();
  assert.ok(dest !== undefined && dest.centre.lon > c0.centre.lon, 'the content moves left: the centre east');
  platform.advance(100);
  const a = camera.camera.value.centre.lon - c0.centre.lon;
  platform.advance(100);
  const b = camera.camera.value.centre.lon - c0.centre.lon - a;
  assert.ok(b < a, 'it slows down');
  platform.advance(400);
  assert.deepEqual(camera.camera.value, dest);
  // No fling for a slow release.
  camera.gestureEnd({ vxPtPerS: 50, vyPtPerS: 0 });
  assert.deepEqual(camera.destination?.(), camera.camera.value);
});

test('the view is kept when a page opens and when the page is hidden (VIEW-9)', () => {
  const { platform, camera, keeps, page } = make();
  camera.moveTo({ centre: INTERLAKEN, zoom: 12 });
  page.value = 'settings';
  assert.deepEqual(keeps.at(-1), { lat: 46.6863, lon: 7.8632, zoom: 12 });
  platform.env.set({ visible: false });
  assert.equal(keeps.length, 2);
});

test('fit moves to the middle of the extent at the zoom that fits it', () => {
  const { platform, camera } = make();
  camera.fit([7.8, 46.7, 7.9, 46.6]);
  platform.advance(1000);
  near(camera.camera.value.centre.lon, 7.85, 1e-9);
});
