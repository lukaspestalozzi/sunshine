import { computed, effect, type ReadonlySignal, signal } from '@preact/signals';
import type { MapView } from '../core/cells';
import { ALPS_OVERVIEW, type Camera, type Position, type ViewSize } from '../core/map';

/** What the map shows. Its position is the selected location (VIEW-7). */
export const camera = signal<Camera>(ALPS_OVERVIEW);

/** In degrees, 0.1 mm: more than the rounding of a zoom about the crosshair, and less than any drag. */
const HAIR = 1e-9;
export const isSamePosition = (a: Position | null, b: Position | null) =>
  a === b || (a !== null && b !== null && Math.abs(a.lat - b.lat) < HAIR && Math.abs(a.lon - b.lon) < HAIR);

let last: Position = camera.peek();
/** The position under the crosshair. A zoom alone doesn't change it. */
export const selectedLocation = computed<Position>(() => {
  const { lat, lon } = camera.value;
  if (!isSamePosition(last, camera.value)) last = { lat, lon };
  return last;
});

/** The size of the map view and the place of the crosshair in it, in pt, as soon as the map has them. */
export const viewSize = signal<ViewSize | null>(null);
/** Everything that the map shows. */
export const mapView = computed<MapView | null>(() => viewSize.value && { ...camera.value, ...viewSize.value });

/**
 * What the user saw of the map last. While a page covers the map, it stays as it was, however the phone is turned (VIEW-3). An app
 * that comes back with an open page and doesn't know it, as after an update from 0.13, takes the view behind the page.
 */
export const visibleArea = signal<MapView | null>(null);

export const followVisibleArea = (isMapOpen: ReadonlySignal<boolean>) =>
  effect(() => {
    if (mapView.value && (isMapOpen.value || !visibleArea.peek())) visibleArea.value = mapView.value;
  });

/** Whether the information card is open (VIEW-13). */
export const informationOpen = signal(false);

/** Whether a tap is about to move the map, as soon as it is sure that no second one follows (VIEW-6). */
export const tapWaits = signal(false);
