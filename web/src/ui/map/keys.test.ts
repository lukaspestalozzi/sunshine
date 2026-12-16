import assert from 'node:assert/strict';
import { test } from 'node:test';
import { signal } from '@preact/signals';
import type { AppContext } from '../../app/context.ts';
import { DEFAULT_KEPT, DEFAULT_SETTINGS, type Kept, type Settings } from '../../data/settings-format.ts';
import { createFakePlatform } from '../../platform/testing.ts';
import { createCameraController } from '../../state/camera.ts';
import { keyAction, MAP_DESCRIPTION, runKey } from './keys.ts';

const near = (a: number, b: number, eps: number): void => assert.ok(Math.abs(a - b) <= eps, `${a} is not ${b}`);

function make() {
  const platform = createFakePlatform();
  const ctx = {
    platform,
    settings: {
      values: signal<Settings>({ ...DEFAULT_SETTINGS }),
      kept: signal<Kept>({ ...DEFAULT_KEPT, lastView: { lat: 46.6863, lon: 7.8632, zoom: 12 } }),
      set() {},
      keep() {},
      unsaved: false,
    },
    router: { page: signal('map') },
  } as unknown as AppContext;
  const camera = createCameraController(ctx);
  camera.setViewSize(400, 850);
  const press = (key: string): boolean => runKey(camera, keyAction({ key }));
  return { platform, camera, press };
}

test('the keys of the map and their actions (SITE-4)', () => {
  assert.deepEqual(keyAction({ key: 'ArrowRight' }), { kind: 'pan', dx: 0.25, dy: 0 });
  assert.deepEqual(keyAction({ key: '+' }), { kind: 'zoom', levels: 1 });
  assert.deepEqual(keyAction({ key: '-' }), { kind: 'zoom', levels: -1 });
  assert.equal(keyAction({ key: 'a' }), null);
  assert.equal(keyAction({ key: 'ArrowLeft', ctrlKey: true }), null);
  assert.match(MAP_DESCRIPTION, /(^|, )Zoom in \(\+\)/);
  assert.match(MAP_DESCRIPTION, /, Zoom out \(-\)/);
});

test('the arrows pan by a quarter of the view', () => {
  const { platform, camera, press } = make();
  assert.equal(press('ArrowRight'), true);
  platform.advance(1000);
  near(camera.camera.value.centre.lon, 7.880366, 0.000002);
  assert.equal(camera.camera.value.zoom, 12);
  press('ArrowLeft');
  press('ArrowLeft');
  platform.advance(1000);
  near(camera.camera.value.centre.lon, 7.846034, 0.000002);
  const v = make();
  v.press('ArrowUp');
  v.platform.advance(1000);
  near(v.camera.camera.value.centre.lat, 46.71132, 0.000005);
  v.press('ArrowDown');
  v.press('ArrowDown');
  v.platform.advance(1000);
  near(v.camera.camera.value.centre.lat, 46.66127, 0.000005);
  assert.equal(v.camera.movedByUser?.value, true);
});

test('plus and minus zoom by one level', () => {
  const { platform, camera, press } = make();
  press('+');
  platform.advance(1000);
  assert.equal(camera.camera.value.zoom, 13);
  press('-');
  press('-');
  platform.advance(1000);
  assert.equal(camera.camera.value.zoom, 11);
  near(camera.camera.value.centre.lon, 7.8632, 1e-9);
});
