// The website's entry (WEB-2, WEB-9, UI-1 to UI-9): the map screen at every page load, the pages
// with their history entries, Escape (WEB-11), the network and visibility events, the wake lock
// (SET-7), and the test hooks of SEAMS.md (window.__sunshineTest).

import '@fontsource-variable/atkinson-hyperlegible-next/wght.css';
import '@fontsource-variable/atkinson-hyperlegible-mono/wght.css';
import './ui/styles.css';
import { App, type Page } from './app/app';
import { elevationReadLog } from './app/debug';
import { chosenZoom, type Entry } from './app/places';
import { SearchService } from './app/search';
import { WakeLock, wakeLockAvailable } from './app/wakelock';
import { HORIZON_TEST_PROFILE } from './app/test-horizon';
import { dateOf, instantOfWall, wallOf } from './core/time';
import { clockDialog, dateDialog, openDialog } from './ui/dialogs';
import { MapScreen } from './ui/map-screen';
import { mapTileLimiter } from './ui/map-view';
import { resetMeasure } from './ui/text';
import { overlayFactory } from './ui/overlay-factory';
import { CustomPage } from './ui/pages/custom-page';
import { SearchPage } from './ui/pages/search-page';
import { SettingsPage } from './ui/pages/settings-page';
import pkg from '../package.json';

interface TestConfig {
  versionName?: string | null;
  screenReader?: boolean;
  horizon?: unknown;
}

const config = (): TestConfig => ((window as unknown as { __SUNSHINE_TEST_CONFIG__?: TestConfig }).__SUNSHINE_TEST_CONFIG__ ?? {}) as TestConfig;

const root = document.getElementById('app')!;
const app = new App();
app.screenReader = !!config().screenReader;
const wake = new WakeLock();

const screen = new MapScreen(
  app,
  {
    openSettings: () => openPage('settings'),
    openSearch: () => openPage('search'),
    openDateDialog: () => {
      const d = dateOf(app.selectedTime, app.zone);
      dateDialog(root, `${String(d.year).padStart(4, '0')}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`, (v) => {
        const [y, m, dd] = v.split('-').map(Number);
        const w = wallOf(app.selectedTime, app.zone);
        app.setSelectedTime(instantOfWall({ year: y, month: m, day: dd }, w.hour, w.minute, 0, app.zone));
      });
    },
    openClockDialog: () => {
      const w = wallOf(app.selectedTime, app.zone);
      clockDialog(root, `${String(w.hour).padStart(2, '0')}:${String(w.minute).padStart(2, '0')}`, (v) => {
        const [h, m] = v.split(':').map(Number);
        app.setSelectedTime(instantOfWall(dateOf(app.selectedTime, app.zone), h, m, 0, app.zone));
      });
    },
  },
  overlayFactory,
);
root.append(screen.el);
screen.map.resize();

// The test seam of the horizon (STEPS.md "Steps: test seams"): a replaced horizon computation.
screen.point.horizonOverride = (lat, lon) => {
  const hz = config().horizon;
  return hz ? HORIZON_TEST_PROFILE(hz, lat, lon) : undefined;
};

const search = new SearchService(
  () => app.s.reuseSearches,
  () => app.online,
  () => {
    searchPage.render();
  },
);

const settingsPage = new SettingsPage({
  app,
  root,
  versionName: config().versionName ?? pkg.version,
  wakeLockAvailable: wakeLockAvailable(),
  onBack: () => history.back(),
  openCustom: () => openPage('custom-resolution'),
  askLocation: async () => {
    const access = await screen.location.readAccess();
    if (access !== 'granted' && access !== 'denied') await screen.location.ask();
  },
  locationAllowed: async () => (await screen.location.readAccess()) === 'granted',
  clearSavedPlaces: () => search.clear(),
});
const customPage = new CustomPage(app, () => history.back());
const searchPage = new SearchPage({
  app,
  service: search,
  onBack: () => history.back(),
  choose: (e) => choose(e),
});
const pages: Record<Exclude<Page, 'map'>, HTMLElement> = {
  settings: settingsPage.el,
  'custom-resolution': customPage.el,
  search: searchPage.el,
};

// ---------------------------------------------------------------------------------------------
// Pages and history (UI-2, WEB-9): each page opened adds a history entry; going back closes it.

const stack: Page[] = ['map'];

function show(page: Page): void {
  const prev = app.page;
  if (prev === 'custom-resolution' && page !== 'custom-resolution') customPage.leave();
  if (prev === 'search' && page !== 'search') search.reset();
  app.page = page;
  for (const [p, el] of Object.entries(pages)) {
    if (p === page) {
      if (!el.isConnected) root.append(el);
    } else el.remove();
  }
  if (page === 'settings') settingsPage.shown(prev === 'map');
  if (page === 'custom-resolution') customPage.shown();
  if (page === 'search') searchPage.opened();
  screen.setVisible(page === 'map');
  updateWake();
  app.changed();
}

