import { signal } from '@preact/signals';
import { describe, expect, it } from 'vitest';
import { createAgreementCheck } from '../../../src/app/agreement-check';
import { type MapView, visibleArea } from '../../../src/core/geo';
import { checkCells, type CellToCheck, type CheckOutcome } from '../../../src/core/overlay/agreement';
import { sampleChecks, samplePoint } from '../../../src/core/overlay/check';
import { OverlayDay, layerLayout, type StepLayer, type StepResult } from '../../../src/core/overlay/day';
import { LayoutCache, cellAt, stateAt } from '../../../src/core/overlay/image';
import { packStates } from '../../../src/core/overlay/packed';
import { CELL_SHADE, CELL_SUN, CELL_UNKNOWN } from '../../../src/core/overlay/step';
import type { HeightField } from '../../../src/core/ports/height-field';
import type { OverlayState } from '../../../src/services/overlay/day-manager';

const VIEW: MapView = { lat: 46.6863, lon: 7.8632, zoom: 12, widthPt: 200, heightPt: 300 };

/** A layer of `view` whose cells take the states 1, 2, 3 in turn. */
function layer(view: MapView, clip = visibleArea(view)): StepLayer {
  const layout = layerLayout(view, 4, 200);
  const states = new Uint8Array(layout.cellCount).map((_, i) => 1 + (i % 3));
  return { view, cellPt: 4, sunAzimuthDeg: 200, packed: packStates(states), cellCount: states.length, clip };
}
const step = (layers: StepLayer[], at = 1_766_278_800_000): StepResult => ({
  at,
  layers,
  nightOnly: false,
  unknown: true,
  reusedShare: 0,
});

describe('the cells of a shown step that the agreement check compares (DEBUG-7)', () => {
  it('are different cells at random over the area, each with its state and its own sample point', () => {
    const result = step([layer(VIEW)]);
    const layouts = new LayoutCache();
    const area = visibleArea(VIEW);
    const checks = sampleChecks(result, area, 64, 7, layouts);
    expect(checks).toHaveLength(64);
    expect(new Set(checks.map((c) => `${c.lat},${c.lon}`)).size).toBe(64);
    for (const c of checks) {
      // The sample point lies in its own cell, whose state the check carries.
      expect(stateAt(result, c.lat, c.lon, layouts)).toBe(c.state);
      expect(c.layer).toBe(0);
    }
    // Spread over the area: every quarter holds some.
    const midLat = (area.north + area.south) / 2;
    const midLon = (area.east + area.west) / 2;
    const quarters = new Set(checks.map((c) => `${c.lat > midLat}${c.lon > midLon}`));
    expect(quarters.size).toBe(4);
    // The same step draws the same cells.
    expect(sampleChecks(result, area, 64, 7, layouts)).toEqual(checks);
  });

  it('take each cell from the layer the picture shows there (SHADE-14)', () => {
    const east: MapView = { ...VIEW, lon: VIEW.lon + (100 * 360) / (512 * 2 ** 12) };
    const area = visibleArea(east);
    const old = visibleArea(VIEW);
    const reused = layer(VIEW, { ...old, west: Math.max(old.west, area.west) });
    const result = step([reused, layer(east)]);
    const layouts = new LayoutCache();
    const checks = sampleChecks(result, area, 64, 3, layouts);
    const layers = new Set(checks.map((c) => c.layer));
    expect(layers).toEqual(new Set([0, 1]));
    for (const c of checks) expect(cellAt(result, c.lat, c.lon, layouts)?.layer).toBe(c.layer);
  });

  it('place a sample point exactly at its cell on the line', () => {
    const layout = layerLayout(VIEW, 4, 200);
    const l = Math.floor(layout.lineCount / 2);
    const k = (layout.kMin[l] as number) + 5;
    const p = samplePoint(layout, l, k);
    const cell = cellAt(step([layer(VIEW)]), p.lat, p.lon, new LayoutCache());
    expect([cell?.l, cell?.k]).toEqual([l, k]);
  });
});

/** A plain at 500 m, without heights west of `holeWest` when given. */
function plain(holeWest?: number): HeightField {
  return {
    tileSize: 512,
    tiled: false,
    load: () => Promise.resolve(),
    has: () => true,
    sampler: (zoom) => ({
      at(gx) {
        const lon = (gx / (512 * 2 ** zoom)) * 360 - 180;
        return holeWest !== undefined && lon < holeWest ? NaN : 500;
      },
    }),
  };
}

