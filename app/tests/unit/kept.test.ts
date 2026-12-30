import { signal } from '@preact/signals';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { ALPS_OVERVIEW } from '../../src/core/map';
import type { Start, Trail } from '../../src/platform/port';
import { keepState, restore } from '../../src/state/kept';
import { isAdded } from '../../src/state/regions';
import { settings } from '../../src/state/settings';
import { selectedTime } from '../../src/state/time';
import { camera, followVisibleArea, informationOpen, viewSize, visibleArea } from '../../src/state/view';

const EIGER = { lat: 46.5776, lon: 8.0053, zoom: 14.25 };
const NOW = Date.UTC(2026, 11, 27, 11, 3);
const NOON = Date.UTC(2025, 11, 21, 11);

/** The pages, without a platform behind them. */
function trailOf(...steps: string[]): Trail {
  const all = signal<readonly string[]>(steps);
  return {
    steps: all,
    open: (step) => {
      all.value = [...all.peek(), step];
    },
    back: () => {
      all.value = all.peek().slice(0, -1);
    },
    close: () => {
      all.value = [];
    },
    replace: (step) => {
      all.value = [step];
    },
  };
}

/** What a start opens above the map. */
function start(how: Start): readonly string[] {
  const trail = trailOf();
  restore({ start: how, trail });
  return trail.steps.peek();
}

beforeEach(() => {
  camera.value = ALPS_OVERVIEW;
  informationOpen.value = false;
  settings.startAt.value = 'Last view';
  selectedTime.value = NOW;
});

describe('restore', () => {
  const kept = JSON.stringify({ view: EIGER, time: NOON, informationOpen: true, trail: ['settings', 'coordinates'] });

  test('VIEW-5, STATE-3: a launch shows the last view at the current time, with the card closed and without a page', () => {
    expect(start({ isLaunch: true, kept })).toEqual([]);
    expect(camera.value).toEqual(EIGER);
    expect(selectedTime.value).toBe(NOW);
    expect(informationOpen.value).toBe(false);
  });

  test('VIEW-9: with My location, a launch shows the last view and waits there', () => {
    settings.startAt.value = 'My location';
    expect(start({ isLaunch: true, kept })).toEqual([]);
    expect(camera.value).toEqual(EIGER);
  });

  test('VIEW-4, E03-REQ-33: a return shows the last view at the selected time, with the card, the page and the dialog open', () => {
    expect(start({ isLaunch: false, kept })).toEqual(['settings', 'coordinates']);
    expect(camera.value).toEqual(EIGER);
    expect(selectedTime.value).toBe(NOON);
    expect(informationOpen.value).toBe(true);
  });

  test('VIEW-9: `Alps overview` counts for a launch, not for a return', () => {
    settings.startAt.value = 'Alps overview';
    start({ isLaunch: true, kept });
    expect(camera.value).toEqual(ALPS_OVERVIEW);
    start({ isLaunch: false, kept });
    expect(camera.value).toEqual(EIGER);
  });

  test.each([
    ['settings', []],
    [{ 0: 'settings' }, []],
    [['sources'], []],
    [['settings', 'settings'], ['settings']],
    [['settings', 'offline', 'sources'], ['settings']],
    [['settings', 'coordinates', 'sources'], ['settings', 'coordinates']],
    [['settings', 7], ['settings']],
    [['constructor'], []],
    [['date'], ['date']],
    [['time'], ['time']],
    [['date', 'time'], ['date']],
    [['settings', 'date'], ['settings']],
  ])('STATE-4: of the pages %j a return opens %j', (trail, open) => {
    expect(start({ isLaunch: false, kept: JSON.stringify({ trail }) })).toEqual(open);
  });

  test.each([
    null,
    '',
    'view',
    'null',
    '7',
    '[]',
    '{}',
    '{"view":null}',
    '{"view":{"lat":46,"lon":8}}',
    '{"view":{"lat":"46","lon":8,"zoom":10}}',
    '{"view":{"lat":null,"lon":8,"zoom":10}}',
    '{"view":{"lat":85.2,"lon":8,"zoom":10}}',
    '{"view":{"lat":46,"lon":181,"zoom":10}}',
    '{"view":{"lat":46,"lon":8,"zoom":4.9}}',
    '{"view":{"lat":46,"lon":8,"zoom":17.1}}',
    '{"view":{"lat":46,"lon":8,"zoom":1e999}}',
  ])('STATE-4: %s gives the Alps overview', (wrong) => {
    start({ isLaunch: false, kept: wrong });
    expect(camera.value).toEqual(ALPS_OVERVIEW);
    expect(informationOpen.value).toBe(false);
  });

  test.each(['null', '"2025-12-21"', '1e999', '-1', '4134067200001'])('STATE-4: the time %s gives the current one', (time) => {
    start({ isLaunch: false, kept: `{"time":${time}}` });
    expect(selectedTime.value).toBe(NOW);
  });

  test('STATE-4: each value falls back on its own', () => {
    start({ isLaunch: false, kept: '{"view":{},"informationOpen":true}' });
    expect(camera.value).toEqual(ALPS_OVERVIEW);
    expect(informationOpen.value).toBe(true);
    start({ isLaunch: false, kept: JSON.stringify({ view: EIGER, informationOpen: 'yes' }) });
    expect(camera.value).toEqual(EIGER);
    expect(informationOpen.value).toBe(false);
  });
});

