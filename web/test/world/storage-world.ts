/**
 * The site's storage in the e2e build (STEPS.md 4.5, steps 33–36, 40–42): the browser's real
 * `localStorage` and IndexedDB, behind a fault layer (refused storage, a failing removal), cleared
 * and seeded before the app starts with the app's own codecs.
 */
import type { PlaceRow, StorageSeed } from '../../src/e2e/test-api';
import { SETTINGS_KEY, encodeDocument, readDocumentValues } from '../../src/core/settings/codec';
import { SETTING_LABELS, storedValueOfText } from '../../src/core/settings/labels';
import { PLACES_DB_NAME, createIdbPlacesStore } from '../../src/ports/places-idb';
import type { KeyValueStore, PlacesStore, SavedPlace } from '../../src/ports/storage';
import type { Work } from '../../src/ports/work';

function refusal(): DOMException {
  return new DOMException('The browser refuses storage for this site.', 'SecurityError');
}

/** `localStorage`, or a store that refuses every access as a browser with blocked site data does. */
export function worldKeyValueStore(refused: boolean): KeyValueStore {
  if (refused) {
    return {
      get: () => {
        throw refusal();
      },
      set: () => {
        throw refusal();
      },
      remove: () => {
        throw refusal();
      },
    };
  }
  return {
    get: (key) => window.localStorage.getItem(key),
    set: (key, value) => window.localStorage.setItem(key, value),
    remove: (key) => window.localStorage.removeItem(key),
  };
}

export interface PlacesFaults {
  /** Step 41: the next removal of the saved places fails. */
  failNextRemoval: boolean;
}

/**
 * The app's IndexedDB store, on an IndexedDB that refuses to open where the world says so (step 40),
 * with step 41's failing removal: the next `clear` fails as a failed transaction would.
 */
export function worldPlacesStore(refused: boolean, faults: PlacesFaults, work: Work): PlacesStore {
  const factory = (): IDBFactory => {
    if (refused) throw refusal();
    return window.indexedDB;
  };
  const store = createIdbPlacesStore(factory, work);
  return {
    load: () => store.load(),
    saveAnswer: (answer, places) => store.saveAnswer(answer, places),
    clear: () => {
      if (faults.failNextRemoval) {
        faults.failNextRemoval = false;
        return Promise.resolve('failed');
      }
      return store.clear();
    },
  };
}

/** Step 42: the site's data are cleared while the app is closed. */
export async function clearSiteData(work: Work): Promise<void> {
  window.localStorage.clear();
  await work.track(
    'world: clearing the site data',
    new Promise<void>((resolve, reject) => {
      const request = window.indexedDB.deleteDatabase(PLACES_DB_NAME);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error ?? new Error('deleteDatabase failed'));
      request.onblocked = () => resolve();
    }),
  );
}

/** SRCH-11: an empty or blank value counts as missing. */
function present(value: string | undefined): string | undefined {
  return value === undefined || value.trim() === '' ? undefined : value;
}

/**
 * A saved place as the app saves a Photon result (SRCH-20). The search feature's parser of
 * Photon's answers is meant to produce the same; until it exists this is the codec of record.
 */
export function savedPlaceOfRow(row: PlaceRow, receivedAt: number): SavedPlace {
  const fields = {
    name: present(row.name),
    street: present(row.street),
    housenumber: present(row.housenumber),
    osmKey: present(row.key),
    osmValue: present(row.value),
    type: present(row.type),
    city: present(row.city),
    county: present(row.county),
    state: present(row.state),
    countrycode: present(row.countrycode),
  };
  const place: Record<string, unknown> = { key: row.osm, lat: row.lat, lon: row.lon, receivedAt };
  for (const [name, value] of Object.entries(fields)) if (value !== undefined) place[name] = value;
  if (row.extent !== undefined) place.extent = [...row.extent];
  return place as unknown as SavedPlace;
}

/** Puts the seed into the site's storage over what is stored (later rows win). */
export async function applySeed(seed: StorageSeed, work: Work): Promise<void> {
  if (seed.settingsUnreadable === true) {
    window.localStorage.setItem(SETTINGS_KEY, '{"v":1,"values":');
  }
  if (seed.settings !== undefined && seed.settings.length > 0) {
    const values = readDocumentValues(window.localStorage.getItem(SETTINGS_KEY)) ?? {};
    for (const { setting, value } of seed.settings) {
      const name = SETTING_LABELS[setting];
      if (name === undefined) throw new Error(`step 33: no stored setting is called ${setting}`);
      values[name] = storedValueOfText(name, value);
    }
    window.localStorage.setItem(SETTINGS_KEY, encodeDocument(values));
  }
  if (seed.savedAnswers !== undefined) {
    const store = createIdbPlacesStore(() => window.indexedDB, work);
    for (const answer of seed.savedAnswers) {
      const places = answer.places.map((row) => savedPlaceOfRow(row, answer.receivedAt));
      const saved = await store.saveAnswer(
        {
          text: answer.text,
          lat: answer.rounded.lat,
          lon: answer.rounded.lon,
          receivedAt: answer.receivedAt,
          places: places.map((p) => p.key),
        },
        places,
      );
      if (!saved) throw new Error('step 36: the saved answer could not be written to IndexedDB');
    }
  }
}
