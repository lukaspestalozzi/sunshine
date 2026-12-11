/**
 * The crosshair's terrain results and their scheduling (DOM-12, ELEV-7, ELEV-8, ELEV-11, HOR-10,
 * PSUN-9, PSUN-10, TIME-14 to TIME-17), with a scripted terrain in place of the core.
 */
import { computed, signal } from '@preact/signals';
import { describe, expect, it } from 'vitest';
import type { OverlaySelection } from '../../../src/app/app';
import type { CameraLike, HorizonOutcome, PointTerrain, SunShadeDayView } from '../../../src/app/point';
import { createPoint } from '../../../src/app/point';
import type { PointState } from '../../../src/app/point-states';
import type { LatLon } from '../../../src/app/sun';
import { sunPosition } from '../../../src/core/sun';
import type { SunPeriod } from '../../../src/core/text/panel';
import type { StepMinutes } from '../../../src/core/time';
import { MINUTE_MS, dateAt, dayWindow } from '../../../src/core/time';

const ZH = 'Europe/Zurich';
const NOON = Date.UTC(2025, 11, 21, 11, 0, 0);
const MIDNIGHT = Date.UTC(2025, 11, 21, 23, 0, 0);
const INTERLAKEN: CameraLike = { lat: 46.6863, lon: 7.8632, zoom: 12 };
const ELSEWHERE: CameraLike = { lat: 46.7, lon: 7.9, zoom: 12 };

/** A profile: the same horizon angle in every direction. */
interface Profile {
  readonly angleDeg: number;
}

interface Deferred<T> {
  readonly promise: Promise<T>;
  resolve(value: T): void;
  reject(error: Error): void;
}
function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

interface HorizonCall {
  readonly at: LatLon;
  readonly epoch: number;
  readonly signal: AbortSignal;
  readonly answer: Deferred<HorizonOutcome<Profile>>;
}
interface AltitudeCall {
  readonly at: LatLon;
  readonly epoch: number;
  readonly signal: AbortSignal;
  readonly answer: Deferred<number | 'unknown'> | null;
}

class FakeTerrain implements PointTerrain<Profile> {
  readonly horizons: HorizonCall[] = [];
  readonly altitudes: AltitudeCall[] = [];
  /** Heights held now, by `lat,lon`; any other location's altitude is pending. */
  readonly held = new Map<string, number | 'unknown'>();
  periodsAnswer: readonly SunPeriod[] | 'unknown' = [{ start: NOON - 60 * MINUTE_MS, end: NOON + 60 * MINUTE_MS }];

  altitude(at: LatLon, epoch: number, signal: AbortSignal) {
    const held = this.held.get(`${at.lat},${at.lon}`);
    if (held !== undefined) {
      this.altitudes.push({ at, epoch, signal, answer: null });
      return held;
    }
    const answer = deferred<number | 'unknown'>();
    this.altitudes.push({ at, epoch, signal, answer });
    return answer.promise;
  }

  horizon(at: LatLon, epoch: number, signal: AbortSignal) {
    const answer = deferred<HorizonOutcome<Profile>>();
    this.horizons.push({ at, epoch, signal, answer });
    return new Promise<HorizonOutcome<Profile>>((resolve, reject) => {
      signal.addEventListener('abort', () => reject(new Error('aborted')));
      answer.promise.then(resolve, reject);
    });
  }

  state(profile: Profile, sun: { upperEdgeDeg: number }) {
    return sun.upperEdgeDeg > profile.angleDeg ? ('sun' as const) : ('shade' as const);
  }

  periods() {
    return this.periodsAnswer;
  }

  lastHorizon(): HorizonCall {
    const call = this.horizons.at(-1);
    if (call === undefined) throw new Error('no horizon requested');
    return call;
  }
}

const settle = () => new Promise((resolve) => setImmediate(resolve));

function setup(options: { start?: CameraLike; selected?: number; keptProfiles?: number } = {}) {
  const camera = signal<CameraLike>(options.start ?? INTERLAKEN);
  const moving = signal(false);
  const online = signal(true);
  const selected = signal(options.selected ?? NOON);
  const stepMinutes = signal<StepMinutes>(5);
  const day = computed(() => dayWindow(dateAt(ZH, selected.value), ZH));
  const sun = computed(() => sunPosition(selected.value, camera.value.lat, camera.value.lon));
  const overlay = signal<OverlaySelection>('off');
  const sunShadeDay = signal<SunShadeDayView | null>(null);
  const terrain = new FakeTerrain();
  const computations: { kind: string; event: string; id: number }[] = [];
  const point = createPoint({
    camera,
    moving,
    online,
    time: { day, stepMinutes },
    sun,
    overlay,
    sunShadeDay,
    terrain,
    probe: { computation: (e) => computations.push(e) },
    ...(options.keptProfiles === undefined ? {} : { keptProfiles: options.keptProfiles }),
  });
  /** A gesture that moves the crosshair to `to` and rests there. */
  const moveTo = (to: CameraLike, rest = true) => {
    moving.value = true;
    camera.value = { ...camera.peek(), lat: (camera.peek().lat + to.lat) / 2, lon: (camera.peek().lon + to.lon) / 2 };
    camera.value = to;
    if (rest) moving.value = false;
  };
  return { camera, moving, online, selected, stepMinutes, overlay, sunShadeDay, terrain, computations, point, moveTo };
}

