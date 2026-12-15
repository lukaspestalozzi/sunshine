import assert from 'node:assert/strict';
import { test } from 'node:test';
import { batch, type Signal, signal } from '@preact/signals';
import type { AppContext } from '../app/context.ts';
import { project, unproject } from '../core/earth.ts';
import { CELL_NIGHT, CELL_SHADE, CELL_SUN, CELL_UNKNOWN, type OverlayGrid, overlayGrid } from '../core/overlay.ts';
import { daySteps, fromLocal, zoneRules } from '../core/time.ts';
import type { Instant, LocalDate, ViewArea } from '../core/types.ts';
import { DEFAULT_SETTINGS, type Settings } from '../data/settings-format.ts';
import { createFakePlatform } from '../platform/testing.ts';
import {
  cellsOf,
  computeStep,
  createOverlayEngine,
  crosshairCell,
  type Day,
  dayKey,
  type GridRunner,
  KeptDays,
  keepStep,
  nearerFirst,
  newDay,
  outside,
  overlap,
  pack,
  resolutionOf,
  subGrid,
  unpack,
} from './overlay-engine.ts';
import { createEngineStats } from './stats.ts';

const ZURICH = zoneRules('Europe/Zurich');
const INTERLAKEN = { lat: 46.6863, lon: 7.8632 };
const DEC21: LocalDate = { y: 2025, m: 12, d: 21 };
const at = (h: number, min = 0, date = DEC21): Instant => fromLocal({ ...date, h, min, s: 0 }, ZURICH);
const FAST = { cellPt: 4, stepMin: 10 };

// --- a runner whose jobs the test ends by hand ---------------------------------------------------------

interface Call {
  readonly grid: OverlayGrid;
  readonly t: Instant;
  readonly signal: AbortSignal;
  readonly priority: number;
  resolve(cells: Uint8Array): void;
  reject(error: unknown): void;
}

function handRunner(): { run: GridRunner; calls: Call[]; open: () => Call[] } {
  const calls: Call[] = [];
  const run: GridRunner = (grid, t, opts) =>
    new Promise<Uint8Array>((resolve, reject) => {
      const call: Call = { grid, t, signal: opts.signal, priority: opts.priority, resolve, reject };
      opts.signal.addEventListener('abort', () => reject(opts.signal.reason), { once: true });
      calls.push(call);
    });
  return { run, calls, open: () => calls.filter((c) => !c.signal.aborted && !(c as { done?: boolean }).done) };
}

/** Ends a job with every cell at one value. */
function answer(call: Call, value: number): void {
  (call as { done?: boolean }).done = true;
  call.resolve(new Uint8Array(call.grid.cols * call.grid.rows).fill(value));
}

const tick = async (): Promise<void> => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

interface Rig {
  readonly ctx: AppContext;
  readonly engine: ReturnType<typeof createOverlayEngine>;
  readonly run: ReturnType<typeof handRunner>;
  readonly resting: Signal<{ centre: { lat: number; lon: number }; zoom: number } | null>;
  readonly cam: Signal<{ centre: { lat: number; lon: number }; zoom: number }>;
  readonly size: Signal<{ widthPt: number; heightPt: number }>;
  readonly time: Signal<Instant>;
  readonly date: Signal<LocalDate>;
  readonly settings: Signal<Settings>;
  readonly online: Signal<boolean>;
  readonly returned: Signal<number>;
  readonly cancels: string[];
  readonly renewals: { n: number };
  readonly kept: KeptDays;
}

