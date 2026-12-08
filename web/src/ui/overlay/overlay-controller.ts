// The `Sun & shade` overlay as the map screen drives it (OverlayController of
// ui/overlay-contract.ts; SHADE-7 to SHADE-15, TIME-15 to TIME-17, DEBUG-4 to DEBUG-7, PERF-7 to
// PERF-11). It feeds the map screen's events to the day scheduler (engine/overlay/scheduler.ts),
// draws what the scheduler shows (images drawn in the raster worker, ui/overlay/overlay-layer.ts),
// answers the notice, the strip and the progress, records the debug values and runs the agreement
// check. Test seams (SEAMS.md): `activity` parts (computing, backgroundDay, agreementCheck), the
// mark `overlay-drawn`, the horizon replacement and the `timed` names of the overlay.

import { countReads } from '../../app/debug';
import { HORIZON_TEST_PROFILE } from '../../app/test-horizon';
import { latOfMercY, lonOfMercX } from '../../core/geo';
import type { HorizonProfile } from '../../core/horizon';
import { lineOfCell, pointOf, viewMerc, codeAt, stateOfCode, type OverlayView } from '../../core/overlay-grid';
import { sunOfArea } from '../../core/overlay-sweep';
import { dayContaining, steps as dayStepsOf } from '../../core/time';
import { OverlayPool, type StepResult } from '../../engine/overlay/overlay-pool';
import { Day, type StepData } from '../../engine/overlay/days';
import { planReuse } from '../../engine/overlay/reuse';
import { OverlayScheduler, type ShownOverlay } from '../../engine/overlay/scheduler';
import type { RasterLayerMessage } from '../../engine/overlay/protocol';
import { COMPUTING_NOTICE, ZOOM_IN_NOTICE, type OverlayController, type OverlayFactory, type OverlayHost, type StepState } from '../overlay-contract';
import { OverlayLayer } from './overlay-layer';

const MIN_ZOOM = 11;
/** DOM-12: the camera is at rest once it has not moved for this long. */
const REST_MS = 300;
const MIB = 1024 * 1024;
/** DEBUG-7: the check starts this long after an overlay is shown, and checks this many cells. */
const AGREEMENT_DELAY_MS = 3000;
const AGREEMENT_CELLS = 50;

const STATE: StepState[] = ['sun', 'shade', 'unknown', 'unknown'];

export class SunShadeOverlay implements OverlayController {
  private readonly pool: OverlayPool;
  private readonly scheduler: OverlayScheduler;
  private readonly layer: OverlayLayer;
  private active = false;
  private drawToken = 0;
  private drawn: { data: unknown; view: OverlayView } | null = null;
  private rasterPending = 0;
  /**
   * A step already computed (kept, recalled or scrubbed to) whose image is being drawn: it covers
   * its area for the notice (SHADE-11, SHADE-12 scrubbing, PERF-8), as drawing is not computing.
   */
  private recalling: unknown = null;
  private agreementTimer: ReturnType<typeof setTimeout> | null = null;
  private agreementCtrl: AbortController | null = null;

  constructor(private readonly host: OverlayHost) {
    this.pool = new OverlayPool(host.elevation, host.cores());
    this.layer = new OverlayLayer(host.map);
    this.layer.setOpacity(host.opacity());
    this.scheduler = new OverlayScheduler(this.pool, {
      zone: host.zone,
      online: () => host.online(),
      horizon: () => this.horizonOverride(),
      cores: () => host.cores(),
      now: () => performance.now(),
      recordReads: (reads) => host.recordReads(reads),
      show: (s, fresh) => this.show(s, fresh),
      changed: () => this.publish(),
      dayComplete: (day, ms) => host.debug.set('day', { steps: day.times.length, night: day.nightSteps, ms }),
    });
    this.scheduler.time = host.selectedTime();
    this.scheduler.res = host.resolution();
    // A new map size is a new visible area (UI-6, SHADE-11): it rests 300 ms after the last resize
    // (DOM-12), also when the map screen reports no camera move for it.
    host.map.on('resize', () => this.resized());
  }

  private resizeTimer: ReturnType<typeof setTimeout> | null = null;

  private resized(): void {
    if (this.resizeTimer) clearTimeout(this.resizeTimer);
    this.cameraMoving();
    this.resizeTimer = setTimeout(() => {
      this.resizeTimer = null;
      this.cameraRested();
    }, REST_MS);
  }

