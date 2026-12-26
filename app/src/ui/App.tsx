import { type ReadonlySignal, useComputed } from '@preact/signals';
import { formatDecimal } from '../core/coordinates';
import type { Port } from '../platform/port';
import type { Result } from '../state/result';
import { camera, informationOpen } from '../state/view';
import { layout } from './layout';
import { MapInformation } from './MapInformation';
import { MapView } from './MapView';
import { zoomBy } from './motion';
import { longestPause, restartLongestPause } from './pause';
import { texts } from './texts';

/** With this role VoiceOver on the iPhone reads a line in one piece. No standard has it, and other browsers pass over it. */
const oneText = { role: 'text' } as object;

export function App({ port, altitude }: { port: Port; altitude: ReadonlySignal<Result<number>> }) {
  const coordinates = useComputed(() => formatDecimal(camera.value));
  const height = useComputed(() => {
    const result = altitude.value;
    return result.kind === 'known' ? texts.metres(result.value) : texts[result.kind];
  });
  const pause = useComputed(() => texts.longestPause(Math.round(longestPause.value)));
  const toggleInformation = () => {
    informationOpen.value = !informationOpen.value;
  };
  return (
    <main class={layout.value.shape} style={{ '--crosshair-top': `${layout.value.crosshairTop}px` }}>
      <MapView port={port} />
      <svg class="crosshair" viewBox="-12 -12 24 24" aria-hidden="true">
        <circle class="halo" r="9" />
        <circle r="9" />
        <circle class="dot" r="2" />
      </svg>
      <div class="room">
        <div class="top">
          <p class="altitude" {...oneText}>
            <span class="unseen">{texts.altitude} </span>
            {height}
          </p>
          <div class="head">
            <p class="pill">{coordinates}</p>
            <button
              type="button"
              class="information label"
              aria-label={texts.mapInformation}
              aria-expanded={informationOpen}
              onClick={toggleInformation}
            >
              {texts.attribution}
            </button>
          </div>
          {informationOpen.value ? (
            <MapInformation />
          ) : (
            <button type="button" class="pause" onClick={restartLongestPause}>
              <span class="label">{pause}</span>
            </button>
          )}
          <button type="button" class="zoom" onClick={() => zoomBy(1)}>
            {texts.zoomIn}
          </button>
          <button type="button" class="zoom" onClick={() => zoomBy(-1)}>
            {texts.zoomOut}
          </button>
        </div>
      </div>
    </main>
  );
}
