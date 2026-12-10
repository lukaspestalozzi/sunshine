/**
 * STEPS.md 6.11 Layout and drawing checks: steps 124–140, 226–233 and 250 (234 is for the apps).
 * Bounds are visible bounds (the contract's BOUNDS_MARKER) unless a step says "to touch"; sizes and
 * distances are met within ±0.5 pt unless a tolerance is given (DOM-35).
 */
import { expect } from '@playwright/test';
import { scrollIntoViewForPixels, shownElement } from '../support/actions';
import {
  backgroundAndForeground,
  contrast,
  foregroundOf,
  hatchingHolds,
  hex,
  within,
  CLASS_TOLERANCE,
} from '../support/colour';
import { then } from '../support/define';
import type { Box } from '../support/dom';
import { glyphCoverage, materialSymbolNames } from '../support/fonts';
import { absoluteTolerance, type Rgb, type Side, type Target, type Tolerance } from '../support/params';
import { countedTest, insideRounded, pixelAt, readArea, square16, type PixelArea } from '../support/pixels';
import type { ScenarioWorld, XY } from '../support/world';

/** DOM-35. */
const EPS = 0.5;
const id = (testId: string): Target => ({ kind: 'id', id: testId, raw: `#${testId}` });

/** Visible bounds (or the touch box) of a shown element. */
async function boundsOf(w: ScenarioWorld, t: Target, kind: 'visible' | 'touch' = 'visible'): Promise<Box> {
  const el = await shownElement(w, t);
  return el.evaluate(
    (e, k) =>
      k === 'touch' ? window.__sunshineBddHelpers!.touchBox(e) : window.__sunshineBddHelpers!.visibleBounds(e),
    kind,
  );
}

const right = (b: Box): number => b.x + b.width;
const bottom = (b: Box): number => b.y + b.height;
const fmt = (b: Box): string =>
  `(${b.x.toFixed(1)}, ${b.y.toFixed(1)}, ${b.width.toFixed(1)} × ${b.height.toFixed(1)})`;

/** The distance between two boxes; 0 when they touch or overlap. */
function gap(a: Box, b: Box): number {
  const dx = Math.max(0, b.x - right(a), a.x - right(b));
  const dy = Math.max(0, b.y - bottom(a), a.y - bottom(b));
  return Math.hypot(dx, dy);
}

/** Whether two boxes share an area beyond the tolerance (touching edges do not). */
function overlap(a: Box, b: Box): boolean {
  const w = Math.min(right(a), right(b)) - Math.max(a.x, b.x);
  const h = Math.min(bottom(a), bottom(b)) - Math.max(a.y, b.y);
  return w > EPS && h > EPS;
}

then(124, '{target} lies {side} {target}( at least {n} pt apart)', async (w, { p: [a, side, b, n] }) => {
  const [ba, bb] = [await boundsOf(w, a as Target), await boundsOf(w, b as Target)];
  const need = (n as number | undefined) ?? 0;
  const space: Record<Side, number> = {
    above: bb.y - bottom(ba),
    below: ba.y - bottom(bb),
    'left of': bb.x - right(ba),
    'right of': ba.x - right(bb),
  };
  const got = space[side as Side];
  if (got < need - EPS) {
    throw new Error(
      `${(a as Target).raw} ${fmt(ba)} does not lie ${side} ${(b as Target).raw} ${fmt(bb)}${need ? ` at least ${need} pt apart` : ''}: the gap is ${got.toFixed(2)} pt`,
    );
  }
});

then(125, '{target} and {target} share their left/right/top/bottom edge', async (w, { p: [a, b], alt: [edge] }) => {
  const [ba, bb] = [await boundsOf(w, a as Target), await boundsOf(w, b as Target)];
  const of = (x: Box): number =>
    edge === 'left' ? x.x : edge === 'right' ? right(x) : edge === 'top' ? x.y : bottom(x);
  if (Math.abs(of(ba) - of(bb)) > EPS)
    throw new Error(`their ${edge} edges are at ${of(ba).toFixed(2)} and ${of(bb).toFixed(2)} pt`);
});

