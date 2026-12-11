/**
 * The settings effects of this feature: the coordinate format of SET-6 (MAP-10), the choice
 * entries' test ids (UI-49) and `Keep screen on` (SET-7).
 */
import { computed, signal } from '@preact/signals';
import { describe, expect, it } from 'vitest';
import { coordinateHalves, wrapLongitude } from '../../../src/app/coordinates';
import { keepScreenOn } from '../../../src/app/keep-screen-on';
import {
  COORDINATE_FORMATS,
  REUSE_SEARCHES_OPTIONS,
  SHADE_RESOLUTIONS,
  START_AT_OPTIONS,
} from '../../../src/core/settings/schema';
import type { WakeLockHandle, WakeLockPort } from '../../../src/ports/device';
import { CHOICES, kebabCase, optionTestId } from '../../../src/ui/settings/choices';
import { WorkTracker } from '../../world/idle';

describe('the coordinates in the chosen format (SET-6, MAP-10)', () => {
  it('writes the three formats in two halves split after the comma', () => {
    expect(coordinateHalves(46.6863, 7.8632, 'Decimal')).toEqual(['46.6863° N,', '7.8632° E']);
    expect(coordinateHalves(46.6863, 7.8632, 'Degrees, minutes, seconds')).toEqual(['46°41′10.7″ N,', '7°51′47.5″ E']);
    const [e, n] = coordinateHalves(46.686295, 7.863194, 'Swiss grid LV95');
    expect(`${e} ${n}`).toMatch(/^2'632'47\d, 1'170'65\d$/);
  });

  it('falls back to decimal outside LV95 and wraps the longitude', () => {
    expect(coordinateHalves(59.8787, 8.5942, 'Swiss grid LV95')).toEqual(['59.8787° N,', '8.5942° E']);
    expect(coordinateHalves(46.6863, 7.8632 + 720, 'Decimal')).toEqual(['46.6863° N,', '7.8632° E']);
    expect(coordinateHalves(-32.68, -70.62 - 360, 'Decimal')).toEqual(['32.6800° S,', '70.6200° W']);
    expect(wrapLongitude(180)).toBe(-180);
    expect(wrapLongitude(-180)).toBe(-180);
    expect(wrapLongitude(190)).toBeCloseTo(-170, 9);
  });
});

describe('the choice entries (SET-3, UI-49)', () => {
  it('list every option in the order of the table under SET-5', () => {
    expect(CHOICES.coordinates.options).toEqual(COORDINATE_FORMATS);
    expect(CHOICES.startAt.options).toEqual(START_AT_OPTIONS);
    expect(CHOICES.shadeResolution.options).toEqual(SHADE_RESOLUTIONS);
    expect(CHOICES.reuseSearches.options).toEqual(REUSE_SEARCHES_OPTIONS);
  });

  it('give each option its test id in kebab case', () => {
    expect(optionTestId('Degrees, minutes, seconds')).toBe('choice-option-degrees-minutes-seconds');
    expect(optionTestId('512 MiB')).toBe('choice-option-512-mib');
    expect(optionTestId('30 days')).toBe('choice-option-30-days');
    expect(optionTestId('Swiss grid LV95')).toBe('choice-option-swiss-grid-lv95');
    expect(kebabCase('  Last view ')).toBe('last-view');
  });
});

/** A browser's wake lock: one at a time, released by the browser when the page hides. */
class FakeWakeLock implements WakeLockPort {
  held: { released: boolean; listeners: (() => void)[] } | null = null;
  requests = 0;
  constructor(private readonly isAvailable = true) {}
  available(): boolean {
    return this.isAvailable;
  }
  request(): Promise<WakeLockHandle | null> {
    this.requests++;
    if (!this.isAvailable) return Promise.resolve(null);
    const lock = { released: false, listeners: [] as (() => void)[] };
    this.held = lock;
    const handle: WakeLockHandle = {
      get released() {
        return lock.released;
      },
      release: () => {
        this.browserRelease(lock);
        return Promise.resolve();
      },
      onRelease: (fn) => void lock.listeners.push(fn),
    };
    return Promise.resolve(handle);
  }
  browserRelease(lock = this.held): void {
    if (lock === null || lock.released) return;
    lock.released = true;
    if (this.held === lock) this.held = null;
    for (const fn of lock.listeners) fn();
  }
}

const flush = () => new Promise((resolve) => setImmediate(resolve));

describe('Keep screen on (SET-7)', () => {
  it('holds the lock while the switch is on, the map is in front and the page is visible', async () => {
    const lock = new FakeWakeLock();
    const on = signal(false);
    const mapInFront = signal(true);
    const visible = signal(true);
    keepScreenOn({
      wakeLock: lock,
      work: new WorkTracker(),
      wanted: computed(() => on.value && mapInFront.value && visible.value),
    });
    await flush();
    expect(lock.held).toBeNull();
    on.value = true;
    await flush();
    expect(lock.held).not.toBeNull();
    mapInFront.value = false;
    await flush();
    expect(lock.held).toBeNull();
    mapInFront.value = true;
    await flush();
    expect(lock.held).not.toBeNull();
    // The browser releases it when the page hides, and it is asked again when visible.
    visible.value = false;
    lock.browserRelease();
    await flush();
    expect(lock.held).toBeNull();
    visible.value = true;
    await flush();
    expect(lock.held).not.toBeNull();
    on.value = false;
    await flush();
    expect(lock.held).toBeNull();
  });

  it('asks for nothing where the browser cannot keep the screen on', async () => {
    const lock = new FakeWakeLock(false);
    keepScreenOn({ wakeLock: lock, work: new WorkTracker(), wanted: signal(true) });
    await flush();
    expect(lock.requests).toBe(0);
  });
});
