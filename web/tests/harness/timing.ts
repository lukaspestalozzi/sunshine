// The works of 6.16 and their measurements (D6.3, BUDGET-2): a page load of the built website
// without its user interface (the seed's mode `works`), and `TestHook.works.run` in it. Package 02
// wrote the interface; package 13 owns the file.
//
// A measurement runs the work 7 times in the same page load: the first run is cold and records the
// tiles that the work reads (step 198), both as the work reports them and as the request log has
// them, the second warms up, and the median of the other 5 is the measurement. The tiles are served by the world's servers while a run waits for them; the time
// that a run reports is the app's own stopwatch over its work, without waits for tiles (6.16).
// Measurements that a ratio compares come from the same page load (BUDGET-2).

import type { TimedView, Work, WorkResult } from '../../src/testhook/contract.ts';
import type { LoggedRequest } from './requests.ts';
import type { World, WorldPart } from './world.ts';

/** D6.3: the runs that do not count, the first of them cold, and the runs whose median is the measurement. */
export const UNCOUNTED_RUNS = 2;
export const COUNTED_RUNS = 5;

/** A measurement of one work: the median of the counted runs. */
export interface Measurement {
  readonly work: Work;
  readonly medianMs: number;
  readonly runsMs: readonly number[];
  /** The tiles that the cold run read (step 198), as `z/x/y`, as the work reports them. */
  readonly tilesRead: readonly string[];
  /** The elevation tiles that the cold run asked the elevation server for, as `z/x/y` in the order sent: the
   *  harness's own request log (4.2), which leaves out what the HTTP cache answered. */
  readonly tilesRequested: readonly string[];
  /** The page load in which it was measured. */
  readonly load: number;
}

export interface Timing extends WorldPart {
  /** Step 194: the view, instant and resolution of the works; null until a scenario defines it. */
  view: TimedView | null;
  /** Measures a work: 2 runs that do not count, then the median of 5 (D6.3). */
  measure(work: Work, view: TimedView): Promise<Measurement>;
  /** Step 195: keeps a measurement under a label of the scenario; a label names one measurement. */
  keep(label: string, measurement: Measurement): void;
  /** The measurement of a label; throws when the scenario has none of that name. */
  get(label: string): Measurement;
}

/** The median of an odd or even number of values. */
export function median(values: readonly number[]): number {
  if (values.length === 0) throw new Error('median: no values');
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** The zoom of a tile as a work names it (`z/x/y`); throws on another form. */
export function zoomOfTile(id: string): number {
  const m = /^(\d+)\/(\d+)\/(\d+)$/.exec(id);
  if (m === null) throw new Error(`the work read a tile "${id}", which is no z/x/y`);
  return Number(m[1]);
}

/** The different tiles among those read, of the zooms given (all when null). */
export function differentTiles(tiles: readonly string[], zooms: readonly number[] | null): string[] {
  return [...new Set(tiles)].filter((id) => zooms === null || zooms.includes(zoomOfTile(id)));
}

/** The elevation tiles that requests ask for, as `z/x/y`, in their order. */
export function elevationTilesOf(requests: readonly Pick<LoggedRequest, 'tile'>[]): string[] {
  const out: string[] = [];
  for (const r of requests) {
    if (r.tile?.tiles === 'elevation') out.push(`${r.tile.key.z}/${r.tile.key.x}/${r.tile.key.y}`);
  }
  return out;
}

/** Step 198: the different elevation tiles that the cold run asked for and that the work does not report as read,
 *  in the order sent. A work reads every tile that it asks for; it may also read tiles that it holds already. */
export function unreportedTiles(reported: readonly string[], requested: readonly string[]): string[] {
  const read = new Set(reported);
  return [...new Set(requested)].filter((id) => !read.has(id));
}

export function createTiming(world: World): Timing {
  const kept = new Map<string, Measurement>();
  /** The page load of the works that this part launched; 0: none. */
  let worksLoad = 0;

  /** One run of a work in the page; the world serves the tiles that it asks for while it runs. */
  async function runOnce(work: Work, view: TimedView): Promise<WorkResult> {
    let result: WorkResult | undefined;
    let failure: unknown;
    let done = false;
    const running = world.hook.work(work, view).then(
      (r) => {
        result = r;
        done = true;
      },
      (error: unknown) => {
        failure = error;
        done = true;
      },
    );
    // While the run waits for tiles the app is idle (5.2): the world's wait for idle serves the answers that are
    // due, as the runner's wait after a step does; this is the one wait of a definition that serves the world
    // during its own action. A run that has not ended after it (its answer is still on its way back from the
    // page, or it asked for more) is waited for again, each time one round trip to the page, at most until the
    // step's real-time limit. Nothing sleeps.
    while (!done) {
      if (!world.running) throw new Error(`the page of the works closed while the work ${work} ran`);
      await world.idle();
      if (done) break;
      if (world.timeLeft() <= 0)
        throw new Error(`the work ${work} did not end within the real-time limit of its step (5.5)`);
    }
    await running;
    if (failure !== undefined) {
      throw new Error(`the work ${work} failed: ${failure instanceof Error ? failure.message : String(failure)}`);
    }
    const r = result!;
    if (typeof r.ms !== 'number' || !Number.isFinite(r.ms) || r.ms < 0 || !Array.isArray(r.tilesRead)) {
      throw new Error(`the work ${work} gave no measurement: ${JSON.stringify(r)}`);
    }
    return r;
  }

  return {
    view: null,

    async measure(work, view) {
      // The works run in a page load of their own without the user interface (D6.3); later measurements of the
      // scenario use the same one, so that a ratio compares one page load.
      if (!world.running || world.load !== worksLoad) {
        await world.launch({ mode: 'works' });
        worksLoad = world.load;
        await world.idle();
      }
      // The requests of the cold run: those that the log holds after it and did not hold before it (4.2).
      const before = new Set(world.requests.all());
      const cold = await runOnce(work, view);
      const tilesRequested = elevationTilesOf(world.requests.all().filter((r) => !before.has(r)));
      for (let i = 1; i < UNCOUNTED_RUNS; i++) await runOnce(work, view);
      const runsMs: number[] = [];
      for (let i = 0; i < COUNTED_RUNS; i++) runsMs.push((await runOnce(work, view)).ms);
      return {
        work,
        medianMs: median(runsMs),
        runsMs,
        tilesRead: [...cold.tilesRead],
        tilesRequested,
        load: worksLoad,
      };
    },

    keep(label, measurement) {
      if (kept.has(label))
        throw new Error(`the scenario has measured \`${label}\` already: a label names one measurement`);
      kept.set(label, measurement);
    },

    get(label) {
      const found = kept.get(label);
      if (found === undefined) throw new Error(`the scenario has measured nothing as \`${label}\` (step 195)`);
      return found;
    },
  };
}
