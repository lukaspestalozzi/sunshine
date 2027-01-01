import { type ReadonlySignal, useComputed, useSignalEffect } from '@preact/signals';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import { formatPosition } from '../core/coordinates';
import type { Port, Trail } from '../platform/port';
import type { GroundHere } from '../state/altitude';
import type { Maps } from '../state/maps';
import type { MyLocation } from '../state/my-location';
import type { Overlay } from '../state/overlay';
import type { Regions } from '../state/regions';
import type { Result } from '../state/result';
import type { Search } from '../state/search';
import { settings } from '../state/settings';
import type { Sun } from '../state/sun';
import { topPage } from '../state/trail';
import { camera, informationOpen } from '../state/view';
import { box, boxes, measureBoxes } from './boxes';
import { CrosshairLabel } from './CrosshairLabel';
import { CustomResolution } from './CustomResolution';
import { DebugBox } from './DebugBox';
import { ground, hasCardRoom, hasHintRoom, labelPlace } from './ground';
import { Hint } from './Hint';
import { Icon } from './Icon';
import { LayersButton } from './LayersButton';
import { LocationButton } from './LocationButton';
import { isMapOpen, layout, layoutOf } from './layout';
import { MapInformation } from './MapInformation';
import { MapLayers } from './MapLayers';
import { MapView } from './MapView';
import { zoomBy } from './motion';
import { Notice } from './Notice';
import { OfflineMaps } from './OfflineMaps';
import { oneText } from './oneText';
import { OverlaySwitch } from './OverlaySwitch';
import { Panel } from './Panel';
import { drawPicture } from './picture';
import { SearchPage } from './SearchPage';
import { Settings } from './Settings';
import { Sources } from './Sources';
import { SunLine } from './SunLine';
import { texts } from './texts';

interface AppProps {
  readonly port: Port;
  readonly groundHere: GroundHere;
  readonly sun: Sun;
  readonly sunOnSlope: ReadonlySignal<Result<number | null>>;
  readonly overlay: Overlay;
  readonly search: Search;
  readonly location: MyLocation;
  readonly maps: Maps;
  /** Only where the platform keeps tiles. */
  readonly regions: Regions | undefined;
}