then(126, '{target} is {n} × {n} pt( {tolerance})', async (w, { p: [t, wd, ht, tol] }) => {
  const b = await boundsOf(w, t as Target);
  const ew = absoluteTolerance(tol as Tolerance | undefined, wd as number, 'pt', EPS, 'a size');
  const eh = absoluteTolerance(tol as Tolerance | undefined, ht as number, 'pt', EPS, 'a size');
  if (Math.abs(b.width - (wd as number)) > ew || Math.abs(b.height - (ht as number)) > eh) {
    throw new Error(
      `${(t as Target).raw} is ${b.width.toFixed(2)} × ${b.height.toFixed(2)} pt, not ${wd} × ${ht} pt (±${ew} × ±${eh})`,
    );
  }
});

then(127, '{target} is at least {n} × {n} pt to touch', async (w, { p: [t, wd, ht] }) => {
  const b = await boundsOf(w, t as Target, 'touch');
  if (b.width < (wd as number) - EPS || b.height < (ht as number) - EPS) {
    throw new Error(`${(t as Target).raw}'s touch target is ${b.width.toFixed(2)} × ${b.height.toFixed(2)} pt`);
  }
});

/** UI-13: compact when `#sun-panel` spans the window's width and reaches its bottom edge. */
async function layout(w: ScenarioWorld): Promise<{ compact: boolean; wide: boolean; why: string }> {
  const panel = await boundsOf(w, id('sun-panel'));
  const compact =
    Math.abs(panel.x) <= EPS &&
    Math.abs(right(panel) - w.dev.width) <= EPS &&
    Math.abs(bottom(panel) - w.dev.height) <= EPS;
  const cross = await boundsOf(w, id('crosshair'));
  const toggle = await boundsOf(w, id('overlay-toggle'));
  const wide = right(panel) <= cross.x + EPS && toggle.x >= right(cross) - EPS;
  return {
    compact,
    wide,
    why: `#sun-panel ${fmt(panel)}, #crosshair ${fmt(cross)}, #overlay-toggle ${fmt(toggle)}, window ${w.dev.width} × ${w.dev.height}`,
  };
}

then(128, 'the compact/wide layout is shown', async (w, { alt: [which] }) => {
  const l = await layout(w);
  if (which === 'compact' ? !l.compact : !l.wide) throw new Error(`the ${which} layout is not shown: ${l.why}`);
});

/** The shown floating elements with their visible bounds and touch boxes. */
async function floatingBoxes(w: ScenarioWorld): Promise<{ id: string; visible: Box; touch: Box; content: Box }[]> {
  return w.requirePage().evaluate(() => {
    const h = window.__sunshineBddHelpers!;
    return h.floating().map((fid) => {
      const el = h.byTestId(fid).filter(h.shown)[0]!;
      // The bounds of its content: its content box (UI-10's exception for the compact panel).
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      const px = (v: string): number => parseFloat(v) || 0;
      const content = {
        x: r.x + px(s.borderLeftWidth) + px(s.paddingLeft),
        y: r.y + px(s.borderTopWidth) + px(s.paddingTop),
        width: r.width - px(s.borderLeftWidth) - px(s.paddingLeft) - px(s.borderRightWidth) - px(s.paddingRight),
        height: r.height - px(s.borderTopWidth) - px(s.paddingTop) - px(s.borderBottomWidth) - px(s.paddingBottom),
      };
      return { id: fid, visible: h.visibleBounds(el), touch: h.touchBox(el), content };
    });
  });
}

then(129, 'the floating elements are at least {n} pt apart and do not overlap', async (w, { p: [n] }) => {
  const f = await floatingBoxes(w);
  const problems: string[] = [];
  for (let i = 0; i < f.length; i += 1) {
    for (let j = i + 1; j < f.length; j += 1) {
      const [a, b] = [f[i]!, f[j]!];
      const d = gap(a.visible, b.visible);
      if (d < (n as number) - EPS || overlap(a.visible, b.visible))
        problems.push(`#${a.id} and #${b.id} are ${d.toFixed(2)} pt apart`);
      if (overlap(a.touch, b.touch)) problems.push(`the touch targets of #${a.id} and #${b.id} overlap`);
    }
  }
  if (problems.length > 0) throw new Error(problems.join('; '));
});

