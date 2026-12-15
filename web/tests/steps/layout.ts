// The layout and drawing checks (openspec/STEPS.md 6.11): steps 124 to 140, 226 to 230, 232, 233
// and 250. Package 12.
//
// Every check reads the page once, after the runner's wait for idle, and compares as 3.8 says:
// sizes, distances and edges within ±0.5 pt unless the step gives a tolerance; colours exactly unless
// the step gives a tolerance or its row says ±8 per channel. The boxes are those of
// `harness/boxes.ts` (visible bounds, touch targets, the safe area; how each is read is written
// there), the pixels those of `harness/pixels.ts`, the colours those of `harness/contrast.ts`, the
// typefaces those of `harness/fonts.ts`. No step here needs Chromium: each is available in every
// engine.

import { readdirSync } from 'node:fs';
import path from 'node:path';
import {
  type Box,
  bottom,
  boxText,
  distance,
  EDGE_TOLERANCE,
  edge,
  type Floating,
  gapOn,
  grow,
  intersect,
  overlap,
  right,
  type ScrollPart,
  type Side,
} from '../harness/boxes.ts';
import { colourWithin, within, withinPercent } from '../harness/compare.ts';
import { contrastRatio } from '../harness/contrast.ts';
import { charText, missingCharacters } from '../harness/fonts.ts';
import {
  alternatives,
  arg,
  args,
  colour,
  label,
  num,
  optionals,
  point,
  type Target,
  type Tolerance,
  targetList,
  targetText,
  tolerance,
} from '../harness/params.ts';
import { differ, hatchingDifference, hex, pixelAt, pixelOfPoint, pointOfPixel } from '../harness/pixels.ts';
import { defineStep } from '../harness/registry.ts';
import { WEB } from '../harness/vocabulary.ts';
import type { World } from '../harness/world.ts';

// --- helpers ---------------------------------------------------------------------------------------

/** A size or an edge against its expected value: ±0.5 pt, or the step's tolerance in pt or in % (3.8). */
function sizeWithin(actual: number, expected: number, written: Tolerance | null): boolean {
  if (written === null) return within(actual, expected, EDGE_TOLERANCE);
  if (written.unit === '%') return withinPercent(actual, expected, written.value);
  if (written.unit !== 'pt')
    throw new Error(`a size takes a tolerance in pt or %, not (±${written.value} ${written.unit})`);
  return within(actual, expected, written.value);
}

const optionalTolerance = (call: Parameters<Parameters<typeof defineStep>[1]>[1]): Tolerance | null => {
  const written = args(call, 'tolerance')[0];
  return written === undefined ? null : tolerance(written);
};

const pt = (v: number): string => `${Math.round(v * 100) / 100} pt`;

/** The floating elements of the screen, with what a message needs. */
function named(f: Floating): string {
  return `\`#${f.id}\`${f.docked ? ' (docked: its content)' : ''} at ${boxText(f.bounds)}`;
}

// --- 124 to 127, 226 to 229: boxes and their relations ----------------------------------------------

// 124: {target} lies {side} {target}( at least {n} pt apart)
// Entirely on that side: the gap between the facing edges is at least the n written (0 without it), less the
// ±0.5 pt of an edge.
defineStep(124, async (world, call) => {
  const [first, second] = args(call, 'target').map((t) => world.target(t)) as [Target, Target];
  const side = arg(call, 'side') as Side;
  const apart = args(call, 'n')[0];
  const want = apart === undefined ? 0 : num(apart);
  const a = await world.boxes.of(first);
  const b = await world.boxes.of(second);
  const gap = gapOn(a, side, b);
  if (gap < want - EDGE_TOLERANCE) {
    throw new Error(
      `${targetText(first)} (${boxText(a)}) ${gap < -EDGE_TOLERANCE ? 'does not lie' : `lies only ${pt(gap)}`} ${side} ${targetText(second)} (${boxText(b)})`,
    );
  }
});

// 125: {target} and {target} share their left/right/top/bottom edge
defineStep(125, async (world, call) => {
  const [first, second] = args(call, 'target').map((t) => world.target(t)) as [Target, Target];
  const which = alternatives(call)[0] as 'left' | 'right' | 'top' | 'bottom';
  const a = edge(await world.boxes.of(first), which);
  const b = edge(await world.boxes.of(second), which);
  if (!within(a, b, EDGE_TOLERANCE)) {
    throw new Error(
      `the ${which} edge of ${targetText(first)} is at ${pt(a)}, that of ${targetText(second)} at ${pt(b)}`,
    );
  }
});

