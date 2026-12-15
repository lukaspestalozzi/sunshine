// The hook (D5.3): what the harness needs from the page and nothing that changes its behaviour
// (openspec/STEPS.md 4.6). Without a seed nothing is installed.

import type { Instant } from '../core/types.ts';
import { harnessOf } from '../platform/index.ts';
import type { Harness, Platform } from '../platform/types.ts';
import type { AdvanceStop, HarnessSeed, IdleSnapshot, NetLogEntry, SunPosition, TestHook, Works } from './contract.ts';

/** What the app's services give the hook; `composeApp` provides them. */
export interface HookSources {
  camera: TestHook['camera'];
  frames: TestHook['frames'];
  computations: TestHook['computations'];
  positions: TestHook['positions'];
  setHorizons: TestHook['setHorizons'];
  setSun: TestHook['setSun'];
  works: Works;
}

/** 5.4: an advance that passes more due instants than this fails as a runaway timer. */
export const MAX_INSTANTS = 100_000;

/** The centre of the Alps overview (VIEW-9), where the camera reads until the app provides its own. */
const ALPS_OVERVIEW = { lat: 46.8182, lon: 8.2275 };

/** Null in use: nothing is installed. */
export function installHook(platform: Platform): { provide(sources: Partial<HookSources>): void } | null {
  const harness = harnessOf(platform);
  if (platform.seed === null || harness === null) return null;
  const { sim } = harness;
  const sources: Partial<HookSources> = {};
  // What a setter was given before the app provided its own: the app gets it when it does.
  let keptHorizons: HarnessSeed['horizons'] | undefined;
  let keptSun: SunPosition | null | undefined;

  const quiet = (): boolean => platform.busy.count() === 0 && sim.dueCount() === 0 && harness.framesWaiting() === 0;

  const snapshot = (): IdleSnapshot => {
    const next = sim.next();
    return {
      idle: quiet(),
      doing: platform.busy.labels(),
      now: sim.now(),
      nextDue: next ? next.due : null,
      nextDueOrder: next ? next.order : null,
      requestsStarted: harness.netLog.length,
    };
  };

  /** True when the app is quiet; false when it is not within `limitMs` of real time. */
  const waitQuiet = async (limitMs: number): Promise<boolean> => {
    const deadline = harness.realNow() + limitMs;
    for (;;) {
      // A turn lets the microtasks of the work so far run; a second one shows that nothing followed.
      await harness.turn();
      if (quiet()) {
        await harness.turn();
        if (quiet()) return true;
      }
      const left = deadline - harness.realNow();
      if (left <= 0) return false;
      if (!quiet()) await changeOrTimeout(harness, left);
    }
  };

  const hook: TestHook = {
    version: 1,
    async settle(limitMs: number): Promise<IdleSnapshot> {
      await waitQuiet(limitMs);
      return snapshot();
    },
    async advance(to: Instant, serverDue: Instant | null, limitMs?: number): Promise<AdvanceStop> {
      const limit = limitMs ?? Number.POSITIVE_INFINITY;
      const started = harness.netLog.length;
      let instants = 0;
      const stop = (why: AdvanceStop['why']): AdvanceStop => ({ why, snapshot: snapshot(), instants });
      sim.release(null);
      for (;;) {
        if (!(await waitQuiet(limit))) {
          throw new Error(
            `advance: the app is not idle after ${limit} ms of real time at ${new Date(sim.now()).toISOString()}; ` +
              `still doing: ${platform.busy.labels().join(', ') || 'nothing that is named'}`,
          );
        }
        if (harness.netLog.length > started) return stop('requests');
        const now = sim.now();
        if (serverDue !== null && serverDue <= now) return stop('server');
        if (now >= to) return stop('target');
        const next = sim.next();
        const timerAt = next !== null && next.due <= to ? next.due : null;
        const serverAt = serverDue !== null && serverDue <= to ? serverDue : null;
        if (timerAt === null && serverAt === null) {
          sim.moveTo(to, false);
          continue;
        }
        if (instants >= MAX_INSTANTS) return stop('runaway');
        instants++;
        if (serverAt !== null && (timerAt === null || serverAt <= timerAt)) {
          // The timers of this instant wait: the harness puts its answers among them by their order.
          sim.moveTo(serverAt, true);
          return stop('server');
        }
        sim.moveTo(timerAt as Instant, false);
      }
    },
    async fireDue(belowOrder: number | null, limitMs: number): Promise<IdleSnapshot> {
      sim.release(belowOrder);
      await waitQuiet(limitMs);
      return snapshot();
    },
    netLog(from: number): NetLogEntry[] {
      return harness.netLog.slice(Math.max(0, from)).map((entry) => ({ ...entry }));
    },
    async netSettled(order: number, limitMs: number): Promise<IdleSnapshot> {
      const deadline = harness.realNow() + limitMs;
      const ended = (): boolean => harness.netLog.some((entry) => entry.order === order && entry.end !== null);
      while (!ended()) {
        const left = deadline - harness.realNow();
        if (left <= 0) {
          const snap = snapshot();
          return { ...snap, idle: false, doing: [...snap.doing, `request ${order} has not ended`] };
        }
        await changeOrTimeout(harness, left);
      }
      await waitQuiet(Math.max(0, deadline - harness.realNow()));
      return snapshot();
    },
    camera: () => sources.camera?.() ?? { centre: ALPS_OVERVIEW, zoom: 0, bearing: 0, tilt: 0 },
    frames: (fromSeq) => sources.frames?.(fromSeq) ?? [],
    computations: () => sources.computations?.() ?? [],
    positions: () => sources.positions?.() ?? { options: null, taken: [] },
    setHorizons(horizons): void {
      keptHorizons = horizons;
      sources.setHorizons?.(horizons);
    },
    setSun(sun): void {
      keptSun = sun;
      sources.setSun?.(sun);
    },
    works: {
      run: (work, view) =>
        sources.works ? sources.works.run(work, view) : Promise.reject(new Error('the works are not provided')),
    },
  };
  harness.expose(hook);

  return {
    provide(given: Partial<HookSources>): void {
      Object.assign(sources, given);
      if (given.setHorizons && keptHorizons !== undefined) given.setHorizons(keptHorizons);
      if (given.setSun && keptSun !== undefined) given.setSun(keptSun);
    },
  };
}

/** Resolves at the next change of what `quiet` reads, or after `ms` of real time. */
function changeOrTimeout(harness: Harness, ms: number): Promise<void> {
  return new Promise<void>((resolve) => {
    let cancel = (): void => {};
    const off = harness.onChange(() => finish());
    const finish = (): void => {
      off();
      cancel();
      resolve();
    };
    if (Number.isFinite(ms)) cancel = harness.realTimeout(finish, ms);
  });
}
