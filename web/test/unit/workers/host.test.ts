/**
 * The worker host and the worker runtime together (architecture section 6): priority, cancellation,
 * the tile RPC, and the work tokens of the idle tracker (STEPS.md 5.2).
 */
import { describe, expect, it } from 'vitest';
import type { DemTileKey, DemTileResult } from '../../../src/core/ports/dem-tile-source';
import type { FromWorker, JobHandler, ToWorker, WorkerEndpoint, WorkerScope } from '../../../src/engine/protocol';
import { serveJobs } from '../../../src/engine/worker-runtime';
import { createWorkerHost } from '../../../src/services/workers/host';
import { simTime } from '../helpers';

/** A worker in the same process: messages cross on a macrotask, as between threads. */
function pair(handlers: Record<string, JobHandler>): WorkerEndpoint {
  const endpoint: WorkerEndpoint = {
    onmessage: null,
    onerror: null,
    postMessage: (message: ToWorker) =>
      setImmediate(() => scope.onmessage?.({ data: message } as MessageEvent<ToWorker>)),
    terminate: () => undefined,
  };
  const scope: WorkerScope = {
    onmessage: null,
    postMessage: (message: FromWorker) =>
      setImmediate(() => endpoint.onmessage?.({ data: message } as MessageEvent<FromWorker>)),
  };
  serveJobs(scope, handlers);
  return endpoint;
}

const key = (x: number): DemTileKey => ({ z: 14, x, y: 1 });