// 126: {target} is {n} × {n} pt( {tolerance})
defineStep(126, async (world, call) => {
  const target = world.target(arg(call, 'target'));
  const [w, h] = [num(arg(call, 'n', 0)), num(arg(call, 'n', 1))];
  const b = await world.boxes.of(target);
  const tol = optionalTolerance(call);
  if (!sizeWithin(b.width, w, tol) || !sizeWithin(b.height, h, tol)) {
    throw new Error(`${targetText(target)} is ${pt(b.width).slice(0, -3)} × ${pt(b.height)}`);
  }
});

// 127: {target} is at least {n} × {n} pt to touch
// The touch target as boxes.ts reads it: the border box, grown where a tap outside it still reaches the element.
defineStep(127, async (world, call) => {
  const target = world.target(arg(call, 'target'));
  const [w, h] = [num(arg(call, 'n', 0)), num(arg(call, 'n', 1))];
  const t = await world.boxes.touch(target);
  if (t.width < w - EDGE_TOLERANCE || t.height < h - EDGE_TOLERANCE) {
    throw new Error(`the touch target of ${targetText(target)} is ${boxText(t)}`);
  }
});

// 226: {target} has the bounds noted as {label}( {tolerance})
// The note is the visible bounds that step 221 took with `world.boxes.of`: a box `{ x, y, width, height }`.
defineStep(226, async (world, call) => {
  const target = world.target(arg(call, 'target'));
  const name = label(arg(call, 'label'));
  const noted = world.notes.noted(name) as Partial<Box> | null;
  if (
    noted === null ||
    typeof noted !== 'object' ||
    ![noted.x, noted.y, noted.width, noted.height].every((v) => typeof v === 'number')
  ) {
    throw new Error(`what is noted as \`${name}\` are no bounds`);
  }
  const want = noted as Box;
  const b = await world.boxes.of(target);
  const tol = optionalTolerance(call);
  for (const which of ['left', 'top', 'right', 'bottom'] as const) {
    if (!sizeWithin(edge(b, which), edge(want, which), tol)) {
      throw new Error(`${targetText(target)} is ${boxText(b)}; the bounds noted as \`${name}\` are ${boxText(want)}`);
    }
  }
});

// 227: {target} is {n} pt wide/tall or more/less
defineStep(227, async (world, call) => {
  const target = world.target(arg(call, 'target'));
  const n = num(arg(call, 'n'));
  const [dimension, bound] = alternatives(call) as ['wide' | 'tall', 'more' | 'less'];
  const b = await world.boxes.of(target);
  const size = dimension === 'wide' ? b.width : b.height;
  const ok = bound === 'more' ? size >= n - EDGE_TOLERANCE : size <= n + EDGE_TOLERANCE;
  if (!ok) throw new Error(`${targetText(target)} is ${pt(size)} ${dimension}`);
});

// 228: {target} and {target} are equally wide/tall
defineStep(228, async (world, call) => {
  const [first, second] = args(call, 'target').map((t) => world.target(t)) as [Target, Target];
  const dimension = alternatives(call)[0] as 'wide' | 'tall';
  const size = (b: Box): number => (dimension === 'wide' ? b.width : b.height);
  const a = size(await world.boxes.of(first));
  const b = size(await world.boxes.of(second));
  if (!within(a, b, EDGE_TOLERANCE)) {
    throw new Error(`${targetText(first)} is ${pt(a)} ${dimension}, ${targetText(second)} ${pt(b)}`);
  }
});

// 229: the touch targets of {target-list} do not overlap
// Two touch targets share a point where they overlap by more than the ±0.5 pt of an edge in both directions.
defineStep(229, async (world, call) => {
  const targets = targetList(arg(call, 'target-list')).map((t) =>
    t.kind === 'text' ? world.target(`\`${t.text}\``) : t,
  );
  const boxes: Box[] = [];
  for (const t of targets) boxes.push(await world.boxes.touch(t));
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      if (overlap(boxes[i]!, boxes[j]!)) {
        throw new Error(
          `the touch targets of ${targetText(targets[i]!)} (${boxText(boxes[i]!)}) and ${targetText(targets[j]!)} (${boxText(boxes[j]!)}) overlap`,
        );
      }
    }
  }
});

// --- 128 to 131: the floating elements -------------------------------------------------------------

/** The crosshair's box; the steps about it fail where it is not shown. */
function crosshairOf(box: Box | null): Box {
  if (box === null) throw new Error('`#crosshair` is not shown');
  return box;
}