function rig(opts: { zoom?: number; time?: Instant; size?: { widthPt: number; heightPt: number } } = {}): Rig {
  const p = createFakePlatform({ cores: 4 });
  const start = { centre: INTERLAKEN, zoom: opts.zoom ?? 14 };
  const cam = signal(start);
  const resting = signal<typeof start | null>(start);
  const size = signal(opts.size ?? { widthPt: 40, heightPt: 40 });
  const time = signal(opts.time ?? at(12));
  const date = signal(DEC21);
  const settings = signal<Settings>({ ...DEFAULT_SETTINGS, shadeResolution: 'fast' });
  const online = signal(true);
  const returned = signal(0);
  const cancels: string[] = [];
  const renewals = { n: 0 };
  const ctx = { platform: p } as Record<string, unknown>;
  const c = ctx as unknown as AppContext;
  ctx.stats = createEngineStats(c);
  ctx.settings = { values: settings };
  ctx.connectivity = { online, returned };
  ctx.elevation = { cancel: (purpose: string) => cancels.push(purpose), renew: () => {}, get: async () => [] };
  ctx.compute = {
    renew: () => {
      renewals.n++;
    },
  };
  ctx.camera = { camera: cam, resting, viewSize: size };
  ctx.selection = { zone: signal(ZURICH), date, time };
  const run = handRunner();
  const kept = new KeptDays();
  const engine = createOverlayEngine(c, { run: run.run, kept });
  return { ctx: c, engine, run, resting, cam, size, time, date, settings, online, returned, cancels, renewals, kept };
}

const sunAndShade = (r: Rig): { started: number; steps: Instant[] } => {
  const records = r.ctx.stats.computations.filter((c) => c.kind === 'Sun & shade');
  return { started: records.length, steps: records.map((c) => c.step as Instant) };
};

/** Answers every open job with the value, until none is open (night before 7:00 and after 17:00, else sun). */
async function finishDay(r: Rig, value?: (t: Instant) => number): Promise<void> {
  for (let guard = 0; guard < 1000; guard++) {
    await tick();
    const open = r.run.open();
    if (open.length === 0) return;
    for (const c of open) answer(c, value ? value(c.t) : CELL_SUN);
  }
  throw new Error('the day never ends');
}

// --- pure parts ----------------------------------------------------------------------------------------------

test('resolutionOf gives the cell and the step of OVL-9', () => {
  assert.deepEqual(resolutionOf({ ...DEFAULT_SETTINGS, shadeResolution: 'fast' }), { cellPt: 4, stepMin: 10 });
  assert.deepEqual(resolutionOf(DEFAULT_SETTINGS), { cellPt: 2, stepMin: 5 });
  assert.deepEqual(resolutionOf({ ...DEFAULT_SETTINGS, shadeResolution: 'detailed' }), { cellPt: 1, stepMin: 5 });
  assert.deepEqual(
    resolutionOf({ ...DEFAULT_SETTINGS, shadeResolution: 'custom', customCellPt: 8, customStepMin: 30 }),
    { cellPt: 8, stepMin: 30 },
  );
});

test('a day is keyed by its area, its date and zone, and its resolution', () => {
  const a: ViewArea = { centre: INTERLAKEN, zoom: 14, widthPt: 400, heightPt: 850 };
  const k = dayKey(a, DEC21, 'Europe/Zurich', FAST);
  assert.equal(dayKey({ ...a }, { ...DEC21 }, 'Europe/Zurich', { ...FAST }), k);
  assert.notEqual(dayKey({ ...a, widthPt: 850, heightPt: 400 }, DEC21, 'Europe/Zurich', FAST), k);
  assert.notEqual(dayKey({ ...a, zoom: 14.5 }, DEC21, 'Europe/Zurich', FAST), k);
  assert.notEqual(dayKey(a, { y: 2025, m: 12, d: 22 }, 'Europe/Zurich', FAST), k);
  assert.notEqual(dayKey(a, DEC21, 'UTC', FAST), k);
  assert.notEqual(dayKey(a, DEC21, 'Europe/Zurich', { cellPt: 4, stepMin: 30 }), k);
});

test('cells alike are kept as one value', () => {
  assert.equal(pack(new Uint8Array(10).fill(CELL_NIGHT)), CELL_NIGHT);
  const mixed = Uint8Array.of(0, 1, 0);
  assert.equal(pack(mixed), mixed);
  assert.deepEqual([...unpack(CELL_SHADE, 3)], [1, 1, 1]);
});

test('the background steps go nearer first, the earlier of two alike', () => {
  const steps = [0, 10, 20, 30, 40, 50];
  assert.deepEqual(nearerFirst(steps, 20), [20, 10, 30, 0, 40, 50]);
});

