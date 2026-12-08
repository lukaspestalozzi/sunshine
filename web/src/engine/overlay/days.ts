// `Sun & shade` days (SHADE-12, SHADE-13): the steps of a visible area's selected day at the shade
// resolution, each a grid (or several, after a pan, SHADE-14), and the kept days, least recently
// used out beyond a memory budget, never the day being shown and never fewer than PERF-11's 4.
//
// API:
//   dayKey(view, dayStart, cell, step): string    — DOM-13's same visible area, date and resolution.
//   new Day(view, day, cell, step, times)
//   day.steps[i]: StepData | null; day.store(i, data); day.computed; day.complete
//   new DayCache(maxBytes); cache.get(key) / add(day) / touch(day) / trim(keep) / sizeBytes()

import { codeAtPosition, packedLength, type Grid, type OverlayView } from '../../core/overlay-grid';
import type { Day as CalendarDay } from '../../core/time';
import type { ReusePlan } from './reuse';

export interface MercRect {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** A step of a day: its grids, the first deciding inside its bounds (SHADE-14). */
export interface StepData {
  layers: { grid: Grid; bounds: MercRect | null }[];
  night: boolean;
  hasUnknown: boolean;
  /** The code of the cell under the area's centre, the rested crosshair (TIME-15); −1 if none. */
  centreCode: number;
}

export function dayKey(view: OverlayView, dayStart: number, cell: number, step: number): string {
  return `${view.lat},${view.lon},${view.zoom},${view.width}x${view.height}|${dayStart}|${cell}/${step}`;
}

/** The code at a position of a step's layers (the first layer that holds it). */
export function stepCodeAt(data: StepData, lat: number, lon: number, mx: number, my: number): number {
  for (const l of data.layers) {
    const b = l.bounds;
    if (b && (mx < b.x0 || mx > b.x1 || my < b.y0 || my > b.y1)) continue;
    const c = codeAtPosition(l.grid, lat, lon);
    if (c >= 0) return c;
  }
  return -1;
}

export class Day {
  readonly key: string;
  readonly steps: (StepData | null)[];
  computed = 0;
  nightSteps = 0;
  lastUsed = 0;
  /** When the computation of the day started and how long it took to complete (DEBUG-4). */
  startedAt: number | null = null;
  completedMs: number | null = null;
  /** The time the workers spent on the computed steps, summed (real time, ms; PERF-10). */
  workMs = 0;
  /** Reported complete (DEBUG-4 recorded once). */
  reported = false;
  /** The night step shared by every step that SHADE-5 decides (SHADE-12: ready at once). */
  nightStep: StepData | null = null;
  /** The share of the area taken from an earlier day (SHADE-14, DEBUG-6), percent. */
  reusedPercent = 0;
  /** The earlier day's grids this day combines with its own parts (SHADE-14), until it completes. */
  reuse: ReusePlan | null = null;
  private readonly index = new Map<number, number>();

  constructor(
    readonly view: OverlayView,
    readonly day: CalendarDay,
    readonly cell: number,
    readonly step: number,
    readonly times: number[],
  ) {
    this.key = dayKey(view, day.start, cell, step);
    this.steps = times.map(() => null);
    times.forEach((t, i) => this.index.set(t, i));
  }

  indexOf(t: number): number {
    return this.index.get(t) ?? -1;
  }

  get complete(): boolean {
    return this.computed === this.times.length;
  }

  store(i: number, data: StepData): void {
    if (!this.steps[i]) {
      this.computed++;
      if (data.night) this.nightSteps++;
    }
    this.steps[i] = data;
  }

  /** Forgets every step (a day with unknown cells computed anew, SHADE-13). */
  reset(): void {
    this.steps.fill(null);
    this.computed = 0;
    this.nightSteps = 0;
    this.nightStep = null;
    this.startedAt = null;
    this.completedMs = null;
    this.workMs = 0;
    this.reported = false;
    this.reusedPercent = 0;
    this.reuse = null;
  }

  hasUnknown(): boolean {
    return this.steps.some((s) => s?.hasUnknown);
  }

  /** The packed grids it holds, each counted once. */
  bytes(): number {
    const seen = new Set<Grid>();
    let n = 0;
    for (const s of this.steps) {
      if (!s) continue;
      for (const l of s.layers) {
        if (seen.has(l.grid)) continue;
        seen.add(l.grid);
        n += packedLength(l.grid.geometry.total) + l.grid.geometry.nLines * 20 + 200;
      }
    }
    return n;
  }
}

/** PERF-11: at least the 4 most recently used days stay recallable. */
export const MIN_KEPT_DAYS = 4;

export class DayCache {
  private readonly days = new Map<string, Day>();
  private clock = 0;

  constructor(readonly maxBytes: number) {}

  get(key: string): Day | undefined {
    return this.days.get(key);
  }

  add(day: Day): void {
    this.days.set(day.key, day);
    this.touch(day);
  }

  touch(day: Day): void {
    day.lastUsed = ++this.clock;
  }

  delete(day: Day): void {
    this.days.delete(day.key);
  }

  all(): Day[] {
    return [...this.days.values()];
  }

  get count(): number {
    return this.days.size;
  }

  sizeBytes(): number {
    let n = 0;
    for (const d of this.days.values()) n += d.bytes();
    return n;
  }

  /** Drops the least recently used days beyond the budget, keeping `keep` and the 4 most recent. */
  trim(keep: Day | null): void {
    let size = this.sizeBytes();
    if (size <= this.maxBytes) return;
    const order = this.all().sort((a, b) => a.lastUsed - b.lastUsed);
    const recent = new Set(order.slice(-MIN_KEPT_DAYS));
    for (const d of order) {
      if (size <= this.maxBytes) break;
      if (d === keep || recent.has(d)) continue;
      size -= d.bytes();
      this.days.delete(d.key);
    }
  }
}
