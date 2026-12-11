/**
 * Review B10 (WEB-22, NET-10, NET-11, LOC-12; architecture D64): the windows, pauses, back-offs and
 * ages of a page load run on the clock's monotonic time, so that setting the device's clock neither
 * holds requests back nor shortens a server's pause. The device's clock is the simulated clock plus
 * an offset that the tests change; the monotonic time is the simulated clock itself.
 */
import { signal } from '@preact/signals';
import { describe, expect, it } from 'vitest';
import { createLocation } from '../../../src/app/location';
import { FRESH_MS } from '../../../src/core/location';
import type { Clock } from '../../../src/ports/clock';
import { elapsedClock } from '../../../src/ports/clock';
import { browserClock } from '../../../src/ports/browser/clock';
import { createNetworkService } from '../../../src/services/net/network';
import { createMapTiles } from '../../../src/services/tiles/map-tiles';
import { SimGeolocation } from '../../world/sim-geolocation';
import type { Reply } from '../helpers';
import { FakeTransport, SEARCH, simTime } from '../helpers';

const MINUTE = 60_000;

/** A device whose clock the user can set: `set(ms)` steps it by ms from now on. */
function deviceClock(t: ReturnType<typeof simTime>) {
  let offset = 0;
  const clock: Clock = {
    now: () => t.clock.now() + offset,
    monotonic: () => t.clock.now(),
    setTimeout: (fn, ms) => t.clock.setTimeout(fn, ms),
    clearTimeout: (handle) => t.clock.clearTimeout(handle),
  };
  return { clock, step: (ms: number) => (offset += ms) };
}

function setup(reply?: (url: string, index: number) => Reply) {
  const t = simTime();
  const device = deviceClock(t);
  const transport = new FakeTransport(t.clock, reply);
  const network = createNetworkService({ clock: device.clock, transport });
  return { ...t, ...device, transport, network };
}

describe('the clock of durations', () => {
  it('is the monotonic time where the clock has one, else the clock itself', () => {
    const t = simTime();
    expect(elapsedClock(t.clock)).toBe(t.clock);
    const { clock, step } = deviceClock(t);
    step(-MINUTE);
    expect(elapsedClock(clock).now()).toBe(t.clock.now());
    expect(clock.now()).toBe(t.clock.now() - MINUTE);
  });

  it('production: starts at the wall clock and never steps back', () => {
    const monotonic = browserClock.monotonic as () => number;
    const a = monotonic();
    const b = monotonic();
    expect(b).toBeGreaterThanOrEqual(a);
    expect(Math.abs(a - Date.now())).toBeLessThan(1000);
  });
});

describe('WEB-22 windows and NET-11 pauses when the device clock is set', () => {
  it('does not hold a request back after the clock is set back', async () => {
    // Photon: one start per second.
    const { network, transport, advance, step } = setup();
    void network.request({ url: SEARCH('Eiger') });
    await advance(0);
    expect(transport.sent).toHaveLength(1);
    step(-10 * MINUTE);
    void network.request({ url: SEARCH('Mönch') });
    await advance(1000);
    expect(transport.sent).toHaveLength(2);
    expect(network.slowed()).toBe(false);
  });

  it('keeps a pause of Retry-After seconds whole after the clock is set forward', async () => {
    const { network, transport, advance, step } = setup((_url, i) =>
      i === 0 ? { status: 429, headers: { 'retry-after': '30' } } : {},
    );
    await network.request({ url: SEARCH('Eiger') });
    step(60 * MINUTE);
    void network.request({ url: SEARCH('Mönch') });
    await advance(29_000);
    expect(transport.sent).toHaveLength(1);
    await advance(1000);
    expect(transport.sent).toHaveLength(2);
  });

  it('reads a Retry-After date on the device clock and pauses until then', async () => {
    const t = simTime();
    const { clock, step } = deviceClock(t);
    step(-5 * MINUTE);
    const until = new Date(clock.now() + 20_000).toUTCString();
    const transport = new FakeTransport(t.clock, (_url, i) =>
      i === 0 ? { status: 503, headers: { 'retry-after': until } } : {},
    );
    const network = createNetworkService({ clock, transport });
    await network.request({ url: SEARCH('Eiger') });
    void network.request({ url: SEARCH('Mönch') });
    // The date has whole seconds: the pause ends within 20 s of the answer.
    await t.advance(18_999);
    expect(transport.sent).toHaveLength(1);
    await t.advance(1001);
    expect(transport.sent).toHaveLength(2);
  });
});

describe('NET-10 back-off of map tiles when the device clock is set', () => {
  it('keeps the gaps between the retries of a tile when the clock is set forward meanwhile', async () => {
    const t = simTime();
    const { clock, step } = deviceClock(t);
    const transport = new FakeTransport(t.clock, (_url, i) => (i < 2 ? { status: 500 } : { body: 'png' }));
    const network = createNetworkService({ clock, transport });
    const tiles = createMapTiles<string>({
      network,
      clock,
      decode: () => Promise.resolve('image'),
      onChange: () => undefined,
    });
    tiles.setNeeded([{ key: '13/1/2891', n: 13, x: 1, y: 2891, priority: 0 }]);
    await t.advance(0);
    step(10 * MINUTE);
    // The retries: 1 s after the first failure, 2 s after the second.
    await t.advance(3000);
    expect(transport.sent.map((s) => s.sentAt - transport.sent[0]!.sentAt)).toEqual([0, 1000, 3000]);
    expect(tiles.state('13/1/2891')).toEqual({ state: 'loaded', image: 'image' });
  });
});

describe('LOC-12 ages when the device clock is set', () => {
  it('a position turns old F after its arrival, whatever the device clock does', async () => {
    const t = simTime();
    const { clock, step } = deviceClock(t);
    const pageVisible = signal(true);
    const geo = new SimGeolocation(t.clock, { switchedOn: true, access: 'granted', lastKnown: null, headingDeg: null });
    const location = createLocation({
      geolocation: geo,
      clock,
      work: t.work,
      probe: { positionTaken: () => undefined },
      pageVisible,
      mapOnTop: signal(true),
      camera: signal({ lat: 46.6863, lon: 7.8632, zoom: 12 }),
      jumpTo: () => undefined,
      moveToFirstFix: () => false,
    });
    await t.idle();
    geo.reportPosition({ lat: 46.69, lon: 7.87 }, 10);
    await t.idle();
    expect(location.fix.value?.fresh).toBe(true);
    // The page hides and shows again after the clock was set forward: the age goes on from 0.
    step(10 * MINUTE);
    pageVisible.value = false;
    pageVisible.value = true;
    await t.idle();
    expect(location.fix.value?.fresh).toBe(true);
    step(-20 * MINUTE);
    await t.advance(FRESH_MS);
    expect(location.fix.value?.fresh).toBe(true);
    await t.advance(1);
    expect(location.fix.value?.fresh).toBe(false);
  });
});
