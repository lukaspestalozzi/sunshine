/**
 * The `Sun & shade` feature's state in the app (SHADE-7 to SHADE-15): it feeds the day manager
 * with the app's signals (the toggle, the camera at rest, the map size, the selected time, the
 * shade resolution, the network) and publishes what the map, the status card, the strip and the
 * debug box show. Environment-free: the steps are computed by the `DayManagerEnv` it is given
 * (the engine workers in the app, a fake in the unit tests).
 */
import { computed, effect, signal } from '@preact/signals';
import type { ReadonlySignal } from '@preact/signals';
import type { MapView } from '../core/geo';
import { resolutionOf } from '../core/overlay/resolution';
import type { Settings } from '../core/settings/schema';
import { type Instant, dateAt, isoDate } from '../core/time';
import {
  OverlayDayManager,
  type DayManagerEnv,
  type OverlayNotice,
  type OverlayState,
} from '../services/overlay/day-manager';
import type { KeptDays } from '../core/overlay/day';
import type { CameraView } from './camera';
import type { MapSize } from './map';

export interface SunShadeDeps {
  /** `Sun & shade` is selected (SHADE-9). */
  readonly on: ReadonlySignal<boolean>;
  readonly camera: ReadonlySignal<CameraView>;
  readonly size: ReadonlySignal<MapSize>;
  /** DOM-12. */
  readonly atRest: ReadonlySignal<boolean>;
  readonly settings: ReadonlySignal<Settings>;
  /** DOM-29. */
  readonly online: ReadonlySignal<boolean>;
  /** The device's zone (DOM-15). */
  readonly zone: string;
  /** The selected instant (DOM-17); its date in `zone` is the selected date. */
  readonly selected: ReadonlySignal<Instant>;
  readonly env: DayManagerEnv;
  readonly kept?: KeptDays;
}

export interface SunShade {
  /** The day of the visible area, what is shown and the notice; a new object at every change. */
  readonly state: ReadonlySignal<OverlayState>;
  /** SHADE-7, SHADE-11: the status card's notice. */
  readonly notice: ReadonlySignal<OverlayNotice | undefined>;
  /** Stops following the app's signals and every job. */
  dispose(): void;
}

/** SHADE-10: the notices' texts (UI-44). */
export const NOTICE_TEXT: Readonly<Record<OverlayNotice, string>> = Object.freeze({
  'zoom-in': 'Zoom in to see sun and shade',
  computing: 'Computing sun and shade …',
});

export function createSunShade(deps: SunShadeDeps): SunShade {
  const manager = new OverlayDayManager(deps.env, deps.kept);
  const state = signal<OverlayState>(manager.state);
  const unsubscribe = manager.onChange(() => (state.value = manager.state));
  const stopFollowing = effect(() => {
    const camera = deps.camera.value;
    const size = deps.size.value;
    const { cellPt, stepMinutes } = resolutionOf(deps.settings.value);
    const selected = deps.selected.value;
    const view: MapView = {
      lat: camera.lat,
      lon: camera.lon,
      zoom: camera.zoom,
      widthPt: size.width,
      heightPt: size.height,
    };
    manager.update({
      on: deps.on.value,
      view,
      // A map not laid out yet has no visible area to compute: it waits as a moving camera does.
      resting: deps.atRest.value && size.width > 0 && size.height > 0,
      date: isoDate(dateAt(deps.zone, selected)),
      zone: deps.zone,
      cellPt,
      stepMinutes,
      selected,
      online: deps.online.value,
    });
  });
  return {
    state,
    notice: computed(() => state.value.notice),
    dispose() {
      stopFollowing();
      unsubscribe();
      manager.stop();
    },
  };
}
