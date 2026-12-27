import { computed, signal } from '@preact/signals';
import { ALPS_OVERVIEW, type Camera, type Position } from '../core/map';

/** What the map shows. Its position is the selected location (VIEW-7). */
export const camera = signal<Camera>(ALPS_OVERVIEW);

export const isSamePosition = (a: Position | null, b: Position | null) => a?.lat === b?.lat && a?.lon === b?.lon;

let last: Position = camera.peek();
/** The position under the crosshair. A zoom alone doesn't change it. */
export const selectedLocation = computed<Position>(() => {
  const { lat, lon } = camera.value;
  if (!isSamePosition(last, camera.value)) last = { lat, lon };
  return last;
});

/** Whether the information card is open (VIEW-13). */
export const informationOpen = signal(false);
