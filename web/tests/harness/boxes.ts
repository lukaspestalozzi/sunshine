// Boxes of elements in pt and their relations (openspec/STEPS.md 6.11). Package 02 wrote the
// interface; package 12 owns the file.
//
// On the web a pt is a CSS px: the harness never zooms the page, and the pixels per pt of step 210
// are the device's scale factor. Every box is in pt from the window's top left corner.
//
// What 6.11 leaves to the definitions, and how this file reads it:
//
// - **Visible bounds** ("shadows aside"): what the element draws. An element that paints a box of
//   its own (a background colour or image, a border, or a replaced element: an image, a drawing, a
//   canvas, a form field) has its border box as its bounds. An element that paints nothing of its
//   own has the union of the bounds of what it holds: its texts (the boxes of their lines) and its
//   elements, clipped where it clips its content (`overflow` other than `visible`). Outlines and
//   shadows never count, so a focus ring does not move a box. An element that is shown but draws
//   nothing at all has its border box.
// - **The touch target** (LOOK-5): the area in which a tap reaches the element. It is the border
//   box, grown where the element is hit outside it (a larger `::before`, a child that reaches out):
//   from 5 points along each edge the definition asks the page which elements lie under the
//   points 1 to 24 pt outside the edge (`elementsFromPoint`, which also lists covered elements),
//   and the target reaches the farthest point at which the element or one of its own is hit.
//   Points outside the window are not asked.
// - **The safe area**: the window less the insets that the page reads as `env(safe-area-inset-*)`.
// - **The docked panel** (step 130): `#sun-panel` whose bounds reach the window's bottom edge counts
//   by the bounds of its content: the union of what it holds, without its own background.

import type { Locator, Page } from '@playwright/test';
import { type Target, targetText } from './params.ts';
import type { World, WorldPart } from './world.ts';

/** A box of the window in pt, from its top left corner. */
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** 3.8: an edge, a size or a distance on the screen is met within ±0.5 pt unless a step gives a tolerance. */
export const EDGE_TOLERANCE = 0.5;

/** 6.11: the floating elements of VIEW-10, as far as they are shown. */
export const FLOATING_IDS = [
  'coordinates-label',
  'settings-button',
  'location-button',
  'attribution-button',
  'overlay-toggle',
  'overlay-status-card',
  'attribution',
  'first-run-hint',
  'debug-box',
  'sun-panel',
  'offline-notice',
  'slowed-notice',
] as const;

/** A shown floating element as steps 128 to 131 count it. */
export interface Floating {
  readonly id: string;
  /** Its visible bounds; for the docked panel the bounds of its content (step 130). */
  readonly bounds: Box;
  /** Its own visible bounds, also for the docked panel. */
  readonly drawn: Box;
  readonly touch: Box;
  /** `#sun-panel` whose bounds reach the window's bottom edge. */
  readonly docked: boolean;
}

/** The screen as steps 128 to 131 read it, in one reading. */
export interface Screen {
  readonly window: { readonly width: number; readonly height: number };
  readonly safeArea: Box;
  readonly floating: readonly Floating[];
  /** The bounds of `#crosshair`; null where it is not shown. */
  readonly crosshair: Box | null;
}

/** An element of a target, or one inside it, that clips its content (`overflow` other than `visible`). */
export interface ScrollPart {
  /** The element: its test id, or its tag. */
  readonly name: string;
  /** True for the target itself. */
  readonly self: boolean;
  readonly overflowX: string;
  readonly overflowY: string;
  readonly scrollTop: number;
  readonly scrollLeft: number;
  readonly scrollWidth: number;
  readonly scrollHeight: number;
  readonly clientWidth: number;
  readonly clientHeight: number;
}

/** A text of the screen that is not shown whole (step 132). */
export interface Cut {
  /** The test ids around the text, the nearest first, or its element's tag. */
  readonly where: string;
  readonly text: string;
  readonly how: string;
}

