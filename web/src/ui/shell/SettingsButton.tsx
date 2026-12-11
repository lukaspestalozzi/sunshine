/**
 * Row 1's Settings button (UI-12, UI-14), at the row's right end beside the search pill
 * (ui/search/SearchPill.tsx, which shows the coordinates of MAP-9 and MAP-10).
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
