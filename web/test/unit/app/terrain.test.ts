/**
 * The terrain adapter of the crosshair (app/terrain.ts): the altitude at DEM zoom 12 (ELEV-5,
 * ELEV-6, ELEV-7), the horizon from the engine worker or an injected profile (HOR-8, STEPS.md 4.3),
 * the state and the periods from a profile (PSUN-2, PSUN-6), and the needs of NET-10.
 */
import { describe, expect, it } from 'vitest';
import type { HorizonProfile } from '../../../src/core/horizon/profile';
import { AZIMUTH_COUNT, horizonAt, uniformProfile } from '../../../src/core/horizon/profile';
import type { DemTileKey, DemTileResult } from '../../../src/core/ports/dem-tile-source';
import { dayWindow, parseIsoDate, type CalendarDate } from '../../../src/core/time';
import { createTerrain, hostTiles, isComplete, needOf, profileFromRows } from '../../../src/app/terrain';
import { createTileLedger } from '../../../src/app/tile-ledger';
import { createDebugRecords } from '../../../src/services/debug/records';
import type { DemBytes, DemPurpose } from '../../../src/services/tiles/dem-bytes';
import type { JobOptions, JobOutcome } from '../../../src/services/workers/host';

const INTERLAKEN = { lat: 46.6863, lon: 7.8632 };

/** A DEM byte source that answers every tile the same way and records the needs asked for. */
function fakeDem(answer: () => Promise<DemTileResult>) {
  const asked: { key: DemTileKey; purpose: DemPurpose; epoch: number; priority: number | undefined }[] = [];
  let returned = 0;
  const dem: DemBytes = {
    source: (purpose, epoch, priority, observe) => async (key) => {
      asked.push({ key, purpose, epoch, priority });
      const result = await answer();
      observe?.(`${key.z}/${key.x}/${key.y}`, result, null);
      return result;
    },
    held: () => undefined,
    networkReturned: () => {
      returned++;
    },
    mark: () => 0,
  };
  return { dem, asked, returned: () => returned };
}

/** A flat Terrarium tile at 568 m (REF-25), whatever the bytes. */
const flat568 = () =>
  Promise.resolve({
    width: 512,
    height: 512,
    data: new Uint8Array(512 * 512 * 4).map((_, i) => [0x82, 0x38, 0, 255][i % 4] as number),
  });

/** The value of a `horizon` job (services/workers/jobs.ts). */
const jobValue = (profile: HorizonProfile | null, cachedKeys: string[] = []) => ({
  profile,
  cachedKeys,
  totalMs: 12,
  tilesMs: 5,
});

function fakeHost(outcome: (options: JobOptions | undefined) => JobOutcome<unknown>) {
  const jobs: { kind: string; args: unknown; options: JobOptions | undefined }[] = [];
  return {
    jobs,
    run<T>(kind: string, args: unknown, options?: JobOptions) {
      jobs.push({ kind, args, options });
      return { outcome: Promise.resolve(outcome(options) as JobOutcome<T>), cancel: () => undefined };
    },
  };
}

describe('the altitude (ELEV-5, ELEV-6, ELEV-7)', () => {
  it('reads the zoom-12 tiles for the altitude’s need, then is known at once', async () => {
    const { dem, asked } = fakeDem(() => Promise.resolve({ status: 200, bytes: new Uint8Array([1]) }));
    const terrain = createTerrain({
      dem,
      decoder: flat568,
      foreground: fakeHost(() => ({ status: 'cancelled' })),
      horizonOverride: () => undefined,
      sunOverride: () => null,
    });
    const first = terrain.altitude(INTERLAKEN, 3, new AbortController().signal);
    expect(first).toBeInstanceOf(Promise);
    expect(await first).toBe(568);
    expect(asked.length).toBeGreaterThanOrEqual(1);
    expect(asked.every((a) => a.key.z === 12 && a.purpose === 'altitude' && a.epoch === 3)).toBe(true);
    expect(terrain.altitude(INTERLAKEN, 3, new AbortController().signal)).toBe(568);
  });

  it('reports the bytes of its decoded tiles as the part `altitude` (DEBUG-5)', async () => {
    const { dem } = fakeDem(() => Promise.resolve({ status: 200, bytes: new Uint8Array([1]) }));
    const parts: [string, number][] = [];
    const terrain = createTerrain({
      dem,
      decoder: flat568,
      foreground: fakeHost(() => ({ status: 'cancelled' })),
      horizonOverride: () => undefined,
      sunOverride: () => null,
      memory: { set: (part, bytes) => parts.push([part, bytes]) },
    });
    await terrain.altitude(INTERLAKEN, 1, new AbortController().signal);
    expect(parts.length).toBeGreaterThanOrEqual(1);
    expect(parts.every(([part]) => part === 'altitude')).toBe(true);
    expect(parts.at(-1)?.[1]).toBeGreaterThanOrEqual(512 * 512 * 2);
  });

  it('is unknown when a tile is unavailable, and beyond the Mercator limit', async () => {
    const { dem } = fakeDem(() => Promise.resolve({ status: 'error', message: 'HTTP 500' }));
    const terrain = createTerrain({
      dem,
      decoder: flat568,
      foreground: fakeHost(() => ({ status: 'cancelled' })),
      horizonOverride: () => undefined,
      sunOverride: () => null,
    });
    expect(await terrain.altitude(INTERLAKEN, 1, new AbortController().signal)).toBe('unknown');
    expect(terrain.altitude({ lat: 86, lon: 0 }, 1, new AbortController().signal)).toBe('unknown');
  });
});