export interface Boxes extends WorldPart {
  /** The visible bounds of the one element of a target. */
  of(target: Target): Promise<Box>;
  /** The window, without the insets (step 45). */
  safeArea(): Promise<Box>;
  /** The touch target of the one element of a target (LOOK-5). Package 12. */
  touch(target: Target): Promise<Box>;
  /** The bounds of what the element holds, without its own background (step 130). Package 12. */
  content(target: Target): Promise<Box>;
  /** The window, the safe area, the shown floating elements and the crosshair's box. Package 12. */
  screen(): Promise<Screen>;
  /** The target and the elements inside it that clip their content, the target first. Package 12. */
  scrollParts(target: Target): Promise<ScrollPart[]>;
  /** The texts of the screen that are truncated or cut off (step 132). Package 12. */
  cuts(): Promise<Cut[]>;
}

// --- geometry ---------------------------------------------------------------------------------------

export const right = (b: Box): number => b.x + b.width;
export const bottom = (b: Box): number => b.y + b.height;

/** The edges of a box by name. */
export function edge(b: Box, which: 'left' | 'right' | 'top' | 'bottom'): number {
  if (which === 'left') return b.x;
  if (which === 'top') return b.y;
  return which === 'right' ? right(b) : bottom(b);
}

/** How far two boxes overlap along x and along y; a negative amount is a gap. */
export function overlaps(a: Box, b: Box): { readonly x: number; readonly y: number } {
  return {
    x: Math.min(right(a), right(b)) - Math.max(a.x, b.x),
    y: Math.min(bottom(a), bottom(b)) - Math.max(a.y, b.y),
  };
}

/**
 * The distance between two boxes: the shortest straight line between them where they lie apart; where they
 * overlap, minus the smaller of the two overlaps (how far one would have to move to stand clear).
 */
export function distance(a: Box, b: Box): number {
  const o = overlaps(a, b);
  if (o.x > 0 && o.y > 0) return -Math.min(o.x, o.y);
  const dx = Math.max(-o.x, 0);
  const dy = Math.max(-o.y, 0);
  return Math.hypot(dx, dy);
}

/** Whether two boxes share an area of more than the edge tolerance in each direction (steps 129, 229). */
export function overlap(a: Box, b: Box, tolerance = EDGE_TOLERANCE): boolean {
  const o = overlaps(a, b);
  return o.x > tolerance && o.y > tolerance;
}

export type Side = 'above' | 'below' | 'left of' | 'right of';

/** Step 124: the gap by which box `a` lies on that side of box `b`; negative where it does not. */
export function gapOn(a: Box, side: Side, b: Box): number {
  if (side === 'above') return b.y - bottom(a);
  if (side === 'below') return a.y - bottom(b);
  if (side === 'left of') return b.x - right(a);
  return a.x - right(b);
}

/** The part of a box inside another; null where they do not meet. */
export function intersect(a: Box, b: Box): Box | null {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const r = Math.min(right(a), right(b));
  const btm = Math.min(bottom(a), bottom(b));
  return r > x && btm > y ? { x, y, width: r - x, height: btm - y } : null;
}

/** A box grown by `by` on every side. */
export function grow(b: Box, by: number): Box {
  return { x: b.x - by, y: b.y - by, width: b.width + 2 * by, height: b.height + 2 * by };
}

export const centre = (b: Box): { readonly x: number; readonly y: number } => ({
  x: b.x + b.width / 2,
  y: b.y + b.height / 2,
});

/** A box as a step's message writes it. */
export function boxText(b: Box): string {
  const n = (v: number): string => String(Math.round(v * 100) / 100);
  return `${n(b.width)} × ${n(b.height)} pt at (${n(b.x)}, ${n(b.y)})`;
}

// --- the page's side --------------------------------------------------------------------------------

/** What `boxLibrary` gives; every box is in CSS px of the viewport, which is pt. */
export interface BoxLibrary {
  shown(element: Element): boolean;
  bounds(element: Element): Box;
  content(element: Element): Box;
  touch(element: Element): Box;
  insets(): { top: number; right: number; bottom: number; left: number };
  screen(ids: readonly string[]): Screen;
  scrollParts(element: Element): ScrollPart[];
  cuts(): Cut[];
}

/**
 * The library that runs in the page. The harness sends its source, so it uses nothing from outside its own
 * body.
 */
