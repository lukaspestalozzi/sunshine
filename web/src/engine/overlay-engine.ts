// The overlay's days, steps, kept days and reuse (OVL-1, OVL-2, OVL-6 to OVL-9, INFO-6, CFG-4; D4.9).
//
// - A day is keyed by the resting view (its centre, zoom and size), the date with its zone, and the
//   resolution (cell and step, OVL-9). Its grid is the lattice of `core/overlay.ts` over that view.
// - The engine works only while the overlay is on (OVL-1; off at every launch, STATE-3), the camera rests
//   at map zoom 11 or more (OVL-2, VIEW-8) and the map has a size. Below zoom 11 it draws and computes
//   nothing and says `zoom-in`; while the camera moves it requests nothing and says `computing`, and the
//   overlay shown last moves with the map.
// - The step of the selected time is computed first. Only once it is shown do the day's other steps
//   follow, nearer steps first, as many at a time as the pool has workers (OVL-7). Each step is one
//   computation through `ctx.compute` (`overlayStep`), recorded in `ctx.stats` with its day and step when
//   it is taken up, and ended when its cells are there; a step whose cells are there is never computed
//   again (step 242), but for the unknown cells below.
// - A newer cause cancels the running computation (OVL-6): a change of the selected time cancels the
//   computation of the step that was selected and not ready; the background steps go on (OVL-7). A change
//   of the resting area, the date, the zone or the resolution, a camera that moves, `Off` and zoom < 11
//   cancel everything that runs, and the waiting elevation requests of the overlay are dropped; computed
//   steps are kept.
// - Kept days (OVL-8): every day that has steps stays in memory, the least recently shown first out
//   beyond a bound of memory, but never the day shown and never one of the 4 shown last (BUDGET-4).
//   Selecting one again shows its steps at once and computes only what is missing.
// - Reuse after a pan (OVL-8): the cells of a kept day of the same date, zone, resolution and exactly the
//   same zoom lie on the same lattice; where they cover the new day's grid and hold no unknown cell, they
//   are copied, and only the rest of the grid is computed, as at most 4 rectangles with the sun of the new
//   view's centre. A lower zoom never lends cells.
// - Unknown cells (OVL-6, OVL-8, NETW-8): the steps of a day that hold unknown cells are computed again
//   when the network returns while the day is shown, and when a kept day is shown again after the need
//   changed (the camera rested at another area) or the network returned since those steps were computed.
//   They are never computed again in a loop.
// - What the map draws (`image`): the selected step of the shown day; until it is ready, the overlay shown
//   last, of whatever area, time or resolution (OVL-6, OVL-9). `Off` and zoom < 11 clear it.
// - The debug lines (CFG-4): `Overlay` (the real time of the selected step), `Whole day`, `Overlay tiles`
//   (of the selected step), and the `Day state` group.

import { batch, effect, type ReadonlySignal, signal, untracked } from '@preact/signals';
import type { AppContext } from '../app/context.ts';
import { project } from '../core/earth.ts';
import {
  CELL_NIGHT,
  CELL_SHADE,
  CELL_SUN,
  CELL_UNKNOWN,
  type OverlayGrid,
  overlayGrid,
  RESOLUTIONS,
} from '../core/overlay.ts';
import { daySteps, nearestStep } from '../core/time.ts';
import type { Instant, LocalDate, SunState, ViewArea } from '../core/types.ts';
import type { Settings } from '../data/settings-format.ts';
import { type JobReport, poolSize } from './compute-client.ts';
import { durationText, type TileCounts } from './stats.ts';

export interface OverlayImage {
  readonly grid: OverlayGrid;
  readonly step: Instant;
  readonly cells: Uint8Array;
}

/** The texts are OVL-2's and OVL-6's. */
export type OverlayNotice = 'zoom-in' | 'computing' | 'unavailable' | null;

/** INFO-6: the state of the overlay cell under the resting crosshair, for each computed step of the shown
 *  day. Added by package 27 for the strip. */
