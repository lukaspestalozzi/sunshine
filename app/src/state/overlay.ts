import { computed, effect, type ReadonlySignal, signal, untracked } from '@preact/signals';
import { type CellArea, cellsOf, covers, type MapView, uniformStates, UNKNOWN } from '../core/cells';
import type { Position } from '../core/map';
import { OVERLAY_MIN_ZOOM } from '../core/overlay';
import type { DemTile } from '../core/terrain';
import { type Day, nearestStep } from '../core/time';
import type { Port } from '../platform/port';
import type { Cells, OverlayAnswer, OverlayMessage } from '../work/overlay-worker';
import { TileWorker } from '../work/worker';
import { KeptDays, type OverlayDay } from './days';
import type { WorkTime } from './horizon';
import { REST_MS } from './location';
import { countOne, type ElevationRequests, keyOf, NO_TILES, type TileCounts } from './requests';
import { type Resolution, resolution } from './resolution';
import { settings } from './settings';
import { selectedTime } from './time';
import { camera, isSamePosition, mapView } from './view';

/** So many cells of a shown overlay are compared with the horizon of their own point (CFG-4). */
const CHECKED_CELLS = 2000;

/** What the map shows of the overlay: cells or, at night, shade all over. */
export type Shown = Cells | 'night';

/** How far the day is that the map shows (CFG-4). */
export interface DayState extends Resolution {
  readonly ready: number;
  readonly steps: number;
  readonly area: CellArea;
  readonly at: Position;
  readonly reusedShare: number;
  readonly keptDays: number;
}

/** The overlay `Sun & shade` (section 3.5). */
export interface Overlay {
  readonly shown: ReadonlySignal<Shown | null>;
  /** Whether a part of the view lacks the overlay of the selected time (OVL-6). */
  readonly isComputing: ReadonlySignal<boolean>;
  /** Whether it is on, but the map shows too large an area for it (OVL-2). */
  readonly isTooFarOut: ReadonlySignal<boolean>;
  readonly counts: ReadonlySignal<TileCounts>;
  /** How long the last one for the selected time took. */
  readonly time: ReadonlySignal<WorkTime | null>;
  /** How long the last whole day took. */
  readonly dayMs: ReadonlySignal<number | null>;
  readonly dayState: ReadonlySignal<DayState | null>;
  /** How many of the checked cells agree with LIGHT-1 at their point. */
  readonly agreement: ReadonlySignal<{ readonly agreeing: number; readonly checked: number } | null>;
  /** What the worker's heights and the kept days take. */
  readonly usedBytes: ReadonlySignal<number>;
}

/** What the worker does: the cells of a step, or the check of a step that is shown. */
interface Job {
  readonly id: number;
  readonly kind: 'step' | 'check';
  readonly day: OverlayDay;
  readonly step: number;
  readonly start: number;
  /** The tiles that it has asked for. */
  readonly tiles: Set<string>;
}

/** What the overlay follows. */
interface Sky {
  readonly day: ReadonlySignal<Day>;
  readonly now: ReadonlySignal<{ readonly edge: number }>;
}

