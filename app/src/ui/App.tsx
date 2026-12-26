import { useComputed } from '@preact/signals';
import { formatDecimal } from '../core/coordinates';
import type { Port } from '../platform/port';
import { camera } from '../state/view';
import { layout } from './layout';
import { MapView } from './MapView';
import { zoomBy } from './motion';
import { longestPause, restartLongestPause } from './pause';
import { texts } from './texts';

export function App({ port }: { port: Port }) {
  const coordinates = useComputed(() => formatDecimal(camera.value));
  const pause = useComputed(() => texts.longestPause(Math.round(longestPause.value)));
  return (
    <>
      <MapView port={port} />
      <svg
        class="crosshair"
        style={{ top: `${layout.value.crosshairTop}px` }}
        viewBox="-12 -12 24 24"
        aria-hidden="true"
      >
        <circle class="halo" r="9" />
        <circle r="9" />
        <circle class="dot" r="2" />
      </svg>
      <div class={`top ${layout.value.shape}`}>
        <p class="pill">{coordinates}</p>
        <p class="label">{texts.attribution}</p>
        <button type="button" class="pause" onClick={restartLongestPause}>
          <span class="label">{pause}</span>
        </button>
        <button type="button" class="zoom" onClick={() => zoomBy(1)}>
          {texts.zoomIn}
        </button>
        <button type="button" class="zoom" onClick={() => zoomBy(-1)}>
          {texts.zoomOut}
        </button>
      </div>
    </>
  );
}
