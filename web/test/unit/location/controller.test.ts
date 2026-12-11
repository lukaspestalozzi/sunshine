/**
 * The location controller (3.9, WEB-13) against the e2e world's simulated browser geolocation, on
 * the simulated clock S: access read and asked for, the answers of the browser's prompt, location
 * switched off, the request for positions only while the map is visible, the rate of positions,
 * fresh and old positions, the browser's last known position, centring, and the notices.
 */
import { signal } from '@preact/signals';
import { describe, expect, it } from 'vitest';
import type { CameraView } from '../../../src/app/camera';
import {
  ACCESS_OFF_TEXT,
  LAST_KNOWN_OPTIONS,
  NOTICE_MS,
  OFF_PROBE_MS,
  SWITCHED_OFF_TEXT,
  createLocation,
} from '../../../src/app/location';
import type { Access } from '../../../src/e2e/test-api';
import { FRESH_MS } from '../../../src/core/location';
import type { GeoOptions, GeoPosition } from '../../../src/ports/geolocation';
import { SimGeolocation } from '../../world/sim-geolocation';
import { START, simTime } from '../helpers';

const INTERLAKEN: CameraView = { lat: 46.6863, lon: 7.8632, zoom: 12 };
const P1 = { lat: 46.69, lon: 7.87 };
const P2 = { lat: 46.683, lon: 7.858 };

interface Options {
  access?: Access;
  switchedOn?: boolean;
  lastKnown?: { at: { lat: number; lon: number }; accuracyM: number; receivedAt: number } | null;
}

/** The simulated browser, recording every request the app makes. */
class RecordingGeolocation extends SimGeolocation {
  readonly singles: GeoOptions[] = [];
  readonly watchesStarted: GeoOptions[] = [];
  private latestWatch: ((p: GeoPosition) => void) | null = null;
  override getCurrentPosition(...args: Parameters<SimGeolocation['getCurrentPosition']>): void {
    this.singles.push(args[0]);
    super.getCurrentPosition(...args);
  }
  override watchPosition(...args: Parameters<SimGeolocation['watchPosition']>): number {
    this.watchesStarted.push(args[0]);
    this.latestWatch = args[1];
    return super.watchPosition(...args);
  }
  /** A position the latest watch receives in this very task, before any timer due now runs: a
   *  browser runs its geolocation and timer tasks in either order. */
  deliverNow(at: { lat: number; lon: number }, timestamp: number, accuracyM = 10): void {
    this.latestWatch?.({ ...at, accuracyM, timestamp });
  }
}

async function setup(options: Options = {}) {
  const t = simTime();
  const geo = new RecordingGeolocation(t.clock, {
    switchedOn: options.switchedOn ?? true,
    access: options.access ?? 'not-decided',
    lastKnown: options.lastKnown ?? null,
    headingDeg: null,
  });
  const pageVisible = signal(true);
  const mapOnTop = signal(true);
  const camera = signal<CameraView>(INTERLAKEN);
  const taken: { lat: number; lon: number; at: number }[] = [];
  const firstFixes: { lat: number; lon: number }[] = [];
  const jumps: CameraView[] = [];
  const location = createLocation({
    geolocation: geo,
    clock: t.clock,
    work: t.work,
    probe: { positionTaken: (p) => taken.push({ ...p, at: t.clock.now() }) },
    pageVisible,
    mapOnTop,
    camera,
    jumpTo: (view) => {
      jumps.push(view);
      camera.value = view;
    },
    moveToFirstFix: (at) => {
      firstFixes.push(at);
      return false;
    },
  });
  await t.idle();
  const tap = async () => {
    void location.tap();
    await t.idle();
    await t.advance(1000); // σ (STEPS.md 5.3)
  };
  const report = async (at: { lat: number; lon: number }, accuracyM = 10) => {
    geo.reportPosition(at, accuracyM);
    await t.idle();
  };
  const step = async (fn: () => void) => {
    fn();
    await t.idle();
  };
  return { ...t, geo, location, pageVisible, mapOnTop, camera, taken, firstFixes, jumps, tap, report, step };
}

describe('access at launch (WEB-13, LOC-4)', () => {
  it('starts the updates without a tap where access was granted before, at the highest accuracy', async () => {
    const s = await setup({ access: 'granted' });
    expect(s.geo.receivingPositions()).toBe(true);
    expect(s.geo.positionRequest()).toEqual({ enableHighAccuracy: true, maximumAge: 0 });
    expect(s.geo.promptOpen()).toBe(false);
    await s.report(P1);
    expect(s.location.fix.value).toMatchObject({ ...P1, fresh: true });
    expect(s.location.button.value).toBe('ready');
  });

  it('asks nothing at launch while access is not decided, refused or refused for good', async () => {
    for (const access of ['not-decided', 'refused', 'refused-for-good'] as const) {
      const s = await setup({ access });
      expect(s.geo.promptOpen()).toBe(false);
      expect(s.geo.receivingPositions()).toBe(false);
      expect(s.geo.singles).toEqual([]);
      expect(s.location.button.value).toBe('idle');
      expect(s.location.accessAllowed.value).toBe(false);
    }
  });
});