describe('the worker host', () => {
  it('runs jobs one at a time, by priority, then in the order asked', async () => {
    const { work, idle } = simTime();
    const order: string[] = [];
    const worker = pair({
      log: async (args) => {
        order.push(String(args));
        await Promise.resolve();
        return { value: args };
      },
    });
    const host = createWorkerHost('F', worker, work, () => Promise.resolve({ status: 404 }));
    const a = host.run<string>('log', 'a');
    const b = host.run<string>('log', 'b', { priority: 0 });
    const c = host.run<string>('log', 'c', { priority: 5 });
    const d = host.run<string>('log', 'd', { priority: 5 });
    expect(await a.outcome).toEqual({ status: 'done', value: 'a' });
    await Promise.all([b.outcome, c.outcome, d.outcome]);
    await idle();
    expect(order).toEqual(['a', 'c', 'd', 'b']);
    expect(host.pending()).toBe(0);
  });

  it('holds a token while a job computes and none while it waits for tiles', async () => {
    const { work, clock, idle, advance } = simTime();
    let tilesAsked = 0;
    const worker = pair({
      horizon: async (_args, ctx) => {
        const tiles = await ctx.tiles([key(1), key(2)]);
        await ctx.yield();
        return { value: tiles.map((t) => t.status) };
      },
    });
    // The tiles arrive 3 s of S after they are asked for.
    const source = (k: DemTileKey) => {
      tilesAsked++;
      return new Promise<DemTileResult>((resolve) =>
        clock.setTimeout(() => resolve(k.x === 1 ? { status: 404 } : { status: 'error', message: 'x' }), 3000),
      );
    };
    const host = createWorkerHost('F', worker, work, source);
    const job = host.run<unknown[]>('horizon', null, { purpose: 'horizon' });
    expect(work.labels()).toEqual(['worker F: horizon']);
    await idle();
    // Waiting for the network on S is no work: the app is idle with the job out.
    expect(tilesAsked).toBe(2);
    expect(work.count()).toBe(0);
    await advance(3000);
    expect(await job.outcome).toEqual({ status: 'done', value: [404, 'error'] });
    expect(work.count()).toBe(0);
  });

  it('holds no token for a job queued behind one that waits for tiles, and one once it starts', async () => {
    const { work, clock, idle, advance } = simTime();
    const worker = pair({
      horizon: async (_args, ctx) => {
        await ctx.tiles([key(1)]);
        return { value: 'horizon' };
      },
      step: async (_args, ctx) => {
        await ctx.yield();
        return { value: 'step' };
      },
    });
    const source = () =>
      new Promise<DemTileResult>((resolve) => clock.setTimeout(() => resolve({ status: 404 }), 3000));
    const host = createWorkerHost('F', worker, work, source);
    const first = host.run<string>('horizon', null);
    const queued = host.run<string>('step', null);
    // Started in the same task as the first ended: work from then on.
    let atFirstEnd: string[] = [];
    void first.outcome.then(() => (atFirstEnd = work.labels()));
    // The running job waits for the network; the queued one waits for it: the app is idle.
    await idle();
    expect(work.count()).toBe(0);
    await advance(3000);
    expect(await first.outcome).toEqual({ status: 'done', value: 'horizon' });
    expect(await queued.outcome).toEqual({ status: 'done', value: 'step' });
    expect(atFirstEnd).toEqual(['worker F: step']);
    expect(work.count()).toBe(0);
  });

  it('runs a job alongside in the pauses of the running one, with its own token, and cancels it alone', async () => {
    const { work, idle } = simTime();
    const order: string[] = [];
    const worker = pair({
      long: async (_args, ctx) => {
        for (let i = 0; i < 2000; i++) {
          order.push('long');
          await ctx.yield();
        }
        return { value: 'long' };
      },
      picture: async (args, ctx) => {
        await ctx.yield();
        order.push(String(args));
        return { value: args };
      },
    });
    const host = createWorkerHost('B', worker, work, () => Promise.resolve({ status: 404 }));
    const long = host.run<string>('long', null);
    const queued = host.run<string>('long', null);
    while (order.length < 10) await new Promise((r) => setImmediate(r));
    const picture = host.run<string>('picture', 'picture', { alongside: true, priority: -1 });
    const stale = host.run<string>('picture', 'stale', { alongside: true });
    expect(work.labels()).toEqual(['worker B: long', 'worker B: picture', 'worker B: picture']);
    expect(host.pending()).toBe(4);
    stale.cancel();
    expect(await picture.outcome).toEqual({ status: 'done', value: 'picture' });
    expect(await stale.outcome).toEqual({ status: 'cancelled' });
    // It ended while the first long job still ran; the queued one still waits for that.
    expect(order.filter((x) => x === 'long').length).toBeLessThan(2000);
    expect(order).not.toContain('stale');
    expect(work.labels()).toEqual(['worker B: long']);
    expect(await long.outcome).toEqual({ status: 'done', value: 'long' });
    expect(await queued.outcome).toEqual({ status: 'done', value: 'long' });
    await idle();
    expect(work.count()).toBe(0);
    expect(host.pending()).toBe(0);
  });

  it('drops a queued job at once and stops a running one at the worker acknowledgement', async () => {
    const { work, idle } = simTime();
    const steps: string[] = [];
    const worker = pair({
      long: async (_args, ctx) => {
        for (let i = 0; i < 1000; i++) {
          steps.push(`step ${i}`);
          await ctx.yield();
        }
        return { value: 'finished' };
      },
    });
    const host = createWorkerHost('B', worker, work, () => Promise.resolve({ status: 404 }));
    const running = host.run('long', null);
    const queued = host.run('long', null);
    queued.cancel();
    expect(await queued.outcome).toEqual({ status: 'cancelled' });
    await new Promise((r) => setTimeout(r, 5));
    running.cancel();
    // Until the worker acknowledges, the job is still work.
    expect(work.labels()).toEqual(['worker B: long']);
    expect(await running.outcome).toEqual({ status: 'cancelled' });
    await idle();
    expect(steps.length).toBeLessThan(1000);
    expect(work.count()).toBe(0);
  });

  it('cancels through the signal, also a job that waits for tiles, and aborts its tile requests', async () => {
    const { work, idle } = simTime();
    let aborted = false;
    const worker = pair({
      wait: async (_args, ctx) => {
        await ctx.tiles([key(3)]);
        return { value: 'never' };
      },
    });
    const host = createWorkerHost('F', worker, work, (_k, _purpose, signal) => {
      return new Promise<DemTileResult>((_resolve, reject) =>
        signal.addEventListener('abort', () => {
          aborted = true;
          reject(signal.reason as Error);
        }),
      );
    });
    const controller = new AbortController();
    const job = host.run('wait', null, { signal: controller.signal });
    await idle();
    expect(work.count()).toBe(0);
    controller.abort();
    expect(await job.outcome).toEqual({ status: 'cancelled' });
    expect(aborted).toBe(true);
    await idle();
  });

  it('ignores a cancel of a job that has ended: it holds no token again', async () => {
    // Review of pull request #39: the cancel took a token that nothing released.
    const { work, idle } = simTime();
    const worker = pair({
      log: async (args, ctx) => {
        await ctx.yield();
        return { value: args };
      },
    });
    const host = createWorkerHost('B', worker, work, () => Promise.resolve({ status: 404 }));
    const controller = new AbortController();
    const ended = host.run<string>('log', 'ended', { signal: controller.signal });
    expect(await ended.outcome).toEqual({ status: 'done', value: 'ended' });
    ended.cancel();
    controller.abort();
    expect(work.count()).toBe(0);
    await idle();
    expect(host.pending()).toBe(0);
  });

  it('a queued job cancelled twice drops itself alone', async () => {
    // Review of pull request #39: the second cancel removed the last queued job, never to end.
    const { work, idle } = simTime();
    const worker = pair({
      log: async (args, ctx) => {
        await ctx.yield();
        return { value: args };
      },
    });
    const host = createWorkerHost('B', worker, work, () => Promise.resolve({ status: 404 }));
    const running = host.run<string>('log', 'running');
    const controller = new AbortController();
    const dropped = host.run<string>('log', 'dropped', { signal: controller.signal });
    const last = host.run<string>('log', 'last');
    dropped.cancel();
    controller.abort();
    expect(await dropped.outcome).toEqual({ status: 'cancelled' });
    expect(host.pending()).toBe(2);
    expect(await running.outcome).toEqual({ status: 'done', value: 'running' });
    expect(await last.outcome).toEqual({ status: 'done', value: 'last' });
    await idle();
    expect(work.count()).toBe(0);
  });

  it('a worker error fails the jobs alongside too, with or without a running job', async () => {
    // Review of pull request #39: only the running job ended; the jobs alongside kept their tokens.
    const { work } = simTime();
    const worker = pair({ hang: () => new Promise(() => undefined) });
    const host = createWorkerHost('B', worker, work, () => Promise.resolve({ status: 404 }));
    const settled = (handle: { outcome: Promise<unknown> }) => {
      const seen: { outcome: unknown } = { outcome: null };
      void handle.outcome.then((o) => (seen.outcome = o));
      return seen;
    };
    const error = { message: 'worker broke' } as ErrorEvent;
    const failed = { status: 'failed', message: 'worker broke' };

    const alone = settled(host.run('hang', null, { alongside: true }));
    worker.onerror?.(error);
    await new Promise((r) => setImmediate(r));
    expect(alone.outcome).toEqual(failed);
    expect(work.count()).toBe(0);

    const running = settled(host.run('hang', null));
    const beside = settled(host.run('hang', null, { alongside: true }));
    worker.onerror?.(error);
    await new Promise((r) => setImmediate(r));
    expect(running.outcome).toEqual(failed);
    expect(beside.outcome).toEqual(failed);
    expect(work.count()).toBe(0);
    expect(host.pending()).toBe(0);
  });

  it('reports a job that fails', async () => {
    const { work } = simTime();
    const worker = pair({
      broken: () => Promise.reject(new Error('no terrain')),
    });
    const host = createWorkerHost('F', worker, work, () => Promise.resolve({ status: 404 }));
    expect(await host.run('broken', null).outcome).toEqual({ status: 'failed', message: 'no terrain' });
    expect(await host.run('missing', null).outcome).toEqual({ status: 'failed', message: 'no job of kind missing' });
    expect(work.count()).toBe(0);
  });
});