describe('the horizon (HOR-8, HOR-10)', () => {
  it('runs in the engine worker for the horizon’s need', async () => {
    const profile = uniformProfile(5);
    const host = fakeHost(() => ({ status: 'done', value: jobValue(profile) }));
    const { dem } = fakeDem(() => Promise.resolve({ status: 404 }));
    const terrain = createTerrain({
      dem,
      decoder: flat568,
      foreground: host,
      horizonOverride: () => undefined,
      sunOverride: () => null,
    });
    const outcome = await terrain.horizon(INTERLAKEN, 7, new AbortController().signal);
    expect(outcome).toEqual({ ground: 'known', profile, complete: true });
    expect(host.jobs[0]?.kind).toBe('horizon');
    expect(host.jobs[0]?.args).toEqual({ ...INTERLAKEN, yearClamp: true });
    expect(host.jobs[0]?.options?.purpose).toBe(needOf('horizon', 7));
  });

  it('is traced in full while a test sun replaces the app’s own (HOR-5)', async () => {
    const host = fakeHost(() => ({ status: 'done', value: jobValue(uniformProfile(0)) }));
    const { dem } = fakeDem(() => Promise.resolve({ status: 404 }));
    const terrain = createTerrain({
      dem,
      decoder: flat568,
      foreground: host,
      horizonOverride: () => undefined,
      sunOverride: () => ({ azimuthDeg: 180, elevationDeg: 10 }),
    });
    await terrain.horizon(INTERLAKEN, 1, new AbortController().signal);
    expect(host.jobs[0]?.args).toEqual({ ...INTERLAKEN, yearClamp: false });
  });

  it('is groundless when the worker finds no ground, and rejects when cancelled or failed', async () => {
    const { dem } = fakeDem(() => Promise.resolve({ status: 404 }));
    const make = (o: JobOutcome<unknown>) =>
      createTerrain({
        dem,
        decoder: flat568,
        foreground: fakeHost(() => o),
        horizonOverride: () => undefined,
        sunOverride: () => null,
      });
    const signal = new AbortController().signal;
    expect(await make({ status: 'done', value: jobValue(null) }).horizon(INTERLAKEN, 1, signal)).toEqual({
      ground: 'unknown',
    });
    await expect(make({ status: 'cancelled' }).horizon(INTERLAKEN, 1, signal)).rejects.toThrow();
    await expect(make({ status: 'failed', message: 'boom' }).horizon(INTERLAKEN, 1, signal)).rejects.toThrow('boom');
  });

  it('records its durations and where its tiles came from for the debug box (DEBUG-4, DEBUG-5)', async () => {
    const debug = createDebugRecords();
    const ledger = createTileLedger();
    const { dem } = fakeDem(() => Promise.resolve({ status: 200, bytes: new Uint8Array([1]) }));
    const tiles = hostTiles(dem, ledger);
    const host = {
      jobs: 0,
      run<T>(_kind: string, _args: unknown, options?: JobOptions) {
        this.jobs++;
        const need = options?.purpose ?? '';
        const outcome = (async (): Promise<JobOutcome<T>> => {
          await tiles({ z: 14, x: 1, y: 1 }, need, new AbortController().signal);
          await tiles({ z: 12, x: 1, y: 1 }, need, new AbortController().signal);
          return { status: 'done', value: jobValue(uniformProfile(3), ['10/1/1']) as T };
        })();
        return { outcome, cancel: () => undefined };
      },
    };
    const terrain = createTerrain({
      dem,
      decoder: flat568,
      foreground: host,
      horizonOverride: () => undefined,
      sunOverride: () => null,
      ledger,
      debug,
    });
    expect(debug.horizon.value).toBeNull();
    await terrain.horizon(INTERLAKEN, 2, new AbortController().signal);
    expect(debug.horizon.value).toEqual({ totalMs: 12, tilesMs: 5 });
    expect(debug.horizonTiles.value).toEqual({ total: 3, network: 2, memory: 1, unavailable: 0 });
    const day = dayWindow(parseIsoDate('2025-12-21') as CalendarDate, 'Europe/Zurich');
    terrain.periods(uniformProfile(0), day, INTERLAKEN);
    expect(debug.sunPeriods.value).toBeNull();
    await Promise.resolve();
    expect(debug.sunPeriods.value?.ms).toBeGreaterThanOrEqual(0);
  });

  it('takes an injected profile, with the altitude as its ground (STEPS.md 4.3)', async () => {
    const rows = [{ azimuths: [0, 359.75] as const, angleDeg: 10, upperDeg: null }];
    const host = fakeHost(() => ({ status: 'cancelled' }));
    const known = createTerrain({
      ...fakeDem(() => Promise.resolve({ status: 200, bytes: new Uint8Array([1]) })),
      decoder: flat568,
      foreground: host,
      horizonOverride: () => rows,
      sunOverride: () => null,
    });
    const outcome = await known.horizon(INTERLAKEN, 1, new AbortController().signal);
    expect(outcome.ground).toBe('known');
    if (outcome.ground === 'known') {
      expect(outcome.complete).toBe(true);
      expect(outcome.profile.groundM).toBe(568);
      expect(horizonAt(outcome.profile, 123.4).angleDeg).toBeCloseTo(10, 12);
    }
    const unknown = createTerrain({
      ...fakeDem(() => Promise.resolve({ status: 'error', message: 'HTTP 500' })),
      decoder: flat568,
      foreground: host,
      horizonOverride: () => rows,
      sunOverride: () => null,
    });
    expect(await unknown.horizon(INTERLAKEN, 1, new AbortController().signal)).toEqual({ ground: 'unknown' });
    expect(host.jobs).toHaveLength(0);
  });
});