function openPage(page: Exclude<Page, 'map'>): void {
  if (app.page === 'map') {
    // The last view is stored when the map is left for a page (MAP-6), and the page works on the
    // area of the map when it was opened (UI-4).
    screen.storeLastView();
    const c = screen.camera();
    app.pageArea = { lat: c.lat, lon: c.lon, zoom: c.zoom, width: window.innerWidth, height: window.innerHeight };
  }
  openDialog()?.cancel();
  stack.push(page);
  history.pushState({ sunshine: stack.length }, '');
  show(page);
}

window.addEventListener('popstate', () => {
  openDialog()?.cancel();
  if (stack.length > 1) stack.pop();
  show(stack[stack.length - 1]);
});

/** A chosen result: the map at the entry, at once (SRCH-27, SRCH-28). */
function choose(e: Entry): void {
  const a = app.pageArea ?? { zoom: screen.camera().zoom, width: window.innerWidth, height: window.innerHeight, lat: 0, lon: 0 };
  const zoom = chosenZoom(e, screen.camera().zoom, a.width, a.height);
  screen.jumpTo(e.lat, e.lon, zoom, true);
  history.back();
}

// Escape closes a dialog, or else the page (WEB-11).
window.addEventListener(
  'keydown',
  (e) => {
    if (e.key !== 'Escape') return;
    const d = openDialog();
    if (d) {
      d.cancel();
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (app.page !== 'map') {
      e.preventDefault();
      e.stopPropagation();
      history.back();
    }
  },
  true,
);

// ---------------------------------------------------------------------------------------------
// Network, visibility and the wake lock.

window.addEventListener('online', () => {
  screen.setOnline(true);
  if (app.page === 'search') searchPage.networkChanged();
});
window.addEventListener('offline', () => {
  screen.setOnline(false);
  if (app.page === 'search') searchPage.networkChanged();
});

function updateWake(): void {
  wake.set(app.s.keepScreenOn && app.page === 'map' && document.visibilityState === 'visible');
}
app.settings.onChange(() => updateWake());

document.addEventListener('visibilitychange', () => {
  const visible = document.visibilityState === 'visible';
  if (!visible) screen.storeLastView();
  void screen.location.setVisible(visible && app.page === 'map');
  screen.overlay.visibilityChanged(visible && app.page === 'map');
  if (visible && app.page === 'settings') void settingsPage.checkAccess();
  updateWake();
});
window.addEventListener('pagehide', () => screen.storeLastView());

void screen.location.setVisible(document.visibilityState === 'visible');
updateWake();

// ---------------------------------------------------------------------------------------------
// Test hooks (SEAMS.md).

let fontsReady = false;
let mapLoaded = false;
void document.fonts.ready.then(async () => {
  await Promise.all([
    document.fonts.load("600 15px 'Atkinson Hyperlegible Next Variable'"),
    document.fonts.load("500 12px 'Atkinson Hyperlegible Mono Variable'"),
  ]).catch(() => {});
  fontsReady = true;
  resetMeasure();
  screen.relayout();
});
screen.map.once('load', () => {
  mapLoaded = true;
});

const moves = { start: 0, end: 0, frames: 0, moving: false };
screen.map.on('movestart', () => {
  moves.start = Date.now();
  moves.end = moves.start;
  moves.frames = 0;
  moves.moving = true;
});
screen.map.on('move', () => {
  moves.frames++;
  moves.end = Date.now();
});
screen.map.on('moveend', () => {
  moves.end = Date.now();
  moves.moving = false;
});

(window as unknown as { __sunshineTest: unknown }).__sunshineTest = {
  firstFrameShown: () => fontsReady && mapLoaded,
  camera: () => {
    const c = screen.camera();
    return { lat: c.lat, lon: c.lon, zoom: c.zoom, bearing: screen.map.getBearing(), pitch: screen.map.getPitch() };
  },
  setCamera: (lat: number, lon: number, zoom: number) => screen.jumpTo(lat, lon, zoom, false),
  lastCameraMove: () => ({ start: moves.start, end: moves.end, frames: moves.frames }),
  mapTilesDrawn: () => screen.view.tilesDrawn(),
  elevationTileReads: () => elevationReadLog.map((r) => r.key),
  /** Diagnostics of the request limiters (not used by the steps). */
  limits: () => {
    const l = mapTileLimiter as unknown as { active: number; waiting: number; slowed: boolean; starts: number[] };
    return { map: { active: l.active, waiting: l.waiting, slowed: l.slowed, starts: l.starts.length }, slowed: app.slowed };
  },
  activity: () => ({
    computing:
      screen.point.horizonStatus === 'computing' ||
      screen.point.altitude.kind === 'loading' ||
      search.busy ||
      moves.moving ||
      screen.overlay.computing(),
    backgroundDay: screen.overlay.backgroundDay(),
    agreementCheck: screen.overlay.agreementCheck(),
  }),
};
