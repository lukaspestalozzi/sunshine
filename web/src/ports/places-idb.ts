/**
 * Saved places and saved answers in IndexedDB (SRCH-20, WEB-10, architecture section 8), for both
 * builds: the factory is passed in, so this module touches no global, and the e2e build puts its
 * fault layer around the store it returns.
 *
 * Database `sunshine`, version 1: `places` (key path `key`, e.g. `N31664302`) and `answers` (key
 * path `id`, the normalized text and the rounded crosshair). Failures never reach the caller as
 * exceptions: refused storage (private browsing, blocked site data) reads as empty and saves
 * nothing, so that the search works without saved data (WEB-10). Given a clock, a database that
 * does not open within OPEN_TIMEOUT_MS reads as empty and saves nothing too, but its removal fails
 * (SRCH-29): a slow open is no refusal, the places may still be there (architecture D65).
 */
import type { Clock, TimerHandle } from './clock';
import type { PlacesStore, SavedAnswer, SavedPlace, SavedSearchData } from './storage';
import { savedAnswerKey } from './storage';
import type { Work } from './work';

export const PLACES_DB_NAME = 'sunshine';
const DB_VERSION = 1;
const PLACES = 'places';
const ANSWERS = 'answers';

interface AnswerRecord extends SavedAnswer {
  readonly id: string;
}

const EMPTY: SavedSearchData = Object.freeze({ places: [], answers: [] });

/** D65: the search and `Clear saved places` wait this long at most for the database to open. */
export const OPEN_TIMEOUT_MS = 3000;

/** Opening failed in a way that means the browser refuses storage for the site. */
class StorageRefused extends Error {
  override readonly name = 'StorageRefused';
}

export function createIdbPlacesStore(factory: () => IDBFactory, work: Work, clock?: Clock): PlacesStore {
  let db: IDBDatabase | null = null;
  let opening: Promise<IDBDatabase> | null = null;

  function open(): Promise<IDBDatabase> {
    if (db !== null) return Promise.resolve(db);
    opening ??= new Promise<IDBDatabase>((resolve, reject) => {
      let timer: TimerHandle | null = null;
      const settled = () => {
        if (timer !== null) clock?.clearTimeout(timer);
        timer = null;
      };
      let request: IDBOpenDBRequest;
      try {
        request = factory().open(PLACES_DB_NAME, DB_VERSION);
      } catch (error) {
        reject(new StorageRefused(String(error)));
        return;
      }
      // An open that never settles (another tab blocking it, a browser that leaves it pending) must
      // not leave the search and `Clear saved places` waiting without end. It is no refusal: the
      // saved data may be there, so a removal fails. A late success keeps the database for the next call.
      if (clock !== undefined) {
        timer = clock.setTimeout(() => {
          timer = null;
          reject(new Error('the database did not open in time'));
        }, OPEN_TIMEOUT_MS);
      }
      request.onupgradeneeded = () => {
        const upgrading = request.result;
        if (!upgrading.objectStoreNames.contains(PLACES)) upgrading.createObjectStore(PLACES, { keyPath: 'key' });
        if (!upgrading.objectStoreNames.contains(ANSWERS)) upgrading.createObjectStore(ANSWERS, { keyPath: 'id' });
      };
      request.onsuccess = () => {
        settled();
        const opened = request.result;
        // Another tab deleting or upgrading the database must not be blocked by this one.
        opened.onversionchange = () => {
          opened.close();
          if (db === opened) db = null;
        };
        opened.onclose = () => {
          if (db === opened) db = null;
        };
        db = opened;
        resolve(opened);
      };
      request.onerror = () => {
        settled();
        reject(new StorageRefused(String(request.error)));
      };
    }).finally(() => {
      opening = null;
    });
    return opening;
  }

  function run<T>(mode: IDBTransactionMode, body: (tx: IDBTransaction) => () => T): Promise<T> {
    return open().then(
      (database) =>
        new Promise<T>((resolve, reject) => {
          const tx = database.transaction([PLACES, ANSWERS], mode);
          const result = body(tx);
          tx.oncomplete = () => resolve(result());
          tx.onerror = () => reject(tx.error ?? new Error('transaction failed'));
          tx.onabort = () => reject(tx.error ?? new Error('transaction aborted'));
        }),
    );
  }

  return {
    load() {
      const reading = run('readonly', (tx) => {
        const places = tx.objectStore(PLACES).getAll();
        const answers = tx.objectStore(ANSWERS).getAll();
        return () => ({
          places: (places.result as unknown[]).filter(isSavedPlace),
          answers: (answers.result as unknown[]).filter(isAnswerRecord).map(toSavedAnswer),
        });
      }).catch(() => EMPTY);
      return work.track('storage: load saved places', reading);
    },

    saveAnswer(answer, places) {
      const saving = run('readwrite', (tx) => {
        const placeStore = tx.objectStore(PLACES);
        for (const place of places) placeStore.put(place);
        const record: AnswerRecord = { ...answer, places: [...answer.places], id: answerId(answer) };
        tx.objectStore(ANSWERS).put(record);
        return () => true;
      }).catch(() => false);
      return work.track('storage: save an answer', saving);
    },

    clear() {
      const clearing = run('readwrite', (tx) => {
        tx.objectStore(PLACES).clear();
        tx.objectStore(ANSWERS).clear();
        return () => 'cleared' as const;
      }).catch((error: unknown) => (error instanceof StorageRefused ? ('cleared' as const) : ('failed' as const)));
      return work.track('storage: clear saved places', clearing);
    },
  };
}

function answerId(answer: SavedAnswer): string {
  return savedAnswerKey(answer.text, answer.lat, answer.lon);
}

function isSavedPlace(value: unknown): value is SavedPlace {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.key === 'string' &&
    typeof v.lat === 'number' &&
    typeof v.lon === 'number' &&
    typeof v.receivedAt === 'number'
  );
}

function isAnswerRecord(value: unknown): value is AnswerRecord {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === 'string' &&
    typeof v.text === 'string' &&
    typeof v.lat === 'number' &&
    typeof v.lon === 'number' &&
    typeof v.receivedAt === 'number' &&
    Array.isArray(v.places) &&
    v.places.every((p) => typeof p === 'string')
  );
}

function toSavedAnswer(record: AnswerRecord): SavedAnswer {
  return { text: record.text, lat: record.lat, lon: record.lon, receivedAt: record.receivedAt, places: record.places };
}
