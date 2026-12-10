import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { type MapView, positionOfPixel, visibleArea } from '../../../src/core/geo';
import {
  KeptDays,
  OverlayDay,
  type StepLayer,
  type StepResult,
  coveredShare,
  dayKey,
  intersect,
  reusableDays,
  reusedLayers,
} from '../../../src/core/overlay/day';
import {
  HATCH_RGBA,
  LayoutCache,
  SHADE_RGBA,
  renderOverlay,
  renderStep,
  stateAt,
  stripe,
} from '../../../src/core/overlay/image';
import { packStates, packedState, stateCounts, unpackStates } from '../../../src/core/overlay/packed';
import { CELL_SHADE, CELL_SUN, CELL_UNKNOWN, computeOverlayStep } from '../../../src/core/overlay/step';
import type { HeightField } from '../../../src/core/ports/height-field';

describe('packed cell states (C.3)', () => {
  it('keep every state of every cell in 2 bits', () => {
    fc.assert(
      fc.property(fc.uint8Array({ maxLength: 300 }), (raw) => {
        const states = raw.map((v) => v & 3);
        const packed = packStates(states);
        expect(packed.length).toBe(Math.ceil(states.length / 4));
        expect(unpackStates(packed, states.length)).toEqual(states);
        states.forEach((s, i) => expect(packedState(packed, i)).toBe(s));
        const counts = stateCounts(packed, states.length);
        expect(counts.reduce((a, b) => a + b, 0)).toBe(states.length);
      }),
    );
  });
});

const LAT = 46.6863;
const LON = 7.8632;
const view = (dxPt = 0): MapView => {
  // A pan by dxPt to the east at zoom 13 moves the centre by that many pt of Mercator.
  const lonPerPt = 360 / (512 * 2 ** 13);
  return { lat: LAT, lon: LON + dxPt * lonPerPt, zoom: 13, widthPt: 120, heightPt: 160 };
};

/** Ridges across the area and beyond, so that every step shows sun and shade. */
function ridges(): HeightField {
  return {
    tileSize: 512,
    tiled: false,
    load: () => Promise.resolve(),
    has: () => true,
    sampler: (zoom) => ({
      at(gx, gy) {
        const p = positionOfPixel(gx, gy, zoom);
        const x = (p.lon - LON) * 76_000;
        const y = (p.lat - LAT) * 111_000;
        return 600 + 250 * Math.sin(x / 700) * Math.cos(y / 900) + 400 * Math.exp(-(((y + 2500) / 800) ** 2));
      },
    }),
  };
}

describe('cells covered by an earlier day (SHADE-14)', () => {
  it('are left out, and every other cell has the state of the full computation', async () => {
    for (const azimuthDeg of [135, 200, 260]) {
      const sun = { azimuthDeg, upperEdgeDeg: 12 };
      const old = visibleArea(view(0));
      const full = await computeOverlayStep(ridges(), { view: view(60), cellPt: 4, sun });
      const part = await computeOverlayStep(ridges(), { view: view(60), cellPt: 4, sun, covered: [old] });
      const { lons } = part.samplePoints();
      const half = (part.layout.cellM * Math.SQRT1_2) / 111_000;
      let skipped = 0;
      for (let i = 0; i < part.states.length; i++) {
        if (part.states[i] === 0) {
          skipped++;
          // A cell left out lies wholly inside the earlier area, as far as it lies in the new one
          // (both span the same latitudes).
          expect(lons[i]).toBeLessThan(old.east - half * 0.99);
        } else expect(part.states[i]).toBe(full.states[i]);
      }
      expect(skipped / part.states.length).toBeGreaterThan(0.4);
      // A cell whose sample point lies outside the earlier area is always computed.
      for (let i = 0; i < part.states.length; i++) {
        if ((lons[i] as number) > old.east) expect(part.states[i]).not.toBe(0);
      }
    }
  });
});

