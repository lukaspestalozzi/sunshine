import assert from 'node:assert/strict';
import { test } from 'node:test';
import { signal } from '@preact/signals';
import type { AppContext } from '../app/context.ts';
import { completeHorizon, type Horizon } from '../core/horizon.ts';
import {
  CELL_NIGHT,
  CELL_SHADE,
  CELL_SUN,
  CELL_UNKNOWN,
  cellPoint,
  type OverlayGrid,
  overlayGrid,
} from '../core/overlay.ts';
import type { LatLon } from '../core/types.ts';
import { createFakePlatform, DEFAULT_START } from '../platform/testing.ts';
import {
  AGREEMENT_CELLS,
  AGREEMENT_LINE,
  AGREEMENT_PRIORITY,
  agreementText,
  type CheckedImage,
  cellState,
  checkAgreement,
  generator,
  type HorizonOf,
  imageSeed,
  sampleCells,
  startAgreementCheck,
  workerHorizons,
} from './agreement.ts';
import { ELEVATION, engineFixture, INTERLAKEN, plain } from './engine-fixture.test.ts';
import type { OverlayImage, OverlayNotice } from './overlay-engine.ts';
import { createEngineStats } from './stats.ts';

const VIEW = { centre: INTERLAKEN, zoom: 12, widthPt: 400, heightPt: 850 };
const grid = (): OverlayGrid => overlayGrid(VIEW, 4);
const image = (fill: number, step = DEFAULT_START, g = grid()): OverlayImage => ({
  grid: g,
  step,
  cells: new Uint8Array(g.cols * g.rows).fill(fill),
});
const NIGHT = Date.UTC(2025, 11, 21, 23, 0, 0);
const ABORTED = (): AbortSignal => new AbortController().signal;

/** Horizons by hand: a complete one of 5° (the noon sun of December at Interlaken, about 20°, is above it),
 *  one of 40° (above the sun) for points west of `west`. Counts its calls. */
function handHorizons(opts: { westOf?: number; fail?: boolean } = {}): HorizonOf & { calls: LatLon[] } {
  const calls: LatLon[] = [];
  const f = (async (p: LatLon, signal: AbortSignal): Promise<Horizon | null> => {
    calls.push(p);
    signal.throwIfAborted();
    if (opts.fail) throw new Error('the worker failed');
    return completeHorizon(opts.westOf !== undefined && p.lon < opts.westOf ? 40 : 5);
  }) as HorizonOf & { calls: LatLon[] };
  f.calls = calls;
  return f;
}

test('cell bytes are the states of LIGHT-1, night told apart', () => {
  assert.equal(cellState(CELL_SUN), 'sun');
  assert.equal(cellState(CELL_SHADE), 'shade');
  assert.equal(cellState(CELL_UNKNOWN), 'unknown');
  assert.equal(cellState(CELL_NIGHT), 'night');
});

test('the sample: different cells, all of them where there are no more, the same for the same seed', () => {
  const a = sampleCells(50, 10_000, generator(7));
  assert.equal(a.length, 50);
  assert.equal(new Set(a).size, 50);
  assert.ok(a.every((i) => Number.isInteger(i) && i >= 0 && i < 10_000));
  assert.deepEqual(sampleCells(50, 10_000, generator(7)), a);
  assert.notDeepEqual(sampleCells(50, 10_000, generator(8)), a);
  assert.deepEqual(sampleCells(50, 3, generator(7)), [0, 1, 2]);
  assert.deepEqual(sampleCells(50, 0, generator(7)), []);
  // every cell can be drawn: 100 draws of 2 out of 3 reach all three
  const seen = new Set<number>();
  for (let s = 0; s < 100; s++) for (const i of sampleCells(2, 3 + 0, generator(s))) seen.add(i);
  assert.deepEqual([...seen].sort(), [0, 1, 2]);
});

test('the generator gives numbers in [0, 1), spread', () => {
  const r = generator(123);
  let low = 0;
  for (let i = 0; i < 10_000; i++) {
    const x = r();
    assert.ok(x >= 0 && x < 1);
    if (x < 0.5) low++;
  }
  assert.ok(low > 4700 && low < 5300, `${low}`);
});

test('the seed differs between images and between checks', () => {
  const a = image(CELL_SUN);
  assert.equal(imageSeed(a, 1), imageSeed(image(CELL_SUN), 1));
  assert.notEqual(imageSeed(a, 1), imageSeed(a, 2));
  assert.notEqual(imageSeed(a, 1), imageSeed(image(CELL_SUN, DEFAULT_START + 300_000), 1));
});

test('the text: the share in percent and the number of cells', () => {
  assert.equal(agreementText({ agree: 50, cells: 50 }), '100 % of 50 cells');
  assert.equal(agreementText({ agree: 49, cells: 50 }), '98 % of 50 cells');
  assert.equal(agreementText({ agree: 199, cells: 200 }), '99.5 % of 200 cells');
  assert.equal(agreementText({ agree: 1, cells: 3 }), '33.3 % of 3 cells');
  assert.equal(agreementText({ agree: 0, cells: 1 }), '0 % of 1 cell');
  assert.equal(agreementText({ agree: 0, cells: 0 }), 'no cells');
});