describe('a tap without access (LOC-3, LOC-5, WEB-13)', () => {
  it('asks with the prompt; allowed, the tap waits and the next position makes it ready', async () => {
    const s = await setup();
    await s.tap();
    expect(s.geo.promptOpen()).toBe(true);
    expect(s.location.button.value).toBe('idle');
    await s.step(() => s.geo.answerPrompt('allow'));
    expect(s.location.button.value).toBe('waiting');
    expect(s.geo.receivingPositions()).toBe(true);
    expect(s.location.accessAllowed.value).toBe(true);
    await s.report(P1);
    expect(s.location.button.value).toBe('ready');
    expect(s.jumps).toEqual([]);
  });

  it('refused or closed: nothing else, and the next tap asks again', async () => {
    for (const answer of ['refuse', 'close'] as const) {
      const s = await setup();
      await s.tap();
      await s.step(() => s.geo.answerPrompt(answer));
      expect(s.geo.promptOpen()).toBe(false);
      expect(s.location.notice.value).toBeNull();
      expect(s.location.button.value).toBe('idle');
      expect(s.geo.receivingPositions()).toBe(false);
      await s.tap();
      expect(s.geo.promptOpen()).toBe(true);
    }
  });

  it('refused for good: the access notice, idle, and every later tap shows it again without a prompt', async () => {
    const s = await setup();
    await s.tap();
    await s.step(() => s.geo.answerPrompt('refuse-for-good'));
    expect(s.location.notice.value?.text).toBe(ACCESS_OFF_TEXT);
    expect(s.location.button.value).toBe('idle');
    expect(s.geo.receivingPositions()).toBe(false);
    const first = s.location.notice.value!.seq;
    await s.tap();
    expect(s.geo.promptOpen()).toBe(false);
    expect(s.location.notice.value?.text).toBe(ACCESS_OFF_TEXT);
    expect(s.location.notice.value!.seq).toBeGreaterThan(first);
  });

  it('allowed with location switched off: the switched-off notice and idle', async () => {
    const s = await setup({ switchedOn: false });
    await s.tap();
    await s.step(() => s.geo.answerPrompt('allow'));
    expect(s.location.notice.value?.text).toBe(SWITCHED_OFF_TEXT);
    expect(s.location.button.value).toBe('idle');
  });
});

describe('taps with access (LOC-3, LOC-10, LOC-13, LOC-14)', () => {
  it('idle → waiting → idle, the updates going on, and a fresh position makes it ready', async () => {
    const s = await setup({ access: 'granted' });
    await s.tap();
    expect(s.location.button.value).toBe('waiting');
    await s.tap();
    expect(s.location.button.value).toBe('idle');
    expect(s.geo.receivingPositions()).toBe(true);
    await s.report(P1);
    expect(s.location.button.value).toBe('ready');
    expect(s.jumps).toEqual([]);
  });

  it('a tap on the ready button centres on the latest fresh position, keeping the zoom', async () => {
    const s = await setup({ access: 'granted' });
    s.camera.value = { ...INTERLAKEN, zoom: 13.5 };
    await s.tap();
    await s.report(P1);
    await s.tap();
    expect(s.camera.value).toEqual({ ...P1, zoom: 13.5 });
    expect(s.location.button.value).toBe('ready');
    await s.report(P2);
    expect(s.camera.value).toMatchObject(P1);
    await s.tap();
    expect(s.camera.value).toMatchObject(P2);
  });

  it('location switched off: the notice, idle, the map stays, the dot stays fresh', async () => {
    const s = await setup({ access: 'granted' });
    await s.tap();
    await s.report(P1);
    await s.step(() => s.geo.setSwitch(false));
    expect(s.location.button.value).toBe('ready');
    await s.tap();
    expect(s.location.notice.value?.text).toBe(SWITCHED_OFF_TEXT);
    expect(s.location.button.value).toBe('idle');
    expect(s.jumps).toEqual([]);
    expect(s.location.fix.value).toMatchObject({ ...P1, fresh: true });
  });

  it('a tap after location was switched on again waits, within the probe time', async () => {
    const s = await setup({ access: 'granted', switchedOn: false });
    await s.tap();
    expect(s.location.button.value).toBe('idle');
    expect(s.location.notice.value?.text).toBe(SWITCHED_OFF_TEXT);
    await s.step(() => s.geo.setSwitch(true));
    void s.location.tap();
    await s.idle();
    expect(s.location.button.value).toBe('idle');
    await s.advance(OFF_PROBE_MS);
    expect(s.location.button.value).toBe('waiting');
  });

  it('waiting has no time limit and no notice (LOC-14)', async () => {
    const s = await setup({ access: 'granted' });
    await s.tap();
    await s.advance(10 * 60_000);
    expect(s.location.button.value).toBe('waiting');
    expect(s.location.notice.value).toBeNull();
    expect(s.geo.receivingPositions()).toBe(true);
  });
});