// 128: the compact/wide layout is shown
// By the row's observable result (D8 decision 2), not by a flag of the app. Compact: the bottom of
// `#sun-panel`'s visible bounds is at the window's bottom edge (±0.5 pt) and `#coordinates-label` and
// `#overlay-toggle` lie entirely above the crosshair's box. Wide: every shown floating element lies entirely
// left of or right of the crosshair's box (±0.5 pt), with at least one on each side.
defineStep(128, async (world, call) => {
  const kind = alternatives(call)[0] as 'compact' | 'wide';
  const screen = await world.boxes.screen();
  const cross = crosshairOf(screen.crosshair);
  const of = (id: string): Floating => {
    const found = screen.floating.find((f) => f.id === id);
    if (found === undefined) throw new Error(`the ${kind} layout is not shown: \`#${id}\` is not shown`);
    return found;
  };
  if (kind === 'compact') {
    const panel = of('sun-panel').drawn;
    if (bottom(panel) < screen.window.height - EDGE_TOLERANCE) {
      throw new Error(
        `the compact layout is not shown: \`#sun-panel\` ends ${pt(screen.window.height - bottom(panel))} above the window's bottom edge`,
      );
    }
    for (const id of ['coordinates-label', 'overlay-toggle']) {
      const f = of(id);
      if (gapOn(f.drawn, 'above', cross) < -EDGE_TOLERANCE) {
        throw new Error(
          `the compact layout is not shown: ${named(f)} does not lie above the crosshair's box (${boxText(cross)})`,
        );
      }
    }
    return;
  }
  let left = 0;
  let rightSide = 0;
  for (const f of screen.floating) {
    if (gapOn(f.drawn, 'left of', cross) >= -EDGE_TOLERANCE) left++;
    else if (gapOn(f.drawn, 'right of', cross) >= -EDGE_TOLERANCE) rightSide++;
    else {
      throw new Error(
        `the wide layout is not shown: \`#${f.id}\` at ${boxText(f.drawn)} lies neither left nor right of the crosshair's box (${boxText(cross)})`,
      );
    }
  }
  if (left === 0 || rightSide === 0) {
    throw new Error(
      `the wide layout is not shown: ${left} floating elements lie left of the crosshair's box and ${rightSide} right of it`,
    );
  }
});

// 129: the floating elements are at least {n} pt apart and do not overlap
// The distance of two boxes is the shortest straight line between them; boxes that overlap are less than 0 pt
// apart. The touch targets overlap where they share more than 0.5 pt in both directions.
defineStep(129, async (world, call) => {
  const n = num(arg(call, 'n'));
  const { floating } = await world.boxes.screen();
  for (let i = 0; i < floating.length; i++) {
    for (let j = i + 1; j < floating.length; j++) {
      const a = floating[i]!;
      const b = floating[j]!;
      const d = distance(a.bounds, b.bounds);
      if (d < n - EDGE_TOLERANCE) {
        throw new Error(`${named(a)} and ${named(b)} are ${d < 0 ? 'overlapping' : `only ${pt(d)} apart`}`);
      }
      if (overlap(a.touch, b.touch)) {
        throw new Error(
          `the touch targets of \`#${a.id}\` (${boxText(a.touch)}) and \`#${b.id}\` (${boxText(b.touch)}) overlap`,
        );
      }
    }
  }
});

// 130: every floating element lies inside the safe area, at least {n} pt from its edges
// The visible bounds at least n pt inside each edge of the safe area, the touch targets inside it, each
// within ±0.5 pt. The docked panel counts by the bounds of its content, also for its touch target.
defineStep(130, async (world, call) => {
  const n = num(arg(call, 'n'));
  const { safeArea, floating } = await world.boxes.screen();
  for (const f of floating) {
    const margins = {
      left: f.bounds.x - safeArea.x,
      top: f.bounds.y - safeArea.y,
      right: right(safeArea) - right(f.bounds),
      bottom: bottom(safeArea) - bottom(f.bounds),
    };
    for (const [side, m] of Object.entries(margins)) {
      if (m < n - EDGE_TOLERANCE) {
        throw new Error(`${named(f)} lies ${pt(m)} from the ${side} edge of the safe area (${boxText(safeArea)})`);
      }
    }
    const inside = intersect(f.touch, safeArea);
    const t = f.touch;
    const out =
      inside === null ||
      t.x < safeArea.x - EDGE_TOLERANCE ||
      t.y < safeArea.y - EDGE_TOLERANCE ||
      right(t) > right(safeArea) + EDGE_TOLERANCE ||
      bottom(t) > bottom(safeArea) + EDGE_TOLERANCE;
    if (out) {
      throw new Error(
        `the touch target of \`#${f.id}\` (${boxText(t)}) reaches out of the safe area (${boxText(safeArea)})`,
      );
    }
  }
});

