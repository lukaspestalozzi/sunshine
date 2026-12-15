// The sun line and the sun symbol at its end (INFO-10, LOOK-1, LOOK-3; D4.11).
//
// - The line runs from the crosshair, the centre of `#map`, towards the sun's azimuth, north up: about a
//   third of the map's shorter side long, stopping before any control. The controls are the floating
//   elements of the map screen (its `.chrome-slot`s that are shown): the line's length is cut where the
//   line, with room for the symbol and a margin, would reach one of them.
// - Solid in sun; dashed in shade, at night too; dotted when unknown or not computed yet (10.3 `style`).
// - The sun symbol is a disc with an Ink edge at the line's end: filled Sun where the badge reads `Sun`,
//   empty for `Shade`, filled Night for `Night`, hatched (LOOK-3) for `Unknown`, Fog for `…`.
// - Readable states (10.3): `style`, `azimuth` (degrees clockwise from north) and `length` (pt from the
//   crosshair's centre to the line's end, the symbol's centre) on `#sun-line`; `fill` on `#sun-symbol`.
// - `#sun-line` is an SVG whose box is the line's own, so that a check of its side finds the line.

import { useSignal } from '@preact/signals';
import type { JSX } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import type { StepState } from '../../core/types.ts';
import { testStates, useApp } from '../look/context.ts';

/** 10.3: `solid` in sun; `dashed` in shade, at night too; `dotted` when unknown or not computed yet. */
const STYLE: Readonly<Record<StepState, 'solid' | 'dashed' | 'dotted'>> = {
  sun: 'solid',
  shade: 'dashed',
  night: 'dashed',
  unknown: 'dotted',
  'not computed': 'dotted',
};

/** 10.3: the symbol's fill by the badge's state. */
const FILL: Readonly<Record<StepState, 'sun' | 'empty' | 'night' | 'hatched' | 'fog'>> = {
  sun: 'sun',
  shade: 'empty',
  night: 'night',
  unknown: 'hatched',
  'not computed': 'fog',
};

const FILL_PAINT: Readonly<Record<'sun' | 'empty' | 'night' | 'hatched' | 'fog', string>> = {
  sun: 'var(--c-sun)',
  empty: 'none',
  night: 'var(--c-night)',
  hatched: 'url(#sun-symbol-hatch)',
  fog: 'var(--c-fog)',
};

/** The symbol's radius, its edge included, in pt. */
export const SYMBOL_RADIUS = 11;
const EDGE = 2;
/** The line's stroke and the Paper halo under it, so that it shows on every map colour. */
const STROKE = 2.5;
const HALO = 5.5;
/** The room kept between the symbol and a control. */
export const CONTROL_MARGIN = 4;

const DASH: Readonly<Record<'solid' | 'dashed' | 'dotted', string | undefined>> = {
  solid: undefined,
  dashed: '8 5',
  dotted: '0.01 6',
};

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** The distance along a ray from (cx, cy) in the direction (dx, dy), of unit length, at which it enters a box;
 *  0 where it starts inside, Infinity where it misses. */
export function entryDistance(cx: number, cy: number, dx: number, dy: number, b: Box): number {
  let near = 0;
  let far = Number.POSITIVE_INFINITY;
  for (const [o, d, lo, hi] of [
    [cx, dx, b.x, b.x + b.w],
    [cy, dy, b.y, b.y + b.h],
  ] as const) {
    if (Math.abs(d) < 1e-12) {
      if (o < lo || o > hi) return Number.POSITIVE_INFINITY;
      continue;
    }
    let t1 = (lo - o) / d;
    let t2 = (hi - o) / d;
    if (t1 > t2) [t1, t2] = [t2, t1];
    near = Math.max(near, t1);
    far = Math.min(far, t2);
    if (near > far) return Number.POSITIVE_INFINITY;
  }
  return near;
}

/** INFO-10: the line's length: a third of the shorter side, cut before every control, with room for the
 *  symbol and a margin. Boxes are in pt of the map view. */
export function sunLineLength(
  view: { readonly widthPt: number; readonly heightPt: number },
  azimuth: number,
  controls: readonly Box[],
): number {
  const full = Math.min(view.widthPt, view.heightPt) / 3;
  const rad = (azimuth * Math.PI) / 180;
  const dx = Math.sin(rad);
  const dy = -Math.cos(rad);
  const cx = view.widthPt / 2;
  const cy = view.heightPt / 2;
  const room = SYMBOL_RADIUS + CONTROL_MARGIN;
  let length = full;
  for (const b of controls) {
    if (b.w <= 0 || b.h <= 0) continue;
    const t = entryDistance(cx, cy, dx, dy, { x: b.x - room, y: b.y - room, w: b.w + 2 * room, h: b.h + 2 * room });
    length = Math.min(length, t);
  }
  return Math.max(0, length);
}

