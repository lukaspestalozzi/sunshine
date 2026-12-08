// The `Sun & shade` day scheduler (SHADE-11 to SHADE-14, TIME-15 to TIME-17, DEBUG-4 to DEBUG-6):
// which step to compute next, on how many workers, which overlay to show meanwhile, and the kept
// days. No DOM: the controller (ui/overlay/) feeds it the map screen's events and draws what it
// shows.
//
// - The selected time's step is computed first, on every worker (SHADE-12 CPU), and replaces a
//   background step that is running (that step is computed again later).
// - Then the rest of the day, nearest to the selected time first, the later first on ties, on at
//   most half of the logical processors and at least one, one step per worker. A step decided by
//   SHADE-5's night rule alone is shared by every night step of the day (ready at once).
// - A day stops when the overlay is switched off, another date or resolution is selected, or the
//   camera rests on another area; it keeps its computed steps (SHADE-13) in the DayCache.
// - While the camera moves, no step starts (DOM-12); running ones finish.
// - Meanwhile (SHADE-11): after a camera move or a change of the resolution, or a reconnect, the
//   previous overlay; after a change of the time, the most recently used kept day of the same date
//   and resolution that overlaps the visible area and has that time, else the previous overlay.

import { roundToStep, steps as dayStepsOf, dayContaining } from '../../core/time';
import { isNightSun, sunOfArea } from '../../core/overlay-sweep';
import { viewMerc, type OverlayView } from '../../core/overlay-grid';
import type { HorizonProfile } from '../../core/horizon';
import type { TileRead } from '../tile-service';
import { Day, DayCache, dayKey, stepCodeAt, type StepData } from './days';
import type { OverlayPool, StepResult } from './overlay-pool';
import { planReuse, reusableDay, type ReusePlan } from './reuse';

export interface Resolution {
  cell: number;
  step: number;
}

export type ShownSource = 'own day' | 'earlier day' | 'previous overlay';

export interface ShownOverlay {
  data: StepData;
  /** The area the step was computed for: the image's area. */
  view: OverlayView;
  time: number;
  cell: number;
  step: number;
  source: ShownSource;
}

export interface SchedulerHost {
  readonly zone: string;
  online(): boolean;
  /** The tests' replacement of every horizon (SEAMS.md 4), read at each computation. */
  horizon(): HorizonProfile | null;
  cores(): number;
  /** Main-thread clock for the day's duration (DEBUG-4). */
  now(): number;
  recordReads(reads: TileRead[]): void;
  /** Draw this overlay (or none). `fresh`: the selected time's grid was just computed (its timing). */
  show(shown: ShownOverlay | null, fresh: StepResult | null): void;
  /** What the map screen shows changed (notice, strip, progress, debug). */
  changed(): void;
  /** A day was computed to its end (DEBUG-4 `Day`). */
  dayComplete(day: Day, ms: number): void;
}

const sameView = (a: OverlayView | null, b: OverlayView | null) =>
  !!a && !!b && a.lat === b.lat && a.lon === b.lon && a.zoom === b.zoom && a.width === b.width && a.height === b.height;

function overlaps(a: OverlayView, b: OverlayView): boolean {
  const m = viewMerc(a);
  const n = viewMerc(b);
  return m.x0 < n.x1 && n.x0 < m.x1 && m.y0 < n.y1 && n.y0 < m.y1;
}

interface Job {
  day: Day;
  gen: number;
  index: number;
  ctrl: AbortController;
  worker: number;
  /** Settles when the workers have answered: computed, or stopped after an abort. */
  ended: Promise<void>;
}

/** Kept days' budget: about 20 `Normal` days at map zoom 12 (C.3). */
export const CACHE_BYTES = 160 * 1024 * 1024;

export class OverlayScheduler {
  readonly cache = new DayCache(CACHE_BYTES);
  active = false;
  moving = false;
  view: OverlayView | null = null;
  res: Resolution = { cell: 2, step: 5 };
  time = 0;
  day: Day | null = null;
  shown: ShownOverlay | null = null;
  private sel: Job | null = null;
  private readonly bg = new Map<number, Job>();
  private readonly gens = new WeakMap<Day, number>();
  /** Computations of a selected time outside the day (the timings) running now: no background step starts. */
  private room = 0;

  constructor(
    private readonly pool: OverlayPool,
    private readonly host: SchedulerHost,
  ) {}

