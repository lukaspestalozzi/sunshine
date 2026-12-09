// The time tape (TIME-8 to TIME-12, UI-19, UI-35, UI-54): a canvas that draws the visible span of
// the selected day around the time under the fixed needle, the strip of step states, the hour ticks
// and labels; the needle is an element of its own. Drag, fling and tap with touch and mouse, the
// arrow keys and the accessible actions `Earlier` and `Later`.

import { hhmm } from '../core/format';
import { wallOf, type Day } from '../core/time';
import type { StepState } from './overlay-contract';

const HOUR = 3_600_000;
/** Scale: 70 pt per hour (UI-19). */
export const PT_PER_HOUR = 70;
const PT_PER_MS = PT_PER_HOUR / HOUR;

const COLORS: Record<string, string> = {
  sun: '#FFC400',
  shade: '#3A6496',
  night: '#0E1B2C',
  'not computed': '#E1E6EB',
  unknown: '#E1E6EB',
};

export interface TapeOptions {
  /** A step was selected by a gesture or a key (the new selected time). */
  onSelect: (t: number) => void;
  /** A gesture started on the tape. */
  onGesture?: () => void;
}

export class TimeTape {
  readonly el: HTMLDivElement;
  readonly strip: HTMLDivElement;
  readonly needle: HTMLDivElement;
  private readonly canvas: HTMLCanvasElement;
  private width = 300;
  private height = 56;
  private day: Day = { start: 0, end: HOUR * 24 };
  private stepMs = 5 * 60_000;
  private stepTimes: number[] = [];
  private states: StepState[] = [];
  private zone = 'UTC';
  /** The time under the needle (continuous). */
  private view = 0;
  /** The selected time (exact, TIME-11). */
  private selected = 0;
  private drag: {
    id: number;
    x0: number;
    view0: number;
    moved: boolean;
    samples: { x: number; t: number }[];
  } | null = null;
  private fling: { target: number; raf: number } | null = null;
  private dirty = false;

  constructor(private readonly opts: TapeOptions) {
    this.el = document.createElement('div');
    this.el.className = 'tape';
    this.el.dataset.testid = 'time-tape';
    this.el.tabIndex = 0;
    this.el.setAttribute('role', 'slider');
    this.el.setAttribute('aria-label', 'Timeline');
    this.el.setAttribute('aria-roledescription', 'Timeline');
    this.el.setAttribute('aria-orientation', 'horizontal');
    this.canvas = document.createElement('canvas');
    this.canvas.setAttribute('aria-hidden', 'true');
    this.strip = document.createElement('div');
    this.strip.className = 'strip-box';
    this.strip.dataset.testid = 'time-tape-strip';
    this.strip.setAttribute('aria-hidden', 'true');
    this.needle = document.createElement('div');
    this.needle.className = 'needle';
    this.needle.dataset.testid = 'time-tape-needle';
    this.needle.setAttribute('aria-hidden', 'true');
    this.needle.innerHTML =
      '<svg width="13" height="40" viewBox="0 0 13 40" style="position:absolute;left:-5px;top:-5.75px;overflow:visible">' +
      '<rect x="5" y="5.75" width="3" height="34" fill="#14202B"/>' +
      '<circle cx="6.5" cy="5.75" r="5" fill="#FFC400" stroke="#14202B" stroke-width="1.5"/></svg>';
    this.el.append(this.canvas, this.strip, this.needle);
    this.listen();
  }

  // ------------------------------------------------------------------ data

  setDay(day: Day, stepMinutes: number, zone: string): void {
    const stepMs = stepMinutes * 60_000;
    if (day.start === this.day.start && day.end === this.day.end && stepMs === this.stepMs && zone === this.zone) return;
    this.day = day;
    this.stepMs = stepMs;
    this.zone = zone;
    const n = Math.ceil((day.end - day.start) / stepMs);
    this.stepTimes = Array.from({ length: n }, (_, k) => day.start + k * stepMs);
    this.states = this.stepTimes.map(() => 'not computed');
    this.el.dataset.hourLabels = this.hourLabels().join(', ');
    this.invalidate();
  }

  get steps(): number[] {
    return this.stepTimes;
  }

  setStates(states: StepState[]): void {
    let same = states.length === this.states.length;
    if (same) for (let i = 0; i < states.length && same; i++) same = states[i] === this.states[i];
    if (same && this.strip.dataset.steps) return;
    this.states = states.slice();
    this.expose();
    this.invalidate();
  }

  /** The selected time changed elsewhere: the scale moves there unless a gesture runs (TIME-10). */
  setSelected(t: number): void {
    this.selected = t;
    if (!this.drag && !this.fling) {
      this.view = this.clampView(t);
      this.invalidate();
    }
    this.el.setAttribute('aria-valuetext', hhmm(t, this.zone));
  }

  setSize(width: number, height: number): void {
    if (width === this.width && height === this.height) return;
    this.width = width;
    this.height = height;
    this.invalidate();
  }

