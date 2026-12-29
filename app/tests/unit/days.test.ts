import { describe, expect, test } from 'vitest';
import { cellsOf, covers, packStates, SHADE, sharedCells, SUN } from '../../src/core/cells';
import { dayOf } from '../../src/core/time';
import { KeptDays, type OverlayDay } from '../../src/state/days';
import { viewAt } from './cells';

const MINUTE_MS = 60_000;
const NORMAL = { cellPt: 2, stepMs: 5 * MINUTE_MS };
const INTERLAKEN = { lat: 46.6863, lon: 7.8632 };
const TROMSO = { lat: 69.6492, lon: 18.9553 };
const dayAtZurich = (year: number, month: number, day: number) => dayOf({ year, month, day }, 'Europe/Zurich');
const WINTER = dayAtZurich(2025, 12, 21);

/** Computes a step: all in one state. */
function compute(day: OverlayDay, step: number, state = SUN, unknown = 0): void {
  const { area } = day;
  day.keep(step, packStates(new Uint8Array(area.columns * area.rows).fill(state), area), unknown, 0);
}
/** The position so many pt to the right and below. */
const movedBy = ({ lat, lon }: typeof INTERLAKEN, x: number, y: number, zoom = 12) => {
  const perPt = 360 / (512 * 2 ** zoom);
  return { lat: lat - y * perPt * Math.cos((lat * Math.PI) / 180), lon: lon + x * perPt };
};

describe('E04-REQ-25: the steps of a day', () => {
  test.each([
    ['with 23 hours', dayAtZurich(2026, 3, 29), INTERLAKEN, 276],
    ['with 25 hours', dayAtZurich(2026, 10, 25), INTERLAKEN, 300],
    ['without sunset', dayAtZurich(2026, 6, 21), TROMSO, 288],
  ])('a day %s has its real steps', (_, day, place, steps) => {
    const used = new KeptDays().use(viewAt(place, 12), day, NORMAL);
    expect(used.suns.length).toBe(steps);
    if (place === TROMSO) expect(used.count.steps).toBe(steps);
  });

  test('where the sun is down there is nothing to compute (SKY-4)', () => {
    const polarNight = new KeptDays().use(viewAt(TROMSO, 12), WINTER, NORMAL);
    expect(polarNight.count).toEqual({ ready: 0, steps: 0 });
    expect(polarNight.nextFrom(144)).toBeNull();
    expect(polarNight.at(144)).toBe('night');
  });

  test('the nearest steps come first, and none twice', () => {
    const day = new KeptDays().use(viewAt(INTERLAKEN, 12), WINTER, NORMAL);
    const order: number[] = [];
    for (let next = day.nextFrom(144); next !== null; next = day.nextFrom(144)) {
      order.push(next);
      compute(day, next);
    }
    expect(order.slice(0, 5)).toEqual([144, 145, 143, 146, 142]);
    expect(new Set(order).size).toBe(order.length);
    expect(day.count).toEqual({ ready: order.length, steps: order.length });
    expect(order.length).toBe(101);
  });

  test('E04-REQ-31: a step with unknown cells is computed again once', () => {
    const day = new KeptDays().use(viewAt(INTERLAKEN, 12), WINTER, NORMAL);
    compute(day, 144, SUN, 7);
    compute(day, 145);
    expect(day.isToDo(144)).toBe(false);
    day.outdate();
    expect([day.isToDo(144), day.isToDo(145)]).toEqual([true, false]);
    // It is shown until then.
    expect(day.at(144)).toBeInstanceOf(Uint8Array);
    compute(day, 144, SUN, 7);
    expect(day.isToDo(144)).toBe(false);
  });
});