export function boxLibrary(): BoxLibrary {
  const REPLACED = new Set([
    'IMG',
    'SVG',
    'CANVAS',
    'VIDEO',
    'IFRAME',
    'INPUT',
    'SELECT',
    'TEXTAREA',
    'PROGRESS',
    'METER',
    'OBJECT',
    'EMBED',
  ]);
  const SKIPPED = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT', 'TITLE', 'DESC', 'METADATA', 'HEAD', 'OPTION']);
  const TOLERANCE = 0.5;
  const REACH = 24;

  const styleOf = (element: Element): CSSStyleDeclaration => getComputedStyle(element);
  const asBox = (r: DOMRect): Box => ({ x: r.left, y: r.top, width: r.width, height: r.height });
  const union = (a: Box | null, b: Box | null): Box | null => {
    if (a === null) return b;
    if (b === null) return a;
    const x = Math.min(a.x, b.x);
    const y = Math.min(a.y, b.y);
    return {
      x,
      y,
      width: Math.max(a.x + a.width, b.x + b.width) - x,
      height: Math.max(a.y + a.height, b.y + b.height) - y,
    };
  };

  const rendered = (element: Element): boolean => {
    if (!element.isConnected) return false;
    const check = (element as Element & { checkVisibility?: (options: object) => boolean }).checkVisibility;
    if (typeof check === 'function') {
      return check.call(element, { checkOpacity: true, checkVisibilityCSS: true, contentVisibilityAuto: true });
    }
    for (let at: Element | null = element; at; at = at.parentElement) {
      const style = styleOf(at);
      if (style.display === 'none' || style.opacity === '0') return false;
    }
    return styleOf(element).visibility === 'visible';
  };

  const hasBox = (element: Element): boolean => {
    for (const rect of element.getClientRects()) if (rect.width > 0 && rect.height > 0) return true;
    return false;
  };

  const shown = (element: Element): boolean => {
    if (!rendered(element)) return false;
    if (hasBox(element)) return true;
    if (styleOf(element).display !== 'contents') return false;
    for (const child of element.children) if (shown(child)) return true;
    return false;
  };

  const alpha = (colour: string): number => {
    if (colour === '' || colour === 'transparent') return 0;
    const slash = colour.lastIndexOf('/');
    if (slash >= 0) {
      const value = colour
        .slice(slash + 1)
        .replace(')', '')
        .trim();
      return value.endsWith('%') ? Number.parseFloat(value) / 100 : Number.parseFloat(value);
    }
    const rgba = /^rgba\(([^)]*)\)$/.exec(colour);
    if (rgba) {
      const parts = (rgba[1] ?? '').split(',');
      if (parts.length === 4) return Number.parseFloat(parts[3] ?? '1');
    }
    return 1;
  };

  // Whether the element draws a box of its own: a replaced element, a background, a border.
  const paints = (element: Element, style: CSSStyleDeclaration): boolean => {
    if (REPLACED.has(element.tagName.toUpperCase())) return true;
    if (alpha(style.backgroundColor) > 0 || style.backgroundImage !== 'none') return true;
    for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
      const width = Number.parseFloat(style.getPropertyValue(`border-${side.toLowerCase()}-width`));
      const kind = style.getPropertyValue(`border-${side.toLowerCase()}-style`);
      const colour = style.getPropertyValue(`border-${side.toLowerCase()}-color`);
      if (width > 0 && kind !== 'none' && kind !== 'hidden' && alpha(colour) > 0) return true;
    }
    return false;
  };

  const textBox = (node: Text): Box | null => {
    if ((node.nodeValue ?? '').trim() === '') return null;
    const range = document.createRange();
    range.selectNodeContents(node);
    let out: Box | null = null;
    for (const rect of range.getClientRects()) if (rect.width > 0 && rect.height > 0) out = union(out, asBox(rect));
    return out;
  };

  // The padding box of an element that clips its content, on the axes on which it clips.
  const clip = (element: Element, style: CSSStyleDeclaration, inner: Box | null): Box | null => {
    if (inner === null) return null;
    const clipsX = style.overflowX !== 'visible';
    const clipsY = style.overflowY !== 'visible';
    if (!clipsX && !clipsY) return inner;
    const own = element.getBoundingClientRect();
    const px = own.left + element.clientLeft;
    const py = own.top + element.clientTop;
    let x = inner.x;
    let y = inner.y;
    let r = inner.x + inner.width;
    let b = inner.y + inner.height;
    if (clipsX) {
      x = Math.max(x, px);
      r = Math.min(r, px + element.clientWidth);
    }
    if (clipsY) {
      y = Math.max(y, py);
      b = Math.min(b, py + element.clientHeight);
    }
    return r > x && b > y ? { x, y, width: r - x, height: b - y } : null;
  };

  // The bounds of what an element holds: its texts and the visible bounds of its elements.
  const held = (element: Element): Box | null => {
    let out: Box | null = null;
    for (const node of element.childNodes) {
      if (node.nodeType === 3) out = union(out, textBox(node as Text));
      else if (node.nodeType === 1) out = union(out, visible(node as Element));
    }
    return out;
  };

  const visible = (element: Element): Box | null => {
    if (SKIPPED.has(element.tagName.toUpperCase()) || !shown(element)) return null;
    const style = styleOf(element);
    if (style.display === 'contents') return held(element);
    const own = element.getBoundingClientRect();
    if (own.width > 0 && own.height > 0 && paints(element, style)) return asBox(own);
    return clip(element, style, held(element));
  };

  const bounds = (element: Element): Box => visible(element) ?? asBox(element.getBoundingClientRect());

  const content = (element: Element): Box => {
    const style = styleOf(element);
    return clip(element, style, held(element)) ?? bounds(element);
  };

  const touch = (element: Element): Box => {
    const own = element.getBoundingClientRect();
    // The point that stands for the pt from x to x + 1: Chromium hits a list of elements with the square of
    // 1 pt from the point, other engines with the point itself; both reach the pt's column and no other.
    const hit = (x: number, y: number): boolean => {
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return false;
      for (const at of document.elementsFromPoint(x, y)) if (at === element || element.contains(at)) return true;
      return false;
    };
    const shares = [0.1, 0.3, 0.5, 0.7, 0.9];
    let left = own.left;
    let top = own.top;
    let r = own.right;
    let b = own.bottom;
    for (const share of shares) {
      const y = own.top + own.height * share;
      const x = own.left + own.width * share;
      for (let d = 1; d <= REACH; d++) {
        if (hit(own.left - d, y)) left = Math.min(left, own.left - d);
        if (hit(own.right + d - 1, y)) r = Math.max(r, own.right + d);
        if (hit(x, own.top - d)) top = Math.min(top, own.top - d);
        if (hit(x, own.bottom + d - 1)) b = Math.max(b, own.bottom + d);
      }
    }
    return { x: left, y: top, width: r - left, height: b - top };
  };

  const insets = (): { top: number; right: number; bottom: number; left: number } => {
    const probe = document.createElement('div');
    probe.style.cssText =
      'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
      'padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
    document.documentElement.append(probe);
    const style = styleOf(probe);
    const out = {
      top: Number.parseFloat(style.paddingTop) || 0,
      right: Number.parseFloat(style.paddingRight) || 0,
      bottom: Number.parseFloat(style.paddingBottom) || 0,
      left: Number.parseFloat(style.paddingLeft) || 0,
    };
    probe.remove();
    return out;
  };

  const byId = (id: string): Element[] => [...document.querySelectorAll(`[data-testid="${CSS.escape(id)}"]`)];

  const screen = (ids: readonly string[]): Screen => {
    const width = innerWidth;
    const height = innerHeight;
    const i = insets();
    const floating: Floating[] = [];
    for (const id of ids) {
      const found = byId(id).filter(shown);
      if (found.length > 1) throw new Error(`#${id} is shown ${found.length} times: a test id is unique (LOOK-6)`);
      const element = found[0];
      if (element === undefined) continue;
      const drawn = bounds(element);
      const docked = id === 'sun-panel' && drawn.y + drawn.height >= height - TOLERANCE;
      const inner = docked ? content(element) : drawn;
      floating.push({ id, bounds: inner, drawn, touch: docked ? inner : touch(element), docked });
    }
    const cross = byId('crosshair').filter(shown);
    if (cross.length > 1) throw new Error(`#crosshair is shown ${cross.length} times: a test id is unique (LOOK-6)`);
    return {
      window: { width, height },
      safeArea: { x: i.left, y: i.top, width: width - i.left - i.right, height: height - i.top - i.bottom },
      floating,
      crosshair: cross[0] === undefined ? null : bounds(cross[0]),
    };
  };

  const nameOf = (element: Element): string => {
    const id = element.getAttribute('data-testid');
    return id ? `#${id}` : `<${element.tagName.toLowerCase()}>`;
  };

  const scrollParts = (element: Element): ScrollPart[] => {
    const out: ScrollPart[] = [];
    for (const at of [element, ...element.querySelectorAll('*')]) {
      if (!shown(at)) continue;
      const style = styleOf(at);
      if (style.overflowX === 'visible' && style.overflowY === 'visible') continue;
      out.push({
        name: nameOf(at),
        self: at === element,
        overflowX: style.overflowX,
        overflowY: style.overflowY,
        scrollTop: at.scrollTop,
        scrollLeft: at.scrollLeft,
        scrollWidth: at.scrollWidth,
        scrollHeight: at.scrollHeight,
        clientWidth: at.clientWidth,
        clientHeight: at.clientHeight,
      });
    }
    return out;
  };

  const where = (element: Element): string => {
    const ids: string[] = [];
    for (let at: Element | null = element; at; at = at.parentElement) {
      const id = at.getAttribute('data-testid');
      if (id) ids.push(`#${id}`);
    }
    return ids.length > 0 ? ids.join(' in ') : `<${element.tagName.toLowerCase()}>`;
  };

  // Step 132: a text is cut off where a part of it lies outside the box of an element that clips without
  // scrolling, or outside the window where nothing scrolls it into view. Inside an element that scrolls, the
  // text can be scrolled into view: from there on the scrolling element's box stands for it.
  const cuts = (): Cut[] => {
    const found: Cut[] = [];
    const scrolls = (overflow: string): boolean =>
      overflow === 'auto' || overflow === 'scroll' || overflow === 'overlay';
    const root = document.scrollingElement ?? document.documentElement;
    const rootStyle = styleOf(document.documentElement);
    const bodyStyle = document.body ? styleOf(document.body) : rootStyle;
    const pageScrollsX =
      root.scrollWidth > root.clientWidth && rootStyle.overflowX !== 'hidden' && bodyStyle.overflowX !== 'hidden';
    const pageScrollsY =
      root.scrollHeight > root.clientHeight && rootStyle.overflowY !== 'hidden' && bodyStyle.overflowY !== 'hidden';
    const check = (element: Element, start: Box, text: string): void => {
      let x0 = start.x;
      let x1 = start.x + start.width;
      let y0 = start.y;
      let y1 = start.y + start.height;
      let fixed = false;
      const outside = (how: string): void => {
        found.push({ where: where(element), text: text.slice(0, 80), how });
      };
      for (let at: Element | null = element; at && at !== document.documentElement; at = at.parentElement) {
        const style = styleOf(at);
        if (at !== element || style.display !== 'contents') {
          const own = at.getBoundingClientRect();
          // The inside of the element's borders, less a scroll bar. clientWidth and clientHeight are whole
          // pixels between snapped edges and may reach up to a pixel past the box that is drawn: the
          // fractional box of the element and its borders bounds them.
          const border = (side: string): number => Number.parseFloat(style.getPropertyValue(side)) || 0;
          const px0 = Math.max(own.left + at.clientLeft, own.left + border('border-left-width'));
          const py0 = Math.max(own.top + at.clientTop, own.top + border('border-top-width'));
          const px1 = Math.min(own.left + at.clientLeft + at.clientWidth, own.right - border('border-right-width'));
          const py1 = Math.min(own.top + at.clientTop + at.clientHeight, own.bottom - border('border-bottom-width'));
          if (style.overflowX !== 'visible') {
            if (scrolls(style.overflowX)) {
              x0 = Math.max(px0, Math.min(x0, px1));
              x1 = Math.min(px1, Math.max(x1, px0));
            } else if (x0 < px0 - TOLERANCE || x1 > px1 + TOLERANCE) {
              outside(
                `it reaches past the ${x0 < px0 - TOLERANCE ? 'left' : 'right'} edge of ${nameOf(at)}, which clips it`,
              );
              return;
            }
          }
          if (style.overflowY !== 'visible') {
            if (scrolls(style.overflowY)) {
              y0 = Math.max(py0, Math.min(y0, py1));
              y1 = Math.min(py1, Math.max(y1, py0));
            } else if (y0 < py0 - TOLERANCE || y1 > py1 + TOLERANCE) {
              outside(
                `it reaches past the ${y0 < py0 - TOLERANCE ? 'top' : 'bottom'} edge of ${nameOf(at)}, which clips it`,
              );
              return;
            }
          }
        }
        if (style.position === 'fixed') {
          fixed = true;
          break;
        }
      }
      const width = innerWidth;
      const height = innerHeight;
      if ((fixed || !pageScrollsX) && (x0 < -TOLERANCE || x1 > width + TOLERANCE)) {
        outside(`it reaches past the ${x0 < -TOLERANCE ? 'left' : 'right'} edge of the window`);
      } else if ((fixed || !pageScrollsY) && (y0 < -TOLERANCE || y1 > height + TOLERANCE)) {
        outside(`it reaches past the ${y0 < -TOLERANCE ? 'top' : 'bottom'} edge of the window`);
      }
    };
    const debug = (element: Element): boolean => element.closest('[data-testid="debug-box"]') !== null;
    const walker = document.createTreeWalker(document.body ?? document.documentElement, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement;
      const text = (node.nodeValue ?? '').replace(/\s+/g, ' ').trim();
      if (parent === null || text === '' || SKIPPED.has(parent.tagName.toUpperCase())) continue;
      if (parent.closest('svg') !== null && parent.tagName.toUpperCase() !== 'TEXT') continue;
      if (debug(parent) || !shown(parent)) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const rect of range.getClientRects()) {
        if (rect.width <= 0 || rect.height <= 0) continue;
        const before = found.length;
        check(parent, asBox(rect), text);
        if (found.length > before) break;
      }
    }
    // A field's own text: its value runs past the field.
    for (const field of document.querySelectorAll('input, textarea')) {
      const input = field as HTMLInputElement;
      const type = (input.getAttribute('type') ?? 'text').toLowerCase();
      if (
        ['hidden', 'checkbox', 'radio', 'range', 'file', 'color', 'image', 'button', 'submit', 'reset'].includes(type)
      )
        continue;
      if (input.value === '' || debug(input) || !shown(input)) continue;
      if (input.scrollWidth > input.clientWidth + TOLERANCE) {
        found.push({ where: where(input), text: input.value.slice(0, 80), how: 'it is wider than its field' });
      }
    }
    return found;
  };

  return { shown, bounds, content, touch, insets, screen, scrollParts, cuts };
}

