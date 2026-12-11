/**
 * The time tape (TIME-8 to TIME-12, UI-19, UI-46, WEB-11): the selected day's strip under a fixed
 * needle, 70 pt per hour. Drag, fling and tap select steps (TIME-10); a change from elsewhere moves
 * the scale at once (TIME-10, TIME-11); the Left and Right keys are `Earlier` and `Later` (TIME-12).
 *
 * The tests read the drawn states from attributes (UI-54): `#time-tape-strip[data-steps]`,
 * `#time-tape[data-hour-labels]` and `#time-tape-needle[data-time]`, and the strip's geometry and
 * every change of the selected time through the probe (STEPS.md 4.6 item 10).
 */
import { batch, useComputed, useSignal, useSignalEffect } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import type { Instant } from '../../core/time';
import { clockText } from '../../core/time';
import { useApp } from '../context';
import { paintTape } from './strip-paint';
import { tapeAdjustment } from './tape-keys';
import type { TapeDay } from './tape-geometry';
import {
  clampToSteps,
  hourTicks,
  nearestStep,
  offsetOf,
  stepMs,
  stepPosition,
  stepTime,
  steps,
  stepsPassed,
  timeAtOffset,
  PT_PER_MS,
} from './tape-geometry';
import type { Motion, Sample } from './tape-motion';
import { easeOut, flingDurationMs, releaseVelocity, runMotion, FLING_TIME_CONSTANT_S } from './tape-motion';

/** UI-45: a tap moves at most this far and lasts at most this long (real time). */
const TAP_SLOP_PT = 10;
const TAP_MAX_MS = 500;
/** The strip's height and the ticks below it, as panel.css draws them; the labels' line follows (UI-19). */
const STRIP_HEIGHT = 28;
const TICK_HEIGHT = 6;
const LABEL_GAP = 1;

interface Gesture {
  readonly pointerId: number;
  readonly startX: number;
  readonly startNeedle: Instant;
  readonly downAt: number;
  readonly samples: Sample[];
  maxSlop: number;
  /** The fractional step position the selected time stands for, from which passed steps are walked. */
  from: number;
}

function rootFontPx(): number {
  return parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
}

/** Outside the typed attributes: see the tape's control below. */
const SLIDER_ROLE = { role: 'slider' } as Record<string, string>;