  /** The tests' replacement of the horizon (SEAMS.md 4), read at every computation. */
  private horizonOverride(): HorizonProfile | null {
    const cfg = (globalThis as { __SUNSHINE_TEST_CONFIG__?: { horizon?: unknown } }).__SUNSHINE_TEST_CONFIG__;
    const raw = cfg?.horizon;
    if (!raw) return null;
    const v = this.host.map.getCenter();
    return HORIZON_TEST_PROFILE(raw, v.lat, v.lng);
  }

  /** The visible area at rest (DOM-13), or null below map zoom 11 (SHADE-7). */
  private currentView(): OverlayView | null {
    const zoom = this.host.map.getZoom();
    if (zoom < MIN_ZOOM) return null;
    const c = this.host.map.getCenter();
    const { width, height } = this.host.mapSize();
    return { lat: c.lat, lon: c.lng, zoom, width, height };
  }

  /** Keeps the scheduler's time and resolution in step with the map screen. */
  private sync(): void {
    const t = this.host.selectedTime();
    const r = this.host.resolution();
    if (r.cell !== this.scheduler.res.cell || r.step !== this.scheduler.res.step) this.scheduler.setResolution(r);
    if (t !== this.scheduler.time) this.scheduler.setTime(t);
  }

  // ---- OverlayController ------------------------------------------------------------------------

  setActive(active: boolean): void {
    if (active === this.active) return;
    this.active = active;
    this.cancelAgreement();
    if (active) {
      this.scheduler.time = this.host.selectedTime();
      this.scheduler.res = this.host.resolution();
      this.scheduler.view = this.scheduler.moving ? this.scheduler.view : this.currentView();
    }
    this.scheduler.setActive(active);
    this.publish();
  }

  cameraMoving(): void {
    this.scheduler.setMoving(true);
    this.host.changed();
  }

  cameraRested(): void {
    this.sync();
    const view = this.currentView();
    if (!this.active) {
      this.scheduler.moving = false;
      this.scheduler.view = view;
      return;
    }
    this.scheduler.setArea(view);
    this.publish();
  }

  timeChanged(): void {
    this.sync();
  }

  resolutionChanged(): void {
    this.sync();
  }

  opacityChanged(): void {
    this.layer.setOpacity(this.host.opacity());
  }

  networkReturned(): void {
    this.scheduler.networkReturned();
  }

  visibilityChanged(visible: boolean): void {
    if (visible) {
      this.layer.setOpacity(this.host.opacity());
      this.publish();
    }
  }

  /**
   * The `Agreement check` switch changed (DEBUG-1, DEBUG-7): switching it off cancels a running or
   * due check (`Agreement –`); switched on, a shown overlay is checked 3 s later.
   */
  agreementSwitched(on: boolean): void {
    this.cancelAgreement();
    if (on && this.scheduler.shown && this.drawn?.data === this.scheduler.shown.data) this.scheduleAgreement(this.scheduler.shown);
  }

  notice(): string | null {
    this.sync();
    if ((this.agreementTimer || this.agreementCtrl) && !this.host.agreementCheckOn()) this.cancelAgreement();
    if (!this.active) return null;
    if (this.host.map.getZoom() < MIN_ZOOM) return ZOOM_IN_NOTICE;
    return this.covered() ? null : COMPUTING_NOTICE;
  }

  /** SHADE-11: the visible area is covered by an overlay of the selected time and resolution. */
  private covered(): boolean {
    const s = this.scheduler.shown;
    if (!s) return false;
    const drawn = this.layer.shown && this.drawn?.data === s.data;
    if (!drawn && this.recalling !== s.data) return false;
    const r = this.host.resolution();
    if (s.time !== this.host.selectedTime() || s.cell !== r.cell || s.step !== r.step) return false;
    const zoom = this.host.map.getZoom();
    const c = this.host.map.getCenter();
    const { width, height } = this.host.mapSize();
    const vis = viewMerc({ lat: c.lat, lon: c.lng, zoom, width, height });
    const own = viewMerc(s.view);
    const eps = 1e-12;
    return vis.x0 >= own.x0 - eps && vis.x1 <= own.x1 + eps && vis.y0 >= own.y0 - eps && vis.y1 <= own.y1 + eps;
  }

  private source(): boolean {
    return this.active && this.host.map.getZoom() >= MIN_ZOOM;
  }

  stripStates(stepTimes: number[]): StepState[] | null {
    this.sync();
    if (!this.source()) return null;
    return this.scheduler.stripCodes(stepTimes).map((c) => (c === null || c < 0 ? 'not computed' : STATE[c]));
  }