test('an overlay in sun under a low horizon agrees in every cell; one in shade in none', async () => {
  const horizons = handHorizons();
  const sun = await checkAgreement(image(CELL_SUN), horizons, { signal: ABORTED(), random: generator(1) });
  assert.deepEqual(sun, { agree: AGREEMENT_CELLS, cells: AGREEMENT_CELLS });
  assert.equal(horizons.calls.length, AGREEMENT_CELLS);
  const shade = await checkAgreement(image(CELL_SHADE), horizons, { signal: ABORTED(), random: generator(1) });
  assert.deepEqual(shade, { agree: 0, cells: AGREEMENT_CELLS });
});

test('each cell is decided at its own point: the horizon is asked for at the sampled cells’ centres', async () => {
  const g = grid();
  const horizons = handHorizons();
  await checkAgreement(image(CELL_SUN, DEFAULT_START, g), horizons, { signal: ABORTED(), random: generator(3) });
  const chosen = sampleCells(AGREEMENT_CELLS, g.cols * g.rows, generator(3));
  assert.deepEqual(
    horizons.calls,
    chosen.map((i) => cellPoint(g, i % g.cols, Math.floor(i / g.cols))),
  );
});

test('a cell that differs from its point counts against the share', async () => {
  // the western half of the view lies under a horizon of 40°: in shade at its points
  const g = grid();
  const cells = new Uint8Array(g.cols * g.rows).fill(CELL_SUN);
  const horizons = handHorizons({ westOf: INTERLAKEN.lon });
  const r = await checkAgreement({ grid: g, step: DEFAULT_START, cells }, horizons, {
    signal: ABORTED(),
    random: generator(5),
  });
  const west = horizons.calls.filter((p) => p.lon < INTERLAKEN.lon).length;
  assert.ok(west > 5 && west < 45, `${west}`);
  assert.deepEqual(r, { agree: AGREEMENT_CELLS - west, cells: AGREEMENT_CELLS });
});

test("the overlay's sun is used: a stated sun below the horizon makes the sunny cells disagree (OVL-4)", async () => {
  const stated: CheckedImage = { ...image(CELL_SUN), sun: { azimuth: 180, elevation: 3 } };
  const r = await checkAgreement(stated, handHorizons(), { signal: ABORTED(), random: generator(1) });
  assert.deepEqual(r, { agree: 0, cells: AGREEMENT_CELLS });
});

test('at night no horizon is asked for, and night cells agree', async () => {
  const horizons = handHorizons();
  const r = await checkAgreement(image(CELL_NIGHT, NIGHT), horizons, { signal: ABORTED(), random: generator(1) });
  assert.deepEqual(r, { agree: AGREEMENT_CELLS, cells: AGREEMENT_CELLS });
  assert.equal(horizons.calls.length, 0);
});

test('a horizon that fails leaves its point unknown (LIGHT-1: no horizon)', async () => {
  const fails = handHorizons({ fail: true });
  const unknown = await checkAgreement(image(CELL_UNKNOWN), fails, { signal: ABORTED(), random: generator(1) });
  assert.deepEqual(unknown, { agree: AGREEMENT_CELLS, cells: AGREEMENT_CELLS });
});

test('an aborted check rejects with the signal’s reason', async () => {
  const abort = new AbortController();
  const reason = new Error('stop');
  const slow: HorizonOf = (_p, signal) =>
    new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason)));
  const running = checkAgreement(image(CELL_SUN), slow, { signal: abort.signal, random: generator(1) });
  abort.abort(reason);
  await assert.rejects(running, (e) => e === reason);
});

// --- the running check ---------------------------------------------------------------------------

function running() {
  const p = createFakePlatform();
  const stats = createEngineStats({ platform: p } as unknown as AppContext);
  const shown = signal<OverlayImage | null>(null);
  const notice = signal<OverlayNotice>(null);
  const ctx = {
    stats,
    overlay: { image: shown, notice, on: signal(true), setOn() {}, dayProgress: signal(null) },
    compute: {
      run() {
        throw new Error('not in these tests');
      },
      renew() {},
    },
  } as unknown as Pick<AppContext, 'overlay' | 'stats' | 'compute'>;
  return { ctx, stats, shown, notice };
}

/** Horizons that answer when the test says so. */
function heldHorizons() {
  const waiting: { resolve: (h: Horizon) => void; signal: AbortSignal }[] = [];
  const f: HorizonOf = (_p, signal) =>
    new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason));
      waiting.push({ resolve, signal });
    });
  const answerAll = async (): Promise<void> => {
    for (const w of waiting.splice(0)) w.resolve(completeHorizon(5));
    await new Promise((r) => setTimeout(r, 0));
  };
  return { f, waiting, answerAll };
}

