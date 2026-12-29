import type { Signal } from '@preact/signals';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { type CellArea, packStates, SHADE } from '../../src/core/cells';
import type { TimedSun } from '../../src/core/overlay';
import { dayAt, dayOf, instantOf, timeText } from '../../src/core/time';
import type { DemTile } from '../../src/core/terrain';
import type { TileAnswer } from '../../src/platform/port';
import type { Overlay } from '../../src/state/overlay';
import type { OverlayAnswer, OverlayMessage } from '../../src/work/overlay-worker';

const STEP_MS = 5 * 60_000;
const ZURICH = 'Europe/Zurich';
const INTERLAKEN = { lat: 46.6863, lon: 7.8632, zoom: 12 };
const ELSEWHERE = { lat: 46.9, lon: 7.4, zoom: 12 };
const WINTER = { year: 2025, month: 12, day: 21 };
const at = (hour: number, minute = 0, date = WINTER) => instantOf(date, hour * 60 + minute, ZURICH);

type Computation = Extract<OverlayMessage, { area: CellArea }>;
type Check = Extract<OverlayMessage, { check: unknown }>;

/** Stands in for the worker: the test answers in its place. */
class FakeWorker {
  static all: FakeWorker[] = [];
  readonly messages: OverlayMessage[] = [];
  onmessage: ((event: { data: OverlayAnswer }) => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() {
    FakeWorker.all.push(this);
  }
  postMessage(message: OverlayMessage | WebAssembly.Module): void {
    if (!(message instanceof WebAssembly.Module)) this.messages.push(message);
  }
  terminate(): void {}
}
const worker = () => FakeWorker.all.at(-1) as FakeWorker;
const jobs = () => FakeWorker.all.flatMap(({ messages }) => messages.filter((one) => typeof one === 'object' && 'id' in one)) as (Computation | Check)[];
const lastJob = () => jobs().at(-1) as Computation;
/** Every message in short: the time of a step, a check, a tile or the end. */
const said = () =>
  FakeWorker.all.flatMap(({ messages }) =>
    messages.map((one) => {
      if (one === 'stop') return 'stop';
      if ('tile' in one) return `${one.tile.x} ${typeof one.content === 'string' ? one.content : 'here'}`;
      // The sun of a step stands within two minutes of it.
      const step = Math.round((one.sun as TimedSun).instant / STEP_MS) * STEP_MS;
      return `${'check' in one ? 'check ' : ''}${timeText(dayOf(WINTER, ZURICH), step)}`;
    }),
  );
async function answer(data: OverlayAnswer): Promise<void> {
  worker().onmessage?.({ data });
  await settle();
}
/** The worker has done its job, with all cells in one state. */
async function finish(job = lastJob(), { unknown = 0, reused = 0, fromMemory = 0, ms = 0 } = {}): Promise<void> {
  const { area } = job;
  const states = packStates(new Uint8Array(area.columns * area.rows).fill(SHADE), area);
  await answer({ id: job.id, ms, fromMemory, bytes: 1000, states, unknown, reused });
}
const want = (...columns: number[]) => answer({ id: lastJob().id, wanted: columns.map((x): DemTile => ({ z: 12, x, y: 1 })) });

interface Sent {
  readonly x: number;
  readonly signal: AbortSignal;
  readonly resolve: (answer: TileAnswer) => void;
}
let sent: Sent[];
const open = () => sent.filter(({ signal }) => !signal.aborted).map(({ x }) => x);
async function deliver(index: number, content = TILE()): Promise<void> {
  sent[index]?.resolve(content);
  await settle();
}
const TILE = (): TileAnswer => ({ kind: 'tile', from: 'network', data: new ArrayBuffer(8) });

let overlay: Overlay;
let isOnline: Signal<boolean>;
let settings: typeof import('../../src/state/settings')['settings'];
let time: typeof import('../../src/state/time');
let view: typeof import('../../src/state/view');
let selectedTime: Signal<number>;

const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const rest = () => wait(100);
/** Messages to the worker leave after a moment. */
const settle = () => wait(0);
async function choose(instant: number): Promise<void> {
  selectedTime.value = instant;
  await settle();
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
  vi.resetModules();
  FakeWorker.all = [];
  sent = [];
  vi.stubGlobal('Worker', FakeWorker);
  vi.stubGlobal('fetch', async () => ({ ok: true, arrayBuffer: async () => null }));
  vi.doMock('../../src/work/decoder-memory', () => ({ limitMemory: () => null }));
  // The smallest module there is.
  vi.spyOn(WebAssembly, 'compile').mockResolvedValue(new WebAssembly.Module(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0])));
  const { signal: ours, computed } = await import('@preact/signals');
  const [{ followOverlay }, { ElevationRequests }] = [await import('../../src/state/overlay'), await import('../../src/state/requests')];
  settings = (await import('../../src/state/settings')).settings;
  time = await import('../../src/state/time');
  view = await import('../../src/state/view');
  const { sunAt, upperEdge } = await import('../../src/core/sun');
  selectedTime = time.selectedTime;
  isOnline = ours(true);
  const port = {
    isOnline,
    tile: (_: string, _z: number, x: number, _y: number, abort: AbortSignal) =>
      new Promise<TileAnswer>((resolve, reject) => {
        abort.addEventListener('abort', () => reject(abort.reason));
        sent.push({ x, signal: abort, resolve });
      }),
  };
  selectedTime.value = at(12);
  view.camera.value = INTERLAKEN;
  view.viewSize.value = { width: 400, height: 850, crosshair: { x: 200, y: 300 } };
  overlay = followOverlay(port as never, new ElevationRequests(port as never), {
    day: computed(() => dayAt(selectedTime.value, ZURICH)),
    now: computed(() => ({ edge: upperEdge(sunAt(selectedTime.value, view.camera.value).elevation) })),
  });
});
afterEach(() => {
  settings.overlay.value = false;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const turnOn = async () => {
  settings.overlay.value = true;
  await rest();
};
const shownStates = () => {
  const shown = overlay.shown.value;
  return shown === null || shown === 'night' ? shown : 'cells';
};

describe('the switch', () => {
  test('E04-REQ-02: while it is off nothing is computed, not even a worker begins', async () => {
    await rest();
    await choose(at(15));
    view.camera.value = ELSEWHERE;
    await rest();
    expect(FakeWorker.all).toEqual([]);
    expect([overlay.shown.value, overlay.isComputing.value, overlay.isTooFarOut.value]).toEqual([null, false, false]);
  });

  test('E04-REQ-02, E04-REQ-28: turned off, the shade is gone at once, the work ends, and the ready steps are there again', async () => {
    await turnOn();
    await finish();
    await want(1, 2);
    settings.overlay.value = false;
    expect([overlay.shown.value, overlay.isComputing.value]).toEqual([null, false]);
    await settle();
    expect(said().at(-1)).toBe('stop');
    expect(open()).toEqual([]);
    const count = jobs().length;
    settings.overlay.value = true;
    expect([shownStates(), overlay.isComputing.value]).toEqual(['cells', false]);
    await settle();
    expect(jobs().length).toBe(count + 1);
    expect(said().at(-1)).toBe('12:05');
  });

  test('E04-REQ-04: below zoom 11 it says so and does nothing', async () => {
    view.camera.value = { ...INTERLAKEN, zoom: 10.99 };
    await turnOn();
    expect([overlay.isTooFarOut.value, overlay.isComputing.value, FakeWorker.all.length]).toEqual([true, false, 0]);
    view.camera.value = { ...INTERLAKEN, zoom: 11 };
    expect([overlay.isTooFarOut.value, overlay.isComputing.value]).toEqual([false, true]);
    await rest();
    expect(lastJob().area.zoom).toBe(11);
    await finish();
    view.camera.value = { ...INTERLAKEN, zoom: 10.9 };
    expect([overlay.isTooFarOut.value, overlay.shown.value]).toEqual([true, null]);
  });

  test('E04-REQ-11: the selected time is on a step while it is on', async () => {
    await choose(at(12, 3));
    settings.overlay.value = true;
    expect(selectedTime.value).toBe(at(12, 5));
    await choose(at(15, 32));
    expect(selectedTime.value).toBe(at(15, 30));
    settings.shadeResolution.value = 'Fast';
    await choose(at(12, 5));
    // The later one of two that are as near (CLOCK-4).
    expect(selectedTime.value).toBe(at(12, 10));
    await choose(at(23, 58));
    expect(selectedTime.value).toBe(at(23, 50));
    settings.overlay.value = false;
    await choose(at(12, 3));
    expect(selectedTime.value).toBe(at(12, 3));
  });

  test.each([['10 minutes', 10, 12, 10], ['30 minutes', 30, 12, 30]])(
    'E04-REQ-35: with steps of %s, `Later` goes that far',
    (_, minutes, hour, minute) => {
      settings.overlay.value = true;
      settings.shadeResolution.value = 'Custom';
      settings.customStep.value = minutes as 10 | 30;
      const day = dayOf(WINTER, ZURICH);
      time.selectNeighbour(day, 'later');
      expect(selectedTime.value).toBe(at(hour, minute));
      settings.overlay.value = false;
      time.selectNeighbour(day, 'earlier');
      expect(selectedTime.value).toBe(at(hour, minute) - 5 * 60_000);
    },
  );
});

describe('the selected time', () => {
  test('E04-REQ-12, E04-REQ-40: it is computed once the map rests, not while it moves', async () => {
    settings.overlay.value = true;
    for (let i = 0; i < 5; i++) {
      await wait(99);
      view.camera.value = { ...INTERLAKEN, lon: INTERLAKEN.lon + i / 1000 };
    }
    expect(jobs()).toEqual([]);
    await rest();
    expect(said()).toEqual(['12:00']);
    await want(1, 2, 3, 4, 5, 6);
    expect(open()).toEqual([1, 2, 3, 4, 5]);
    // The next move drops what is under way.
    view.camera.value = INTERLAKEN;
    expect(open()).toEqual([]);
    await settle();
    expect(said()).toEqual(['12:00', 'stop']);
    await wait(99);
    expect(sent.length).toBe(5);
  });

  test('E04-REQ-14, E04-REQ-15: the last one stays, and the notice says that a new one is on its way', async () => {
    await turnOn();
    expect([overlay.shown.value, overlay.isComputing.value]).toEqual([null, true]);
    await finish();
    const first = overlay.shown.value;
    expect([shownStates(), overlay.isComputing.value]).toEqual(['cells', false]);
    await choose(at(15));
    expect([overlay.shown.value === first, overlay.isComputing.value]).toEqual([true, true]);
    await finish();
    expect([overlay.shown.value === first, overlay.isComputing.value]).toEqual([false, false]);
    const second = overlay.shown.value;
    view.camera.value = { ...INTERLAKEN, zoom: 13 };
    expect([overlay.shown.value === second, overlay.isComputing.value]).toEqual([true, true]);
    await rest();
    expect(lastJob().area.zoom).toBe(13);
    expect([overlay.shown.value === second, overlay.isComputing.value]).toEqual([true, true]);
    await finish();
    expect([overlay.shown.value === second, overlay.isComputing.value]).toEqual([false, false]);
    // A larger window has cells that nobody has computed.
    view.viewSize.value = { width: 850, height: 400, crosshair: { x: 425, y: 150 } };
    expect(overlay.isComputing.value).toBe(true);
    await rest();
    await finish();
    expect(overlay.isComputing.value).toBe(false);
  });

  test('E04-REQ-13: of five times and two dates only the newest one ends', async () => {
    await turnOn();
    const first = lastJob();
    for (const hour of [13, 14, 15, 10, 9]) await choose(at(hour));
    await choose(at(9, 0, { ...WINTER, day: 22 }));
    await choose(at(9, 0, { ...WINTER, day: 23 }));
    const newest = lastJob();
    expect(jobs().length).toBe(8);
    await finish(first);
    expect(overlay.shown.value).toBeNull();
    await finish(newest);
    expect([shownStates(), overlay.isComputing.value]).toEqual(['cells', false]);
  });

  test('E04-REQ-07: at night all is in shade at once, without a notice', async () => {
    await turnOn();
    await want(1);
    await choose(at(23));
    expect([overlay.shown.value, overlay.isComputing.value]).toEqual(['night', false]);
    view.camera.value = ELSEWHERE;
    expect([overlay.shown.value, overlay.isComputing.value]).toEqual(['night', false]);
  });

  test('E04-REQ-07: where the sun stays down all day, nothing is requested', async () => {
    view.camera.value = { lat: 78.22, lon: 15.65, zoom: 12 };
    await turnOn();
    expect([overlay.shown.value, overlay.isComputing.value, FakeWorker.all.length]).toEqual(['night', false, 0]);
  });
});

describe('the whole day', () => {
  test('E04-REQ-25, E04-REQ-26, E04-REQ-27: the nearest steps first, and a chosen one before them', async () => {
    await turnOn();
    for (let i = 0; i < 4; i++) await finish();
    expect(said()).toEqual(['12:00', '12:05', '11:55', '12:10', '11:50']);
    // A ready step is shown at once, and the work on another one goes on.
    await choose(at(12, 10));
    expect([shownStates(), overlay.isComputing.value, jobs().length]).toEqual(['cells', false, 5]);
    await choose(at(15));
    expect(overlay.isComputing.value).toBe(true);
    for (let i = 0; i < 3; i++) await finish();
    expect(said().slice(5)).toEqual(['15:00', '15:05', '14:55', '15:10']);
  });

  test('E04-REQ-34: the last whole day and its state', async () => {
    await turnOn();
    expect(overlay.dayState.value).toMatchObject({ ready: 0, steps: 101, cellPt: 2, stepMs: 300_000, keptDays: 1 });
    for (let i = 0; i < 101; i++) {
      expect(overlay.dayMs.value).toBeNull();
      await wait(10);
      await finish();
    }
    expect(overlay.dayMs.value).toBeCloseTo(1010);
    expect(overlay.dayState.value).toMatchObject({ ready: 101, steps: 101, reusedShare: 0 });
    expect(new Set(said()).size).toBe(101);
    expect(jobs().length).toBe(101);
  });

  test('E04-REQ-28, E04-REQ-30: another date stops it, and the day before is there again', async () => {
    await turnOn();
    await finish();
    await finish();
    await choose(at(12, 0, { ...WINTER, day: 22 }));
    expect(overlay.isComputing.value).toBe(true);
    await finish();
    await choose(at(12));
    expect([shownStates(), overlay.isComputing.value]).toEqual(['cells', false]);
    expect(said().at(-1)).toBe('11:55');
  });

  test('E04-REQ-32: after a move the cells beside are used again', async () => {
    await turnOn();
    await finish();
    view.camera.value = { ...INTERLAKEN, lat: INTERLAKEN.lat + 0.03 };
    await rest();
    const { known, area } = lastJob();
    expect(known?.states.length).toBeGreaterThan(0);
    await finish(lastJob(), { reused: (area.columns * area.rows) / 2 });
    expect(overlay.dayState.value?.reusedShare).toBe(0.5);
    expect(lastJob().known).toBeNull();
  });
});

describe('the tiles', () => {
  test('each goes to the worker, is asked for once and counted once', async () => {
    await turnOn();
    await want(1, 2);
    await want(2, 3);
    expect(open()).toEqual([1, 2, 3]);
    await deliver(0);
    await deliver(1, { kind: 'unavailable' });
    await deliver(2, { kind: 'not published' });
    await settle();
    expect(said().slice(1)).toEqual(['1 here', '2 unavailable', '3 not published']);
    // The worker had no room for it any more.
    await want(1);
    await settle();
    expect(said().at(-1)).toBe('1 here');
    await finish(lastJob(), { fromMemory: 4 });
    expect(overlay.counts.value).toEqual({ network: 1, storage: 0, memory: 4, unavailable: 1 });
    expect(overlay.usedBytes.value).toBeGreaterThan(1000);
  });

  test('E04-REQ-27: those of the chosen step come before those of the rest of the day', async () => {
    await turnOn();
    await finish();
    await want(1, 2, 3, 4, 5, 6, 7);
    await choose(at(15));
    await want(8, 7, 9);
    for (let i = 0; i < 4; i++) {
      await deliver(i);
      await settle();
    }
    expect(sent.map(({ x }) => x)).toEqual([1, 2, 3, 4, 5, 7, 8, 9, 6]);
  });

  test('E04-REQ-13, NETW-4: what only another day or resolution needed is no longer asked for', async () => {
    settings.overlay.value = true;
    await rest();
    await want(1, 2, 3, 4, 5, 6, 7);
    expect(open()).toEqual([1, 2, 3, 4, 5]);
    await choose(at(12, 0, { ...WINTER, day: 22 }));
    expect(open()).toEqual([]);
    await want(6, 8);
    expect(open()).toEqual([6, 8]);
    settings.shadeResolution.value = 'Fast';
    await settle();
    expect(open()).toEqual([]);
  });

  test('E04-REQ-41: a tile that failed is asked for again after a zoom, but not after a change of the time', async () => {
    await turnOn();
    await want(1);
    await deliver(0, { kind: 'unavailable' });
    await settle();
    await finish(lastJob(), { unknown: 5 });
    await choose(at(15));
    await choose(at(15, 0, { ...WINTER, day: 22 }));
    await want(1);
    await settle();
    expect(sent.length).toBe(1);
    view.camera.value = { ...INTERLAKEN, zoom: 12.5 };
    await rest();
    await want(1);
    expect(sent.length).toBe(2);
  });

  test('E04-REQ-17, E04-REQ-31: when the network returns, unknown cells are computed again, also of a day that is shown later', async () => {
    await turnOn();
    await finish(lastJob(), { unknown: 5 });
    await choose(at(12, 0, { ...WINTER, day: 22 }));
    await finish(lastJob(), { unknown: 5 });
    const { visit } = lastJob();
    const before = overlay.shown.value;
    isOnline.value = false;
    isOnline.value = true;
    await settle();
    expect(lastJob().visit).toBeGreaterThan(visit);
    // What is shown stays, without a notice.
    expect([overlay.shown.value === before, overlay.isComputing.value]).toEqual([true, false]);
    const again = lastJob();
    expect([again.sun, again.known?.states.length]).toEqual([lastJob().sun, (before as { states: Uint8Array }).states.length]);
    await finish();
    expect(overlay.shown.value).not.toBe(before);
    const count = jobs().length;
    await choose(at(12));
    expect([shownStates(), overlay.isComputing.value]).toEqual(['cells', false]);
    expect([jobs().length, said().at(-1)]).toEqual([count + 1, '12:00']);
    await finish(lastJob(), { unknown: 5 });
    // Once is enough.
    expect(said().at(-1)).toBe('12:05');
  });
});

describe('E04-REQ-24: the check', () => {
  test('each shown overlay is checked once, before the rest of the day', async () => {
    settings.agreementCheck.value = true;
    await turnOn();
    await finish();
    const check = jobs().at(-1) as Check;
    expect([said().at(-1), check.cells.length]).toEqual(['check 12:00', 2000]);
    await answer({ id: check.id, ms: 5, fromMemory: 0, bytes: 1000, agreeing: 1998 });
    expect(overlay.agreement.value).toEqual({ agreeing: 1998, checked: 2000 });
    expect(said().at(-1)).toBe('12:05');
    await finish();
    await choose(at(12, 5));
    await finish();
    expect(said().at(-1)).toBe('check 12:05');
    settings.agreementCheck.value = false;
    await settle();
    expect(said().at(-1)).toBe('12:10');
  });
});

test('INV-1: when the worker fails, its step is unknown, and it goes on after the next move', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  await turnOn();
  worker().onerror?.();
  expect([shownStates(), overlay.isComputing.value]).toEqual(['cells', false]);
  expect(FakeWorker.all.length).toBe(1);
  await choose(at(15));
  await settle();
  expect(FakeWorker.all.length).toBe(2);
  await finish();
  expect(said().at(-1)).toBe('15:00');
  view.camera.value = ELSEWHERE;
  await rest();
  await finish();
  expect(said().at(-1)).toBe('15:05');
});