  private hourLabels(): string[] {
    const out: string[] = [];
    for (let t = this.day.start; t < this.day.end; t += HOUR) out.push(String(wallOf(t, this.zone).hour));
    return out;
  }

  /** The drawn states for the tests (UI-54, SEAMS.md): `[[epoch ms, state], …]`. */
  private expose(): void {
    this.strip.dataset.steps = JSON.stringify(this.stepTimes.map((t, i) => [t, this.states[i] ?? 'not computed']));
  }

  // ------------------------------------------------------------------ geometry

  private get last(): number {
    return this.stepTimes.length ? this.stepTimes[this.stepTimes.length - 1] : this.day.start;
  }

  /** A selected time after the day's last step is shown at the last step's position (TIME-11). */
  private clampView(t: number): number {
    return Math.min(this.last, Math.max(this.day.start, t));
  }

  /** The step nearest to a time; a time exactly halfway selects the later step (TIME-10). */
  private nearestStep(t: number): number {
    const k = Math.floor((t - this.day.start) / this.stepMs + 0.5);
    const n = this.stepTimes.length;
    return this.day.start + Math.min(n - 1, Math.max(0, k)) * this.stepMs;
  }

  /** `Earlier`: the latest step before the selected time, within the day (TIME-12). */
  earlier(): number {
    const k = Math.ceil((this.selected - this.day.start) / this.stepMs) - 1;
    return this.day.start + Math.max(0, Math.min(this.stepTimes.length - 1, k)) * this.stepMs;
  }

  /** `Later`: the earliest step after the selected time, within the day (TIME-12). */
  later(): number {
    const k = Math.floor((this.selected - this.day.start) / this.stepMs) + 1;
    return this.day.start + Math.max(0, Math.min(this.stepTimes.length - 1, k)) * this.stepMs;
  }

  // ------------------------------------------------------------------ gestures

