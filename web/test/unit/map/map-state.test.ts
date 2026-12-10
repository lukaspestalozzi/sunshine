/**
 * The map's state (DOM-12, MAP-5, MAP-6, ABOUT-1) and what wheel, keys and taps do to the camera
 * (MAP-1, MAP-8, WEB-11), under the reduce-motion setting so that motions end at once in Node.
 */
import { signal } from '@preact/signals';
import { describe, expect, it } from 'vitest';
import type { CameraView } from '../../../src/app/camera';
import { offsetFromCentre, positionAtOffset } from '../../../src/app/camera';
import { WHEEL_REST_MS, createMapState } from '../../../src/app/map';
import { MapInteraction, keyMove, wheelDeltaPx, wheelLevels } from '../../../src/ui/map/interaction';
import { histogram } from '../../../src/ui/map/renderer';
import { simTime } from '../helpers';

const INTERLAKEN: CameraView = { lat: 46.6863, lon: 7.8632, zoom: 12 };

function setup(options: { myLocation?: boolean } = {}) {
  const t = simTime();
  const camera = signal(INTERLAKEN);
  const rests: CameraView[] = [];
  let actions = 0;
  const map = createMapState({
    clock: t.clock,
    camera,
    startAtMyLocation: () => options.myLocation ?? false,
    onUserAction: () => actions++,
    onRestAfterMove: (view) => rests.push(view),
    initialSize: { width: 400, height: 850 },
  });
  const interaction = new MapInteraction({ map, clock: t.clock, work: t.work, reducedMotion: () => true });
  return { ...t, camera, map, interaction, rests, actions: () => actions };
}

describe('DOM-12 rest', () => {
  it('rests while nothing moves the camera, and keeps the view at each rest after a move (MAP-6)', () => {
    const { map, rests } = setup();
    expect(map.atRest.value).toBe(true);
    const end = map.beginMove();
    expect(map.atRest.value).toBe(false);
    map.set({ ...INTERLAKEN, lon: 8 });
    expect(rests).toEqual([]);
    end();
    expect(map.atRest.value).toBe(true);
    expect(rests).toEqual([{ ...INTERLAKEN, lon: 8 }]);
    // A move that did not change the camera keeps nothing.
    map.beginMove()();
    expect(rests).toHaveLength(1);
  });

  it('rests 150 ms of S after the last wheel event', async () => {
    const { map, interaction, advance } = setup();
    interaction.wheel(-100, false, 200, 425);
    expect(map.atRest.value).toBe(false);
    await advance(WHEEL_REST_MS - 1);
    interaction.wheel(-100, false, 200, 425);
    await advance(WHEEL_REST_MS - 1);
    expect(map.atRest.value).toBe(false);
    await advance(1);
    expect(map.atRest.value).toBe(true);
  });

  it('clamps every view it is given (MAP-1, DOM-2)', () => {
    const { map, camera } = setup();
    map.set({ lat: 89, lon: 0, zoom: 25 });
    expect(camera.value).toEqual({ lat: 85.0511287798, lon: 0, zoom: 17 });
  });
});

describe('MAP-5 My location', () => {
  it('moves the map once to the first fresh position, keeping the zoom', () => {
    const { map, camera } = setup({ myLocation: true });
    expect(map.moveToFirstFix({ lat: 46.5935, lon: 7.9091 })).toBe(true);
    expect(camera.value).toEqual({ lat: 46.5935, lon: 7.9091, zoom: 12 });
    expect(map.moveToFirstFix({ lat: 46, lon: 7 })).toBe(false);
    expect(map.userMoved.value).toBe(false);
  });

  it('does not move the map once the user moved it, nor under another Start at', () => {
    const moved = setup({ myLocation: true });
    moved.interaction.key('ArrowRight');
    expect(moved.map.moveToFirstFix({ lat: 46.5935, lon: 7.9091 })).toBe(false);
    const other = setup({ myLocation: false });
    expect(other.map.moveToFirstFix({ lat: 46.5935, lon: 7.9091 })).toBe(false);
    expect(other.camera.value).toEqual(INTERLAKEN);
  });

  it("counts a chosen search result as the user's move", () => {
    const { map } = setup({ myLocation: true });
    map.jumpTo({ lat: 46.6, lon: 8, zoom: 14 }, true);
    expect(map.moveToFirstFix({ lat: 46.5935, lon: 7.9091 })).toBe(false);
  });
});

