import { signal } from '@preact/signals';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { ALPS_OVERVIEW } from '../../src/core/map';
import type { Port } from '../../src/platform/port';
import { keepState, restore } from '../../src/state/kept';
import { camera, informationOpen } from '../../src/state/view';

const EIGER = { lat: 46.5776, lon: 8.0053, zoom: 14.25 };

beforeEach(() => {
  camera.value = ALPS_OVERVIEW;
  informationOpen.value = false;
});

describe('restore', () => {
  const kept = JSON.stringify({ view: EIGER, informationOpen: true });

  test('VIEW-5: a launch shows the last view with the card closed', () => {
    restore({ isLaunch: true, kept });
    expect(camera.value).toEqual(EIGER);
    expect(informationOpen.value).toBe(false);
  });

  test('VIEW-4: a return shows the last view with the card open', () => {
    restore({ isLaunch: false, kept });
    expect(camera.value).toEqual(EIGER);
    expect(informationOpen.value).toBe(true);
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
    restore({ isLaunch: false, kept: wrong });
    expect(camera.value).toEqual(ALPS_OVERVIEW);
    expect(informationOpen.value).toBe(false);
  });

  test('STATE-4: each value falls back on its own', () => {
    restore({ isLaunch: false, kept: '{"view":{},"informationOpen":true}' });
    expect(camera.value).toEqual(ALPS_OVERVIEW);
    expect(informationOpen.value).toBe(true);
    restore({ isLaunch: false, kept: JSON.stringify({ view: EIGER, informationOpen: 'yes' }) });
    expect(camera.value).toEqual(EIGER);
    expect(informationOpen.value).toBe(false);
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
    const port: Port = {
      tile: async () => ({ kind: 'unavailable' }),
      start: { isLaunch: true, kept: null },
      keep: (state) => kept.push(state),
      isOnline: signal(true),
      isSlowed: signal(false),
    };
    keepState(port);
    vi.advanceTimersByTime(100);
    kept.length = 0;
    for (let i = 0; i < 100; i++) {
      camera.value = { ...EIGER, lon: 8 + i / 1000 };
      vi.advanceTimersByTime(16);
    }
    expect(kept).toEqual([]);
    vi.advanceTimersByTime(100);
    const state = { view: { ...EIGER, lon: 8.099 }, informationOpen: false };
    expect(kept.map((text) => JSON.parse(text))).toEqual([state]);

    informationOpen.value = true;
    vi.advanceTimersByTime(100);
    expect(JSON.parse(kept[1] as string)).toEqual({ ...state, informationOpen: true });

    camera.value = EIGER;
    page.visibilityState = 'hidden';
    page.dispatchEvent(new Event('visibilitychange'));
    expect(JSON.parse(kept[2] as string)).toEqual({ view: EIGER, informationOpen: true });
  });
});
