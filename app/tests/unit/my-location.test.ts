import { type Signal, signal } from '@preact/signals';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { type Camera, distance } from '../../src/core/map';
import type { Access, Fix, Locator } from '../../src/platform/port';
import { MyLocation } from '../../src/state/my-location';
import { settings } from '../../src/state/settings';
import { camera, tapWaits } from '../../src/state/view';

const EIGER: Camera = { lat: 46.5776, lon: 8.0053, zoom: 14.25 };
const MURREN = { lat: 46.5592, lon: 7.8921 };
const GIMMELWALD = { lat: 46.5467, lon: 7.8911 };

/** The device, as the test makes it up. */
class Device implements Locator {
  readonly access: Signal<Access>;
  readonly isOn = signal(true);
  /** What the user answers in the dialog, as soon as the test says so. */
  answer: (answer: 'allowed' | 'refused' | 'refused before') => void = () => {
    throw new Error('Nobody was asked');
  };
  readonly ask = vi.fn(
    () =>
      new Promise<'allowed' | 'refused' | 'refused before'>((resolve) => {
        this.answer = resolve;
      }),
  );
  /** How often it was asked for a position now. */
  readonly again = vi.fn();
  private listener: { got: (fix: Fix) => void; failed: () => void } | null = null;
  private last: Fix = { ...MURREN, accuracyM: 8, ageMs: 0, time: 0 };

  constructor(access: Access) {
    this.access = signal(access);
  }

  watch(got: (fix: Fix) => void, failed: () => void) {
    if (this.listener) throw new Error('It is watched already');
    this.listener = { got, failed };
    return {
      again: this.again,
      stop: () => {
        this.listener = null;
      },
    };
  }

  get isWatched(): boolean {
    return this.listener !== null;
  }

  isAt(position: { lat: number; lon: number }, accuracyM = 8, ageMs = 0): void {
    this.last = { ...position, accuracyM, ageMs, time: this.last.time + 1 };
    this.listener?.got(this.last);
  }

  /** Gives its last position again, as phones do when they are asked. */
  repeats(ageMs: number): void {
    this.listener?.got({ ...this.last, ageMs });
  }

  hasNone(): void {
    this.listener?.failed();
  }
}

let device: Device;
let isMapOpen: Signal<boolean>;
let isInFront: Signal<boolean>;
let isReadAloud: Signal<boolean>;
let location: MyLocation;

function start(access: Access, { isLaunch = true } = {}): void {
  device = new Device(access);
  isMapOpen = signal(true);
  isInFront = signal(true);
  isReadAloud = signal(false);
  location = new MyLocation({ locator: device, start: { isLaunch, kept: null }, isReadAloud }, { isMapOpen, isInFront }, (target) => {
    camera.value = target;
  });
}

const seconds = (count: number) => vi.advanceTimersByTimeAsync(count * 1000);
const drag = () => {
  camera.value = { ...camera.peek(), lon: camera.peek().lon + 0.01 };
};
const expectMapAt = ({ lat, lon }: { lat: number; lon: number }) => {
  expect(camera.value.lat).toBeCloseTo(lat, 9);
  expect(camera.value.lon).toBeCloseTo(lon, 9);
};

beforeEach(() => {
  vi.useFakeTimers();
  camera.value = EIGER;
  tapWaits.value = false;
  settings.startAt.value = 'Last view';
});
afterEach(() => {
  vi.useRealTimers();
});