export interface CrosshairStates {
  /** The day's steps, in order. */
  readonly steps: readonly Instant[];
  /** The computed steps' states; a step that is missing is not computed yet. */
  readonly states: ReadonlyMap<Instant, SunState>;
}

export interface OverlayEngine {
  /** OVL-1; off at every launch (STATE-3). */
  readonly on: ReadonlySignal<boolean>;
  setOn(on: boolean): void;
  /** What the map draws now: the step of the selected time, or the old overlay until the new one is ready (OVL-6, OVL-9). */
  readonly image: ReadonlySignal<OverlayImage | null>;
  readonly notice: ReadonlySignal<OverlayNotice>;
  /** The states of the selected day's steps for the footer's progress (OVL-7). */
  readonly dayProgress: ReadonlySignal<{ done: number; total: number } | null>;
  /** Added by package 27: the cell under the crosshair in each computed step of the shown day (INFO-6), null
   *  while the overlay is off or below zoom 11. It keeps its value while the camera moves. */
  readonly crosshairStates?: ReadonlySignal<CrosshairStates | null>;
}

/** OVL-2: the lowest map zoom of the overlay. */
export const MIN_OVERLAY_ZOOM = 11;

/** The kept days that are never dropped for memory: the 4 shown last (BUDGET-4). */
export const KEPT_DAYS_ALWAYS = 4;
/** The memory that kept days may take beyond those: the cells, one byte each. */
export const KEPT_DAYS_BYTES = 256 * 1024 * 1024;

/** Of the jobs of the pool: the selected time before the crosshair's horizon, the day's other steps after it. */
const SELECTED_PRIORITY = 1;
const BACKGROUND_PRIORITY = -1;

// --- resolution and days -------------------------------------------------------------------------------

/** OVL-9: a cell size in pt and a time step in minutes. */
export interface Resolution {
  readonly cellPt: number;
  readonly stepMin: number;
}

/** OVL-9: the resolution that the settings name. */
export function resolutionOf(s: Pick<Settings, 'shadeResolution' | 'customCellPt' | 'customStepMin'>): Resolution {
  switch (s.shadeResolution) {
    case 'fast':
      return RESOLUTIONS.Fast;
    case 'detailed':
      return RESOLUTIONS.Detailed;
    case 'custom':
      return { cellPt: s.customCellPt, stepMin: s.customStepMin };
    default:
      return RESOLUTIONS.Normal;
  }
}

/** A view area as a key: its centre, zoom and size, exactly. */
export function areaKey(a: ViewArea): string {
  return `${a.centre.lat},${a.centre.lon}@${a.zoom}:${a.widthPt}x${a.heightPt}`;
}

/** OVL-8: a day is kept by its area, its date (with its zone) and its resolution. */
export function dayKey(area: ViewArea, date: LocalDate, zone: string, res: Resolution): string {
  return `${areaKey(area)}|${date.y}-${date.m}-${date.d} ${zone}|${res.cellPt}pt/${res.stepMin}min`;
}

/** The cells of a step as they are kept: an array, or one value for a step whose cells are all alike (a
 *  night step, a step all in sun). */
export type PackedCells = Uint8Array | number;

/** A step's cells packed: the one value where all are alike. */
export function pack(cells: Uint8Array): PackedCells {
  const first = cells[0];
  if (first === undefined) return cells;
  for (let i = 1; i < cells.length; i++) if (cells[i] !== first) return cells;
  return first;
}

/** A step's cells as an array of n cells. */
export function unpack(packed: PackedCells, n: number): Uint8Array {
  return typeof packed === 'number' ? new Uint8Array(n).fill(packed) : packed;
}

const hasUnknown = (packed: PackedCells): boolean =>
  typeof packed === 'number' ? packed === CELL_UNKNOWN : packed.includes(CELL_UNKNOWN);

