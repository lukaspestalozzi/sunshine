import { type CellArea, cellsOf, covers, isSameGrid, type MapView, sharedCells } from '../core/cells';
import type { Position } from '../core/map';
import { holdsAt, overlaySun, type TimedSun } from '../core/overlay';
import type { Interval } from '../core/sun';
import { stepCount } from '../core/time';
import type { Cells } from '../work/overlay-worker';
import type { Resolution } from './resolution';

/** The overlay of one day in one area, as far as it is computed (OVL-7). Its steps count from the start of the day. */
export class OverlayDay {
  readonly area: CellArea;
  readonly day: Interval;
  readonly stepMs: number;
  /** The sun of every step stands as this position sees it. */
  readonly origin: Position;
  /** Null at night (SKY-4). */
  readonly suns: readonly (TimedSun | null)[];
  /** How long the work took so far. */
  workMs = 0;
  private readonly states = new Map<number, Uint8Array<ArrayBuffer>>();
  /** The steps with unknown cells, and those of them that are to be computed again (OVL-8). */
  private readonly unknown = new Set<number>();
  private readonly outdated = new Set<number>();
  private reused = 0;

  constructor(area: CellArea, day: Interval, stepMs: number, origin: Position) {
    this.area = area;
    this.day = day;
    this.stepMs = stepMs;
    this.origin = origin;
    this.suns = Array.from({ length: stepCount(day, stepMs) }, (_, step) => overlaySun(day.start + step * stepMs, origin));
  }

  isOf(day: Interval, { cellPt, stepMs }: Resolution): boolean {
    return this.day.start === day.start && this.day.end === day.end && this.stepMs === stepMs && this.area.cellPt === cellPt;
  }

  stepAt(instant: number): number {
    return Math.min(this.suns.length - 1, Math.round((instant - this.day.start) / this.stepMs));
  }

  /** What a step shows, and null while it isn't computed. */
  at(step: number): Uint8Array<ArrayBuffer> | 'night' | null {
    return this.suns[step] ? (this.states.get(step) ?? null) : 'night';
  }

  keep(step: number, states: Uint8Array<ArrayBuffer>, unknown: number, reused: number): void {
    if (!this.states.has(step)) this.reused += reused;
    this.states.set(step, states);
    this.outdated.delete(step);
    if (unknown > 0) this.unknown.add(step);
    else this.unknown.delete(step);
  }

  /** The tiles that were missing can be there now. What is shown stays until it is computed again. */
  outdate(): void {
    for (const step of this.unknown) this.outdated.add(step);
  }

  isToDo(step: number): boolean {
    return this.at(step) === null || this.outdated.has(step);
  }

  /** The step to compute next: the one nearest to another, the later one of two (OVL-7). */
  nextFrom(step: number): number | null {
    for (let far = 0; far < this.suns.length; far++) {
      for (const next of [step + far, step - far]) if (next >= 0 && next < this.suns.length && this.isToDo(next)) return next;
    }
    return null;
  }

  /** How many steps are ready, of those with the sun up. */
  get count(): { readonly ready: number; readonly steps: number } {
    return { ready: this.states.size, steps: this.suns.filter(Boolean).length };
  }

  get isReady(): boolean {
    return this.count.ready === this.count.steps;
  }

  /** The share of its cells that came from another area. */
  get reusedShare(): number {
    return this.reused / Math.max(1, this.states.size * this.area.columns * this.area.rows);
  }

  get bytes(): number {
    return [...this.states.values()].reduce((sum, { byteLength }) => sum + byteLength, 0);
  }
}

/** AD-7 */
const KEPT_BYTES = 128 * 1024 * 1024;

/** The days that were computed since the start of the app (OVL-8). */
export class KeptDays {
  private readonly limit: number;
  /** The longest unused first. The last one is in use. */
  private days: OverlayDay[] = [];

  constructor(limit = KEPT_BYTES) {
    this.limit = limit;
  }

  get count(): number {
    return this.days.length;
  }

  /** The one that is or was in use. */
  get last(): OverlayDay | undefined {
    return this.days.at(-1);
  }

  get bytes(): number {
    return this.days.reduce((sum, { bytes }) => sum + bytes, 0);
  }

  /** The day of a view, which is in use from now on: one that is kept, or a new one. */
  use(view: MapView, day: Interval, resolution: Resolution): OverlayDay {
    const area = cellsOf(view, resolution.cellPt);
    const near = this.days
      .filter((kept) => kept.isOf(day, resolution) && isSameGrid(kept.area, area) && sharedCells(kept.area, area) > 0)
      .filter(({ suns, origin }) => holdsAt(suns, origin, view))
      .sort((a, b) => sharedCells(b.area, area) - sharedCells(a.area, area));
    // With the sun of a day beside it, a new day can take over its cells.
    const used =
      near.find((kept) => covers(kept.area, area)) ??
      new OverlayDay(area, day, resolution.stepMs, near[0]?.origin ?? { lat: view.lat, lon: view.lon });
    this.days = [...this.days.filter((kept) => kept !== used && kept.count.ready > 0), used];
    return used;
  }

  /** What is known already of a step's cells: from before, or from the day beside it that shares the most of them. */
  known(day: OverlayDay, step: number): Cells | null {
    let best: Cells | null = null;
    let most = 0;
    for (const kept of this.days) {
      // Only days that differ in nothing but the area have the same origin.
      const shared = kept.origin === day.origin ? sharedCells(kept.area, day.area) : 0;
      const states = kept.at(step);
      if (shared > most && states !== null && states !== 'night') [best, most] = [{ area: kept.area, states }, shared];
    }
    return best;
  }

  /** To call after a day has grown. The one in use always stays. */
  makeRoom(): void {
    let bytes = this.bytes;
    while (bytes > this.limit && this.days.length > 1) bytes -= (this.days.shift() as OverlayDay).bytes;
  }
}