then(130, 'every floating element lies inside the safe area, at least {n} pt from its edges', async (w, { p: [n] }) => {
  const insets = (await w.seam((api) => api.world.snapshot(), null)).device.insets;
  const safe: Box = {
    x: insets.left,
    y: insets.top,
    width: w.dev.width - insets.left - insets.right,
    height: w.dev.height - insets.top - insets.bottom,
  };
  const compact = (await layout(w)).compact;
  const problems: string[] = [];
  const inside = (b: Box, m: number): boolean =>
    b.x >= safe.x + m - EPS &&
    b.y >= safe.y + m - EPS &&
    right(b) <= right(safe) - m + EPS &&
    bottom(b) <= bottom(safe) - m + EPS;
  for (const e of await floatingBoxes(w)) {
    // UI-10's exception: the compact panel's background may reach the window's edges.
    const exception = compact && e.id === 'sun-panel';
    const vis = exception ? e.content : e.visible;
    const touch = exception ? e.content : e.touch;
    if (!inside(vis, n as number))
      problems.push(`#${e.id} ${fmt(vis)} is not ${n} pt inside the safe area ${fmt(safe)}`);
    if (!inside(touch, 0))
      problems.push(`#${e.id}'s touch target ${fmt(touch)} is not inside the safe area ${fmt(safe)}`);
  }
  if (problems.length > 0) throw new Error(problems.join('; '));
});

then(131, "no floating element lies within {n} pt of the crosshair's box", async (w, { p: [n] }) => {
  const cross = await boundsOf(w, id('crosshair'));
  const near = (await floatingBoxes(w)).filter(
    (e) => gap(e.visible, cross) < (n as number) - EPS || overlap(e.visible, cross),
  );
  if (near.length > 0)
    throw new Error(
      near.map((e) => `#${e.id} ${fmt(e.visible)} is within ${n} pt of the crosshair's box ${fmt(cross)}`).join('; '),
    );
});

then(132, 'no text on the screen is truncated or cut off', async (w) => {
  const problems = await w.requirePage().evaluate(() => window.__sunshineBddHelpers!.cutTexts());
  if (problems.length > 0) throw new Error(problems.join('; '));
});

then(133, 'the content of {target} does( not) scroll', async (w, { p: [t], opt: [not] }) => {
  // Does scroll: it or an element inside it scrolls content taller than its visible part. Does
  // not scroll: its content fits: no element of it, itself included, holds more than it shows.
  const el = await shownElement(w, t as Target);
  const o = await el.evaluate((e) => window.__sunshineBddHelpers!.overflowing(e));
  if (not && (o.scrollable.length > 0 || o.clipped.length > 0)) {
    throw new Error(`the content of ${(t as Target).raw} does not fit: ${[...o.scrollable, ...o.clipped].join(', ')}`);
  }
  if (!not && o.scrollable.length === 0)
    throw new Error(`the content of ${(t as Target).raw} fits: nothing in it scrolls`);
});

then(250, '{target} can/cannot be scrolled', async (w, { p: [t], alt: [can] }) => {
  // The user can scroll content that does not fit in an element whose overflow scrolls (auto,
  // scroll, overlay): a drag, the wheel and the scroll action all move it. Content that does not
  // fit in an element that clips stays cut off. The definitions read this from the page instead of
  // trying the gestures: a drag or the wheel over a floating element would reach the map below.
  const el = await shownElement(w, t as Target);
  const o = await el.evaluate((e) => window.__sunshineBddHelpers!.overflowing(e));
  if (can === 'can' && o.scrollable.length === 0) throw new Error(`${(t as Target).raw} cannot be scrolled`);
  if (can === 'cannot' && o.scrollable.length > 0)
    throw new Error(`${(t as Target).raw} can be scrolled: ${o.scrollable.join(', ')}`);
});

