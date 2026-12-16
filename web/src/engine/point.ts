// The crosshair's location, sun, horizon, sun periods, state and strip (INFO-2, INFO-6 to INFO-8,
// INFO-10, LIGHT-1, LIGHT-2, TERR-4, TERR-5, VIEW-8; D4.9). The altitude is `point-altitude.ts`.
//
// - Every frame (VIEW-8): the location is the camera's centre; the sun is the stated sun of step 202
//   where one is stated, else the sun at the selected time and the location; the events are those of the
//   selected day at the location (SKY-3).
// - At rest only (VIEW-8, INFO-2): the horizon of the resting crosshair. A stated horizon (STEPS 4.3)
//   within 0.00015° in latitude and in longitude, the nearer of two, replaces it and reads no terrain.
//   Else a complete horizon computed at the same place earlier in this page is reused (INFO-2 MAY, D9
//   gap 5); else it is computed in a worker (`ctx.compute`, purpose `horizon`), recorded in `ctx.stats`
//   as a horizon computation from its start to its end. A move of the camera cancels it, and the
//   elevation requests that wait for it are dropped (VIEW-8, NETW-9). A zoom, a date or a time alone
//   changes nothing (INFO-2). The tiles that failed are asked for again when the need changes, that is
//   when a computation starts at another place, and when the network returns (NETW-8); on the
//   network's return a horizon that is incomplete or has no ground height is computed again (INFO-2).
// - Night needs no terrain (SKY-4): a horizon is computed only where the selected day has an instant
//   with the sun's upper edge above 0°. So in the polar night no terrain is read; the day's periods are
//   `none this day` at once (reading of LIGHT-2 against SKY-4, c4 gap 1). A stated sun up on such a day
//   (step 202) needs terrain for the state alone, which follows it; the strip and the periods follow the
//   computed sun, which is down all day. So only its direction is traced, by the glimpse below, never the
//   whole horizon: near the Web Mercator limit that would take thousands of elevation tiles, more than
//   NETW-4 lets start in 10 s (400) or in an hour (2000), and would hold back the glimpse's own tiles.
// - The sun periods (LIGHT-2) of the selected day at the resting crosshair, on the main thread from
//   its horizon (BUDGET-4: 50 ms): pending while the camera moves and while the horizon is computed
//   (INFO-8 `Sunshine …`), unknown without a horizon or where the state is unknown by day.
// - The state at the selected time (INFO-7): night first (SKY-4, known at once, also while the camera
//   moves), else not computed while the camera moves, else LIGHT-1 against the horizon with the stated
//   sun where there is one. While the horizon is pending (computed, or not computed on a day without
//   daylight), LIGHT-1 needs it only in the sun's direction:
//   the two grid azimuths beside the sun's are traced alone in a job of their own (purpose `state`, whose
//   tiles go before the horizon's), and the state is LIGHT-1 against them once they are in. One azimuth is
//   traced by the same code alone or among 1440 (D6.1), so the state is the one the whole horizon gives;
//   it shows before the far tiles of the other directions have come (PRIN-4: slow answers, few at a time).
// - The strip (INFO-6): one state per step of the selected day for the resting crosshair, computed sun
//   (step 202: the strip is computed as usual). Night first; then, with `Sun & shade` at zoom 11 or more,
//   the overlay's cell under the crosshair in that step; else the crosshair's own state. It keeps its
//   states while the camera moves. The progress is the share of the steps that are not `not computed`.

import { computed, effect, type ReadonlySignal, signal } from '@preact/signals';
import type { AppContext, HarnessSeed } from '../app/context.ts';
import { project } from '../core/earth.ts';
import { HORIZON_AZIMUTHS, type Horizon } from '../core/horizon.ts';
import { CELL_NIGHT, CELL_SHADE, CELL_SUN, CELL_UNKNOWN } from '../core/overlay.ts';
import { type SunEvents, type SunPosition, sunEvents, sunPosition } from '../core/sun.ts';
import { isNight, pointState, type SunPeriods, sunPeriods, sunUpperEdge } from '../core/sunshine.ts';
import { formatClock, formatOffset, type ZoneRules } from '../core/time.ts';
import type { Instant, LatLon, LocalDate, StepState, SunState } from '../core/types.ts';
import type { OverlayEngine, OverlayImage } from './overlay-engine.ts';
import { createAltitudeSignal } from './point-altitude.ts';
import { durationText } from './stats.ts';

