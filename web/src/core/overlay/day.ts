/**
 * A `Sun & shade` day (SHADE-12, SHADE-13): the cells of one computed area at every step of a
 * selected day, with the cell size and step of a shade resolution, as far as they are computed;
 * which step to compute next; and the computed days that the app keeps.
 *
 * A step's result is a list of layers (SHADE-14): cells reused from earlier days, each within its
 * own computed area, then the cells computed for this area, which leave out the cells lying wholly
 * inside a reused area. A layer keeps its own sun (SHADE-2) and data resolution.
 */
import { type GeoRect, type MapView, metresPerPt, visibleArea } from '../geo';
import { type DayWindow, type Instant, MINUTE_MS, dayWindow, daySteps, nearestStepIndex, parseIsoDate } from '../time';
import { sunFrame } from './frame';
import { layoutCells, type CellLayout } from './grid';

export interface DaySpec {
  /** The view whose visible area is the computed area (DOM-13). */
  readonly view: MapView;
  /** The selected date, ISO 8601, in `zone` (DOM-17). */
  readonly date: string;
  readonly zone: string;
  /** SHADE-15's cell size, pt, and step, min. */
  readonly cellPt: number;
  readonly stepMinutes: number;
}

/** One layer of a step: cells of one computed area, with the sun used for them. */
export interface StepLayer {
  readonly view: MapView;
  readonly cellPt: number;
  /** The sun's azimuth at the layer's area centre, which turned its cells (SHADE-2). */
  readonly sunAzimuthDeg: number;
  /** The cells' states, 2 bits each (./packed.ts); 0 for a cell another layer covers. */
  readonly packed: Uint8Array;
  readonly cellCount: number;
  /** Where this layer is shown: its own area, cut to the areas of the layers that reused it. */
  readonly clip: GeoRect;
}

export interface StepResult {
  readonly at: Instant;
  /** First layer that holds a pixel wins; the area's own cells come last. */
  readonly layers: readonly StepLayer[];
  /** Whether SHADE-5 decided every cell of the area's own computation. */
  readonly nightOnly: boolean;
  /** Whether some layer has an unknown cell (SHADE-11, SHADE-13, SHADE-14). */
  readonly unknown: boolean;
  /** The share of the area that reused layers cover (DEBUG-6 `Reused`). */
  readonly reusedShare: number;
}

/** DOM-13 and SHADE-13: a day's identity; equal only for the same area, date and resolution. */
export function dayKey(spec: DaySpec): string {
  const v = spec.view;
  return `${v.lat},${v.lon},${v.zoom},${v.widthPt}x${v.heightPt}|${spec.date}|${spec.zone}|${spec.cellPt}pt/${spec.stepMinutes}min`;
}

/** The cells of a layer, laid out as when they were computed. */
export function layerLayout(view: MapView, cellPt: number, sunAzimuthDeg: number): CellLayout {
  return layoutCells(
    sunFrame(view.lat, view.lon, sunAzimuthDeg),
    visibleArea(view),
    cellPt * metresPerPt(view.lat, view.zoom),
  );
}

/**
 * Whether some cell of packed states is unknown: a 2-bit state of 3 (both bits set), tested four
 * cells per byte; the bytes' unused cells are 0.
 */
export function hasUnknown(packed: Uint8Array, count: number): boolean {
  const bytes = Math.ceil(count / 4);
  for (let i = 0; i < bytes; i++) {
    const b = packed[i] as number;
    if ((b & (b >> 1) & 0x55) !== 0) return true;
  }
  return false;
}

export class OverlayDay {
  readonly key: string;
  readonly area: GeoRect;
  readonly window: DayWindow;
  readonly steps: readonly Instant[];
  private readonly results: (StepResult | undefined)[];
  private readyCount = 0;