then(134, '{target} is scrolled by {n} pt( {tolerance})', async (w, { p: [t, n, tol] }) => {
  const el = await shownElement(w, t as Target);
  const top = await el.evaluate((e) => (window.__sunshineBddHelpers!.scroller(e) ?? e).scrollTop);
  const e = absoluteTolerance(tol as Tolerance | undefined, n as number, 'pt', EPS, 'a scroll offset');
  if (Math.abs(top - (n as number)) > e)
    throw new Error(`${(t as Target).raw} is scrolled by ${top} pt, not ${n} pt (±${e})`);
});

/** A per-channel tolerance; 0 without one. */
function channelTolerance(tol: Tolerance | undefined): number {
  if (!tol) return 0;
  if (tol.unit !== 'per channel') throw new Error(`a colour takes a tolerance per channel, not ${tol.text}`);
  return tol.value;
}

then(135, 'the pixel at {point} is {colour}( {tolerance})', async (w, { p: [pt, colour, tol] }) => {
  const p = await w.point(pt as never);
  const got = await pixelAt(w, p);
  const e = channelTolerance(tol as Tolerance | undefined);
  if (!within(got, colour as Rgb, e))
    throw new Error(
      `the pixel at (${p.x.toFixed(1)}, ${p.y.toFixed(1)}) is ${hex(got)}, not ${hex(colour as Rgb)} (±${e})`,
    );
});

/** Step 136: the colours of an element's pixels (its visible bounds). */
async function colours(w: ScenarioWorld, t: Target): Promise<{ background: Rgb; foreground: Rgb | null }> {
  // The element's pixels: those inside its visible bounds less their rounded corners (a round
  // button's pixels are those of its circle).
  const el = await shownElement(w, t);
  await scrollIntoViewForPixels(w, el);
  const { b, radii } = await el.evaluate((e) => {
    const h = window.__sunshineBddHelpers!;
    const marked = h.marked(e, 'data-visible-bounds');
    return { b: h.visibleBounds(e), radii: h.cornerRadii(marked) };
  });
  const area = await readArea(w, b, (q) => insideRounded(q, b, radii));
  const px = area.pixels.map((p) => p.rgb);
  const { background } = backgroundAndForeground(px);
  // The other pixels: those not within ±8 of the background (antialiased edges of the background
  // count with it); the foreground is the colour drawn among them (`foregroundOf`).
  const others = px.filter((p) => !within(p, background, CLASS_TOLERANCE));
  const foreground = foregroundOf(others, background);
  return { background, foreground };
}

then(136, 'the background/foreground of {target} is {colour}', async (w, { p: [t, colour], alt: [which] }) => {
  const c = await colours(w, t as Target);
  if (which === 'background') {
    if (!within(c.background, colour as Rgb, 0))
      throw new Error(`the background of ${(t as Target).raw} is ${hex(c.background)}, not ${hex(colour as Rgb)}`);
  } else {
    if (!c.foreground)
      throw new Error(`${(t as Target).raw} has no foreground: all its pixels are its background ${hex(c.background)}`);
    if (!within(c.foreground, colour as Rgb, CLASS_TOLERANCE)) {
      throw new Error(
        `the foreground of ${(t as Target).raw} is ${hex(c.foreground)}, not ${hex(colour as Rgb)} (±${CLASS_TOLERANCE})`,
      );
    }
  }
});

then(
  137,
  'the contrast of the foreground of {target} against its background is at least {n}:1',
  async (w, { p: [t, n] }) => {
    const c = await colours(w, t as Target);
    if (!c.foreground) throw new Error(`${(t as Target).raw} has no foreground`);
    const r = contrast(c.foreground, c.background);
    if (r < (n as number))
      throw new Error(
        `the contrast of ${hex(c.foreground)} on ${hex(c.background)} is ${r.toFixed(2)}:1, less than ${n}:1`,
      );
  },
);

/** The fonts of an element's texts: the first family of `font-family` and the size of every
 *  element in it that holds text, and whether that family has a loaded face (drawn with it, not a
 *  fallback). */
