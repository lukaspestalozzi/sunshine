import { effect } from '@preact/signals';
import { type Camera, MAX_LATITUDE, MAX_ZOOM, MIN_ZOOM } from '../core/map';
import type { Port, Start } from '../platform/port';
import { camera, informationOpen } from './view';

/** The map rests, or nothing else has changed, for this long. */
const REST_MS = 100;

/** What the app keeps for its next start. */
interface State {
  readonly view: Camera;
  readonly informationOpen: boolean;
}

/** Brings back what the last start left. A value that is missing or wrong keeps its default (STATE-4). */
export function restore({ isLaunch, kept }: Start): void {
  const state = parse(kept);
  if (isCamera(state.view)) camera.value = state.view;
  // A launch closes the card (STATE-3).
  if (!isLaunch) informationOpen.value = state.informationOpen === true;
}

/** Keeps the state whenever the map rests, after every other change, and when the app leaves the screen (AD-11). */
export function keepState(port: Port): void {
  let state: State;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const keep = () => port.keep(JSON.stringify(state));
  effect(() => {
    state = { view: camera.value, informationOpen: informationOpen.value };
    clearTimeout(timer);
    timer = setTimeout(keep, REST_MS);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') keep();
  });
}

function parse(kept: string | null): Record<string, unknown> {
  let value: unknown;
  try {
    value = JSON.parse(kept ?? '{}');
  } catch {
    // Something else wrote there.
  }
  return isRecord(value) ? value : {};
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

const isWithin = (value: unknown, min: number, max: number) => typeof value === 'number' && value >= min && value <= max;

function isCamera(value: unknown): value is Camera {
  return (
    isRecord(value) &&
    isWithin(value.lat, -MAX_LATITUDE, MAX_LATITUDE) &&
    isWithin(value.lon, -180, 180) &&
    isWithin(value.zoom, MIN_ZOOM, MAX_ZOOM)
  );
}
