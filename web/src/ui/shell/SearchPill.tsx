/**
 * Row 1 of the map screen (UI-12, UI-14): the Settings button at the row's right end, beside the
 * search pill (ui/search/SearchPill.tsx, which shows the coordinates of MAP-9 and MAP-10); and the
 * map's notice below row 1.
 */
import { useApp } from '../context';
import { Icon } from '../icons/Icon';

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