/** The shown floating elements of the map screen, in pt of the map's box. */
function controlBoxes(map: HTMLElement): Box[] {
  const screen = map.parentElement;
  if (screen === null) return [];
  const origin = map.getBoundingClientRect();
  const boxes: Box[] = [];
  for (const slot of screen.querySelectorAll<HTMLElement>('.chrome-slot')) {
    if (slot.hidden || slot.closest('[hidden]') !== null) continue;
    const element = slot.firstElementChild as HTMLElement | null;
    if (element === null) continue;
    const r = element.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    boxes.push({ x: r.left - origin.left, y: r.top - origin.top, w: r.width, h: r.height });
  }
  return boxes;
}

const sameBoxes = (a: readonly Box[], b: readonly Box[]): boolean =>
  a.length === b.length &&
  a.every((x, i) => {
    const y = b[i] as Box;
    return (
      Math.abs(x.x - y.x) < 0.01 &&
      Math.abs(x.y - y.y) < 0.01 &&
      Math.abs(x.w - y.w) < 0.01 &&
      Math.abs(x.h - y.h) < 0.01
    );
  });

export function SunLine(): JSX.Element {
  const { camera, point } = useApp();
  const anchor = useRef<HTMLDivElement>(null);
  const controls = useSignal<readonly Box[]>([]);

  // The controls' boxes, measured again whenever the map screen's layout changes.
  useLayoutEffect(() => {
    const map = anchor.current?.parentElement ?? null;
    const screen = map?.parentElement ?? null;
    if (map === null || screen === null) return;
    const measure = (): void => {
      const next = controlBoxes(map);
      if (!sameBoxes(next, controls.peek())) controls.value = next;
    };
    measure();
    const chrome = screen.querySelector('.chrome') ?? screen;
    const mutations = new MutationObserver((records) => {
      if (records.some((r) => !map.contains(r.target))) measure();
    });
    mutations.observe(chrome, { attributes: true, childList: true, subtree: true, characterData: true });
    const sizes = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    sizes?.observe(map);
    for (const slot of screen.querySelectorAll('.chrome-slot')) sizes?.observe(slot);
    return () => {
      mutations.disconnect();
      sizes?.disconnect();
    };
  }, []);

  const state = point.state.value;
  const azimuth = point.sun.value.azimuth;
  const view = camera.viewSize.value;
  const style = STYLE[state];
  const fill = FILL[state];
  const length = sunLineLength(view, azimuth, controls.value);

  const rad = (azimuth * Math.PI) / 180;
  const cx = view.widthPt / 2;
  const cy = view.heightPt / 2;
  const ex = cx + length * Math.sin(rad);
  const ey = cy - length * Math.cos(rad);
  const pad = HALO / 2;
  const left = Math.min(cx, ex) - pad;
  const top = Math.min(cy, ey) - pad;
  const width = Math.abs(ex - cx) + 2 * pad;
  const height = Math.abs(ey - cy) + 2 * pad;
  const dash = DASH[style];
  const size = 2 * SYMBOL_RADIUS;

  return (
    <>
      <div ref={anchor} hidden aria-hidden="true" />
      <svg
        data-testid="sun-line"
        aria-hidden="true"
        width={width}
        height={height}
        style={{ position: 'absolute', left: `${left}px`, top: `${top}px`, overflow: 'visible', pointerEvents: 'none' }}
        {...testStates({ style, azimuth, length: Math.round(length * 100) / 100 })}
      >
        <line
          x1={cx - left}
          y1={cy - top}
          x2={ex - left}
          y2={ey - top}
          stroke-linecap="round"
          stroke-dasharray={dash}
          style={{ stroke: 'var(--c-paper)', strokeWidth: HALO, opacity: 0.8 }}
        />
        <line
          x1={cx - left}
          y1={cy - top}
          x2={ex - left}
          y2={ey - top}
          stroke-linecap="round"
          stroke-dasharray={dash}
          style={{ stroke: 'var(--c-ink)', strokeWidth: STROKE }}
        />
      </svg>
      <svg
        data-testid="sun-symbol"
        aria-hidden="true"
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        style={{
          position: 'absolute',
          left: `${ex - SYMBOL_RADIUS}px`,
          top: `${ey - SYMBOL_RADIUS}px`,
          pointerEvents: 'none',
        }}
        {...testStates({ fill })}
      >
        <defs>
          <pattern
            id="sun-symbol-hatch"
            patternUnits="userSpaceOnUse"
            width="8"
            height="8"
            patternTransform="rotate(45)"
          >
            <rect width="8" height="8" style={{ fill: 'var(--c-fog)' }} />
            <rect width="2" height="8" style={{ fill: 'var(--c-hatch)' }} />
          </pattern>
        </defs>
        <circle
          cx={SYMBOL_RADIUS}
          cy={SYMBOL_RADIUS}
          r={SYMBOL_RADIUS - EDGE / 2}
          style={{ fill: FILL_PAINT[fill], stroke: 'var(--c-ink)', strokeWidth: EDGE }}
        />
      </svg>
    </>
  );
}