// 131: no floating element lies within {n} pt of the crosshair's box
defineStep(131, async (world, call) => {
  const n = num(arg(call, 'n'));
  const screen = await world.boxes.screen();
  const cross = crosshairOf(screen.crosshair);
  for (const f of screen.floating) {
    const d = distance(f.bounds, cross);
    if (d < n - EDGE_TOLERANCE) {
      throw new Error(
        `${named(f)} ${d < 0 ? 'overlaps' : `lies ${pt(d)} from`} the crosshair's box (${boxText(cross)})`,
      );
    }
  }
});

// --- 132 to 134, 250: texts and scrolling ----------------------------------------------------------

// 132: no text on the screen is truncated or cut off
// Every text of the screen that is shown: no part of its lines lies outside an element that clips it without
// scrolling (overflow `hidden` or `clip`, which is also how an ellipsis or a clamp hides text), nor outside the
// window where nothing scrolls it into view; no field's value is wider than its field. Inside an element that
// scrolls, a text counts by the scrolling element's box. The texts inside `#debug-box` do not count: its lines
// are what gives way first (VIEW-11). Edges within ±0.5 pt.
defineStep(132, async (world) => {
  const cuts = await world.boxes.cuts();
  if (cuts.length > 0) {
    throw new Error(cuts.map((c) => `\`${c.text}\` in ${c.where} is cut off: ${c.how}`).join('\n'));
  }
});

const scrollsWith = (overflow: string): boolean =>
  overflow === 'auto' || overflow === 'scroll' || overflow === 'overlay';

/** Whether the content of a part is taller than its visible part. */
const taller = (p: ScrollPart): boolean => p.scrollHeight > p.clientHeight;

// 133: the content of {target} does( not) scroll
// The target and the elements inside it that clip their content: it does scroll where one of them scrolls
// (overflow `auto` or `scroll`) and its content is taller than its visible part; it does not where the content
// of each of them fits (none is taller than its visible part).
defineStep(133, async (world, call) => {
  const target = world.target(arg(call, 'target'));
  const not = optionals(call)[0] === true;
  const parts = await world.boxes.scrollParts(target);
  if (not) {
    const over = parts.find(taller);
    if (over !== undefined) {
      throw new Error(
        `the content of ${over.name} is ${over.scrollHeight - over.clientHeight} pt taller than its visible part (overflow ${over.overflowY})`,
      );
    }
    return;
  }
  if (!parts.some((p) => scrollsWith(p.overflowY) && taller(p))) {
    const why = parts.length === 0 ? 'nothing in it clips its content' : 'its content fits';
    throw new Error(`the content of ${targetText(target)} does not scroll: ${why}`);
  }
});

/** The part of a target that scrolls: the first, the target first, that scrolls and is taller than its
 *  visible part; else the first that scrolls. */
function scroller(parts: readonly ScrollPart[], target: Target): ScrollPart {
  const found = parts.find((p) => scrollsWith(p.overflowY) && taller(p)) ?? parts.find((p) => scrollsWith(p.overflowY));
  if (found === undefined) throw new Error(`${targetText(target)} has no part that scrolls`);
  return found;
}

// 134: {target} is scrolled by {n} pt( {tolerance})
// The scroll offset from the top of the target's part that scrolls (as step 133 finds it).
defineStep(134, async (world, call) => {
  const target = world.target(arg(call, 'target'));
  const n = num(arg(call, 'n'));
  const part = scroller(await world.boxes.scrollParts(target), target);
  if (!sizeWithin(part.scrollTop, n, optionalTolerance(call))) {
    throw new Error(`${part.name} is scrolled by ${pt(part.scrollTop)}`);
  }
});

