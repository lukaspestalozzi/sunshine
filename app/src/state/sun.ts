import { computed, effect, type ReadonlySignal, signal } from '@preact/signals';
import { isComplete } from '../core/horizon';
import type { Position } from '../core/map';
import { apparentElevation, type Interval, type SunEvents, sunAt, sunEvents, upperEdge } from '../core/sun';
import { type Headline, headlineAt, type SkyState, type Skyline, sunOfDay, sunshine } from '../core/sunshine';
import { type Day, dayAt } from '../core/time';
import type { Port } from '../platform/port';
import { HorizonFinder } from './horizon';
import { followLocation } from './location';
import type { ElevationRequests } from './requests';
import { LOADING, type Result, UNAVAILABLE } from './result';
import { selectedTime } from './time';
import { isSamePosition, selectedLocation } from './view';

/** A place where the map has rested, with its horizon. */
export interface Place {
  readonly position: Position;
  readonly skyline: Skyline;
}

/** Where the sun stands, in degrees. */
export interface SunNow {
  readonly azimuth: number;
  /** The apparent elevation of its centre and of its upper edge (SKY-2). */
  readonly elevation: number;
  readonly edge: number;
}

/** What Sunshine knows about the sun at the crosshair, on the selected day and at the selected time. */
export interface Sun {
  readonly day: ReadonlySignal<Day>;
  readonly events: ReadonlySignal<SunEvents>;
  readonly now: ReadonlySignal<SunNow>;
  /** The last place whose horizon was looked for since the start (INFO-6). */
  readonly place: ReadonlySignal<Place | null>;
  /** Whether that is another place than the one at the crosshair. */
  readonly isLoading: ReadonlySignal<boolean>;
  readonly periods: ReadonlySignal<Result<readonly Interval[]>>;
  /** When the crosshair is known to be in sun, also where a part of the day is unknown. */
  readonly parts: ReadonlySignal<readonly Interval[]>;
  readonly state: ReadonlySignal<SkyState>;
  readonly headline: ReadonlySignal<Headline>;
  /** How long the last calculation of sun periods took (CFG-4). */
  readonly periodsMs: ReadonlySignal<number | null>;
  readonly finder: Pick<HorizonFinder, 'counts' | 'time'>;
  /** What the tiles take that it keeps for the horizon. */
  readonly usedBytes: ReadonlySignal<number>;
}

/** Follows the selected location, day and time. The horizon starts only at rest (INFO-2). */
export function followSun({ isOnline, timeZone }: Pick<Port, 'isOnline' | 'timeZone'>, requests: ElevationRequests): Sun {
  const place = signal<Place | null>(null);
  const finder = new HorizonFinder(requests, (position, horizon) => {
    place.value = { position, skyline: horizon.kind === 'known' ? horizon.value : 'no horizon' };
  });
  const isFoundAt = (location: Position) => {
    const { position = null, skyline = 'no horizon' } = place.peek() ?? {};
    return isSamePosition(position, location) && skyline !== 'no horizon' && isComplete(skyline);
  };
  let restsAt: Position | null = null;
  const find = () => {
    if (restsAt && !isFoundAt(restsAt)) finder.find(restsAt);
  };
  followLocation(
    () => {
      restsAt = null;
      finder.stop();
    },
    (location) => {
      restsAt = location;
      find();
    },
  );
  // What is shown stays until the new answer is there.
  isOnline.subscribe((isBack) => {
    if (isBack) find();
  });

  let lastDay: Day | null = null;
  const day = computed(() => {
    const [instant, zone] = [selectedTime.value, timeZone.value];
    const isLast = lastDay?.zone === zone && instant >= lastDay.start && instant < lastDay.end;
    if (!isLast) lastDay = dayAt(instant, zone);
    return lastDay as Day;
  });
  const events = computed(() => sunEvents(day.value, selectedLocation.value));
  const now = computed(() => {
    const { azimuth, elevation } = sunAt(selectedTime.value, selectedLocation.value);
    return { azimuth, elevation: apparentElevation(elevation), edge: upperEdge(elevation) };
  });
  const isLoading = computed(() => !isSamePosition(place.value?.position ?? null, selectedLocation.value));
  const skyline = computed(() => (isLoading.value ? null : (place.value as Place).skyline));
  const measured = computed(() => {
    if (!skyline.value) return null;
    const start = performance.now();
    const { parts, isKnown } = sunOfDay(day.value, selectedLocation.value, skyline.value);
    return { parts, isKnown, ms: performance.now() - start };
  });
  const parts = computed(() => measured.value?.parts ?? []);
  const periods = computed((): Result<readonly Interval[]> => {
    if (!measured.value) return LOADING;
    return measured.value.isKnown ? { kind: 'known', value: measured.value.parts } : UNAVAILABLE;
  });
  const periodsMs = signal<number | null>(null);
  effect(() => {
    if (measured.value) periodsMs.value = measured.value.ms;
  });
  const state = computed((): SkyState => {
    const { azimuth, edge } = now.value;
    if (edge <= 0) return 'night';
    if (!skyline.value) return 'loading';
    const all = periods.value;
    if (all.kind !== 'known') return sunshine(azimuth, edge, skyline.value);
    const instant = selectedTime.value;
    return all.value.some(({ start, end }) => start <= instant && instant < end) ? 'sun' : 'shade';
  });
  const headline = computed(() => {
    const all = periods.value;
    return headlineAt(selectedTime.value, state.value, all.kind === 'known' ? all.value : 'unknown', events.value.up);
  });
  const usedBytes = computed(() => finder.usedBytes.value + requests.keptBytes.value);
  return { day, events, now, place, isLoading, periods, parts, state, headline, periodsMs, finder, usedBytes };
}
