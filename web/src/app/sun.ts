/**
 * The sun at the selected location and time (SUN-1, SUN-4, SUN-5): its position at the selected
 * instant and the events and day length of the selected day. Both follow the camera's centre at every
 * move, without waiting for it to rest, and every change of the selected time (SUN-10, DOM-12);
 * computing them takes about a microsecond and a tenth of a millisecond (PERF-3).
 */
import { computed } from '@preact/signals';
import type { ReadonlySignal } from '@preact/signals';
import type { SunEvents, SunPosition } from '../core/sun';
import { apparentElevationDeg, sunEvents, sunPosition, upperEdgeDeg } from '../core/sun';
import type { DayWindow, Instant } from '../core/time';
import type { SunOverride } from '../ports/overrides';

export interface LatLon {
  readonly lat: number;
  readonly lon: number;
}

export interface SunState {
  /** The sun at the selected location at the selected instant. */
  readonly position: ReadonlySignal<SunPosition>;
  /** The selected day's events and day length at the selected location. */
  readonly events: ReadonlySignal<SunEvents>;
}

export interface SunDeps {
  /** The selected location (DOM-11): the camera's centre, also while it moves. */
  readonly location: ReadonlySignal<LatLon>;
  readonly selected: ReadonlySignal<Instant>;
  readonly day: ReadonlySignal<DayWindow>;
  /** STEPS.md step 202: a synthetic sun of the tests; production: none. */
  readonly override: SunOverride;
}

/** A longitude within −180° to 180° (the camera's is continuous across the 180° meridian). */
export function wrapLongitude(lon: number): number {
  return lon >= -180 && lon < 180 ? lon : ((((lon + 180) % 360) + 360) % 360) - 180;
}

export function createSunState(deps: SunDeps): SunState {
  const position = computed<SunPosition>(() => {
    const { lat, lon } = deps.location.value;
    const at = deps.selected.value;
    // The synthetic sun stands in for the computed one where the app computes it (STEPS.md 4.6 item 7).
    const synthetic = deps.override();
    if (synthetic !== null) {
      const apparent = apparentElevationDeg(synthetic.elevationDeg);
      return {
        azimuthDeg: synthetic.azimuthDeg,
        geometricElevationDeg: synthetic.elevationDeg,
        apparentElevationDeg: apparent,
        upperEdgeDeg: upperEdgeDeg(apparent),
      };
    }
    return sunPosition(at, lat, wrapLongitude(lon));
  });
  const events = computed(() => {
    const { lat, lon } = deps.location.value;
    return sunEvents(deps.day.value, lat, wrapLongitude(lon));
  });
  return { position, events };
}