test('overlap and outside split a grid around the cells that another grid of the lattice covers', () => {
  const g: OverlayGrid = { zoom: 12, cellPt: 2, c0: 100, r0: 50, cols: 10, rows: 8 };
  assert.deepEqual(overlap(g, { ...g, c0: 105, r0: 53 }), { c: 5, r: 3, cols: 5, rows: 5 });
  assert.equal(overlap(g, { ...g, c0: 110 }), null);
  assert.equal(overlap(g, { ...g, zoom: 11 }), null, 'never from another zoom');
  assert.equal(overlap(g, { ...g, cellPt: 4 }), null);
  const inner = { c: 5, r: 3, cols: 5, rows: 5 };
  const parts = outside(g, inner);
  // every cell exactly once: in the inner rectangle or in one part
  const seen = new Uint8Array(80);
  for (const r of [...parts, inner]) {
    for (let row = r.r; row < r.r + r.rows; row++)
      for (let col = r.c; col < r.c + r.cols; col++) seen[row * 10 + col] = (seen[row * 10 + col] ?? 0) + 1;
  }
  assert.ok(seen.every((n) => n === 1));
  assert.deepEqual(outside(g, null), [{ c: 0, r: 0, cols: 10, rows: 8 }]);
  assert.deepEqual(subGrid(g, { c: 2, r: 1, cols: 3, rows: 4 }), { ...g, c0: 102, r0: 51, cols: 3, rows: 4 });
});

/** Sun, shade and night: no unknown cell, which would not be lent. */
const LATTICE_VALUES = [CELL_SUN, CELL_SHADE, CELL_NIGHT];

/** A runner that gives each cell a value of its world column and row, so that copied cells can be checked. */
const lattice: GridRunner = async (grid) => {
  const out = new Uint8Array(grid.cols * grid.rows);
  for (let r = 0; r < grid.rows; r++)
    for (let c = 0; c < grid.cols; c++)
      out[r * grid.cols + c] = LATTICE_VALUES[(grid.c0 + c + 2 * (grid.r0 + r)) % 3] as number;
  return out;
};

test('a step after a pan reuses the cells of a kept day of the same lattice and computes only the rest', async () => {
  const area: ViewArea = { centre: INTERLAKEN, zoom: 12, widthPt: 80, heightPt: 60 };
  const steps = [at(12)];
  const before = newDay(area, DEC21, ZURICH.id, steps, FAST);
  keepStep(before, at(12), await lattice(before.grid, at(12), {} as never), 0);
  const c = project(INTERLAKEN, 12);
  const moved: ViewArea = { ...area, centre: unproject({ x: c.x + 40, y: c.y + 12 }, 12) };
  const after = newDay(moved, DEC21, ZURICH.id, steps, FAST);
  const kept = new KeptDays();
  kept.use(before);
  kept.use(after);
  const asked: OverlayGrid[] = [];
  const signal = new AbortController().signal;
  const result = await computeStep(
    (g, t, o) => {
      asked.push(g);
      return lattice(g, t, o);
    },
    after,
    at(12),
    kept.sources(after, at(12)),
    { signal, priority: 0, onReport: () => {} },
  );
  const whole = await lattice(after.grid, at(12), {} as never);
  assert.deepEqual([...result.cells], [...whole], 'the copied and the computed cells lie on the lattice');
  const shared = overlap(after.grid, before.grid);
  assert.ok(shared !== null);
  assert.equal(result.reused, shared.cols * shared.rows);
  const computed = asked.reduce((n, g) => n + g.cols * g.rows, 0);
  assert.equal(computed + result.reused, after.grid.cols * after.grid.rows);
  assert.ok(
    asked.every((g) => g.centre === after.grid.centre),
    'the computed parts use the new view centre',
  );
});