const spec = (dxPt = 0) => ({
  view: view(dxPt),
  date: '2025-12-21',
  zone: 'Europe/Zurich',
  cellPt: 4,
  stepMinutes: 10,
});

function ownLayer(v: MapView, states: Uint8Array, azimuth = 180): StepLayer {
  return {
    view: v,
    cellPt: 4,
    sunAzimuthDeg: azimuth,
    packed: packStates(states),
    cellCount: states.length,
    clip: visibleArea(v),
  };
}
function result(at: number, layers: StepLayer[], unknown = false): StepResult {
  return { at, layers, nightOnly: false, unknown, reusedShare: 0 };
}

describe('a Sun & shade day (SHADE-12, SHADE-13)', () => {
  it("has the tape's steps and computes the selected time's step first, then the nearest, the later of two first", () => {
    const day = new OverlayDay(spec());
    expect(day.stepCount).toBe(144);
    const noon = day.steps[72] as number;
    const order: number[] = [];
    for (let k = day.next(noon); k !== undefined; k = day.next(noon)) {
      order.push(k);
      day.set(k, result(day.steps[k] as number, []));
      if (order.length === 5) break;
    }
    expect(order).toEqual([72, 73, 71, 74, 70]);
    expect(day.ready).toBe(5);
    expect(day.progressPercent).toBe(3);
    // A time between two steps rounds to the nearer (TIME-13); excluded steps are skipped.
    expect(day.next(noon + 4 * 60_000, (k) => k === 75)).toBe(69);
  });

  it('is 100 % only when every step is ready, and forgets its steps with unknown cells', () => {
    const day = new OverlayDay(spec());
    day.steps.forEach((t, k) => day.set(k, result(t, [], k === 3)));
    expect(day.progressPercent).toBe(100);
    expect(day.unknown).toBe(true);
    day.forgetUnknown();
    expect(day.ready).toBe(143);
    expect(day.progressPercent).toBe(99);
    expect(day.next(day.steps[100] as number)).toBe(3);
  });

  it('is the same day only for the same area, date and resolution (DOM-13)', () => {
    expect(dayKey(spec())).toBe(dayKey(spec()));
    expect(dayKey(spec(1))).not.toBe(dayKey(spec()));
    expect(dayKey({ ...spec(), stepMinutes: 5 })).not.toBe(dayKey(spec()));
  });

  it('keeps at least four days, never the shown one, and drops the least recently used over the budget', () => {
    const kept = new KeptDays(4, 1000);
    const days = [0, 1, 2, 3, 4, 5].map((i) => {
      const d = new OverlayDay(spec(i * 10));
      d.set(0, result(d.steps[0] as number, [ownLayer(d.spec.view, new Uint8Array(2000))]));
      kept.keep(d);
      return d;
    });
    kept.get(days[0]?.key as string);
    kept.trim(days[1]?.key);
    expect(kept.count).toBe(4);
    expect(kept.list().map((d) => d.key)).toEqual([days[0], days[5], days[4], days[1]].map((d) => d?.key));
  });
});

describe('reuse after a camera move (SHADE-14)', () => {
  it('takes kept days of the same date and resolution whose area overlaps, not at a lower map zoom', () => {
    const a = new OverlayDay(spec(0));
    const b = new OverlayDay({ ...spec(0), stepMinutes: 5 });
    const far = new OverlayDay(spec(400));
    const coarser = new OverlayDay({ ...spec(0), view: { ...view(0), zoom: 12 } });
    expect(reusableDays([a, b, far, coarser], spec(60))).toEqual([a]);
    expect(reusableDays([a], spec(0))).toEqual([]);
  });

  it('cuts reused layers to the new area, skips unknown ones while online, and measures the share', () => {
    const a = new OverlayDay(spec(0));
    const states = new Uint8Array(10).fill(CELL_SHADE);
    a.set(5, result(a.steps[5] as number, [ownLayer(a.spec.view, states)], true));
    const area = visibleArea(view(60));
    expect(reusedLayers([a], 5, area, true)).toEqual([]);
    const layers = reusedLayers([a], 5, area, false);
    expect(layers).toHaveLength(1);
    expect(layers[0]?.clip).toEqual(intersect(visibleArea(view(0)), area));
    expect(coveredShare(area, [layers[0]?.clip as never])).toBeCloseTo(0.5, 2);
  });
});

