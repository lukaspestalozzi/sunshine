import assert from 'node:assert/strict';
import { test } from 'node:test';
import { computed, type ReadonlySignal, type Signal, signal } from '@preact/signals';
import type { AppContext, HarnessSeed } from '../app/context.ts';
import { project } from '../core/earth.ts';
import { completeHorizon, HORIZON_AZIMUTHS, type Horizon } from '../core/horizon.ts';
import { CELL_SHADE, CELL_SUN, type OverlayGrid } from '../core/overlay.ts';
import { daySteps, dayWindow, toLocal, type ZoneRules, zoneRules } from '../core/time.ts';
import type { Instant, LatLon, LocalDate, SunState } from '../core/types.ts';
import { createFakePlatform, DEFAULT_START, type FakePlatform } from '../platform/testing.ts';
import type { CrosshairStates, OverlayEngine, OverlayImage } from './overlay-engine.ts';
import {
  createPointService,
  headlineText,
  imageCellAt,
  incomplete,
  type Loadable,
  noHorizon,
  type PointService,
  periodsOf,
  progressOf,
  STATED_WITHIN_DEG,
  statedHorizon,
  statedHorizonAt,
  stripOf,
  sunAzimuthIndices,
} from './point.ts';
import { createEngineStats } from './stats.ts';

type Camera = AppContext['camera']['camera']['value'];

const INTERLAKEN: LatLon = { lat: 46.6863, lon: 7.8632 };
const ELSEWHERE: LatLon = { lat: 46.8863, lon: 7.8632 };
const LONGYEARBYEN: LatLon = { lat: 78.2232, lon: 15.6267 };
const ZURICH = zoneRules('Europe/Zurich');
const HOUR = 3_600_000;

/** A horizon as a worker gives it: the ground height known. */
const computedHorizon = (angle: number): Horizon => ({ ...completeHorizon(angle), eye: 500 });

interface Job {
  readonly p: LatLon;
  readonly signal: AbortSignal | undefined;
  resolve(h: Horizon): void;
  reject(e: unknown): void;
}

interface Setup {
  readonly p: FakePlatform;
  readonly ctx: AppContext;
  readonly point: PointService;
  readonly camera: { camera: Signal<Camera>; resting: Signal<Camera | null> };
  readonly selection: {
    time: Signal<Instant>;
    date: Signal<LocalDate>;
    zone: Signal<ZoneRules>;
    stepMin: Signal<number>;
  };
  readonly jobs: Job[];
  /** The jobs of the state in the sun's direction (purpose `state`), apart from the horizon's. */
  readonly stateJobs: (Job & { readonly indices: readonly number[] | undefined })[];
  readonly calls: string[];
  /** The purposes whose waiting elevation requests were withdrawn, `state` among them. */
  readonly cancels: string[];
  readonly returned: Signal<number>;
  readonly overlay: { on: Signal<boolean>; image: Signal<OverlayImage | null> } & Partial<OverlayEngine>;
  /** Moves the camera and lets it rest there, or not. */
  move(centre: LatLon, opts?: { zoom?: number; rest?: boolean }): void;
}

/** The engine's `crosshairStates` for the day's steps, from the state of each step (null: not computed). */
function crosshairStatesOf(
  steps: ReadonlySignal<readonly Instant[]>,
  of: (step: Instant) => SunState | null,
): ReadonlySignal<CrosshairStates | null> {
  return computed(() => {
    const states = new Map<Instant, SunState>();
    for (const t of steps.value) {
      const st = of(t);
      if (st !== null) states.set(t, st);
    }
    return { steps: steps.value, states };
  });
}

