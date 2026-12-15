// The clock S as the harness drives it (openspec/STEPS.md section 5, D5.4): the scenario's start,
// waiting for idle, and advancing S from due instant to due instant with the servers' answers at
// their places.

import type { Instant } from '../../src/core/types.ts';
import { type WallDateTime, wallInstant } from './params.ts';
import { DEFAULT_START } from './seed.ts';
import type { World } from './world.ts';

/** How long one call of the hook's `settle` may take before the harness looks at the requests again. */
const SETTLE_SLICE_MS = 2000;

export class WorldClock {
  private readonly world: World;
  private wallStart: WallDateTime = DEFAULT_START;
  private start: Instant | null = null;
  private s: Instant = Number.NaN;
  private hasMoved = false;

  constructor(world: World) {
    this.world = world;
  }

  /** Step 1: sets S and so the scenario's start. Only before the first launch and before S has moved. The
   *  time is one of the zone that the app starts in, so it becomes an instant when the start is first needed:
   *  step 2 may still follow. */
  setStart(at: WallDateTime): void {
    if (this.world.load > 0) throw new Error('the current time is set only before the first launch (step 1)');
    if (this.hasMoved) throw new Error('the current time is set only before S has moved (step 1)');
    this.wallStart = at;
    this.start = null;
  }

  /** The scenario's start (5.1): 2025-12-21 12:00:00 in the zone the app starts in, or the time of step 1. */
  startOfScenario(): Instant {
    if (this.start === null) {
      this.start = wallInstant(this.wallStart.date, this.wallStart.time, this.world.device.zone);
      this.s = this.start;
    }
    return this.start;
  }

  /** S now. */
  now(): Instant {
    this.startOfScenario();
    return this.s;
  }

  /** True once a step has advanced S. */
  get moved(): boolean {
    return this.hasMoved;
  }

  /** Step 3 and the settle second: advances S by a duration (5.4). */
  async advance(ms: number): Promise<void> {
    await this.advanceTo(this.now() + ms);
  }

  /**
   * Advances S to an instant (5.4), which must not lie before S. With `until`, the advance also ends, with S
   * at the instant reached, as soon as `until` holds; it is asked at the start and whenever the app has sent
   * a request. Resolves with whether S reached `to`.
   */
  async advanceTo(to: Instant, until?: () => boolean): Promise<boolean> {
    const world = this.world;
    const from = this.now();
    if (to < from) {
      throw new Error(`S is at ${iso(from)}, past ${iso(to)}: the clock only moves forward`);
    }
    this.hasMoved = true;
    if (!world.running) {
      // Nothing of the app can be due: S jumps.
      if (until?.()) return to === from;
      this.s = to;
      return true;
    }
    await this.idle();
    for (;;) {
      if (until?.()) return this.s >= to;
      if (this.s >= to) return true;
      const serverDue = world.servers.earliestDue(this.s, to);
      const stop = await world.hook.advance(to, serverDue, this.left());
      this.s = stop.snapshot.now;
      if (stop.why === 'runaway') {
        throw new Error(
          `the advance passed more than 100 000 due instants between ${iso(from)} and ${iso(this.s)}: a runaway timer (5.4)`,
        );
      }
      if (stop.why === 'server') await this.deliver();
      else await this.idle();
    }
  }

  /**
   * Waits in real time until the app is idle (5.2, D5.4): the page is quiet, and every request that the app
   * has sent has reached the servers and has got the answer that is due at this instant. A request that a rule
   * holds or delays is in progress and does not stand in the way. Fails at the step's real-time limit (5.5),
   * naming what the app was still doing.
   */
  async idle(): Promise<void> {
    const world = this.world;
    if (!world.running) return;
    for (;;) {
      const snap = await world.hook.settle(Math.max(0, Math.min(SETTLE_SLICE_MS, world.timeLeft())));
      this.s = snap.now;
      await world.servers.sync();
      const served = await this.serveDue();
      if (served === 0 && snap.idle) return;
      if (world.timeLeft() <= 0) {
        const requests = world.servers.inProgress().map((r) => r.url);
        throw new Error(
          `the app was not idle within the real-time limit of ${world.stepLimitMs / 1000} s (5.5); it was still doing: ` +
            `${snap.doing.join(', ') || 'nothing that it names'}; requests in progress: ${requests.join(', ') || 'none'}`,
        );
      }
    }
  }

  /** Serves the answers that are due at S, in the order of their requests, each complete before the next. */
  private async serveDue(): Promise<number> {
    const servers = this.world.servers;
    let served = 0;
    for (let next = servers.nextDue(this.s); next !== null; next = servers.nextDue(this.s)) {
      await servers.serve(next, this.left());
      served++;
      // What the answer made the app send, and how the answered request ended for the page.
      await servers.sync();
    }
    return served;
  }

  /** At an instant at which a delayed answer is due (5.4): everything due at it happens in the order in which
   *  it was scheduled. The app's timers of this instant are held; each answer lets those go that were set
   *  before its request was sent. */
  private async deliver(): Promise<void> {
    const { servers, hook } = this.world;
    for (;;) {
      await servers.sync();
      const next = servers.nextDue(this.s);
      if (next === null) break;
      await hook.fireDue(servers.orderOf(next), this.left());
      // A timer that fired may have cancelled the request, or sent others.
      await servers.sync();
      if (servers.nextDue(this.s) !== next) continue;
      await servers.serve(next, this.left());
    }
    await hook.fireDue(null, this.left());
    await this.idle();
  }

  private left(): number {
    const left = this.world.timeLeft();
    if (left <= 0) {
      throw new Error(`the step did not end within the real-time limit of ${this.world.stepLimitMs / 1000} s (5.5)`);
    }
    return Math.min(left, 2 ** 31 - 1);
  }
}

/** An instant as ISO 8601 in UTC, for messages. */
export function iso(t: Instant): string {
  return Number.isFinite(t) ? new Date(t).toISOString() : String(t);
}
