/**
 * The timing works of STEPS.md 6.16 that concern the crosshair (architecture section 6): the sun
 * (PERF-3), the altitude (PERF-4), the horizon (PERF-5) and the sun periods (PERF-6), run by the app's
 * own code on the main thread. Each measurement starts cold: a fresh elevation service and fresh held
 * files, whose reads in the cold run are the tiles it reports (PERF-18); the warm runs read the tiles
 * held then, so that no run waits for a tile.
 *
 * The overlay's works (PERF-7, PERF-9, PERF-10) run through services/overlay/works.ts: one step by
 * the engine, a day by the day manager with the engine in-process. Their cold run reads the tiles
 * that later runs find held; for the day after a pan it also computes the day before (untimed).
 */
import { ElevationService, decodingSource } from '../core/elevation/elevation';
import type { WebpDecoder } from '../core/ports/webp-decoder';
import { sunEvents, sunPosition } from '../core/sun';
import { wrapLongitude } from '../core/geo';
import { sunPeriods } from '../core/sunshine/periods';
import { dateAt, dayWindow } from '../core/time';
import type { WorkMeasurement, WorkRequest } from '../e2e/test-api';
import { createEngine } from '../engine/engine';
import { median, stopwatch, timeRuns } from '../engine/timing';
import { overlayWork } from '../services/overlay/works';
import type { NetworkService } from '../services/net/network';
import { createDemBytes } from '../services/tiles/dem-bytes';
import { ALTITUDE_ZOOM } from './terrain';

export interface WorksDeps {
  readonly network: Pick<NetworkService, 'request'>;
  readonly decoder: WebpDecoder;
  /** The device's zone, for the day of the timed view's instant (DOM-17). */
  readonly zone: string;
}

/** Enough decoded tiles for a whole horizon (PERF-18: about 50), so that warm runs read none anew. */
const WORKS_CAPACITY = 256;

export type MeasureWork = (request: WorkRequest) => Promise<WorkMeasurement>;

export function createWorks(deps: WorksDeps): MeasureWork {
  let epoch = 0;

  /** A cold elevation service that records the tiles it reads. */
  function coldService(): { elevation: ElevationService; read: Set<string> } {
    const dem = createDemBytes({ network: deps.network });
    const need = ++epoch;
    const read = new Set<string>();
    const elevation = new ElevationService({
      source: decodingSource((key, signal) => dem.source('horizon', need)(key, signal), deps.decoder),
      capacity: WORKS_CAPACITY,
      onRead: (r) => read.add(r.key),
    });
    return { elevation, read };
  }

  return async (r) => {
    const { lat, lon: rawLon } = r.view.centre;
    const lon = wrapLongitude(rawLon);
    const time = (run: () => unknown) => timeRuns(run, r.warmups, r.repetitions, r.batch ?? 1);
    switch (r.work) {
      case 'sun': {
        const day = dayWindow(dateAt(deps.zone, r.view.at), deps.zone);
        const timed = await time(() => {
          sunPosition(r.view.at, lat, lon);
          return sunEvents(day, lat, lon);
        });
        return { coldTiles: [], ...timed };
      }
      case 'altitude': {
        const { elevation, read } = coldService();
        await elevation.heightAt(lat, lon, ALTITUDE_ZOOM);
        const coldTiles = [...read];
        // ELEV-7: with its tiles held the altitude is synchronous, as the app reads it.
        const timed = await time(
          () => elevation.heightAtHeld(lat, lon, ALTITUDE_ZOOM) ?? elevation.heightAt(lat, lon, ALTITUDE_ZOOM),
        );
        return { coldTiles, ...timed };
      }
      case 'horizon': {
        const { elevation, read } = coldService();
        const engine = createEngine({ elevation });
        // The crosshair's horizon as the app computes it, with HOR-5's early stop.
        await engine.horizon({ lat, lon }, { yearClamp: true });
        const coldTiles = [...read];
        const timed = await time(() => engine.horizon({ lat, lon }, { yearClamp: true }));
        return { coldTiles, ...timed };
      }
      case 'sun-periods': {
        const { elevation, read } = coldService();
        const profile = await createEngine({ elevation }).horizon({ lat, lon }, { yearClamp: true });
        const coldTiles = [...read];
        const day = dayWindow(dateAt(deps.zone, r.view.at), deps.zone);
        const timed = await time(() => sunPeriods(profile, (t) => sunPosition(t, lat, lon), day.start, day.end));
        return { coldTiles, ...timed };
      }
      case 'overlay':
      case 'fresh-day':
      case 'day-after-pan':
      case 'fresh-day-after-pan': {
        const { elevation, read } = coldService();
        const runner = overlayWork(
          createEngine({ elevation }),
          r.work,
          { ...r.view, centre: { lat, lon } },
          deps.zone,
          stopwatch(),
        );
        await runner.run();
        const coldTiles = [...read];
        for (let i = 0; i < r.warmups; i++) await runner.run();
        const samplesMs: number[] = [];
        for (let i = 0; i < r.repetitions; i++) samplesMs.push(await runner.run());
        return { coldTiles, samplesMs, medianMs: median(samplesMs) };
      }
    }
  };
}