  constructor(readonly spec: DaySpec) {
    const date = parseIsoDate(spec.date);
    if (date === undefined) throw new Error(`not a date: ${spec.date}`);
    this.key = dayKey(spec);
    this.area = visibleArea(spec.view);
    this.window = dayWindow(date, spec.zone);
    this.steps = daySteps(this.window, spec.stepMinutes);
    this.results = new Array<StepResult | undefined>(this.steps.length);
  }

  get stepCount(): number {
    return this.steps.length;
  }

  /** Steps ready to be shown (TIME-17, DEBUG-6). */
  get ready(): number {
    return this.readyCount;
  }

  /** TIME-17: the share of ready steps in percent, rounded down. */
  get progressPercent(): number {
    return Math.floor((100 * this.readyCount) / this.steps.length);
  }

  get complete(): boolean {
    return this.readyCount === this.steps.length;
  }

  /** The step a time rounds to (TIME-13). */
  stepOf(at: Instant): number {
    return nearestStepIndex(this.window, this.spec.stepMinutes, at);
  }

  result(k: number): StepResult | undefined {
    return this.results[k];
  }

  set(k: number, result: StepResult): void {
    if (this.results[k] === undefined) this.readyCount++;
    this.results[k] = result;
  }

  /**
   * SHADE-12's order: of the steps not ready and not excluded, the one nearest to the selected
   * time's step; of two equally near, the later.
   */
  next(selected: Instant, exclude: (k: number) => boolean = () => false): number | undefined {
    const n = this.steps.length;
    const at = this.stepOf(selected);
    const open = (k: number): boolean => k >= 0 && k < n && this.results[k] === undefined && !exclude(k);
    for (let d = 0; d < n; d++) {
      if (open(at + d)) return at + d;
      if (d > 0 && open(at - d)) return at - d;
    }
    return undefined;
  }

  /** Whether some ready step has an unknown cell. */
  get unknown(): boolean {
    return this.results.some((r) => r?.unknown === true);
  }

  /** SHADE-13: forgets the steps with unknown cells, to compute them anew. */
  forgetUnknown(): void {
    this.results.forEach((r, k) => {
      if (r?.unknown === true) {
        this.results[k] = undefined;
        this.readyCount--;
      }
    });
  }

  /** The memory of its own cells (reused layers belong to their days). */
  get bytes(): number {
    let bytes = 0;
    for (const r of this.results) {
      const own = r?.layers[r.layers.length - 1];
      if (own !== undefined) bytes += own.packed.byteLength + 200;
    }
    return bytes;
  }

  /** The share of the day's area that reused layers cover, over its ready steps (DEBUG-6). */
  get reusedShare(): number {
    let sum = 0;
    let count = 0;
    for (const r of this.results) {
      if (r === undefined) continue;
      sum += r.reusedShare;
      count++;
    }
    return count === 0 ? 0 : sum / count;
  }
}

/** The step of a day's step index: start instant and end (exclusive). */
export function stepSpan(day: OverlayDay, k: number): [Instant, Instant] {
  const start = day.steps[k] as Instant;
  return [start, Math.min(start + day.spec.stepMinutes * MINUTE_MS, day.window.end)];
}

/**
 * SHADE-13's kept days: the most recently used first. At least `minDays` are kept whatever their
 * size (PERF-11); beyond that, days are dropped, least recently used first, while the memory of
 * all exceeds `budgetBytes`. The day being shown is never dropped.
 */
export class KeptDays {
  private readonly days = new Map<string, OverlayDay>();

  constructor(
    private readonly minDays = 4,
    private readonly budgetBytes = 64 * 1024 * 1024,
  ) {}

  get(key: string): OverlayDay | undefined {
    const day = this.days.get(key);
    if (day !== undefined) {
      this.days.delete(key);
      this.days.set(key, day);
    }
    return day;
  }

  /** Keeps a day as the most recently used. */
  keep(day: OverlayDay): void {
    this.days.delete(day.key);
    this.days.set(day.key, day);
  }