describe('the picture of a step (SHADE-8, UI-34, UI-35)', () => {
  it('tints shade cells, hatches unknown ones with stripes rising to the right, leaves sun clear', async () => {
    const v = view(0);
    for (const [upperEdgeDeg, expectState] of [
      [-10, CELL_SHADE],
      [80, CELL_SUN],
    ] as const) {
      const grid = await computeOverlayStep(ridges(), { view: v, cellPt: 4, sun: { azimuthDeg: 180, upperEdgeDeg } });
      expect(grid.states.every((s) => s === expectState)).toBe(true);
      const image = renderOverlay(v, [{ layout: grid.layout, packed: packStates(grid.states) }]);
      expect(image.width).toBe(120);
      expect(image.height).toBe(160);
      for (let p = 0; p < image.width * image.height; p++) {
        const alpha = image.rgba[p * 4 + 3];
        if (expectState === CELL_SHADE) expect([...image.rgba.slice(p * 4, p * 4 + 4)]).toEqual([...SHADE_RGBA]);
        else expect(alpha).toBe(0);
      }
    }
    const grid = await computeOverlayStep(ridges(), { view: v, cellPt: 4, sun: { azimuthDeg: 180, upperEdgeDeg: 10 } });
    const unknown = new Uint8Array(grid.states.length).fill(CELL_UNKNOWN);
    const image = renderOverlay(v, [{ layout: grid.layout, packed: packStates(unknown) }]);
    let stripes = 0;
    for (let y = 0; y < image.height; y++) {
      for (let x = 0; x < image.width; x++) {
        const o = (y * image.width + x) * 4;
        if (image.rgba[o + 3] === 0) continue;
        stripes++;
        expect([...image.rgba.slice(o, o + 4)]).toEqual([...HATCH_RGBA]);
        // Rising to the right: the pixel up and to the right is on the same stripe.
        if (y > 0 && x + 1 < image.width) expect(image.rgba[((y - 1) * image.width + x + 1) * 4 + 3]).toBe(255);
      }
    }
    expect(stripes / (image.width * image.height)).toBeCloseTo(2 / 6, 1);
    expect(stripe(0, 0)).toBe(true);
    expect(stripe(-3, 0)).toBe(false);
  });

  it('shows a step made of a reused and a new part without a gap or a doubled layer', async () => {
    const sun = { azimuthDeg: 200, upperEdgeDeg: -10 };
    const oldGrid = await computeOverlayStep(ridges(), { view: view(0), cellPt: 4, sun });
    const old = ownLayer(view(0), oldGrid.states, 200);
    const area = visibleArea(view(60));
    const newGrid = await computeOverlayStep(ridges(), { view: view(60), cellPt: 4, sun, covered: [old.clip] });
    const own: StepLayer = { ...ownLayer(view(60), newGrid.states, 200), clip: area };
    const reused = { ...old, clip: intersect(old.clip, area) as never };
    const step = result(0, [reused, own]);
    const image = renderStep(view(60), step, new LayoutCache());
    for (let p = 0; p < image.width * image.height; p++) {
      expect([...image.rgba.slice(p * 4, p * 4 + 4)]).toEqual([...SHADE_RGBA]);
    }
    const layouts = new LayoutCache();
    expect(stateAt(step, LAT, view(60).lon, layouts)).toBe(CELL_SHADE);
    expect(stateAt(step, LAT, LON + 0.001, layouts)).toBe(CELL_SHADE);
    expect(stateAt(step, LAT, LON - 0.001, layouts)).toBe(0);
  });
});