// 250: {target} can/cannot be scrolled
// Read from the page's own rules, which decide what a drag, the wheel and the platform's scroll action do: the
// target or an element inside it can be scrolled where it scrolls on an axis (overflow `auto` or `scroll`) and
// its content is larger than its visible part on that axis. Content that is cut off by `hidden` or `clip`
// cannot be scrolled by the user.
defineStep(250, async (world, call) => {
  const target = world.target(arg(call, 'target'));
  const can = alternatives(call)[0] === 'can';
  const parts = await world.boxes.scrollParts(target);
  const movable = parts.find(
    (p) =>
      (scrollsWith(p.overflowY) && p.scrollHeight > p.clientHeight) ||
      (scrollsWith(p.overflowX) && p.scrollWidth > p.clientWidth),
  );
  if (can && movable === undefined) throw new Error(`${targetText(target)} cannot be scrolled: nothing in it scrolls`);
  if (!can && movable !== undefined) {
    throw new Error(
      `${movable.name} can be scrolled: its content is ${movable.scrollWidth} × ${movable.scrollHeight} pt in ${movable.clientWidth} × ${movable.clientHeight} pt`,
    );
  }
});

// --- 135, 230: pixels ------------------------------------------------------------------------------

/** The point of 3.5 that a step names: the gestures' reading of the points (package 09). */
async function pointOf(world: World, raw: string): Promise<{ x: number; y: number }> {
  return world.gestures.resolve(point(raw));
}

// 135: the pixel at {point} is {colour}( {tolerance})
// The device pixel that holds the point: at 1 pixel per pt the pixel of the whole pt.
defineStep(135, async (world, call) => {
  const at = await pointOf(world, arg(call, 'point'));
  const want = colour(arg(call, 'colour'));
  const written = optionalTolerance(call);
  if (written !== null && written.unit !== 'per channel') {
    throw new Error(`a colour takes a tolerance per channel, not (±${written.value} ${written.unit})`);
  }
  const map = await world.pixels.read({ x: at.x, y: at.y, width: 1, height: 1 });
  const pixel = pixelOfPoint(map, at.x, at.y);
  if (pixel === null) throw new Error(`the point (${pt(at.x)}, ${pt(at.y)}) lies outside the window`);
  const got = pixelAt(map, pixel.i, pixel.j);
  if (!colourWithin(got, want, written?.value ?? 0)) {
    throw new Error(`the pixel at (${pt(at.x)}, ${pt(at.y)}) is ${hex(got)}`);
  }
});

/** The elements whose drawing step 230 reads, and those that 6.12 leaves out on the map. */
const HATCHED = ['overlay-layer', 'time-tape-strip', 'legend-unknown-swatch', 'legend-shade-swatch'];
const MAP_MARKS = ['crosshair', 'sun-line', 'sun-symbol', 'position-dot', 'position-accuracy'];