  progress(): number | null {
    this.sync();
    if (!this.source()) return null;
    return this.scheduler.progress();
  }

  computing(): boolean {
    // Waiting for a server is not computing (SEAMS.md 3), but only while a request is open.
    const serverBusy = this.host.elevationRequests() > 0;
    return this.scheduler.computing(serverBusy) || this.rasterPending > 0;
  }

  backgroundDay(): boolean {
    return this.scheduler.backgroundDay();
  }

  agreementCheck(): boolean {
    return this.agreementTimer !== null || this.agreementCtrl !== null;
  }

  // ---- drawing -----------------------------------------------------------------------------------

  private show(s: ShownOverlay | null, fresh: StepResult | null): void {
    const token = ++this.drawToken;
    this.recalling = null;
    this.cancelAgreement();
    if (!s) {
      this.drawn = null;
      this.layer.hide();
      this.publish();
      return;
    }
    if (this.drawn && this.drawn.data === s.data && !fresh) {
      this.publish();
      this.afterDrawn(s);
      return;
    }
    this.rasterPending++;
    this.recalling = fresh ? null : s.data;
    void this.pool
      .raster(s.view, rasterLayers(s.data))
      .then((img) => {
        if (token !== this.drawToken || !this.active) return;
        this.layer.setOpacity(this.host.opacity());
        this.layer.draw(s.view, img.rgba, img.width, img.height);
        this.drawn = { data: s.data, view: s.view };
        if (fresh) {
          this.host.debug.set('grid', { gridMs: fresh.ms, imageMs: img.ms });
          this.host.debug.set('gridTiles', countReads(fresh.reads));
          void this.host.elevation.stats().then((m) => this.host.debug.set('memory', m)).catch(() => {});
        }
        this.afterDrawn(s);
      })
      .catch((e) => console.error('Sun & shade image failed', e))
      .finally(() => {
        if (token === this.drawToken) this.recalling = null;
        this.rasterPending--;
        this.publish();
      });
  }

  private afterDrawn(s: ShownOverlay): void {
    if (s.source === 'own day' && s.time === this.host.selectedTime()) {
      (globalThis as { __sunshineTestMark?: (name: string) => void }).__sunshineTestMark?.('overlay-drawn');
    }
    this.scheduleAgreement(s);
  }

  /** The debug values of the day (DEBUG-6) and a redraw of what the map screen shows. */
  private publish(): void {
    const d = this.host.debug;
    const day = this.scheduler.day;
    if (this.active && day) {
      d.set('dayState', { computed: day.computed, steps: day.times.length, cell: day.cell, step: day.step });
      d.set('area', { w: day.view.width, h: day.view.height, zoom: day.view.zoom });
      d.set('reusedPercent', day.reusedPercent);
    }
    const s = this.scheduler.shown;
    d.set('shown', this.active && s && this.layer.shown ? s.source : null);
    // DEBUG-3: `Cache –` until the first day is computed.
    const c = this.scheduler.cache;
    if (day || c.count > 0 || d.values.cache) d.set('cache', { days: c.count, mib: c.sizeBytes() / MIB, maxMib: c.maxBytes / MIB });
    this.host.changed();
  }

  // ---- the agreement check (DEBUG-7) -------------------------------------------------------------

  private cancelAgreement(): void {
    if (this.agreementTimer) clearTimeout(this.agreementTimer);
    this.agreementTimer = null;
    if (this.agreementCtrl) {
      this.agreementCtrl.abort();
      this.agreementCtrl = null;
      this.host.debug.set('agreement', null);
    }
  }

  private scheduleAgreement(s: ShownOverlay): void {
    if (!this.host.agreementCheckOn()) return;
    if (this.agreementTimer || this.agreementCtrl) return;
    this.agreementTimer = setTimeout(() => {
      this.agreementTimer = null;
      if (this.scheduler.shown !== s || !this.active || !this.host.agreementCheckOn()) return;
      void this.runAgreement(s);
    }, AGREEMENT_DELAY_MS);
  }

