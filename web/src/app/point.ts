/**
 * The crosshair's terrain results and when they are computed (3.4–3.6, DOM-12, TIME-14 to TIME-17):
 *
 * - the altitude (ELEV-7, ELEV-8, ELEV-11) follows the crosshair at every move; it is at once where
 *   its tiles are held, else `…` until they arrive; a move on abandons the previous location's tiles;
 * - the horizon (HOR-10) is computed only for a camera at rest, once per location (complete profiles
 *   are kept), again when the network returns after an incomplete or groundless result; a move
 *   abandons a running computation (DOM-12);
 * - from the horizon: the state at the selected time (PSUN-2), the sun periods (PSUN-6, PSUN-7) and
 *   the strip (TIME-14 to TIME-16), with nothing of a previous location shown for a new one.
 *
 * The terrain itself (elevation tiles, the tracer, the sunshine rules) comes through `PointTerrain`,
 * so that this scheduling is tested on its own.
 */
import { computed, effect, signal } from '@preact/signals';
import type { ReadonlySignal } from '@preact/signals';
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
import { wrapLongitude } from './sun';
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
    horizon.value = { at, status: 'computing' };
    const id = nextJobId++;
    probe.computation({ kind: 'horizon', event: 'start', id });
    terrain.horizon(forTerrain(at), horizonEpoch, controller.signal).then(
      (outcome) => {
        if (job !== mine) {
          probe.computation({ kind: 'horizon', event: 'abandon', id });
          return;
        }
        job = null;
        probe.computation({ kind: 'horizon', event: 'end', id });
        const result: HorizonResult<P> =
          outcome.ground === 'unknown'
            ? { at, status: 'no-ground' }
            : { at, status: 'done', profile: outcome.profile, complete: outcome.complete };
        if (result.status === 'done' && result.complete) keepProfile(result);
        horizon.value = result;
      },
      () => {
        if (job !== mine || controller.signal.aborted) {
          probe.computation({ kind: 'horizon', event: 'abandon', id });
          return;
        }
        // A computation that failed for another reason than a move: its ground is taken as unknown,
        // so that it is computed again when the network returns (HOR-10), never `…` for ever.
        job = null;
        probe.computation({ kind: 'horizon', event: 'end', id });
        horizon.value = { at, status: 'no-ground' };
      },
    );
  }

  function atRest(): void {
    const at = centre();
    restedZoom.value = camera.peek().zoom;
    const current = horizon.peek();
    if (same(current.at, at)) {
      // A zoom alone computes nothing again (HOR-10); a computation that a move abandoned goes on.
      if (current.status === 'computing' && job === null) computeHorizon(at);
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
    // ELEV-11, HOR-10: determined again when the network returns.
    altitudeEpoch++;
    if (altitudeAt !== null) evaluateAltitude(altitudeAt);
    const r = horizon.peek();
    const incomplete = r.status === 'no-ground' || (r.status === 'done' && !r.complete);
    if (incomplete && !moving.peek() && same(r.at, centre())) computeHorizon(r.at, true);
  });

  // --- what is shown ------------------------------------------------------------------------------
  // The horizon's result while the camera rests where it was computed: any gesture, fling or
  // animation shows `…` (SUN-6's "while the map moves", PSUN-10, SUN-9), also a zoom about the
  // crosshair, which then shows the kept result again without computing it anew (HOR-10).
  const here = computed(() => {
    const r = horizon.value;
    return !moving.value && same(r.at, camera.value) ? r : null;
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

  const strip = computed(() => {
    const r = horizon.value;
    const steps = daySteps(time.day.value, time.stepMinutes.value);
    const at = forTerrain(r.at);
    const source = daySource.value;
    const dayStates = source?.value?.stepStates.value ?? null;
    const states = steps.map((t, k): DrawnState => {
      const sun = sunPositionFrom(solarCoordinates(t), at.lat, at.lon);
      let s: PointState;
      if (source !== null) s = dayStates?.[k] ?? 'not computed';
      else if (r.status === 'computing') s = 'not computed';
      else if (r.status === 'no-ground') s = 'unknown';
      else s = terrain.state(r.profile, sun);
      return stripState(sun.upperEdgeDeg, s);
    });
    return { steps, states };
  });

  const progress = computed(() => {
    const source = daySource.value;
    if (source !== null) return source.value?.progressPercent.value ?? 0;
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
      abandonHorizon();
      altitudeRequest?.abort();
    },
  };
}
