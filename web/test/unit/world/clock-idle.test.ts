/** The simulated clock S and the idle tracker (STEPS.md 5.1, 5.2, 5.4, 5.5). */
import { describe, expect, it } from 'vitest';
import { MAX_DUE_INSTANTS } from '../../world/idle';
import { START, simTime } from '../helpers';

describe('SimClock', () => {
  it('stands still: real time never moves S', async () => {
    const { clock } = simTime();
    await new Promise((r) => setTimeout(r, 20));
    expect(clock.now()).toBe(START);
  });

  it('runs a zero-delay timer at once, without moving S', async () => {
    const { clock, idle } = simTime();
    let ran = 0;
    clock.setTimeout(() => ran++, 0);
    clock.setTimeout(() => ran++, -5);
    await idle();
    expect(ran).toBe(2);
    expect(clock.now()).toBe(START);
  });

  it('runs due timers in the order of their due instant, then of their setting', async () => {
    const { clock, advance } = simTime();
    const order: string[] = [];
    clock.setTimeout(() => order.push('b@200'), 200);
    clock.setTimeout(() => order.push('a@100'), 100);
    clock.setTimeout(() => order.push('c@200'), 200);
    clock.setTimeout(() => order.push('d@0'), 0);
    await advance(1000);
    expect(order).toEqual(['d@0', 'a@100', 'b@200', 'c@200']);
  });

  it('does not run a cleared timer', async () => {
    const { clock, advance } = simTime();
    let ran = false;
    const handle = clock.setTimeout(() => (ran = true), 50);
    clock.clearTimeout(handle);
    await advance(100);
    expect(ran).toBe(false);
  });

  it('cannot move S back', () => {
    const { clock } = simTime();
    expect(() => clock.setNow(START - 1)).toThrow();
  });
});

describe('advancing S (STEPS.md 5.4)', () => {
  it('stops at every due instant with the app idle there, and ends exactly at t + d', async () => {
    const { clock, advance } = simTime();
    const seen: number[] = [];
    clock.setTimeout(() => {
      seen.push(clock.now() - START);
      // Work triggered at a due instant happens before S moves on.
      clock.setTimeout(() => seen.push(clock.now() - START), 0);
      clock.setTimeout(() => seen.push(clock.now() - START), 30);
    }, 100);
    await advance(1000);
    expect(seen).toEqual([100, 100, 130]);
    expect(clock.now()).toBe(START + 1000);
  });

  it('runs a timer due exactly at the end of the advance, but none after it', async () => {
    const { clock, advance } = simTime();
    const seen: number[] = [];
    clock.setTimeout(() => seen.push(1000), 1000);
    clock.setTimeout(() => seen.push(1001), 1001);
    await advance(1000);
    expect(seen).toEqual([1000]);
  });

  it('waits for real-time work at each due instant', async () => {
    const { clock, work, advance } = simTime();
    const seen: string[] = [];
    clock.setTimeout(() => {
      const end = work.begin('decoding');
      setTimeout(() => {
        seen.push(`decoded at ${clock.now() - START}`);
        end();
      }, 30);
    }, 100);
    clock.setTimeout(() => seen.push(`timer at ${clock.now() - START}`), 200);
    await advance(300);
    expect(seen).toEqual(['decoded at 100', 'timer at 200']);
  });

  it('fails on a runaway timer', async () => {
    const { clock, time } = simTime();
    const tick = () => clock.setTimeout(tick, 1);
    tick();
    await expect(time.advance(MAX_DUE_INSTANTS + 10, 60_000)).rejects.toThrow(/^runaway/);
  });

  it('advances to the next due instant, or reports none', async () => {
    const { clock, time } = simTime();
    clock.setTimeout(() => undefined, 700);
    expect(await time.advanceToNextDue(START + 500, 1000)).toBeNull();
    expect(clock.now()).toBe(START);
    expect(await time.advanceToNextDue(START + 1000, 1000)).toBe(START + 700);
    expect(clock.now()).toBe(START + 700);
  });

  it('refuses to advance to an instant in the past', async () => {
    const { time } = simTime();
    await expect(time.advanceTo(START - 1, 1000)).rejects.toThrow();
  });
});

describe('idle (STEPS.md 5.2, 5.5)', () => {
  it('waits for every work token and names the work at the real-time limit', async () => {
    const { work, time } = simTime();
    const end = work.begin('worker F: horizon');
    await expect(time.idle(50)).rejects.toThrow('busy: worker F: horizon');
    end();
    await time.idle(1000);
    expect(time.busy()).toEqual([]);
  });

  it('holds a token while a tracked promise is pending', async () => {
    const { work, time } = simTime();
    let resolve!: () => void;
    const pending = work.track('storage: load', new Promise<void>((r) => (resolve = r)));
    expect(time.busy()).toEqual(['storage: load']);
    resolve();
    await pending;
    await time.idle(1000);
    expect(time.busy()).toEqual([]);
  });

  it('is idle while the app waits for a later instant of S', async () => {
    const { clock, time } = simTime();
    clock.setTimeout(() => undefined, 5000);
    await time.idle(1000);
    expect(time.busy()).toEqual([]);
  });

  it('sees work that a settling promise starts', async () => {
    const { work, time } = simTime();
    const log: string[] = [];
    void Promise.resolve().then(() => {
      const end = work.begin('late work');
      setTimeout(() => {
        log.push('done');
        end();
      }, 20);
    });
    await time.idle(1000);
    expect(log).toEqual(['done']);
  });
});
