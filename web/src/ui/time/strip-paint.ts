/**
 * Draws the time tape (UI-19): the strip coloured per step (UI-34, UI-35), the hour ticks and their
 * labels below it, all moving with the needle's time and clipped at the tape's ends. Beyond the day's
 * steps nothing is drawn, so the panel's Paper shows. One canvas: the labels are clipped with the rest,
 * as UI-19 wants, without being texts that a clipping box cuts off.
 */
import type { Instant } from '../../core/time';
import type { DrawnState } from '../../app/point-states';
import type { HourTick, TapeDay } from './tape-geometry';
import { PT_PER_MS, offsetOf, stepMs, stepTime } from './tape-geometry';

/** UI-33 and UI-34. */
export const COLOURS = {
  sun: '#FFC400',
  shade: '#3A6496',
  night: '#0E1B2C',
  fog: '#E1E6EB',
  hatch: '#66717D',
  slate: '#4A5866',
} as const;

const FILL: Readonly<Record<DrawnState, string>> = {
  sun: COLOURS.sun,
  shade: COLOURS.shade,
  night: COLOURS.night,
  unknown: COLOURS.fog,
  'not computed': COLOURS.fog,
};

export interface TapeLayout {
  /** The tape's width and the needle's x within it, CSS px. */
  readonly width: number;
  readonly needleX: number;
  readonly stripTop: number;
  readonly stripHeight: number;
  readonly tickHeight: number;
  /** The labels' font, e.g. `12px "Atkinson Hyperlegible Next"`, and the top of their line box. */
  readonly labelFont: string;
  readonly labelTop: number;
}

export interface TapeContent {
  readonly tape: TapeDay;
  readonly needle: Instant;
  readonly states: readonly DrawnState[];
  readonly ticks: readonly HourTick[];
}

/**
 * UI-35's hatching for a device-pixel ratio: diagonal Hatch stripes rising to the right, 3 of every
 * 8 px wide, so narrower than the gaps; whole pixels, so that the stripes stay crisp.
 */
export function hatchTile(dpr: number): { size: number; isStripe: (x: number, y: number) => boolean } {
  const size = Math.max(4, Math.round(8 * dpr));
  const stripe = Math.max(1, Math.round(3 * dpr));
  return { size, isStripe: (x, y) => (((x + y) % size) + size) % size < stripe };
}

const patterns = new WeakMap<CanvasRenderingContext2D, { dpr: number; pattern: CanvasPattern | null }>();

function hatchPattern(ctx: CanvasRenderingContext2D, dpr: number): CanvasPattern | null {
  const cached = patterns.get(ctx);
  if (cached?.dpr === dpr) return cached.pattern;
  const tile = hatchTile(dpr);
  const canvas = document.createElement('canvas');
  canvas.width = tile.size;
  canvas.height = tile.size;
  const tctx = canvas.getContext('2d');
  let pattern: CanvasPattern | null = null;
  if (tctx !== null) {
    tctx.fillStyle = COLOURS.hatch;
    for (let y = 0; y < tile.size; y++)
      for (let x = 0; x < tile.size; x++) if (tile.isStripe(x, y)) tctx.fillRect(x, y, 1, 1);
    pattern = ctx.createPattern(canvas, 'repeat');
  }
  patterns.set(ctx, { dpr, pattern });
  return pattern;
}

/** Runs of neighbouring steps of one state, so that no seam shows between them. */
function runs(states: readonly DrawnState[]): { from: number; to: number; state: DrawnState }[] {
  const out: { from: number; to: number; state: DrawnState }[] = [];
  states.forEach((state, k) => {
    const last = out[out.length - 1];
    if (last !== undefined && last.state === state && last.to === k) last.to = k + 1;
    else out.push({ from: k, to: k + 1, state });
  });
  return out;
}

export function paintTape(ctx: CanvasRenderingContext2D, dpr: number, layout: TapeLayout, content: TapeContent): void {
  const { width, needleX, stripTop, stripHeight } = layout;
  const { tape, needle, states, ticks } = content;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const xOf = (at: Instant) => needleX + offsetOf(needle, at);
  const stepWidth = stepMs(tape) * PT_PER_MS;
  const hatch = hatchPattern(ctx, dpr);
  // The hatching is fixed to the strip: its origin is the day's start, on a whole device pixel.
  const origin = Math.round(xOf(tape.day.start) * dpr);
  hatch?.setTransform(new DOMMatrix([1 / dpr, 0, 0, 1 / dpr, origin / dpr, stripTop]));

  for (const run of runs(states)) {
    const x0 = xOf(stepTime(tape, run.from));
    const x1 = x0 + (run.to - run.from) * stepWidth;
    if (x1 < 0 || x0 > width) continue;
    const left = Math.max(x0, -1);
    const right = Math.min(x1, width + 1);
    ctx.fillStyle = FILL[run.state];
    ctx.fillRect(left, stripTop, right - left, stripHeight);
    if (run.state === 'unknown' && hatch !== null) {
      ctx.fillStyle = hatch;
      ctx.fillRect(left, stripTop, right - left, stripHeight);
    }
  }

  ctx.fillStyle = COLOURS.slate;
  ctx.font = layout.labelFont;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const tickTop = stripTop + stripHeight;
  for (const tick of ticks) {
    const x = xOf(tick.at);
    if (x < -40 || x > width + 40) continue;
    // A 1 px tick on a whole device pixel stays sharp.
    const px = (Math.round(x * dpr) + 0.5) / dpr;
    ctx.fillRect(px - 0.5 / dpr, tickTop, Math.max(1, dpr) / dpr, layout.tickHeight);
    ctx.fillText(tick.label, x, layout.labelTop);
  }
}