describe('E04-REQ-30, E04-REQ-32: the kept days', () => {
  const view = viewAt(INTERLAKEN, 12);

  test('the same area, date and resolution find their day again', () => {
    const kept = new KeptDays();
    const first = kept.use(view, WINTER, NORMAL);
    compute(first, 144);
    const nextDay = kept.use(view, dayAtZurich(2025, 12, 22), NORMAL);
    compute(nextDay, 144);
    const fast = kept.use(view, WINTER, { cellPt: 4, stepMs: 10 * MINUTE_MS });
    compute(fast, 72);
    const slower = kept.use(view, WINTER, { cellPt: 2, stepMs: 10 * MINUTE_MS });
    compute(slower, 72);
    const closer = kept.use(viewAt(INTERLAKEN, 13), WINTER, NORMAL);
    compute(closer, 144);
    expect(new Set([first, nextDay, fast, slower, closer]).size).toBe(5);
    expect(kept.count).toBe(5);
    expect(kept.use(view, dayAtZurich(2025, 12, 21), NORMAL)).toBe(first);
    // A smaller window has no other cells.
    expect(kept.use(viewAt(INTERLAKEN, 12, 300, 600), WINTER, NORMAL)).toBe(first);
    expect(kept.use(viewAt(INTERLAKEN, 12, 500, 900), WINTER, NORMAL)).not.toBe(first);
  });

  test('after a move, a day takes the sun and the cells of the day beside it', () => {
    const kept = new KeptDays();
    const first = kept.use(view, WINTER, NORMAL);
    compute(first, 144, SHADE);
    const moved = kept.use(viewAt(movedBy(INTERLAKEN, 0, -425), 12), WINTER, NORMAL);
    expect(moved).not.toBe(first);
    expect(moved.origin).toBe(first.origin);
    const known = kept.known(moved, 144);
    expect(known?.area).toBe(first.area);
    expect(sharedCells(first.area, moved.area) / (moved.area.columns * moved.area.rows)).toBeCloseTo(0.5, 1);
    expect(kept.known(moved, 145)).toBeNull();
    // The one that shares the most, where several have the step.
    compute(moved, 144);
    const further = kept.use(viewAt(movedBy(INTERLAKEN, 0, -500), 12), WINTER, NORMAL);
    expect(kept.known(further, 144)?.area).toBe(moved.area);
  });

  test('a day whose sun would be off by more than 0.1° begins anew', () => {
    const kept = new KeptDays();
    let last = kept.use(view, WINTER, NORMAL);
    compute(last, 144);
    const { origin } = last;
    let moves = 0;
    while (last.origin === origin) {
      last = kept.use(viewAt(movedBy(INTERLAKEN, 0, -200 * ++moves), 12), WINTER, NORMAL);
      compute(last, 144);
    }
    // 200 pt are 2.6 km or 0.024° here.
    expect(moves).toBe(5);
    expect(kept.known(kept.use(viewAt(movedBy(INTERLAKEN, 0, -1200), 12), WINTER, NORMAL), 144)?.area).toBe(last.area);
  });

  test('E04-REQ-21: beyond the limit the longest unused day goes, never the one in use', () => {
    const { area } = new KeptDays().use(view, WINTER, NORMAL);
    const stepBytes = Math.ceil(area.columns / 4) * area.rows;
    const kept = new KeptDays(stepBytes * 5);
    const dates = [21, 22, 23].map((date) => dayAtZurich(2025, 12, date));
    for (const date of dates) {
      const day = kept.use(view, date, NORMAL);
      for (const step of [144, 145]) {
        compute(day, step);
        kept.makeRoom();
      }
    }
    expect(kept.count).toBe(2);
    expect(kept.bytes).toBe(4 * stepBytes);
    expect(kept.use(view, dates[1] as never, NORMAL).count.ready).toBe(2);
    const used = kept.use(view, dates[0] as never, NORMAL);
    expect(used.count.ready).toBe(0);
    for (let step = 120; step < 130; step++) {
      compute(used, step);
      kept.makeRoom();
    }
    expect([kept.count, used.count.ready]).toEqual([1, 10]);
  });

  test('a day that came to nothing is not kept', () => {
    const kept = new KeptDays();
    kept.use(view, WINTER, NORMAL);
    kept.use(view, dayAtZurich(2025, 12, 22), NORMAL);
    expect(kept.count).toBe(1);
  });

  test('a day covers its view', () => {
    const day = new KeptDays().use(view, WINTER, NORMAL);
    expect(covers(day.area, cellsOf(view, 2))).toBe(true);
  });
});