function setup(
  opts: {
    at?: LatLon;
    zoom?: number;
    start?: Instant;
    zone?: string;
    seed?: Partial<HarnessSeed>;
    /** The overlay engine's state of the cell under the resting crosshair at each step (`crosshairStates`). */
    cells?: (step: Instant) => 'sun' | 'shade' | 'unknown' | 'night' | null;
  } = {},
): Setup {
  const p = createFakePlatform({ seed: opts.seed ?? null, start: opts.start ?? DEFAULT_START });
  const zone = signal(zoneRules(opts.zone ?? 'Europe/Zurich'));
  const start = opts.start ?? DEFAULT_START;
  const l = toLocal(start, zone.value);
  const date = signal<LocalDate>({ y: l.y, m: l.m, d: l.d });
  const time = signal<Instant>(start);
  const stepMin = signal(5);
  const steps = computed(() => daySteps(date.value, zone.value, stepMin.value));
  const first: Camera = { centre: opts.at ?? INTERLAKEN, zoom: opts.zoom ?? 12 };
  const camera = { camera: signal(first), resting: signal<Camera | null>(first) };
  const jobs: Job[] = [];
  const stateJobs: Setup['stateJobs'] = [];
  const calls: string[] = [];
  const cancels: string[] = [];
  const returned = signal(0);
  const overlay = {
    on: signal(false),
    image: signal<OverlayImage | null>(null),
    ...(opts.cells ? { crosshairStates: crosshairStatesOf(steps, opts.cells) } : {}),
  };
  const ctx = { platform: p } as Record<string, unknown>;
  const c = ctx as unknown as AppContext;
  ctx.stats = createEngineStats(c);
  ctx.connectivity = { online: signal(true), returned };
  ctx.elevation = {
    get: () => Promise.reject(new Error('no tiles here')),
    renew: () => calls.push('elevation renew'),
    cancel: (purpose: string) => {
      cancels.push(purpose);
      if (purpose !== 'state') calls.push(`cancel ${purpose}`);
    },
  };
  ctx.compute = {
    run(
      job: string,
      input: { p: LatLon; azimuthIndices?: readonly number[] },
      o: { purpose: string; signal?: AbortSignal },
    ) {
      if (o.purpose === 'state') {
        return new Promise((resolve, reject) => {
          o.signal?.addEventListener('abort', () => reject(o.signal?.reason));
          stateJobs.push({ p: input.p, indices: input.azimuthIndices, signal: o.signal, resolve, reject });
        });
      }
      calls.push(`run ${job} ${o.purpose}`);
      return new Promise((resolve, reject) => {
        o.signal?.addEventListener('abort', () => reject(o.signal?.reason));
        jobs.push({ p: input.p, signal: o.signal, resolve, reject });
      });
    },
    renew: () => calls.push('renew'),
  };
  ctx.camera = camera as unknown as AppContext['camera'];
  ctx.selection = { zone, time, date, stepMin, steps, followsNow: signal(true) } as unknown as AppContext['selection'];
  const altitude: ReadonlySignal<Loadable<number>> = signal({ is: 'pending' });
  const point = createPointService(c, { altitude });
  ctx.overlay = overlay;
  return {
    p,
    ctx: c,
    point,
    camera,
    selection: { time, date, zone, stepMin },
    jobs,
    stateJobs,
    calls,
    cancels,
    returned,
    overlay,
    move(centre, o = {}) {
      const zoom = o.zoom ?? camera.camera.peek().zoom;
      camera.camera.value = { centre, zoom };
      camera.resting.value = o.rest === false ? null : { centre, zoom };
    },
  };
}

const flush = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
const runs = (s: Setup): string[] => s.calls.filter((c) => c.startsWith('run '));
const states = (s: Setup): Set<string> => new Set(s.point.strip.value.map((x) => x.state));
const stepAt = (s: Setup, t: Instant): string | undefined => s.point.strip.value.find((x) => x.start === t)?.state;

const NOON = DEFAULT_START; // 2025-12-21 12:00 in Zurich
const TWO = DEFAULT_START - 10 * HOUR; // 02:00

// --- the pure parts --------------------------------------------------------------------------------------

test('a stated horizon applies within 0.00015° in latitude and longitude, the nearer of two (STEPS 4.3)', () => {
  const a = { at: INTERLAKEN, angles: new Array(HORIZON_AZIMUTHS).fill(10) };
  const b = { at: { lat: INTERLAKEN.lat + 0.0003, lon: INTERLAKEN.lon }, angles: new Array(HORIZON_AZIMUTHS).fill(20) };
  assert.equal(statedHorizonAt([a, b], INTERLAKEN), a);
  assert.equal(statedHorizonAt([a, b], { lat: INTERLAKEN.lat + 0.00014, lon: INTERLAKEN.lon - 0.00014 }), a);
  assert.equal(statedHorizonAt([a, b], { lat: INTERLAKEN.lat + 0.00016, lon: INTERLAKEN.lon }), b);
  assert.equal(statedHorizonAt([a], { lat: INTERLAKEN.lat, lon: INTERLAKEN.lon + STATED_WITHIN_DEG * 1.1 }), null);
  assert.equal(statedHorizonAt([], INTERLAKEN), null);
});

