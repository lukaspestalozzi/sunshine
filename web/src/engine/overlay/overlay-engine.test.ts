import { describe, expect, it } from 'vitest';
import { latOfMercY, lonOfMercX } from '../../core/geo';
import { CODE_SHADE, CODE_SUN, CODE_UNKNOWN, gridGeometry, packedLength, setCode, viewMerc, type Grid, type OverlayView } from '../../core/overlay-grid';
import { rasterize } from '../../core/overlay-raster';
import { Day, DayCache, MIN_KEPT_DAYS, stepCodeAt, type StepData } from './days';
import { planReuse, reusableDay } from './reuse';

const VIEW: OverlayView = { lat: 46.5935, lon: 7.9091, zoom: 12, width: 40, height: 60 };
const CAL = { start: Date.UTC(2025, 11, 20, 23), end: Date.UTC(2025, 11, 21, 23) };
const TIMES = [CAL.start, CAL.start + 300_000, CAL.start + 600_000];

function grid(view: OverlayView, code: (i: number) => number, azimuth = 200): Grid {
  const g = gridGeometry(view, 2, azimuth);
  const codes = new Uint8Array(packedLength(g.total));
  for (let i = 0; i < g.total; i++) setCode(codes, i, code(i));
  return { geometry: g, codes, sun: { azimuth, upperEdge: 10 }, night: false, hasUnknown: false };
}

const words = (rgba: Uint8ClampedArray) => new Uint32Array(rgba.buffer, rgba.byteOffset, rgba.length / 4);

describe('the image of a step (SHADE-8, UI-34, UI-35)', () => {
  it('is 1 px per pt, Shade where shade, clear where sun', () => {
    const shade = rasterize(VIEW, [{ geometry: grid(VIEW, () => CODE_SHADE).geometry, codes: grid(VIEW, () => CODE_SHADE).codes, bounds: null }]);
    expect([shade.width, shade.height]).toEqual([40, 60]);
    for (let k = 0; k < shade.rgba.length; k += 4) expect([...shade.rgba.subarray(k, k + 4)]).toEqual([0x3a, 0x64, 0x96, 255]);
    const g = grid(VIEW, () => CODE_SUN);
    const sun = rasterize(VIEW, [{ geometry: g.geometry, codes: g.codes, bounds: null }]);
    expect(words(sun.rgba).every((w) => w === 0)).toBe(true);
  });

  it('hatches unknown cells where (⌊x⌋ + ⌊y⌋) mod 8 < 2, clear between the stripes', () => {
    const g = grid(VIEW, () => CODE_UNKNOWN);
    const img = rasterize(VIEW, [{ geometry: g.geometry, codes: g.codes, bounds: null }]);
    for (let y = 0; y < img.height; y++) {
      for (let x = 0; x < img.width; x++) {
        const k = (y * img.width + x) * 4;
        const px = [...img.rgba.subarray(k, k + 4)];
        expect(px).toEqual((x + y) % 8 < 2 ? [0x66, 0x71, 0x7d, 255] : [0, 0, 0, 0]);
      }
    }
  });

  it('takes the first layer inside its bounds, then the next (a combined step)', () => {
    const m = viewMerc(VIEW);
    const left = { x0: m.x0, x1: (m.x0 + m.x1) / 2, y0: m.y0, y1: m.y1 };
    const a = grid(VIEW, () => CODE_SUN);
    const b = grid(VIEW, () => CODE_SHADE, 120);
    const img = rasterize(VIEW, [
      { geometry: a.geometry, codes: a.codes, bounds: left },
      { geometry: b.geometry, codes: b.codes, bounds: null },
    ]);
    const w = words(img.rgba);
    expect(w[30 * 40 + 5]).toBe(0); // west half: the first layer's sun
    expect(w[30 * 40 + 35]).not.toBe(0); // east half: the second layer's shade
  });
});