describe('positions (LOC-11, LOC-12, LOC-15, MAP-5)', () => {
  it('takes at most one per second, the latest of those that came too soon 1 s after', async () => {
    const s = await setup({ access: 'granted' });
    await s.report(P1);
    await s.report(P2);
    await s.report({ lat: 46.7, lon: 7.9 });
    expect(s.taken.map((p) => p.at)).toEqual([START]);
    expect(s.location.fix.value).toMatchObject(P1);
    await s.advance(1000);
    expect(s.taken.map((p) => [p.lat, p.at])).toEqual([
      [P1.lat, START],
      [46.7, START + 1000],
    ]);
    expect(s.location.fix.value).toMatchObject({ lat: 46.7, lon: 7.9, fresh: true });
  });

  it('a position taken at once drops the one that waited, so the dot never moves back', async () => {
    // Review of pull request #39: the waiting position was taken after the newer one.
    const s = await setup({ access: 'granted' });
    await s.report(P1);
    await s.advance(500);
    await s.report(P2);
    // The next position comes when the second has passed, before the waiting one's timer has run.
    s.clock.setNow(START + 1000);
    s.geo.deliverNow({ lat: 46.7, lon: 7.9 }, START + 1000);
    await s.idle();
    expect(s.taken.map((p) => [p.lat, p.at])).toEqual([
      [P1.lat, START],
      [46.7, START + 1000],
    ]);
    expect(s.location.fix.value).toMatchObject({ lat: 46.7, lon: 7.9, fresh: true });
    await s.advance(2000);
    expect(s.taken).toHaveLength(2);
  });

  it('a position turns old F after its arrival; a ready button turns idle, a waiting one waits', async () => {
    const s = await setup({ access: 'granted' });
    await s.report(P1);
    expect(s.location.button.value).toBe('ready');
    await s.advance(FRESH_MS);
    expect(s.location.fix.value?.fresh).toBe(true);
    await s.advance(1000);
    expect(s.location.fix.value?.fresh).toBe(false);
    expect(s.location.button.value).toBe('idle');
    await s.tap();
    expect(s.location.button.value).toBe('waiting');
    await s.report(P2);
    expect(s.location.fix.value).toMatchObject({ ...P2, fresh: true });
    expect(s.location.button.value).toBe('ready');
  });

  it('time in the background does not count, and the updates stop while hidden or under a page', async () => {
    const s = await setup({ access: 'granted' });
    await s.report(P1);
    await s.step(() => (s.pageVisible.value = false));
    expect(s.geo.receivingPositions()).toBe(false);
    await s.advance(300_000);
    await s.step(() => (s.pageVisible.value = true));
    expect(s.geo.receivingPositions()).toBe(true);
    expect(s.location.fix.value).toMatchObject({ ...P1, fresh: true });
    expect(s.location.button.value).toBe('ready');
    await s.advance(FRESH_MS + 1);
    expect(s.location.fix.value?.fresh).toBe(false);
    await s.step(() => (s.mapOnTop.value = false));
    expect(s.geo.receivingPositions()).toBe(false);
    await s.step(() => (s.mapOnTop.value = true));
    expect(s.geo.receivingPositions()).toBe(true);
  });

  it('reports the first fresh position for MAP-5, not a last known one', async () => {
    const s = await setup({
      access: 'granted',
      lastKnown: { at: P2, accuracyM: 30, receivedAt: START - 10_000 },
    });
    expect(s.geo.singles).toContainEqual(LAST_KNOWN_OPTIONS);
    expect(s.location.fix.value).toMatchObject({ ...P2, accuracyM: 30, fresh: false });
    expect(s.location.button.value).toBe('idle');
    expect(s.firstFixes).toEqual([]);
    await s.report(P1);
    expect(s.firstFixes).toEqual([P1]);
    expect(s.location.fix.value).toMatchObject({ ...P1, fresh: true });
  });

  it('never puts a last known position in place of a fresh one on the return from a page', async () => {
    const s = await setup({ access: 'granted' });
    await s.report(P1);
    await s.step(() => (s.mapOnTop.value = false));
    await s.advance(5000);
    await s.report(P2); // the device's last known position, not delivered
    await s.step(() => (s.mapOnTop.value = true));
    expect(s.location.fix.value).toMatchObject({ ...P1, fresh: true });
    await s.advance(FRESH_MS);
    await s.step(() => (s.mapOnTop.value = false));
    await s.step(() => (s.mapOnTop.value = true));
    // Old now, so the newer last known position replaces it, old too (LOC-12).
    expect(s.location.fix.value).toMatchObject({ ...P2, fresh: false });
  });
});