test('a stated horizon with upper bounds is incomplete where the upper lies above the angle (TERR-5)', () => {
  const h = statedHorizon({
    at: INTERLAKEN,
    angles: new Array(HORIZON_AZIMUTHS).fill(-1),
    upper: new Array(HORIZON_AZIMUTHS).fill(80),
  });
  assert.equal(incomplete(h), true);
  assert.equal(noHorizon(h), false);
  assert.equal(incomplete(statedHorizon({ at: INTERLAKEN, angles: new Array(HORIZON_AZIMUTHS).fill(5) })), false);
  assert.equal(noHorizon({ angles: new Float32Array(HORIZON_AZIMUTHS).fill(Number.NaN) }), true);
  assert.equal(noHorizon({ ...completeHorizon(0), eye: Number.NaN }), true);
});

test('the headline: periods, none, …, unknown, a period to the end of the day, offsets (INFO-8)', () => {
  const ny = zoneRules('America/New_York');
  const date = { y: 2025, m: 3, d: 9 };
  const { start, end } = dayWindow(date, ny);
  const value = {
    periods: [{ start: start + 56 * 60_000, end: end - 10 * HOUR - 37 * 60_000 }],
    totalMs: 0,
    complete: true,
  };
  const noon = start + 11 * HOUR; // 12:00 EDT
  assert.equal(headlineText({ is: 'ready', value }, noon, ny), 'Sunshine 00:56 UTC-5–13:23');
  assert.equal(headlineText({ is: 'ready', value }, start + HOUR, ny), 'Sunshine 00:56–13:23 UTC-4');
  assert.equal(headlineText({ is: 'pending' }, noon, ny), 'Sunshine …');
  assert.equal(headlineText({ is: 'unknown' }, noon, ny), 'Sunshine unknown');
  assert.equal(
    headlineText({ is: 'ready', value: { periods: [], totalMs: 0, complete: true } }, noon, ny),
    'Sunshine none this day',
  );
  const day = dayWindow({ y: 2025, m: 6, d: 21 }, ZURICH);
  const whole = { periods: [{ start: day.start, end: day.end }], totalMs: 0, complete: true };
  assert.equal(headlineText({ is: 'ready', value: whole }, day.start + HOUR, ZURICH), 'Sunshine 00:00–00:00');
  const two = {
    periods: [
      { start: day.start + 6 * HOUR, end: day.start + 9 * HOUR },
      { start: day.start + 10 * HOUR + 30_000, end: day.start + 12 * HOUR + 29_000 },
    ],
    totalMs: 0,
    complete: true,
  };
  assert.equal(headlineText({ is: 'ready', value: two }, day.start, ZURICH), 'Sunshine 06:00–09:00, 10:01–12:00');
});

test('the periods: none without daylight whatever the horizon, unknown when incomplete (LIGHT-2, SKY-4)', () => {
  const date = { y: 2025, m: 12, d: 21 };
  assert.deepEqual(periodsOf(date, INTERLAKEN, ZURICH, { is: 'pending' }, false), {
    is: 'ready',
    value: { periods: [], totalMs: 0, complete: true },
  });
  assert.deepEqual(periodsOf(date, INTERLAKEN, ZURICH, { is: 'pending' }, true), { is: 'pending' });
  assert.deepEqual(periodsOf(date, INTERLAKEN, ZURICH, { is: 'unknown' }, true), { is: 'unknown' });
  const between = statedHorizon({
    at: INTERLAKEN,
    angles: new Array(HORIZON_AZIMUTHS).fill(-1),
    upper: new Array(HORIZON_AZIMUTHS).fill(80),
  });
  assert.deepEqual(periodsOf(date, INTERLAKEN, ZURICH, { is: 'ready', value: between }, true), { is: 'unknown' });
  const plain = periodsOf(date, INTERLAKEN, ZURICH, { is: 'ready', value: completeHorizon(0) }, true);
  assert.equal(plain.is, 'ready');
  assert.equal(plain.is === 'ready' && plain.value.periods.length, 1);
});

