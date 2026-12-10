/**
 * The `Sun & shade` day manager (SHADE-7, SHADE-11 to SHADE-15): which day is computed, which of
 * its steps next and on which engine worker, what the map shows meanwhile, and the notices. It runs
 * on the main thread and knows neither the browser nor the workers: `DayManagerEnv` computes a step
 * (in the app on engine worker B, the selected time's ahead of the rest; architecture section 6) and
 * gives the sun position.
 *
 * - Off, or map zoom below 11: nothing is computed or shown (SHADE-7, SHADE-9).
 * - A camera move stops the jobs; the shown overlay stays and moves with the map. At rest, the day
 *   of the visible area, date and resolution is taken from the kept days or made anew, with the
 *   cells it may reuse from kept days (SHADE-13, SHADE-14).
 * - The selected time's step goes first, on its own lane; it stops a background step in its way
 *   (computed again later), and a newer selected time replaces it unless the background lane is
 *   already computing that step. Once it is shown, the background lane computes the rest: first the
 *   night steps, which need only the area's own tiles (SHADE-5, SHADE-12: "ready at once" also while
 *   daytime steps wait for terrain), then the others, nearest to the selected time first, the later
 *   of two equally near first. A change of the selected time within the day does not restart it.
 * - A shown overlay stays until its replacement is ready (SHADE-11). The notice `Computing sun and
 *   shade …` is shown exactly while the shown overlay is not the selected time's of the current
 *   resolution over the whole visible area.
 * - When the network returns, or a kept day is selected again while it is available, the steps with
 *   unknown cells are computed anew (SHADE-11, SHADE-13).
 */
import { type GeoRect, type MapView, visibleArea } from '../../core/geo';
import {
  KeptDays,
  OverlayDay,
  type DaySpec,
  type StepLayer,
  type StepResult,
  coveredShare,
  dayKey,
  hasUnknown,
  reusableDays,
  reusedLayers,
} from '../../core/overlay/day';
import { isOverlayNightStep } from '../../core/sun';
import type { SunDirection } from '../../core/sunshine/state';
import { type Instant, dayWindow, parseIsoDate, roundToStep } from '../../core/time';

/** The map zoom from which the overlay is computed and shown (SHADE-7). */
export const MIN_OVERLAY_ZOOM = 11;

export interface OverlayInputs {
  /** `Sun & shade` selected (SHADE-9). */
  readonly on: boolean;
  /** The current view; its visible area is the area while the camera rests (DOM-13). */
  readonly view: MapView;
  /** The camera is at rest (DOM-12). */
  readonly resting: boolean;
  /** The selected date (ISO 8601) and the device's zone (DOM-15, DOM-17). */
  readonly date: string;
  readonly zone: string;
  /** SHADE-15: cell size, pt, and step, min. */
  readonly cellPt: number;
  readonly stepMinutes: number;
  readonly selected: Instant;
  /** DOM-29. */
  readonly online: boolean;
}

/** One step of an area to compute: the cells not covered by reused layers. */
export interface StepJob {
  readonly view: MapView;
  readonly cellPt: number;
  readonly at: Instant;
  /** At the area's centre (SHADE-2). */
  readonly sun: SunDirection;
  readonly covered: readonly GeoRect[];
}

export interface StepOutcome {
  /** The area's own cells, 2 bits each; 0 where covered. */
  readonly packed: Uint8Array;
  readonly cellCount: number;
  readonly nightOnly: boolean;
  /** The job's own work, ms, without the waits for tiles (DEBUG-4 `Grid`). */
  readonly computeMs?: number;
}

export type Lane = 'selected' | 'background';

export interface ComputationRecord {
  readonly event: 'start' | 'end' | 'abandon';
  readonly id: number;
  readonly day: string;
  readonly step: Instant;
}

