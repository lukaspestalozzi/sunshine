import { computed, effect, type ReadonlySignal, signal } from '@preact/signals';
import { edgeAt, NOT_LOOKED_AT, type PathPoint, pathOf, ridgeOf } from '../core/picture';
import { daylight, type Interval, shownSpan, sunEvents } from '../core/sun';
import type { Sun } from '../state/sun';
import { selectedTime } from '../state/time';
import { selectedLocation } from '../state/view';
import { ground, labelHeight, labelWidth, panelSize, safeWidth } from './ground';
import { layout } from './layout';
import { reducedMotion } from './motion';

/** The path keeps this distance from both edges; the ridge runs to them (DESIGN.md). */
const PAD = 14;
const LABEL_PAD = 6;
/** From the middle of the crosshair to the sun's time beside it, at least. */
const BESIDE_CROSSHAIR = 16;
/** The flat band where the terrain is unknown. */
const BAND = 26;
/** LOOK-4 allows 300 ms. */
const CHANGE_MS = 250;

/** The ridge as it is drawn, in pt above the line of 0°, one height for every pt of the width. */
interface Drawn {
  readonly heights: Float64Array;
  /** Pt per degree, for the path and the ridge. */
  readonly scale: number;
}

/** The ridge with the sun's path (INFO-5), in pt: x from the left edge of the panel, y from the line of 0° upwards negative. */
export function drawPicture({ day, events, place, parts }: Pick<Sun, 'day' | 'events' | 'place' | 'parts'>) {
  const width = computed(() => panelSize.value.width);
  /** Where the span starts and ends. */
  const across = computed(() => ({ left: safeWidth.value.left + PAD, right: safeWidth.value.right - PAD }));
  const span = computed(() => shownSpan(day.value, events.value));

  /** The terrain of the last place in degrees, over its own day. */
  const ridge = computed(() => {
    if (!place.value || !width.value) return null;
    const { position, skyline } = place.value;
    const own = shownSpan(day.value, sunEvents(day.value, position));
    const instants = Array.from({ length: Math.ceil(width.value) + 1 }, (_, x) => clamp(instantAt(x, own, across.value), own));
    return ridgeOf(instants, position, skyline);
  });
  const paths = computed(() => daylight(day.value, selectedLocation.value).map((one) => pathOf(one, selectedLocation.value)));
  const scale = computed(() => {
    const { arc, perDegree } = ground.value;
    let top = 0;
    for (const { angle } of paths.value.flat()) top = Math.max(top, angle);
    for (const angle of ridge.value ?? []) if (angle > top) top = angle;
    return Math.min(perDegree, arc / top);
  });
  const target = computed((): Drawn => {
    const angles = ridge.value ?? new Float64Array(Math.ceil(width.value) + 1);
    const heightOf = (angle: number) => (Number.isNaN(angle) ? BAND : Math.max(0, angle * scale.value));
    return { heights: angles.map(heightOf), scale: scale.value };
  });
  const drawn = followShape(target, ridge);

  const land = computed(() => `${outline(drawn.value.heights)}V${ground.value.hoursHeight + 1}H0Z`);
  const line = (points: readonly PathPoint[]) =>
    points
      .map(({ instant, angle }, i) => {
        const y = angle * drawn.value.scale;
        return `${i ? 'L' : 'M'}${round(xOf(instant, span.value, across.value))} ${round(-y)}`;
      })
      .join('');

  /** What lies between a path and the line of 0°. */
  const area = (points: readonly PathPoint[]) => {
    const first = xOf((points[0] as PathPoint).instant, span.value, across.value);
    return `${line(points)}V0H${round(first)}Z`;
  };

  /** The sun's place. A time outside the span puts it at the nearer end. */
  const sun = computed(() => {
    const instant = clamp(selectedTime.value, span.value);
    const x = xOf(instant, span.value, across.value);
    const y = -edgeAt(instant, selectedLocation.value) * drawn.value.scale;
    const ridgeTop = -heightAt(drawn.value, x);
    const labelTop = Math.min(y - 10, ridgeTop) - labelHeight.value;
    const [first, last] = [safeWidth.value.left + LABEL_PAD, safeWidth.value.right - LABEL_PAD - labelWidth.value];
    const left = x - labelWidth.value / 2;
    // In a very low window with large text, the time comes as high as the crosshair. It stands beside it then (VIEW-7).
    const crosshair = { x: width.value / 2, y: layout.value.crosshairTop - ground.value.zero };
    const isBeside =
      labelTop < crosshair.y + BESIDE_CROSSHAIR &&
      labelTop + labelHeight.value > crosshair.y - BESIDE_CROSSHAIR &&
      Math.abs(x - crosshair.x) < labelWidth.value / 2 + BESIDE_CROSSHAIR;
    const free = isBeside ? crosshair.x - BESIDE_CROSSHAIR - labelWidth.value : last;
    return { x, y, labelTop, labelLeft: Math.max(first, Math.min(free, last, left)) };
  });

  return {
    span,
    sun,
    /** The outline of the ridge from edge to edge, without the night of a day that is shown whole. */
    ridge: computed(() => {
      const angles = ridge.value;
      return angles ? outline(drawn.value.heights, (x) => angles[x] !== NOT_LOOKED_AT) : '';
    }),
    land,
    /** All below the ridge and the path. */
    reach: computed(() => land.value + paths.value.map(area).join('')),
    /** The bands where the terrain is unknown. */
    unknown: computed(() => bands(ridge.value)),
    path: computed(() => paths.value.map(line).join('')),
    lit: computed(() => parts.value.map((one) => line(pathOf(one, selectedLocation.value)))),
    xOf: (instant: number) => xOf(instant, span.value, across.value),
    instantAt: (x: number) => instantAt(x, span.peek(), across.peek()),
    /** How high the ridge or the path stands at `x`. */
    heightAt: (x: number) => {
      const instant = clamp(instantAt(x, span.value, across.value), span.value);
      return Math.max(heightAt(drawn.value, x), edgeAt(instant, selectedLocation.value) * drawn.value.scale);
    },
  };
}
export type Picture = ReturnType<typeof drawPicture>;