describe('the horizon at rest (HOR-10, DOM-12)', () => {
  it('is computed once for a rested crosshair, and its state then shows', async () => {
    const { terrain, point, computations } = setup();
    expect(terrain.horizons).toHaveLength(1);
    expect(point.state.value).toBe('not computed');
    expect(point.badge.value).toBe('not computed');
    expect(point.lineStyle.value).toBe('dotted');
    expect(point.headline.value).toBe('computing');
    expect(point.progress.value).toBe(0);
    terrain.lastHorizon().answer.resolve({ ground: 'known', profile: { angleDeg: 0 }, complete: true });
    await settle();
    expect(point.state.value).toBe('sun');
    expect(point.badge.value).toBe('sun');
    expect(point.lineStyle.value).toBe('solid');
    expect(point.headline.value).toEqual({ periods: terrain.periodsAnswer });
    expect(point.progress.value).toBe(100);
    expect(computations).toEqual([
      { kind: 'horizon', event: 'start', id: 1 },
      { kind: 'horizon', event: 'end', id: 1 },
    ]);
  });

  it('starts nothing while the camera moves and abandons a running computation', async () => {
    const { terrain, point, computations, moving, camera } = setup();
    const first = terrain.lastHorizon();
    moving.value = true;
    expect(first.signal.aborted).toBe(true);
    camera.value = ELSEWHERE;
    expect(terrain.horizons).toHaveLength(1);
    expect(point.state.value).toBe('not computed');
    await settle();
    expect(computations.map((c) => c.event)).toEqual(['start', 'abandon']);
    moving.value = false;
    expect(terrain.horizons).toHaveLength(2);
    expect(terrain.lastHorizon().at).toEqual({ lat: ELSEWHERE.lat, lon: ELSEWHERE.lon });
    expect(terrain.lastHorizon().epoch).toBeGreaterThan(first.epoch);
  });

  it('keeps the state through a zoom about the crosshair, without computing (architecture D44)', async () => {
    const { terrain, point, moving, camera } = setup();
    terrain.lastHorizon().answer.resolve({ ground: 'known', profile: { angleDeg: 0 }, complete: true });
    await settle();
    moving.value = true;
    expect(point.state.value).toBe('sun');
    expect(point.headline.value).toEqual({ periods: terrain.periodsAnswer });
    camera.value = { ...INTERLAKEN, zoom: 14 };
    moving.value = false;
    expect(point.state.value).toBe('sun');
    expect(terrain.horizons).toHaveLength(1);
  });

  it('takes a centre moved only by the rounding of a zoom for the same location (HOR-10)', async () => {
    const { terrain, point, moving, camera } = setup();
    terrain.lastHorizon().answer.resolve({ ground: 'known', profile: { angleDeg: 0 }, complete: false });
    await settle();
    moving.value = true;
    camera.value = { lat: INTERLAKEN.lat + 1e-14, lon: INTERLAKEN.lon, zoom: 13 };
    moving.value = false;
    expect(point.state.value).toBe('sun');
    expect(terrain.horizons).toHaveLength(1);
  });

  it('resumes a computation that a zoom abandoned once the camera rests', () => {
    const { terrain, moving, camera } = setup();
    moving.value = true;
    camera.value = { ...INTERLAKEN, zoom: 13 };
    moving.value = false;
    expect(terrain.horizons).toHaveLength(2);
    expect(terrain.horizons[0]?.signal.aborted).toBe(true);
    expect(terrain.horizons[1]?.signal.aborted).toBe(false);
  });

  it('keeps the need of a location for a zoom, and changes it on rest elsewhere (NET-10)', () => {
    const { terrain, moving, camera, moveTo } = setup();
    moving.value = true;
    camera.value = { ...INTERLAKEN, zoom: 13 };
    moving.value = false;
    expect(terrain.horizons[1]?.epoch).toBe(terrain.horizons[0]?.epoch);
    moveTo(ELSEWHERE);
    expect(terrain.lastHorizon().epoch).toBeGreaterThan(terrain.horizons[0]?.epoch ?? 0);
  });

  it('shows unknown when a computation fails for another reason than a move', async () => {
    const { terrain, point, computations, online } = setup();
    terrain.lastHorizon().answer.reject(new Error('the worker failed'));
    await settle();
    expect(point.state.value).toBe('unknown');
    expect(computations.map((c) => c.event)).toEqual(['start', 'end']);
    online.value = false;
    online.value = true;
    expect(terrain.horizons).toHaveLength(2);
    expect(terrain.lastHorizon().epoch).toBeGreaterThan(terrain.horizons[0]?.epoch ?? 0);
  });

  it('keeps complete profiles and shows them again at once', async () => {
    const { terrain, point, moveTo } = setup();
    terrain.lastHorizon().answer.resolve({ ground: 'known', profile: { angleDeg: 0 }, complete: true });
    await settle();
    moveTo(ELSEWHERE);
    expect(point.state.value).toBe('not computed');
    terrain.lastHorizon().answer.resolve({ ground: 'known', profile: { angleDeg: 80 }, complete: true });
    await settle();
    expect(point.state.value).toBe('shade');
    moveTo(INTERLAKEN);
    expect(terrain.horizons).toHaveLength(2);
    expect(point.state.value).toBe('sun');
  });

  it('keeps only as many profiles as allowed, the least recently used leaving first', async () => {
    const { terrain, moveTo } = setup({ keptProfiles: 1 });
    terrain.lastHorizon().answer.resolve({ ground: 'known', profile: { angleDeg: 0 }, complete: true });
    await settle();
    moveTo(ELSEWHERE);
    terrain.lastHorizon().answer.resolve({ ground: 'known', profile: { angleDeg: 0 }, complete: true });
    await settle();
    moveTo(INTERLAKEN);
    expect(terrain.horizons).toHaveLength(3);
  });

  it('does not keep an incomplete profile and computes it again when the network returns', async () => {
    const { terrain, point, online, moveTo } = setup();
    online.value = false;
    terrain.lastHorizon().answer.resolve({ ground: 'known', profile: { angleDeg: 0 }, complete: false });
    await settle();
    expect(point.state.value).toBe('sun');
    online.value = true;
    expect(terrain.horizons).toHaveLength(2);
    terrain.lastHorizon().answer.resolve({ ground: 'known', profile: { angleDeg: 0 }, complete: false });
    await settle();
    moveTo(ELSEWHERE);
    moveTo(INTERLAKEN);
    expect(terrain.horizons).toHaveLength(4);
  });

  it('shows unknown without ground height, and computes again when the network returns', async () => {
    const { terrain, point, online } = setup();
    online.value = false;
    terrain.lastHorizon().answer.resolve({ ground: 'unknown' });
    await settle();
    expect(point.state.value).toBe('unknown');
    expect(point.badge.value).toBe('unknown');
    expect(point.lineStyle.value).toBe('dotted');
    expect(point.headline.value).toBe('unknown');
    expect(point.progress.value).toBe(100);
    expect(point.strip.value.states.filter((s) => s !== 'night').every((s) => s === 'unknown')).toBe(true);
    online.value = true;
    expect(terrain.horizons).toHaveLength(2);
    expect(point.state.value).toBe('not computed');
  });

  it('does not compute a complete profile again when the network returns', async () => {
    const { terrain, online } = setup();
    terrain.lastHorizon().answer.resolve({ ground: 'known', profile: { angleDeg: 0 }, complete: true });
    await settle();
    online.value = false;
    online.value = true;
    expect(terrain.horizons).toHaveLength(1);
  });

  it('shows no result of a previous location once the crosshair moves (PSUN-10)', async () => {
    const { terrain, point, moving, camera } = setup();
    terrain.lastHorizon().answer.resolve({ ground: 'known', profile: { angleDeg: 0 }, complete: true });
    await settle();
    moving.value = true;
    camera.value = ELSEWHERE;
    expect(point.headline.value).toBe('computing');
    expect(point.state.value).toBe('not computed');
  });

  it('does not show computing for a change of the date or time alone (PSUN-10)', async () => {
    const { terrain, point, selected } = setup();
    terrain.lastHorizon().answer.resolve({ ground: 'known', profile: { angleDeg: 0 }, complete: true });
    await settle();
    selected.value = NOON + 2 * 24 * 60 * MINUTE_MS;
    expect(point.headline.value).not.toBe('computing');
    expect(terrain.horizons).toHaveLength(1);
  });
});

