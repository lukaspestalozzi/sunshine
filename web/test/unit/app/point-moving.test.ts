/**
 * The crosshair's results while the camera moves and when the network returns:
 *
 * - the strip keeps its states and its progress while the camera moves, also when a zoom-out below
 *   11 makes the overlay drop its day (TIME-16, TIME-17), and shows no state of another date after a
 *   new date during the move (TIME-15, TIME-16);
 * - a zoom about the crosshair keeps the state and the headline (PSUN-9, PSUN-10, SUN-6, SUN-9);
 * - an incomplete horizon is computed again when the network returned while it was being computed
 *   or while the camera moved (HOR-10, PSUN-10).
 *
 * The strip's tests run the real `Sun & shade` feature (`app/sun-shade.ts`, the day manager) with
 * scripted steps.
 */
import { computed, signal } from '@preact/signals';
import { describe, expect, it } from 'vitest';
import type { OverlaySelection } from '../../../src/app/app';
import type { CameraView } from '../../../src/app/camera';
import type { MapSize } from '../../../src/app/map';
import type { CameraLike, HorizonOutcome, PointTerrain, SunShadeDayView } from '../../../src/app/point';
import { createPoint } from '../../../src/app/point';
import { createSunShade, sunShadeDayView } from '../../../src/app/sun-shade';
import { layerLayout } from '../../../src/core/overlay/day';
import { packStates } from '../../../src/core/overlay/packed';
import { CELL_SHADE } from '../../../src/core/overlay/step';
import { DEFAULT_SETTINGS, type Settings } from '../../../src/core/settings/schema';
import { sunPosition } from '../../../src/core/sun';
import type { StepMinutes } from '../../../src/core/time';
import { DAY_MS, MINUTE_MS, dateAt, dayWindow } from '../../../src/core/time';
import type { StepJob, StepOutcome } from '../../../src/services/overlay/day-manager';

const ZH = 'Europe/Zurich';
const NOON = Date.UTC(2025, 11, 21, 11, 0, 0);
const INTERLAKEN: CameraLike = { lat: 46.6863, lon: 7.8632, zoom: 12 };

const settle = () => new Promise((resolve) => setImmediate(resolve));

/** A terrain whose horizons wait until the test answers them; the same profile everywhere. */
class ScriptedTerrain implements PointTerrain<{ angleDeg: number }> {
  readonly horizons: {
    epoch: number;
    signal: AbortSignal;
    answer: (o: HorizonOutcome<{ angleDeg: number }>) => void;
  }[] = [];
  altitude() {
    return 568;
  }
  horizon(_at: unknown, epoch: number, signal: AbortSignal) {
    return new Promise<HorizonOutcome<{ angleDeg: number }>>((resolve, reject) => {
      this.horizons.push({ epoch, signal, answer: resolve });
      signal.addEventListener('abort', () => reject(new Error('aborted')));
    });
  }
  state(profile: { angleDeg: number }, sun: { upperEdgeDeg: number }) {
    return sun.upperEdgeDeg > profile.angleDeg ? ('sun' as const) : ('shade' as const);
  }
  periods() {
    return [{ start: NOON - 60 * MINUTE_MS, end: NOON + 60 * MINUTE_MS }];
  }
  last() {
    const h = this.horizons.at(-1);
    if (h === undefined) throw new Error('no horizon requested');
    return h;
  }
}