describe('kept days (SHADE-13, PERF-11)', () => {
  const step = (g: Grid): StepData => ({ layers: [{ grid: g, bounds: null }], night: false, hasUnknown: false, centreCode: 0 });

  it('drops the least recently used beyond the budget, never the shown day nor the 4 most recent', () => {
    const one = new Day(VIEW, CAL, 2, 5, TIMES);
    one.store(0, step(grid(VIEW, () => CODE_SUN)));
    const size = one.bytes();
    const cache = new DayCache(size * 2.5);
    const days: Day[] = [];
    for (let i = 0; i < 8; i++) {
      const d = new Day({ ...VIEW, lat: VIEW.lat + i * 0.001 }, CAL, 2, 5, TIMES);
      d.store(0, step(grid(d.view, () => CODE_SUN)));
      cache.add(d);
      days.push(d);
    }
    cache.trim(days[0]);
    const kept = cache.all();
    expect(kept).toContain(days[0]);
    for (const d of days.slice(-MIN_KEPT_DAYS)) expect(kept).toContain(d);
    expect(kept).not.toContain(days[1]);
  });

  it('finds the day of a key and the step of a time', () => {
    const d = new Day(VIEW, CAL, 2, 5, TIMES);
    const cache = new DayCache(1e9);
    cache.add(d);
    expect(cache.get(d.key)).toBe(d);
    expect(d.indexOf(TIMES[2])).toBe(2);
    expect(d.indexOf(TIMES[2] + 1)).toBe(-1);
  });

  it('reads the code under the area centre', () => {
    const g = grid(VIEW, (i) => (i % 2 ? CODE_SHADE : CODE_SUN));
    const data = step(g);
    const m = viewMerc(VIEW);
    const c = stepCodeAt(data, VIEW.lat, VIEW.lon, (m.x0 + m.x1) / 2, (m.y0 + m.y1) / 2);
    expect([CODE_SUN, CODE_SHADE]).toContain(c);
  });
});

describe('reuse after a pan (SHADE-14)', () => {
  const big: OverlayView = { lat: 46.5935, lon: 7.9091, zoom: 12, width: 400, height: 850 };
  const panned = (fx: number, fy: number): OverlayView => {
    const m = viewMerc(big);
    const w = m.x1 - m.x0;
    const h = m.y1 - m.y0;
    return { ...big, lon: lonOfMercX((m.x0 + m.x1) / 2 + fx * w), lat: latOfMercY((m.y0 + m.y1) / 2 + fy * h) };
  };

  it('covers half the area after a half-screen pan and computes the other half', () => {
    const earlier = new Day(big, CAL, 2, 5, TIMES);
    earlier.store(0, { layers: [{ grid: grid(big, () => CODE_SUN), bounds: null }], night: false, hasUnknown: false, centreCode: 0 });
    const day = new Day(panned(0.5, 0), CAL, 2, 5, TIMES);
    expect(reusableDay([earlier], day, true)).toBe(earlier);
    const plan = planReuse(earlier, day)!;
    expect(plan.percent).toBeCloseTo(50, 1);
    expect(plan.parts).toHaveLength(1);
    expect(plan.parts[0].view.width).toBeCloseTo(200, 6);
    expect(plan.parts[0].view.height).toBeCloseTo(850, 6);
    expect(plan.stepOf(TIMES[0])).not.toBeNull();
    expect(plan.stepOf(TIMES[1])).toBeNull();
  });

  it('cuts a diagonal pan into a strip and a piece', () => {
    const earlier = new Day(big, CAL, 2, 5, TIMES);
    earlier.store(0, { layers: [{ grid: grid(big, () => CODE_SUN), bounds: null }], night: false, hasUnknown: false, centreCode: 0 });
    const plan = planReuse(earlier, new Day(panned(0.3, 0.3), CAL, 2, 5, TIMES))!;
    expect(plan.parts).toHaveLength(2);
    expect(plan.percent).toBeCloseTo(49, 0);
  });

  it('does not reuse a lower map zoom, too small a share, or unknown cells while online', () => {
    const earlier = new Day({ ...big, zoom: 11.5 }, CAL, 2, 5, TIMES);
    earlier.store(0, { layers: [{ grid: grid(earlier.view, () => CODE_SUN), bounds: null }], night: false, hasUnknown: false, centreCode: 0 });
    expect(reusableDay([earlier], new Day(big, CAL, 2, 5, TIMES), true)).toBeNull();
    const far = new Day(big, CAL, 2, 5, TIMES);
    far.store(0, { layers: [{ grid: grid(big, () => CODE_SUN), bounds: null }], night: false, hasUnknown: false, centreCode: 0 });
    expect(reusableDay([far], new Day(panned(0.8, 0), CAL, 2, 5, TIMES), true)).toBeNull();
    const unknown = new Day(big, CAL, 2, 5, TIMES);
    unknown.store(0, { layers: [{ grid: grid(big, () => CODE_UNKNOWN), bounds: null }], night: false, hasUnknown: true, centreCode: 2 });
    const day = new Day(panned(0.5, 0), CAL, 2, 5, TIMES);
    expect(reusableDay([unknown], day, true)).toBeNull();
    expect(reusableDay([unknown], day, false)).toBe(unknown);
    // From one level higher (zoomed out): reused.
    const higher = new Day({ ...big, zoom: 12.6 }, CAL, 2, 5, TIMES);
    higher.store(0, { layers: [{ grid: grid(higher.view, () => CODE_SUN), bounds: null }], night: false, hasUnknown: false, centreCode: 0 });
    expect(reusableDay([higher], new Day(big, CAL, 2, 5, TIMES), true)).toBe(higher);
  });
});