describe('POS-1: the button', () => {
  test('is idle, and ready while a fresh position is known, also without a tap', () => {
    start('precise');
    expect(location.state.value).toBe('idle');
    device.isAt(MURREN);
    expect(location.state.value).toBe('ready');
    expect(camera.value).toBe(EIGER);
  });

  test('a tap while it is ready goes to the latest position at once', () => {
    start('precise');
    device.isAt(MURREN);
    location.tap();
    expectMapAt(MURREN);
    expect(location.state.value).toBe('ready');
  });

  test.each([3, 180])('a tap while it is idle waits, and the first position after %i s moves the map', async (count) => {
    start('precise');
    location.tap();
    expect(location.state.value).toBe('waiting');
    expect(device.again).toHaveBeenCalledOnce();
    await seconds(count);
    expect(location.state.value).toBe('waiting');
    expect(camera.value).toBe(EIGER);
    device.isAt(MURREN);
    expectMapAt(MURREN);
    expect(location.state.value).toBe('ready');
  });

  test('a position from earlier counts only while it is younger than 30 s', () => {
    start('precise');
    location.tap();
    device.isAt(GIMMELWALD, 8, 31_000);
    expect(location.state.value).toBe('waiting');
    expect(location.dot.value).toBeNull();
    device.isAt(MURREN, 8, 29_000);
    expectMapAt(MURREN);
  });

  const ends: Record<string, () => void> = {
    'a second tap': () => location.tap(),
    'a drag': drag,
    'a tap on the map': () => {
      tapWaits.value = true;
    },
    'a chosen search result': () => {
      camera.value = { ...GIMMELWALD, zoom: 15 };
    },
    'a page over the map': () => {
      isMapOpen.value = false;
      isMapOpen.value = true;
    },
    'the background': () => {
      isInFront.value = false;
      isInFront.value = true;
    },
    'the location is switched off': () => {
      device.isOn.value = false;
      device.isOn.value = true;
    },
    'the access is withdrawn': () => {
      device.access.value = 'missing';
      device.access.value = 'precise';
    },
  };
  test.each(Object.keys(ends))('ends the waiting without a move: %s', (name) => {
    start('precise');
    location.tap();
    ends[name]?.();
    expect(location.state.value).toBe('idle');
    const before = camera.value;
    device.isAt(MURREN);
    expect(camera.value).toBe(before);
    expect(location.state.value).toBe('ready');
    expect(location.notice.value).toBeNull();
  });
});

describe('POS-6: going to the position', () => {
  test.each([
    [6, 13],
    [10.9, 13],
    [11, 11],
    [14, 14],
    [17, 17],
  ])('from zoom %d it shows zoom %d', (before, after) => {
    start('precise');
    camera.value = { ...EIGER, zoom: before };
    location.tap();
    device.isAt(MURREN);
    expect(camera.value.zoom).toBe(after);
    expectMapAt(MURREN);
  });

  const at = (metres: number) => ({ lat: MURREN.lat + metres / 111_000, lon: MURREN.lon });

  test('corrects itself to positions that are twice as exact, until one is within 100 m', async () => {
    start('precise');
    location.tap();
    device.isAt(at(700), 800);
    expectMapAt(at(700));
    await seconds(2);
    device.isAt(at(500), 500);
    expectMapAt(at(700));
    await seconds(3);
    device.isAt(at(250), 300);
    expectMapAt(at(250));
    await seconds(5);
    device.isAt(at(15), 20);
    expectMapAt(at(15));
    await seconds(2);
    device.isAt(at(0), 8);
    expectMapAt(at(15));
  });

  test('corrects itself for 30 s after the first move, not after the last one', async () => {
    start('precise');
    location.tap();
    device.isAt(at(700), 800);
    await seconds(20);
    device.isAt(at(250), 300);
    await seconds(11);
    device.isAt(at(15), 20);
    expectMapAt(at(250));
  });

  test('a tap goes to the latest position and starts the correction anew', async () => {
    start('precise');
    location.tap();
    device.isAt(at(700), 800);
    await seconds(20);
    device.isAt(at(600), 500);
    expectMapAt(at(700));
    location.tap();
    expectMapAt(at(600));
    await seconds(25);
    device.isAt(at(15), 20);
    expectMapAt(at(15));
  });

  test('a rough position that was known before the tap is corrected, too', async () => {
    start('precise');
    device.isAt(at(700), 800);
    await seconds(20);
    location.tap();
    expectMapAt(at(700));
    await seconds(20);
    device.isAt(at(15), 20);
    expectMapAt(at(15));
  });

  test.each(['a drag', 'a tap on the map', 'a page over the map', 'the background'])('ends the correction: %s', async (name) => {
    start('precise');
    location.tap();
    device.isAt(at(700), 800);
    await seconds(5);
    if (name === 'a drag') drag();
    // The map moves only when no second tap has followed.
    if (name === 'a tap on the map') tapWaits.value = true;
    const cover = { 'a page over the map': isMapOpen, 'the background': isInFront }[name];
    if (cover) {
      cover.value = false;
      cover.value = true;
    }
    const before = camera.value;
    device.isAt(at(15), 20);
    expect(camera.value).toBe(before);
  });

  test('the map moves in no other way', async () => {
    start('precise');
    location.tap();
    device.isAt(MURREN);
    await seconds(5);
    device.isAt(GIMMELWALD, 4);
    expectMapAt(MURREN);
  });
});