  /** Background workers: at most half of the logical processors, at least one (SHADE-12, WEB-8). */
  get backgroundSlots(): number {
    return Math.max(1, Math.min(this.pool.size, Math.floor(this.host.cores() / 2)));
  }

  private gen(day: Day): number {
    return this.gens.get(day) ?? 0;
  }

  // ---- events ----------------------------------------------------------------------------------

  setActive(active: boolean): void {
    if (active === this.active) return;
    this.active = active;
    if (!active) {
      this.stopAll();
      this.day = null;
      this.setShown(null, null);
    } else this.refresh('activate');
    this.host.changed();
  }

  setMoving(moving: boolean): void {
    this.moving = moving;
    if (moving) this.host.changed();
  }

  /** The camera rests on `view`; null below map zoom 11 (SHADE-7). */
  setArea(view: OverlayView | null): void {
    this.moving = false;
    if (!view) {
      this.view = null;
      this.stopAll();
      this.day = null;
      this.setShown(null, null);
      this.host.changed();
      return;
    }
    if (sameView(view, this.view) && this.day) {
      this.pump();
      this.host.changed();
      return;
    }
    this.view = view;
    this.refresh('move');
  }

  setTime(t: number): void {
    if (t === this.time && this.day) return;
    this.time = t;
    this.refresh('time');
  }

  setResolution(res: Resolution): void {
    if (res.cell === this.res.cell && res.step === this.res.step) return;
    this.res = res;
    this.refresh('resolution');
  }

  /** The network returned (SHADE-11, SHADE-13): a shown day with unknown cells is computed anew. */
  networkReturned(): void {
    const day = this.day;
    if (!this.active || !day) return;
    if (!(this.shown?.data.hasUnknown || day.hasUnknown())) return;
    this.stopAll();
    this.resetDay(day);
    this.refresh('reconnect');
  }

  // ---- what is shown and computed ------------------------------------------------------------

  private resetDay(day: Day): void {
    day.reset();
    this.gens.set(day, this.gen(day) + 1);
  }

  private stopAll(): void {
    this.sel?.ctrl.abort();
    this.sel = null;
    for (const j of this.bg.values()) j.ctrl.abort();
    this.bg.clear();
  }

  private selectedIndex(day: Day): number {
    let i = day.indexOf(this.time);
    if (i < 0) i = day.indexOf(roundToStep(this.time, day.day, day.step));
    return i;
  }

  private refresh(reason: 'activate' | 'move' | 'time' | 'resolution' | 'reconnect'): void {
    if (!this.active || !this.view) {
      this.host.changed();
      return;
    }
    const cal = dayContaining(this.time, this.host.zone);
    const key = dayKey(this.view, cal.start, this.res.cell, this.res.step);
    let day = this.cache.get(key);
    if (day && day !== this.day && this.host.online() && day.hasUnknown()) this.resetDay(day); // SHADE-13
    if (!day) {
      day = new Day(this.view, cal, this.res.cell, this.res.step, dayStepsOf(cal, this.res.step));
      this.setUpReuse(day);
      this.cache.add(day);
    }
    if (day !== this.day) {
      this.stopAll();
      this.day = day;
    }
    this.cache.touch(day);
    const i = this.selectedIndex(day);
    const own = i >= 0 ? day.steps[i] : null;
    if (own) this.showOwn(day, i, null);
    else if (reason === 'time' || reason === 'activate') {
      const earlier = this.earlierDay(day);
      if (earlier) {
        const j = earlier.indexOf(day.times[i]);
        this.setShown({ data: earlier.steps[j]!, view: earlier.view, time: day.times[i], cell: earlier.cell, step: earlier.step, source: 'earlier day' }, null);
      } else if (this.shown) this.setShown({ ...this.shown, source: 'previous overlay' }, null, false);
    } else if (this.shown) this.setShown({ ...this.shown, source: 'previous overlay' }, null, false);
    this.cache.trim(day);
    this.pump();
    this.host.changed();
  }

  /** SHADE-11: the most recently used kept day of the same date and resolution that overlaps and has the time. */
  private earlierDay(day: Day): Day | null {
    const i = this.selectedIndex(day);
    if (i < 0) return null;
    const t = day.times[i];
    let best: Day | null = null;
    for (const d of this.cache.all()) {
      if (d === day || d.day.start !== day.day.start || d.cell !== day.cell || d.step !== day.step) continue;
      if (!overlaps(d.view, day.view)) continue;
      const j = d.indexOf(t);
      if (j < 0 || !d.steps[j]) continue;
      if (!best || d.lastUsed > best.lastUsed) best = d;
    }
    return best;
  }

