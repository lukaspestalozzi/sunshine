/**
 * The map screen's frame (UI-1, UI-10 to UI-25): the map filling the window and the floating elements
 * over it, each in a slot that the layout controller places (layout-controller.ts, ui/layout.ts).
 *
 * The slots (`[data-slot]`) and what fills them: `row1` the search pill and the Settings button;
 * `toggle` the overlay toggle; `status` the status card; `notice` the offline or slowed notice;
 * `card` the first-run hint or the attribution card; `debug` the debug box; `panel` the information
 * panel (`#sun-panel`), with the buttons (the attribution button and the location button) above it
 * (compact) or at the right column's bottom (wide), and the transient notices (UI-22). The map's
 * marks are the position dot with its accuracy circle (ui/location), then the sun line (ui/sun-line).
 * The toggle and the status card are the overlay feature's (ui/overlay).
 */
import type { RefObject } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { useApp } from '../context';
import { DebugBox } from '../debug/DebugBox';
import { LocationButton } from '../location/LocationButton';
import { LocationNotice } from '../location/LocationNotice';
import { PositionMarks } from '../location/PositionMarks';
import { MapView } from '../map/MapView';
import { SearchPill } from '../search/SearchPill';
import { LayoutController } from './layout-controller';
import './map-screen.css';
import { OverlayToggle, StatusCard } from '../overlay/OverlayControls';
import { SunPanel } from '../panel/SunPanel';
import { SunLine } from '../sun-line/SunLine';
import { MapNotice } from './MapNotice';
import { SettingsButton } from './SettingsButton';
import { AttributionButton, AttributionCard, FirstRunHint } from './TopCard';

/** The top card; one that leaves while it holds the focus hands it to the attribution button. */
function TopCard({ focusNext }: { focusNext: RefObject<HTMLElement | null> }) {
  const { topCard } = useApp();
  if (topCard.hintShown.value) return <FirstRunHint focusNext={focusNext} />;
  if (topCard.cardShown.value) return <AttributionCard focusNext={focusNext} />;
  return null;
}

function Buttons({ attributionButton }: { attributionButton: RefObject<HTMLButtonElement | null> }) {
  const { topCard } = useApp();
  return (
    <div class="buttons-row">
      {topCard.buttonShown.value && <AttributionButton buttonRef={attributionButton} />}
      <LocationButton />
    </div>
  );
}

export function MapScreen({ hidden }: { hidden: boolean }) {
  const app = useApp();
  const screenRef = useRef<HTMLElement>(null);
  const safeRef = useRef<HTMLDivElement>(null);
  const floatingRef = useRef<HTMLDivElement>(null);
  const attributionButton = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const screen = screenRef.current;
    const safeArea = safeRef.current;
    const floating = floatingRef.current;
    if (screen === null || safeArea === null || floating === null) return;
    const controller = new LayoutController({ screen, safeArea, floating }, app.ports.work, (hasRoom) =>
      app.topCard.setTopCardRoom(hasRoom),
    );
    controller.update();
    return () => controller.dispose();
  }, [app]);
  return (
    // Marked itself: its visible bounds are its own box, not those of a control marked inside it.
    <main class="map-screen" data-testid="map-screen" data-visible-bounds ref={screenRef} hidden={hidden}>
      <MapView
        marks={
          <>
            <PositionMarks />
            <SunLine />
          </>
        }
      />
      <div class="safe-area-probe" ref={safeRef} aria-hidden="true" />
      <div class="floating" ref={floatingRef}>
        <div class="slot row-1" data-slot="row1">
          <SearchPill />
          <SettingsButton />
        </div>
        <div class="slot" data-slot="toggle">
          <OverlayToggle />
        </div>
        <div class="slot" data-slot="status">
          <StatusCard />
        </div>
        <div class="slot" data-slot="notice">
          <MapNotice />
        </div>
        <div class="slot" data-slot="card">
          <TopCard focusNext={attributionButton} />
        </div>
        <div class="slot" data-slot="debug">
          <DebugBox />
        </div>
        <div class="panel-slot" data-slot="panel">
          <Buttons attributionButton={attributionButton} />
          <SunPanel />
          <div class="transient-notices" data-slot-part="transient-notices">
            <LocationNotice />
          </div>
        </div>
      </div>
    </main>
  );
}