const calls = new Map<string, (element: Element) => unknown>();

/** A function for `locator.evaluate` that calls a function of the library with the element. */
function call<K extends 'bounds' | 'content' | 'touch' | 'scrollParts' | 'shown'>(
  method: K,
): (element: Element) => ReturnType<BoxLibrary[K]> {
  let fn = calls.get(method);
  if (fn === undefined) {
    fn = new Function('element', `return (${boxLibrary.toString()})().${method}(element);`) as (
      element: Element,
    ) => unknown;
    calls.set(method, fn);
  }
  return fn as (element: Element) => ReturnType<BoxLibrary[K]>;
}

/** Calls a function of the library that takes no element, in the page. */
function onPage<T>(page: Page, expression: string): Promise<T> {
  return page.evaluate(`(${boxLibrary.toString()})().${expression}`) as Promise<T>;
}

export function createBoxes(world: World): Boxes {
  const element = async (target: Target): Promise<Locator> => {
    const locator = await world.one(target);
    if (!(await locator.evaluate(call('shown')))) throw new Error(`${targetText(target)} is not shown`);
    return locator;
  };
  return {
    async of(target) {
      return (await element(target)).evaluate(call('bounds'));
    },
    async touch(target) {
      return (await element(target)).evaluate(call('touch'));
    },
    async content(target) {
      return (await element(target)).evaluate(call('content'));
    },
    async safeArea() {
      return (await onPage<Screen>(world.page, 'screen([])')).safeArea;
    },
    screen() {
      return onPage<Screen>(world.page, `screen(${JSON.stringify(FLOATING_IDS)})`);
    },
    async scrollParts(target) {
      return (await element(target)).evaluate(call('scrollParts'));
    },
    cuts() {
      return onPage<Cut[]>(world.page, 'cuts()');
    },
  };
}