  private listen(): void {
    const el = this.el;
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      this.stopFling();
      el.focus({ preventScroll: true });
      el.setPointerCapture?.(e.pointerId);
      this.drag = { id: e.pointerId, x0: e.clientX, view0: this.view, moved: false, samples: [{ x: e.clientX, t: performance.now() }] };
      this.opts.onGesture?.();
      e.preventDefault();
    });
    const onMove = (e: PointerEvent) => {
      const d = this.drag;
      if (!d || d.id !== e.pointerId) return;
      const dx = e.clientX - d.x0;
      if (!d.moved && Math.abs(dx) < 4) return;
      d.moved = true;
      d.samples.push({ x: e.clientX, t: performance.now() });
      if (d.samples.length > 8) d.samples.shift();
      this.moveTo(d.view0 - dx / PT_PER_MS);
    };
    el.addEventListener('pointermove', onMove);
    // Raw updates come at once; `pointermove` may wait for the next frame.
    if ('onpointerrawupdate' in window) el.addEventListener('pointerrawupdate' as 'pointermove', onMove);
    const end = (e: PointerEvent) => {
      const d = this.drag;
      if (!d || d.id !== e.pointerId) return;
      this.drag = null;
      if (!d.moved && Math.abs(e.clientX - d.x0) >= 4) d.moved = true;
      if (!d.moved) {
        // Tap: the step nearest to the time under the tapped point (TIME-10).
        const r = this.el.getBoundingClientRect();
        const t = this.view + (e.clientX - r.left - this.width / 2) / PT_PER_MS;
        const s = this.nearestStep(t);
        this.view = s;
        this.select(s);
        this.invalidate();
        return;
      }
      // The lift's own position ends the drag first.
      if (Math.abs(e.clientX - d.x0) >= 4) this.moveTo(d.view0 - (e.clientX - d.x0) / PT_PER_MS);
      d.samples.push({ x: e.clientX, t: performance.now() });
      // The speed of the last 60 ms; movements all at one instant, or held still, have none.
      const b = d.samples[d.samples.length - 1];
      const recent = d.samples.filter((s) => b.t - s.t <= 60);
      const a = recent[0];
      const dt = b.t - a.t;
      const v = dt > 0 ? ((b.x - a.x) / dt) * 1000 : 0; // pt per s
      if (e.type === 'pointerup' && Math.abs(v) > 50) this.startFling(v);
      else {
        this.view = this.clampView(this.selected);
        this.invalidate();
      }
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') {
        this.select(this.earlier(), true);
        e.preventDefault();
      } else if (e.key === 'ArrowRight') {
        this.select(this.later(), true);
        e.preventDefault();
      }
    });
  }

  /** Moves the scale during a drag or fling; the selected time is the step nearest the needle. */
  private moveTo(view: number): void {
    this.view = this.clampView(view);
    const s = this.nearestStep(this.view);
    if (s !== this.selected) this.select(s);
    this.invalidate();
  }

  private select(t: number, move = false): void {
    this.selected = t;
    if (move) {
      this.view = this.clampView(t);
      this.invalidate();
    }
    this.opts.onSelect(t);
  }

  private startFling(v: number): void {
    // The travel of a platform scroll list with the default friction: velocity / 4.2 (pt).
    const travel = v / 4.2;
    const target = this.nearestStep(this.clampView(this.view - travel / PT_PER_MS));
    const step = () => {
      if (!this.fling) return;
      const diff = this.fling.target - this.view;
      if (Math.abs(diff) * PT_PER_MS < 0.5) {
        this.fling = null;
        this.moveTo(target);
        this.view = this.clampView(this.selected);
        this.invalidate();
        return;
      }
      this.moveTo(this.view + diff * 0.25);
      this.fling.raf = requestAnimationFrame(step);
    };
    this.fling = { target, raf: requestAnimationFrame(step) };
  }

  private stopFling(): void {
    if (this.fling) cancelAnimationFrame(this.fling.raf);
    this.fling = null;
  }

  // ------------------------------------------------------------------ drawing

  private invalidate(): void {
    this.needle.dataset.time = String(Math.round(this.view));
    if (this.dirty) return;
    this.dirty = true;
    queueMicrotask(() => {
      this.dirty = false;
      this.draw();
    });
  }

  draw(): void {
    const dpr = window.devicePixelRatio || 1;
    const W = this.width;
    const H = this.height;
    const c = this.canvas;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
      c.width = Math.round(W * dpr);
      c.height = Math.round(H * dpr);
      c.style.width = `${W}px`;
      c.style.height = `${H}px`;
    }
    this.needle.style.left = `${W / 2 - 1.5}px`;
    const g = c.getContext('2d');
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    g.save();
    roundRect(g, 0, 0, W, H, 6);
    g.clip();
    const x = (t: number) => W / 2 + (t - this.view) * PT_PER_MS;
    const x0 = x(this.day.start);
    const x1 = x(this.day.end);
    // Strip (4 pt to 28 pt).
    const top = 4;
    const sh = 24;
    const n = this.stepTimes.length;
    let i = 0;
    while (i < n) {
      const st = this.states[i] ?? 'not computed';
      let j = i + 1;
      while (j < n && (this.states[j] ?? 'not computed') === st) j++;
      const a = x(this.stepTimes[i]);
      const b = j < n ? x(this.stepTimes[j]) : x1;
      if (b >= 0 && a <= W) {
        g.fillStyle = COLORS[st] ?? COLORS['not computed'];
        g.fillRect(a, top, b - a, sh);
        if (st === 'unknown') this.hatch(g, a, b, top, sh, x0, dpr);
      }
      if (j < n) {
        const bx = x(this.stepTimes[j]);
        if (bx >= -1 && bx <= W + 1) {
          g.fillStyle = '#FFFFFF';
          g.fillRect(bx - 0.5, top, 1, sh);
        }
      }
      i = j;
    }
    // 1 pt Outline border around the day's strip.
    g.strokeStyle = '#5B6875';
    g.lineWidth = 1;
    g.strokeRect(x0 + 0.5, top + 0.5, x1 - x0 - 1, sh - 1);
    // Hour ticks and labels.
    g.fillStyle = '#4A5866';
    const fs = smallFont();
    g.font = `600 ${fs.size}px 'Atkinson Hyperlegible Next Variable', 'Atkinson Hyperlegible Next', sans-serif`;
    g.textRendering = 'geometricPrecision';
    g.textAlign = 'center';
    g.textBaseline = 'top';
    for (let t = this.day.start; t < this.day.end; t += HOUR) {
      const tx = x(t);
      if (tx < -30 || tx > W + 30) continue;
      g.fillRect(tx - 0.75, 28, 1.5, 6);
      g.fillText(String(wallOf(t, this.zone).hour), tx, 36 + (fs.lineHeight - fs.size) / 2);
    }
    g.restore();
  }

  /** Hatch stripes (UI-35), measured from the top-left corner of the day's first step. */
  private hatch(g: CanvasRenderingContext2D, a: number, b: number, top: number, h: number, x0: number, dpr: number): void {
    g.save();
    g.beginPath();
    g.rect(a, top, b - a, h);
    g.clip();
    g.fillStyle = '#66717D';
    const unit = 1 / dpr;
    for (let yy = 0; yy < h; yy++) {
      // Points (x, y) with (⌊x⌋ + ⌊y⌋) mod 8 < 2, x from x0, y from the strip's top.
      const startK = Math.floor((a - x0 - 8) / 8);
      for (let k = startK; x0 + k * 8 - yy < b + 8; k++) {
        const sx = x0 + k * 8 - yy; // first x of the run where (x + y) ≡ 0 (mod 8)
        g.fillRect(sx, top + yy, 2, 1 + unit * 0);
      }
    }
    g.restore();
  }
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** The Small role's size and line height at the browser's text size (UI-36, UI-47). */
export function smallFont(): { size: number; lineHeight: number } {
  const root = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const size = root * 0.75;
  return { size, lineHeight: Math.round(size * 1.3) };
}
