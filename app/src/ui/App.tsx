import { type ReadonlySignal, useComputed, useSignalEffect } from '@preact/signals';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import { formatPosition } from '../core/coordinates';
import type { Port, Trail } from '../platform/port';
import type { ElevationTiles } from '../state/elevation';
import type { Overlay } from '../state/overlay';
import type { Result } from '../state/result';
import { settings } from '../state/settings';
import type { Sun } from '../state/sun';
import { topPage } from '../state/trail';
import { camera, informationOpen } from '../state/view';
import { box, measureBoxes } from './boxes';
import { CustomResolution } from './CustomResolution';
import { DebugBox } from './DebugBox';
import { ground, hasCardRoom, hasHintRoom } from './ground';
import { Hint } from './Hint';
import { Icon } from './Icon';
import { layout, layoutOf } from './layout';
import { MapInformation } from './MapInformation';
import { MapView } from './MapView';
import { zoomBy } from './motion';
import { Notice } from './Notice';
import { oneText } from './oneText';
import { OverlaySwitch } from './OverlaySwitch';
import { Panel } from './Panel';
import { drawPicture } from './picture';
import { Settings } from './Settings';
import { Sources } from './Sources';
import { SunLine } from './SunLine';
import { texts } from './texts';

interface AppProps {
  readonly port: Port;
  readonly altitude: ReadonlySignal<Result<number>>;
  readonly sun: Sun;
  readonly overlay: Overlay;
  /** The tiles of the altitude. */
  readonly tiles: Pick<ElevationTiles, 'counts' | 'usedMiB'>;
}

export function App({ port, altitude, sun, overlay, tiles }: AppProps) {
  const { trail, keepScreenOn } = port;
  const coordinates = useComputed(() => formatPosition(camera.value, settings.coordinates.value).split(/(?<=,) /));
  const first = useComputed(() => coordinates.value[0]);
  const second = useComputed(() => coordinates.value[1]);
  const height = useComputed(() => {
    const result = altitude.value;
    return result.kind === 'known' ? texts.metres(result.value) : texts[result.kind];
  });
  const picture = useMemo(() => drawPicture(sun), [sun]);
  const toggleInformation = () => {
    informationOpen.value = !informationOpen.value;
  };
  const { shape, height: windowHeight, crosshairTop } = layout.value;
  const isPaged = topPage(trail.steps.value) !== undefined;
  // In the wide layout a page is a panel beside the map (VIEW-1).
  const isCovered = isPaged && shape !== 'wide';
  const window = useRef<HTMLElement>(null);
  useLayoutEffect(() => followSize(window.current as HTMLElement), []);
  useLayoutEffect(measureBoxes, [layout.value]);
  useSignalEffect(() => {
    const isInFront = topPage(trail.steps.value) === undefined || layout.value.shape === 'wide';
    keepScreenOn?.(settings.keepScreenOn.value && isInFront);
  });
  useWaysBack(trail);
  // Beside the panel the button is still there. It leads back to the settings then.
  const openSettings = () => {
    if (!isPaged) trail.open('settings');
    else if (topPage(trail.steps.value) !== 'settings') trail.back();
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
  return (
    <main
      ref={window}
      class={shape}
      data-paged={isPaged}
      data-card-room={hasCardRoom}
      style={{
        '--window-height': `${windowHeight}px`,
        '--crosshair-top': `${crosshairTop}px`,
        '--ground': `${windowHeight - ground.value.top}px`,
      }}
    >
      <div class="screen" inert={isCovered}>
        <MapView port={port} overlay={overlay} />
        <SunLine sun={sun} picture={picture} />
        <svg class="crosshair" viewBox="-12 -12 24 24" aria-hidden="true">
          <circle class="halo" r="9" />
          <circle r="9" />
          <circle class="dot" r="2" />
        </svg>
        <div class="room" ref={box('room')}>
          <div class="top">
            <p class="altitude" ref={box('altitude')} {...oneText}>
              <span class="unseen">{texts.altitude} </span>
              {height}
            </p>
            <div class="head">
              <div class="pill" ref={box('pill')}>
                <p class="coordinates" {...oneText}>
                  <span>{first}</span> <span>{second}</span>
                </p>
                {shape !== 'wide' && settingsButton}
              </div>
              {shape === 'wide' && settingsButton}
              <div class="column">
                <OverlaySwitch isComputing={overlay.isComputing} />
              </div>
              <button
                type="button"
                class="information label"
                ref={box('information')}
                aria-label={texts.mapInformation}
                aria-expanded={informationOpen}
                onClick={toggleInformation}
              >
                {texts.attribution}
              </button>
              <Notice port={port} overlay={overlay} />
            </div>
            {informationOpen.value ? (
              <MapInformation />
            ) : (
              !settings.hintDismissed.value && hasHintRoom.value && <Hint />
            )}
            <DebugBox port={port} sun={sun} overlay={overlay} tiles={tiles} />
            <button type="button" class="quiet" onClick={() => zoomBy(1)}>
              {texts.zoomIn}
            </button>
            <button type="button" class="quiet" onClick={() => zoomBy(-1)}>
              {texts.zoomOut}
            </button>
          </div>
        </div>
        <Panel port={port} sun={sun} picture={picture} />
      </div>
      <Settings port={port} />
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
    const escape = ({ key }: KeyboardEvent) => {
      // A dialog closes by itself.
      if (key === 'Escape' && !document.querySelector('dialog[open]')) trail.back();
    };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [trail]);

  const steps = trail.steps.value;
  const before = useRef(steps);
  // Seen before the page changes: what it hides loses the focus.
  const hasRing = document.activeElement?.matches(':focus-visible') === true;
  useLayoutEffect(() => {
    const was = before.current;
    before.current = steps;
    const isDialog = topPage(steps) !== steps.at(-1);
    if (steps.length < was.length) focus(`[data-opens=${was[steps.length]}]`, hasRing);
    else if (steps.length > was.length && !isDialog) focus('.page:not([inert]) h1', hasRing);
  }, [steps]);
}

/** Safari would show a ring after a tap, too, because a tap gives a button no focus there. */
const focus = (selector: string, focusVisible: boolean) =>
  document.querySelector<HTMLElement>(selector)?.focus(focusVisible ? {} : { focusVisible });
