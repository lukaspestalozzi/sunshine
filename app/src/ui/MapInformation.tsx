import type { Maps } from '../state/maps';
import { box } from './boxes';
import { Line } from './Line';
import { elevationSources, mapSources, texts, winterSources } from './texts';

/** The card with the sources of the maps and the heights, and the legend of the overlay (VIEW-13, SRC-2). */
export function MapInformation({ maps }: { maps: Maps }) {
  return (
    <div class="card" ref={box('card')}>
      <div class="sources scrolls">
        {maps.hasWinter.value && <Line parts={winterSources} />}
        {maps.hasOpenTopoMap.value && <Line parts={mapSources} />}
        <Line parts={elevationSources} />
        <div class="legend">
          <p>
            <span class="swatch shaded" />
            {texts.shade}
          </p>
          <p>
            <span class="swatch hatched" />
            {texts.unknownShade}
          </p>
        </div>
      </div>
    </div>
  );
}
