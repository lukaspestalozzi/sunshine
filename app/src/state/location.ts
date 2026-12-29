import { effect, untracked } from '@preact/signals';
import type { Position } from '../core/map';
import { selectedLocation } from './view';

/** The map rests at a location when it has stayed there for this long (VIEW-8). */
export const REST_MS = 100;

/** Says where the crosshair is whenever that changes, and when the map rests there. */
export function followLocation(moves: (location: Position) => void, rests: (location: Position) => void): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  effect(() => {
    const location = selectedLocation.value;
    untracked(() => moves(location));
    clearTimeout(timer);
    timer = setTimeout(() => rests(location), REST_MS);
  });
}
