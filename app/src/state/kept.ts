import { effect } from '@preact/signals';
import { type Camera, MAX_LATITUDE, MAX_ZOOM, MIN_ZOOM } from '../core/map';
import type { Port } from '../platform/port';
import { settings } from './settings';
import { isRecord, recordIn } from './stored';
import { selectedTime } from './time';
import { restoreTrail } from './trail';
import { camera, informationOpen } from './view';

/** The map rests, or nothing else has changed, for this long. */
const REST_MS = 100;

/** Every time that can be selected, in every zone (INFO-4). */
const FIRST_TIME = Date.UTC(1999, 11, 31);
const LAST_TIME = Date.UTC(2101, 0, 2);

/** What the app keeps for its next start. */
interface State {
  readonly view: Camera;
  /** The selected time. */
  readonly time: number;
  readonly informationOpen: boolean;
  /** The open pages. */
  readonly trail: readonly string[];
}

/** Brings back what the last start left. A value that is missing or wrong keeps its default (STATE-4). */
export function restore({ start, trail }: Pick<Port, 'start' | 'trail'>): void {
  const state = recordIn(start.kept);
  // With `My location`, the map waits there for the position (VIEW-9).
  const isView = !start.isLaunch || settings.startAt.peek() !== 'Alps overview';
  if (isView && isCamera(state.view)) camera.value = state.view;
  // A launch opens the map without a page and with the card closed (VIEW-5, STATE-3).
  if (start.isLaunch) return;
  informationOpen.value = state.informationOpen === true;
  if (isWithin(state.time, FIRST_TIME, LAST_TIME)) selectedTime.value = state.time as number;
  restoreTrail(trail, state.trail);
}

/**
 * Keeps the state whenever the map rests, after every other change, and when the app leaves the screen (AD-11). A page
 * opens or closes only after the state is kept (VIEW-9).
 */
export function keepState(port: Pick<Port, 'keep' | 'trail'>): void {
  let state: State | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const keep = () => port.keep(JSON.stringify(state));
  effect(() => {
    const before = state?.trail;
    state = {
      view: camera.value,
      time: selectedTime.value,
      informationOpen: informationOpen.value,
      trail: port.trail.steps.value,
    };
    clearTimeout(timer);
    if (before && before !== state.trail) keep();
    else timer = setTimeout(keep, REST_MS);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') keep();
  });
}

const isWithin = (value: unknown, min: number, max: number) => typeof value === 'number' && value >= min && value <= max;

function isCamera(value: unknown): value is Camera {
  return (
    isRecord(value) &&
    isWithin(value.lat, -MAX_LATITUDE, MAX_LATITUDE) &&
    isWithin(value.lon, -180, 180) &&
    isWithin(value.zoom, MIN_ZOOM, MAX_ZOOM)
  );
}
