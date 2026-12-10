/**
 * The place search of a launch (3.10): saved places and answers loaded once in the background, one
 * session per opening of the Search page with the area of the map when the pill was tapped (UI-4),
 * and choosing a result (SRCH-27): the map jumps to the entry's position and zoom (SRCH-28) before
 * the map screen returns, so that its first frame is already there, without an animated move; the
 * jump counts as the user moving the map (MAP-5), so the start move of `My location` does not
 * follow it.
 */
import type { ReadonlySignal } from '@preact/signals';
import type { Entry } from '../core/search';
import { chosenZoom } from '../core/search';
import type { Settings } from '../core/settings/schema';
import { reuseSearchesMs } from '../core/settings/schema';
import type { Clock } from '../ports/clock';
import type { PlacesStore } from '../ports/storage';
import type { NetworkService } from '../services/net/network';
import type { SavedSearch } from '../services/search/saved-search';
import { createSavedSearch } from '../services/search/saved-search';
import type { SearchArea, SearchSession } from '../services/search/search-session';
import { createSearchSession } from '../services/search/search-session';
import type { CameraView } from './camera';
import type { MapState } from './map';
import type { Navigation } from './navigation';

export interface SearchFeature {
  readonly saved: SavedSearch;
  /** UI-4: the area of the page about to open, taken when the pill is tapped. */
  prepare(area: SearchArea): void;
  /** A session for the page that opens now: the prepared area, else `fallback()`. */
  openSession(fallback: () => SearchArea): SearchSession;
  /** SRCH-27: shows the map at the entry and leaves the page. */
  choose(entry: Entry, session: SearchSession): void;
}

export interface SearchFeatureDeps {
  readonly clock: Clock;
  readonly places: PlacesStore;
  readonly network: NetworkService;
  readonly settings: ReadonlySignal<Settings>;
  readonly online: ReadonlySignal<boolean>;
  readonly map: Pick<MapState, 'jumpTo'>;
  readonly navigation: Pick<Navigation, 'back'>;
}

export function createSearchFeature(deps: SearchFeatureDeps): SearchFeature {
  const saved = createSavedSearch(deps.places);
  let prepared: SearchArea | null = null;

  return {
    saved,
    prepare(area) {
      prepared = area;
    },
    openSession(fallback) {
      const area = prepared ?? fallback();
      prepared = null;
      return createSearchSession({
        clock: deps.clock,
        network: deps.network,
        saved,
        online: deps.online,
        reuseMs: () => reuseSearchesMs(deps.settings.peek().reuseSearches),
        area,
      });
    },
    choose(entry, session) {
      const { area } = session;
      const view: CameraView = {
        lat: entry.lat,
        lon: entry.lon,
        zoom: chosenZoom(entry, area.zoom, area.widthPt, area.heightPt),
      };
      session.dispose();
      deps.map.jumpTo(view, true);
      deps.navigation.back();
    },
  };
}