/** Another ridge takes its shape in a short motion (LOOK-4). Every other change is there at once. */
function followShape(target: ReadonlySignal<Drawn>, ridge: ReadonlySignal<unknown>): ReadonlySignal<Drawn> {
  const drawn = signal(target.peek());
  let before = ridge.peek();
  let from = drawn.peek();
  /** When the running motion began. */
  let since: number | null = null;
  const step = () => {
    if (since === null) return;
    const to = target.peek();
    const progress = (performance.now() - since) / CHANGE_MS;
    if (progress >= 1 || from.heights.length !== to.heights.length) {
      since = null;
      drawn.value = to;
      return;
    }
    const share = 1 - (1 - progress) ** 3;
    const mix = (a: number, b: number) => a + (b - a) * share;
    drawn.value = {
      heights: to.heights.map((height, x) => mix(from.heights[x] as number, height)),
      scale: mix(from.scale, to.scale),
    };
    requestAnimationFrame(step);
  };
  effect(() => {
    const to = target.value;
    const isNew = ridge.value !== before;
    before = ridge.value;
    if (isNew && !reducedMotion.matches && drawn.peek().heights.length === to.heights.length) {
      from = drawn.peek();
      const isRunning = since !== null;
      since = performance.now();
      if (!isRunning) requestAnimationFrame(step);
    } else if (since === null) {
      drawn.value = to;
    }
  });
  return drawn;
}

const clamp = (instant: number, { start, end }: Interval) => Math.min(end, Math.max(start, instant));
const round = (value: number) => Math.round(value * 10) / 10;
interface Across {
  readonly left: number;
  readonly right: number;
}
const xOf = (instant: number, { start, end }: Interval, { left, right }: Across) =>
  left + ((instant - start) / (end - start)) * (right - left);
const instantAt = (x: number, { start, end }: Interval, { left, right }: Across) =>
  start + ((x - left) / (right - left)) * (end - start);
const heightAt = ({ heights }: Drawn, x: number) =>
  heights[Math.min(heights.length - 1, Math.max(0, Math.round(x)))] as number;

const outline = (heights: Float64Array, isDrawn = (_x: number) => true) => {
  let path = '';
  for (let x = 0; x < heights.length; x++) {
    if (isDrawn(x)) path += `${x && isDrawn(x - 1) ? 'L' : 'M'}${x} ${round(-(heights[x] as number))}`;
  }
  return path;
};

function bands(angles: Float64Array | null): string {
  let path = '';
  let since: number | null = null;
  for (let x = 0; x <= (angles?.length ?? 0); x++) {
    const isUnknown = Number.isNaN(angles?.[x]);
    if (isUnknown) since ??= x;
    else if (since !== null) {
      path += `M${since} 0V${-BAND}H${x - 1}V0Z`;
      since = null;
    }
  }
  return path;
}
