/** The stored settings: SET-17, SET-18, SET-19, DOM-14, WEB-10, and the labels of step 33. */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { SETTINGS_KEY, decodeSettings, encodeDocument, encodeSettings } from '../../../src/core/settings/codec';
import { SETTING_LABELS, UNREADABLE_VALUE, storedValueOfText, textOfValue } from '../../../src/core/settings/labels';
import type { Settings } from '../../../src/core/settings/schema';
import {
  COORDINATE_FORMATS,
  CUSTOM_CELL_PTS,
  CUSTOM_STEP_MINUTES,
  DEFAULT_SETTINGS,
  OVERLAY_OPACITY_PERCENTS,
  REUSE_SEARCHES_OPTIONS,
  SETTING_NAMES,
  SHADE_RESOLUTIONS,
  START_AT_OPTIONS,
  reuseSearchesMs,
} from '../../../src/core/settings/schema';
import type { KeyValueStore } from '../../../src/ports/storage';
import { openSettingsStore } from '../../../src/services/storage/settings-store';

const validSettings: fc.Arbitrary<Settings> = fc.record({
  coordinates: fc.constantFrom(...COORDINATE_FORMATS),
  keepScreenOn: fc.boolean(),
  startAt: fc.constantFrom(...START_AT_OPTIONS),
  overlayOpacityPercent: fc.constantFrom(...OVERLAY_OPACITY_PERCENTS),
  shadeResolution: fc.constantFrom(...SHADE_RESOLUTIONS),
  customCellPt: fc.constantFrom(...CUSTOM_CELL_PTS),
  customStepMin: fc.constantFrom(...CUSTOM_STEP_MINUTES),
  reuseSearches: fc.constantFrom(...REUSE_SEARCHES_OPTIONS),
  debugTimings: fc.boolean(),
  debugTiles: fc.boolean(),
  debugDayState: fc.boolean(),
  debugAgreement: fc.boolean(),
  lastView: fc.option(
    fc.record({
      // JSON has no −0; a stored −0 reads back as 0, the same position.
      lat: fc.double({ min: -90, max: 90, noNaN: true }).map((x) => x + 0),
      lon: fc.double({ min: -180, max: 180, noNaN: true }).map((x) => x + 0),
      zoom: fc.double({ min: 5, max: 17, noNaN: true }),
    }),
  ),
  detailsExpanded: fc.boolean(),
  hintDismissed: fc.boolean(),
});

class MemoryStore implements KeyValueStore {
  readonly data = new Map<string, string>();
  get = (key: string) => this.data.get(key) ?? null;
  set = (key: string, value: string) => void this.data.set(key, value);
  remove = (key: string) => void this.data.delete(key);
}

describe('the settings document', () => {
  it('SET-18: nothing stored gives every default, no last view, collapsed details, an undismissed hint', () => {
    const s = decodeSettings(null);
    expect(s).toEqual(DEFAULT_SETTINGS);
    expect(s.lastView).toBeNull();
    expect(s.detailsExpanded).toBe(false);
    expect(s.hintDismissed).toBe(false);
    expect(s.coordinates).toBe('Decimal');
    expect(s.overlayOpacityPercent).toBe(60);
    expect(s.reuseSearches).toBe('30 days');
    expect([s.customCellPt, s.customStepMin]).toEqual([2, 5]);
  });

  it('keeps every allowed value through a write and a read', () => {
    fc.assert(
      fc.property(validSettings, (s) => {
        expect(decodeSettings(encodeSettings(s))).toEqual(s);
      }),
    );
  });

  it('SET-19: a value of another type or not allowed falls back alone; the others keep theirs', () => {
    const s = decodeSettings(
      encodeDocument({
        coordinates: 'Swiss grid LV95',
        startAt: 'Somewhere',
        overlayOpacityPercent: 65,
        shadeResolution: 3,
        customCellPt: 9,
        customStepMin: 10,
        keepScreenOn: 'on',
        debugTiles: true,
      }),
    );
    expect(s.coordinates).toBe('Swiss grid LV95');
    expect(s.startAt).toBe('Last view');
    expect(s.overlayOpacityPercent).toBe(60);
    expect(s.shadeResolution).toBe('Normal');
    expect(s.customCellPt).toBe(2);
    expect(s.customStepMin).toBe(10);
    expect(s.keepScreenOn).toBe(false);
    expect(s.debugTiles).toBe(true);
  });

  it('SET-19: settings that cannot be read as a whole give every default', () => {
    for (const text of [
      '{"v":1,"values":',
      'null',
      '[]',
      '"x"',
      '{"v":2,"values":{}}',
      '{"v":1}',
      '{"v":1,"values":[]}',
    ]) {
      expect(decodeSettings(text)).toEqual(DEFAULT_SETTINGS);
    }
  });

  it('DOM-14: an incomplete or out-of-range last view is no last view', () => {
    const view = (lastView: unknown) => decodeSettings(encodeDocument({ lastView })).lastView;
    expect(view({ lat: 46.6863, lon: 7.8632, zoom: 12 })).toEqual({ lat: 46.6863, lon: 7.8632, zoom: 12 });
    expect(view({ lat: 46.6863, lon: 7.8632 })).toBeNull();
    expect(view({ lat: 91, lon: 7.8632, zoom: 12 })).toBeNull();
    expect(view({ lat: 46, lon: 180.5, zoom: 12 })).toBeNull();
    expect(view({ lat: 46, lon: 7, zoom: 4.9 })).toBeNull();
    expect(view({ lat: 46, lon: 7, zoom: 17.01 })).toBeNull();
    expect(view('46, 7, 12')).toBeNull();
  });

  it('never fails to read, whatever is stored', () => {
    fc.assert(
      fc.property(fc.oneof(fc.string(), fc.json()), (text) => {
        const s = decodeSettings(text);
        for (const name of SETTING_NAMES) expect(s[name] === undefined).toBe(false);
      }),
    );
  });
});

