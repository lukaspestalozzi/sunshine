// The platform of the browser (D5.1). `createPlatform` is called once, by the page's entry.
//
// With the harness's seed the clock is S and the hook's controls exist; without it the clock is
// the system clock. Nothing else differs between a test and use (D5.2).

import type { HarnessSeed, NetLogEntry } from '../testhook/contract.ts';
import { createBusy } from './busy.ts';
import { SimClock } from './clock-sim.ts';
import { createSystemClock } from './clock-system.ts';
import { createDatabase } from './db.ts';
import { createEnv } from './env.ts';
import { createFrames } from './frames.ts';
import { attachHarness } from './harness.ts';
import { createKeyValue } from './kv.ts';
import { createNet } from './net.ts';
import type { Clock, Platform } from './types.ts';
import { createWorkers } from './workers.ts';

export { harnessOf } from './harness.ts';

export interface PlatformOptions {
  /** Starts one compute worker. The page's entry gives it, because the bundler finds a worker's entry only
   *  in the expression `new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })`. */
  spawnWorker?(): Worker;
}

/** Reads `window.__sunshineHarness` once. */
export function createPlatform(options: PlatformOptions = {}): Platform {
  const seed = readSeed(window.__sunshineHarness);
  const busy = createBusy();
  let order = 0;
  const nextOrder = (): number => order++;

  const listeners = new Set<() => void>();
  const changed = (): void => {
    for (const fn of [...listeners]) fn();
  };
  busy.onChange(changed);

  const tasks = seed ? createTasks() : null;
  const sim =
    seed && tasks
      ? new SimClock({
          start: seed.start,
          nextOrder,
          busy,
          macrotask: tasks.run,
          realNow: () => performance.now(),
          onChange: changed,
        })
      : null;
  const clock: Clock =
    sim ??
    createSystemClock({
      dateNow: () => Date.now(),
      setTimeout: (fn, ms) => window.setTimeout(fn, ms),
      clearTimeout: (id) => window.clearTimeout(id),
      requestAnimationFrame: (fn) => window.requestAnimationFrame(fn),
      cancelAnimationFrame: (id) => window.cancelAnimationFrame(id),
      perfNow: () => performance.now(),
    });

  const frames = createFrames(
    busy,
    {
      requestAnimationFrame: (fn) => window.requestAnimationFrame(fn),
      cancelAnimationFrame: (id) => window.cancelAnimationFrame(id),
      setTimeout: (fn, ms) => window.setTimeout(fn, ms),
      clearTimeout: (id) => window.clearTimeout(id),
    },
    changed,
  );
  const netLog: NetLogEntry[] | null = seed ? [] : null;
  const net = createNet({
    host: { fetch: (url, init) => window.fetch(url, init) },
    now: () => clock.now(),
    nextOrder,
    log: netLog,
    onChange: changed,
  });

  const platform: Platform = {
    clock,
    busy,
    frames,
    net,
    workers: createWorkers(navigator.hardwareConcurrency, options.spawnWorker),
    kv: createKeyValue(() => window.localStorage),
    db: createDatabase(busy, {
      indexedDB: () => window.indexedDB,
      prefixRange: (prefix) => IDBKeyRange.bound(prefix, `${prefix}￿`),
    }),
    env: createEnv(busy, {
      navigator,
      document,
      history,
      matchMedia: (query) => window.matchMedia(query),
      addEventListener: (type, listener) => window.addEventListener(type, listener),
      setTimeout: (fn, ms) => window.setTimeout(fn, ms),
      clearTimeout: (id) => window.clearTimeout(id),
      createImageBitmap: (image) => window.createImageBitmap(image),
      fetch: (url) => window.fetch(url),
    }),
    seed,
    nextOrder,
  };

  if (sim && tasks && netLog) {
    attachHarness(platform, {
      sim,
      netLog,
      framesWaiting: () => frames.waiting(),
      onChange(fn: () => void): () => void {
        listeners.add(fn);
        return () => {
          listeners.delete(fn);
        };
      },
      turn: () => new Promise<void>((resolve) => tasks.run(resolve)),
      realNow: () => performance.now(),
      realTimeout(fn: () => void, ms: number): () => void {
        const id = window.setTimeout(fn, ms);
        return () => window.clearTimeout(id);
      },
      expose(hook): void {
        window.__sunshine = hook;
      },
    });
  }
  return platform;
}

/** The seed as the harness wrote it; anything else reads as no seed. */
export function readSeed(value: unknown): HarnessSeed | null {
  if (typeof value !== 'object' || value === null) return null;
  const seed = value as Partial<HarnessSeed>;
  if (seed.version !== 1 || typeof seed.start !== 'number' || !Number.isFinite(seed.start)) return null;
  if (seed.mode !== 'app' && seed.mode !== 'works') return null;
  return {
    version: 1,
    start: seed.start,
    mode: seed.mode,
    horizons: Array.isArray(seed.horizons) ? seed.horizons : [],
    sun: seed.sun ?? null,
    recordOverlayColours: seed.recordOverlayColours === true,
  };
}

/** Tasks of real time without the 4 ms that nested browser timers wait. */
function createTasks(): { run(fn: () => void): void } {
  const channel = new MessageChannel();
  const queue: (() => void)[] = [];
  channel.port1.onmessage = () => {
    queue.shift()?.();
  };
  // Outside a browser an open port would keep the process alive.
  (channel.port1 as { unref?(): void }).unref?.();
  return {
    run(fn: () => void): void {
      queue.push(fn);
      channel.port2.postMessage(null);
    },
  };
}
