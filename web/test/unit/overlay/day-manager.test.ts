import { describe, expect, it } from 'vitest';
import { packStates } from '../../../src/core/overlay/packed';
import { CELL_SHADE, CELL_UNKNOWN } from '../../../src/core/overlay/step';
import { sunPosition } from '../../../src/core/sun';
import { isOverlayNightStep } from '../../../src/core/sun';
import { parseIsoDate, resolveWallTime } from '../../../src/core/time';
import {
  OverlayDayManager,
  type ComputationRecord,
  type Lane,
  type OverlayInputs,
  type StepJob,
  type StepOutcome,
} from '../../../src/services/overlay/day-manager';

interface Pending {
  readonly job: StepJob;
  readonly lane: Lane;
  readonly signal: AbortSignal;
  resolve(outcome: StepOutcome | undefined): void;
}

function world() {
  const pending: Pending[] = [];
  const records: ComputationRecord[] = [];
  const clock = { ms: 0 };
  const manager = new OverlayDayManager({
    now: () => clock.ms,
    sun: (at, lat, lon) => sunPosition(at, lat, lon),
    compute: (job, lane, signal) =>
      new Promise((resolve) => {
        const p: Pending = { job, lane, signal, resolve };
        pending.push(p);
        signal.addEventListener('abort', () => resolve(undefined));
      }),
    computation: (r) => records.push(r),
  });
  const live = () => pending.filter((p) => !p.signal.aborted);
  /** Finishes the live job of a lane with every cell in `state`. */
  const finish = async (lane: Lane, state = CELL_SHADE) => {
    const p = live().find((q) => q.lane === lane);
    if (p === undefined) throw new Error(`no ${lane} job`);
    pending.splice(pending.indexOf(p), 1);
    p.resolve({ packed: packStates(new Uint8Array(4).fill(state)), cellCount: 4, nightOnly: false, computeMs: 7 });
    await Promise.resolve();
    await Promise.resolve();
    return p.job;
  };
  return { manager, pending, live, finish, records, clock };
}

const at = (hour: number, minute = 0, date = '2025-12-21') =>
  resolveWallTime('Europe/Zurich', {
    ...(parseIsoDate(date) as NonNullable<ReturnType<typeof parseIsoDate>>),
    hour,
    minute,
    second: 0,
    millisecond: 0,
  });

const VIEW = { lat: 46.6863, lon: 7.8632, zoom: 12, widthPt: 400, heightPt: 850 };
const inputs = (over: Partial<OverlayInputs> = {}): OverlayInputs => ({
  on: true,
  view: VIEW,
  resting: true,
  date: '2025-12-21',
  zone: 'Europe/Zurich',
  cellPt: 4,
  stepMinutes: 10,
  selected: at(2),
  online: true,
  ...over,
});