describe('WEB-11 wheel and keys', () => {
  it('zooms half a level per notch about the pointer, and a trackpad pinch by its scale', () => {
    const { interaction, camera, actions } = setup();
    const under = positionAtOffset(INTERLAKEN, 100, -50);
    interaction.wheel(-100, false, 300, 375);
    expect(camera.value.zoom).toBeCloseTo(12.5, 9);
    const there = offsetFromCentre(camera.value, under);
    expect(there.x).toBeCloseTo(100, 6);
    expect(there.y).toBeCloseTo(-50, 6);
    interaction.wheel(100, false, 300, 375);
    interaction.wheel(100, false, 300, 375);
    expect(camera.value.zoom).toBeCloseTo(11.5, 9);
    // Chromium's trackpad pinch of scale 2: ctrl wheel events adding up to −100 · ln 2.
    for (let i = 0; i < 10; i++) interaction.wheel((-100 * Math.LN2) / 10, true, 200, 425);
    expect(camera.value.zoom).toBeCloseTo(12.5, 9);
    expect(actions()).toBe(13);
  });

  it('pans by 25 % of the map with the arrow keys and zooms one level about the centre with + and -', () => {
    const { interaction, camera } = setup();
    const east = positionAtOffset(INTERLAKEN, 100, 0);
    expect(interaction.key('ArrowRight')).toBe(true);
    expect(camera.value.lon).toBeCloseTo(east.lon, 9);
    expect(camera.value.lat).toBeCloseTo(INTERLAKEN.lat, 9);
    interaction.key('+');
    expect(camera.value.zoom).toBe(13);
    interaction.key('-');
    interaction.key('-');
    expect(camera.value.zoom).toBe(11);
    expect(interaction.key('a')).toBe(false);
  });

  it('reads the wheel in px whatever its mode', () => {
    expect(wheelDeltaPx(-100, 0, 800)).toBe(-100);
    expect(wheelDeltaPx(-3, 1, 800)).toBe(-100);
    expect(wheelDeltaPx(1, 2, 800)).toBe(800);
    expect(wheelLevels(-100, false)).toBe(0.5);
    expect(wheelLevels(100 * Math.LN2, true)).toBeCloseTo(-1, 12);
    expect(keyMove('=')).toEqual({ zoom: 1 });
    expect(keyMove('ArrowUp')).toEqual({ pan: [0, -0.25] });
  });
});

describe('MAP-8, MAP-1 taps', () => {
  it('centres the tapped point and zooms in one level at a double tap, up to 17', async () => {
    const { interaction, camera, advance } = setup();
    const target = positionAtOffset(INTERLAKEN, -80, 60);
    const g = interaction.gestures;
    g.down({ id: 1, x: 120, y: 485, t: 0, button: 0 });
    g.up({ id: 1, x: 120, y: 485, t: 40, button: 0 });
    await advance(250);
    expect(camera.value.lat).toBeCloseTo(target.lat, 9);
    expect(camera.value.lon).toBeCloseTo(target.lon, 9);
    camera.value = { ...INTERLAKEN, zoom: 16.5 };
    for (const t of [0, 60]) {
      g.down({ id: 1, x: 200, y: 425, t, button: 0 });
      g.up({ id: 1, x: 200, y: 425, t: t + 20, button: 0 });
    }
    expect(camera.value.zoom).toBe(17);
  });
});

describe('frame colours', () => {
  it('counts the pixels of each colour', () => {
    const rgba = new Uint8ClampedArray([
      255, 255, 255, 255, 255, 255, 255, 255, 225, 230, 235, 255, 255, 255, 255, 255,
    ]);
    expect(histogram(rgba)).toEqual([
      [0xffffff, 3],
      [0xe1e6eb, 1],
    ]);
  });
});