/** The app's camera, time, `Sun & shade` feature and crosshair results, wired as in `app/app.ts`. */
function withSunShade(zoom: number) {
  const jobs: { job: StepJob; done: () => void; signal: AbortSignal }[] = [];
  const camera = signal<CameraView>({ ...INTERLAKEN, zoom });
  const atRest = signal(true);
  const selected = signal(NOON);
  const date = computed(() => dateAt(ZH, selected.value));
  const settings = signal<Settings>({ ...DEFAULT_SETTINGS, shadeResolution: 'Fast' });
  const sunShade = createSunShade({
    on: signal(true),
    camera,
    size: signal<MapSize>({ width: 400, height: 850 }),
    atRest,
    settings,
    online: signal(true),
    zone: ZH,
    selected,
    date,
    env: {
      sun: (t, lat, lon) => sunPosition(t, lat, lon),
      compute: (job, _lane, abort) =>
        new Promise<StepOutcome | undefined>((resolve) => {
          const entry = {
            job,
            signal: abort,
            done: () => {
              jobs.splice(jobs.indexOf(entry), 1);
              const cells = layerLayout(job.view, job.cellPt, job.sun.azimuthDeg).cellCount;
              resolve({
                packed: packStates(new Uint8Array(cells).fill(CELL_SHADE)),
                cellCount: cells,
                nightOnly: false,
              });
            },
          };
          jobs.push(entry);
          abort.addEventListener('abort', () => resolve(undefined));
        }),
    },
    check: () => Promise.resolve(undefined),
  });
  const sunShadeDay = signal<SunShadeDayView | null>(sunShadeDayView(sunShade));
  const terrain = new ScriptedTerrain();
  const point = createPoint({
    camera,
    moving: computed(() => !atRest.value),
    online: signal(true),
    time: { day: computed(() => dayWindow(date.value, ZH)), stepMinutes: signal<StepMinutes>(10) },
    sun: computed(() => sunPosition(selected.value, camera.value.lat, camera.value.lon)),
    overlay: signal<OverlaySelection>('sun-shade'),
    sunShadeDay,
    terrain,
    probe: { computation: () => undefined },
  });
  /** Computes the steps that are running now (the selected one first, then the background's). */
  const computeSteps = async (n: number) => {
    for (let i = 0; i < n; i++) {
      jobs.find((j) => !j.signal.aborted)?.done();
      await settle();
    }
  };
  const noonStep = (12 * 60) / 10;
  return { camera, atRest, selected, sunShade, point, computeSteps, noonStep };
}

describe('the strip while the camera moves (TIME-16, TIME-17)', () => {
  it('keeps its states and progress through a zoom-out below 11 and back, until the camera rests', async () => {
    const w = withSunShade(11.3);
    await w.computeSteps(80);
    const before = w.point.strip.value.states;
    const progress = w.point.progress.value;
    expect(before[w.noonStep]).toBe('shade');
    expect(progress).toBeGreaterThan(0);
    w.atRest.value = false;
    w.camera.value = { ...w.camera.peek(), zoom: 10.9 };
    // The overlay drops its day below zoom 11 (SHADE-7); the strip does not follow while moving.
    expect(w.sunShade.state.value.day).toBeUndefined();
    expect(w.point.strip.value.states).toEqual(before);
    expect(w.point.progress.value).toBe(progress);
    w.camera.value = { ...w.camera.peek(), zoom: 11.2 };
    expect(w.point.strip.value.states).toEqual(before);
    expect(w.point.progress.value).toBe(progress);
    // At rest: the day of the new visible area, whose steps are not computed yet.
    w.atRest.value = false;
    w.atRest.value = true;
    expect(w.point.strip.value.states[w.noonStep]).toBe('not computed');
    expect(w.point.progress.value).toBe(0);
  });

  it('shows the source of the crosshair at rest below zoom 11 (TIME-15)', async () => {
    const w = withSunShade(11.3);
    await w.computeSteps(10);
    w.atRest.value = false;
    w.camera.value = { ...w.camera.peek(), zoom: 10.9 };
    w.atRest.value = true;
    // The horizon of the crosshair is being computed: every step that is not night is not computed.
    expect(w.point.strip.value.states.filter((s) => s !== 'night').every((s) => s === 'not computed')).toBe(true);
    expect(w.point.progress.value).toBe(0);
  });

  it('shows no state of the previous date after a new date during a move (TIME-15, TIME-16)', async () => {
    const w = withSunShade(12);
    await w.computeSteps(80);
    expect(w.point.strip.value.states[w.noonStep]).toBe('shade');
    w.atRest.value = false;
    w.camera.value = { ...w.camera.peek(), lat: w.camera.peek().lat + 0.001 };
    w.selected.value = NOON + DAY_MS;
    const { steps, states } = w.point.strip.value;
    expect(steps[0]).toBe(dayWindow(dateAt(ZH, NOON + DAY_MS), ZH).start);
    expect(states.filter((s) => s !== 'night').every((s) => s === 'not computed')).toBe(true);
    expect(w.point.progress.value).toBe(0);
    // Back to the date of the kept states, still moving: they show again.
    w.selected.value = NOON;
    expect(w.point.strip.value.states[w.noonStep]).toBe('shade');
  });
});