describe('the settings store (SET-17, WEB-10)', () => {
  it('reads at launch and keeps each change as the whole document', () => {
    const kv = new MemoryStore();
    kv.set(SETTINGS_KEY, encodeDocument({ coordinates: 'Degrees, minutes, seconds' }));
    const store = openSettingsStore(kv);
    expect(store.initial.coordinates).toBe('Degrees, minutes, seconds');
    store.save({ ...store.initial, keepScreenOn: true });
    store.save({ ...store.initial, keepScreenOn: true, overlayOpacityPercent: 30 });
    const again = openSettingsStore(kv).initial;
    expect([again.coordinates, again.keepScreenOn, again.overlayOpacityPercent]).toEqual([
      'Degrees, minutes, seconds',
      true,
      30,
    ]);
  });

  it('works without saving when the browser refuses storage', () => {
    const refusing: KeyValueStore = {
      get: () => {
        throw new DOMException('blocked', 'SecurityError');
      },
      set: () => {
        throw new DOMException('blocked', 'SecurityError');
      },
      remove: () => undefined,
    };
    const store = openSettingsStore(refusing);
    expect(store.initial).toEqual(DEFAULT_SETTINGS);
    expect(store.persistent()).toBe(false);
    expect(() => store.save({ ...DEFAULT_SETTINGS, keepScreenOn: true })).not.toThrow();
  });

  it('stops saving after a refused write and does not throw', () => {
    const kv = new MemoryStore();
    let full = false;
    const quota: KeyValueStore = {
      get: kv.get,
      set: (k, v) => {
        if (full) throw new DOMException('full', 'QuotaExceededError');
        kv.set(k, v);
      },
      remove: kv.remove,
    };
    const store = openSettingsStore(quota);
    full = true;
    store.save({ ...DEFAULT_SETTINGS, keepScreenOn: true });
    expect(store.persistent()).toBe(false);
  });
});

describe('step 33 labels and value texts', () => {
  it('stores the texts of the Settings page as the settings', () => {
    const doc: Record<string, unknown> = {};
    const rows: [string, string][] = [
      ['Coordinates', 'Degrees, minutes, seconds'],
      ['Keep screen on', 'on'],
      ['Start at', 'Alps overview'],
      ['Overlay opacity', '30 %'],
      ['Shade resolution', 'Custom'],
      ['Sun & shade cell', '5 pt'],
      ['Sun & shade step', '10 min'],
      ['Reuse searches for', '1 day'],
      ['Timings', 'on'],
      ['Agreement check', 'off'],
      ['Last view', '46.6863, 7.8632, 12'],
      ['Details', 'expanded'],
      ['First-run hint', 'dismissed'],
    ];
    for (const [label, text] of rows) {
      const name = SETTING_LABELS[label];
      expect(name).toBeDefined();
      doc[name as string] = storedValueOfText(name as keyof Settings, text);
    }
    const s = decodeSettings(encodeDocument(doc));
    expect(s).toEqual({
      ...DEFAULT_SETTINGS,
      coordinates: 'Degrees, minutes, seconds',
      keepScreenOn: true,
      startAt: 'Alps overview',
      overlayOpacityPercent: 30,
      shadeResolution: 'Custom',
      customCellPt: 5,
      customStepMin: 10,
      reuseSearches: '1 day',
      debugTimings: true,
      lastView: { lat: 46.6863, lon: 7.8632, zoom: 12 },
      detailsExpanded: true,
      hintDismissed: true,
    });
    for (const [label, text] of rows) {
      const name = SETTING_LABELS[label] as keyof Settings;
      if (name !== 'lastView') expect(textOfValue(name, s[name])).toBe(text);
    }
  });

  it('stores a value that is not allowed as written, and `unreadable` as something of another type', () => {
    expect(storedValueOfText('overlayOpacityPercent', '65 %')).toBe(65);
    expect(storedValueOfText('coordinates', 'Mercator')).toBe('Mercator');
    expect(storedValueOfText('keepScreenOn', 'maybe')).toBe('maybe');
    expect(storedValueOfText('startAt', 'unreadable')).toBe(UNREADABLE_VALUE);
    const s = decodeSettings(encodeDocument({ coordinates: 'Mercator', startAt: UNREADABLE_VALUE }));
    expect([s.coordinates, s.startAt]).toEqual(['Decimal', 'Last view']);
  });

  it('SET-15: the reuse periods', () => {
    expect(REUSE_SEARCHES_OPTIONS.map(reuseSearchesMs)).toEqual([
      3_600_000, 86_400_000, 604_800_000, 2_592_000_000, 31_536_000_000,
    ]);
  });
});
