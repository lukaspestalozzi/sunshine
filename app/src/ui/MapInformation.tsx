import { box } from './boxes';
import { Line } from './Line';
import { elevationSources, mapSources } from './texts';

/** The card with the sources of the map and the heights (VIEW-13, SRC-2). */
export function MapInformation() {
  return (
    <div class="card" ref={box('card')}>
      <div class="sources scrolls">
        <Line parts={mapSources} />
        <Line parts={elevationSources} />
      </div>
    </div>
  );
}