test('no cells are reused from a lower zoom, another date, another resolution or a step with unknown cells', async () => {
  const area: ViewArea = { centre: INTERLAKEN, zoom: 12, widthPt: 80, heightPt: 60 };
  const t = at(12);
  const day = newDay(area, DEC21, ZURICH.id, [t], FAST);
  const kept = new KeptDays();
  const lower = newDay({ ...area, zoom: 11 }, DEC21, ZURICH.id, [t], FAST);
  keepStep(lower, t, new Uint8Array(lower.grid.cols * lower.grid.rows), 0);
  const otherDate = newDay({ ...area, widthPt: 81 }, { y: 2025, m: 12, d: 22 }, ZURICH.id, [t], FAST);
  keepStep(otherDate, t, new Uint8Array(otherDate.grid.cols * otherDate.grid.rows), 0);
  const otherRes = newDay({ ...area, widthPt: 82 }, DEC21, ZURICH.id, [t], { cellPt: 4, stepMin: 5 });
  keepStep(otherRes, t, new Uint8Array(otherRes.grid.cols * otherRes.grid.rows), 0);
  const unknown = newDay({ ...area, widthPt: 83 }, DEC21, ZURICH.id, [t], FAST);
  keepStep(unknown, t, new Uint8Array(unknown.grid.cols * unknown.grid.rows).fill(CELL_UNKNOWN), 0);
  const good = newDay({ ...area, widthPt: 84 }, DEC21, ZURICH.id, [t], FAST);
  for (const d of [lower, otherDate, otherRes, unknown, good, day]) kept.use(d);
  assert.deepEqual(kept.sources(day, t), []);
  keepStep(good, t, new Uint8Array(good.grid.cols * good.grid.rows), 0);
  assert.deepEqual(kept.sources(day, t), [good]);
});

test('kept days beyond the memory bound go, the least recently shown first, but never the last 4', () => {
  const kept = new KeptDays({ maxBytes: 1, always: 2 });
  const days = [0, 1, 2, 3].map((i) => {
    const d = newDay({ centre: INTERLAKEN, zoom: 12, widthPt: 40 + i, heightPt: 40 }, DEC21, 'UTC', [0], FAST);
    keepStep(d, 0, Uint8Array.of(0, 1), 0);
    return d;
  });
  for (const d of days) kept.use(d);
  assert.equal(kept.size, 2);
  assert.ok(kept.has(days[2] as Day) && kept.has(days[3] as Day));
});

// --- the engine ------------------------------------------------------------------------------------------------

test('off at launch: nothing is computed, nothing is drawn, no notice', async () => {
  const r = rig();
  await tick();
  assert.equal(r.engine.on.value, false);
  assert.equal(r.engine.image.value, null);
  assert.equal(r.engine.notice.value, null);
  assert.equal(r.run.calls.length, 0);
  assert.equal(sunAndShade(r).started, 0);
});

test('below map zoom 11 nothing is computed and the notice asks to zoom in', async () => {
  const r = rig({ zoom: 10.9 });
  r.engine.setOn(true);
  await tick();
  assert.equal(r.engine.notice.value, 'zoom-in');
  assert.equal(r.engine.image.value, null);
  assert.equal(r.run.calls.length, 0);
  assert.equal(r.engine.dayProgress.value, null);
});

test('the selected time first; the other steps only once it is shown, nearer first, two at a time', async () => {
  const r = rig();
  r.engine.setOn(true);
  await tick();
  assert.equal(r.engine.notice.value, 'computing');
  assert.equal(r.run.calls.length, 1);
  assert.equal(r.run.calls[0]?.t, at(12));
  assert.ok((r.run.calls[0]?.priority ?? 0) > 0);
  await tick();
  assert.equal(r.run.calls.length, 1, 'no other step before the selected time is shown');
  answer(r.run.calls[0] as Call, CELL_SHADE);
  await tick();
  assert.equal(r.engine.notice.value, null);
  assert.equal(r.engine.image.value?.step, at(12));
  assert.equal(r.engine.image.value?.cells[0], CELL_SHADE);
  const open = r.run.open();
  assert.deepEqual(
    open.map((c) => c.t),
    [at(11, 50), at(12, 10)],
  );
  await finishDay(r);
  const steps = daySteps(DEC21, ZURICH, 10);
  assert.deepEqual(r.engine.dayProgress.value, { done: steps.length, total: steps.length });
  const s = sunAndShade(r);
  assert.equal(s.started, steps.length, 'each step once');
  assert.equal(new Set(s.steps).size, steps.length);
  assert.deepEqual(s.steps.slice(0, 5), [at(12), at(11, 50), at(12, 10), at(11, 40), at(12, 20)]);
  assert.ok(r.ctx.stats.computations.every((c) => c.endedAt !== null));
});

