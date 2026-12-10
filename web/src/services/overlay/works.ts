/**
 * The `Sun & shade` timing works of STEPS.md 6.16 (PERF-7, PERF-9, PERF-10), run through the app's
 * own code: one step by the engine, and a day by the day manager (./day-manager.ts) with the engine
 * in-process instead of the workers (the works run in engine worker F, architecture section 6). A run returns the real time of the work,
 * without waits for tiles: a step's own work, and a day's time from its first step to its last.
 */
import type { MapView } from '../../core/geo';
import { KeptDays } from '../../core/overlay/day';
import { packStates } from '../../core/overlay/packed';
import { sunShadeResolution } from '../../core/settings/resolution';
import type { ShadeResolution } from '../../core/settings/schema';
import { sunPosition } from '../../core/sun';
import { type Instant, dateAt, isoDate } from '../../core/time';
import type { Engine } from '../../engine/engine';
import { type DayManagerEnv, type OverlayInputs, OverlayDayManager } from './day-manager';

export type OverlayWork = 'overlay' | 'fresh-day' | 'day-after-pan' | 'fresh-day-after-pan';

export interface TimedOverlayView {
  readonly widthPt: number;
  readonly heightPt: number;
  readonly zoom: number;
  readonly centre: { readonly lat: number; readonly lon: number };
  readonly at: Instant;
  readonly resolution: ShadeResolution;
}

export interface OverlayWorkRunner {
  /** Runs the work once; resolves with its time, ms. */
  run(): Promise<number>;
}

/**
 * `zone` is the zone whose date the day takes (DOM-17); `now` real time, ms. For `day-after-pan`
 * the day before the pan is computed on the first run, untimed, and kept for every run.
 */
export function overlayWork(
  engine: Engine,
  work: OverlayWork,
  timed: TimedOverlayView,
  zone: string,
  now: () => number,
): OverlayWorkRunner {
  const { cellPt, stepMinutes } = sunShadeResolution({
    shadeResolution: timed.resolution,
    customCellPt: 0,
    customStepMin: 0,
  });
  const view: MapView = {
    lat: timed.centre.lat,
    lon: timed.centre.lon,
    zoom: timed.zoom,
    widthPt: timed.widthPt,
    heightPt: timed.heightPt,
  };
  // STEPS 6.16: a pan by half the view's width to the east.
  const panned: MapView = { ...view, lon: view.lon + ((view.widthPt / 2) * 360) / (512 * 2 ** view.zoom) };
  const env: DayManagerEnv = {
    sun: (at, lat, lon) => sunPosition(at, lat, lon),
    async compute(job, _lane, signal) {
      const started = now();
      const grid = await engine.overlayStep(
        { view: job.view, cellPt: job.cellPt, sun: job.sun, covered: job.covered },
        signal,
      );
      return {
        packed: packStates(grid.states),
        cellCount: grid.states.length,
        nightOnly: grid.nightOnly,
        computeMs: now() - started,
      };
    },
    now,
  };
  const inputs = (v: MapView): OverlayInputs => ({
    on: true,
    view: v,
    resting: true,
    date: isoDate(dateAt(zone, timed.at)),
    zone,
    cellPt,
    stepMinutes,
    selected: timed.at,
    online: true,
  });
  const day = async (v: MapView, kept: KeptDays): Promise<number> => {
    const manager = new OverlayDayManager(env, kept);
    const done = new Promise<number>((resolve) => {
      const stop = manager.onChange(() => {
        const last = manager.state.lastDay;
        if (last === undefined || manager.state.day?.complete !== true) return;
        stop();
        resolve(last.ms);
      });
    });
    manager.update(inputs(v));
    return done;
  };

  let before: KeptDays | undefined;
  return {
    async run() {
      switch (work) {
        case 'overlay': {
          const sun = sunPosition(timed.at, view.lat, view.lon);
          const started = now();
          await engine.overlayStep({ view, cellPt, sun });
          return now() - started;
        }
        case 'fresh-day':
          return day(view, new KeptDays());
        case 'fresh-day-after-pan':
          return day(panned, new KeptDays());
        case 'day-after-pan': {
          if (before === undefined) {
            before = new KeptDays();
            await day(view, before);
          }
          // A copy of the kept days per run, so that no run finds the new area's day kept.
          const kept = new KeptDays();
          for (const d of before.list()) kept.keep(d);
          return day(panned, kept);
        }
      }
    },
  };
}