describe('the Sun & shade day manager', () => {
  it('computes nothing while Off or below map zoom 11, where it asks to zoom in (SHADE-7, SHADE-9)', () => {
    const w = world();
    w.manager.update(inputs({ on: false }));
    expect(w.pending).toHaveLength(0);
    expect(w.manager.state.notice).toBeUndefined();
    w.manager.update(inputs({ view: { ...VIEW, zoom: 10.9 } }));
    expect(w.pending).toHaveLength(0);
    expect(w.manager.state.notice).toBe('zoom-in');
  });

  it('computes the selected time first, shows it, then the night steps, then the rest nearest first (SHADE-12)', async () => {
    const w = world();
    w.manager.update(inputs());
    expect(w.live().map((p) => p.lane)).toEqual(['selected']);
    expect(w.manager.state.notice).toBe('computing');
    const first = await w.finish('selected');
    expect(first.at).toBe(at(2));
    expect(w.manager.state.shown?.result.at).toBe(at(2));
    expect(w.manager.state.notice).toBeUndefined();
    const order: number[] = [];
    for (let i = 0; i < 143; i++) order.push((await w.finish('background')).at);
    expect(w.live()).toHaveLength(0);
    expect(w.manager.state.day?.progressPercent).toBe(100);
    const night = order.map((t) => isOverlayNightStep(sunPosition(t, VIEW.lat, VIEW.lon).upperEdgeDeg));
    const firstDay = night.indexOf(false);
    expect(night.slice(firstDay).every((n) => !n)).toBe(true);
    expect(order.slice(0, 2)).toEqual([at(2, 10), at(1, 50)]);
    // Daytime steps nearest 02:00 first: the morning before the afternoon.
    expect(order[firstDay]).toBeLessThan(order[order.length - 1] as number);
    expect(new Set(w.records.filter((r) => r.event === 'end').map((r) => r.step)).size).toBe(144);
  });

  it('shows a computed step at once, and a time change neither restarts the day nor computes a step twice', async () => {
    const w = world();
    w.manager.update(inputs());
    await w.finish('selected');
    const b1 = await w.finish('background');
    const running = w.live().find((p) => p.lane === 'background')?.job.at;
    // A computed step: shown at once, nothing new.
    w.manager.update(inputs({ selected: b1.at }));
    expect(w.manager.state.shown?.result.at).toBe(b1.at);
    expect(w.live().map((p) => p.lane)).toEqual(['background']);
    // The step the background is computing: waited for, not computed again.
    w.manager.update(inputs({ selected: running as number }));
    expect(w.live().map((p) => p.lane)).toEqual(['background']);
    expect(w.manager.state.notice).toBe('computing');
    // Another step: computed on its own lane, first: the background step in its way stops; a newer
    // selected time replaces it.
    w.manager.update(inputs({ selected: at(12) }));
    w.manager.update(inputs({ selected: at(13) }));
    expect(w.live().map((p) => [p.lane, p.job.at])).toEqual([['selected', at(13)]]);
    expect(w.records.filter((r) => r.event === 'abandon').map((r) => r.step)).toEqual([running, at(12)]);
    await w.finish('selected');
    expect(w.manager.state.shown?.result.at).toBe(at(13));
    expect(w.manager.state.notice).toBeUndefined();
    // The stopped background step is computed again, after the selected one.
    expect(w.live().map((p) => p.lane)).toEqual(['background']);
  });

  it('keeps the shown overlay through a camera move and a new date until the replacement is ready (SHADE-11)', async () => {
    const w = world();
    w.manager.update(inputs());
    await w.finish('selected');
    const moved = { ...VIEW, lon: VIEW.lon + 0.03 };
    w.manager.update(inputs({ view: moved, resting: false }));
    expect(w.live()).toHaveLength(0);
    expect(w.manager.state.shown?.view).toEqual(VIEW);
    expect(w.manager.state.notice).toBe('computing');
    w.manager.update(inputs({ view: moved }));
    expect(w.manager.state.shown?.view).toEqual(VIEW);
    await w.finish('selected');
    expect(w.manager.state.shown?.view).toEqual(moved);
    w.manager.update(inputs({ view: moved, date: '2025-12-22', selected: at(2, 0, '2025-12-22') }));
    expect(w.manager.state.shown?.result.at).toBe(at(2));
    expect(w.manager.state.notice).toBe('computing');
    await w.finish('selected');
    expect(w.manager.state.shown?.result.at).toBe(at(2, 0, '2025-12-22'));
  });

  it('shows a kept day again without computing it, and reuses kept cells after a pan (SHADE-13, SHADE-14)', async () => {
    const w = world();
    w.manager.update(inputs());
    await w.finish('selected');
    for (let i = 0; i < 5; i++) await w.finish('background');
    const panned = { ...VIEW, lon: VIEW.lon + (200 * 360) / (512 * 2 ** 12) };
    w.manager.update(inputs({ view: panned }));
    const job = w.live().find((p) => p.lane === 'selected')?.job;
    expect(job?.covered).toHaveLength(1);
    await w.finish('selected');
    const shown = w.manager.state.shown;
    expect(shown?.result.layers).toHaveLength(2);
    expect(shown?.result.reusedShare).toBeCloseTo(0.5, 1);
    // Back to the first area: its kept day is shown at once.
    w.manager.update(inputs());
    expect(w.manager.state.shown?.view).toEqual(VIEW);
    expect(w.manager.state.notice).toBeUndefined();
    expect(w.live().some((p) => p.lane === 'selected')).toBe(false);
  });

  it('computes the steps with unknown cells anew when the network returns (SHADE-11, SHADE-13)', async () => {
    const w = world();
    w.manager.update(inputs({ online: false }));
    await w.finish('selected', CELL_UNKNOWN);
    expect(w.manager.state.shown?.result.unknown).toBe(true);
    w.manager.update(inputs({ online: true }));
    expect(w.live().find((p) => p.lane === 'selected')?.job.at).toBe(at(2));
    // The unknown overlay stays shown until its replacement is ready.
    expect(w.manager.state.shown?.result.unknown).toBe(true);
    await w.finish('selected');
    expect(w.manager.state.shown?.result.unknown).toBe(false);
  });

  it('starts a failed step again only when the day is taken up anew, never in a loop', async () => {
    const w = world();
    w.manager.update(inputs());
    const p = w.live()[0] as Pending;
    w.pending.splice(w.pending.indexOf(p), 1);
    p.resolve(undefined);
    await Promise.resolve();
    await Promise.resolve();
    expect(w.live()).toHaveLength(0);
    expect(w.records.map((r) => r.event)).toEqual(['start', 'abandon']);
    expect(w.manager.state.notice).toBe('computing');
    // The same inputs again: still not started.
    w.manager.update(inputs());
    expect(w.live()).toHaveLength(0);
    // Another day and back: taken up anew.
    w.manager.update(inputs({ cellPt: 2 }));
    w.manager.update(inputs());
    expect(w.live().map((q) => q.job.at)).toEqual([at(2)]);
  });

  it('records the last grid of the selected time and the last day computed to its end (DEBUG-4)', async () => {
    const w = world();
    w.manager.update(inputs());
    w.clock.ms = 100;
    await w.finish('selected');
    expect(w.manager.state.lastGrid).toMatchObject({ computeMs: 7 });
    expect(w.manager.state.lastGrid?.result.at).toBe(at(2));
    expect(w.manager.state.lastDay).toBeUndefined();
    // A camera move stops the day for 1000 ms of real time, which do not count.
    w.manager.update(inputs({ resting: false }));
    w.clock.ms = 1100;
    w.manager.update(inputs());
    for (let i = 0; i < 143; i++) {
      w.clock.ms += 10;
      await w.finish('background');
    }
    const day = w.manager.state.lastDay;
    expect(day?.steps).toBe(144);
    expect(day?.ms).toBe(100 + 1430);
    const night = (w.manager.state.day?.steps ?? []).filter((t) =>
      isOverlayNightStep(sunPosition(t, VIEW.lat, VIEW.lon).upperEdgeDeg),
    ).length;
    expect(day?.night).toBe(night);
    expect(night).toBeGreaterThan(70);
  });
});
