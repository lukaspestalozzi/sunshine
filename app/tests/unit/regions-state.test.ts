import { type Signal, signal } from '@preact/signals';
import { beforeEach, describe, expect, test } from 'vitest';
import type { MapView } from '../../src/core/cells';
import { formatPosition } from '../../src/core/coordinates';
import type { Extent } from '../../src/core/map';
import { seenExtent, tilesOf } from '../../src/core/region';
import type { KeptRegion, KeptTiles } from '../../src/platform/port';
import type { Place } from '../../src/state/places';
import { type Cost, isAdded, Regions } from '../../src/state/regions';
import { settings } from '../../src/state/settings';
import { visibleArea } from '../../src/state/view';
import { LAUTERBRUNNEN, phoneAt } from './regions';

const WENGEN = { lat: 46.605, lon: 7.921 };
const BERN = { lat: 46.948, lon: 7.4474 };
const place = (title: string, position: { lat: number; lon: number }): Place => ({ id: title, title, detail: 'village', ...position });
const HERE = phoneAt(LAUTERBRUNNEN, 12);

let kept: { regions: readonly KeptRegion[]; bytes: { map: number; elevation: number; winter: number } };
let change: () => void;
let ranges: unknown;
let steps: Signal<readonly string[]>;
let recent: Signal<readonly Place[]>;
let reads: number;

/** The page with a phone that does at once what it hears, but loads nothing. */
function start(): Regions {
  const store = signal(kept);
  change = () => {
    store.value = kept;
  };
  const put = (regions: readonly KeptRegion[]) => {
    kept = { ...kept, regions };
    change();
  };
  const tiles: Pick<KeptTiles, 'content' | 'addRegion' | 'changeRegion' | 'deleteRegion'> = {
    content: store,
    addRegion: (id, text, wanted) => {
      ranges = wanted;
      put([...kept.regions, { id, text, state: 'waiting', done: 0, all: 900 }]);
    },
    changeRegion: (id, text) => put(kept.regions.map((one) => (one.id === id ? { ...one, text } : one))),
    deleteRegion: (id) => put(kept.regions.filter((one) => one.id !== id)),
  };
  steps = signal<readonly string[]>([]);
  return new Regions(tiles, steps, { places: recent, read: () => reads++ });
}

const open = () => {
  steps.value = ['settings', 'offlineMaps'];
};
const look = (view: MapView) => {
  visibleArea.value = view;
};
const names = (regions: Regions) => regions.list.value.map(({ name }) => name);
const first = (regions: Regions) => regions.list.value[0] as (typeof regions.list.value)[number];

beforeEach(() => {
  kept = { regions: [], bytes: { map: 0, elevation: 0, winter: 0 } };
  recent = signal<readonly Place[]>([]);
  reads = 0;
  ranges = undefined;
  isAdded.value = false;
  settings.coordinates.value = 'Decimal';
  look(HERE);
});

test('STATE-4: a region whose kept text can’t be read is left out, and the others stay', () => {
  const regions = start();
  open();
  regions.add();
  const [good] = kept.regions as [KeptRegion];
  const broken = ['no JSON', '{}', '{"name":"A","area":[1,2]}', '{"name":"A","area":[1,2,3,"4"]}', '{"name":7,"area":[8,47,9,46]}'];
  kept = { ...kept, regions: [...broken.map((text, i) => ({ ...good, id: i + 1, text })), good] };
  change();
  expect(regions.list.value.map(({ id }) => id)).toEqual([good.id]);
});

describe('REG-3: the visible area', () => {
  test('is offered with its name, its size and what it costs', () => {
    recent.value = [place('Lauterbrunnen', LAUTERBRUNNEN)];
    const offer = start().offer.value as Cost;
    expect(offer.name).toBe('Lauterbrunnen');
    expect(offer.widthKm).toBeCloseTo(5.4, 1);
    expect(offer.heightKm).toBeCloseTo(11.7, 1);
    expect(offer.minutes).toBe(2);
    expect(offer.bytes / 2 ** 20).toBeGreaterThan(40);
    expect(offer.bytes / 2 ** 20).toBeLessThan(80);
  });

  test('can be too large, or lie across the 180° meridian', () => {
    const regions = start();
    look(phoneAt(LAUTERBRUNNEN, 10.99));
    expect(regions.offer.value).toBe('too large');
    look(phoneAt(LAUTERBRUNNEN, 11));
    expect(regions.offer.value).toMatchObject({ minutes: 8 });
    look(phoneAt({ lat: 46, lon: 180 }, 12));
    expect(regions.offer.value).toBe('across 180°');
    look(phoneAt({ lat: 46, lon: -180 }, 10));
    expect(regions.offer.value).toBe('too large');
  });

  test('is added once, until the page is opened again', () => {
    const regions = start();
    open();
    regions.add();
    expect(regions.offer.value).toBe('added');
    regions.add();
    expect(regions.list.value).toHaveLength(1);
    expect(ranges).toEqual(tilesOf(seenExtent(HERE) as Extent));
    steps.value = ['settings'];
    open();
    expect(regions.offer.value).toMatchObject({ minutes: 2 });
    regions.add();
    expect(regions.list.value).toHaveLength(2);
    expect(new Set(regions.list.value.map(({ id }) => id)).size).toBe(2);
  });

  test('VIEW-4: stays added when the system has ended the app in the meantime', () => {
    isAdded.value = true;
    const regions = start();
    expect(regions.offer.value).toBe('added');
  });
});