test('scrubbing to a ready step shows it at once and computes nothing', async () => {
  const r = rig();
  r.engine.setOn(true);
  await finishDay(r, (t) => (t < at(7) ? CELL_NIGHT : CELL_SUN));
  const before = sunAndShade(r).started;
  r.time.value = at(2);
  await tick();
  assert.equal(r.engine.image.value?.step, at(2));
  assert.equal(r.engine.image.value?.cells[0], CELL_NIGHT);
  assert.equal(r.engine.notice.value, null);
  assert.equal(sunAndShade(r).started, before);
});

test('a change of time within the day cancels only the selected step that was not ready, not the day', async () => {
  const r = rig();
  r.engine.setOn(true);
  await tick();
  // 12:00 waits; the user picks 13:00, then 14:00
  r.time.value = at(13);
  await tick();
  assert.equal(r.run.calls[0]?.signal.aborted, true, 'a newer cause cancels the running computation');
  r.time.value = at(14);
  await tick();
  assert.equal(r.run.calls[1]?.signal.aborted, true);
  assert.equal(r.run.open().length, 1);
  answer(r.run.open()[0] as Call, CELL_SUN);
  await tick();
  assert.equal(r.engine.image.value?.step, at(14));
  // the day's work: two steps at a time, nearer 14:00 first
  const background = r.run.open();
  assert.deepEqual(
    background.map((c) => c.t),
    [at(13, 50), at(14, 10)],
  );
  // another time while they run: they go on
  r.time.value = at(14, 10);
  await tick();
  assert.ok(background.every((c) => !c.signal.aborted));
  await finishDay(r);
  assert.equal(r.engine.image.value?.step, at(14, 10));
});

test('the selected time does not wait for the day: the farthest running step gives way', async () => {
  const r = rig();
  r.engine.setOn(true);
  await tick();
  answer(r.run.open()[0] as Call, CELL_SUN);
  await tick();
  const [a, b] = r.run.open();
  r.time.value = at(18);
  await tick();
  // 11:50 is farther from 18:00 than 12:10
  assert.equal(a?.signal.aborted, true);
  assert.equal(b?.signal.aborted, false);
  const open = r.run.open();
  assert.ok(open.some((c) => c.t === at(18)));
  assert.equal(open.length, 2);
});

test('the selected time does not wait for the day: where every worker is taken, every running step gives way', async () => {
  const r = rig();
  // beside the day's steps, the crosshair's horizon holds a worker while it waits for its tiles
  let free = 1;
  (r.ctx.compute as { freeWorkers?: () => number }).freeWorkers = () => free;
  r.engine.setOn(true);
  await tick();
  answer(r.run.open()[0] as Call, CELL_SUN);
  await tick();
  const [a, b] = r.run.open();
  assert.ok(a !== undefined && b !== undefined);
  // a free worker: the farthest gives way, as the pool of the day's steps is full
  r.time.value = at(18);
  await tick();
  assert.equal(a.signal.aborted, true);
  assert.equal(b.signal.aborted, false);
  // no free worker: the step of 18:00 and the day's step that runs give way to 2:00
  free = 0;
  r.time.value = at(2);
  await tick();
  assert.equal(b.signal.aborted, true);
  const open = r.run.open();
  assert.deepEqual(
    open.map((c) => c.t),
    [at(2)],
  );
  answer(open[0] as Call, CELL_NIGHT);
  await tick();
  assert.equal(r.engine.image.value?.step, at(2));
  assert.equal(r.engine.notice.value, null);
});