  /** Most recently used first. */
  list(): OverlayDay[] {
    return [...this.days.values()].reverse();
  }

  get count(): number {
    return this.days.size;
  }

  get bytes(): number {
    let bytes = 0;
    for (const d of this.days.values()) bytes += d.bytes;
    return bytes;
  }

  /** Drops days beyond the minimum while over the budget; never `shownKey`. */
  trim(shownKey: string | undefined): void {
    let bytes = this.bytes;
    for (const day of [...this.days.values()]) {
      if (this.days.size <= this.minDays || bytes <= this.budgetBytes) return;
      if (day.key === shownKey) continue;
      bytes -= day.bytes;
      this.days.delete(day.key);
    }
  }
}

/**
 * SHADE-14: the kept days whose cells a new day may show, most recently used first: the same date,
 * zone and resolution, an area that overlaps the new one, computed at the same or a higher map
 * zoom (finer data), and not the new day itself.
 */
export function reusableDays(kept: readonly OverlayDay[], spec: DaySpec): OverlayDay[] {
  const key = dayKey(spec);
  const area = visibleArea(spec.view);
  return kept.filter(
    (d) =>
      d.key !== key &&
      d.spec.date === spec.date &&
      d.spec.zone === spec.zone &&
      d.spec.cellPt === spec.cellPt &&
      d.spec.stepMinutes === spec.stepMinutes &&
      d.spec.view.zoom >= spec.view.zoom &&
      intersect(d.area, area) !== undefined,
  );
}

/**
 * The layers that step k of a new day takes from earlier days: each reusable day's ready step,
 * cut to its area and to the new one; not one with unknown cells while the network is available
 * (SHADE-14). Earlier days' layers come first; a pixel takes the first that holds it.
 */
export function reusedLayers(days: readonly OverlayDay[], k: number, area: GeoRect, online: boolean): StepLayer[] {
  const layers: StepLayer[] = [];
  for (const day of days) {
    const r = day.result(k);
    if (r === undefined || (online && r.unknown)) continue;
    for (const layer of r.layers) {
      const clip = intersect(intersect(layer.clip, day.area), area);
      if (clip !== undefined) layers.push({ ...layer, clip });
    }
  }
  return layers;
}

/** The intersection of two areas; longitudes compared as given (both from nearby centres). */
export function intersect(a: GeoRect | undefined, b: GeoRect): GeoRect | undefined {
  if (a === undefined) return undefined;
  const south = Math.max(a.south, b.south);
  const north = Math.min(a.north, b.north);
  const west = Math.max(a.west, b.west);
  const east = Math.min(a.east, b.east);
  return south < north && west < east ? { south, north, west, east } : undefined;
}

/**
 * The share of an area that rectangles cover, measured on a grid of the area (DEBUG-6's `Reused`
 * needs whole percent).
 */
export function coveredShare(area: GeoRect, rects: readonly GeoRect[]): number {
  if (rects.length === 0) return 0;
  // The steps of a day mostly reuse the same areas: measure each set once.
  const key = [area, ...rects].map((r) => `${r.south},${r.north},${r.west},${r.east}`).join(';');
  const known = shares.get(key);
  if (known !== undefined) return known;
  const share = measureShare(area, rects);
  if (shares.size >= 64) shares.clear();
  shares.set(key, share);
  return share;
}

const shares = new Map<string, number>();

function measureShare(area: GeoRect, rects: readonly GeoRect[]): number {
  const n = 200;
  let inside = 0;
  for (let i = 0; i < n; i++) {
    const lat = area.south + ((i + 0.5) / n) * (area.north - area.south);
    for (let j = 0; j < n; j++) {
      const lon = area.west + ((j + 0.5) / n) * (area.east - area.west);
      if (rects.some((r) => lat >= r.south && lat <= r.north && lon >= r.west && lon <= r.east)) inside++;
    }
  }
  return inside / (n * n);
}