export interface DayManagerEnv {
  sun(at: Instant, lat: number, lon: number): SunDirection;
  /** Resolves with the outcome, or undefined when the job failed or `signal` aborted it. */
  compute(job: StepJob, lane: Lane, signal: AbortSignal): Promise<StepOutcome | undefined>;
  /** For the tests' records of computations (STEPS.md 3.3). */
  computation?(record: ComputationRecord): void;
  /** Real time, ms, for the durations of DEBUG-4 (not S: work is timed, not waited for). */
  now?(): number;
}

/** DEBUG-4 `Grid`: the last step computed for the selected time. */
export interface GridTiming {
  readonly result: StepResult;
  readonly computeMs: number;
}

/** DEBUG-4 `Day`: the last day computed to its end. */
export interface DayTiming {
  readonly steps: number;
  /** Its overlay night steps (SHADE-5). */
  readonly night: number;
  /** The time some step of it was being computed, ms. */
  readonly ms: number;
}

export interface ShownOverlay {
  /** The view of the area the step belongs to; it is drawn there, on its own terrain. */
  readonly view: MapView;
  readonly day: OverlayDay;
  readonly step: number;
  readonly result: StepResult;
}

export type OverlayNotice = 'zoom-in' | 'computing';

export interface OverlayState {
  /** The day of the visible area while it rests with the overlay on at zoom 11 or more. */
  readonly day: OverlayDay | undefined;
  readonly shown: ShownOverlay | undefined;
  readonly notice: OverlayNotice | undefined;
  readonly lastGrid: GridTiming | undefined;
  readonly lastDay: DayTiming | undefined;
}

interface Job {
  readonly day: OverlayDay;
  readonly step: number;
  readonly lane: Lane;
  readonly controller: AbortController;
  readonly id: number;
}

export class OverlayDayManager {
  private inputs: OverlayInputs | undefined;
  private current: OverlayDay | undefined;
  /** Per day, the kept days it may reuse cells from, fixed when it was made. */
  private readonly sources = new WeakMap<OverlayDay, OverlayDay[]>();
  /**
   * Per day, the steps whose job failed (not stopped): they are not started again until the day
   * is taken up anew or the network returns, so that a failing step cannot run in a loop.
   */
  private readonly failed = new WeakMap<OverlayDay, Set<number>>();
  private shown: ShownOverlay | undefined;
  private readonly jobs = new Map<Lane, Job>();
  private readonly listeners = new Set<() => void>();
  private nextId = 1;
  private wasOnline = true;
  /** Per day: the time its jobs ran, and since when one runs now. */
  private readonly busy = new WeakMap<OverlayDay, { ms: number; since: number | undefined }>();
  private lastGrid: GridTiming | undefined;
  private lastDay: DayTiming | undefined;

  constructor(
    private readonly env: DayManagerEnv,
    readonly kept: KeptDays = new KeptDays(),
  ) {}

  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  get state(): OverlayState {
    const inputs = this.inputs;
    return {
      day: this.current,
      shown: this.shown,
      notice: inputs === undefined ? undefined : this.noticeOf(inputs),
      lastGrid: this.lastGrid,
      lastDay: this.lastDay,
    };
  }

  /** Takes the app's current inputs; call it whenever one of them changes. */
  update(inputs: OverlayInputs): void {
    const reconnected = inputs.online && !this.wasOnline;
    this.wasOnline = inputs.online;
    this.inputs = inputs;
    if (!inputs.on || inputs.view.zoom < MIN_OVERLAY_ZOOM) {
      this.stopAll();
      this.current = undefined;
      this.shown = undefined;
      this.emit();
      return;
    }
    if (!inputs.resting) {
      // DOM-12, architecture section 6: a camera move stops the jobs; what is shown moves along,
      // and the day stays the strip's source until the camera rests (TIME-16).
      this.stopAll();
      this.emit();
      return;
    }
    const spec: DaySpec = {
      view: inputs.view,
      date: inputs.date,
      zone: inputs.zone,
      cellPt: inputs.cellPt,
      stepMinutes: inputs.stepMinutes,
    };
    const key = dayKey(spec);
    if (this.current?.key !== key) {
      this.stopAll();
      let day = this.kept.get(key);
      if (day === undefined) {
        day = new OverlayDay(spec);
        this.sources.set(day, reusableDays(this.kept.list(), spec));
      }
      this.current = day;
      this.failed.delete(day);
      this.kept.keep(day);
      this.kept.trim(key);
      if (inputs.online) this.forgetUnknown(day);
    } else if (reconnected) this.forgetUnknown(this.current);
    this.schedule();
    this.emit();
  }