const flush = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

test('each shown overlay is checked once; the line is the latest result', async () => {
  const { ctx, stats, shown } = running();
  const horizons = handHorizons();
  const stop = startAgreementCheck(ctx, { horizonOf: horizons });
  await flush();
  assert.equal(stats.lines.value.get(AGREEMENT_LINE), undefined);
  assert.equal(horizons.calls.length, 0);

  const first = image(CELL_SUN);
  shown.value = first;
  await flush();
  assert.equal(stats.lines.value.get(AGREEMENT_LINE), '100 % of 50 cells');
  assert.equal(stats.groupOf?.(AGREEMENT_LINE), 'agreement');
  assert.equal(horizons.calls.length, 50);

  // the same image again: not checked again
  shown.value = null;
  shown.value = first;
  await flush();
  assert.equal(horizons.calls.length, 50);

  // a new image: checked; the line follows it
  shown.value = image(CELL_SHADE, DEFAULT_START + 300_000);
  await flush();
  assert.equal(horizons.calls.length, 100);
  assert.equal(stats.lines.value.get(AGREEMENT_LINE), '0 % of 50 cells');
  stop();
});

test('a check waits while the overlay is computed and is abandoned for a newer overlay', async () => {
  const { ctx, stats, shown, notice } = running();
  const held = heldHorizons();
  const stop = startAgreementCheck(ctx, { horizonOf: held.f });

  notice.value = 'computing';
  shown.value = image(CELL_SHADE);
  await flush();
  assert.equal(held.waiting.length, 0, 'nothing runs while the overlay is computed');

  notice.value = null;
  await flush();
  assert.equal(held.waiting.length, 50);
  const old = held.waiting.slice();

  // a newer overlay: the old check is abandoned, the new one runs
  shown.value = image(CELL_SUN, DEFAULT_START + 300_000);
  await flush();
  assert.ok(old.every((w) => w.signal.aborted));
  assert.equal(held.waiting.length, 100);
  held.waiting.splice(0, 50);
  await held.answerAll();
  assert.equal(stats.lines.value.get(AGREEMENT_LINE), '100 % of 50 cells');

  // a new computation abandons a running check; the same image is checked once it is shown again
  const third = image(CELL_SUN, DEFAULT_START + 600_000);
  shown.value = third;
  await flush();
  const running3 = held.waiting.slice();
  notice.value = 'computing';
  await flush();
  assert.ok(running3.every((w) => w.signal.aborted));
  held.waiting.splice(0);
  notice.value = null;
  await flush();
  assert.equal(held.waiting.length, 50);
  stop();
  assert.ok(
    held.waiting.every((w) => w.signal.aborted),
    'stopping abandons the check',
  );
  await flush();
  assert.equal(stats.lines.value.get(AGREEMENT_LINE), '100 % of 50 cells');
});

test('after the stop, no overlay is checked', async () => {
  const { ctx, stats, shown } = running();
  const horizons = handHorizons();
  startAgreementCheck(ctx, { horizonOf: horizons })();
  shown.value = image(CELL_SUN);
  await flush();
  assert.equal(horizons.calls.length, 0);
  assert.equal(stats.lines.value.get(AGREEMENT_LINE), undefined);
});

test("the workers' horizons: lowest priority, the overlay's purpose, no debug line of the horizon", async () => {
  const f = engineFixture();
  f.p.net.on(ELEVATION, { bytes: plain(600) });
  const ctx = { ...f.ctx, overlay: running().ctx.overlay } as AppContext;
  const calls: unknown[] = [];
  const compute = ctx.compute;
  const spy = {
    run: ((job, input, opts) => {
      calls.push({ job, opts: { purpose: opts.purpose, priority: opts.priority } });
      return compute.run(job, input, opts);
    }) as AppContext['compute']['run'],
    renew: () => compute.renew(),
  };
  const of = workerHorizons({ compute: spy });
  const h = await of(INTERLAKEN, new AbortController().signal);
  assert.ok(h !== null && h.angles.length > 0);
  assert.deepEqual(calls, [{ job: 'horizon', opts: { purpose: 'overlay', priority: AGREEMENT_PRIORITY } }]);
  assert.equal(f.ctx.stats.lines.value.get('Horizon'), undefined);
  assert.equal(f.ctx.stats.lines.value.get('Horizon tiles'), undefined);
});

test('on flat terrain at noon, an overlay in sun agrees with the workers’ horizons in every cell', async () => {
  const f = engineFixture();
  f.p.net.on(ELEVATION, { bytes: plain(600) });
  const r = await checkAgreement(image(CELL_SUN), workerHorizons(f.ctx), {
    signal: new AbortController().signal,
    random: generator(11),
    cells: 5,
  });
  assert.deepEqual(r, { agree: 5, cells: 5 });
});