test('the strip: night first, then the overlay cell or the point own state, and the progress (INFO-6)', () => {
  const date = { y: 2025, m: 12, d: 21 };
  const steps = daySteps(date, ZURICH, 5);
  const pending = stripOf(steps, INTERLAKEN, { is: 'pending' });
  assert.equal(pending.length, 288);
  assert.deepEqual(new Set(pending.map((s) => s.state)), new Set(['night', 'not computed']));
  const progress = progressOf(pending);
  assert.ok(progress !== null && progress.done > 0 && progress.done < 288 && progress.total === 288);
  const unknown = stripOf(steps, INTERLAKEN, { is: 'unknown' });
  assert.deepEqual(new Set(unknown.map((s) => s.state)), new Set(['night', 'unknown']));
  const shade = stripOf(steps, INTERLAKEN, { is: 'ready', value: completeHorizon(80) });
  assert.deepEqual(new Set(shade.map((s) => s.state)), new Set(['night', 'shade']));
  assert.deepEqual(progressOf(shade), { done: 288, total: 288 });
  const cells = stripOf(steps, INTERLAKEN, { is: 'ready', value: completeHorizon(80) }, (t) =>
    t === NOON ? 'sun' : null,
  );
  assert.equal(cells.find((s) => s.start === NOON)?.state, 'sun');
  assert.equal(cells.find((s) => s.start === NOON + 300_000)?.state, 'not computed');
  assert.equal(cells.find((s) => s.start === TWO)?.state, 'night');
  assert.equal(progressOf([]), null);
});

test('the cell of an overlay image under a position, row by row from the north-west', () => {
  const w = project(INTERLAKEN, 11);
  const cellPt = 4;
  const c = Math.floor(w.x / cellPt);
  const r = Math.floor(w.y / cellPt);
  const grid: OverlayGrid = { zoom: 11, cellPt, c0: c - 1, r0: r - 2, cols: 3, rows: 4 };
  const cells = new Uint8Array(12).fill(CELL_SHADE);
  cells[2 * 3 + 1] = CELL_SUN;
  assert.equal(imageCellAt({ grid, step: NOON, cells }, INTERLAKEN), 'sun');
  assert.equal(imageCellAt({ grid: { ...grid, c0: c + 1 }, step: NOON, cells }, INTERLAKEN), null);
});

// --- the service -----------------------------------------------------------------------------------------

test('at launch: night at once, … until the horizon, then the periods, the state and the strip (INFO-2, INFO-6 to 8)', async () => {
  const s = setup();
  assert.deepEqual(runs(s), ['run horizon horizon']);
  assert.deepEqual(s.jobs[0]?.p, INTERLAKEN);
  assert.ok(s.calls.indexOf('renew') < s.calls.indexOf('run horizon horizon'));
  assert.equal(s.point.state.value, 'not computed');
  assert.deepEqual(s.point.periods.value, { is: 'pending' });
  assert.deepEqual(s.point.horizon.value, { is: 'pending' });
  assert.equal(stepAt(s, TWO), 'night');
  assert.equal(stepAt(s, NOON), 'not computed');
  assert.equal(s.ctx.stats.computations.length, 1);
  assert.equal(s.ctx.stats.computations[0]?.endedAt, null);
  s.jobs[0]?.resolve(computedHorizon(0));
  await flush();
  assert.equal(s.point.state.value, 'sun');
  assert.equal(s.point.horizon.value.is, 'ready');
  const periods = s.point.periods.value;
  assert.equal(periods.is === 'ready' && periods.value.periods.length, 1);
  assert.deepEqual(states(s), new Set(['night', 'sun']));
  assert.deepEqual(s.point.progress.value, { done: 288, total: 288 });
  assert.notEqual(s.ctx.stats.computations[0]?.endedAt, null);
  assert.ok(s.ctx.stats.lines.value.has('Sun periods'));
});

test('the grid azimuths that LIGHT-1 reads for a sun: the one at or before it and the next, round the north', () => {
  assert.deepEqual(sunAzimuthIndices(180), [720, 721]);
  assert.deepEqual(sunAzimuthIndices(172.3), [689, 690]);
  assert.deepEqual(sunAzimuthIndices(359.9), [1439, 0]);
  assert.deepEqual(sunAzimuthIndices(-0.1), [1439, 0]);
  assert.deepEqual(sunAzimuthIndices(360), [0, 1]);
});