describe('POS-2: access', () => {
  test('a page over the map ends the waiting also while the question is open', async () => {
    start('missing');
    location.tap();
    isMapOpen.value = false;
    expect(location.state.value).toBe('idle');
    isMapOpen.value = true;
    device.access.value = 'precise';
    device.answer('allowed');
    await seconds(0);
    device.isAt(MURREN);
    expect(camera.value).toBe(EIGER);
  });

  test('a tap before the browser has said whether there is access goes on, too', async () => {
    start('unknown');
    location.tap();
    device.access.value = 'missing';
    expect(location.state.value).toBe('waiting');
    device.access.value = 'precise';
    device.answer('allowed');
    await seconds(0);
    device.isAt(MURREN);
    expectMapAt(MURREN);
  });

  test('only one question is open at a time, and each tap gets its answer', async () => {
    start('missing');
    location.tap();
    location.askForStart();
    location.tap();
    location.tap();
    expect(device.ask).toHaveBeenCalledOnce();
    expect(location.state.value).toBe('waiting');
    device.answer('refused');
    await seconds(0);
    expect(location.state.value).toBe('idle');
    location.tap();
    expect(device.ask).toHaveBeenCalledTimes(2);
  });

  test('nobody is asked without a tap, and nothing is watched without access', async () => {
    start('missing');
    isInFront.value = false;
    isInFront.value = true;
    await seconds(60);
    expect(device.ask).not.toHaveBeenCalled();
    expect(device.isWatched).toBe(false);
  });

  test('a tap asks, and goes on when the user allows it', async () => {
    start('missing');
    location.tap();
    expect(device.ask).toHaveBeenCalledOnce();
    expect(location.state.value).toBe('waiting');
    device.access.value = 'precise';
    device.answer('allowed');
    await seconds(2);
    expect(location.state.value).toBe('waiting');
    device.isAt(MURREN);
    expectMapAt(MURREN);
    expect(location.notice.value).toBeNull();
  });

  test('a refusal in the dialog shows nothing; a refusal for good says so', async () => {
    start('missing');
    location.tap();
    device.answer('refused');
    await seconds(0);
    expect(location.state.value).toBe('idle');
    expect(location.notice.value).toBeNull();
    location.tap();
    device.answer('refused before');
    await seconds(0);
    expect(location.state.value).toBe('idle');
    expect(location.notice.value?.kind).toBe('access is off');
  });

  test('an answer after the user has ended the waiting moves nothing and says nothing', async () => {
    start('missing');
    location.tap();
    const answer = device.answer;
    location.tap();
    answer('refused before');
    await seconds(0);
    expect(location.notice.value).toBeNull();
    location.tap();
    drag();
    const before = camera.value;
    device.access.value = 'precise';
    device.answer('allowed');
    await seconds(0);
    device.isAt(MURREN);
    expect(camera.value).toBe(before);
    expect(location.state.value).toBe('ready');
  });

  test.each(['precise', 'missing'] as const)('with the location switched off, a tap says so (access %s)', (access) => {
    start(access);
    device.isOn.value = false;
    location.tap();
    expect(location.notice.value?.kind).toBe('switched off');
    expect(location.state.value).toBe('idle');
    expect(device.ask).not.toHaveBeenCalled();
  });

  test('with approximate access each tap goes there and says so', async () => {
    start('approximate');
    for (const [position, was] of [[MURREN, 'idle'], [GIMMELWALD, 'ready']] as const) {
      expect(location.state.value).toBe(was);
      if (was === 'ready') device.isAt(position, 2000);
      location.tap();
      expect(location.notice.value?.kind).toBe('approximate');
      if (was === 'idle') device.isAt(position, 2000);
      expectMapAt(position);
      await seconds(9);
      expect(location.notice.value).toBeNull();
    }
  });

  test('an approximate position is all that a phone has for minutes: a tap takes it again, and nothing else does', async () => {
    start('approximate');
    device.isAt(MURREN, 2000);
    await seconds(10);
    device.repeats(10_000);
    await seconds(21);
    expect(location.state.value).toBe('idle');
    device.again.mockImplementation(() => device.repeats(31_000));
    location.tap();
    expectMapAt(MURREN);
    expect(location.state.value).toBe('ready');
  });

  test('the notice for approximate access comes also when the dialog has given it', async () => {
    start('missing');
    location.tap();
    device.access.value = 'approximate';
    device.answer('allowed');
    await seconds(0);
    expect(location.notice.value?.kind).toBe('approximate');
    expect(location.state.value).toBe('waiting');
  });

  test('a withdrawn access removes the dot without a notice', () => {
    start('precise');
    device.isAt(MURREN);
    device.access.value = 'missing';
    expect(location.dot.value).toBeNull();
    expect(location.notice.value).toBeNull();
    expect(location.state.value).toBe('idle');
    expect(device.isWatched).toBe(false);
  });
});

