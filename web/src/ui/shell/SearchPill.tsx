/**
 * Row 1 of the map screen (UI-12, UI-14, MAP-9, MAP-10): the search pill with the search icon and
 * the selected location's coordinates in the chosen format, updated at every camera change, and
 * the Settings button at the row's right end. Coordinates that do not fit wrap after the comma; a
 * half that still does not fit wraps like other text; they are never cut off.
 */
import type { CoordinateFormat } from '../../core/geo';
import { coordinatesText } from '../../core/geo';
import type { Settings } from '../../core/settings/schema';
import { wrapLongitude } from '../../app/camera';
import { useApp } from '../context';
import { Icon } from '../icons/Icon';

const FORMATS: Readonly<Record<Settings['coordinates'], CoordinateFormat>> = {
  Decimal: 'decimal',
  'Degrees, minutes, seconds': 'dms',
  'Swiss grid LV95': 'lv95',
};

export function SearchPill() {
  const { camera, navigation, settings } = useApp();
  const { lat, lon } = camera.value;
  const text = coordinatesText(lat, wrapLongitude(lon), FORMATS[settings.value.coordinates]);
  const comma = text.indexOf(', ');
  return (
    <button type="button" class="search-pill" data-testid="coordinates-label" onClick={() => navigation.open('search')}>
      <span data-testid="coordinates-search-icon" role="img" aria-label="Search places">
        <Icon name="search" size={20} />
      </span>
      <span class="coordinates" data-testid="coordinates-text">
        <span class="coordinates-half">{text.slice(0, comma + 1)}</span>{' '}
        <span class="coordinates-half">{text.slice(comma + 2)}</span>
      </span>
    </button>
  );
}

export function SettingsButton() {
  const { navigation } = useApp();
  return (
    <button
      type="button"
      class="square-button"
      data-testid="settings-button"
      data-symbol="settings"
      aria-label="Settings"
      onClick={() => navigation.open('settings')}
    >
      <Icon name="settings" />
    </button>
  );
}

/** MAP-12, UI-44: the offline notice, or on the website the slowed notice; the offline one wins. */
export function MapNotice() {
  const { online, slowed } = useApp();
  if (!online.value) {
    return (
      <p class="map-notice" data-testid="offline-notice" role="status">
        You are offline. Map tiles may be missing.
      </p>
    );
  }
  if (slowed.value) {
    return (
      <p class="map-notice" data-testid="slowed-notice" role="status">
        Loading slowed to spare the free map servers.
      </p>
    );
  }
  return null;
}