test('a change of date stops the day, keeps its steps and shows the old overlay until the new one is ready', async () => {
  const r = rig({ time: at(2) });
  r.engine.setOn(true);
  await tick();
  answer(r.run.open()[0] as Call, CELL_NIGHT);
  await tick();
  answer(r.run.open()[0] as Call, CELL_NIGHT);
  await tick();
  const running = r.run.open();
  assert.equal(running.length, 2);
  const shown = r.engine.image.value;
  const dec22 = { y: 2025, m: 12, d: 22 };
  batch(() => {
    r.date.value = dec22;
    r.time.value = at(2, 0, dec22);
  });
  await tick();
  assert.ok(
    running.every((c) => c.signal.aborted),
    'the work on the old day stops',
  );
  assert.ok(r.cancels.includes('overlay'), 'its waiting requests are dropped');
  assert.equal(r.engine.image.value, shown, 'the old overlay stays');
  assert.equal(r.engine.notice.value, 'computing');
  assert.equal(r.run.open().length, 1, 'the selected time of the new day first');
  // back to the old date: its two steps are shown at once and only the missing ones computed
  batch(() => {
    r.date.value = DEC21;
    r.time.value = at(2);
  });
  await tick();
  assert.equal(r.engine.notice.value, null);
  assert.equal(r.engine.dayProgress.value?.done, 2);
  const started = sunAndShade(r).steps;
  await finishDay(r);
  const after = sunAndShade(r).steps.slice(started.length);
  assert.ok(!after.includes(at(2)) && !after.includes(at(1, 50)), 'computed steps are not computed again');
});

test('a change of resolution computes the day again, the selected time first', async () => {
  const r = rig({ time: at(2) });
  r.engine.setOn(true);
  await finishDay(r, () => CELL_NIGHT);
  const fast = sunAndShade(r).started;
  r.settings.value = { ...r.settings.value, shadeResolution: 'custom', customCellPt: 8, customStepMin: 30 };
  await tick();
  assert.equal(r.run.open().length, 1);
  await finishDay(r, () => CELL_NIGHT);
  assert.equal(sunAndShade(r).started - fast, 48);
  // back to Fast: the kept day, nothing computed
  r.settings.value = { ...r.settings.value, shadeResolution: 'fast' };
  await tick();
  assert.equal(r.run.open().length, 0);
  assert.equal(r.engine.dayProgress.value?.done, 144);
});

test('the two values of Custom resolution written one after the other start one day, not two', async () => {
  const r = rig({ time: at(2) });
  r.settings.value = { ...r.settings.value, shadeResolution: 'custom', customCellPt: 8, customStepMin: 30 };
  r.engine.setOn(true);
  await finishDay(r, () => CELL_NIGHT);
  const before = sunAndShade(r).started;
  // CustomResolutionPage writes the cell, then the step, each on its own (CFG-1)
  r.settings.value = { ...r.settings.value, customCellPt: 4 };
  r.settings.value = { ...r.settings.value, customStepMin: 20 };
  await finishDay(r, () => CELL_NIGHT);
  assert.equal(sunAndShade(r).started - before, 72);
  assert.equal(r.engine.dayProgress.value?.total, 72);
});

test('while the camera moves nothing runs; at rest at another area the need is renewed', async () => {
  const r = rig({ time: at(2) });
  r.engine.setOn(true);
  await tick();
  answer(r.run.open()[0] as Call, CELL_NIGHT);
  await tick();
  const running = r.run.open();
  r.resting.value = null;
  r.cam.value = { centre: { lat: 46.69, lon: 7.86 }, zoom: 14 };
  await tick();
  assert.ok(running.every((c) => c.signal.aborted));
  assert.equal(r.run.open().length, 0);
  assert.equal(r.engine.notice.value, 'computing');
  assert.ok(r.engine.image.value !== null, 'the old overlay moves with the map');
  r.resting.value = r.cam.value;
  await tick();
  assert.equal(r.renewals.n, 1);
  assert.equal(r.run.open().length, 1);
});

test('a window of another size is another area; turning back shows the kept day without work', async () => {
  const r = rig({ time: at(2) });
  r.engine.setOn(true);
  await finishDay(r, () => CELL_NIGHT);
  r.size.value = { widthPt: 60, heightPt: 30 };
  await finishDay(r, () => CELL_NIGHT);
  const started = sunAndShade(r).started;
  r.size.value = { widthPt: 40, heightPt: 40 };
  await tick();
  assert.equal(sunAndShade(r).started, started);
  assert.equal(r.engine.notice.value, null);
  assert.equal(
    r.engine.image.value?.grid.cols,
    overlayGrid({ centre: INTERLAKEN, zoom: 14, widthPt: 40, heightPt: 40 }, 4).cols,
  );
});