  /** 50 cells at random over the overlay's area, each against the point tracer with its own sun. */
  private async runAgreement(s: ShownOverlay): Promise<void> {
    const ctrl = new AbortController();
    this.agreementCtrl = ctrl;
    this.host.debug.set('agreement', { state: 'checking' });
    // The debug box shows `Agreement …` at once, not at the next change of the map screen.
    this.host.changed();
    // A fixed seed makes the cells repeatable for the same grid (C.6); each layer in proportion to its cells.
    let seed = 0x2545f491;
    const rand = () => {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      return (seed >>> 0) / 4294967296;
    };
    const cells: { lat: number; lon: number; code: number; sun: { azimuth: number; upperEdge: number } }[] = [];
    const total = s.data.layers.reduce((n, l) => n + l.grid.geometry.total, 0);
    const pt = new Float64Array(3);
    const area = viewMerc(s.view);
    // A night step's grid is shared by every night step of its day (SHADE-12) and carries the sun
    // of the step that computed it; the check uses the sun of the overlay's own time (DEBUG-7).
    const nightSun = s.data.night ? sunOfArea(s.view.lat, s.view.lon, s.time) : null;
    let guard = 0;
    while (cells.length < AGREEMENT_CELLS && guard++ < AGREEMENT_CELLS * 50 && total > 0) {
      let k = Math.floor(rand() * total);
      let li = 0;
      while (k >= s.data.layers[li].grid.geometry.total) k -= s.data.layers[li++].grid.geometry.total;
      const layer = s.data.layers[li];
      const g = layer.grid.geometry;
      const { li: line, j } = lineOfCell(g, k);
      pointOf(g, (g.kMin + line) * g.cs, j * g.cs, pt);
      const b = layer.bounds;
      if (b && (pt[0] < b.x0 || pt[0] > b.x1 || pt[1] < b.y0 || pt[1] > b.y1)) continue;
      if (pt[0] < area.x0 || pt[0] > area.x1 || pt[1] < area.y0 || pt[1] > area.y1) continue;
      cells.push({ lat: latOfMercY(pt[1]), lon: lonOfMercX(pt[0]), code: codeAt(layer.grid.codes, k), sun: nightSun ?? layer.grid.sun });
    }
    try {
      const r = await this.pool.agree(
        cells.map((c) => ({ lat: c.lat, lon: c.lon, sun: c.sun })),
        this.horizonOverride(),
        this.pool.size - 1,
        ctrl.signal,
      );
      this.host.recordReads(r.reads);
      if (this.agreementCtrl !== ctrl) return;
      let checked = 0;
      let agree = 0;
      r.states.forEach((st, i) => {
        if (st === null) return; // the profile cannot be computed: skipped
        checked++;
        if (st === stateOfCode(cells[i].code)) agree++;
      });
      this.agreementCtrl = null;
      this.host.debug.set('agreement', { state: 'done', agree, checked });
    } catch {
      if (this.agreementCtrl === ctrl) {
        this.agreementCtrl = null;
        this.host.debug.set('agreement', null);
      }
    }
    this.host.changed();
  }

  // ---- timings (SEAMS.md `timed`, PERF-7, PERF-8, PERF-10, PERF-11) ------------------------------

  /** Runs a named overlay computation once and resolves to its duration in ms (real time). */
  async timed(name: string): Promise<number> {
    const view = this.scheduler.view ?? this.currentView();
    switch (name) {
      case 'the Sun & shade overlay of the selected time': {
        if (!view) throw new Error('no visible area at map zoom 11 or more');
        const { sunOfArea } = await import('../../core/overlay-sweep');
        const sun = sunOfArea(view.lat, view.lon, this.host.selectedTime());
        const all = Array.from({ length: this.pool.size }, (_, k) => k);
        // As the selected time's own step: the background steps of the day make room (SHADE-12).
        const r = await this.scheduler.withRoom(() => this.pool.computeStep(view, this.host.resolution().cell, sun, all, this.horizonOverride()));
        this.host.recordReads(r.reads);
        return r.ms;
      }
      case 'drawing a Sun & shade step from one grid': {
        const s = this.scheduler.shown;
        if (!s) throw new Error('no overlay shown');
        if (s.data.layers.length !== 1) throw new Error('the shown step is not of one grid');
        return (await this.pool.raster(s.view, rasterLayers(s.data))).ms;
      }
      case 'drawing a Sun & shade step combined from two grids': {
        const c = await this.combinedStep();
        return (await this.pool.raster(c.view, rasterLayers(c.data))).ms;
      }
      case 'finding the day to show among 50 kept days':
        return this.timeFindDay();
      case 'a fresh Sun & shade day of the same visible area after the pan':
      case 'the Sun & shade day of the visible area after a pan by half a screen, reusing the complete day of the area before the pan':
        return this.timePanDay(name.startsWith('a fresh'));
      default:
        throw new Error(`unknown timing ${name}`);
    }
  }