/** The crosshair's results with the strip's own source (`Off`). */
function offSource() {
  const camera = signal<CameraLike>(INTERLAKEN);
  const moving = signal(false);
  const online = signal(true);
  const selected = signal(NOON);
  const terrain = new ScriptedTerrain();
  const point = createPoint({
    camera,
    moving,
    online,
    time: { day: computed(() => dayWindow(dateAt(ZH, selected.value), ZH)), stepMinutes: signal<StepMinutes>(5) },
    sun: computed(() => sunPosition(selected.value, camera.value.lat, camera.value.lon)),
    overlay: signal<OverlaySelection>('off'),
    sunShadeDay: signal<SunShadeDayView | null>(null),
    terrain,
    probe: { computation: () => undefined },
  });
  return { camera, moving, online, terrain, point };
}

describe('a zoom about the crosshair (PSUN-9, PSUN-10, SUN-6, SUN-9)', () => {
  it('keeps the state, the line and the headline, and shows … once the crosshair moves', async () => {
    const { camera, moving, terrain, point } = offSource();
    terrain.last().answer({ ground: 'known', profile: { angleDeg: 0 }, complete: true });
    await settle();
    const headline = point.headline.value;
    expect(point.state.value).toBe('sun');
    moving.value = true;
    camera.value = { ...INTERLAKEN, zoom: 12.6 };
    expect(point.state.value).toBe('sun');
    expect(point.badge.value).toBe('sun');
    expect(point.lineStyle.value).toBe('solid');
    expect(point.headline.value).toEqual(headline);
    camera.value = { ...INTERLAKEN, lat: INTERLAKEN.lat + 0.001, zoom: 12.6 };
    expect(point.state.value).toBe('not computed');
    expect(point.lineStyle.value).toBe('dotted');
    expect(point.headline.value).toBe('computing');
    camera.value = { ...INTERLAKEN, zoom: 13 };
    moving.value = false;
    expect(point.state.value).toBe('sun');
    expect(terrain.horizons).toHaveLength(1);
  });
});

describe('an incomplete horizon when the network returns (HOR-10, PSUN-10)', () => {
  it('is computed again when the network returned while it was being computed', async () => {
    const { online, terrain, point } = offSource();
    online.value = false;
    online.value = true;
    expect(terrain.horizons).toHaveLength(1);
    terrain.last().answer({ ground: 'known', profile: { angleDeg: 0 }, complete: false });
    await settle();
    expect(terrain.horizons).toHaveLength(2);
    expect(terrain.horizons[1]?.epoch).toBeGreaterThan(terrain.horizons[0]?.epoch ?? 0);
    expect(point.headline.value).toBe('computing');
    // A result computed after the return is final, complete or not.
    terrain.last().answer({ ground: 'known', profile: { angleDeg: 0 }, complete: false });
    await settle();
    expect(terrain.horizons).toHaveLength(2);
    expect(point.state.value).toBe('sun');
  });

  it('is computed again without ground too, and not when it came back complete', async () => {
    const a = offSource();
    a.online.value = false;
    a.online.value = true;
    a.terrain.last().answer({ ground: 'unknown' });
    await settle();
    expect(a.terrain.horizons).toHaveLength(2);
    const b = offSource();
    b.online.value = false;
    b.online.value = true;
    b.terrain.last().answer({ ground: 'known', profile: { angleDeg: 0 }, complete: true });
    await settle();
    expect(b.terrain.horizons).toHaveLength(1);
  });

  it('is computed again when the camera rests where it was after the network returned during a move', async () => {
    const { camera, moving, online, terrain } = offSource();
    online.value = false;
    terrain.last().answer({ ground: 'known', profile: { angleDeg: 0 }, complete: false });
    await settle();
    moving.value = true;
    camera.value = { ...INTERLAKEN, zoom: 13 };
    online.value = true;
    expect(terrain.horizons).toHaveLength(1);
    moving.value = false;
    expect(terrain.horizons).toHaveLength(2);
    // Another move about the crosshair without a return computes nothing more.
    terrain.last().answer({ ground: 'known', profile: { angleDeg: 0 }, complete: false });
    await settle();
    moving.value = true;
    camera.value = { ...INTERLAKEN, zoom: 12 };
    moving.value = false;
    expect(terrain.horizons).toHaveLength(2);
  });
});