async function textFonts(
  w: ScenarioWorld,
  t: Target,
): Promise<{ family: string; sizePx: number; loaded: boolean; where: string }[]> {
  const el = await shownElement(w, t);
  return el.evaluate((root) => {
    const h = window.__sunshineBddHelpers!;
    const out: { family: string; sizePx: number; loaded: boolean; where: string }[] = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const seen = new Set<Element>();
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const p = n.parentElement;
      if (!p || seen.has(p) || !(n.textContent ?? '').trim() || !h.rendered(p)) continue;
      seen.add(p);
      const s = getComputedStyle(p);
      const family = s.fontFamily
        .split(',')[0]!
        .trim()
        .replace(/^["']|["']$/g, '');
      const loaded = [...document.fonts].some(
        (f) => f.family.replace(/^["']|["']$/g, '') === family && f.status === 'loaded',
      );
      out.push({ family, sizePx: parseFloat(s.fontSize), loaded, where: h.describeElement(p) });
    }
    if (out.length === 0 && root instanceof HTMLInputElement) {
      const s = getComputedStyle(root);
      const family = s.fontFamily
        .split(',')[0]!
        .trim()
        .replace(/^["']|["']$/g, '');
      const loaded = [...document.fonts].some(
        (f) => f.family.replace(/^["']|["']$/g, '') === family && f.status === 'loaded',
      );
      out.push({ family, sizePx: parseFloat(s.fontSize), loaded, where: h.describeElement(root) });
    }
    return out;
  });
}

then(138, 'the text of {target} is set in {text}( at least {n} pt)', async (w, { p: [t, family, n] }) => {
  const fonts = await textFonts(w, t as Target);
  if (fonts.length === 0) throw new Error(`${(t as Target).raw} shows no text`);
  for (const f of fonts) {
    if (f.family !== family) throw new Error(`${f.where} is set in "${f.family}", not "${family}"`);
    if (!f.loaded) throw new Error(`${f.where}: the typeface "${family}" is not loaded; a fallback draws the text`);
    if (n !== undefined && f.sizePx < (n as number) - EPS)
      throw new Error(`${f.where} is set at ${f.sizePx} pt, less than ${n} pt`);
  }
});

then(231, 'the text of {target} is set at the same size as the text of {target}', async (w, { p: [a, b] }) => {
  const sizes = [...(await textFonts(w, a as Target)), ...(await textFonts(w, b as Target))];
  if (sizes.length === 0) throw new Error('no text');
  const min = Math.min(...sizes.map((s) => s.sizePx));
  const max = Math.max(...sizes.map((s) => s.sizePx));
  if (max - min > EPS)
    throw new Error(`the font sizes differ: ${sizes.map((s) => `${s.where} ${s.sizePx} pt`).join(', ')}`);
});

then(139, '{target} shows the symbol {text}', async (w, { p: [t, name] }) => {
  // The exposed symbol name `data-symbol` (DRAWN_STATE.symbol of the contract).
  const el = await shownElement(w, t as Target);
  const sym = await el.getAttribute('data-symbol');
  if (sym === null) throw new Error(`${(t as Target).raw} exposes no data-symbol (UI-54)`);
  if (sym !== name) throw new Error(`${(t as Target).raw} shows the symbol ${sym}, not ${name}`);
});

/** Whether two pixel areas are equal pixel for pixel. */
/** Where two readings of an area differ by more than ±8 per channel (the drawing's own noise at
 *  antialiased edges, DOM-35): null when they agree. */
function areaDifference(a: PixelArea, b: PixelArea): string | null {
  if (a.pixels.length !== b.pixels.length) return `${a.pixels.length} and ${b.pixels.length} pixels`;
  const diff = a.pixels.filter((p, i) => !within(p.rgb, b.pixels[i]!.rgb, CLASS_TOLERANCE));
  if (diff.length === 0) return null;
  const first = diff[0]!;
  const other = b.pixels[a.pixels.indexOf(first)]!;
  return `${diff.length} pixels, e.g. at (${first.x.toFixed(1)}, ${first.y.toFixed(1)}) ${hex(first.rgb)} then ${hex(other.rgb)}`;
}

then(
  140,
  '{target} shows a focus ring at least {n} pt thick with a contrast of at least {n}:1',
  async (w, { p: [t, thick, ratio] }) => {
    // The ring's pixels against the same pixels unfocused: the definitions read the area around the
    // element focused, take the focus away (blur), read it again, then give the focus back (as the
    // keyboard left it, focus-visible) and check that the area is as before.
    const el = await shownElement(w, t as Target);
    const focused = await el.evaluate((e) => {
      const a = document.activeElement;
      return a === e || a === window.__sunshineBddHelpers!.operated(e);
    });
    if (!focused) throw new Error(`${(t as Target).raw} does not have the keyboard focus`);
    const b = await el.evaluate((e) => {
      const h = window.__sunshineBddHelpers!;
      const bs = [h.box(e), h.visibleBounds(e), h.touchBox(e), h.box(h.operated(e))];
      const x = Math.min(...bs.map((q) => q.x));
      const y = Math.min(...bs.map((q) => q.y));
      return {
        x,
        y,
        width: Math.max(...bs.map((q) => q.x + q.width)) - x,
        height: Math.max(...bs.map((q) => q.y + q.height)) - y,
      };
    });
    const m = 8;
    const area: Box = {
      x: Math.max(0, b.x - m),
      y: Math.max(0, b.y - m),
      width: Math.min(w.dev.width, b.x + b.width + m) - Math.max(0, b.x - m),
      height: Math.min(w.dev.height, b.y + b.height + m) - Math.max(0, b.y - m),
    };
    const on = await readArea(w, area);
    await el.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await w.idle();
    const off = await readArea(w, area);
    await el.evaluate((e) =>
      (window.__sunshineBddHelpers!.operated(e) as HTMLElement).focus({
        preventScroll: true,
        focusVisible: true,
      } as FocusOptions),
    );
    await w.idle();
    const again = await readArea(w, area);
    const changed = areaDifference(on, again);
    if (changed)
      throw new Error(
        `the area around the element differs after the focus was given back (${changed}): the definitions cannot compare it unfocused`,
      );
    // Pixels whose focused colour contrasts with their unfocused colour by at least the ratio.
    const rows = on.grid.length;
    const cols = on.grid[0]?.length ?? 0;
    const q = (i: number, j: number): boolean => {
      const a = on.grid[j]?.[i];
      const c = off.grid[j]?.[i];
      return !!a && !!c && contrast(a, c) >= (ratio as number);
    };
    // The ring's thickness on each side: the longest run of such pixels on the half-line from the
    // element's centre outwards (a row for left and right, a column for top and bottom).
    const ci = Math.round((b.x + b.width / 2 - area.x) * on.dpr);
    const cj = Math.round((b.y + b.height / 2 - area.y) * on.dpr);
    const longest = (cells: [number, number][]): number => {
      let best = 0;
      let run = 0;
      for (const [i, j] of cells) {
        run = q(i, j) ? run + 1 : 0;
        best = Math.max(best, run);
      }
      return best;
    };
    const range = (a: number, z: number): number[] => Array.from({ length: Math.max(0, z - a) }, (_, k) => a + k);
    const sides: Record<string, number> = {
      left: longest(range(0, ci).map((i) => [i, cj])),
      right: longest(range(ci, cols).map((i) => [i, cj])),
      top: longest(range(0, cj).map((j) => [ci, j])),
      bottom: longest(range(cj, rows).map((j) => [ci, j])),
    };
    const need = ((thick as number) - EPS) * on.dpr;
    const thin = Object.entries(sides).filter(([, px]) => px < need);
    if (thin.length > 0) {
      throw new Error(
        `${(t as Target).raw} shows no focus ring ${thick} pt thick with a contrast of ${ratio}:1 on the ${thin.map(([s, px]) => `${s} (${(px / on.dpr).toFixed(2)} pt)`).join(', ')}`,
      );
    }
  },
);

then(226, '{target} has the bounds noted as {label}( {tolerance})', async (w, { p: [t, label, tol] }) => {
  const note = w.notes.get(label as string);
  if (!note?.bounds) throw new Error(`no bounds are noted as ${label}`);
  const b = await boundsOf(w, t as Target);
  const n = note.bounds;
  const tl = tol as Tolerance | undefined;
  // A relative tolerance is relative to each edge's noted value.
  const pairs: [number, number][] = [
    [b.x, n.x],
    [b.y, n.y],
    [right(b), right(n)],
    [bottom(b), bottom(n)],
  ];
  if (pairs.some(([got, want]) => Math.abs(got - want) > absoluteTolerance(tl, want, 'pt', EPS, 'bounds')))
    throw new Error(
      `${(t as Target).raw} has the bounds ${fmt(b)}, the noted ${label} ${fmt(n)} (±${tl?.text ?? EPS})`,
    );
});

then(227, '{target} is {n} pt wide/tall or more/less', async (w, { p: [t, n], alt: [dim, cmp] }) => {
  const b = await boundsOf(w, t as Target);
  const v = dim === 'wide' ? b.width : b.height;
  const ok = cmp === 'more' ? v >= (n as number) - EPS : v <= (n as number) + EPS;
  if (!ok) throw new Error(`${(t as Target).raw} is ${v.toFixed(2)} pt ${dim}`);
});

then(228, '{target} and {target} are equally wide/tall', async (w, { p: [a, b], alt: [dim] }) => {
  const [ba, bb] = [await boundsOf(w, a as Target), await boundsOf(w, b as Target)];
  const [va, vb] = dim === 'wide' ? [ba.width, bb.width] : [ba.height, bb.height];
  if (Math.abs(va - vb) > EPS) throw new Error(`they are ${va.toFixed(2)} and ${vb.toFixed(2)} pt ${dim}`);
});

then(229, 'the touch targets of {target-list} do not overlap', async (w, { p: [list] }) => {
  const ts = list as Target[];
  const boxes = await Promise.all(ts.map((t) => boundsOf(w, t, 'touch')));
  for (let i = 0; i < ts.length; i += 1) {
    for (let j = i + 1; j < ts.length; j += 1) {
      // "share a point": a shared area beyond ±0.5 pt.
      if (overlap(boxes[i]!, boxes[j]!))
        throw new Error(
          `the touch targets of ${ts[i]!.raw} ${fmt(boxes[i]!)} and ${ts[j]!.raw} ${fmt(boxes[j]!)} overlap`,
        );
    }
  }
});

then(
  230,
  'the hatching around {point} is {colour}( {tolerance}) on {colour}',
  async (w, { p: [pt, stripe, tol, ground] }) => {
    // The element drawn at the point: the overlay (on the map, without 6.12's left-out pixels), the
    // tape's strip, or a legend swatch less its rounded corners.
    const p = await w.point(pt as never);
    const what = await w.requirePage().evaluate(
      ({ x, y }) => {
        const h = window.__sunshineBddHelpers!;
        const hit = document.elementFromPoint(x, y);
        if (!hit) return null;
        for (const sid of ['legend-unknown-swatch', 'legend-shade-swatch', 'time-tape-strip', 'map']) {
          const e = hit.closest(`[data-testid="${sid}"]`);
          if (e)
            return {
              id: sid,
              box: h.visibleBounds(e),
              radii: h.cornerRadii(h.marked(e, 'data-visible-bounds')),
            };
        }
        return { id: h.describeElement(hit), box: null, radii: null };
      },
      { x: p.x, y: p.y },
    );
    if (!what || !what.box)
      throw new Error(`no overlay, strip or swatch is drawn at (${p.x}, ${p.y}): ${what?.id ?? 'nothing'}`);
    const box = what.box;
    let keep: (q: XY) => boolean;
    if (what.id === 'map') keep = (await countedTest(w)).counted;
    else if (what.id === 'time-tape-strip')
      keep = (q) => q.x >= box.x && q.x <= box.x + box.width && q.y >= box.y && q.y <= box.y + box.height;
    else keep = (q) => insideRounded(q, box, what.radii!);
    const area = await readArea(w, square16(p), keep);
    const crisp = tol ? channelTolerance(tol as Tolerance) : null;
    const problem = hatchingHolds(area.grid, stripe as Rgb, ground as Rgb, crisp);
    if (problem)
      throw new Error(`the hatching around (${p.x.toFixed(1)}, ${p.y.toFixed(1)}) on #${what.id}: ${problem}`);
  },
);

then(
  232,
  'the bundled typeface {text} has a glyph for every character of {text}',
  async (w, { p: [family, chars] }) => {
    // The font files of that family that the website ships: the sources of its @font-face rules
    // (style sheets of the page, as served), each parsed for its character map (fonts.ts).
    const faces = await w.requirePage().evaluate((fam) => {
      const out: { src: string; base: string; unicodeRange: string }[] = [];
      const visit = (sheet: CSSStyleSheet): void => {
        let rules: CSSRuleList;
        try {
          rules = sheet.cssRules;
        } catch {
          return;
        }
        for (const r of rules) {
          if (r instanceof CSSImportRule && r.styleSheet) visit(r.styleSheet);
          else if (r instanceof CSSFontFaceRule) {
            const f = r.style
              .getPropertyValue('font-family')
              .trim()
              .replace(/^["']|["']$/g, '');
            if (f === fam)
              out.push({
                src: r.style.getPropertyValue('src'),
                base: sheet.href ?? document.baseURI,
                unicodeRange: r.style.getPropertyValue('unicode-range'),
              });
          }
        }
      };
      for (const s of document.styleSheets) visit(s);
      return out;
    }, family as string);
    if (faces.length === 0) throw new Error(`the website declares no @font-face of the family "${family}"`);
    const missing = await glyphCoverage(faces, chars as string);
    if (missing.length > 0)
      throw new Error(
        `no font file of "${family}" has a glyph for ${missing.map((c) => `"${c}" (U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')})`).join(', ')}`,
      );
  },
);

then(233, 'every icon on the screen is a {text} symbol of one weight and style', async (w, { p: [set] }) => {
  // DRAWN_STATE.icon of the contract: every visible `svg` or `img` of the current screen outside
  // `#map`, and every element that exposes `data-icon-name`, exposes the set, a name, weight,
  // fill, grade and optical size, on itself or an element around it.
  const icons = await w.requirePage().evaluate(() => {
    const h = window.__sunshineBddHelpers!;
    const ATTRS = [
      'data-icon-set',
      'data-icon-name',
      'data-icon-weight',
      'data-icon-fill',
      'data-icon-grade',
      'data-icon-opsz',
    ];
    const map = h.byTestId('map')[0] ?? null;
    const els = [...document.querySelectorAll('svg, img, [data-icon-name]')].filter(
      (e) => h.shown(e) && !(map && map.contains(e)) && !e.parentElement?.closest('svg'),
    );
    const marked = new Set<Element>();
    const out: { where: string; attrs: Record<string, string | null> }[] = [];
    for (const e of els) {
      const holder = e.closest('[data-icon-name]') ?? e;
      if (marked.has(holder)) continue;
      marked.add(holder);
      out.push({
        where: h.describeElement(e),
        attrs: Object.fromEntries(ATTRS.map((a) => [a, holder.getAttribute(a)])),
      });
    }
    return out;
  });
  if (icons.length === 0) throw new Error('no icon is on the screen');
  const names = materialSymbolNames(set as string);
  const problems: string[] = [];
  for (const i of icons) {
    const missing = Object.entries(i.attrs)
      .filter(([, v]) => v === null)
      .map(([k]) => k);
    if (missing.length > 0) problems.push(`${i.where} does not expose ${missing.join(', ')}`);
    else if (i.attrs['data-icon-set'] !== set) problems.push(`${i.where} is of the set "${i.attrs['data-icon-set']}"`);
    else if (!names.has(i.attrs['data-icon-name']!))
      problems.push(`${i.where}: "${i.attrs['data-icon-name']}" is no symbol of ${set}`);
  }
  if (problems.length > 0) throw new Error(problems.join('; '));
  const style = (a: Record<string, string | null>): string =>
    `weight ${a['data-icon-weight']}, fill ${a['data-icon-fill']}, grade ${a['data-icon-grade']}, optical size ${a['data-icon-opsz']}`;
  const styles = [...new Set(icons.map((i) => style(i.attrs)))];
  expect(styles, 'the weights and styles of the icons').toHaveLength(1);
});