  /** PERF-8's combined step, kept for the next runs while the same step is shown. */
  private combined: { source: StepData; view: OverlayView; data: StepData } | null = null;

  /**
   * PERF-8: the shown step's area and time as a day combines it after a camera move (SHADE-14),
   * through the day scheduler's own step: an earlier day of the area's west half reused inside
   * its area, and the grid computed for the east half it does not cover. Both grids lie within
   * the shown area, so they read only its tiles.
   */
  private async combinedStep(): Promise<{ view: OverlayView; data: StepData }> {
    const s = this.scheduler.shown;
    if (!s) throw new Error('no overlay shown');
    if (this.combined?.source === s.data) return this.combined;
    const m = viewMerc(s.view);
    const west: OverlayView = { ...s.view, lon: lonOfMercX((3 * m.x0 + m.x1) / 4), width: s.view.width / 2 };
    const cal = dayContaining(s.time, this.host.zone);
    const times = dayStepsOf(cal, s.step);
    const all = Array.from({ length: this.pool.size }, (_, k) => k);
    const step = (day: Day) => this.scheduler.computeStep(day, s.time, all, 'step', new AbortController().signal);
    const earlier = new Day(west, cal, s.cell, s.step, times);
    const i = earlier.indexOf(s.time);
    if (i < 0) throw new Error('the shown step is not a step of its day');
    earlier.store(i, (await step(earlier)).data);
    const day = new Day(s.view, cal, s.cell, s.step, times);
    day.reuse = planReuse(earlier, day);
    if (!day.reuse?.stepOf(s.time)) throw new Error('the shown step cannot be combined (SHADE-14)');
    const data = (await step(day)).data;
    if (data.layers.length !== 2) throw new Error('the step was not combined from two grids');
    this.combined = { source: s.data, view: s.view, data };
    return this.combined;
  }

  /** PERF-11: finding the day to show among 50 kept days, timed in a worker (real time). */
  private timeFindDay(): Promise<number> {
    const cal = dayContaining(this.host.selectedTime(), this.host.zone);
    return this.pool.findDayMs(cal.start, cal.end, dayStepsOf(cal, 5));
  }

  /** PERF-10's complete day of the area before the pan, kept for the next runs. */
  private panBefore: { key: string; day: Day } | null = null;

  /**
   * PERF-10: the day of the visible area after a pan by half a screen (from the west), computed by
   * the day scheduler with the complete day of the area before the pan kept (SHADE-14), or fresh,
   * without the before day. Its duration is the time the workers spent on its steps (real time).
   */
  private async timePanDay(fresh: boolean): Promise<number> {
    const view = this.scheduler.view ?? this.currentView();
    if (!view) throw new Error('no visible area at map zoom 11 or more');
    if (fresh) return (await this.computeDay(view, null)).workMs;
    const m = viewMerc(view);
    const before: OverlayView = { ...view, lon: lonOfMercX(m.x0), lat: latOfMercY((m.y0 + m.y1) / 2) };
    const res = this.host.resolution();
    const key = `${JSON.stringify(before)}|${dayContaining(this.host.selectedTime(), this.host.zone).start}|${res.cell}/${res.step}`;
    if (this.panBefore?.key !== key) this.panBefore = { key, day: await this.computeDay(before, null) };
    return (await this.computeDay(view, this.panBefore.day)).workMs;
  }

  /** A whole `Sun & shade` day of `view`, computed by a day scheduler of its own that keeps `kept`. */
  private computeDay(view: OverlayView, kept: Day | null): Promise<Day> {
    return new Promise((resolve) => {
      const scheduler = new OverlayScheduler(this.pool, {
        zone: this.host.zone,
        online: () => this.host.online(),
        horizon: () => this.horizonOverride(),
        cores: () => this.host.cores(),
        now: () => performance.now(),
        recordReads: () => {},
        show: () => {},
        changed: () => {},
        dayComplete: (day) => resolve(day),
      });
      if (kept) scheduler.cache.add(kept);
      scheduler.time = this.host.selectedTime();
      scheduler.res = this.host.resolution();
      scheduler.setActive(true);
      scheduler.setArea(view);
    });
  }
}

/** The raster worker's layers of a step: each grid with its kept geometry and its bounds. */
function rasterLayers(data: StepData): RasterLayerMessage[] {
  return data.layers.map((l) => ({ geometry: l.grid.geometry, codes: l.grid.codes, bounds: l.bounds }));
}

export const sunShadeOverlayFactory: OverlayFactory = (host) => new SunShadeOverlay(host);
