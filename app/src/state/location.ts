import { effect, untracked } from '@preact/signals';
import type { Position } from '../core/map';
import { camera } from './view';

/** The map rests at a location when it has stayed there for this long (VIEW-8). */
const REST_MS = 100;

export const isSamePosition = (a: Position | null, b: Position | null) => a?.lat === b?.lat && a?.lon === b?.lon;

/** Says where the crosshair is whenever that changes, and when the map rests there. A zoom alone changes nothing. */
export function followLocation(moves: (location: Position) => void, rests: (location: Position) => void): void {
  let location: Position | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  effect(() => {
    if (isSamePosition(location, camera.value)) return;
    const now = camera.value;
    location = now;
    untracked(() => moves(now));
    clearTimeout(timer);
    timer = setTimeout(() => rests(now), REST_MS);
  });
}