  /** Stops every job; computed steps stay. */
  stop(): void {
    this.stopAll();
    this.emit();
  }

  private forgetUnknown(day: OverlayDay): void {
    this.failed.delete(day);
    if (!day.unknown) return;
    for (const lane of ['selected', 'background'] as const) {
      const job = this.jobs.get(lane);
      if (job !== undefined && job.day === day) this.abandon(lane);
    }
    day.forgetUnknown();
  }

  private schedule(): void {
    const inputs = this.inputs;
    const day = this.current;
    if (inputs === undefined || day === undefined) return;
    const selectedStep = day.stepOf(inputs.selected);
    const failed = this.failed.get(day);
    const ready = day.result(selectedStep);
    if (ready !== undefined) {
      this.shown = { view: day.spec.view, day, step: selectedStep, result: ready };
      const job = this.jobs.get('selected');
      if (job !== undefined) this.abandon('selected');
    } else {
      const running = this.jobs.get('selected');
      const inBackground = this.jobs.get('background');
      if (running !== undefined && (running.day !== day || running.step !== selectedStep)) this.abandon('selected');
      const busy = inBackground !== undefined && inBackground.day === day && inBackground.step === selectedStep;
      if (!this.jobs.has('selected') && !busy && failed?.has(selectedStep) !== true) {
        // The selected time's step goes first: a background step in the way is stopped and
        // computed again later (it may wait for terrain the selected step does not need).
        if (inBackground !== undefined) this.abandon('background');
        this.start(day, selectedStep, 'selected');
      }
    }
    // SHADE-12: the rest of the day once the selected time's overlay is shown.
    if (this.jobs.has('background') || day.result(selectedStep) === undefined) return;
    const exclude = (k: number) => this.jobs.get('selected')?.step === k || failed?.has(k) === true;
    const next = this.nextNight(day, exclude) ?? day.next(inputs.selected, exclude);
    if (next !== undefined) this.start(day, next, 'background');
  }

  /** The night step nearest the selected time that is still missing (SHADE-5, SHADE-12). */
  private nextNight(day: OverlayDay, exclude: (k: number) => boolean): number | undefined {
    const inputs = this.inputs as OverlayInputs;
    const { lat, lon } = day.spec.view;
    return day.next(inputs.selected, (k) => {
      if (exclude(k)) return true;
      return !isOverlayNightStep(this.env.sun(day.steps[k] as number, lat, lon).upperEdgeDeg);
    });
  }

  private start(day: OverlayDay, step: number, lane: Lane): void {
    const inputs = this.inputs as OverlayInputs;
    const { view } = day.spec;
    const at = day.steps[step] as number;
    const sun = this.env.sun(at, view.lat, view.lon);
    const area = day.area;
    const reused = reusedLayers(this.sources.get(day) ?? [], step, area, inputs.online);
    const job: Job = { day, step, lane, controller: new AbortController(), id: this.nextId++ };
    this.jobs.set(lane, job);
    this.busyStart(day);
    this.env.computation?.({ event: 'start', id: job.id, day: day.key, step: at });
    const covered = reused.map((l) => l.clip);
    void this.env
      .compute({ view, cellPt: day.spec.cellPt, at, sun, covered }, lane, job.controller.signal)
      .then((outcome) => {
        if (this.jobs.get(lane) !== job) return;
        this.jobs.delete(lane);
        this.busyEnd(day);
        if (outcome === undefined || job.controller.signal.aborted) {
          this.env.computation?.({ event: 'abandon', id: job.id, day: day.key, step: at });
          if (!job.controller.signal.aborted) {
            let steps = this.failed.get(day);
            if (steps === undefined) this.failed.set(day, (steps = new Set()));
            steps.add(step);
          }
        } else {
          this.env.computation?.({ event: 'end', id: job.id, day: day.key, step: at });
          const result = resultOf(day, step, sun, reused, outcome);
          day.set(step, result);
          if (lane === 'selected') this.lastGrid = { result, computeMs: outcome.computeMs ?? 0 };
          if (day.complete) this.dayDone(day);
          this.kept.trim(this.current?.key);
        }
        if (this.current === day) this.schedule();
        this.emit();
      });
  }