  private setShown(s: ShownOverlay | null, fresh: StepResult | null, redraw = true): void {
    this.shown = s;
    if (redraw) this.host.show(s, fresh);
  }

  private showOwn(day: Day, i: number, fresh: StepResult | null): void {
    const data = day.steps[i]!;
    const s = this.shown;
    if (s && s.data === data && s.source === 'own day' && s.time === day.times[i] && !fresh) return;
    this.setShown({ data, view: day.view, time: day.times[i], cell: day.cell, step: day.step, source: 'own day' }, fresh);
  }

  /** Starts what should run now. */
  private pump(): void {
    const day = this.day;
    if (!this.active || !this.view || !day || this.moving) return;
    const i = this.selectedIndex(day);
    if (i < 0) return;
    if (day.startedAt === null) day.startedAt = this.host.now();
    if (!day.steps[i]) {
      if (this.shareNight(day, i)) {
        this.showOwn(day, i, null);
      } else {
        if (this.sel && this.sel.day === day && this.sel.index === i && this.sel.gen === this.gen(day)) return;
        this.sel?.ctrl.abort();
        // The selected time first, on every worker: background steps make room (SHADE-12).
        for (const j of this.bg.values()) j.ctrl.abort();
        this.bg.clear();
        this.sel = this.start(day, i, Array.from({ length: this.pool.size }, (_, k) => k), 'sel');
        return;
      }
    }
    // The rest of the day in the background.
    if (this.room) return;
    const slots = this.backgroundSlots;
    while (this.bg.size < slots) {
      const next = this.nextStep(day, i);
      if (next < 0) break;
      if (this.shareNight(day, next)) continue;
      const used = new Set([...this.bg.values()].map((j) => j.worker));
      let w = 0;
      while (used.has(w)) w++;
      this.bg.set(next, this.start(day, next, [w], 'bg'));
    }
    this.checkComplete(day);
  }

  /** SHADE-12: a night step needs no terrain computation once the day has one. */
  private shareNight(day: Day, i: number): boolean {
    if (!day.nightStep) return false;
    const sun = sunOfArea(day.view.lat, day.view.lon, day.times[i]);
    if (!isNightSun(sun)) return false;
    day.store(i, day.nightStep);
    return true;
  }

  /** Nearest to the selected step first; of two equally near, the later (SHADE-12). */
  private nextStep(day: Day, sel: number): number {
    const n = day.times.length;
    for (let d = 1; d < n; d++) {
      const later = sel + d;
      if (later < n && !day.steps[later] && !this.bg.has(later)) return later;
      const earlier = sel - d;
      if (earlier >= 0 && !day.steps[earlier] && !this.bg.has(earlier)) return earlier;
    }
    return -1;
  }

  private start(day: Day, i: number, workers: number[], tag: 'sel' | 'bg'): Job {
    const ctrl = new AbortController();
    const job = { day, gen: this.gen(day), index: i, ctrl, worker: workers[0] } as Job;
    const t = day.times[i];
    job.ended = this.computeStep(day, t, workers, tag, ctrl.signal)
      .then((r) => this.done(job, r.data, r.fresh))
      .catch((e) => {
        if (!(e instanceof Error && e.name === 'AbortError')) console.error('Sun & shade step failed', e);
        this.finish(job);
      });
    return job;
  }

  /**
   * One step: whole, or the parts of the area that a reused earlier day does not cover (SHADE-14).
   * Public for the overlay's timings (PERF-8), which combine a step as a day after a pan does.
   */
  async computeStep(day: Day, t: number, workers: number[], tag: string, signal: AbortSignal): Promise<{ data: StepData; fresh: StepResult }> {
    const horizon = this.host.horizon();
    const reuse = day.reuse;
    const sun = sunOfArea(day.view.lat, day.view.lon, t);
    const earlier = reuse && !isNightSun(sun) ? reuse.stepOf(t) : null;
    if (!reuse || !earlier) {
      const r = await this.pool.computeStep(day.view, day.cell, sun, workers, horizon, signal, tag);
      this.host.recordReads(r.reads);
      return { data: this.stepData(day, [{ grid: r.grid, bounds: null }]), fresh: r };
    }
    const layers: StepData['layers'] = [...earlier];
    let fresh: StepResult | null = null;
    for (const part of reuse.parts) {
      const psun = sunOfArea(part.view.lat, part.view.lon, t);
      const r = await this.pool.computeStep(part.view, day.cell, psun, workers, horizon, signal, tag);
      this.host.recordReads(r.reads);
      layers.push({ grid: r.grid, bounds: part.bounds });
      fresh = fresh
        ? { ...r, reads: [...fresh.reads, ...r.reads], ms: fresh.ms + r.ms, samples: fresh.samples + r.samples }
        : r;
    }
    if (!fresh) {
      fresh = { grid: earlier[0].grid, reads: [], ms: 0, samples: 0, held: 0 };
    }
    return { data: this.stepData(day, layers), fresh };
  }

