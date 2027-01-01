import { computed, type ReadonlySignal, signal } from '@preact/signals';
import { knownZone } from '../core/time';
import { Gate, LIMITS, textOf } from './gate';
import { browserLocator } from './geolocation';
import { windowKeyboard } from './keyboard';
import type { Port, TileSource, Trail } from './port';
import { browserShelves } from './shelves';

/** SRC-1 */
const ADDRESSES: Record<TileSource, (tile: string) => string> = {
  map: (tile) => `https://tile.opentopomap.org/${tile}.png`,
  elevation: (tile) => `https://tiles.mapterhorn.com/${tile}.webp`,
  winter: (tile) => swisstopo('ch.swisstopo.pixelkarte-farbe-winter', `${tile}.jpeg`),
  routes: (tile) => swisstopo('ch.swisstopo-karto.skitouren', `${tile}.png`),
};
const swisstopo = (layer: string, tile: string) => `https://wmts.geo.admin.ch/1.0.0/${layer}/default/current/3857/${tile}`;
const PHOTON = 'https://photon.komoot.io/api/';

/** The website before this one used the names without the number, and what it stored may still be there (AD-10). */
const STATE = 'sunshine2:state';
const SETTINGS = 'sunshine2:settings';

/** The website sends its requests itself, through one gate per server and tab (AD-4). */
export function website(): Port {
  const ofSwisstopo = new Gate(LIMITS.swisstopo);
  const gates = {
    map: new Gate(LIMITS.map),
    elevation: new Gate(LIMITS.elevation),
    winter: ofSwisstopo,
    routes: ofSwisstopo,
    search: new Gate(LIMITS.search),
  };
  const isOnline = signal(navigator.onLine);
  for (const change of ['online', 'offline']) {
    window.addEventListener(change, () => {
      isOnline.value = navigator.onLine;
    });
  }
  return {
    tile: (source, z, x, y, signal) => gates[source].get(ADDRESSES[source](`${z}/${x}/${y}`), signal),
    search: async (question, signal) => textOf(await gates.search.get(`${PHOTON}?${question}`, signal)),
    shelves: browserShelves(),
    start: { isLaunch: true, kept: read(STATE) },
    keep: (state) => write(STATE, state),
    settings: read(SETTINGS),
    keepSettings: (settings) => write(SETTINGS, settings),
    followSettings: (take) => {
      window.addEventListener('storage', ({ key, newValue }) => {
        // Without a key, the whole storage was cleared.
        if (key === SETTINGS || key === null) take(newValue);
      });
    },
    trail: historyTrail(),
    keyboard: windowKeyboard(),
    locator: browserLocator(),
    // A browser doesn't tell.
    isReadAloud: signal(false),
    timeZone: browserZone(),
    keepScreenOn: navigator.wakeLock && screenLock(navigator.wakeLock),
    isOnline,
    isSlowed: computed(() => Object.values(gates).some((gate) => gate.isSlowed.value)),
  };
}

/** The browser's time zone, read again whenever the page is seen again (CLOCK-1). */
function browserZone(): ReadonlySignal<string> {
  const read = () => knownZone(new Intl.DateTimeFormat().resolvedOptions().timeZone);
  const zone = signal(read());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') zone.value = read();
  });
  return zone;
}

/** The pages are entries of the browser's history, so that the browser's back closes them (SITE-3). */
function historyTrail(): Trail {
  const steps = signal<readonly string[]>([]);
  let isGoingBack = false;
  /** What opens as soon as the browser has gone back to the first entry of a page. */
  let next: readonly string[] | undefined;
  window.addEventListener('popstate', ({ state }) => {
    isGoingBack = false;
    if (next) history.replaceState(next, '');
    steps.value = next ?? state ?? [];
    next = undefined;
  });
  // After a reload, which is a launch, the browser still stands at the page that was open.
  if (history.state?.length) history.go(-history.state.length);
  /** The browser takes a moment. A second tap in it must not leave the website. */
  const leave = (count: number) => {
    if (isGoingBack || steps.peek().length === 0) return;
    isGoingBack = true;
    history.go(-count);
  };
  return {
    steps,
    open: (step) => {
      steps.value = [...steps.peek(), step];
      history.pushState(steps.peek(), '');
    },
    back: () => leave(1),
    close: () => leave(steps.peek().length),
    replace: (step) => {
      if (isGoingBack) return;
      const deeper = steps.peek().length - 1;
      steps.value = [step];
      if (deeper === 0) {
        history.replaceState([step], '');
      } else {
        isGoingBack = true;
        next = [step];
        history.go(-deeper);
      }
    },
  };
}

/**
 * The browser ends the lock whenever the page is hidden, or for reasons of its own. It is asked again when the page is
 * seen again. It may also refuse the lock, and Safari does so until the first tap or key. In both cases the next tap or key
 * asks again.
 */
function screenLock(wakeLock: WakeLock): (isOn: boolean) => void {
  let isWanted = false;
  let lock: Promise<WakeLockSentinel | undefined> | undefined;
  const update = () => {
    if (isWanted && document.visibilityState === 'visible') {
      if (lock) return;
      const asked = wakeLock.request('screen').then(
        (held) => {
          // When the browser ends it by itself, the next tap or key asks again.
          held.addEventListener('release', () => {
            if (lock === asked) lock = undefined;
          });
          return held;
        },
        () => {
          lock = undefined;
          return undefined;
        },
      );
      lock = asked;
    } else {
      lock?.then((held) => held?.release());
      lock = undefined;
    }
  };
  for (const moment of ['visibilitychange', 'pointerup', 'keydown']) document.addEventListener(moment, update);
  return (isOn) => {
    isWanted = isOn;
    update();
  };
}

const read = (name: string) => whereAllowed(() => localStorage?.getItem(name)) ?? null;
const write = (name: string, value: string) => {
  whereAllowed(() => localStorage?.setItem(name, value));
};

/**
 * A browser may refuse the storage, have no room left, or give no storage at all, as a web view in another app. The
 * website then works without it (STATE-4).
 */
function whereAllowed<T>(use: () => T): T | undefined {
  try {
    return use();
  } catch (error) {
    if (error instanceof DOMException) return undefined;
    throw error;
  }
}
