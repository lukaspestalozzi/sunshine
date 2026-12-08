// Pure geometry of the map screen (UI-13, UI-14, UI-16, UI-17, UI-21): the layout choice, the
// give-way rules of the top column and the sun line's length. Sizes in pt.

export interface Insets {
  T: number;
  B: number;
  L: number;
  R: number;
}

export interface LayoutChoice {
  mode: 'compact' | 'wide';
  /** Compact: the column width C. Wide: the left column width W. */
  W: number;
  /** Wide: the right column width Wr (compact: C). */
  Wr: number;
}

/** UI-13: compact in portrait windows narrower than 600 pt and wherever W or Wr would be below 240 pt. */
export function chooseLayout(w: number, h: number, i: Insets): LayoutChoice {
  const W = Math.min(360, w / 2 - i.L - 40);
  const Wr = Math.min(360, w / 2 - i.R - 40);
  if ((w <= h && w < 600) || W < 240 || Wr < 240) {
    const C = w - i.L - i.R - 16;
    return { mode: 'compact', W: C, Wr: C };
  }
  return { mode: 'wide', W, Wr };
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** An item of a top group that may give way (UI-14, UI-17). */
export interface StackItem {
  id: string;
  natural: number;
  /** The smallest height it may shrink to and scroll; equal to natural when it does not shrink. */
  min: number;
  /** Debug box: heights of its lines (it loses its lowest lines; padding 6 + 6). */
  lines?: number[];
}

export interface Placed {
  id: string;
  y: number;
  h: number;
  /** Debug box: number of lines shown. */
  lines?: number;
}

/**
 * Places items from `startY`, 8 pt apart, ending by `limit`, giving way in this order (UI-14):
 * the debug box loses lines (gone when not one fits), the top card shrinks to its minimum, then
 * the status card, then the top card goes, then the status card goes. Items not named `debug`,
 * `top` or `status` keep their size. In the wide left column (`panelShrink`) the caller handles
 * the panel between steps; see placeWideLeft.
 */
export function stack(startY: number, items: StackItem[], limit: number, order: ('top' | 'status')[] = ['top', 'status']): Placed[] {
  let list = items.map((it) => ({ ...it, h: it.natural }));
  const end = () => {
    let y = startY;
    let last = startY - 8;
    for (const it of list) {
      if (it.h <= 0) continue;
      last = y + it.h;
      y = last + 8;
    }
    return last;
  };
  const fitDebug = () => {
    const dbg = list.find((it) => it.id === 'debug');
    if (!dbg || !dbg.lines) return;
    dbg.h = dbg.natural;
    if (end() <= limit) return;
    // Room left for the debug box: from its top to the limit.
    let y = startY;
    for (const it of list) {
      if (it === dbg) break;
      if (it.h > 0) y += it.h + 8;
    }
    const room = limit - y;
    let h = 12;
    let n = 0;
    for (const lh of dbg.lines) {
      if (h + lh > room) break;
      h += lh;
      n++;
    }
    dbg.h = n > 0 ? h : 0;
  };
  const shrink = (id: string) => {
    const it = list.find((x) => x.id === id);
    if (!it || it.h <= 0) return;
    const over = end() - limit;
    if (over <= 0) return;
    it.h = Math.max(it.min, it.h - over);
  };
  const drop = (id: string) => {
    const it = list.find((x) => x.id === id);
    if (it) it.h = 0;
  };
  fitDebug();
  if (end() > limit) {
    const dbg = list.find((it) => it.id === 'debug');
    if (dbg) dbg.h = 0;
    for (const id of order) {
      shrink(id);
      if (end() <= limit) break;
    }
    if (end() > limit) {
      for (const id of order) {
        // Restore the shrunk sizes before dropping, then shrink again what remains.
        drop(id);
        list = list.map((it) => (it.h > 0 && it.id !== 'debug' ? { ...it, h: it.natural } : it));
        for (const id2 of order) shrink(id2);
        if (end() <= limit) break;
      }
    }
    fitDebug();
  }
  const out: Placed[] = [];
  let y = startY;
  for (const it of list) {
    if (it.h <= 0) continue;
    const p: Placed = { id: it.id, y, h: it.h };
    if (it.lines) {
      let hh = 12;
      let n = 0;
      for (const lh of it.lines) {
        if (hh + lh > it.h + 0.01) break;
        hh += lh;
        n++;
      }
      p.lines = n;
    }
    out.push(p);
    y += it.h + 8;
  }
  return out;
}

/**
 * The distance along a ray from (cx, cy) in direction (dx, dy) (unit) at which it enters a rect,
 * or Infinity. A ray starting inside the rect enters at 0.
 */
export function rayEnters(cx: number, cy: number, dx: number, dy: number, r: Rect): number {
  let t0 = 0;
  let t1 = Infinity;
  const axes: [number, number, number, number][] = [
    [cx, dx, r.x, r.x + r.w],
    [cy, dy, r.y, r.y + r.h],
  ];
  for (const [p, d, lo, hi] of axes) {
    if (Math.abs(d) < 1e-12) {
      if (p < lo || p > hi) return Infinity;
    } else {
      let a = (lo - p) / d;
      let b = (hi - p) / d;
      if (a > b) [a, b] = [b, a];
      t0 = Math.max(t0, a);
      t1 = Math.min(t1, b);
      if (t0 > t1) return Infinity;
    }
  }
  return t0;
}

/**
 * The sun line's length (UI-16): nominal 30 % of the map's shorter side; it ends 8 pt before the
 * first floating element it would reach within its nominal length plus 8 pt, but is at least 40 pt.
 */
export function sunLineLength(cx: number, cy: number, azimuthDeg: number, mapW: number, mapH: number, rects: Rect[]): number {
  const nominal = 0.3 * Math.min(mapW, mapH);
  const a = (azimuthDeg * Math.PI) / 180;
  const dx = Math.sin(a);
  const dy = -Math.cos(a);
  let first = Infinity;
  for (const r of rects) {
    if (r.w <= 0 || r.h <= 0) continue;
    first = Math.min(first, rayEnters(cx, cy, dx, dy, r));
  }
  if (first > nominal + 8) return nominal;
  return Math.max(40, first - 8);
}