/** Computes the overlay of the selected time whenever the map rests, and then that of the whole day (OVL-6, OVL-7). */
export function followOverlay({ isOnline }: Pick<Port, 'isOnline'>, requests: ElevationRequests, { day, now }: Sky): Overlay {
  const isOn = computed(() => settings.overlay.value && camera.value.zoom >= OVERLAY_MIN_ZOOM);
  const isTooFarOut = computed(() => settings.overlay.value && !isOn.value);
  const isNight = computed(() => now.value.edge <= 0);
  const lastRest = signal<MapView | null>(null);
  /** Where the map rests, and null while it moves. */
  const rest = computed(() => (lastRest.value === mapView.value ? lastRest.value : null));
  const kept = new KeptDays();
  /** The day in use. It stays while the map moves. */
  let used: OverlayDay | null = null;
  const shown = signal<Shown | null>(null);
  const isSelectedShown = signal(false);
  /** Goes up whenever the kept days change. */
  const change = signal(0);
  const noteChange = () => {
    change.value = change.peek() + 1;
  };

  let worker: TileWorker<OverlayMessage, OverlayAnswer> | null = null;
  let job: Job | null = null;
  let lastId = 0;
  /** A new one begins when the map comes to rest and when the network returns: tiles that failed are asked for again. */
  let visit = 0;
  let failedVisit = 0;
  let checked: Uint8Array | null = null;
  let loading = { controller: new AbortController(), tiles: new Set<string>() };
  let counted = new Set<string>();

  const counts = signal<TileCounts>(NO_TILES);
  const time = signal<WorkTime | null>(null);
  const dayMs = signal<number | null>(null);
  const agreement = signal<{ readonly agreeing: number; readonly checked: number } | null>(null);
  const workerBytes = signal(0);

  const isUsedNow = () => used?.isOf(day.value, resolution.value) === true;
  const selectedStep = () => (used as OverlayDay).stepAt(selectedTime.value);

  function endJob(): void {
    if (job) worker?.post('stop');
    job = null;
  }

  /** Ends the work and drops the requests that nobody else needs. */
  function stop(): void {
    endJob();
    if (loading.tiles.size === 0) return;
    loading.controller.abort();
    loading = { controller: new AbortController(), tiles: new Set() };
  }

  function show(): void {
    const states = isNight.value ? 'night' : isUsedNow() ? (used as OverlayDay).at(selectedStep()) : null;
    isSelectedShown.value = states !== null;
    if (states === 'night') shown.value = 'night';
    else if (states) {
      const last = shown.peek();
      if (last === 'night' || last?.states !== states) shown.value = { area: (used as OverlayDay).area, states };
    }
  }

  /** What to do next: the selected step, then the check of what is shown, then the other steps of the day. */
  function next(day: OverlayDay): Pick<Job, 'kind' | 'step'> | null {
    const step = selectedStep();
    if (day.isToDo(step)) return { kind: 'step', step };
    if (job?.day === day && job.kind === 'step') return job;
    const states = day.at(step);
    if (settings.agreementCheck.value && states instanceof Uint8Array && states !== checked) return { kind: 'check', step };
    const nearest = failedVisit === visit ? null : day.nextFrom(step);
    return nearest === null ? null : { kind: 'step', step: nearest };
  }

  function goOn(): void {
    if (!rest.value || !used || !isUsedNow()) return;
    const todo = next(used);
    if (job && job.day === used && job.kind === todo?.kind && job.step === todo.step) return;
    if (todo) start(used, todo);
    else endJob();
  }

  function start(day: OverlayDay, { kind, step }: Pick<Job, 'kind' | 'step'>): void {
    const id = ++lastId;
    job = { id, kind, day, step, start: performance.now(), tiles: new Set() };
    const sun = day.suns[step];
    if (!sun) throw new Error('Nothing to compute at night');
    worker ??= new TileWorker<OverlayMessage, OverlayAnswer>(
      () => new Worker(new URL('../work/overlay-worker.ts', import.meta.url), { type: 'module' }),
      hear,
      fail,
    );
    const { area } = day;
    const states = day.at(step);
    if (kind === 'step') worker.post({ id, visit, sun, area, known: kept.known(day, step) });
    else worker.post({ id, visit, sun, check: { area, states: states as Uint8Array<ArrayBuffer> }, cells: someCells(area) });
  }

  function hear(answer: OverlayAnswer): void {
    if ('spoilt' in answer) requests.forget(answer.spoilt);
    if (!job || answer.id !== job.id) return;
    if ('wanted' in answer) for (const tile of answer.wanted) get(tile);
    if (!('ms' in answer)) return;
    const { day, step } = job;
    const ms = performance.now() - job.start;
    job = null;
    counts.value = { ...counts.peek(), memory: counts.peek().memory + answer.fromMemory };
    workerBytes.value = answer.bytes;
    if ('agreeing' in answer) {
      checked = day.at(step) as Uint8Array;
      agreement.value = { agreeing: answer.agreeing, checked: CHECKED_CELLS };
    } else {
      const isNew = day.at(step) === null;
      day.keep(step, answer.states, answer.unknown, answer.reused);
      day.workMs += ms;
      kept.makeRoom();
      if (day === used && step === untracked(selectedStep)) time.value = { ms, tilesMs: Math.max(0, ms - answer.ms) };
      if (isNew && day.isReady) dayMs.value = day.workMs;
      noteChange();
    }
    untracked(update);
  }

  /** The worker has failed. What it did stays unknown until the map comes to rest again. */
  function fail(): void {
    if (!job) return;
    const { kind, day, step } = job;
    job = null;
    failedVisit = visit;
    const states = day.at(step);
    if (kind === 'check') checked = states as Uint8Array;
    else {
      const { area } = day;
      day.keep(step, states instanceof Uint8Array ? states : uniformStates(UNKNOWN, area), area.columns * area.rows, 0);
      noteChange();
    }
    untracked(update);
  }

  async function get(tile: DemTile): Promise<void> {
    const key = keyOf(tile);
    job?.tiles.add(key);
    if (loading.tiles.has(key)) return;
    const { controller, tiles } = loading;
    tiles.add(key);
    /** The step that the user looks at comes before the rest of the day. */
    const need = () => (job?.kind === 'step' && job.tiles.has(key) && job.step === untracked(selectedStep) ? 'overlay' : 'day');
    try {
      const answer = await requests.read(tile, need, controller.signal);
      if (controller.signal.aborted) return;
      tiles.delete(key);
      if (answer.kind !== 'not published' && !counted.has(key)) {
        counted.add(key);
        counts.value = countOne(counts.peek(), answer.kind === 'tile' ? answer.from : answer.kind);
      }
      if (answer.kind === 'tile') worker?.post({ tile, content: answer.data }, [answer.data]);
      else worker?.post({ tile, content: answer.kind });
    } catch (error) {
      if (!controller.signal.aborted) throw error;
    }
  }

  function beginVisit(): void {
    visit++;
    counted = new Set();
  }

  let usedFor: readonly unknown[] = [];
  let lastView: MapView | null = null;
  /** Brings what is shown and what is computed in line with everything that they depend on. */
  function update(): void {
    if (!isOn.value) {
      stop();
      [used, usedFor] = [null, []];
      [shown.value, isSelectedShown.value] = [null, false];
      return;
    }
    const wants = [rest.value, day.value, resolution.value];
    if (rest.value && wants.some((want, i) => want !== usedFor[i])) {
      // A tile that failed is asked for again in another area, also after a zoom about the crosshair (NETW-8).
      if (!isSameView(rest.value, lastView)) requests.forgetFailures();
      lastView = rest.value;
      usedFor = wants;
      const before = used;
      used = kept.use(rest.value, day.value, resolution.value);
      // The tiles of another day or resolution are no longer needed (NETW-4).
      if (used !== before) stop();
      // Shown again, it can have become complete (OVL-8).
      if (used !== before && isOnline.peek()) used.outdate();
      noteChange();
    }
    show();
    goOn();
  }

  // While the switch is on, the selected time is on a step (INFO-5).
  effect(() => {
    if (settings.overlay.value) selectedTime.value = nearestStep(day.value, selectedTime.value, resolution.value.stepMs);
  });

  let timer: ReturnType<typeof setTimeout> | undefined;
  effect(() => {
    const view = mapView.value;
    untracked(stop);
    clearTimeout(timer);
    if (view) timer = setTimeout(comeToRest, REST_MS, view);
  });
  function comeToRest(view: MapView): void {
    beginVisit();
    lastRest.value = view;
  }

  effect(() => {
    // `update` doesn't come to these each time.
    void [selectedTime.value, settings.agreementCheck.value];
    update();
  });
  isOnline.subscribe((isBack) => {
    if (!isBack) return;
    beginVisit();
    job = null;
    used?.outdate();
    untracked(update);
  });

  const isComputing = computed(() => {
    if (!isOn.value || !mapView.value) return false;
    if (!isSelectedShown.value) return true;
    const overlay = shown.value;
    return overlay !== 'night' && !covers((overlay as Cells).area, cellsOf(mapView.value, resolution.value.cellPt));
  });
  const dayState = computed((): DayState | null => {
    void change.value;
    const last = kept.last;
    if (!last) return null;
    const { area, stepMs, origin, reusedShare, count } = last;
    return { ...count, area, stepMs, cellPt: area.cellPt, at: origin, reusedShare, keptDays: kept.count };
  });
  const usedBytes = computed(() => {
    void change.value;
    return workerBytes.value + kept.bytes;
  });
  return { shown, isComputing, isTooFarOut, counts, time, dayMs, dayState, agreement, usedBytes };
}

const someCells = ({ columns, rows }: CellArea) =>
  Uint32Array.from({ length: CHECKED_CELLS }, () => Math.floor(Math.random() * columns * rows));

const isSameView = (a: MapView, b: MapView | null) =>
  isSamePosition(a, b) && a.zoom === b?.zoom && a.width === b.width && a.height === b.height;