describe('E07-REQ-32, VIEW-4: the area of the page `Offline maps`', () => {
  const area = { ...EIGER, width: 411, height: 891, crosshair: { x: 205.5, y: 365 } };
  const trail = ['settings', 'offlineMaps'];
  beforeEach(() => {
    visibleArea.value = null;
    isAdded.value = false;
  });

  test('comes back with the page, and whether it was added', () => {
    expect(start({ isLaunch: false, kept: JSON.stringify({ view: EIGER, trail, area, isAdded: true }) })).toEqual(trail);
    expect(visibleArea.value).toEqual(area);
    expect(isAdded.value).toBe(true);
  });

  test('is forgotten at a launch', () => {
    start({ isLaunch: true, kept: JSON.stringify({ view: EIGER, trail, area, isAdded: true }) });
    expect(visibleArea.value).toBeNull();
    expect(isAdded.value).toBe(false);
  });

  test.each([
    null, 7, {}, EIGER, { ...area, width: '411' }, { ...area, crosshair: null }, { ...area, crosshair: {} }, { ...area, crosshair: { x: '205', y: 365 } },
    { ...area, height: null },
  ])('STATE-4: %j is none', (wrong) => {
    start({ isLaunch: false, kept: JSON.stringify({ view: EIGER, trail, area: wrong, isAdded: 'yes' }) });
    expect(visibleArea.value).toBeNull();
    expect(isAdded.value).toBe(false);
  });

  test('a dialog about one region does not open again', () => {
    const open = [...trail, 'deleteRegion'];
    expect(start({ isLaunch: false, kept: JSON.stringify({ view: EIGER, trail: open, area }) })).toEqual(trail);
  });

  test('stays as it was while a page covers the map, and follows the map otherwise', () => {
    const isMapOpen = signal(true);
    const stop = followVisibleArea(isMapOpen);
    viewSize.value = { width: 411, height: 891, crosshair: { x: 205.5, y: 365 } };
    camera.value = EIGER;
    expect(visibleArea.value).toEqual(area);
    isMapOpen.value = false;
    viewSize.value = { width: 891, height: 411, crosshair: { x: 445.5, y: 112 } };
    expect(visibleArea.value).toEqual(area);
    isMapOpen.value = true;
    expect(visibleArea.value).toMatchObject({ ...EIGER, width: 891 });
    stop();
    viewSize.value = null;
    visibleArea.value = null;
  });

  test('is the view behind the page where an earlier version of the app has kept none', () => {
    const stop = followVisibleArea(signal(false));
    camera.value = EIGER;
    viewSize.value = { width: 411, height: 891, crosshair: { x: 205.5, y: 365 } };
    expect(visibleArea.value).toEqual(area);
    camera.value = { ...EIGER, zoom: 9 };
    expect(visibleArea.value).toEqual(area);
    stop();
    viewSize.value = null;
    visibleArea.value = null;
  });
});

describe('keepState', () => {
  const page = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('document', page);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  test('AD-11: when the map rests, after every other change, and when the app leaves the screen', () => {
    const kept: string[] = [];
    const trail = trailOf();
    keepState({ keep: (state) => kept.push(state), trail });
    vi.advanceTimersByTime(100);
    kept.length = 0;
    for (let i = 0; i < 100; i++) {
      camera.value = { ...EIGER, lon: 8 + i / 1000 };
      vi.advanceTimersByTime(16);
    }
    expect(kept).toEqual([]);
    vi.advanceTimersByTime(100);
    const state = { view: { ...EIGER, lon: 8.099 }, time: NOW, informationOpen: false, trail: [] };
    expect(kept.map((text) => JSON.parse(text))).toEqual([state]);

    informationOpen.value = true;
    vi.advanceTimersByTime(100);
    expect(JSON.parse(kept[1] as string)).toEqual({ ...state, informationOpen: true });

    // The view is kept at the latest when a page opens (VIEW-9).
    camera.value = { ...EIGER, zoom: 9 };
    trail.open('settings');
    const behind = { area: null, isAdded: false };
    expect(JSON.parse(kept[2] as string)).toEqual({
      ...behind, view: { ...EIGER, zoom: 9 }, time: NOW, informationOpen: true, trail: ['settings'],
    });

    camera.value = EIGER;
    selectedTime.value = NOON;
    page.visibilityState = 'hidden';
    page.dispatchEvent(new Event('visibilitychange'));
    expect(JSON.parse(kept[3] as string)).toEqual({ ...behind, view: EIGER, time: NOON, informationOpen: true, trail: ['settings'] });
  });
});