describe('SITE-5: a browser without a position', () => {
  test('says so after a tap, and never by itself', () => {
    start('precise');
    device.hasNone();
    expect(location.notice.value).toBeNull();
    location.tap();
    device.hasNone();
    expect(location.notice.value?.kind).toBe('no position');
    expect(location.state.value).toBe('idle');
    device.isAt(MURREN);
    expect(location.dot.value).toMatchObject({ ...MURREN, isFresh: true });
    expect(camera.value).toBe(EIGER);
  });

  test('ends the correction, too', () => {
    start('precise');
    location.tap();
    device.isAt(GIMMELWALD, 800);
    device.hasNone();
    expect(location.notice.value).toBeNull();
    vi.advanceTimersByTime(2000);
    device.isAt(MURREN);
    expectMapAt(GIMMELWALD);
  });
});

describe('POS-3: notices', () => {
  test('one stays for 8 s, and a new one takes its place', async () => {
    start('precise');
    device.isOn.value = false;
    location.tap();
    await seconds(5);
    device.isOn.value = true;
    device.access.value = 'approximate';
    location.tap();
    expect(location.notice.value?.kind).toBe('approximate');
    await seconds(7.9);
    expect(location.notice.value?.kind).toBe('approximate');
    await seconds(0.2);
    expect(location.notice.value).toBeNull();
  });

  test('with a screen reader it stays until the user acts', async () => {
    start('precise');
    isReadAloud.value = true;
    device.isOn.value = false;
    location.tap();
    await seconds(600);
    expect(location.notice.value?.kind).toBe('switched off');
    location.closeNotice();
    expect(location.notice.value).toBeNull();
  });
});

describe('POS-4: the dot', () => {
  test('is fresh for 30 s after each position', async () => {
    start('precise');
    device.isAt(MURREN);
    await seconds(20);
    device.isAt(MURREN);
    await seconds(29);
    expect(location.dot.value).toMatchObject({ ...MURREN, radiusM: 8, isFresh: true });
    await seconds(2);
    expect(location.dot.value).toMatchObject({ ...MURREN, isFresh: false });
    expect(location.state.value).toBe('idle');
  });

  test('is old 30 s after a position that the device only repeats', async () => {
    start('precise');
    device.isAt(MURREN);
    for (let age = 7; age <= 28; age += 7) {
      await seconds(7);
      device.repeats(age * 1000);
    }
    expect(location.state.value).toBe('ready');
    await seconds(2);
    expect(location.dot.value?.isFresh).toBe(false);
  });

  test.each(['precise', 'approximate'] as const)('is old after the background, until a new position comes (%s)', async (access) => {
    start(access);
    device.isAt(MURREN);
    isInFront.value = false;
    await seconds(5);
    isInFront.value = true;
    device.repeats(5000);
    expect(location.dot.value?.isFresh).toBe(false);
    expect(location.state.value).toBe('idle');
    device.isAt(MURREN);
    expect(location.state.value).toBe('ready');
  });

  test('a page over the map does not make it old', () => {
    start('precise');
    device.isAt(MURREN);
    isMapOpen.value = false;
    isMapOpen.value = true;
    expect(location.state.value).toBe('ready');
  });

  test('with approximate access the circle covers all of the area where the device can be', () => {
    start('approximate');
    device.isAt(MURREN, 2000);
    for (const [north, east] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
      const corner = { lat: MURREN.lat + north * 0.04, lon: MURREN.lon + east * 0.04 };
      expect(location.dot.value?.radiusM).toBeGreaterThanOrEqual(distance(MURREN, corner));
    }
    expect(location.dot.value?.radiusM).toBeLessThan(6000);
  });

  test('an approximate position still counts when it is 14 minutes old, because phones give a new one so rarely', () => {
    start('approximate');
    device.isAt(MURREN, 2000, 14 * 60_000);
    expect(location.state.value).toBe('ready');
  });
});