export function App({ port, groundHere, sun, sunOnSlope, overlay, search, location, maps, regions }: AppProps) {
  const { trail, keepScreenOn, keptTiles } = port;
  const coordinates = useComputed(() => formatPosition(camera.value, settings.coordinates.value).split(/(?<=,) /));
  const first = useComputed(() => coordinates.value[0]);
  const second = useComputed(() => coordinates.value[1]);
  const grownHeight = useComputed(() => boxes.value.get('search')?.height ?? 0);
  const picture = useMemo(() => drawPicture(sun), [sun]);
  const toggleInformation = () => {
    informationOpen.value = !informationOpen.value;
  };
  const { shape, height: windowHeight, crosshairTop } = layout.value;
  const page = topPage(trail.steps.value);
  // In the wide layout, the search grows out of the pill, and the other pages are a panel beside the map (VIEW-1).
  const isWide = shape === 'wide';
  const isPillGrown = isWide && page === 'search';
  const window = useRef<HTMLElement>(null);
  useLayoutEffect(() => followSize(window.current as HTMLElement), []);
  useLayoutEffect(measureBoxes, [layout.value, labelPlace.value]);
  const isOpen = useMemo(() => isMapOpen(trail), [trail]);
  useSignalEffect(() => keepScreenOn?.(settings.keepScreenOn.value && isOpen.value));
  useWaysBack(trail);
  // In the wide layout the pill and the button are still there while a page is open. Only one page opens from the map.
  const openSearch = () => (page ? trail.replace('search') : trail.open('search'));
  const openSettings = () => {
    if (!page) trail.open('settings');
    else if (page === 'search') trail.replace('settings');
    // From a page further on, it leads back to them.
    else if (page !== 'settings') trail.back();
  };
  const settingsButton = (
    <button
      type="button"
      class="open-settings"
      ref={box('settings')}
      aria-label={texts.settings}
      data-opens="settings"
      onClick={openSettings}
    >
      <Icon name="tune" />
    </button>
  );
  const sources = !maps.hasWinter.value ? 'openTopoMap' : maps.hasOpenTopoMap.value ? 'both' : 'winter';
  return (
    <main
      ref={window}
      class={shape}
      data-panel={isWide && page !== undefined && !isPillGrown}
      data-card-room={hasCardRoom}
      data-sources={sources}
      style={{
        '--window-height': `${windowHeight}px`,
        '--crosshair-top': `${crosshairTop}px`,
        '--label-gap': `${labelPlace.value.gap}px`,
        '--label-height': `${labelPlace.value.height}px`,
        '--ground': `${windowHeight - ground.value.top}px`,
      }}
    >
      <div class="screen" inert={page !== undefined && !isWide}>
        <MapView port={port} overlay={overlay} location={location} maps={maps} />
        <SunLine sun={sun} picture={picture} />
        <svg class="crosshair" ref={box('crosshair')} viewBox="-12 -12 24 24" aria-hidden="true">
          <circle class="halo" r="9" />
          <circle r="9" />
          <circle class="dot" r="2" />
        </svg>
        <div class="room" ref={box('room')}>
          <div class="top">
            <CrosshairLabel ground={groundHere} />
            <div class="head">
              <div
                class="pill"
                ref={box('pill')}
                style={isPillGrown ? { minHeight: `${grownHeight.value}px`, visibility: 'hidden' } : undefined}
              >
                <button type="button" class="open-search" aria-label={texts.searchPlaces} data-opens="search" onClick={openSearch}>
                  <Icon name="search" />
                </button>
                <p class="coordinates" {...oneText}>
                  <span>{first}</span> <span>{second}</span>
                </p>
                {!isWide && settingsButton}
              </div>
              {isWide && settingsButton}
              <div class="column">
                <OverlaySwitch isComputing={overlay.isComputing} />
                <LocationButton location={location} />
                <LayersButton open={() => trail.open('layers')} />
              </div>
              <button
                type="button"
                class="information label"
                ref={box('information')}
                aria-label={texts.mapInformation}
                aria-expanded={informationOpen}
                onClick={toggleInformation}
              >
                {texts.attributions[sources]}
              </button>
              <Notice port={port} overlay={overlay} location={location} maps={maps} />
            </div>
            {informationOpen.value ? (
              <MapInformation maps={maps} />
            ) : (
              !settings.hintDismissed.value && hasHintRoom.value && <Hint />
            )}
            <DebugBox port={port} sun={sun} overlay={overlay} tiles={groundHere.tiles} />
            <button type="button" class="quiet" onClick={() => zoomBy(1)}>
              {texts.zoomIn}
            </button>
            <button type="button" class="quiet" onClick={() => zoomBy(-1)}>
              {texts.zoomOut}
            </button>
          </div>
        </div>
        <Panel port={port} sun={sun} slope={groundHere.slope} sunOnSlope={sunOnSlope} picture={picture} />
      </div>
      {trail.steps.value.includes('layers') && <MapLayers back={trail.back} />}
      <SearchPage port={port} search={search} />
      <Settings port={port} search={search} location={location} regions={regions} />
      {keptTiles && regions && <OfflineMaps port={port} keptTiles={keptTiles} regions={regions} />}
      <CustomResolution trail={trail} />
      <Sources trail={trail} />
    </main>
  );
}

/** The layout follows the size of the window. A panel beside the map doesn't change it. */
function followSize(window: HTMLElement): () => void {
  const observer = new ResizeObserver(() => {
    layout.value = layoutOf(window.clientWidth, window.clientHeight);
  });
  observer.observe(window);
  return () => observer.disconnect();
}

/** Escape goes back (SITE-4), and the focus follows: into the page that opens, and back to what opened it. */
function useWaysBack(trail: Trail): void {
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      // A dialog closes by itself. On the map alone, the browser may leave its full screen.
      if (event.key !== 'Escape' || event.isComposing || trail.steps.peek().length === 0) return;
      if (document.querySelector('dialog[open]')) return;
      // The browser would empty the field of the search.
      event.preventDefault();
      trail.back();
    };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [trail]);

  const steps = trail.steps.value;
  // What the last start left open counts as opened now.
  const before = useRef<readonly string[]>([]);
  // Seen before the page changes: what it hides loses the focus.
  const hasRing = document.activeElement?.matches(':focus-visible') === true;
  useLayoutEffect(() => {
    const was = before.current;
    before.current = steps;
    const isStill = steps.every((step, i) => step === was[i]);
    const isDialog = topPage(steps) !== steps.at(-1);
    if (isStill) {
      if (steps.length < was.length) focus(`[data-opens=${was[steps.length]}]`, hasRing);
    } else if (!isDialog) {
      focus('.page:not([inert]) :is(h1, [type=search])', hasRing);
    }
  }, [steps]);
}

/** Safari would show a ring after a tap, too, because a tap gives a button no focus there. */
function focus(selector: string, focusVisible: boolean): void {
  // What opened a dialog can be gone: then the page itself.
  const found = document.querySelector<HTMLElement>(selector) ?? document.querySelector<HTMLElement>('.page:not([inert]) h1');
  found?.focus(focusVisible ? {} : { focusVisible });
}