export type Loadable<T> =
  { readonly is: 'pending' } | { readonly is: 'ready'; readonly value: T } | { readonly is: 'unknown' };

export interface StripStep {
  readonly start: Instant;
  readonly state: StepState;
}

export interface PointService {
  /** Follows the camera every frame (VIEW-8). */
  readonly location: ReadonlySignal<LatLon>;
  /** The stated sun of step 202 where one applies. */
  readonly sun: ReadonlySignal<SunPosition>;
  readonly events: ReadonlySignal<SunEvents>;
  /** INFO-1 */
  readonly altitude: ReadonlySignal<Loadable<number>>;
  /** Of the resting crosshair (INFO-2); a stated horizon of 4.3 replaces the computed one. */
  readonly horizon: ReadonlySignal<Loadable<Horizon>>;
  /** INFO-8 */
  readonly periods: ReadonlySignal<Loadable<SunPeriods>>;
  /** INFO-7, of the selected time. */
  readonly state: ReadonlySignal<StepState>;
  /** INFO-6, of the selected day. */
  readonly strip: ReadonlySignal<readonly StripStep[]>;
  /** INFO-6 */
  readonly progress: ReadonlySignal<{ done: number; total: number } | null>;
  /** The hook's world steps (D5.3): stated horizons and a stated sun for the crosshair. */
  setStatedHorizons(horizons: HarnessSeed['horizons']): void;
  setStatedSun(sun: SunPosition | null): void;
}

// --- pure parts --------------------------------------------------------------------------------------

/** STEPS 4.3: a stated horizon applies within this of its location, in latitude and in longitude. */
export const STATED_WITHIN_DEG = 0.00015;
/** Two resting places closer than this are the same location (a zoom about the crosshair moves it by less). */
export const SAME_PLACE_DEG = 1e-9;
/** The complete horizons kept for places visited (D9 gap 5): 1440 angles each, about 6 KB. */
export const HORIZONS_KEPT = 64;

const LOADING: Loadable<never> = { is: 'pending' };
const UNKNOWN: Loadable<never> = { is: 'unknown' };

/** The job queue's priority of the state's own job: before the overlay's steps, which wait for a worker. */
export const STATE_JOB_PRIORITY = 10;

/** The two grid azimuths that LIGHT-1 reads for a sun at this azimuth (`horizonBounds`), in grid indices. */
export function sunAzimuthIndices(azimuth: number): readonly [number, number] {
  const grid = 360 / HORIZON_AZIMUTHS;
  let i = Math.floor((((azimuth / grid) % HORIZON_AZIMUTHS) + HORIZON_AZIMUTHS) % HORIZON_AZIMUTHS);
  if (i >= HORIZON_AZIMUTHS) i = 0;
  return [i, (i + 1) % HORIZON_AZIMUTHS];
}

export const samePlace = (a: LatLon, b: LatLon): boolean =>
  Math.abs(a.lat - b.lat) < SAME_PLACE_DEG && Math.abs(a.lon - b.lon) < SAME_PLACE_DEG;

/** A stated horizon of the seed or the hook, as `core/horizon.ts` takes it. */
export function statedHorizon(entry: HarnessSeed['horizons'][number]): Horizon {
  const angles = Float32Array.from({ length: HORIZON_AZIMUTHS }, (_, i) => entry.angles[i] ?? Number.NaN);
  if (entry.upper === undefined) return { angles };
  const given = entry.upper;
  return { angles, upper: Float32Array.from({ length: HORIZON_AZIMUTHS }, (_, i) => given[i] ?? angles[i] ?? 0) };
}

/** STEPS 4.3: the stated horizon that applies at a position: within 0.00015° in latitude and in longitude of
 *  its location, the nearer one where two are that near; null where none is. */
export function statedHorizonAt(horizons: HarnessSeed['horizons'], p: LatLon): HarnessSeed['horizons'][number] | null {
  let best: HarnessSeed['horizons'][number] | null = null;
  let bestD = Number.POSITIVE_INFINITY;
  for (const h of horizons) {
    const dLat = Math.abs(h.at.lat - p.lat);
    let dLon = Math.abs(h.at.lon - p.lon) % 360;
    if (dLon > 180) dLon = 360 - dLon;
    if (!(dLat <= STATED_WITHIN_DEG && dLon <= STATED_WITHIN_DEG)) continue;
    const d = dLat * dLat + dLon * dLon;
    if (d < bestD) {
      best = h;
      bestD = d;
    }
  }
  return best;
}