  private stepData(day: Day, layers: StepData['layers']): StepData {
    const night = layers.every((l) => l.grid.night);
    const hasUnknown = layers.some((l) => l.grid.hasUnknown);
    const data: StepData = { layers, night, hasUnknown, centreCode: -1 };
    const m = viewMerc(day.view);
    data.centreCode = stepCodeAt(data, day.view.lat, day.view.lon, (m.x0 + m.x1) / 2, (m.y0 + m.y1) / 2);
    return data;
  }

  /**
   * Runs `work`, a selected time's step computed outside the day (PERF-7's timing), as the day runs
   * its own selected step: the background steps make room (SHADE-12), stopped before it starts,
   * and start again after it.
   */
  async withRoom<T>(work: () => Promise<T>): Promise<T> {
    this.room++;
    const stopping = [...this.bg.values()];
    for (const j of stopping) j.ctrl.abort();
    this.bg.clear();
    try {
      // The workers stop a step at its next pause (SHADE-11), then answer.
      await Promise.all(stopping.map((j) => j.ended));
      return await work();
    } finally {
      if (--this.room === 0) {
        this.pump();
        this.host.changed();
      }
    }
  }

  private finish(job: Job): void {
    if (this.sel === job) this.sel = null;
    if (this.bg.get(job.index) === job) this.bg.delete(job.index);
  }

  private done(job: Job, data: StepData, fresh: StepResult): void {
    this.finish(job);
    const day = job.day;
    if (job.gen !== this.gen(day)) return; // the day was reset meanwhile
    day.store(job.index, data);
    day.workMs += fresh.ms;
    if (data.night && data.layers.length === 1 && !day.nightStep) day.nightStep = data;
    if (day === this.day && this.active) {
      const i = this.selectedIndex(day);
      if (i === job.index) this.showOwn(day, i, fresh);
    }
    this.cache.trim(this.day);
    this.pump();
    this.checkComplete(day);
    this.host.changed();
  }

  private checkComplete(day: Day): void {
    if (!day.complete || day.reported) return;
    day.reported = true;
    day.completedMs = day.startedAt === null ? 0 : this.host.now() - day.startedAt;
    day.reuse = null; // release the earlier day's grids once combined (C.3)
    this.host.dayComplete(day, day.completedMs);
  }

  /** SHADE-14: a kept day of the same date and resolution whose results the new area can reuse. */
  private setUpReuse(day: Day): void {
    const earlier = reusableDay(this.cache.all(), day, this.host.online());
    if (!earlier) return;
    const plan: ReusePlan | null = planReuse(earlier, day);
    if (!plan) return;
    day.reuse = plan;
    day.reusedPercent = plan.percent;
  }

  // ---- what the map screen asks ----------------------------------------------------------------

  /** The strip's states from the day (TIME-15): the cell under the crosshair, per step time. */
  stripCodes(stepTimes: number[]): (number | null)[] {
    const day = this.day;
    return stepTimes.map((t) => {
      if (!day) return null;
      const i = day.indexOf(t);
      const s = i >= 0 ? day.steps[i] : null;
      return s ? s.centreCode : null;
    });
  }

  /** TIME-17: the share of the day's steps computed, rounded down. */
  progress(): number {
    const day = this.day;
    if (!day) return 0;
    return Math.floor((day.computed * 100) / day.times.length);
  }

  /** The selected time's computation is running (not only waiting for a server). */
  computing(serverBusy = true): boolean {
    return this.sel !== null && this.pool.busy('sel', serverBusy);
  }

  /** The background part of the day is running or queued (SHADE-12). */
  backgroundDay(): boolean {
    const day = this.day;
    if (!this.active || !day || !this.view) return false;
    const i = this.selectedIndex(day);
    return i >= 0 && !!day.steps[i] && !day.complete;
  }
}

export { sameView };