describe('access changed outside the app (LOC-7, LOC-3)', () => {
  it('found withdrawn on the return to the foreground: the dot goes, idle, no notice', async () => {
    const s = await setup({ access: 'granted' });
    await s.tap();
    await s.report(P1);
    await s.step(() => (s.pageVisible.value = false));
    await s.step(() => s.geo.setAccess('refused-for-good'));
    await s.step(() => (s.pageVisible.value = true));
    expect(s.location.fix.value).toBeNull();
    expect(s.location.button.value).toBe('idle');
    expect(s.location.notice.value).toBeNull();
    expect(s.geo.promptOpen()).toBe(false);
  });

  it('withdrawn while the map is shown: the dot goes at once and the updates stop', async () => {
    const s = await setup({ access: 'granted' });
    await s.tap();
    expect(s.location.button.value).toBe('waiting');
    await s.step(() => s.geo.setAccess('not-decided'));
    expect(s.location.button.value).toBe('idle');
    expect(s.geo.receivingPositions()).toBe(false);
    await s.tap();
    expect(s.geo.promptOpen()).toBe(true);
  });

  it('allowed outside the app: the updates start when the map is shown, the dot appears without a tap', async () => {
    const s = await setup({ access: 'refused-for-good' });
    await s.tap();
    expect(s.location.notice.value?.text).toBe(ACCESS_OFF_TEXT);
    await s.step(() => (s.pageVisible.value = false));
    await s.step(() => s.geo.setAccess('granted'));
    expect(s.geo.receivingPositions()).toBe(false);
    await s.step(() => (s.pageVisible.value = true));
    expect(s.geo.receivingPositions()).toBe(true);
    await s.report(P1);
    expect(s.location.button.value).toBe('ready');
  });
});

describe('asking from the Settings page (LOC-6, SET-8)', () => {
  it('asks while the browser would show its prompt, with no updates, no notice and no move', async () => {
    const s = await setup();
    s.mapOnTop.value = false;
    await s.idle();
    void s.location.askFromSettings();
    await s.idle();
    expect(s.geo.promptOpen()).toBe(true);
    await s.step(() => s.geo.answerPrompt('refuse'));
    expect(s.location.accessAllowed.value).toBe(false);
    void s.location.askFromSettings();
    await s.idle();
    expect(s.geo.promptOpen()).toBe(true);
    await s.step(() => s.geo.answerPrompt('allow'));
    expect(s.location.accessAllowed.value).toBe(true);
    expect(s.geo.receivingPositions()).toBe(false);
    expect(s.location.notice.value).toBeNull();
    await s.step(() => (s.mapOnTop.value = true));
    expect(s.geo.receivingPositions()).toBe(true);
    await s.report(P1);
    expect(s.jumps).toEqual([]);
  });

  it('asks nothing while access is refused for good or allowed', async () => {
    for (const access of ['refused-for-good', 'granted'] as const) {
      const s = await setup({ access });
      const before = s.geo.singles.length;
      void s.location.askFromSettings();
      await s.idle();
      expect(s.geo.promptOpen()).toBe(false);
      expect(s.geo.singles.length).toBe(before);
      expect(s.location.notice.value).toBeNull();
    }
  });
});

describe('notices (LOC-8)', () => {
  it('stay at least 8 s, and a new one replaces the one shown at once', async () => {
    const s = await setup({ access: 'refused-for-good' });
    await s.tap();
    expect(s.location.notice.value?.text).toBe(ACCESS_OFF_TEXT);
    await s.advance(8000 - 1000);
    expect(s.location.notice.value).not.toBeNull();
    await s.step(() => s.geo.setAccess('granted'));
    await s.step(() => s.geo.setSwitch(false));
    await s.tap();
    expect(s.location.notice.value?.text).toBe(SWITCHED_OFF_TEXT);
    await s.advance(NOTICE_MS);
    expect(s.location.notice.value).toBeNull();
  });
});
