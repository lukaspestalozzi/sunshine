/**
 * The crosshair's terrain results and when they are computed (3.4–3.6, DOM-12, TIME-14 to TIME-17):
 *
 * - the altitude (ELEV-7, ELEV-8, ELEV-11) follows the crosshair at every move; it is at once where
 *   its tiles are held, else `…` until they arrive; a move on abandons the previous location's tiles;
 * - the horizon (HOR-10) is computed only for a camera at rest, once per location (complete profiles
 *   are kept), again when the network returns after an incomplete or groundless result, also when
 *   it returns while that result is being computed or while the camera moves; a move abandons a
 *   running computation (DOM-12);
 * - from the horizon: the state at the selected time (PSUN-2), the sun periods (PSUN-6, PSUN-7) and
 *   the strip (TIME-14 to TIME-16), with nothing of a previous location shown for a new one;
 * - the strip keeps its states and its progress while the camera moves (TIME-16, TIME-17), whatever
 *   the overlay's day does meanwhile; a new date or step shows its own steps at once.
 *
 * The terrain itself (elevation tiles, the tracer, the sunshine rules) comes through `PointTerrain`,
 * so that this scheduling is tested on its own.
 */
import { computed, effect, signal } from '@preact/signals';
import type { ReadonlySignal } from '@preact/signals';
import { wrapLongitude } from '../core/geo';
import type { SunPosition } from '../core/sun';
import { sunPositionFrom, solarCoordinates } from '../core/sun';
import type { Altitude, Headline, SunPeriod } from '../core/text/panel';
import type { DayWindow, Instant } from '../core/time';
import { daySteps } from '../core/time';
import type { Probe } from '../ports/probe';
import type { OverlaySelection } from './app';
import type { DrawnState, PointState, SunLineStyle, SunshineState } from './point-states';
import { badgeState, stripState, sunLineStyle } from './point-states';
import type { LatLon } from './sun';
import type { TimeState } from './time';

/** HOR-8: no ground height, so no profile; or a profile, complete or not (HOR-6, HOR-7). */
export type HorizonOutcome<P> =
  { readonly ground: 'unknown' } | { readonly ground: 'known'; readonly profile: P; readonly complete: boolean };

/** What the scheduling needs from the terrain core. `epoch` is the need of NET-10 and ELEV-11. */
export interface PointTerrain<P> {
  /** ELEV-5, ELEV-6: at once when every tile it needs is held or known to be unavailable, else later. */
  altitude(at: LatLon, epoch: number, signal: AbortSignal): number | 'unknown' | Promise<number | 'unknown'>;
  /** HOR-1 to HOR-8. Rejects when `signal` aborts. */
  horizon(at: LatLon, epoch: number, signal: AbortSignal): Promise<HorizonOutcome<P>>;
  /** PSUN-2, DOM-26. */
  state(profile: P, sun: SunPosition): SunshineState;
  /** PSUN-6, PSUN-7: the sun periods of the day, or unknown. */
  periods(profile: P, day: DayWindow, at: LatLon): readonly SunPeriod[] | 'unknown';
  /** DOM-29: the network returned; failed tiles may be requested again (NET-10). Called first. */
  networkReturned?(): void;
}

/**
 * TIME-15: the `Sun & shade` day of the visible area as the strip's source, which the overlay feature
 * gives while it has one: the state of the cell under the crosshair at each step of the day, and the
 * share of the day's steps that are ready (TIME-17).
 */
export interface SunShadeDayView {
  readonly stepStates: ReadonlySignal<readonly PointState[]>;
  readonly progressPercent: ReadonlySignal<number>;
}

export interface CameraLike {
  readonly lat: number;
  readonly lon: number;
  readonly zoom: number;
}

export interface PointDeps<P> {
  readonly camera: ReadonlySignal<CameraLike>;
  /** DOM-12: true while a gesture, fling or animation moves the camera. */
  readonly moving: ReadonlySignal<boolean>;
  /** DOM-29. */
  readonly online: ReadonlySignal<boolean>;
  readonly time: Pick<TimeState, 'day' | 'stepMinutes'>;
  /** The sun at the crosshair at the selected instant (SUN-1). */
  readonly sun: ReadonlySignal<SunPosition>;
  readonly overlay: ReadonlySignal<OverlaySelection>;
  readonly sunShadeDay: ReadonlySignal<SunShadeDayView | null>;
  readonly terrain: PointTerrain<P>;
  readonly probe: Pick<Probe, 'computation'>;
  /** How many complete profiles stay kept (HOR-10: which is the agent's). */
  readonly keptProfiles?: number;
}

