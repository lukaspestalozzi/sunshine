// The map screen: the map and the elements that float over it (VIEW-1, VIEW-10, VIEW-11; D4.11).
// A stub of package 04: every element of the screen in a plain stack, each shown while the
// services say so. Package 25 writes the layout.

import type { JSX } from 'preact';
import { useApp } from '../look/context.ts';
import { MapView } from '../map/MapView.tsx';
import { SunPanel } from '../panel/SunPanel.tsx';
import { Attribution } from './Attribution.tsx';
import { DebugBox } from './DebugBox.tsx';
import { FirstRunHint } from './FirstRunHint.tsx';
import { LocationButton } from './LocationButton.tsx';
import { LocationNotice } from './LocationNotice.tsx';
import { OfflineNotice } from './OfflineNotice.tsx';
import { OverlayToggle } from './OverlayToggle.tsx';
import { SearchPill } from './SearchPill.tsx';
import { SettingsButton } from './SettingsButton.tsx';
import { SlowedNotice } from './SlowedNotice.tsx';
import { StatusCard } from './StatusCard.tsx';

export function MapScreen(): JSX.Element {
  const { connectivity, location, overlay, scheduler, settings } = useApp();
  const online = connectivity.online.value;
  const on = overlay.on.value;
  const s = settings.values.value;
  // VIEW-12: the hint shows until `Got it`, and hides while `Sun & shade` is selected.
  const hint = !settings.kept.value.hintDismissed && !on;
  const debug = s.debugTimings || s.debugTiles || s.debugDayState || s.debugAgreement;
  return (
    <main data-testid="map-screen">
      <MapView />
      <SearchPill />
      <SettingsButton />
      <OverlayToggle />
      {on && <StatusCard />}
      {!online && <OfflineNotice />}
      {online && scheduler.slowed.value && <SlowedNotice />}
      {hint ? <FirstRunHint /> : <Attribution />}
      {debug && <DebugBox />}
      {location.notice.value !== null && <LocationNotice />}
      <SunPanel />
      <LocationButton />
    </main>
  );
}