test("while the horizon is computed, the state comes from the sun's direction alone (LIGHT-1, PRIN-4)", async () => {
  const s = setup();
  assert.equal(s.stateJobs.length, 1);
  const job = s.stateJobs[0]!;
  const azimuth = s.point.sun.value.azimuth;
  assert.deepEqual(job.p, INTERLAKEN);
  assert.deepEqual(job.indices, [...sunAzimuthIndices(azimuth)]);
  assert.equal(s.point.state.value, 'not computed');
  // Only the two azimuths traced; every other angle is NaN, as the worker gives it.
  const angles = new Float32Array(HORIZON_AZIMUTHS).fill(Number.NaN);
  for (const i of job.indices ?? []) angles[i] = 0;
  job.resolve({ angles, eye: 500 });
  await flush();
  assert.equal(s.point.state.value, 'sun');
  assert.deepEqual(s.point.periods.value, { is: 'pending' }, 'the periods wait for the whole horizon');
  assert.equal(stepAt(s, NOON), 'not computed');
  // A time whose sun stands in another direction asks for that one; until it is in, the state is not computed.
  s.selection.time.value = NOON + HOUR;
  await flush();
  assert.equal(s.stateJobs.length, 2);
  assert.deepEqual(s.stateJobs[1]?.indices, [...sunAzimuthIndices(s.point.sun.value.azimuth)]);
  assert.equal(s.point.state.value, 'not computed');
  // The whole horizon ends the state's job and decides from then on.
  s.jobs[0]?.resolve(computedHorizon(80));
  await flush();
  assert.equal(s.stateJobs[1]?.signal?.aborted, true);
  assert.ok(s.cancels.includes('state'));
  assert.equal(s.point.state.value, 'shade');
});

test("the state's own job ends with a move of the camera, its waiting requests withdrawn (VIEW-8)", async () => {
  const s = setup();
  assert.equal(s.stateJobs.length, 1);
  s.move(ELSEWHERE, { rest: false });
  assert.equal(s.stateJobs[0]?.signal?.aborted, true);
  assert.ok(s.cancels.includes('state'));
  assert.equal(s.point.state.value, 'not computed');
  s.move(ELSEWHERE);
  assert.equal(s.stateJobs.length, 2);
  assert.deepEqual(s.stateJobs[1]?.p, ELSEWHERE);
});

test("the state's own job ends when the selected time is night, its waiting requests withdrawn (SKY-4, OVL-6)", async () => {
  // Elevation tiles never answered: the job would hold its worker for good, and the overlay's step at the
  // selected time would wait behind it and the whole horizon.
  const s = setup();
  assert.equal(s.stateJobs.length, 1);
  s.selection.time.value = TWO;
  await flush();
  assert.equal(s.stateJobs[0]?.signal?.aborted, true);
  assert.ok(s.cancels.includes('state'));
  assert.equal(s.stateJobs.length, 1, 'no job of the state at night');
  assert.equal(s.point.state.value, 'night');
  assert.equal(s.jobs[0]?.signal?.aborted, false, 'the whole horizon goes on');
  // Back by day the state asks for the sun's direction again.
  s.selection.time.value = NOON;
  await flush();
  assert.equal(s.stateJobs.length, 2);
});

test('a zoom, a date or a time alone computes no horizon again (INFO-2); a date changes the periods', async () => {
  const s = setup();
  s.jobs[0]?.resolve(computedHorizon(0));
  await flush();
  const before = s.point.periods.value;
  s.move(INTERLAKEN, { zoom: 12, rest: false });
  s.move(INTERLAKEN, { zoom: 13 });
  s.selection.time.value = NOON + HOUR;
  await flush();
  assert.equal(s.point.periods.value.is, 'ready');
  s.selection.date.value = { y: 2025, m: 6, d: 21 };
  await flush();
  assert.equal(runs(s).length, 1);
  const after = s.point.periods.value;
  assert.ok(before.is === 'ready' && after.is === 'ready');
  assert.ok(after.value.totalMs > before.value.totalMs);
  assert.equal(s.ctx.stats.computations.length, 1);
});

test('while the camera moves: …, not computed, the strip kept, the horizon cancelled with its requests (VIEW-8)', async () => {
  const s = setup({ seed: { horizons: [{ at: INTERLAKEN, angles: new Array(HORIZON_AZIMUTHS).fill(80) }] } });
  assert.deepEqual(runs(s), [], 'a stated horizon reads no terrain');
  assert.equal(stepAt(s, NOON), 'shade');
  s.move(ELSEWHERE, { rest: false });
  assert.deepEqual(s.point.periods.value, { is: 'pending' });
  assert.equal(s.point.state.value, 'not computed');
  assert.equal(stepAt(s, NOON), 'shade', 'the strip keeps its states');
  assert.deepEqual(runs(s), []);
  s.move(ELSEWHERE);
  assert.deepEqual(runs(s), ['run horizon horizon']);
  assert.equal(stepAt(s, NOON), 'not computed');
  s.move({ lat: 46.9, lon: 7.9 }, { rest: false });
  assert.equal(s.jobs[0]?.signal?.aborted, true);
  assert.ok(s.calls.includes('cancel horizon'));
  await flush();
  assert.equal(s.ctx.stats.computations[0]?.endedAt !== null, true, 'a cancelled computation has ended');
  s.move(INTERLAKEN);
  assert.equal(stepAt(s, NOON), 'shade');
  assert.equal(runs(s).length, 1);
});

