import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAPTERHORN_LIMITS, RequestLimiter } from './limiter';

beforeEach(() => vi.useFakeTimers({ now: 0 }));
afterEach(() => vi.useRealTimers());

function gate() {
  let open!: () => void;
  const p = new Promise<void>((r) => (open = r));
  return { p, open };
}

describe('request limiter (NET-5, WEB-22, NET-11)', () => {
  it('keeps at most 5 requests in progress', async () => {
    const l = new RequestLimiter(MAPTERHORN_LIMITS);
    const gates = Array.from({ length: 8 }, gate);
    let started = 0;
    const all = gates.map((g) => l.run(async () => { started++; await g.p; }));
    await vi.advanceTimersByTimeAsync(0);
    expect(started).toBe(5);
    expect(l.active).toBe(5);
    gates[0].open();
    await vi.advanceTimersByTimeAsync(0);
    expect(started).toBe(6);
    gates.forEach((g) => g.open());
    await Promise.all(all);
    expect(started).toBe(8);
  });

  it('starts at most 150 in any 10 s, then waits; slowed after 2 s held back', async () => {
    const slowed: boolean[] = [];
    const l = new RequestLimiter({ ...MAPTERHORN_LIMITS, onSlowedChange: (s) => slowed.push(s) });
    const starts: number[] = [];
    const all: Promise<void>[] = [];
    for (let i = 0; i < 160; i++) all.push(l.run(async () => void starts.push(Date.now())));
    await vi.advanceTimersByTimeAsync(5_000);
    expect(starts.length).toBe(150);
    expect(slowed).toEqual([true]);
    await vi.advanceTimersByTimeAsync(4_999);
    expect(starts.length).toBe(150);
    await vi.advanceTimersByTimeAsync(1);
    await Promise.all(all);
    expect(starts.length).toBe(160);
    expect(Math.min(...starts.slice(150))).toBe(10_000);
    expect(slowed).toEqual([true, false]);
  });

  it('is held only while a window holds requests back, not while they wait for a slot', async () => {
    let held = 0;
    const l = new RequestLimiter({ maxInFlight: 1, windows: [{ ms: 1_000, max: 2 }] });
    l.onHeld = () => held++;
    const g = gate();
    const a = l.run(() => g.p);
    const b = l.run(async () => {});
    await vi.advanceTimersByTimeAsync(0);
    expect(l.waiting).toBe(1);
    expect(l.held).toBe(false);
    expect(held).toBe(0);
    const c = l.run(async () => {});
    g.open();
    await vi.advanceTimersByTimeAsync(0);
    expect(l.held).toBe(true);
    expect(held).toBeGreaterThan(0);
    await vi.advanceTimersByTimeAsync(1_000);
    await Promise.all([a, b, c]);
    expect(l.held).toBe(false);
  });

  it('does not count as slowed when held back for 2 s or less', async () => {
    const slowed: boolean[] = [];
    const l = new RequestLimiter({ maxInFlight: 5, windows: [{ ms: 2_000, max: 1 }], onSlowedChange: (s) => slowed.push(s) });
    const a = l.run(async () => {});
    const b = l.run(async () => {});
    await vi.advanceTimersByTimeAsync(3_000);
    await Promise.all([a, b]);
    expect(slowed).toEqual([]);
  });

  it('starts at most 2000 in any 60 min', async () => {
    const l = new RequestLimiter(MAPTERHORN_LIMITS);
    let n = 0;
    for (let i = 0; i < 2001; i++) void l.run(async () => void n++);
    await vi.advanceTimersByTimeAsync(3_599_000);
    expect(n).toBe(2000);
    await vi.advanceTimersByTimeAsync(140_000);
    expect(n).toBe(2001);
  });

  it('drops a waiting request whose signal aborts, unsent', async () => {
    const l = new RequestLimiter({ maxInFlight: 1, windows: [] });
    const g = gate();
    void l.run(() => g.p);
    const ctrl = new AbortController();
    let ran = false;
    const p = l.run(async () => void (ran = true), ctrl.signal);
    ctrl.abort();
    await expect(p).rejects.toMatchObject({ name: 'AbortError' });
    g.open();
    await vi.advanceTimersByTimeAsync(0);
    expect(ran).toBe(false);
  });

  it('sends nothing while paused (NET-11)', async () => {
    const l = new RequestLimiter(MAPTERHORN_LIMITS);
    l.pauseUntil(5_000);
    let at = -1;
    const p = l.run(async () => void (at = Date.now()));
    await vi.advanceTimersByTimeAsync(4_999);
    expect(at).toBe(-1);
    await vi.advanceTimersByTimeAsync(1);
    await p;
    expect(at).toBe(5_000);
  });
});