export type HorizonResult<P> = { readonly at: LatLon } & (
  | { readonly status: 'computing' }
  | { readonly status: 'no-ground' }
  | { readonly status: 'done'; readonly profile: P; readonly complete: boolean }
);

export interface PointView {
  /** ELEV-7. */
  readonly altitude: ReadonlySignal<Altitude>;
  /** PSUN-9. */
  readonly headline: ReadonlySignal<Headline>;
  /** The crosshair's state at the selected time (PSUN-2); not computed while the camera moves. */
  readonly state: ReadonlySignal<PointState>;
  /** SUN-6. */
  readonly badge: ReadonlySignal<DrawnState>;
  /** SUN-9. */
  readonly lineStyle: ReadonlySignal<SunLineStyle>;
  /** TIME-14: one state per step of the selected day, with each step's start. */
  readonly strip: ReadonlySignal<{ readonly steps: readonly Instant[]; readonly states: readonly DrawnState[] }>;
  /** TIME-17, 0–100. */
  readonly progress: ReadonlySignal<number>;
  dispose(): void;
}

/** TIME-15: the overlay's day is the strip's source from this map zoom on. */
export const DAY_SOURCE_MIN_ZOOM = 11;

/** The day's states as the strip takes them, with the selected date (its start) and step they are for. */
interface DayStrip {
  readonly dayStart: Instant;
  readonly stepMinutes: number;
  readonly states: readonly PointState[];
  readonly progress: number;
}

/**
 * Far below any distance on the ground (1e-9° ≈ 0.1 mm): a zoom about the crosshair may move the
 * centre by the rounding of its projection, which is not another location (HOR-10, ELEV-11).
 */
const SAME_LOCATION_DEG = 1e-9;
const same = (a: LatLon, b: LatLon): boolean =>
  Math.abs(a.lat - b.lat) <= SAME_LOCATION_DEG && Math.abs(a.lon - b.lon) <= SAME_LOCATION_DEG;
const keyOf = (a: LatLon): string => `${a.lat},${a.lon}`;