test('a complete horizon of a place visited is kept; another place computes its own (INFO-2, D9 gap 5)', async () => {
  const s = setup();
  s.jobs[0]?.resolve(computedHorizon(0));
  await flush();
  s.move(ELSEWHERE, { rest: false });
  s.move(ELSEWHERE);
  assert.equal(runs(s).length, 2);
  s.jobs[1]?.resolve(computedHorizon(80));
  await flush();
  assert.equal(s.point.state.value, 'shade');
  s.move(INTERLAKEN, { rest: false });
  s.move(INTERLAKEN);
  assert.equal(runs(s).length, 2);
  assert.equal(s.point.state.value, 'sun');
  assert.equal(s.ctx.stats.computations.length, 2);
});

test('no ground height: unknown, computed again on the network return; a complete one is not (INFO-2, TERR-5)', async () => {
  const s = setup();
  s.jobs[0]?.resolve({ ...completeHorizon(Number.NaN), eye: Number.NaN });
  await flush();
  assert.deepEqual(s.point.periods.value, { is: 'unknown' });
  assert.equal(s.point.state.value, 'unknown');
  assert.deepEqual(states(s), new Set(['night', 'unknown']));
  assert.deepEqual(s.point.progress.value, { done: 288, total: 288 });
  s.returned.value = 1;
  assert.equal(runs(s).length, 2);
  s.jobs[1]?.resolve(computedHorizon(0));
  await flush();
  assert.equal(s.point.state.value, 'sun');
  s.returned.value = 2;
  assert.equal(runs(s).length, 2);
});

test('an incomplete horizon gives unknown periods and is computed again on the return; a failed job is unknown', async () => {
  const s = setup();
  const h: Horizon = {
    angles: new Float32Array(HORIZON_AZIMUTHS).fill(-1),
    upper: new Float32Array(HORIZON_AZIMUTHS).fill(80),
    eye: 500,
  };
  s.jobs[0]?.resolve(h);
  await flush();
  assert.deepEqual(s.point.periods.value, { is: 'unknown' });
  s.returned.value = 1;
  assert.equal(runs(s).length, 2);
  s.jobs[1]?.reject(new Error('the job horizon failed'));
  await flush();
  assert.deepEqual(s.point.horizon.value, { is: 'unknown' });
  assert.equal(s.point.state.value, 'unknown');
});

test('in the polar night no terrain is read: every step night, none this day, 100 % (SKY-4, LIGHT-2)', async () => {
  const s = setup({ at: LONGYEARBYEN, zone: 'Europe/Oslo' });
  assert.deepEqual(runs(s), []);
  assert.deepEqual(states(s), new Set(['night']));
  assert.deepEqual(s.point.progress.value, { done: 288, total: 288 });
  assert.equal(headlineText(s.point.periods.value, NOON, s.selection.zone.value), 'Sunshine none this day');
  assert.equal(s.point.state.value, 'night');
  // a day with daylight needs the horizon
  s.selection.date.value = { y: 2025, m: 6, d: 21 };
  assert.deepEqual(runs(s), ['run horizon horizon']);
});

