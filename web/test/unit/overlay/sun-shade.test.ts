import { computed, signal } from '@preact/signals';
import { describe, expect, it } from 'vitest';
import type { CameraView } from '../../../src/app/camera';
import type { MapSize } from '../../../src/app/map';
import { createSunShade, recordSunShadeDebug, sunShadeDayView } from '../../../src/app/sun-shade';
import { createDebugRecords } from '../../../src/services/debug/records';
import { dayStateLines } from '../../../src/core/text/debug';
import { readDebugValues as readValues } from '../../../src/services/debug/records';
import { layerLayout } from '../../../src/core/overlay/day';
import { packStates } from '../../../src/core/overlay/packed';
import { DEFAULT_SETTINGS, type Settings } from '../../../src/core/settings/schema';
import { CELL_SHADE } from '../../../src/core/overlay/step';
import { sunPosition } from '../../../src/core/sun';
import { dateAt, parseIsoDate, resolveWallTime } from '../../../src/core/time';
import type { StepJob, StepOutcome } from '../../../src/services/overlay/day-manager';
import { placement } from '../../../src/ui/map/overlay-painter';

const ZONE = 'Europe/Zurich';
const at = (hour: number, date = '2025-12-21') =>
  resolveWallTime(ZONE, {
    ...(parseIsoDate(date) as NonNullable<ReturnType<typeof parseIsoDate>>),
    hour,
    minute: 0,
    second: 0,
    millisecond: 0,
  });

function world() {
  const jobs: { job: StepJob; resolve: () => void; signal: AbortSignal }[] = [];
  const selected = signal(at(2));
  const deps = {
    on: signal(false),
    camera: signal<CameraView>({ lat: 46.6863, lon: 7.8632, zoom: 12 }),
    size: signal<MapSize>({ width: 400, height: 850 }),
    atRest: signal(true),
    settings: signal<Settings>({ ...DEFAULT_SETTINGS, shadeResolution: 'Fast' }),
    online: signal(true),
    zone: ZONE,
    selected,
    date: computed(() => dateAt(ZONE, selected.value)),
    env: {
      sun: (t: number, lat: number, lon: number) => sunPosition(t, lat, lon),
      compute: (job: StepJob, _lane: unknown, abort: AbortSignal) =>
        new Promise<StepOutcome | undefined>((resolve) => {
          const entry = {
            job,
            signal: abort,
            resolve: () => {
              jobs.splice(jobs.indexOf(entry), 1);
              const cells = layerLayout(job.view, job.cellPt, job.sun.azimuthDeg).cellCount;
              resolve({
                packed: packStates(new Uint8Array(cells).fill(CELL_SHADE)),
                cellCount: cells,
                nightOnly: true,
                computeMs: 12,
              });
            },
          };
          jobs.push(entry);
          abort.addEventListener('abort', () => resolve(undefined));
        }),
    },
    check: () => Promise.resolve({ cells: 50, agreeing: 50 }),
  };
  const sunShade = createSunShade(deps);
  const live = () => jobs.filter((j) => !j.signal.aborted);
  return { deps, sunShade, live };
}

describe('the Sun & shade feature in the app', () => {
  it('follows the toggle, the camera at rest, the map size and the resolution (SHADE-9, SHADE-11, SHADE-15)', async () => {
    const w = world();
    expect(w.live()).toHaveLength(0);
    expect(w.sunShade.notice.value).toBeUndefined();
    w.deps.on.value = true;
    expect(w.sunShade.notice.value).toBe('computing');
    const first = w.live()[0]?.job;
    expect(first?.cellPt).toBe(4);
    expect(first?.view).toEqual({ lat: 46.6863, lon: 7.8632, zoom: 12, widthPt: 400, heightPt: 850 });
    expect(first?.at).toBe(at(2));
    w.live()[0]?.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(w.sunShade.notice.value).toBeUndefined();
    const shown = w.sunShade.state.value.shown;
    expect(shown?.result.at).toBe(at(2));
    // DEBUG-4 `Grid`, its image once the map has drawn it; DEBUG-6 `Cache`.
    expect(w.sunShade.grid.value).toEqual({ gridMs: 12, imageMs: undefined });
    w.sunShade.pictureMade(shown?.result as never, 3);
    expect(w.sunShade.grid.value).toEqual({ gridMs: 12, imageMs: 3 });
    expect(w.sunShade.cache.value.days).toBe(1);
    expect(w.sunShade.cache.value.bytes).toBeGreaterThan(0);
    // Custom resolution: SET-11's cell and step make a new day.
    w.deps.settings.value = { ...DEFAULT_SETTINGS, shadeResolution: 'Custom', customCellPt: 3, customStepMin: 20 };
    expect(w.sunShade.state.value.day?.spec).toMatchObject({ cellPt: 3, stepMinutes: 20 });
    expect(w.live().find((j) => j.job.cellPt === 3)).toBeDefined();
    // A moving camera stops the jobs; the shown overlay stays.
    w.deps.atRest.value = false;
    expect(w.live()).toHaveLength(0);
    expect(w.sunShade.state.value.shown).toBeDefined();
    // Below zoom 11: nothing shown, the card asks to zoom in.
    w.deps.camera.value = { lat: 46.6863, lon: 7.8632, zoom: 10.5 };
    w.deps.atRest.value = true;
    expect(w.sunShade.state.value.shown).toBeUndefined();
    expect(w.sunShade.notice.value).toBe('zoom-in');
    expect(w.live()).toHaveLength(0);
    w.sunShade.dispose();
  });

  it('computes nothing while the map has no size yet', () => {
    const w = world();
    w.deps.size.value = { width: 0, height: 0 };
    w.deps.on.value = true;
    expect(w.live()).toHaveLength(0);
    w.deps.size.value = { width: 300, height: 500 };
    expect(w.live()).toHaveLength(1);
  });

  it('takes the selected date in the device zone (DOM-15, DOM-17)', () => {
    const w = world();
    w.deps.on.value = true;
    w.deps.selected.value = at(0, '2025-12-22');
    expect(w.sunShade.state.value.day?.spec.date).toBe('2025-12-22');
    w.deps.selected.value = at(23, '2025-12-21');
    expect(w.sunShade.state.value.day?.spec.date).toBe('2025-12-21');
  });
});

