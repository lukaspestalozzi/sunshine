// Reusing results after a camera move (SHADE-14, DEBUG-6 `Reused`; C.3). When the camera rests on
// a new area that overlaps a kept day of the same date and resolution, computed at the same map
// zoom or up to one level higher, the new day takes that day's grids where it covers the new area
// and computes only the rest: the uncovered part of the new area, cut in its Web-Mercator frame
// into at most four rectangles (full-width strips above and below, pieces left and right in the
// middle band), each a computed area of its own with its own centre and sun (SHADE-2). A piece
// narrower than one cell is widened by one cell into the covered part. A point takes the earlier
// grid's state inside the earlier area, else the first piece's that holds it (piece bounds grown by
// 3 cells). Only whole earlier steps are combined (the depth stays at 2); while online, an earlier
// day with unknown cells is not reused; at least a quarter of the new area must be covered.

import { latOfMercY, lonOfMercX } from '../../core/geo';
import { viewMerc, type Grid, type OverlayView } from '../../core/overlay-grid';
import type { Day, MercRect, StepData } from './days';

export interface ReusePart {
  view: OverlayView;
  bounds: MercRect;
}

export interface ReusePlan {
  /** The share of the new area covered by the earlier day, percent (DEBUG-6). */
  percent: number;
  parts: ReusePart[];
  /** The earlier day's layers at an instant, bounded by the earlier area; null when not usable. */
  stepOf(t: number): StepData['layers'] | null;
}

const MIN_SHARE = 0.25;

function intersect(a: MercRect, b: MercRect): MercRect | null {
  const r = { x0: Math.max(a.x0, b.x0), x1: Math.min(a.x1, b.x1), y0: Math.max(a.y0, b.y0), y1: Math.min(a.y1, b.y1) };
  return r.x0 < r.x1 && r.y0 < r.y1 ? r : null;
}

const area = (r: MercRect) => (r.x1 - r.x0) * (r.y1 - r.y0);

/** Of the kept days that SHADE-14 allows, the one covering the largest share of the new day's area. */
export function reusableDay(days: Day[], day: Day, online: boolean): Day | null {
  const n = viewMerc(day.view);
  let best: Day | null = null;
  let bestShare = 0;
  for (const d of days) {
    if (d === day || d.day.start !== day.day.start || d.cell !== day.cell || d.step !== day.step) continue;
    // Not from a lower map zoom; from the same zoom or up to one level higher.
    if (d.view.zoom < day.view.zoom || d.view.zoom > day.view.zoom + 1) continue;
    if (d.computed === 0) continue;
    if (online && d.hasUnknown()) continue;
    const i = intersect(n, viewMerc(d.view));
    if (!i) continue;
    const share = area(i) / area(n);
    if (share > bestShare) {
      best = d;
      bestShare = share;
    }
  }
  return bestShare >= MIN_SHARE ? best : null;
}

/** The plan of a new day that reuses `earlier` (see the file comment); null when nothing is left to reuse. */
export function planReuse(earlier: Day, day: Day): ReusePlan | null {
  const n = viewMerc(day.view);
  const e = viewMerc(earlier.view);
  const cov = intersect(n, e);
  if (!cov) return null;
  const world = 512 * 2 ** day.view.zoom;
  const cell = day.cell / world;
  const rects: MercRect[] = [];
  if (cov.y0 > n.y0) rects.push({ x0: n.x0, x1: n.x1, y0: n.y0, y1: cov.y0 });
  if (cov.y1 < n.y1) rects.push({ x0: n.x0, x1: n.x1, y0: cov.y1, y1: n.y1 });
  if (cov.x0 > n.x0) rects.push({ x0: n.x0, x1: cov.x0, y0: cov.y0, y1: cov.y1 });
  if (cov.x1 < n.x1) rects.push({ x0: cov.x1, x1: n.x1, y0: cov.y0, y1: cov.y1 });
  const parts: ReusePart[] = rects.map((r) => {
    const q = { ...r };
    if (q.x1 - q.x0 < cell) {
      if (q.x0 === n.x0) q.x1 += cell;
      else q.x0 -= cell;
    }
    if (q.y1 - q.y0 < cell) {
      if (q.y0 === n.y0) q.y1 += cell;
      else q.y0 -= cell;
    }
    const view: OverlayView = {
      lat: latOfMercY((q.y0 + q.y1) / 2),
      lon: lonOfMercX((q.x0 + q.x1) / 2),
      zoom: day.view.zoom,
      width: (q.x1 - q.x0) * world,
      height: (q.y1 - q.y0) * world,
    };
    const g = 3 * cell;
    return { view, bounds: { x0: q.x0 - g, x1: q.x1 + g, y0: q.y0 - g, y1: q.y1 + g } };
  });
  const percent = (area(cov) * 100) / area(n);
  // The earlier day's usable grids, taken now (not the day itself, which may be dropped).
  const usable = new Map<number, Grid>();
  earlier.times.forEach((t, i) => {
    const s = earlier.steps[i];
    if (s && s.layers.length === 1 && !s.night) usable.set(t, s.layers[0].grid);
  });
  return {
    percent,
    parts,
    stepOf(t: number) {
      const g = usable.get(t);
      return g ? [{ grid: g, bounds: e }] : null;
    },
  };
}
