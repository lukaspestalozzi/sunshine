import { Line } from './Line';
import { elevationSources, mapSources } from './texts';

/** The card with the sources of the map and the heights (VIEW-13, SRC-2). */
export function MapInformation() {
  return (
    <div class="card">
      <div class="sources">
        <Line parts={mapSources} />
        <Line parts={elevationSources} />
      </div>
    </div>
  );
}