describe('the comparison of a cell with the point tracer (DEBUG-7)', () => {
  const night = { azimuthDeg: 10, upperEdgeDeg: -10 };
  const noon = { azimuthDeg: 180, upperEdgeDeg: 20 };
  const cell = (lon: number, state: number, sun = night): CellToCheck => ({ lat: 46.6, lon, state, sun });

  it("compares each cell's state with the point sunshine with its own sun", async () => {
    const out = await checkCells(plain(), [
      cell(7.8, CELL_SHADE),
      cell(7.81, CELL_SUN),
      cell(7.82, CELL_SUN, noon),
      cell(7.83, CELL_SHADE, noon),
      cell(7.84, CELL_UNKNOWN, noon),
    ]);
    expect(out).toEqual({ cells: 5, agreeing: 2 });
  });

  it('skips a cell without a horizon profile (HOR-8)', async () => {
    const out = await checkCells(plain(7.805), [cell(7.8, CELL_UNKNOWN), cell(7.81, CELL_SHADE)]);
    expect(out).toEqual({ cells: 1, agreeing: 1 });
  });
});

describe('the agreement check (DEBUG-7)', () => {
  const day = new OverlayDay({ view: VIEW, date: '2025-12-21', zone: 'Europe/Zurich', cellPt: 4, stepMinutes: 10 });
  const shownState = (result: StepResult, notice?: 'computing'): OverlayState => ({
    day,
    shown: { view: VIEW, day, step: 0, result },
    notice,
    lastGrid: undefined,
    lastDay: undefined,
  });
  function world() {
    const runs: { cells: readonly CellToCheck[]; signal: AbortSignal; resolve(o: CheckOutcome): void }[] = [];
    const enabled = signal(false);
    const state = signal<OverlayState>({
      day: undefined,
      shown: undefined,
      notice: undefined,
      lastGrid: undefined,
      lastDay: undefined,
    });
    const check = createAgreementCheck({
      enabled,
      state,
      sun: () => ({ azimuthDeg: 200, upperEdgeDeg: -10 }),
      run: (cells, abort) =>
        new Promise((resolve) => {
          runs.push({ cells, signal: abort, resolve });
          abort.addEventListener('abort', () => resolve(undefined as never));
        }),
    });
    return { enabled, state, check, runs };
  }
  const flush = async () => {
    await Promise.resolve();
    await Promise.resolve();
  };

  it('checks a step once it has stopped changing, at least 50 cells, and keeps the outcome until the next', async () => {
    const w = world();
    w.enabled.value = true;
    const first = step([layer(VIEW)]);
    w.state.value = shownState(first, 'computing');
    expect(w.runs).toHaveLength(0);
    expect(w.check.line.value.kind).toBe('none');
    w.state.value = shownState(first);
    expect(w.runs).toHaveLength(1);
    expect(w.runs[0]?.cells.length).toBeGreaterThanOrEqual(50);
    expect(w.check.line.value.kind).toBe('checking');
    w.runs[0]?.resolve({ cells: 60, agreeing: 59 });
    await flush();
    expect(w.check.line.value).toEqual({ kind: 'done', cells: 60, agreeing: 59 });
    // The same step again: not checked twice.
    w.state.value = shownState(first);
    expect(w.runs).toHaveLength(1);
    // A new step shows; the outcome stays until its check starts.
    const second = step([layer(VIEW)], first.at + 600_000);
    w.state.value = shownState(second, 'computing');
    expect(w.check.line.value.kind).toBe('done');
    w.state.value = shownState(second);
    expect(w.check.line.value.kind).toBe('checking');
  });

  it('abandons a check whose step is no longer shown or that the switch stops, and never reports it', async () => {
    const w = world();
    const first = step([layer(VIEW)]);
    w.state.value = shownState(first);
    expect(w.runs).toHaveLength(0);
    // Switched on: the step that has stopped changing is checked at once.
    w.enabled.value = true;
    expect(w.runs).toHaveLength(1);
    w.state.value = { ...w.state.value, shown: undefined };
    expect(w.runs[0]?.signal.aborted).toBe(true);
    expect(w.check.line.value.kind).toBe('none');
    w.runs[0]?.resolve({ cells: 60, agreeing: 60 });
    await flush();
    expect(w.check.line.value.kind).toBe('none');
    // Shown again: an abandoned check has not checked it.
    w.state.value = shownState(first);
    expect(w.runs).toHaveLength(2);
    // Switched off while checking, then on: checked again.
    w.enabled.value = false;
    expect(w.runs[1]?.signal.aborted).toBe(true);
    expect(w.check.line.value.kind).toBe('none');
    w.enabled.value = true;
    expect(w.runs).toHaveLength(3);
    w.check.dispose();
  });
});
