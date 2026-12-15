// The agreement check of the debug box (CFG-4 `Agreement check`; OVL-4; D4.8).
//
// Once per shown overlay, in the background, the check takes at least `AGREEMENT_CELLS` cells of the
// overlay at random and decides each at its point by LIGHT-1, with the overlay's sun (OVL-4): the
// point's own horizon (a `horizon` job of the compute workers, TERR-4 and TERR-5) against the sun's
// upper edge. The share of the cells whose overlay state equals that state is the line `Agreement`
// (`98 % of 50 cells`), the latest value since the launch.
//
// - "Shown" is the overlay engine's `image` while its notice is not `computing`: the overlay of the
//   selected time for the resting view (OVL-6). A check waits while the overlay is computed, so that it
//   never competes with the step that the user waits for; it is abandoned when another image is shown,
//   when the overlay is computed again, or when the check is stopped (the switch turns off). An image is
//   checked once: a check that ran to its end is not repeated for the same image.
// - Its horizon jobs have the lowest priority of the workers' queue and the elevation store's lowest
//   purpose (`overlay`); they set no debug line and record no computation. They are the app's work for
//   idle as every job of the workers is (D5.1): busy while a worker works, idle while it waits for tiles
//   that a server holds.
// - The cells are random but reproducible: a small generator of our own, seeded by the image and the
//   number of the check (the engine has no `Math.random`, D3).
// - A horizon job that fails gives no horizon: the point is unknown (LIGHT-1).

import { effect, untracked } from '@preact/signals';
import type { AppContext } from '../app/context.ts';
import type { Horizon } from '../core/horizon.ts';
import { CELL_NIGHT, CELL_SHADE, CELL_SUN, CELL_UNKNOWN, cellPoint, overlaySun } from '../core/overlay.ts';
import type { SunPosition } from '../core/sun.ts';
import { pointState } from '../core/sunshine.ts';
import type { LatLon, SunState } from '../core/types.ts';
import type { OverlayImage } from './overlay-engine.ts';

/** CFG-4: at least 50 random cells per shown overlay. */
export const AGREEMENT_CELLS = 50;
/** The label of the line in the group `agreement` (`DEBUG_LINES`). */
export const AGREEMENT_LINE = 'Agreement';
/** Below every other job of the workers' queue (whose default is 0). */
export const AGREEMENT_PRIORITY = -1000;

/** An overlay as the check reads it: an engine that states the sun it used (step 202) may give it. */
export type CheckedImage = OverlayImage & { readonly sun?: SunPosition };

/** The horizon of a point, or null where there is none; rejects with the signal's reason when aborted. */
export type HorizonOf = (p: LatLon, signal: AbortSignal) => Promise<Horizon | null>;

export interface AgreementResult {
  readonly agree: number;
  readonly cells: number;
}

/** The state that a cell's byte gives (OVL-5's classes; night is LIGHT-1's shade, told apart as INFO-7 does). */
export function cellState(byte: number): SunState {
  switch (byte) {
    case CELL_SUN:
      return 'sun';
    case CELL_SHADE:
      return 'shade';
    case CELL_NIGHT:
      return 'night';
    case CELL_UNKNOWN:
      return 'unknown';
    default:
      return 'unknown';
  }
}

/** A small generator of numbers in [0, 1) (mulberry32): the same seed gives the same numbers. */
export function generator(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** `count` different indices of `0 … total − 1` at random (all of them, in order, where there are no more). */
export function sampleCells(count: number, total: number, random: () => number): number[] {
  if (total <= count) return Array.from({ length: Math.max(0, total) }, (_, i) => i);
  // A partial Fisher–Yates shuffle over the indices that were swapped, without an array of `total`.
  const swapped = new Map<number, number>();
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    const j = i + Math.floor(random() * (total - i));
    const atJ = swapped.get(j) ?? j;
    swapped.set(j, swapped.get(i) ?? i);
    out.push(atJ);
  }
  return out;
}

