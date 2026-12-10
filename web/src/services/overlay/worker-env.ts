/**
 * The day manager's environment on the engine workers (architecture section 6): the selected
 * time's step on worker F, the rest of the day on worker B, each a job `overlay-step`
 * (engine/overlay-job.ts); the agreement check on B; the sun position on the main thread.
 *
 * Tile needs (NET-10): every job of one visible area shares the need `overlay#<epoch>`; the epoch
 * rises when the steps are computed for another area, so that a tile that failed is not requested
 * again for the same area (SHADE-13) and is for a new one. The DEM byte source forgets its failures
 * when the network returns. The host's need of a job also names the job (`overlay#<epoch>#<n>`),
 * so that its tiles can be told apart for the debug box (DEBUG-5).
 */
import type { CellToCheck, CheckOutcome } from '../../core/overlay/agreement';
import type { GeoRect, MapView } from '../../core/geo';
import { sunPosition } from '../../core/sun';
import type { TileCounts } from '../../core/text/debug';
import {
  OVERLAY_CHECK_JOB,
  OVERLAY_STEP_JOB,
  type OverlayCheckArgs,
  type OverlayCheckValue,
  type OverlayStepArgs,
  type OverlayStepValue,
} from '../../engine/overlay-job';
import type { WorkerHost } from '../workers/host';
import type { ComputationRecord, DayManagerEnv, Lane } from './day-manager';

export interface OverlayWorkers {
  /** F: the crosshair's horizon and the selected time's step. */
  readonly foreground: Pick<WorkerHost, 'run'>;
  /** B: the rest of the day and the agreement check. */
  readonly background: Pick<WorkerHost, 'run'>;
}

/** Where a computation's tiles came from (app/tile-ledger.ts), per host. */
export interface NeedLedger {
  open(need: string, since: number): void;
  close(need: string, cachedKeys?: readonly string[]): TileCounts | undefined;
}

export interface EnvOptions {
  readonly computation?: (record: ComputationRecord) => void;
  /** Real time, ms (DEBUG-4). */
  readonly now?: () => number;
  /** DEBUG-5 `Grid tiles`: the tiles of the selected time's steps. */
  readonly tiles?: {
    readonly dem: { mark(): number };
    readonly ledgers: { readonly foreground: NeedLedger; readonly background: NeedLedger };
    readonly debug: { readonly gridTiles: { value: TileCounts | null } };
  };
}

/** Needs per visible area (see above). */
export class OverlayNeeds {
  private epoch = 0;
  private area = '';
  private job = 0;

  /** The need of a job for `view`'s area. */
  of(view: MapView): string {
    const area = `${view.lat},${view.lon},${view.zoom},${view.widthPt}x${view.heightPt}`;
    if (area !== this.area) {
      this.area = area;
      this.epoch++;
    }
    return `overlay#${this.epoch}#${++this.job}`;
  }

  /** The need of a job within the current area (the agreement check of its shown step). */
  current(): string {
    return `overlay#${this.epoch}#${++this.job}`;
  }
}

export function workerOverlayEnv(
  workers: OverlayWorkers,
  options: EnvOptions = {},
  needs = new OverlayNeeds(),
): DayManagerEnv {
  const { tiles, ...rest } = options;
  return {
    sun: (at, lat, lon) => sunPosition(at, lat, lon),
    async compute(job, lane: Lane, signal) {
      const foreground = lane === 'selected';
      const host = foreground ? workers.foreground : workers.background;
      const ledger = tiles === undefined ? undefined : foreground ? tiles.ledgers.foreground : tiles.ledgers.background;
      const need = needs.of(job.view);
      const covered: GeoRect[] = [...job.covered];
      const args: OverlayStepArgs = { view: job.view, cellPt: job.cellPt, sun: job.sun, covered };
      ledger?.open(need, tiles?.dem.mark() ?? 0);
      const handle = host.run<OverlayStepValue>(OVERLAY_STEP_JOB, args, { purpose: need, signal });
      const outcome = await handle.outcome;
      const counts = ledger?.close(need, outcome.status === 'done' ? outcome.value.cachedKeys : []);
      if (outcome.status !== 'done') return undefined;
      if (foreground && counts !== undefined && tiles !== undefined) tiles.debug.gridTiles.value = counts;
      return outcome.value;
    },
    ...rest,
  };
}

/**
 * DEBUG-7's check on worker B, in the background: before the day's next step (a running job is
 * never preempted), so that its outcome does not wait for the whole day.
 */
export function workerCheck(
  workers: OverlayWorkers,
  needs: OverlayNeeds,
): (cells: readonly CellToCheck[], signal: AbortSignal) => Promise<CheckOutcome | undefined> {
  return async (cells, signal) => {
    const args: OverlayCheckArgs = { cells };
    const handle = workers.background.run<OverlayCheckValue>(OVERLAY_CHECK_JOB, args, {
      purpose: needs.current(),
      priority: 1,
      signal,
    });
    const outcome = await handle.outcome;
    return outcome.status === 'done' ? outcome.value : undefined;
  };
}