  private busyStart(day: OverlayDay): void {
    let b = this.busy.get(day);
    if (b === undefined) this.busy.set(day, (b = { ms: 0, since: undefined }));
    b.since ??= this.env.now?.() ?? 0;
  }

  private busyEnd(day: OverlayDay): void {
    const b = this.busy.get(day);
    if (b?.since === undefined) return;
    for (const job of this.jobs.values()) if (job.day === day) return;
    b.ms += (this.env.now?.() ?? 0) - b.since;
    b.since = undefined;
  }

  private dayDone(day: OverlayDay): void {
    const { lat, lon } = day.spec.view;
    const night = day.steps.filter((t) => isOverlayNightStep(this.env.sun(t, lat, lon).upperEdgeDeg)).length;
    this.lastDay = { steps: day.stepCount, night, ms: this.busy.get(day)?.ms ?? 0 };
  }

  private abandon(lane: Lane): void {
    const job = this.jobs.get(lane);
    if (job === undefined) return;
    this.jobs.delete(lane);
    this.busyEnd(job.day);
    job.controller.abort();
    this.env.computation?.({ event: 'abandon', id: job.id, day: job.day.key, step: job.day.steps[job.step] as number });
  }

  private stopAll(): void {
    this.abandon('selected');
    this.abandon('background');
  }

  private noticeOf(inputs: OverlayInputs): OverlayNotice | undefined {
    if (!inputs.on) return undefined;
    if (inputs.view.zoom < MIN_OVERLAY_ZOOM) return 'zoom-in';
    const shown = this.shown;
    if (shown === undefined) return 'computing';
    const spec = shown.day.spec;
    const date = parseIsoDate(inputs.date);
    if (date === undefined) return 'computing';
    const selectedStep = roundToStep(dayWindow(date, inputs.zone), inputs.stepMinutes, inputs.selected);
    const sameTime =
      spec.date === inputs.date &&
      spec.zone === inputs.zone &&
      spec.cellPt === inputs.cellPt &&
      spec.stepMinutes === inputs.stepMinutes &&
      shown.result.at === selectedStep;
    return sameTime && covers(shown.day.area, visibleArea(inputs.view)) ? undefined : 'computing';
  }

  private emit(): void {
    for (const listener of this.listeners) listener();
  }
}

function resultOf(
  day: OverlayDay,
  step: number,
  sun: SunDirection,
  reused: readonly StepLayer[],
  outcome: StepOutcome,
): StepResult {
  const own: StepLayer = {
    view: day.spec.view,
    cellPt: day.spec.cellPt,
    sunAzimuthDeg: sun.azimuthDeg,
    packed: outcome.packed,
    cellCount: outcome.cellCount,
    clip: day.area,
  };
  return {
    at: day.steps[step] as number,
    layers: [...reused, own],
    nightOnly: outcome.nightOnly,
    unknown: hasUnknown(outcome.packed, outcome.cellCount) || reused.some((l) => hasUnknown(l.packed, l.cellCount)),
    reusedShare: coveredShare(
      day.area,
      reused.map((l) => l.clip),
    ),
  };
}

/** Whether `outer` holds all of `inner`. */
function covers(outer: GeoRect, inner: GeoRect): boolean {
  const eps = 1e-9;
  return (
    outer.south <= inner.south + eps &&
    outer.north >= inner.north - eps &&
    outer.west <= inner.west + eps &&
    outer.east >= inner.east - eps
  );
}
