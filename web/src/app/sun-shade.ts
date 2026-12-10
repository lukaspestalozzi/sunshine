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
import { sunShadeResolution } from '../core/settings/resolution';
import type { Settings } from '../core/settings/schema';
import { type CalendarDate, type Instant, isoDate } from '../core/time';
import {
  OverlayDayManager,
  type DayManagerEnv,
  type OverlayNotice,
  type OverlayState,
} from '../services/overlay/day-manager';
import type { CellToCheck, CheckOutcome } from '../core/overlay/agreement';
import type { DebugRecords } from '../services/debug/records';
import type { KeptDays, StepResult } from '../core/overlay/day';
import { LayoutCache, stateAt } from '../core/overlay/image';
import { CELL_SHADE, CELL_SUN, CELL_UNKNOWN } from '../core/overlay/step';
import { type AgreementLine, createAgreementCheck } from './agreement-check';
import type { CameraView } from './camera';
import type { MapSize } from './map';
import type { SunShadeDayView } from './point';
import type { PointState } from './point-states';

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
  /** The selected instant (DOM-16) and its date in `zone` (DOM-17). */
  readonly selected: ReadonlySignal<Instant>;
  readonly date: ReadonlySignal<CalendarDate>;
  readonly env: DayManagerEnv;
  readonly kept?: KeptDays;
  /** DEBUG-7: compares chosen cells with the point tracer (engine worker B in the app). */
  readonly check: (cells: readonly CellToCheck[], signal: AbortSignal) => Promise<CheckOutcome | undefined>;
}

/** DEBUG-4 `Grid <t>, image <t>`: the last step computed for the selected time and its picture. */
export interface GridLine {
  readonly gridMs: number;
  /** Until the map has drawn its picture: undefined. */
  readonly imageMs: number | undefined;
}

/** DEBUG-6 `Cache`: the kept days and the memory of their packed states. */
export interface CacheLine {
  readonly days: number;
  readonly bytes: number;
}

export interface SunShade {
  /** The day of the visible area, what is shown and the notice; a new object at every change. */
  readonly state: ReadonlySignal<OverlayState>;
  /** SHADE-7, SHADE-11: the status card's notice. */
  readonly notice: ReadonlySignal<OverlayNotice | undefined>;
  /** DEBUG-4 `Grid`. */
  readonly grid: ReadonlySignal<GridLine | undefined>;
  /** DEBUG-6 `Cache`. */
  readonly cache: ReadonlySignal<CacheLine>;
  /** DEBUG-7. */
  readonly agreement: ReadonlySignal<AgreementLine>;
  /** The map drew the picture of a step; `ms` the time it took to make (DEBUG-4 `image`). */
  pictureMade(result: StepResult, ms: number): void;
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
    const { cellPt, stepMinutes } = sunShadeResolution(deps.settings.value);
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
      date: isoDate(deps.date.value),
      zone: deps.zone,
      cellPt,
      stepMinutes,
      selected,
      online: deps.online.value,
    });
  });
  const picture = signal<{ readonly result: StepResult; readonly ms: number } | undefined>(undefined);
  const agreement = createAgreementCheck({
    enabled: computed(() => deps.settings.value.debugAgreement),
    state,
    sun: (at, lat, lon) => deps.env.sun(at, lat, lon),
    run: deps.check,
  });
  return {
    state,
    notice: computed(() => state.value.notice),
    grid: computed(() => {
      const last = state.value.lastGrid;
      if (last === undefined) return undefined;
      const drawn = picture.value;
      return { gridMs: last.computeMs, imageMs: drawn?.result === last.result ? drawn.ms : undefined };
    }),
    cache: computed(() => {
      void state.value;
      return { days: manager.kept.count, bytes: manager.kept.bytes };
    }),
    agreement: agreement.line,
    pictureMade(result, ms) {
      picture.value = { result, ms };
    },
    dispose() {
      agreement.dispose();
      stopFollowing();
      unsubscribe();
      manager.stop();
    },
  };
}

/**
 * DEBUG-3 to DEBUG-7: records the feature's values in the app's debug records as they arise,
 * whether or not the debug box is shown. A line keeps its last value while the overlay is off.
 */
export function recordSunShadeDebug(sunShade: SunShade, debug: DebugRecords): () => void {
  const stops = [
    effect(() => {
      const grid = sunShade.grid.value;
      if (grid?.imageMs !== undefined) debug.grid.value = { gridMs: grid.gridMs, imageMs: grid.imageMs };
    }),
    effect(() => {
      const last = sunShade.state.value.lastDay;
      if (last !== undefined) debug.dayTiming.value = { steps: last.steps, nightSteps: last.night, ms: last.ms };
    }),
    effect(() => {
      const day = sunShade.state.value.day;
      if (day === undefined) return;
      const { view, cellPt, stepMinutes } = day.spec;
      debug.day.value = { ready: day.ready, steps: day.stepCount, cellPt, stepMin: stepMinutes };
      debug.area.value = { widthPt: view.widthPt, heightPt: view.heightPt, zoom: view.zoom };
      debug.reused.value = day.reusedShare;
    }),
    effect(() => {
      const cache = sunShade.cache.value;
      debug.cache.value = { days: cache.days, bytes: cache.bytes };
    }),
    effect(() => {
      const line = sunShade.agreement.value;
      debug.agreement.value =
        line.kind === 'done' ? { kind: 'done', agree: line.agreeing, compared: line.cells } : { kind: line.kind };
    }),
  ];
  return () => stops.forEach((stop) => stop());
}

/**
 * TIME-15, TIME-17: the day of the visible area as the strip's source: at each step the state of
 * the cell under the crosshair (the area's centre), not computed until the day has the step, and
 * the share of its steps that are ready.
 */
export function sunShadeDayView(sunShade: SunShade): SunShadeDayView {
  const layouts = new LayoutCache(4);
  // A step's state at the crosshair is read once per result.
  const known = new WeakMap<StepResult, PointState>();
  const stepStates = computed((): readonly PointState[] => {
    const day = sunShade.state.value.day;
    if (day === undefined) return [];
    const { lat, lon } = day.spec.view;
    return day.steps.map((_, k) => {
      const result = day.result(k);
      if (result === undefined) return 'not computed';
      let state = known.get(result);
      if (state === undefined) {
        state = pointStateOf(stateAt(result, lat, lon, layouts));
        known.set(result, state);
      }
      return state;
    });
  });
  return {
    stepStates,
    progressPercent: computed(() => sunShadeDayProgress(sunShade.state.value.day)),
  };
}

function sunShadeDayProgress(day: OverlayState['day']): number {
  return day === undefined ? 0 : day.progressPercent;
}

function pointStateOf(cell: number): PointState {
  if (cell === CELL_SUN) return 'sun';
  if (cell === CELL_SHADE) return 'shade';
  if (cell === CELL_UNKNOWN) return 'unknown';
  return 'not computed';
}