test('off and on again shows the kept day at once', async () => {
  const r = rig({ time: at(2) });
  r.engine.setOn(true);
  await tick();
  answer(r.run.open()[0] as Call, CELL_NIGHT);
  await tick();
  r.engine.setOn(false);
  await tick();
  assert.equal(r.engine.image.value, null);
  assert.equal(r.engine.notice.value, null);
  assert.equal(r.run.open().length, 0);
  r.engine.setOn(true);
  await tick();
  assert.equal(r.engine.image.peek()?.step, at(2));
  assert.equal(r.engine.notice.value, null);
  await finishDay(r, () => CELL_NIGHT);
  const steps = sunAndShade(r).steps;
  assert.equal(steps.filter((t) => t === at(2)).length, 1);
});

test('steps with unknown cells are computed again when the network returns, once', async () => {
  const r = rig();
  r.engine.setOn(true);
  await finishDay(r, () => CELL_UNKNOWN);
  const first = sunAndShade(r).started;
  r.returned.value = 1;
  await tick();
  assert.equal(r.run.open().length, 1, 'the selected time first');
  assert.equal(r.engine.notice.value, null, 'the unknown overlay stays shown');
  await finishDay(r, () => CELL_SUN);
  assert.equal(sunAndShade(r).started, first * 2);
  assert.equal(r.engine.image.value?.cells[0], CELL_SUN);
  // nothing more without a new cause
  await tick();
  assert.equal(r.run.open().length, 0);
});

test('a kept day with unknown cells is computed again when it is shown after the network returned', async () => {
  const r = rig();
  r.engine.setOn(true);
  await finishDay(r, () => CELL_UNKNOWN);
  const dec22 = { y: 2025, m: 12, d: 22 };
  batch(() => {
    r.date.value = dec22;
    r.time.value = at(12, 0, dec22);
  });
  await finishDay(r, () => CELL_UNKNOWN);
  r.returned.value = 1;
  await finishDay(r, () => CELL_SUN);
  const before = sunAndShade(r).started;
  batch(() => {
    r.date.value = DEC21;
    r.time.value = at(12);
  });
  await tick();
  assert.ok(r.run.open().length > 0);
  await finishDay(r, () => CELL_SUN);
  assert.equal(sunAndShade(r).started - before, 144);
  assert.equal(r.engine.image.value?.cells[0], CELL_SUN);
  // without a renewal a kept day with unknown cells is shown as it is
  batch(() => {
    r.date.value = dec22;
    r.time.value = at(12, 0, dec22);
  });
  await tick();
  assert.equal(r.run.open().length, 0);
});

test('the crosshair states give the cell under the crosshair for each computed step', async () => {
  const r = rig({ time: at(2) });
  r.engine.setOn(true);
  await tick();
  const call = r.run.open()[0] as Call;
  const cells = new Uint8Array(call.grid.cols * call.grid.rows).fill(CELL_SUN);
  const day = newDay({ centre: INTERLAKEN, zoom: 14, widthPt: 40, heightPt: 40 }, DEC21, ZURICH.id, [at(2)], FAST);
  cells[crosshairCell(day)] = CELL_SHADE;
  (call as { done?: boolean }).done = true;
  call.resolve(cells);
  await tick();
  const states = r.engine.crosshairStates?.value;
  assert.equal(states?.states.get(at(2)), 'shade');
  assert.equal(states?.states.size, 1);
  assert.equal(states?.steps.length, 144);
  assert.equal(cellsOf(r.kept.get(day.key) as Day, at(2))?.[crosshairCell(day)], CELL_SHADE);
});

test('a failed step says so and is not tried again before the next cause', async () => {
  const r = rig();
  r.engine.setOn(true);
  await tick();
  const failing = r.run.open()[0] as Call;
  (failing as { done?: boolean }).done = true;
  failing.reject(new Error('no worker'));
  await tick();
  assert.equal(r.engine.notice.value, 'unavailable');
  assert.equal(r.run.open().length, 0);
  r.time.value = at(13);
  await tick();
  assert.equal(r.run.open().length, 1);
});