describe('the debug values of the Sun & shade day (DEBUG-4, DEBUG-6, DEBUG-7)', () => {
  it('are recorded as they arise and kept while the overlay is off', async () => {
    const w = world();
    const debug = createDebugRecords();
    recordSunShadeDebug(w.sunShade, debug);
    expect(debug.day.value).toBeNull();
    expect(debug.cache.value).toEqual({ days: 0, bytes: 0 });
    expect(debug.agreement.value).toEqual({ kind: 'none' });
    w.deps.on.value = true;
    expect(debug.day.value).toEqual({ ready: 0, steps: 144, cellPt: 4, stepMin: 10 });
    expect(debug.area.value).toEqual({ widthPt: 400, heightPt: 850, zoom: 12 });
    w.live()[0]?.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(debug.day.value?.ready).toBe(1);
    expect(debug.reused.value).toBe(0);
    expect(debug.grid.value).toBeNull();
    w.sunShade.pictureMade(w.sunShade.state.value.shown?.result as never, 4);
    expect(debug.grid.value).toEqual({ gridMs: 12, imageMs: 4 });
    // The agreement check ran on the shown step (switch on).
    w.deps.settings.value = { ...w.deps.settings.value, debugAgreement: true };
    await Promise.resolve();
    await Promise.resolve();
    expect(debug.agreement.value).toEqual({ kind: 'done', agree: 50, compared: 50 });
    w.deps.on.value = false;
    expect(debug.day.value?.ready).toBe(1);
    expect(dayStateLines(readValues(debug))[0]).toBe('Day 1/144 steps, 4 pt / 10 min');
  });
});

describe('the strip source of the Sun & shade day (TIME-15, TIME-17)', () => {
  it('gives the state of the cell under the crosshair at each computed step and the share ready', async () => {
    const w = world();
    const view = sunShadeDayView(w.sunShade);
    expect(view.stepStates.value).toEqual([]);
    expect(view.progressPercent.value).toBe(0);
    w.deps.on.value = true;
    expect(view.stepStates.value).toHaveLength(144);
    expect(view.stepStates.value.every((s) => s === 'not computed')).toBe(true);
    w.live()[0]?.resolve();
    await Promise.resolve();
    await Promise.resolve();
    const k = w.sunShade.state.value.day?.stepOf(at(2)) as number;
    // The fake job's cells are all shade; the crosshair's cell among them.
    expect(view.stepStates.value[k]).toBe('shade');
    expect(view.stepStates.value.filter((s) => s !== 'not computed')).toHaveLength(1);
    expect(view.progressPercent.value).toBe(0);
  });
});

describe('the overlay picture on the map', () => {
  const size = { width: 400, height: 850 };
  it('lies on its area at the zoom it was made for', () => {
    const area = { lat: 46.6863, lon: 7.8632, zoom: 12 };
    expect(placement(area, 400, 850, area, size)).toEqual({ x: 0, y: 0, width: 400, height: 850 });
  });

  it('moves with a pan and scales about the centre with the zoom (SHADE-8)', () => {
    const area = { lat: 46.6863, lon: 7.8632, zoom: 12 };
    // 100 pt east at zoom 12: the picture lies 100 pt further left.
    const east = { ...area, lon: area.lon + (100 * 360) / (512 * 2 ** 12) };
    const p = placement(area, 400, 850, east, size);
    expect(p.x).toBeCloseTo(-100, 9);
    expect(p.y).toBeCloseTo(0, 9);
    const zoomed = placement(area, 400, 850, { ...area, zoom: 13 }, size);
    expect(zoomed).toEqual({ x: -200, y: -425, width: 800, height: 1700 });
  });
});