describe('POS-5: updates', () => {
  test('the device is watched only while the map is visible', () => {
    start('precise');
    expect(device.isWatched).toBe(true);
    for (const cover of [isMapOpen, isInFront]) {
      cover.value = false;
      expect(device.isWatched).toBe(false);
      cover.value = true;
      expect(device.isWatched).toBe(true);
    }
  });

  test('counts at most one position a second, and the last one in the end', async () => {
    start('precise');
    const seen: number[] = [];
    location.dot.subscribe((dot) => dot && seen.push(dot.lat));
    for (let i = 0; i < 25; i++) {
      device.isAt({ ...MURREN, lat: 46 + i / 1000 });
      await seconds(0.1);
    }
    await seconds(1);
    expect(seen).toEqual([46, 46.009, 46.019, 46.024].map((lat) => expect.closeTo(lat, 9)));
  });

  test('a device that gives a position only when asked keeps the dot fresh', async () => {
    start('precise');
    device.again.mockImplementation(() => device.isAt(MURREN));
    device.isAt(MURREN);
    for (let i = 0; i < 120; i++) {
      await seconds(1);
      expect(location.state.value).toBe('ready');
    }
    expect(device.again.mock.calls.length).toBeLessThanOrEqual(12);
  });

  test('a device that is still searching is left alone', async () => {
    start('precise');
    await seconds(120);
    expect(device.again).not.toHaveBeenCalled();
    device.isAt(MURREN);
    await seconds(120);
    expect(device.again).toHaveBeenCalledOnce();
  });
});

describe('VIEW-9: Start at My location', () => {
  beforeEach(() => {
    settings.startAt.value = 'My location';
  });

  test('a launch waits for the position as after a tap', async () => {
    start('precise');
    expect(location.state.value).toBe('waiting');
    await seconds(60);
    expect(location.state.value).toBe('waiting');
    device.isAt(MURREN);
    expectMapAt(MURREN);
  });

  test.each(['missing', 'switched off', 'no position'])('stays where it is, silently: %s', (reason) => {
    start(reason === 'missing' ? 'missing' : 'precise');
    if (reason === 'switched off') device.isOn.value = false;
    if (reason === 'no position') device.hasNone();
    expect(location.state.value).toBe('idle');
    expect(location.notice.value).toBeNull();
    expect(device.ask).not.toHaveBeenCalled();
  });

  test('a browser that needs a moment to say whether there is access holds nothing up', () => {
    start('unknown');
    expect(location.state.value).toBe('waiting');
    device.access.value = 'precise';
    device.isAt(MURREN);
    expectMapAt(MURREN);
    start('unknown');
    device.access.value = 'missing';
    expect(location.state.value).toBe('idle');
  });

  test('a return and the other choices do not wait', () => {
    start('precise', { isLaunch: false });
    expect(location.state.value).toBe('idle');
    settings.startAt.value = 'Alps overview';
    start('precise');
    expect(location.state.value).toBe('idle');
  });

  test('POS-2: the choice asks for access where it is missing, and says nothing', async () => {
    start('missing');
    location.askForStart();
    expect(device.ask).toHaveBeenCalledOnce();
    device.answer('refused before');
    await seconds(0);
    expect(location.notice.value).toBeNull();
    start('approximate');
    location.askForStart();
    expect(device.ask).not.toHaveBeenCalled();
  });
});
