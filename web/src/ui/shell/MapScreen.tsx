/**
 * The map screen's frame (UI-1, UI-10, UI-14): the map filling the window and the floating elements
 * the shell owns. The map feature draws into `#map` and the panel, toggle and buttons of the other
 * features take their places in the columns.
 *
 * Placeholders until their features exist (each feature replaces its own): the search pill shows the
 * decimal coordinates of MAP-10 only, without the other formats.
 */
import { useApp } from '../context';
import { Icon } from '../icons/Icon';
import { SunPanel } from '../panel/SunPanel';
import { SunLine } from '../sun-line/SunLine';
import { AttributionButton, AttributionCard, FirstRunHint } from './TopCard';

function decimalCoordinates(lat: number, lon: number): string {
  const wrapped = ((((lon + 180) % 360) + 360) % 360) - 180;
  const part = (v: number, pos: string, neg: string) => `${Math.abs(v).toFixed(4)}° ${v < 0 ? neg : pos}`;
  return `${part(lat, 'N', 'S')}, ${part(wrapped, 'E', 'W')}`;
}

function SearchPill() {
  const { camera, navigation } = useApp();
  const { lat, lon } = camera.value;
  return (
    <button type="button" class="search-pill" data-testid="coordinates-label" onClick={() => navigation.open('search')}>
      <span data-testid="coordinates-search-icon" role="img" aria-label="Search places">
        <Icon name="search" />
      </span>
      <span data-testid="coordinates-text">{decimalCoordinates(lat, lon)}</span>
    </button>
  );
}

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
      <div class="map" data-testid="map" tabIndex={0} aria-label="Map" aria-keyshortcuts="+ -">
        <SunLine />
      </div>
      <div class="top-column">
        <div class="row-1">
          <SearchPill />
          <SettingsButton />
        </div>
        {topCard.hintShown.value && <FirstRunHint />}
        {topCard.cardShown.value && <AttributionCard />}
      </div>
      <div class="bottom-dock">
        <div class="bottom-buttons">{topCard.buttonShown.value && <AttributionButton />}</div>
        <SunPanel />
      </div>
    </main>
  );
}