// 230: the hatching around {point} is {colour}( {tolerance}) on {colour}
// The element drawn at the point is the smallest of `#overlay-layer`, `#time-tape-strip` and the legend's
// swatches whose box holds it. The square counts as far as it lies inside that element's padding box (its
// border is no part of the hatching), less the rounded corners: the squares of the corner radius at each
// corner. On the overlay, the pixels within 2 pt of the crosshair, the sun line, the sun symbol, the position
// dot or its circle, or under a shown floating element, are left out (6.12), by their visible bounds.
defineStep(230, async (world, call) => {
  const at = await pointOf(world, arg(call, 'point'));
  const [stripe, ground] = args(call, 'colour').map(colour) as [ReturnType<typeof colour>, ReturnType<typeof colour>];
  const written = optionalTolerance(call);
  if (written !== null && written.unit !== 'per channel') {
    throw new Error(`a colour takes a tolerance per channel, not (±${written.value} ${written.unit})`);
  }
  const drawn = await world.page.evaluate(
    ({ ids, x, y }) => {
      let best: { id: string; box: Box; radius: number } | null = null;
      for (const id of ids) {
        const element = document.querySelector(`[data-testid="${id}"]`);
        if (element === null) continue;
        const r = element.getBoundingClientRect();
        if (x < r.left || x >= r.right || y < r.top || y >= r.bottom || r.width * r.height === 0) continue;
        const style = getComputedStyle(element);
        if (style.display === 'none' || style.visibility !== 'visible') continue;
        const left = Number.parseFloat(style.borderLeftWidth) || 0;
        const top = Number.parseFloat(style.borderTopWidth) || 0;
        const box = { x: r.left + left, y: r.top + top, width: element.clientWidth, height: element.clientHeight };
        const radius = Math.max(
          ...['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomLeftRadius', 'borderBottomRightRadius'].map(
            (name) =>
              Number.parseFloat(style.getPropertyValue(name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`))) || 0,
          ),
        );
        if (best === null || box.width * box.height < best.box.width * best.box.height) best = { id, box, radius };
      }
      return best;
    },
    { ids: HATCHED, x: at.x, y: at.y },
  );
  if (drawn === null) {
    throw new Error(
      `nothing hatched is drawn at (${pt(at.x)}, ${pt(at.y)}): none of ${HATCHED.map((id) => `#${id}`).join(', ')}`,
    );
  }
  const square = { x: at.x - 8, y: at.y - 8, width: 16, height: 16 };
  const inside = intersect(square, drawn.box);
  if (inside === null) throw new Error(`the square around the point lies outside \`#${drawn.id}\``);
  const left: Box[] = [];
  if (drawn.id === 'overlay-layer') {
    for (const id of MAP_MARKS) {
      const t = world.target(`\`#${id}\``);
      if ((await world.el(t).count()) !== 1) continue;
      try {
        left.push(grow(await world.boxes.of(t), 2));
      } catch {
        // Not shown: nothing to leave out.
      }
    }
    for (const f of (await world.boxes.screen()).floating) left.push(f.drawn);
  }
  const map = await world.pixels.read(inside);
  const b = drawn.box;
  const r = drawn.radius;
  const counted = (i: number, j: number): boolean => {
    const p = pointOfPixel(map, i, j);
    if (p.x < inside.x || p.y < inside.y || p.x >= right(inside) || p.y >= bottom(inside)) return false;
    if (r > 0) {
      const nearX = p.x < b.x + r || p.x >= right(b) - r;
      const nearY = p.y < b.y + r || p.y >= bottom(b) - r;
      if (nearX && nearY) return false;
    }
    return !left.some((l) => p.x >= l.x && p.x < right(l) && p.y >= l.y && p.y < bottom(l));
  };
  const why = hatchingDifference(map, counted, stripe, ground, written?.value ?? null);
  if (why !== null) throw new Error(`the hatching around (${pt(at.x)}, ${pt(at.y)}) on \`#${drawn.id}\`: ${why}`);
});

// --- 136, 137: colours -----------------------------------------------------------------------------

/** 6.11, step 136: the foreground is met within ±8 per channel. */
const FOREGROUND_TOLERANCE = 8;

// 136: the background/foreground of {target} is {colour}
// The element's pixels are those of its visible bounds inside the window, whole pt inward. The background is
// compared exactly (the row gives it no tolerance), the foreground within ±8 per channel.
defineStep(136, async (world, call) => {
  const target = world.target(arg(call, 'target'));
  const which = alternatives(call)[0] as 'background' | 'foreground';
  const want = colour(arg(call, 'colour'));
  const { background, foreground } = await world.contrast.colours(target);
  if (which === 'background') {
    if (!colourWithin(background, want, 0))
      throw new Error(`the background of ${targetText(target)} is ${hex(background)}`);
    return;
  }
  if (foreground === null) {
    throw new Error(
      `${targetText(target)} has no foreground: no pixel differs from its background ${hex(background)} by more than 8`,
    );
  }
  if (!colourWithin(foreground, want, FOREGROUND_TOLERANCE)) {
    throw new Error(`the foreground of ${targetText(target)} is ${hex(foreground)}, on ${hex(background)}`);
  }
});

// 137: the contrast of the foreground of {target} against its background is at least {n}:1
defineStep(137, async (world, call) => {
  const target = world.target(arg(call, 'target'));
  const n = num(arg(call, 'n'));
  const { background, foreground } = await world.contrast.colours(target);
  if (foreground === null) {
    throw new Error(
      `${targetText(target)} has no foreground: no pixel differs from its background ${hex(background)} by more than 8`,
    );
  }
  const ratio = contrastRatio(foreground, background);
  if (ratio < n) {
    throw new Error(
      `the contrast of ${hex(foreground)} on ${hex(background)} in ${targetText(target)} is ${ratio.toFixed(2)}:1`,
    );
  }
});

// --- 138, 232: typefaces ---------------------------------------------------------------------------

// 138: the text of {target} is set in {text}( at least {n} pt)
// Every text of the element, its own and that of the elements inside it, is drawn in that family (as
// fonts.ts reads it), and with a size of at least n pt (±0.5 pt, a size of 6.11).
defineStep(138, async (world, call) => {
  const target = world.target(arg(call, 'target'));
  const family = world.written(arg(call, 'text'));
  const least = args(call, 'n')[0];
  const runs = await world.fonts.texts(target);
  if (runs.length === 0) throw new Error(`${targetText(target)} shows no text`);
  for (const run of runs) {
    if (run.family.toLowerCase() !== family.toLowerCase()) {
      throw new Error(`\`${run.text}\` in ${run.where} is set in ${run.family}`);
    }
    if (least !== undefined && run.sizePt < num(least) - EDGE_TOLERANCE) {
      throw new Error(`\`${run.text}\` in ${run.where} is set at ${pt(run.sizePt)}`);
    }
  }
});

// 232: the bundled typeface {text} has a glyph for every character of {text}
// The faces of the family that the page's `@font-face` rules declare and the website ships (fonts.ts); a
// character has its glyph where a face whose `unicode-range` covers it maps it in its `cmap`. White space is a
// character like any other.
defineStep(232, async (world, call) => {
  const [familyRaw, textRaw] = args(call, 'text') as [string, string];
  const family = world.written(familyRaw);
  const text = world.written(textRaw);
  const faces = await world.fonts.faces(family);
  const shipped = faces.filter((f) => f.codePoints !== null);
  if (shipped.length === 0) {
    throw new Error(
      faces.length === 0
        ? `no @font-face rule of the page names the family ${family}`
        : `no font file of the family ${family} is shipped from the website's origin: ${faces.map((f) => f.source).join(', ')}`,
    );
  }
  const missing = missingCharacters(shipped, text);
  if (missing.length > 0) {
    throw new Error(`the bundled faces of ${family} have no glyph for ${missing.map(charText).join(', ')}`);
  }
});

// --- 139, 233: symbols -----------------------------------------------------------------------------

// 139: {target} shows the symbol {text}
// The readable state `data-symbol` (10.3) of the element, or, where the element carries none, of the one icon
// inside it that is shown.
defineStep(139, async (world, call) => {
  const target = world.target(arg(call, 'target'));
  const want = world.written(arg(call, 'text'));
  const locator = await world.one(target);
  const names = await locator.evaluate((element) => {
    const own = element.getAttribute('data-symbol');
    if (own !== null) return [own];
    const out: string[] = [];
    for (const icon of element.querySelectorAll('[data-symbol]')) {
      const check = (icon as Element & { checkVisibility?: (o: object) => boolean }).checkVisibility;
      if (typeof check !== 'function' || check.call(icon, { checkOpacity: true, checkVisibilityCSS: true })) {
        out.push(icon.getAttribute('data-symbol') ?? '');
      }
    }
    return out;
  });
  if (names.length === 0) throw new Error(`${targetText(target)} exposes no symbol (data-symbol)`);
  if (names.length > 1) throw new Error(`${targetText(target)} shows ${names.length} symbols: ${names.join(', ')}`);
  if (names[0] !== want) throw new Error(`${targetText(target)} shows the symbol ${names[0]}`);
});

/** The symbol sets that the harness knows, with the folder of `@material-symbols/svg-500` that names them. */
const SYMBOL_SETS: Readonly<Record<string, string>> = {
  'Material Symbols Rounded': 'rounded',
  'Material Symbols Outlined': 'outlined',
  'Material Symbols Sharp': 'sharp',
};
const symbolNames = new Map<string, ReadonlySet<string>>();

/** The names of the symbols of a set: the files of its folder in the icon package, without the filled ones. */
function namesOf(set: string): ReadonlySet<string> {
  const folder = SYMBOL_SETS[set];
  if (folder === undefined) throw new Error(`the harness does not know the symbols of the set ${set}`);
  let names = symbolNames.get(set);
  if (names === undefined) {
    const dir = path.join(WEB, 'node_modules', '@material-symbols', 'svg-500', folder);
    names = new Set(
      readdirSync(dir)
        .filter((f) => f.endsWith('.svg'))
        .map((f) => f.slice(0, -4).replace(/-fill$/, '')),
    );
    symbolNames.set(set, names);
  }
  return names;
}

/** The map's own drawings, which are no icons (6.12). */
const DRAWINGS = ['map', 'overlay-layer', 'crosshair', 'sun-line', 'sun-symbol', 'position-dot', 'position-accuracy'];

// 233: every icon on the screen is a {text} symbol
// An icon is a shown element that exposes `data-symbol-set` (10.3: only an icon carries its set, while a
// control may carry the `symbol` of the icon it shows, as `#location-button` does); or a shown `<svg>` or `<img>`
// of at most 48 × 48 pt that is not inside such an element and not one of the map's own drawings
// (`#map`, the overlay, the crosshair, the sun line and symbol, the position dot and circle), so that an icon
// that exposes nothing is found too. Each must expose that set and a name that the set has. A screen without
// any icon fails: every screen of the app has some, and a check of none shows nothing.
defineStep(233, async (world, call) => {
  const set = world.written(arg(call, 'text'));
  const names = namesOf(set);
  const icons = await world.page.evaluate((drawings) => {
    const shown = (at: Element): boolean => {
      const check = (at as Element & { checkVisibility?: (o: object) => boolean }).checkVisibility;
      if (typeof check === 'function' && !check.call(at, { checkOpacity: true, checkVisibilityCSS: true }))
        return false;
      const r = at.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    const where = (at: Element): string => {
      for (let e: Element | null = at; e; e = e.parentElement) {
        const id = e.getAttribute('data-testid');
        if (id) return `#${id}`;
      }
      return `<${at.tagName.toLowerCase()}>`;
    };
    const exposing = '[data-symbol-set]';
    const drawingSelector = drawings.map((id) => `[data-testid="${id}"]`).join(', ');
    const out: { where: string; symbol: string | null; set: string | null }[] = [];
    for (const at of document.querySelectorAll(exposing)) {
      if (!shown(at) || at.parentElement?.closest(exposing)) continue;
      out.push({ where: where(at), symbol: at.getAttribute('data-symbol'), set: at.getAttribute('data-symbol-set') });
    }
    for (const at of document.querySelectorAll('svg, img')) {
      if (at.closest(exposing) || at.parentElement?.closest('svg') || at.closest(drawingSelector) || !shown(at))
        continue;
      const r = at.getBoundingClientRect();
      if (r.width > 48 || r.height > 48) continue;
      out.push({ where: where(at), symbol: null, set: null });
    }
    return out;
  }, DRAWINGS);
  if (icons.length === 0) throw new Error('no icon is shown on the screen');
  for (const icon of icons) {
    if (icon.set !== set) {
      throw new Error(
        `an icon in ${icon.where} exposes ${icon.set === null ? 'no symbol set' : `the set ${icon.set}`}`,
      );
    }
    if (icon.symbol === null || !names.has(icon.symbol)) {
      throw new Error(
        `an icon in ${icon.where} exposes ${icon.symbol === null ? 'no symbol name' : `the name ${icon.symbol}, which ${set} has not`}`,
      );
    }
  }
});

// --- 140: the focus indicator ----------------------------------------------------------------------

/** The difference per channel from which a pixel counts as changed: less is no visible indicator. */
const FOCUS_DIFFERENCE = 8;

// 140: {target} shows a focus indicator
// The element, or an element inside it, has the keyboard focus. The pixels of its visible bounds grown by 8 pt
// are read with the focus; then the focus moves by script to a stand-in, an empty element that the definition
// adds for that moment (beside the element, so that a dialog keeps the focus inside it), the pixels are read
// again, and the focus moves back to the element that held it, so that the page is as it was (a focus that
// script moves keeps showing as the focus did, `:focus-visible`). It passes when some pixel differs by more
// than 8 in a channel: less is no indicator that a user sees.
defineStep(140, async (world, call) => {
  const target = world.target(arg(call, 'target'));
  const locator = await world.one(target);
  const focused = await locator.evaluateHandle((element) => {
    const active = document.activeElement;
    return active !== null && (active === element || element.contains(active)) ? active : null;
  });
  const holder = focused.asElement();
  if (holder === null) {
    const now = await world.page.evaluate(() => {
      const a = document.activeElement;
      const id = a?.getAttribute('data-testid');
      return a === null || a === document.body ? 'nothing' : id ? `#${id}` : `<${a.tagName.toLowerCase()}>`;
    });
    throw new Error(`${targetText(target)} does not have the keyboard focus: ${now} has it`);
  }
  const area = grow(await world.boxes.of(target), 8);
  const withFocus = await world.pixels.read(area);
  const standIn = await holder.evaluateHandle((active) => {
    const stand = document.createElement('span');
    stand.tabIndex = -1;
    stand.setAttribute('aria-hidden', 'true');
    stand.style.cssText = 'position:fixed;left:-10px;top:-10px;width:1px;height:1px;opacity:0;pointer-events:none';
    (active.parentElement ?? document.body).append(stand);
    stand.focus({ preventScroll: true });
    return stand;
  });
  let without: Awaited<ReturnType<typeof world.pixels.read>>;
  try {
    without = await world.pixels.read(area);
  } finally {
    await holder.evaluate((active, stand) => {
      (active as HTMLElement).focus({ preventScroll: true });
      (stand as Element).remove();
    }, standIn);
    await standIn.dispose();
    await focused.dispose();
  }
  if (!differ(withFocus, without, FOCUS_DIFFERENCE)) {
    throw new Error(`${targetText(target)} has the keyboard focus, but nothing within 8 pt around it shows it`);
  }
});