describe('the badge and line at night (SUN-6, SUN-9)', () => {
  it('shows night for shade at night and for a state not computed below −3.5°', async () => {
    const { terrain, point } = setup({ selected: MIDNIGHT });
    expect(point.badge.value).toBe('night');
    expect(point.lineStyle.value).toBe('dashed');
    terrain.lastHorizon().answer.resolve({ ground: 'known', profile: { angleDeg: 0 }, complete: true });
    await settle();
    expect(point.state.value).toBe('shade');
    expect(point.badge.value).toBe('night');
  });
});

describe('the altitude (ELEV-7, ELEV-8, ELEV-11)', () => {
  it('is shown at once where its tiles are held, also while moving', () => {
    const { terrain, point, camera, moving } = setup();
    expect(point.altitude.value).toBe('computing');
    terrain.held.set(`${ELSEWHERE.lat},${ELSEWHERE.lon}`, 568.4);
    moving.value = true;
    camera.value = ELSEWHERE;
    expect(point.altitude.value).toEqual({ metres: 568.4 });
  });

  it('abandons the previous location and never shows its value', async () => {
    const { terrain, point, camera, moving } = setup();
    const first = terrain.altitudes[0] as AltitudeCall;
    moving.value = true;
    camera.value = ELSEWHERE;
    expect(first.signal.aborted).toBe(true);
    first.answer?.resolve(500);
    await settle();
    expect(point.altitude.value).toBe('computing');
    terrain.altitudes.at(-1)?.answer?.resolve(600);
    await settle();
    expect(point.altitude.value).toEqual({ metres: 600 });
  });

  it('is determined again when the network returns and at rest after unknown', async () => {
    const { terrain, point, online, moveTo } = setup();
    terrain.altitudes.at(-1)?.answer?.resolve('unknown');
    await settle();
    expect(point.altitude.value).toBe('unknown');
    const before = terrain.altitudes.length;
    online.value = false;
    online.value = true;
    expect(terrain.altitudes.length).toBe(before + 1);
    expect(terrain.altitudes.at(-1)?.epoch).toBeGreaterThan(terrain.altitudes[0]?.epoch ?? 0);
    terrain.held.set(`${ELSEWHERE.lat},${ELSEWHERE.lon}`, 'unknown');
    moveTo(ELSEWHERE);
    expect(point.altitude.value).toBe('unknown');
    const epochs = terrain.altitudes.map((a) => a.epoch);
    expect(epochs.at(-1)).toBeGreaterThan(epochs.at(-3) ?? 0);
  });
});

