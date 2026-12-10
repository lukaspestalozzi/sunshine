/**
 * The map screen's frame (UI-1, UI-10, UI-14): the map filling the window and the floating elements
 * the shell owns. The map feature draws into `#map` and the panel, toggle and buttons of the other
 * features take their places in the columns.
 */
import { useApp } from '../context';
import { DebugBox } from '../debug/DebugBox';
import { Icon } from '../icons/Icon';
import { SearchPill } from '../search/SearchPill';
import { AttributionButton, AttributionCard, FirstRunHint } from './TopCard';

function SettingsButton() {
  const { navigation } = useApp();
  return (
    <button
      type="button"
      class="round-button"
      data-testid="settings-button"
      data-symbol="settings"
      aria-label="Settings"
      onClick={() => navigation.open('settings')}
    >
      <Icon name="settings" />
    </button>
  );
}

export function MapScreen({ hidden }: { hidden: boolean }) {
  const { topCard } = useApp();
  return (
    <main class="map-screen" data-testid="map-screen" hidden={hidden}>
      <div class="map" data-testid="map" tabIndex={0} aria-label="Map" aria-keyshortcuts="+ -" />
      <div class="top-column">
        <div class="row-1">
          <SearchPill />
          <SettingsButton />
        </div>
        {topCard.hintShown.value && <FirstRunHint />}
        {topCard.cardShown.value && <AttributionCard />}
        <DebugBox />
      </div>
      <div class="bottom-buttons">{topCard.buttonShown.value && <AttributionButton />}</div>
    </main>
  );
}