test("in the polar night a stated sun's state comes from its direction alone, no whole horizon (SKY-4, NETW-4)", async () => {
  const s = setup({ at: LONGYEARBYEN, zone: 'Europe/Oslo', seed: { sun: { azimuth: 0, elevation: 10 } } });
  assert.deepEqual(runs(s), [], 'the strip and the periods follow the computed sun, which is down all day');
  assert.equal(s.stateJobs.length, 1);
  assert.deepEqual(s.stateJobs[0]?.p, LONGYEARBYEN);
  assert.deepEqual(s.stateJobs[0]?.indices, [...sunAzimuthIndices(0)]);
  assert.equal(s.point.state.value, 'not computed');
  const traced = (indices: readonly number[] | undefined, angle: number): Horizon => {
    const angles = new Float32Array(HORIZON_AZIMUTHS).fill(Number.NaN);
    for (const i of indices ?? []) angles[i] = angle;
    return { angles, eye: 500 };
  };
  s.stateJobs[0]?.resolve(traced(s.stateJobs[0].indices, 20));
  await flush();
  assert.equal(s.point.state.value, 'shade');
  assert.deepEqual(states(s), new Set(['night']));
  // The stated sun moves to another direction: that one is traced, and decides once it is in.
  s.point.setStatedSun({ azimuth: 180, elevation: 10 });
  await flush();
  assert.equal(s.stateJobs.length, 2);
  assert.deepEqual(s.stateJobs[1]?.indices, [...sunAzimuthIndices(180)]);
  assert.equal(s.point.state.value, 'not computed');
  // Another day without daylight keeps the job that is running.
  s.selection.date.value = { y: 2025, m: 12, d: 22 };
  await flush();
  assert.equal(s.stateJobs[1]?.signal?.aborted, false);
  s.stateJobs[1]?.resolve(traced(s.stateJobs[1].indices, 0));
  await flush();
  assert.equal(s.point.state.value, 'sun');
  assert.deepEqual(runs(s), []);
  // A day with daylight needs the whole horizon again.
  s.selection.date.value = { y: 2025, m: 6, d: 21 };
  assert.deepEqual(runs(s), ['run horizon horizon']);
});

test('the stated sun gives the sun and the state at the selected time, not the strip (step 202)', async () => {
  const s = setup({
    seed: {
      sun: { azimuth: 90, elevation: 3 },
      horizons: [{ at: INTERLAKEN, angles: new Array(HORIZON_AZIMUTHS).fill(5) }],
    },
  });
  assert.deepEqual(s.point.sun.value, { azimuth: 90, elevation: 3 });
  assert.equal(s.point.state.value, 'shade');
  s.point.setStatedSun({ azimuth: 90, elevation: 8 });
  assert.equal(s.point.state.value, 'sun');
  s.point.setStatedSun({ azimuth: 180, elevation: -0.3 });
  assert.equal(s.point.state.value, 'night');
  s.point.setStatedSun(null);
  assert.notEqual(s.point.sun.value.azimuth, 180);
  assert.equal(stepAt(s, NOON), 'sun', 'the strip is computed as usual (5° below the noon sun)');
  s.point.setStatedHorizons([]);
  assert.deepEqual(runs(s), ['run horizon horizon'], 'without the stated horizon the terrain gives it');
});

test('in the works mode no horizon is started', () => {
  const s = setup({ seed: { mode: 'works' } });
  assert.deepEqual(runs(s), []);
});

test('with Sun & shade at zoom 11 or more the strip shows the overlay cell; below it the point state (INFO-6)', async () => {
  const s = setup({ zoom: 11, seed: { horizons: [{ at: INTERLAKEN, angles: new Array(HORIZON_AZIMUTHS).fill(80) }] } });
  assert.equal(stepAt(s, NOON), 'shade');
  s.overlay.on.value = true;
  assert.equal(stepAt(s, NOON), 'not computed');
  assert.equal(stepAt(s, TWO), 'night');
  const w = project(INTERLAKEN, 11);
  const grid: OverlayGrid = { zoom: 11, cellPt: 4, c0: Math.floor(w.x / 4), r0: Math.floor(w.y / 4), cols: 1, rows: 1 };
  s.overlay.image.value = { grid, step: NOON, cells: new Uint8Array([CELL_SUN]) };
  assert.equal(stepAt(s, NOON), 'sun');
  s.move(INTERLAKEN, { zoom: 10 });
  assert.equal(stepAt(s, NOON), 'shade');
  s.overlay.on.value = false;
  s.move(INTERLAKEN, { zoom: 11 });
  assert.equal(stepAt(s, NOON), 'shade');
});

test("the overlay engine's own cells are used where it gives them", () => {
  const s = setup({ zoom: 12, cells: (step) => (step === NOON + 300_000 ? 'unknown' : 'sun') });
  s.overlay.on.value = true;
  assert.equal(stepAt(s, NOON), 'sun');
  assert.equal(stepAt(s, NOON + 300_000), 'unknown');
  assert.equal(stepAt(s, TWO), 'night');
});