export function createPoint<P>(deps: PointDeps<P>): PointView {
  const { camera, moving, online, time, terrain, probe } = deps;
  const keep = deps.keptProfiles ?? 16;
  const centre = (): LatLon => {
    const c = camera.peek();
    return { lat: c.lat, lon: c.lon };
  };
  const forTerrain = (at: LatLon): LatLon => ({ lat: at.lat, lon: wrapLongitude(at.lon) });

  // --- horizon (HOR-10) -------------------------------------------------------------------------
  const horizon = signal<HorizonResult<P>>({ at: centre(), status: 'computing' });
  const restedZoom = signal(camera.peek().zoom);
  const kept = new Map<string, HorizonResult<P>>();
  // NET-10: the horizon's need changes on rest at another location and when the network returns.
  let horizonEpoch = 0;
  let epochAt: LatLon | null = null;
  let job: { controller: AbortController; at: LatLon } | null = null;
  let nextJobId = 1;
  // HOR-10: how often the network has returned, and that count when the shown result's computation
  // started. A result that is incomplete or without ground and that started before a return is
  // computed again once the camera rests at its location: a return while it was being computed, or
  // while the camera moved, would otherwise leave it incomplete for good.
  let reconnects = 0;
  let resultSince = 0;

  function keepProfile(result: HorizonResult<P>): void {
    const key = keyOf(result.at);
    kept.delete(key);
    kept.set(key, result);
    while (kept.size > keep) kept.delete(kept.keys().next().value as string);
  }

  function abandonHorizon(): void {
    job?.controller.abort();
    job = null;
  }

  function computeHorizon(at: LatLon, newNeed = false): void {
    abandonHorizon();
    if (newNeed || epochAt === null || !same(epochAt, at)) {
      horizonEpoch++;
      epochAt = at;
    }
    const controller = new AbortController();
    const mine = { controller, at };
    job = mine;
    const since = reconnects;
    horizon.value = { at, status: 'computing' };
    const id = nextJobId++;
    probe.computation({ kind: 'horizon', event: 'start', id });
    const finish = (result: HorizonResult<P>): void => {
      job = null;
      probe.computation({ kind: 'horizon', event: 'end', id });
      if (result.status === 'done' && result.complete) keepProfile(result);
      resultSince = since;
      horizon.value = result;
      // A job ends only for a camera at rest at its location (a move abandons it).
      if (outdated(result)) computeHorizon(at, true);
    };
    terrain.horizon(forTerrain(at), horizonEpoch, controller.signal).then(
      (outcome) => {
        if (job !== mine) {
          probe.computation({ kind: 'horizon', event: 'abandon', id });
          return;
        }
        finish(
          outcome.ground === 'unknown'
            ? { at, status: 'no-ground' }
            : { at, status: 'done', profile: outcome.profile, complete: outcome.complete },
        );
      },
      () => {
        if (job !== mine || controller.signal.aborted) {
          probe.computation({ kind: 'horizon', event: 'abandon', id });
          return;
        }
        // A computation that failed for another reason than a move: its ground is taken as unknown,
        // so that it is computed again when the network returns (HOR-10), never `…` for ever.
        finish({ at, status: 'no-ground' });
      },
    );
  }

  /** HOR-10: incomplete or without ground, and the network has returned since it was computed. */
  function outdated(result: HorizonResult<P>): boolean {
    const incomplete = result.status === 'no-ground' || (result.status === 'done' && !result.complete);
    return incomplete && resultSince < reconnects;
  }

  function atRest(): void {
    const at = centre();
    restedZoom.value = camera.peek().zoom;
    const current = horizon.peek();
    if (same(current.at, at)) {
      // A zoom alone computes nothing again (HOR-10); a computation that a move abandoned goes on,
      // and an incomplete result is computed again when the network returned during the move.
      if (current.status === 'computing' && job === null) computeHorizon(at);
      else if (outdated(current)) computeHorizon(at, true);
      return;
    }
    const known = kept.get(keyOf(at));
    if (known !== undefined) {
      abandonHorizon();
      keepProfile(known);
      horizon.value = known;
      return;
    }
    computeHorizon(at);
  }

  // --- altitude (ELEV-7, ELEV-8, ELEV-11) -------------------------------------------------------
  const altitude = signal<Altitude>('computing');
  let altitudeEpoch = 0;
  let altitudeAt: LatLon | null = null;
  let altitudeRequest: AbortController | null = null;

  function evaluateAltitude(at: LatLon): void {
    const previous = altitudeRequest;
    altitudeRequest = null;
    altitudeAt = at;
    const controller = new AbortController();
    const value = terrain.altitude(forTerrain(at), altitudeEpoch, controller.signal);
    // The previous location's request is given up only once the new one waits for its tiles: a
    // tile that both need goes on loading, not cancelled and requested again at every move of a
    // drag (NET-4); a tile that only the previous location needed is abandoned (ELEV-8).
    previous?.abort();
    if (!(value instanceof Promise)) {
      altitude.value = value === 'unknown' ? 'unknown' : { metres: value };
      return;
    }
    altitudeRequest = controller;
    altitude.value = 'computing';
    value.then(
      (v) => {
        if (altitudeRequest !== controller) return;
        altitudeRequest = null;
        altitude.value = v === 'unknown' ? 'unknown' : { metres: v };
      },
      () => undefined,
    );
  }

  // --- the camera and the network ----------------------------------------------------------------
  let lastRestAt: LatLon | null = null;
  const stopCamera = effect(() => {
    const c = camera.value;
    const isMoving = moving.value;
    const at: LatLon = { lat: c.lat, lon: c.lon };
    if (altitudeAt === null || !same(altitudeAt, at)) evaluateAltitude(at);
    if (isMoving) {
      // DOM-12: nothing for the horizon starts or goes on while the camera moves.
      abandonHorizon();
      return;
    }
    if (lastRestAt !== null && !same(lastRestAt, at)) {
      // NET-10: the altitude's need changes when the camera rests at another location.
      altitudeEpoch++;
      if (altitude.peek() === 'unknown' || altitudeRequest !== null) evaluateAltitude(at);
    }
    lastRestAt = at;
    atRest();
  });

  let wasOnline = online.peek();
  const stopNetwork = effect(() => {
    const isOnline = online.value;
    const returned = isOnline && !wasOnline;
    wasOnline = isOnline;
    if (!returned) return;
    terrain.networkReturned?.();
    reconnects++;
    // ELEV-11, HOR-10: determined again when the network returns. A horizon being computed is
    // looked at again when it ends, and one of a moving camera when the camera rests.
    altitudeEpoch++;
    if (altitudeAt !== null) evaluateAltitude(altitudeAt);
    const r = horizon.peek();
    if (outdated(r) && !moving.peek() && same(r.at, centre())) computeHorizon(r.at, true);
  });

  // --- what is shown ------------------------------------------------------------------------------
  // The horizon's result while the crosshair is where it was computed: as soon as the crosshair
  // moves, `…` (PSUN-10, SUN-6, SUN-9); a zoom about the crosshair moves the map but not the
  // crosshair, and computes nothing (HOR-10), so its result stays shown (PSUN-9: `…` only while the
  // horizon is being computed; architecture §11 D44).
  const here = computed(() => {
    const r = horizon.value;
    return same(r.at, camera.value) ? r : null;
  });

  const state = computed<PointState>(() => {
    const r = here.value;
    if (r === null || r.status === 'computing') return 'not computed';
    if (r.status === 'no-ground') return 'unknown';
    return terrain.state(r.profile, deps.sun.value);
  });

  const periods = computed<Headline>(() => {
    const r = horizon.value;
    if (r.status === 'computing') return 'computing';
    if (r.status === 'no-ground') return 'unknown';
    const p = terrain.periods(r.profile, time.day.value, forTerrain(r.at));
    return p === 'unknown' ? 'unknown' : { periods: p };
  });

  const headline = computed<Headline>(() => (here.value === null ? 'computing' : periods.value));

  const daySource = computed(() =>
    deps.overlay.value === 'sun-shade' && restedZoom.value >= DAY_SOURCE_MIN_ZOOM ? deps.sunShadeDay : null,
  );

  // TIME-15: the day's states and progress for the selected date and step. At rest the overlay's day
  // is that of the selected date and step (it follows them at once); while the camera moves it is
  // not looked at: the overlay stops, and below zoom 11 even drops its day. So the strip takes the
  // day as it was when the camera last rested (TIME-16), and only for the date and step it was
  // taken for: after a new date or step during the move, that day has no state for any step yet.
  const liveDay = computed((): DayStrip => {
    const view = daySource.value?.value ?? null;
    return {
      dayStart: time.day.value.start,
      stepMinutes: time.stepMinutes.value,
      states: view?.stepStates.value ?? [],
      progress: view?.progressPercent.value ?? 0,
    };
  });
  const restedDay = signal(liveDay.peek());
  const stopRestedDay = effect(() => {
    const live = liveDay.value;
    if (!moving.value) restedDay.value = live;
  });
  const shownDay = computed((): DayStrip | null => {
    const day = moving.value ? restedDay.value : liveDay.value;
    return day.dayStart === time.day.value.start && day.stepMinutes === time.stepMinutes.value ? day : null;
  });

  const strip = computed(() => {
    const r = horizon.value;
    const steps = daySteps(time.day.value, time.stepMinutes.value);
    const at = forTerrain(r.at);
    const fromDay = daySource.value !== null;
    const dayStates = fromDay ? (shownDay.value?.states ?? []) : null;
    const states = steps.map((t, k): DrawnState => {
      const sun = sunPositionFrom(solarCoordinates(t), at.lat, at.lon);
      let s: PointState;
      if (dayStates !== null) s = dayStates[k] ?? 'not computed';
      else if (r.status === 'computing') s = 'not computed';
      else if (r.status === 'no-ground') s = 'unknown';
      else s = terrain.state(r.profile, sun);
      return stripState(sun.upperEdgeDeg, s);
    });
    return { steps, states };
  });

  const progress = computed(() => {
    if (daySource.value !== null) return shownDay.value?.progress ?? 0;
    return horizon.value.status === 'computing' ? 0 : 100;
  });

  return {
    altitude,
    headline,
    state,
    badge: computed(() => badgeState(state.value, deps.sun.value.upperEdgeDeg)),
    lineStyle: computed(() => sunLineStyle(state.value, deps.sun.value.upperEdgeDeg)),
    strip,
    progress,
    dispose() {
      stopCamera();
      stopNetwork();
      stopRestedDay();
      abandonHorizon();
      altitudeRequest?.abort();
    },
  };
}