/** TERR-5: there is no horizon where the ground height at the position is unknown (every angle NaN). */
export function noHorizon(h: Horizon): boolean {
  if (h.eye !== undefined && Number.isNaN(h.eye)) return true;
  for (let i = 0; i < h.angles.length; i++) if (!Number.isNaN(h.angles[i] as number)) return false;
  return true;
}

/** TERR-5: some direction is incomplete (its upper bound above its lower one), or unknown. */
export function incomplete(h: Horizon): boolean {
  for (let i = 0; i < h.angles.length; i++) {
    const a = h.angles[i] as number;
    if (Number.isNaN(a)) return true;
    const u = h.upper?.[i];
    if (u !== undefined && (Number.isNaN(u) || u > a)) return true;
  }
  return false;
}

/** SKY-3, SKY-4: whether the sun's upper edge is above 0° at some instant of the day. A day whose sun stays
 *  below the horizon (SKY-3 `wholeDay: 'below'`, the centre below −0.833°) has none, as the edge lies at most
 *  0.266° above the centre there. */
export function hasDaylight(date: LocalDate, p: LatLon, z: ZoneRules): boolean {
  return sunEvents(date, p, z).wholeDay !== 'below';
}

/** LIGHT-2, INFO-8: the day's sun periods from the horizon's state; a day without daylight has none, whatever
 *  is known of the horizon (SKY-4). Unknown where `sunPeriods` finds them incomplete. */
export function periodsOf(
  date: LocalDate,
  p: LatLon,
  z: ZoneRules,
  horizon: Loadable<Horizon>,
  daylight: boolean,
): Loadable<SunPeriods> {
  if (!daylight) return { is: 'ready', value: { periods: [], totalMs: 0, complete: true } };
  if (horizon.is !== 'ready') return horizon;
  const periods = sunPeriods(date, p, z, horizon.value);
  return periods.complete ? { is: 'ready', value: periods } : UNKNOWN;
}

/** INFO-6: the state of each step for a point; night first. `cell` gives the overlay's state of a step (null:
 *  not computed); without it, the point's own state from the horizon. */
export function stripOf(
  steps: readonly Instant[],
  p: LatLon,
  horizon: Loadable<Horizon>,
  cell?: (step: Instant) => SunState | null,
): StripStep[] {
  return steps.map((start) => {
    const sun = sunPosition(start, p);
    if (isNight(sunUpperEdge(sun))) return { start, state: 'night' };
    if (cell !== undefined) return { start, state: cell(start) ?? 'not computed' };
    if (horizon.is === 'pending') return { start, state: 'not computed' };
    return { start, state: pointState(start, p, horizon.is === 'ready' ? horizon.value : null, sun) };
  });
}

/** INFO-6: the share of the steps that are ready to show. */
export function progressOf(strip: readonly StripStep[]): { done: number; total: number } | null {
  if (strip.length === 0) return null;
  return { done: strip.filter((s) => s.state !== 'not computed').length, total: strip.length };
}

const CELL_STATES: Readonly<Record<number, SunState>> = {
  [CELL_SUN]: 'sun',
  [CELL_SHADE]: 'shade',
  [CELL_UNKNOWN]: 'unknown',
  [CELL_NIGHT]: 'night',
};

/** The state of the cell of an overlay image that holds a position; null where the image does not cover it. */
export function imageCellAt(image: OverlayImage, p: LatLon): SunState | null {
  const { grid } = image;
  const w = project(p, grid.zoom);
  const c = Math.floor(w.x / grid.cellPt) - grid.c0;
  const r = Math.floor(w.y / grid.cellPt) - grid.r0;
  if (c < 0 || r < 0 || c >= grid.cols || r >= grid.rows) return null;
  return CELL_STATES[image.cells[r * grid.cols + c] as number] ?? null;
}

/** INFO-8: a time of the headline, `HH:mm`, with its UTC offset where it differs from the selected time's. */
export function headlineTime(t: Instant, selected: Instant, z: ZoneRules): string {
  const clock = formatClock(t, z);
  // The offset of the minute that is shown.
  const shown = Math.floor(t / 60_000 + 0.5) * 60_000;
  return z.offsetAt(shown) === z.offsetAt(selected) ? clock : `${clock} ${formatOffset(shown, z)}`;
}