describe('the strip (TIME-14 to TIME-17)', () => {
  it('has one state per step, night at once, the rest not computed until the horizon is', async () => {
    const { terrain, point } = setup();
    const { steps, states } = point.strip.value;
    expect(steps).toHaveLength(288);
    const night = states.map((s, k) => (s === 'night' ? k : -1)).filter((k) => k >= 0);
    // Interlaken, 21 December: the first step that is not night is between 08:05 and 08:15.
    const firstDay = states.findIndex((s) => s !== 'night');
    expect(firstDay * 5).toBeGreaterThanOrEqual(8 * 60 + 5);
    expect(firstDay * 5).toBeLessThanOrEqual(8 * 60 + 15);
    expect(states.filter((s) => s !== 'night').every((s) => s === 'not computed')).toBe(true);
    terrain.lastHorizon().answer.resolve({ ground: 'known', profile: { angleDeg: -5 }, complete: true });
    await settle();
    const after = point.strip.value.states;
    expect(after.map((s, k) => (s === 'night' ? k : -1)).filter((k) => k >= 0)).toEqual(night);
    expect(after[144]).toBe('sun');
  });

  it('keeps its states while the camera moves and shows the new crosshair once it rests', async () => {
    const { terrain, point, moving, camera } = setup();
    terrain.lastHorizon().answer.resolve({ ground: 'known', profile: { angleDeg: -5 }, complete: true });
    await settle();
    const before = point.strip.value;
    moving.value = true;
    camera.value = ELSEWHERE;
    expect(point.strip.value).toBe(before);
    moving.value = false;
    expect(point.strip.value.states[144]).toBe('not computed');
  });

  it('follows a step change at once', () => {
    const { point, stepMinutes } = setup();
    stepMinutes.value = 20;
    expect(point.strip.value.steps).toHaveLength(72);
  });

  it('takes the Sun & shade day as its source from zoom 11, with its progress', () => {
    const { point, overlay, sunShadeDay, camera, moving } = setup();
    const states = signal<readonly PointState[]>(
      Array.from({ length: 288 }, (_, k) => (k < 150 ? 'shade' : 'not computed')),
    );
    const progressPercent = signal(52);
    sunShadeDay.value = { stepStates: states, progressPercent };
    expect(point.strip.value.states[144]).toBe('not computed');
    overlay.value = 'sun-shade';
    expect(point.strip.value.states[144]).toBe('shade');
    expect(point.strip.value.states[150]).toBe('not computed');
    expect(point.strip.value.states[0]).toBe('night');
    expect(point.progress.value).toBe(52);
    moving.value = true;
    camera.value = { ...INTERLAKEN, zoom: 10 };
    expect(point.progress.value).toBe(52);
    moving.value = false;
    expect(point.progress.value).toBe(0);
    expect(point.strip.value.states[144]).toBe('not computed');
  });
});
