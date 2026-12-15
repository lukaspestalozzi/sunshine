// The time tape: the strip of the selected day under a fixed needle in the middle (INFO-5, SITE-4,
// LOOK-5; D4.11, D8 decisions 6 and 10). The mechanics are `tape-gestures.ts`.
//
// - `#time-tape` is a `role="slider"` named `Timeline` whose value text is the selected time `HH:mm`, and
//   whose accessible description names its actions with their keys: `Earlier (Left), Later (Right)`.
// - The day's box spans the selected day linearly, from the start of its first step to the end of its
//   last, and moves under the needle; `#time-tape` clips it. In it, the strip's place: `TapeStrip`
//   (package 26) renders `#time-tape-strip` as the one child of a grid cell, which stretches it over the
//   whole box of the place; and the hour ticks with their labels.
// - The needle `#time-tape-needle` is centred in the tape.
// - Readable states (10.3): `needle-time` (the exact time under the needle, to the second) and
//   `hour-labels` (the day's labels as a JSON list).

import { useComputed } from '@preact/signals';
import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import { dayWindow, formatClock } from '../../core/time.ts';
import type { Instant } from '../../core/types.ts';
import { isoInstant, testStates, useApp } from '../look/context.ts';
import { TapeStrip } from './TapeStrip.tsx';
import {
  createTapeController,
  hourTicks,
  labelShown,
  needleFor,
  stepNear,
  stripWidth,
  type TapeDay,
  timeAt,
  xOf,
} from './tape-gestures.ts';

/** D8 decision 10: the actions of the tape and their keys, as its accessible description names them. */
const ACTIONS = 'Earlier (Left), Later (Right)';

const roundToSecond = (t: Instant): Instant => Math.round(t / 1000) * 1000;

export function TimeTape(): JSX.Element {
  const { platform, selection } = useApp();
  const day = useComputed<TapeDay>(() => ({ steps: selection.steps.value, stepMin: selection.stepMin.value }));
  const box = useRef<HTMLDivElement>(null);

  const tape = useMemo(
    () =>
      createTapeController({
        clock: platform.clock,
        reducedMotion: () => platform.env.reducedMotion(),
        day: () => day.peek(),
        time: () => selection.time.peek(),
        setTime: (t) => selection.setTime(t),
      }),
    [],
  );
  // A running fling ends with the tape.
  useEffect(() => () => tape.stop(), []);
  // A new day (a date, a zone or a step size) ends a gesture: the needle goes to the selected time.
  useEffect(() => {
    void day.value;
    return () => tape.stop();
  }, [day.value]);

  const d = day.value;
  const time = selection.time.value;
  const zone = selection.zone.value;
  const date = selection.date.value;
  const needle = tape.moving.value ?? needleFor(time, d);
  const ticks = useMemo(() => hourTicks(dayWindow(date, zone), zone), [date, zone]);
  const index = Math.max(0, d.steps.indexOf(stepNear(time, d)));

  /** The instant that the strip draws at a horizontal position of the window. */
  const timeAtClientX = (x: number): Instant => {
    const element = box.current;
    if (element === null) return time;
    return timeAt(x - element.getBoundingClientRect().left, d);
  };

  const onPointerDown = (event: PointerEvent): void => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const element = event.currentTarget as HTMLElement;
    element.setPointerCapture?.(event.pointerId);
    tape.down(event.pointerId, event.clientX);
  };
  const onPointerMove = (event: PointerEvent): void => tape.move(event.pointerId, event.clientX);
  const onPointerUp = (event: PointerEvent): void => tape.up(event.pointerId, event.clientX, timeAtClientX);
  const onPointerCancel = (event: PointerEvent): void => tape.cancel(event.pointerId);
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'ArrowLeft') tape.step('earlier');
    else if (event.key === 'ArrowRight') tape.step('later');
    else return;
    event.preventDefault();
  };

  // LOOK-5, VIEW-11: an hour label that reaches past an edge of the tape is hidden, not cut off; its tick
  // stays. Checked after every render (the strip moves under the needle) and when the tape or a label
  // changes size (the window, the text size, the fonts).
  const tapeRef = useRef<HTMLDivElement>(null);
  const fitLabels = useRef((): void => {});
  fitLabels.current = (): void => {
    const element = tapeRef.current;
    if (element === null) return;
    const own = element.getBoundingClientRect();
    const left = own.left + element.clientLeft;
    const span = { left, right: left + element.clientWidth };
    for (const label of element.querySelectorAll<HTMLElement>('[data-tape-label]')) {
      const r = label.getBoundingClientRect();
      label.style.visibility = labelShown({ left: r.left, right: r.right }, span) ? '' : 'hidden';
    }
  };
  useLayoutEffect(() => fitLabels.current());
  useLayoutEffect(() => {
    const element = tapeRef.current;
    if (element === null || typeof ResizeObserver === 'undefined') return;
    const resized = new ResizeObserver(() => fitLabels.current());
    resized.observe(element);
    for (const label of element.querySelectorAll('[data-tape-label]')) resized.observe(label);
    return () => resized.disconnect();
  }, [ticks]);

  const offset = xOf(needle, d);
  const description = { 'aria-description': ACTIONS };
  return (
    <div
      ref={tapeRef}
      data-testid="time-tape"
      role="slider"
      aria-label="Timeline"
      aria-valuemin={0}
      aria-valuemax={Math.max(0, d.steps.length - 1)}
      aria-valuenow={index}
      aria-valuetext={formatClock(time, zone)}
      aria-orientation="horizontal"
      title={ACTIONS}
      {...description}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onLostPointerCapture={onPointerCancel}
      onKeyDown={onKeyDown}
      style={{
        position: 'relative',
        height: '3.5rem',
        minHeight: '48px',
        overflow: 'hidden',
        touchAction: 'none',
        userSelect: 'none',
        cursor: 'grab',
        borderRadius: '0.5rem',
        background: 'var(--c-paper)',
        boxShadow: 'inset 0 0 0 0.0625rem var(--c-slate)',
      }}
      {...testStates({
        'needle-time': isoInstant(roundToSecond(needle)),
        'hour-labels': JSON.stringify(ticks.map((t) => t.label)),
      })}
    >
      <div
        ref={box}
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          left: `calc(50% - ${offset}px)`,
          width: `${stripWidth(d)}px`,
        }}
      >
        {ticks.map((tick) => {
          const x = xOf(tick.at, d);
          return (
            <span key={tick.at}>
              <span
                style={{
                  position: 'absolute',
                  left: `${x}px`,
                  top: '1.25rem',
                  width: '1px',
                  height: '0.375rem',
                  background: 'var(--c-ink)',
                }}
              />
              <span
                data-tape-label=""
                style={{
                  position: 'absolute',
                  left: `${x}px`,
                  top: '0.0625rem',
                  transform: 'translateX(-50%)',
                  fontSize: 'var(--text-min)',
                  lineHeight: '1.25rem',
                  color: 'var(--c-ink)',
                  whiteSpace: 'nowrap',
                }}
              >
                {tick.label}
              </span>
            </span>
          );
        })}
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: '1.625rem',
            bottom: '0.375rem',
            display: 'grid',
          }}
        >
          <TapeStrip />
        </div>
      </div>
      <div
        data-testid="time-tape-needle"
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          left: 'calc(50% - 1px)',
          width: '2px',
          background: 'var(--c-ink)',
          pointerEvents: 'none',
        }}
      />
    </div>
  );
}