/** INFO-8: the periods of the headline, each `<from>–<to>`; null for `…`, `unknown` and `none this day`. */
export function headlinePeriods(periods: SunPeriods, selected: Instant, z: ZoneRules): string[] {
  return periods.periods.map((q) => `${headlineTime(q.start, selected, z)}–${headlineTime(q.end, selected, z)}`);
}

/** INFO-8: the whole text of the headline. */
export function headlineText(periods: Loadable<SunPeriods>, selected: Instant, z: ZoneRules): string {
  if (periods.is === 'pending') return 'Sunshine …';
  if (periods.is === 'unknown') return 'Sunshine unknown';
  const parts = headlinePeriods(periods.value, selected, z);
  return parts.length === 0 ? 'Sunshine none this day' : `Sunshine ${parts.join(', ')}`;
}

// --- the service -------------------------------------------------------------------------------------

/** The horizon of a resting place, as far as it is known. */
interface Rest {
  readonly at: LatLon;
  readonly zoom: number;
  readonly horizon: Loadable<Horizon>;
  /** Where it came from: a stated horizon, a kept or computed one, or nothing yet (no daylight). */
  readonly source: 'stated' | 'terrain' | 'none';
  /** INFO-2: computed again on the network's return. */
  readonly renewable: boolean;
}