/** One day of the overlay: an area, a date, a resolution, and the cells of its computed steps. */
export interface Day {
  readonly key: string;
  readonly area: ViewArea;
  readonly grid: OverlayGrid;
  readonly date: LocalDate;
  readonly zone: string;
  readonly res: Resolution;
  readonly steps: readonly Instant[];
  /** The computed steps. */
  readonly cells: Map<Instant, PackedCells>;
  /** The computed steps that hold unknown cells. */
  readonly unknown: Set<Instant>;
  /** For each computed step, the renewal (NETW-8) at whose time it was taken up. */
  readonly epochs: Map<Instant, number>;
  /** Computed steps with unknown cells that are to be computed again. */
  readonly redo: Set<Instant>;
  /** Steps whose computation failed (no worker, no decoder): not tried again before the next cause. */
  readonly failed: Set<Instant>;
  /** Cells copied from kept days and cells computed, over the computed steps (CFG-4 `Reused cells`). */
  reused: number;
  computed: number;
  /** The real milliseconds during which the day had computations running (CFG-4 `Whole day`). */
  workMs: number;
  /** Bumps with each step whose cells arrive. */
  version: number;
}

/** A new day without computed steps. */
export function newDay(area: ViewArea, date: LocalDate, zone: string, steps: readonly Instant[], res: Resolution): Day {
  return {
    key: dayKey(area, date, zone, res),
    area,
    grid: overlayGrid(area, res.cellPt),
    date,
    zone,
    res,
    steps,
    cells: new Map(),
    unknown: new Set(),
    epochs: new Map(),
    redo: new Set(),
    failed: new Set(),
    reused: 0,
    computed: 0,
    workMs: 0,
    version: 0,
  };
}

/** The cells of a computed step, or null. */
export function cellsOf(day: Day, t: Instant): Uint8Array | null {
  const packed = day.cells.get(t);
  return packed === undefined ? null : unpack(packed, day.grid.cols * day.grid.rows);
}

/** Stores the cells of a step; returns whether they hold unknown cells. */
export function keepStep(day: Day, t: Instant, cells: Uint8Array, epoch: number): boolean {
  const packed = pack(cells);
  day.cells.set(t, packed);
  day.epochs.set(t, epoch);
  day.redo.delete(t);
  day.failed.delete(t);
  const unknown = hasUnknown(packed);
  if (unknown) day.unknown.add(t);
  else day.unknown.delete(t);
  day.version++;
  return unknown;
}

const dayBytes = (day: Day): number => {
  let n = 0;
  for (const packed of day.cells.values()) n += typeof packed === 'number' ? 8 : packed.length;
  return n;
};

const sameDate = (a: LocalDate, b: LocalDate): boolean => a.y === b.y && a.m === b.m && a.d === b.d;

/** OVL-8: the kept days, the least recently shown first. */
export class KeptDays {
  readonly #days = new Map<string, Day>();
  readonly #maxBytes: number;
  readonly #always: number;

  constructor(opts: { maxBytes?: number; always?: number } = {}) {
    this.#maxBytes = opts.maxBytes ?? KEPT_DAYS_BYTES;
    this.#always = opts.always ?? KEPT_DAYS_ALWAYS;
  }

  get size(): number {
    return this.#days.size;
  }

  get(key: string): Day | undefined {
    return this.#days.get(key);
  }

  has(day: Day): boolean {
    return this.#days.get(day.key) === day;
  }

  /** The day is shown: it is kept, as the most recent. */
  use(day: Day): void {
    this.#days.delete(day.key);
    this.#days.set(day.key, day);
    this.prune();
  }