/** A seed from the image and the number of the check. */
export function imageSeed(image: OverlayImage, run: number): number {
  const g = image.grid;
  let h = 2166136261;
  for (const v of [
    image.step % 4294967296,
    Math.floor(image.step / 4294967296),
    g.zoom,
    g.cellPt,
    g.c0,
    g.r0,
    g.cols,
    g.rows,
    run,
  ]) {
    h ^= v | 0;
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** `98 % of 50 cells`: the share to a tenth of a percent where it is not whole. */
export function agreementText(r: AgreementResult): string {
  if (r.cells === 0) return 'no cells';
  const share = Math.round((r.agree / r.cells) * 1000) / 10;
  return `${share} % of ${r.cells} ${r.cells === 1 ? 'cell' : 'cells'}`;
}

/**
 * Checks one overlay: at least `cells` cells at random, each against LIGHT-1 at its point with the overlay's
 * sun. Rejects with the signal's reason when aborted.
 */
export async function checkAgreement(
  image: CheckedImage,
  horizonOf: HorizonOf,
  opts: { signal: AbortSignal; random: () => number; cells?: number },
): Promise<AgreementResult> {
  const { grid, step, cells } = image;
  const total = Math.min(cells.length, grid.cols * grid.rows);
  const chosen = sampleCells(opts.cells ?? AGREEMENT_CELLS, total, opts.random);
  const sun = image.sun ?? overlaySun(grid, step);
  const states = await Promise.all(
    chosen.map(async (index): Promise<boolean> => {
      const p = cellPoint(grid, index % grid.cols, Math.floor(index / grid.cols));
      const shown = cellState(cells[index] ?? CELL_UNKNOWN);
      // At night no horizon is needed (SKY-4).
      const withoutHorizon = pointState(step, p, null, sun);
      if (withoutHorizon === 'night') return shown === 'night';
      let horizon: Horizon | null = null;
      try {
        horizon = await horizonOf(p, opts.signal);
      } catch (error) {
        if (opts.signal.aborted) throw opts.signal.reason ?? error;
        horizon = null;
      }
      return pointState(step, p, horizon, sun) === shown;
    }),
  );
  opts.signal.throwIfAborted();
  return { agree: states.filter((a) => a).length, cells: chosen.length };
}

/** The horizon of a point by the compute workers, as the check runs it. */
export function workerHorizons(ctx: Pick<AppContext, 'compute'>): HorizonOf {
  return (p, signal) =>
    ctx.compute.run('horizon', { p }, { purpose: 'overlay', signal, priority: AGREEMENT_PRIORITY, onReport: () => {} });
}

/**
 * Starts the agreement check: from now on, each overlay that is shown is checked once and its result set as
 * the line `Agreement`. Returns the function that stops it, which abandons a check that runs.
 */
export function startAgreementCheck(
  ctx: Pick<AppContext, 'overlay' | 'stats' | 'compute'>,
  opts: { horizonOf?: HorizonOf; cells?: number } = {},
): () => void {
  const horizonOf = opts.horizonOf ?? workerHorizons(ctx);
  let running: { image: OverlayImage; abort: AbortController } | null = null;
  let checked: OverlayImage | null = null;
  let runs = 0;
  let stopped = false;

  const abandon = (): void => {
    if (running === null) return;
    running.abort.abort(new DOMException('the agreement check was abandoned', 'AbortError'));
    running = null;
  };

  const stopEffect = effect(() => {
    const image = ctx.overlay.image.value;
    const computing = ctx.overlay.notice.value === 'computing';
    if (running !== null && (running.image !== image || computing)) abandon();
    if (image === null || computing || stopped || image === checked || running !== null) return;
    const abort = new AbortController();
    const run = { image, abort };
    running = run;
    const random = generator(imageSeed(image, ++runs));
    // The check's own calls read no signal for this effect.
    const checking = untracked(() =>
      checkAgreement(image, horizonOf, { signal: abort.signal, random, cells: opts.cells ?? AGREEMENT_CELLS }),
    );
    checking.then(
      (result) => {
        if (running !== run) return;
        running = null;
        checked = image;
        ctx.stats.setLine('agreement', AGREEMENT_LINE, agreementText(result));
      },
      () => {
        // Abandoned: a newer overlay, a new computation or the end of the check takes over.
        if (running === run) running = null;
      },
    );
  });

  return () => {
    stopped = true;
    stopEffect();
    abandon();
  };
}