export function createPointService(
  ctx: AppContext,
  opts: {
    /** In place of the altitude of `point-altitude.ts` (tests). */
    altitude?: ReadonlySignal<Loadable<number>>;
  } = {},
): PointService {
  const { platform, camera, selection } = ctx;
  const seed = platform.seed;
  const works = seed?.mode === 'works';

  const stated = signal<HarnessSeed['horizons']>(seed?.horizons ?? []);
  const statedSun = signal<SunPosition | null>(seed?.sun ?? null);

  const location = computed<LatLon>(() => camera.camera.value.centre);
  const sun = computed<SunPosition>(() => statedSun.value ?? sunPosition(selection.time.value, location.value));
  const events = computed<SunEvents>(() => sunEvents(selection.date.value, location.value, selection.zone.value));

  /** The horizon of the last resting place; it stays while the camera moves (the strip keeps its states). */
  const rest = signal<Rest | null>(null);
  const moving = computed(() => camera.resting.value === null);

  /** The overlay engine, built after this service (D4.5); null before and where there is none. */
  const overlay = (): OverlayEngine | null => {
    try {
      return (ctx.overlay as OverlayEngine | undefined) ?? null;
    } catch {
      return null;
    }
  };

  // --- the horizon ------------------------------------------------------------------------------------

  const kept: { at: LatLon; horizon: Horizon }[] = [];
  const keep = (at: LatLon, horizon: Horizon): void => {
    const i = kept.findIndex((k) => samePlace(k.at, at));
    if (i >= 0) kept.splice(i, 1);
    kept.push({ at, horizon });
    if (kept.length > HORIZONS_KEPT) kept.shift();
  };
  const keptAt = (at: LatLon): Horizon | null => {
    const i = kept.findIndex((k) => samePlace(k.at, at));
    if (i < 0) return null;
    const [k] = kept.splice(i, 1);
    if (k === undefined) return null;
    kept.push(k);
    return k.horizon;
  };

  let job: { readonly at: LatLon; readonly abort: AbortController } | null = null;

  // The state in the sun's direction while the horizon is pending (see the head of this file).
  const glimpse = signal<{
    readonly at: LatLon;
    readonly indices: readonly [number, number];
    readonly horizon: Horizon;
  } | null>(null);
  let glimpseJob: {
    readonly at: LatLon;
    readonly indices: readonly [number, number];
    readonly abort: AbortController;
  } | null = null;
  const cancelGlimpse = (): void => {
    if (glimpseJob === null) return;
    glimpseJob.abort.abort(new Error('the state is no longer needed'));
    glimpseJob = null;
    ctx.elevation.cancel('state');
  };

  /** The whole horizon's job alone; the glimpse is left to its own effect. */
  const cancelHorizon = (): void => {
    if (job === null) return;
    job.abort.abort(new Error('the camera moved'));
    job = null;
    ctx.elevation.cancel('horizon');
  };

  const cancelJob = (): void => {
    cancelGlimpse();
    cancelHorizon();
  };

  const compute = (at: LatLon, zoom: number): void => {
    cancelJob();
    glimpse.value = null;
    const abort = new AbortController();
    const mine = { at, abort };
    job = mine;
    rest.value = { at, zoom, horizon: LOADING, source: 'terrain', renewable: false };
    // NETW-8: the need has changed, or the network has returned: failed tiles may be asked for again.
    ctx.compute.renew();
    const end = ctx.stats.begin('horizon');
    ctx.compute.run('horizon', { p: at }, { purpose: 'horizon', signal: abort.signal }).then(
      (h) => {
        end();
        if (job !== mine) return;
        job = null;
        cancelGlimpse();
        const now = rest.peek();
        const z = now !== null && samePlace(now.at, at) ? now.zoom : zoom;
        if (noHorizon(h)) {
          rest.value = { at, zoom: z, horizon: UNKNOWN, source: 'terrain', renewable: true };
          return;
        }
        const partial = incomplete(h);
        if (!partial) keep(at, h);
        rest.value = { at, zoom: z, horizon: { is: 'ready', value: h }, source: 'terrain', renewable: partial };
      },
      () => {
        end();
        if (job !== mine) return; // cancelled
        job = null;
        cancelGlimpse();
        const now = rest.peek();
        const z = now !== null && samePlace(now.at, at) ? now.zoom : zoom;
        rest.value = { at, zoom: z, horizon: UNKNOWN, source: 'terrain', renewable: true };
      },
    );
  };

  /** Whether a place needs its whole horizon on the selected day: daylight. A stated sun up on a day without
   *  daylight needs its own direction alone, which the glimpse traces (see the head of this file). */
  const needs = (at: LatLon): boolean => hasDaylight(selection.date.value, at, selection.zone.value);

  if (!works) {
    effect(() => {
      const r = camera.resting.value;
      if (r === null) {
        // VIEW-8: nothing starts, and nothing is requested for the horizon, while the camera moves.
        cancelJob();
        return;
      }
      const at = r.centre;
      const given = statedHorizonAt(stated.value, at);
      const need = needs(at);
      const now = rest.peek();
      const here = now !== null && samePlace(now.at, at);
      if (given !== null) {
        cancelJob();
        rest.value = {
          at,
          zoom: r.zoom,
          horizon: { is: 'ready', value: statedHorizon(given) },
          source: 'stated',
          renewable: false,
        };
        return;
      }
      // INFO-2: a zoom, a date or a time alone computes nothing again.
      if (here && job !== null && samePlace(job.at, at)) {
        if (now.zoom !== r.zoom) rest.value = { ...now, zoom: r.zoom };
        return;
      }
      if (here && now.source === 'terrain' && now.horizon.is !== 'pending') {
        if (now.zoom !== r.zoom) rest.value = { ...now, zoom: r.zoom };
        return;
      }
      const known = keptAt(at);
      if (known !== null) {
        cancelJob();
        rest.value = { at, zoom: r.zoom, horizon: { is: 'ready', value: known }, source: 'terrain', renewable: false };
        return;
      }
      if (!need) {
        // SKY-4: no terrain is read for a day without daylight; the horizon waits until a day needs it. The
        // glimpse of a stated sun that is up there is left to its effect, which keeps it while it covers the sun.
        cancelHorizon();
        if (!(here && now.source === 'none' && now.zoom === r.zoom)) {
          rest.value = { at, zoom: r.zoom, horizon: LOADING, source: 'none', renewable: false };
        }
        return;
      }
      compute(at, r.zoom);
    });

    // The state in the sun's direction while the horizon of the resting crosshair is computed, or, on a day
    // without daylight, is not computed at all (a stated sun up there).
    effect(() => {
      const r = rest.value;
      const waits =
        r !== null && r.horizon.is === 'pending' && (r.source === 'none' || (r.source === 'terrain' && job !== null));
      if (moving.value || r === null || !waits) {
        cancelGlimpse();
        return;
      }
      // The sun of the resting place, which the state reads there.
      const s = statedSun.value ?? sunPosition(selection.time.value, r.at);
      if (isNight(sunUpperEdge(s))) {
        // SKY-4: no terrain is read at night. A job of a time by day ends: with tiles that do not come it
        // would hold its worker, and the overlay's step at the selected time would wait for it (OVL-6).
        cancelGlimpse();
        return;
      }
      const at = r.at;
      const indices = sunAzimuthIndices(s.azimuth);
      const covers = (g: { at: LatLon; indices: readonly [number, number] } | null): boolean =>
        g !== null && samePlace(g.at, at) && g.indices[0] === indices[0] && g.indices[1] === indices[1];
      if (covers(glimpse.peek()) || covers(glimpseJob)) return;
      cancelGlimpse();
      const abort = new AbortController();
      const mine = { at, indices, abort };
      glimpseJob = mine;
      ctx.compute
        .run(
          'horizon',
          { p: at, azimuthIndices: [...indices] },
          { purpose: 'state', signal: abort.signal, priority: STATE_JOB_PRIORITY, onReport: () => {} },
        )
        .then(
          (h) => {
            if (glimpseJob !== mine) return;
            glimpseJob = null;
            glimpse.value = { at, indices, horizon: h };
          },
          () => {
            if (glimpseJob === mine) glimpseJob = null;
          },
        );
    });

    // INFO-2: on the network's return, a horizon that is incomplete or has no ground height is computed again.
    let returned = ctx.connectivity.returned.peek();
    ctx.connectivity.returned.subscribe((n) => {
      if (n === returned) return;
      returned = n;
      const now = rest.peek();
      const r = camera.resting.peek();
      if (now === null || r === null || !samePlace(now.at, r.centre) || !now.renewable || job !== null) return;
      compute(now.at, r.zoom);
    });
  }

  const horizon = computed<Loadable<Horizon>>(() => {
    if (moving.value) return LOADING;
    const r = rest.value;
    return r === null ? LOADING : r.horizon;
  });

  // --- the periods --------------------------------------------------------------------------------------

  const periods = signal<Loadable<SunPeriods>>(LOADING);
  effect(() => {
    if (moving.value) {
      periods.value = LOADING;
      return;
    }
    const r = rest.value;
    const date = selection.date.value;
    const zone = selection.zone.value;
    if (r === null) {
      periods.value = LOADING;
      return;
    }
    const daylight = hasDaylight(date, r.at, zone);
    const elapsed = platform.clock.stopwatch();
    const next = periodsOf(date, r.at, zone, r.horizon, daylight);
    if (daylight && r.horizon.is === 'ready') ctx.stats.setLine('timings', 'Sun periods', durationText(elapsed()));
    periods.value = next;
  });

  // --- the state and the strip --------------------------------------------------------------------------

  const state = computed<StepState>(() => {
    const p = location.value;
    const t = selection.time.value;
    const s = sun.value;
    if (isNight(sunUpperEdge(s))) return 'night';
    if (moving.value) return 'not computed';
    const r = rest.value;
    if (r === null || !samePlace(r.at, p)) return 'not computed';
    if (r.horizon.is === 'pending') {
      // LIGHT-1 in the sun's direction alone, once that is in (see the head of this file).
      const g = glimpse.value;
      const indices = sunAzimuthIndices(s.azimuth);
      if (g === null || !samePlace(g.at, p) || g.indices[0] !== indices[0] || g.indices[1] !== indices[1]) {
        return 'not computed';
      }
      return pointState(t, p, g.horizon, s);
    }
    return pointState(t, p, r.horizon.is === 'ready' ? r.horizon.value : null, s);
  });

  const strip = computed<readonly StripStep[]>(() => {
    const steps = selection.steps.value;
    const r = rest.value;
    if (r === null) return stripOf(steps, location.peek(), LOADING);
    const o = overlay();
    if (o?.on.value && r.zoom >= 11) {
      // INFO-6: the engine's states of the cell under the resting crosshair for every computed step of its day.
      const states = o.crosshairStates?.value;
      if (states != null) {
        return stripOf(steps, r.at, r.horizon, (step) => states.states.get(step) ?? null);
      }
      const image = o.image.value;
      return stripOf(steps, r.at, r.horizon, (step) =>
        image !== null && image.step === step && Math.abs(image.grid.zoom - r.zoom) < 1e-9
          ? imageCellAt(image, r.at)
          : null,
      );
    }
    return stripOf(steps, r.at, r.horizon);
  });

  const progress = computed(() => progressOf(strip.value));

  return {
    location,
    sun,
    events,
    altitude: opts.altitude ?? createAltitudeSignal(ctx),
    horizon,
    periods,
    state,
    strip,
    progress,
    setStatedHorizons(horizons): void {
      stated.value = horizons;
    },
    setStatedSun(s): void {
      statedSun.value = s;
    },
  };
}
