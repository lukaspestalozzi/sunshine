/**
 * The pure parts of My location: the table of LOC-3 (LOC-2, LOC-10, LOC-13, LOC-14), fresh and old
 * positions with time in the background not counting (LOC-12, D10), and the rate of positions
 * (LOC-15).
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { ButtonState, TapFinding } from '../../../src/core/location';
import {
  FRESH_MS,
  LAUNCH_STATE,
  MIN_TAKE_INTERVAL_MS,
  accessFoundWithdrawn,
  ageFrom,
  ageMs,
  freshPositionArrived,
  isFresh,
  msUntilOld,
  pause,
  positionTurnedOld,
  resume,
  takeAt,
  tap,
} from '../../../src/core/location';

const STATES: readonly ButtonState[] = ['idle', 'waiting', 'ready'];

describe('LOC-3 the button', () => {
  it('is idle at launch (LOC-2)', () => {
    expect(LAUNCH_STATE).toBe('idle');
  });

  it('follows the table of LOC-3 for every tap', () => {
    const table: Record<TapFinding, Record<ButtonState, [ButtonState, string]>> = {
      'not-allowed': { idle: ['idle', 'ask'], waiting: ['idle', 'ask'], ready: ['idle', 'ask'] },
      'switched-off': {
        idle: ['idle', 'switched-off-notice'],
        waiting: ['idle', 'switched-off-notice'],
        ready: ['idle', 'switched-off-notice'],
      },
      on: { idle: ['waiting', 'wait'], waiting: ['idle', 'stop-waiting'], ready: ['ready', 'centre'] },
    };
    for (const finding of Object.keys(table) as TapFinding[]) {
      for (const state of STATES) {
        const r = tap(state, finding);
        expect([r.next, r.action], `${finding} from ${state}`).toEqual(table[finding][state]);
        // A tap that finds access not allowed finds it withdrawn: the dot goes (LOC-3, LOC-11).
        expect(r.removeDot).toBe(finding === 'not-allowed');
      }
    }
  });

  it('turns ready with a fresh position, idle when it turns old only from ready, idle when access is found withdrawn', () => {
    for (const s of STATES) {
      expect(freshPositionArrived(s)).toBe('ready');
      expect(accessFoundWithdrawn(s)).toBe('idle');
    }
    expect(positionTurnedOld('ready')).toBe('idle');
    expect(positionTurnedOld('waiting')).toBe('waiting');
    expect(positionTurnedOld('idle')).toBe('idle');
  });

  it('never centres the map unless it was ready, and only a tap with location on centres (LOC-13, LOC-14)', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.constantFrom<TapFinding | 'fresh' | 'old' | 'withdrawn'>(
            'not-allowed',
            'switched-off',
            'on',
            'fresh',
            'old',
            'withdrawn',
          ),
          {
            maxLength: 40,
          },
        ),
        (events) => {
          let s: ButtonState = LAUNCH_STATE;
          for (const e of events) {
            if (e === 'fresh') s = freshPositionArrived(s);
            else if (e === 'old') s = positionTurnedOld(s);
            else if (e === 'withdrawn') s = accessFoundWithdrawn(s);
            else {
              const r = tap(s, e);
              if (r.action === 'centre') expect(s).toBe('ready');
              if (s === 'ready' && e === 'on') expect(r.action).toBe('centre');
              s = r.next;
            }
          }
        },
      ),
    );
  });
});

describe('LOC-12 fresh and old positions', () => {
  it('is fresh at most F after its arrival and old after (F = 30 s, D10)', () => {
    const age = ageFrom(1000, 1000, true);
    expect(FRESH_MS).toBeGreaterThanOrEqual(20_000);
    expect(FRESH_MS).toBeLessThanOrEqual(60_000);
    expect(isFresh(age, 1000 + FRESH_MS)).toBe(true);
    expect(isFresh(age, 1000 + FRESH_MS + 1)).toBe(false);
    expect(msUntilOld(age, 1000)).toBe(FRESH_MS + 1);
  });

  it('counts a position held back by the rate from its arrival', () => {
    const age = ageFrom(2000, 3000, true);
    expect(ageMs(age, 3000)).toBe(1000);
    expect(msUntilOld(age, 3000)).toBe(FRESH_MS + 1 - 1000);
  });

  it('does not age in the background: fresh on return, old at the latest F after it', () => {
    let age = ageFrom(2000, 2000, true);
    age = pause(age, 2000);
    expect(msUntilOld(age, 302_000)).toBeNull();
    expect(isFresh(age, 302_000)).toBe(true);
    age = resume(age, 302_000);
    expect(isFresh(age, 302_000)).toBe(true);
    expect(isFresh(age, 302_000 + FRESH_MS + 1)).toBe(false);
  });

  it('ages by exactly the visible time, whatever the hidden stretches (property)', () => {
    fc.assert(
      fc.property(
        fc.array(fc.tuple(fc.integer({ min: 0, max: 100_000 }), fc.integer({ min: 0, max: 100_000 })), {
          maxLength: 10,
        }),
        (stretches) => {
          let now = 0;
          let age = ageFrom(0, 0, true);
          let visibleMs = 0;
          for (const [shown, hidden] of stretches) {
            now += shown;
            visibleMs += shown;
            age = pause(age, now);
            now += hidden;
            age = resume(age, now);
          }
          expect(ageMs(age, now)).toBe(visibleMs);
          expect(isFresh(age, now)).toBe(visibleMs <= FRESH_MS);
        },
      ),
    );
  });

  it('pausing or resuming twice changes nothing', () => {
    const age = ageFrom(0, 5000, true);
    expect(pause(pause(age, 7000), 9000)).toEqual(pause(age, 7000));
    const hidden = pause(age, 7000);
    expect(resume(resume(hidden, 8000), 9000)).toEqual(resume(hidden, 8000));
  });
});

describe('LOC-15 at most one position per second', () => {
  it('takes the first at once and the next at least 1 s after the last', () => {
    expect(takeAt(null, 5000)).toBe(5000);
    expect(takeAt(5000, 5000)).toBe(5000 + MIN_TAKE_INTERVAL_MS);
    expect(takeAt(5000, 5400)).toBe(6000);
    expect(takeAt(5000, 6000)).toBe(6000);
    expect(takeAt(5000, 9000)).toBe(9000);
  });

  it('never takes two positions less than 1 s apart (property)', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 3000 }), { maxLength: 50 }), (gaps) => {
        let now = 0;
        let last: number | null = null;
        const taken: number[] = [];
        for (const gap of gaps) {
          now += gap;
          const at = takeAt(last, now);
          expect(at).toBeGreaterThanOrEqual(now);
          if (at === now) {
            taken.push(now);
            last = now;
          }
        }
        for (let i = 1; i < taken.length; i++) expect(taken[i]! - taken[i - 1]!).toBeGreaterThanOrEqual(1000);
      }),
    );
  });
});