describe('REG-6: the name', () => {
  test('is the place that was last chosen in the area, and stays without it', () => {
    recent.value = [place('Bern', BERN), place('Wengen', WENGEN), place('Lauterbrunnen', LAUTERBRUNNEN)];
    const regions = start();
    regions.add();
    expect(names(regions)).toEqual(['Wengen']);
    recent.value = [];
    settings.coordinates.value = 'Swiss grid LV95';
    expect(names(regions)).toEqual(['Wengen']);
  });

  test('is the centre of the area where no place lies in it, in the format of the settings', () => {
    recent.value = [place('Bern', BERN)];
    const regions = start();
    expect((regions.offer.value as Cost).name).toMatch(/^46\.\d{4}° N, 7\.9091° E$/);
    regions.add();
    expect(names(regions)[0]).toMatch(/^46\.\d{4}° N, 7\.9091° E$/);
    settings.coordinates.value = 'Swiss grid LV95';
    expect(names(regions)[0]).toMatch(/^2'63\d'\d{3}, 1'1\d\d'\d{3}$/);
  });

  test('gets a number where another region has it', () => {
    recent.value = [place('Lauterbrunnen', LAUTERBRUNNEN)];
    const regions = start();
    regions.add();
    open();
    expect(regions.offer.value).toMatchObject({ name: 'Lauterbrunnen 2' });
    regions.add();
    recent.value = [];
    for (let i = 0; i < 2; i++) {
      steps.value = [];
      open();
      regions.add();
    }
    const centre = names(regions)[1] as string;
    expect(names(regions)).toEqual([`${centre} 2`, centre, 'Lauterbrunnen 2', 'Lauterbrunnen']);
  });

  test('asks for the recent places when the page opens', () => {
    start();
    expect(reads).toBe(0);
    open();
    expect(reads).toBe(1);
  });

  test('can be changed, and then stays whatever the format', () => {
    const regions = start();
    regions.add();
    regions.rename(first(regions).id, '  Ski   tour\tMännlichen ');
    expect(names(regions)).toEqual(['Ski tour Männlichen']);
    settings.coordinates.value = 'Swiss grid LV95';
    expect(names(regions)).toEqual(['Ski tour Männlichen']);
  });

  test('stays when the same one, an empty one or only spaces are saved', () => {
    const regions = start();
    regions.add();
    const before = kept.regions[0]?.text;
    for (const name of [names(regions)[0] as string, '', '  \t ']) {
      regions.rename(first(regions).id, name);
      expect(kept.regions[0]?.text).toBe(before);
    }
  });

  test('has at most 60 characters', () => {
    const regions = start();
    regions.add();
    regions.rename(first(regions).id, `${'a'.repeat(59)} b`);
    expect(names(regions)).toEqual(['a'.repeat(59)]);
    regions.rename(first(regions).id, 'ü'.repeat(61));
    expect(names(regions)).toEqual(['ü'.repeat(60)]);
  });

  test('stays when it is longer because a place is called so, and is saved again', () => {
    const long = 'Gemeinschaft der Alphütten von Oberhalb, Unterhalb und Ausserhalb des Waldes';
    recent.value = [place(long, LAUTERBRUNNEN)];
    const regions = start();
    regions.add();
    regions.rename(first(regions).id, long);
    expect(names(regions)).toEqual([long]);
  });

  test('gets a number, too, where the user gives one that another region has', () => {
    const regions = start();
    regions.add();
    steps.value = [];
    open();
    regions.add();
    const [second, one] = regions.list.value.map(({ id }) => id) as [number, number];
    regions.rename(one, 'Tour');
    regions.rename(second, 'Tour');
    expect(names(regions)).toEqual(['Tour 2', 'Tour']);
    // Its own name isn't another region's.
    regions.rename(second, 'Tour 2');
    expect(names(regions)).toEqual(['Tour 2', 'Tour']);
    const centre = formatPosition(LAUTERBRUNNEN, 'Decimal');
    regions.rename(one, centre);
    expect(names(regions)).toEqual(['Tour 2', centre]);
  });
});

describe('REG-6: the list', () => {
  test('has the newest first, and says of each how far it is, in whole per cent and rounded down', () => {
    const regions = start();
    regions.add();
    const [one] = kept.regions as [KeptRegion];
    const at = (done: number, state: KeptRegion['state'] = 'downloading') => {
      kept = { ...kept, regions: [{ ...one, done, all: 1000, state }] };
      change();
      return first(regions).percent;
    };
    expect([at(0), at(9), at(10), at(429), at(999), at(1000), at(1000, 'complete')]).toEqual([0, 0, 1, 42, 99, 99, 100]);
  });

  test('loses a region that is deleted', () => {
    const regions = start();
    regions.add();
    regions.delete(first(regions).id);
    expect(regions.list.value).toEqual([]);
  });

  test('REG-7: a region downloads only while it is loaded', () => {
    const regions = start();
    regions.add();
    const [one] = kept.regions as [KeptRegion];
    const downloads = (['waiting', 'downloading', 'no network', 'no storage', 'no server', 'paused', 'complete'] as const).map((state) => {
      kept = { ...kept, regions: [{ ...one, state }] };
      change();
      return regions.isDownloading.value;
    });
    expect(downloads).toEqual([false, true, false, false, false, false, false]);
  });
});