export function TimeTape() {
  const app = useApp();
  const { time, point, ports } = app;
  const rootRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  /** The needle's time while a gesture or a fling holds it; null: it rests on the selected time. */
  const held = useSignal<Instant | null>(null);
  const width = useSignal(0);
  const height = useSignal(0);
  const fontPx = useSignal(16);
  const fontsReady = useSignal(0);
  const gesture = useRef<Gesture | null>(null);
  const motion = useRef<Motion | null>(null);

  const tape = useComputed<TapeDay>(() => ({ day: time.day.value, stepMinutes: time.stepMinutes.value }));
  // TIME-11: at rest the needle shows the selected time where it is, a time after the last step at it.
  const needle = useComputed(() => held.value ?? clampToSteps(tape.value, time.selected.value));
  const ticks = useComputed(() => hourTicks(time.day.value, time.zone));
  const stripJson = useComputed(() => {
    const { steps: starts, states } = point.strip.value;
    const s = stepMs(tape.value);
    return JSON.stringify(starts.map((t, k) => [t, t + s, states[k] ?? 'not computed']));
  });

  /** Selects every step that the needle passes on its way to its nearest step (TIME-10). */
  function follow(g: Gesture, at: Instant): void {
    const t = tape.peek();
    const target = nearestStep(t, at);
    const passed = stepsPassed(g.from, target);
    if (passed.length > 0) {
      batch(() => {
        for (const k of passed) time.select(stepTime(t, k));
      });
      g.from = target;
    }
  }

  function geometry(): { left: number; top: number; width: number; height: number } | null {
    const strip = stripRef.current;
    if (strip === null) return null;
    const r = strip.getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, height: r.height };
  }

  // The seam's geometry of the strip (STEPS.md 3.5, 4.6): where an instant of the selected day lies now.
  useEffect(() => {
    if (!ports.probe.active) return;
    ports.probe.provide({
      tapePointAt: (t: number) => {
        const day = time.day.peek();
        const g = geometry();
        if (g === null || t < day.start || t >= day.end) return null;
        return { x: g.left + g.width / 2 + offsetOf(needle.peek(), t), y: g.top + g.height / 2 };
      },
    });
  }, []);

  // The canvas follows the tape's size and the text size (UI-47: the labels grow, the scale does not).
  useEffect(() => {
    const root = rootRef.current;
    if (root === null) return;
    const measure = () => {
      batch(() => {
        width.value = root.clientWidth;
        height.value = root.clientHeight;
        fontPx.value = rootFontPx();
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    // The labels are drawn in the app's typeface once it has loaded (UI-36).
    void ports.work
      .track('tape: fonts', document.fonts.load(`${Math.round(0.75 * rootFontPx())}px "Atkinson Hyperlegible Next"`))
      .then(
        () => (fontsReady.value += 1),
        () => undefined,
      );
    return () => observer.disconnect();
  }, []);

  useSignalEffect(() => {
    const canvas = canvasRef.current;
    const w = width.value;
    const h = height.value;
    void fontsReady.value;
    const labelPx = Math.round(0.75 * fontPx.value);
    if (canvas === null || w <= 0 || h <= 0) return;
    const dpr = window.devicePixelRatio || 1;
    const cw = Math.round(w * dpr);
    const ch = Math.round(h * dpr);
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    const ctx = canvas.getContext('2d');
    if (ctx === null) return;
    paintTape(
      ctx,
      dpr,
      {
        width: w,
        needleX: w / 2,
        stripTop: 0,
        stripHeight: STRIP_HEIGHT,
        tickHeight: TICK_HEIGHT,
        labelFont: `${labelPx}px "Atkinson Hyperlegible Next", sans-serif`,
        labelTop: STRIP_HEIGHT + TICK_HEIGHT + LABEL_GAP,
      },
      { tape: tape.value, needle: needle.value, states: point.strip.value.states, ticks: ticks.value },
    );
  });

  // The tape reads its gestures from pointer events. Left to itself, Chromium also makes a scroll
  // fling of a fast touch release (touch-action does not stop that), and the next tap anywhere then
  // only stops that fling and makes no click: Now right after a tape fling did nothing.
  useEffect(() => {
    const root = rootRef.current;
    if (root === null) return;
    const consume = (event: TouchEvent) => event.preventDefault();
    root.addEventListener('touchstart', consume, { passive: false });
    return () => root.removeEventListener('touchstart', consume);
  }, []);

  // A hidden page draws no frames: a running fling jumps to its end (architecture section 3).
  useSignalEffect(() => {
    if (!app.visible.value) motion.current?.finish();
  });
  useEffect(() => () => motion.current?.cancel(), []);

  function onPointerDown(event: PointerEvent) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (gesture.current !== null) return;
    // A touch on a flinging tape stops it where it is, as a scrolling list does.
    motion.current?.cancel();
    motion.current = null;
    const start = needle.peek();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    gesture.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startNeedle: start,
      downAt: event.timeStamp,
      samples: [{ t: event.timeStamp, x: event.clientX }],
      maxSlop: 0,
      from: stepPosition(tape.peek(), start),
    };
    held.value = start;
  }

  function onPointerMove(event: PointerEvent) {
    const g = gesture.current;
    if (g === null || event.pointerId !== g.pointerId) return;
    const dx = event.clientX - g.startX;
    g.maxSlop = Math.max(g.maxSlop, Math.abs(dx));
    g.samples.push({ t: event.timeStamp, x: event.clientX });
    if (g.samples.length > 64) g.samples.splice(0, g.samples.length - 64);
    // The scale follows the finger: dragging to the left brings later times under the needle.
    const at = clampToSteps(tape.peek(), timeAtOffset(g.startNeedle, -dx));
    held.value = at;
    follow(g, at);
  }

  function endGesture(): void {
    gesture.current = null;
    held.value = null;
  }

  function onPointerUp(event: PointerEvent) {
    const g = gesture.current;
    if (g === null || event.pointerId !== g.pointerId) return;
    const t = tape.peek();
    if (g.maxSlop < TAP_SLOP_PT && event.timeStamp - g.downAt <= TAP_MAX_MS) {
      // TIME-10: a tap selects the step nearest to the time under the tapped point.
      const r = (event.currentTarget as HTMLElement).getBoundingClientRect();
      const tapped = timeAtOffset(g.startNeedle, event.clientX - (r.left + r.width / 2));
      batch(() => {
        time.select(stepTime(t, nearestStep(t, tapped)));
        endGesture();
      });
      return;
    }
    const velocity = releaseVelocity(g.samples, event.timeStamp);
    const at = held.peek() ?? g.startNeedle;
    if (velocity === 0) {
      // A drag ends with the needle on the selected step.
      batch(() => {
        follow(g, at);
        endGesture();
      });
      return;
    }
    fling(g, at, velocity);
  }

  /** TIME-10: the scale moves on, slows down and stops on a step, never turning back. */
  function fling(g: Gesture, from: Instant, velocity: number): void {
    const t = tape.peek();
    const natural = from - (velocity * FLING_TIME_CONSTANT_S) / PT_PER_MS;
    // The first step ahead of the needle in the direction of the fling: it stops there at the latest.
    const position = stepPosition(t, from);
    const last = steps(t) - 1;
    const ahead = Math.min(Math.max(velocity < 0 ? Math.ceil(position) : Math.floor(position), 0), last);
    let target = nearestStep(t, natural);
    target = velocity < 0 ? Math.max(target, ahead) : Math.min(target, ahead);
    const to = stepTime(t, target);
    const durationMs = flingDurationMs((to - from) * PT_PER_MS, Math.abs(velocity));
    gesture.current = null;
    motion.current = runMotion(
      ports.work,
      'tape: fling',
      durationMs,
      (u) => {
        const at = from + (to - from) * easeOut(u);
        held.value = at;
        follow(g, at);
      },
      () => {
        batch(() => {
          follow(g, to);
          held.value = null;
        });
        motion.current = null;
      },
    );
  }

  function onPointerCancel(event: PointerEvent) {
    const g = gesture.current;
    if (g === null || event.pointerId !== g.pointerId) return;
    batch(() => {
      follow(g, held.peek() ?? g.startNeedle);
      endGesture();
    });
  }

  function onKeyDown(event: KeyboardEvent) {
    const adjustment = tapeAdjustment(event);
    if (adjustment === undefined) return;
    if (adjustment === 'earlier') time.earlier();
    else time.later();
    event.preventDefault();
  }

  const t = tape.value;
  const lastIndex = steps(t) - 1;
  const selected = time.selected.value;
  const clock = clockText(time.zone, selected);
  return (
    <div
      ref={rootRef}
      class="time-tape"
      data-testid="time-tape"
      data-hour-labels={ticks.value.map((tick) => tick.label).join(' ')}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
    >
      <canvas ref={canvasRef} class="tape-canvas" aria-hidden="true" />
      <div ref={stripRef} class="tape-strip" data-testid="time-tape-strip" data-steps={stripJson.value} />
      <div class="tape-needle" data-testid="time-tape-needle" data-time={String(needle.value)} aria-hidden="true">
        <span class="tape-needle-marker" />
      </div>
      {/* TIME-12, UI-46: the adjustable control over the whole tape. A native field carries the value
          `HH:mm` as its own value too: Chromium's accessibility tree gives a slider's value text
          only from a field's value, not from aria-valuetext alone. Touch goes to the tape below. */}
      <input
        class="tape-control"
        type="text"
        // ARIA in HTML allows no slider role on a text field; Chromium honours it all the same.
        {...SLIDER_ROLE}
        readOnly
        inputMode="none"
        autoComplete="off"
        spellcheck={false}
        aria-label="Timeline"
        aria-valuemin={0}
        aria-valuemax={lastIndex}
        aria-valuenow={Math.min(Math.max(stepPosition(t, selected), 0), lastIndex)}
        aria-valuetext={clock}
        value={clock}
        onKeyDown={onKeyDown}
      />
    </div>
  );
}
