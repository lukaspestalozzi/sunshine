// PERF-10's measurement (SEAMS.md `timed`): the `Sun & shade` day of a visible area after a pan by
// half a screen, reusing the complete day of the area before the pan (SHADE-14), against a fresh
// day of the same area. Both run every step on every worker, one step after another, with the
// night rule's shared step (SHADE-12); a day's time is the sum of its steps' durations in the
// workers (real time). The day before the pan is computed once and kept for the next call.

import type { HorizonProfile } from '../../core/horizon';
import { latOfMercY, lonOfMercX } from '../../core/geo';
import { viewMerc, type OverlayView } from '../../core/overlay-grid';
import { isNightSun, sunOfArea } from '../../core/overlay-sweep';
import { dayContaining, steps as dayStepsOf } from '../../core/time';
import { Day, type StepData } from './days';
import type { OverlayPool } from './overlay-pool';
import { planReuse } from './reuse';

let before: { key: string; day: Day } | null = null;

async function computeDay(pool: OverlayPool, day: Day, horizon: HorizonProfile | null, reuseFrom: Day | null): Promise<number> {
  const all = Array.from({ length: pool.size }, (_, k) => k);
  const plan = reuseFrom ? planReuse(reuseFrom, day) : null;
  let ms = 0;
  let night: StepData | null = null;
  for (let i = 0; i < day.times.length; i++) {
    const t = day.times[i];
    const sun = sunOfArea(day.view.lat, day.view.lon, t);
    if (night && isNightSun(sun)) {
      day.store(i, night);
      continue;
    }
    const earlier = plan && !isNightSun(sun) ? plan.stepOf(t) : null;
    let data: StepData;
    if (plan && earlier) {
      const layers: StepData['layers'] = [...earlier];
      for (const part of plan.parts) {
        const r = await pool.computeStep(part.view, day.cell, sunOfArea(part.view.lat, part.view.lon, t), all, horizon);
        ms += r.ms;
        layers.push({ grid: r.grid, bounds: part.bounds });
      }
      data = { layers, night: false, hasUnknown: layers.some((l) => l.grid.hasUnknown), centreCode: -1 };
    } else {
      const r = await pool.computeStep(day.view, day.cell, sun, all, horizon);
      ms += r.ms;
      data = { layers: [{ grid: r.grid, bounds: null }], night: r.grid.night, hasUnknown: r.grid.hasUnknown, centreCode: -1 };
      if (data.night) night = data;
    }
    day.store(i, data);
  }
  return ms;
}

/** The duration of the reusing day (fresh = false) or of the fresh day (fresh = true) of `view`, ms. */
export async function panDayTiming(
  pool: OverlayPool,
  view: OverlayView,
  res: { cell: number; step: number },
  time: number,
  zone: string,
  horizon: HorizonProfile | null,
  fresh: boolean,
): Promise<number> {
  const cal = dayContaining(time, zone);
  const times = dayStepsOf(cal, res.step);
  if (fresh) return computeDay(pool, new Day(view, cal, res.cell, res.step, times), horizon, null);
  // The area before the pan: half a screen to the west.
  const m = viewMerc(view);
  const shift = (m.x1 - m.x0) / 2;
  const beforeView: OverlayView = { ...view, lon: lonOfMercX((m.x0 + m.x1) / 2 - shift), lat: latOfMercY((m.y0 + m.y1) / 2) };
  const key = `${JSON.stringify(beforeView)}|${cal.start}|${res.cell}/${res.step}`;
  if (!before || before.key !== key) {
    const d = new Day(beforeView, cal, res.cell, res.step, times);
    await computeDay(pool, d, horizon, null);
    before = { key, day: d };
  }
  return computeDay(pool, new Day(view, cal, res.cell, res.step, times), horizon, before.day);
}
