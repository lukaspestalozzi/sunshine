import { box } from './boxes';
import { Line } from './Line';
import { elevationSources, mapSources, texts } from './texts';

/** The card with the sources of the map and the heights, and the legend of the overlay (VIEW-13, SRC-2). */
export function MapInformation() {
  return (
    <div class="card" ref={box('card')}>
      <div class="sources scrolls">
        <Line parts={mapSources} />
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