describe('injected profiles (STEPS.md 4.3)', () => {
  it('lets later rows override earlier ones, across north, with incomplete bounds', () => {
    const p = profileFromRows(
      [
        { azimuths: [0, 359.75], angleDeg: 2, upperDeg: null },
        { azimuths: [350, 10], angleDeg: 20, upperDeg: null },
        { azimuths: [90, 90], angleDeg: 1, upperDeg: 8 },
      ],
      500,
    );
    expect(p.traced.every((t) => t === 1)).toBe(true);
    expect(horizonAt(p, 355).angleDeg).toBe(20);
    expect(horizonAt(p, 5).angleDeg).toBe(20);
    expect(horizonAt(p, 10.25).angleDeg).toBe(2);
    expect(horizonAt(p, 90)).toEqual({ angleDeg: 1, lowerDeg: 1, upperDeg: 8, complete: false });
    expect(isComplete(p)).toBe(false);
    expect(p.complete.filter((c) => c === 0)).toHaveLength(1);
    expect(p.lowerDeg).toHaveLength(AZIMUTH_COUNT);
  });
});

describe('state, periods and needs', () => {
  const day = dayWindow(parseIsoDate('2025-12-21') as CalendarDate, 'Europe/Zurich');
  const { dem, asked, returned } = fakeDem(() => Promise.resolve({ status: 404 }));
  const terrain = createTerrain({
    dem,
    decoder: flat568,
    foreground: fakeHost(() => ({ status: 'cancelled' })),
    horizonOverride: () => undefined,
    sunOverride: () => null,
  });

  it('gives the state of PSUN-2 and the periods of PSUN-6 from the profile', () => {
    const p: HorizonProfile = uniformProfile(0);
    expect(terrain.state(p, { azimuthDeg: 180, upperEdgeDeg: 0.1 } as never)).toBe('sun');
    expect(terrain.state(p, { azimuthDeg: 180, upperEdgeDeg: 0 } as never)).toBe('shade');
    const periods = terrain.periods(p, day, INTERLAKEN);
    expect(periods).not.toBe('unknown');
    if (periods !== 'unknown') {
      expect(periods).toHaveLength(1);
      expect(periods[0]!.start).toBeGreaterThan(day.start);
      expect(periods[0]!.end).toBeLessThan(day.end);
    }
    expect(terrain.periods(uniformProfile(-90), day, INTERLAKEN)).not.toEqual([]);
  });

  it('passes the network’s return to the byte source and routes worker tiles by need', async () => {
    terrain.networkReturned?.();
    expect(returned()).toBe(1);
    await hostTiles(dem)({ z: 14, x: 1, y: 2 }, needOf('horizon', 9), new AbortController().signal);
    expect(asked.at(-1)).toMatchObject({ purpose: 'horizon', epoch: 9 });
  });
});