  forget(day: Day): void {
    if (this.#days.get(day.key) === day) this.#days.delete(day.key);
  }

  /** Drops the least recently shown days while the cells take more than the bound; never the last `always`. */
  prune(): void {
    const days = [...this.#days.values()];
    let bytes = 0;
    for (const d of days) bytes += dayBytes(d);
    for (let i = 0; i < days.length - this.#always && bytes > this.#maxBytes; i++) {
      const d = days[i] as Day;
      bytes -= dayBytes(d);
      this.#days.delete(d.key);
    }
  }

  /** The kept days that may lend cells of step t to `day` (OVL-8): the same date, zone and resolution, the same
   *  zoom (so the same lattice; never a lower zoom), the step computed without unknown cells. */
  sources(day: Day, t: Instant): Day[] {
    const out: Day[] = [];
    for (const d of this.#days.values()) {
      if (d === day || d.key === day.key) continue;
      if (d.grid.zoom !== day.grid.zoom || d.res.cellPt !== day.res.cellPt || d.res.stepMin !== day.res.stepMin)
        continue;
      if (d.zone !== day.zone || !sameDate(d.date, day.date)) continue;
      const packed = d.cells.get(t);
      if (packed === undefined || d.unknown.has(t)) continue;
      out.push(d);
    }
    return out;
  }
}

// --- one step ----------------------------------------------------------------------------------------------

/** A rectangle of a grid's cells: columns [c, c + cols) and rows [r, r + rows) from the grid's north-west. */
export interface CellRect {
  readonly c: number;
  readonly r: number;
  readonly cols: number;
  readonly rows: number;
}

/** Where two grids of one lattice overlap, in the cells of `grid`; null where they do not. */
export function overlap(grid: OverlayGrid, other: OverlayGrid): CellRect | null {
  if (grid.zoom !== other.zoom || grid.cellPt !== other.cellPt) return null;
  const c0 = Math.max(grid.c0, other.c0);
  const r0 = Math.max(grid.r0, other.r0);
  const c1 = Math.min(grid.c0 + grid.cols, other.c0 + other.cols);
  const r1 = Math.min(grid.r0 + grid.rows, other.r0 + other.rows);
  if (c1 <= c0 || r1 <= r0) return null;
  return { c: c0 - grid.c0, r: r0 - grid.r0, cols: c1 - c0, rows: r1 - r0 };
}

/** The cells of a grid outside a rectangle of it, as at most 4 rectangles: the rows above and below it, whole,
 *  and the parts of its rows to its left and right. */
export function outside(grid: OverlayGrid, inner: CellRect | null): CellRect[] {
  if (inner === null) return grid.cols > 0 && grid.rows > 0 ? [{ c: 0, r: 0, cols: grid.cols, rows: grid.rows }] : [];
  const out: CellRect[] = [];
  const add = (r: CellRect): void => {
    if (r.cols > 0 && r.rows > 0) out.push(r);
  };
  add({ c: 0, r: 0, cols: grid.cols, rows: inner.r });
  add({ c: 0, r: inner.r + inner.rows, cols: grid.cols, rows: grid.rows - inner.r - inner.rows });
  add({ c: 0, r: inner.r, cols: inner.c, rows: inner.rows });
  add({ c: inner.c + inner.cols, r: inner.r, cols: grid.cols - inner.c - inner.cols, rows: inner.rows });
  return out;
}

/** The grid of a rectangle of a grid: the same lattice and the same centre, so the same sun (OVL-3). */
export function subGrid(grid: OverlayGrid, rect: CellRect): OverlayGrid {
  return { ...grid, c0: grid.c0 + rect.c, r0: grid.r0 + rect.r, cols: rect.cols, rows: rect.rows };
}

/** Computes the cells of one grid at one instant: `ctx.compute`'s `overlayStep` in the app. */
export type GridRunner = (
  grid: OverlayGrid,
  t: Instant,
  opts: { signal: AbortSignal; priority: number; onReport: (report: JobReport) => void },
) => Promise<Uint8Array>;

/** The runner of the app's compute workers. */
export function workerRunner(ctx: AppContext): GridRunner {
  return (grid, t, opts) =>
    ctx.compute.run(
      'overlayStep',
      { grid, t },
      { purpose: 'overlay', signal: opts.signal, priority: opts.priority, onReport: opts.onReport },
    );
}

/** What a step's computation gives. */
export interface StepResult {
  readonly cells: Uint8Array;
  /** Cells copied from a kept day. */
  readonly reused: number;
}

/**
 * The cells of step t of a day (OVL-3, OVL-8): those that the best of the kept days `sources` covers are
 * copied, the others computed by `run`, one rectangle after another.
 */
export async function computeStep(
  run: GridRunner,
  day: Day,
  t: Instant,
  sources: readonly Day[],
  opts: { signal: AbortSignal; priority: number; onReport: (report: JobReport) => void },
): Promise<StepResult> {
  const grid = day.grid;
  const cols = grid.cols;
  const out = new Uint8Array(cols * grid.rows);
  // The kept day that covers most of the grid lends its cells.
  let best: { day: Day; rect: CellRect } | null = null;
  for (const source of sources) {
    const rect = overlap(grid, source.grid);
    if (rect !== null && (best === null || rect.cols * rect.rows > best.rect.cols * best.rect.rows)) {
      best = { day: source, rect };
    }
  }
  let reused = 0;
  if (best !== null) {
    const from = best.day.grid;
    const packed = best.day.cells.get(t);
    if (packed === undefined) best = null;
    else {
      const { rect } = best;
      // The rectangle's first cell in the source's grid.
      const sc = grid.c0 + rect.c - from.c0;
      const sr = grid.r0 + rect.r - from.r0;
      for (let row = 0; row < rect.rows; row++) {
        const at = (rect.r + row) * cols + rect.c;
        if (typeof packed === 'number') out.fill(packed, at, at + rect.cols);
        else {
          const s = (sr + row) * from.cols + sc;
          out.set(packed.subarray(s, s + rect.cols), at);
        }
      }
      reused = rect.cols * rect.rows;
    }
  }
  for (const rect of outside(grid, best === null ? null : best.rect)) {
    opts.signal.throwIfAborted();
    const part = await run(subGrid(grid, rect), t, opts);
    if (part.length !== rect.cols * rect.rows) {
      throw new Error(`the overlay step gave ${part.length} cells for ${rect.cols} × ${rect.rows}`);
    }
    for (let row = 0; row < rect.rows; row++) {
      out.set(part.subarray(row * rect.cols, (row + 1) * rect.cols), (rect.r + row) * cols + rect.c);
    }
  }
  opts.signal.throwIfAborted();
  return { cells: out, reused };
}

/** The order of a day's background steps: nearer the selected time first (OVL-7), the earlier of two alike. */
export function nearerFirst(steps: readonly Instant[], selected: Instant): Instant[] {
  return [...steps].sort((a, b) => Math.abs(a - selected) - Math.abs(b - selected) || a - b);
}

/** INFO-6: a cell's value as a state. */
export function cellState(v: number | undefined): SunState {
  switch (v) {
    case CELL_SUN:
      return 'sun';
    case CELL_SHADE:
      return 'shade';
    case CELL_NIGHT:
      return 'night';
    default:
      return 'unknown';
  }
}

/** The index of the cell under the centre of the day's area, the crosshair at rest (VIEW-7). */
export function crosshairCell(day: Day): number {
  const g = day.grid;
  const p = project(day.area.centre, g.zoom);
  const col = Math.min(g.cols - 1, Math.max(0, Math.floor(p.x / g.cellPt) - g.c0));
  const row = Math.min(g.rows - 1, Math.max(0, Math.floor(p.y / g.cellPt) - g.r0));
  return row * g.cols + col;
}

// --- the engine ----------------------------------------------------------------------------------------------

interface Job {
  readonly day: Day;
  readonly step: Instant;
  readonly controller: AbortController;
  /** The selected time's step, computed before the others. */
  selected: boolean;
  /** The renewal at whose time it was taken up. */
  readonly epoch: number;
  readonly elapsed: () => number;
  readonly counts: TileCounts;
}

/** What the engine follows. */
interface Inputs {
  readonly on: boolean;
  readonly zoom: number;
  readonly resting: { readonly centre: { lat: number; lon: number }; readonly zoom: number } | null;
  readonly size: { readonly widthPt: number; readonly heightPt: number };
  readonly date: LocalDate;
  readonly time: Instant;
  readonly zone: string;
  readonly zoneRules: AppContext['selection']['zone']['value'];
  readonly res: Resolution;
  readonly online: boolean;
}

export function createOverlayEngine(ctx: AppContext, opts: { run?: GridRunner; kept?: KeptDays } = {}): OverlayEngine {
  const { camera, selection, settings, connectivity, stats } = ctx;
  const clock = ctx.platform.clock;
  const run = opts.run ?? workerRunner(ctx);
  const kept = opts.kept ?? new KeptDays();
  const pool = poolSize(ctx.platform.workers.cores);

  const on = signal(false);
  const image = signal<OverlayImage | null>(null);
  const notice = signal<OverlayNotice>(null);
  const dayProgress = signal<{ done: number; total: number } | null>(null);
  const crosshairStates = signal<CrosshairStates | null>(null);

  /** The day of the resting area, while the overlay is on at zoom 11 or more. */
  let current: Day | null = null;
  /** The area of the last day worked on, to tell when the need changes (NETW-8). */
  let lastArea: string | null = null;
  let selected: Instant | null = null;
  const running = new Map<Instant, Job>();
  /** Renewals of failed tiles: the network's return, a rest at another area. */
  let renewals = 0;
  /** What `image` shows, so that it is replaced only when it changes. */
  let shown: { day: Day; step: Instant; packed: PackedCells } | null = null;
  let statesOf: { day: Day; version: number } | null = null;
  /** Real time of the day's running computations. */
  let activeSince: (() => number) | null = null;
  let inputs: Inputs | null = null;

  const abortJob = (job: Job): void => {
    if (running.get(job.step) === job) running.delete(job.step);
    job.controller.abort(new Error('the overlay step is no longer needed'));
    idleCheck(job.day);
  };

  /** Everything that runs stops; the overlay's waiting elevation requests are dropped (VIEW-8, OVL-7). */
  const stopAll = (): void => {
    if (running.size === 0) return;
    for (const job of [...running.values()]) abortJob(job);
    ctx.elevation.cancel('overlay');
  };

  /** The day's work time while computations run (CFG-4 `Whole day`). */
  const idleCheck = (day: Day): void => {
    if (running.size === 0 && activeSince !== null) {
      day.workMs += activeSince();
      activeSince = null;
    }
  };

  const setLines = (day: Day): void => {
    const done = day.steps.filter((t) => day.cells.has(t)).length;
    stats.setLine('day-state', 'Steps ready', `${done} of ${day.steps.length}`);
    stats.setLine('day-state', 'Cell and step', `${day.res.cellPt} pt, ${day.res.stepMin} min`);
    stats.setLine(
      'day-state',
      'Area and zoom',
      `${Math.round(day.area.widthPt)} × ${Math.round(day.area.heightPt)} pt, zoom ${Math.round(day.area.zoom * 100) / 100}`,
    );
    const all = day.reused + day.computed;
    stats.setLine('day-state', 'Reused cells', `${all === 0 ? 0 : Math.floor((100 * day.reused) / all)} %`);
    stats.setLine('day-state', 'Kept days', String(kept.size));
  };

  /** Shows the shown day's state: its selected step, the notice, the progress, the crosshair's states. */
  const show = (): void => {
    const day = current;
    const t = selected;
    if (day === null || t === null) return;
    const packed = day.cells.get(t);
    const done = day.steps.reduce((n, s) => (day.cells.has(s) ? n + 1 : n), 0);
    batch(() => {
      if (packed !== undefined) {
        if (shown === null || shown.day !== day || shown.step !== t || shown.packed !== packed) {
          shown = { day, step: t, packed };
          image.value = { grid: day.grid, step: t, cells: unpack(packed, day.grid.cols * day.grid.rows) };
        }
        notice.value = null;
      } else {
        notice.value = day.failed.has(t) ? 'unavailable' : 'computing';
      }
      const progress = dayProgress.peek();
      if (progress === null || progress.done !== done || progress.total !== day.steps.length) {
        dayProgress.value = { done, total: day.steps.length };
      }
      if (statesOf === null || statesOf.day !== day || statesOf.version !== day.version) {
        statesOf = { day, version: day.version };
        const at = crosshairCell(day);
        const states = new Map<Instant, SunState>();
        for (const s of day.steps) {
          const p = day.cells.get(s);
          if (p !== undefined) states.set(s, cellState(typeof p === 'number' ? p : p[at]));
        }
        crosshairStates.value = { steps: day.steps, states };
      }
    });
    setLines(day);
  };

  const needs = (day: Day, t: Instant): boolean => (!day.cells.has(t) || day.redo.has(t)) && !day.failed.has(t);

  const finish = (job: Job, result: StepResult): void => {
    running.delete(job.step);
    const day = job.day;
    const unknown = keepStep(day, job.step, result.cells, job.epoch);
    day.reused += result.reused;
    day.computed += result.cells.length - result.reused;
    // Tiles that failed before a renewal since: computed again, while the day is shown and online.
    if (unknown && job.epoch < renewals && day === current && inputs?.online === true) day.redo.add(job.step);
    if (job.selected || job.step === selected) {
      stats.setLine('timings', 'Overlay', durationText(job.elapsed()));
      stats.countTiles('overlay', job.counts);
    }
    idleCheck(day);
    if (day.steps.every((s) => day.cells.has(s)) && running.size === 0) {
      stats.setLine('timings', 'Whole day', durationText(day.workMs));
    }
    kept.prune();
    if (day !== current) return;
    show();
    schedule();
  };

  const start = (day: Day, t: Instant, isSelected: boolean): void => {
    const controller = new AbortController();
    const job: Job = {
      day,
      step: t,
      controller,
      selected: isSelected,
      epoch: renewals,
      elapsed: clock.stopwatch(),
      counts: { network: 0, storage: 0, memory: 0, unavailable: 0 },
    };
    if (running.size === 0) activeSince = clock.stopwatch();
    running.set(t, job);
    const end = stats.begin('Sun & shade', {
      day: { area: day.area, date: day.date, cellPt: day.res.cellPt, stepMin: day.res.stepMin },
      step: t,
    });
    const onReport = (r: JobReport): void => {
      job.counts.network += r.counts.network;
      job.counts.storage += r.counts.storage;
      job.counts.memory += r.counts.memory;
      job.counts.unavailable += r.counts.unavailable;
    };
    computeStep(run, day, t, kept.sources(day, t), {
      signal: controller.signal,
      priority: isSelected ? SELECTED_PRIORITY : BACKGROUND_PRIORITY,
      onReport,
    }).then(
      (result) => {
        if (controller.signal.aborted || running.get(t) !== job) return;
        end();
        finish(job, result);
      },
      () => {
        if (controller.signal.aborted || running.get(t) !== job) return;
        // No worker or no decoder: not tried again before the next cause.
        running.delete(t);
        day.failed.add(t);
        idleCheck(day);
        if (day !== current) return;
        show();
        schedule();
      },
    );
  };

  /** Starts what the shown day needs: the selected step first; once it is shown, the others, nearer first. */
  const schedule = (): void => {
    const day = current;
    const sel = selected;
    if (day === null || sel === null) return;
    // A newer cause: the step that was selected and is not ready is no longer the selected time's.
    for (const job of [...running.values()]) if (job.selected && job.step !== sel) abortJob(job);
    const selJob = running.get(sel);
    if (selJob !== undefined) selJob.selected = true;
    else if (needs(day, sel)) {
      if (ctx.compute.freeWorkers?.() === 0) {
        // The selected time is not slowed by the day's other steps (OVL-7): where every worker is taken (by
        // the day's steps, or beside them by the crosshair's horizon waiting for its tiles), they all give way.
        for (const job of [...running.values()]) abortJob(job);
      } else if (running.size >= pool) {
        // The selected time is not slowed by the day's other steps (OVL-7): the farthest gives way.
        let farthest: Job | null = null;
        for (const job of running.values()) {
          if (farthest === null || Math.abs(job.step - sel) > Math.abs(farthest.step - sel)) farthest = job;
        }
        if (farthest !== null) abortJob(farthest);
      }
      start(day, sel, true);
      return;
    }
    // OVL-7: the others only once the selected time is shown.
    if (running.has(sel) || !day.cells.has(sel)) return;
    if (running.size >= pool) return;
    for (const t of nearerFirst(day.steps, sel)) {
      if (running.size >= pool) break;
      if (!running.has(t) && needs(day, t)) start(day, t, false);
    }
  };

  /** The steps with unknown cells taken up before the last renewal are computed again. */
  const markRedo = (day: Day): void => {
    for (const t of day.unknown) if ((day.epochs.get(t) ?? -1) < renewals) day.redo.add(t);
  };

  const clear = (why: OverlayNotice): void => {
    stopAll();
    current = null;
    selected = null;
    shown = null;
    statesOf = null;
    batch(() => {
      image.value = null;
      notice.value = why;
      dayProgress.value = null;
      crosshairStates.value = null;
    });
  };

  const apply = (i: Inputs): void => {
    inputs = i;
    if (!i.on) {
      clear(null);
      return;
    }
    if (i.zoom < MIN_OVERLAY_ZOOM) {
      clear('zoom-in');
      return;
    }
    if (i.resting === null || !(i.size.widthPt > 0 && i.size.heightPt > 0)) {
      // VIEW-8: nothing is requested while the camera moves; the overlay shown last moves with the map.
      stopAll();
      notice.value = 'computing';
      return;
    }
    const area: ViewArea = {
      centre: { lat: i.resting.centre.lat, lon: i.resting.centre.lon },
      zoom: i.resting.zoom,
      widthPt: i.size.widthPt,
      heightPt: i.size.heightPt,
    };
    const key = dayKey(area, i.date, i.zone, i.res);
    if (current === null || current.key !== key) {
      stopAll();
      const ak = areaKey(area);
      if (lastArea !== null && lastArea !== ak) {
        // NETW-8: the need changed; tiles that failed may be asked for again.
        ctx.compute.renew();
        renewals++;
      }
      lastArea = ak;
      let day = kept.get(key);
      const again = day !== undefined;
      if (day === undefined) day = newDay(area, i.date, i.zone, daySteps(i.date, i.zoneRules, i.res.stepMin), i.res);
      for (const t of day.failed) day.failed.delete(t);
      kept.use(day);
      current = day;
      if (again && i.online) markRedo(day);
    }
    const steps = current.steps;
    const k = nearestStep(i.time, steps, i.res.stepMin);
    selected = k < 0 ? null : (steps[k] as Instant);
    show();
    schedule();
  };

  // The network's return (NETW-8, OVL-6): after the store and the workers have forgotten their failures.
  let returned = connectivity.returned.peek();
  connectivity.returned.subscribe((n) => {
    if (n === returned) return;
    returned = n;
    void Promise.resolve().then(() => {
      renewals++;
      const day = current;
      if (day === null) return;
      for (const t of day.failed) day.failed.delete(t);
      if (inputs?.online === true) markRedo(day);
      show();
      schedule();
    });
  });

  let pending: Inputs | null = null;
  effect(() => {
    const s = settings.values.value;
    const size = camera.viewSize.value;
    const zone = selection.zone.value;
    const next: Inputs = {
      on: on.value,
      zoom: camera.camera.value.zoom,
      resting: camera.resting.value,
      size,
      date: selection.date.value,
      time: selection.time.value,
      zone: zone.id,
      zoneRules: zone,
      res: resolutionOf(s),
      online: connectivity.online.value,
    };
    // Changes that come together (the two values of `Custom resolution`, CFG-1, or a date and a time) are
    // applied once, at the end of the current task's work, so that no step starts for a state in between.
    const queued = pending !== null;
    pending = next;
    if (queued) return;
    void Promise.resolve().then(() => {
      const latest = pending;
      pending = null;
      if (latest !== null) untracked(() => apply(latest));
    });
  });

  return {
    on,
    setOn(value: boolean): void {
      on.value = value;
    },
    image,
    notice,
    dayProgress,
    crosshairStates,
  };
}
