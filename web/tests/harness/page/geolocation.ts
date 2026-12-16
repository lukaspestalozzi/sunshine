// The stand-in for `navigator.geolocation` and for the device's compass (D5.5, openspec/STEPS.md
// 4.4, steps 25 to 32, 203). The init script calls the function in the page before the page's
// scripts run; the function is sent as its source, so it uses nothing from outside its own body
// and imports nothing. Package 07.
//
// How it behaves, as a browser would:
// - Access is the permission state of the permissions stand-in (`world.permissions`). A request
//   for positions (`watchPosition`, `getCurrentPosition`) while it is `prompt` opens the prompt:
//   it counts as open from the first such request until the harness answers it (step 29), and the
//   request waits. While it is `denied`, a request gets `PERMISSION_DENIED`.
// - With access, a request runs. Positions reach it only when the harness reports one (step 27);
//   each also becomes the device's last known position. A position reported while no request runs
//   only becomes the last known one. A request whose `maximumAge` the last known position meets
//   gets that position at its start; with the default `maximumAge` of 0 it never does.
// - Location switched off (step 25): a running request gets `POSITION_UNAVAILABLE`, at its start
//   and at the switch (D9 gap 9); a watch stays and gets positions again once location is on. A
//   position reported while location is off reaches nothing.
// - A refusal (`PERMISSION_DENIED`) ends the request; so does a withdrawn access (step 26).
// - The options' `timeout` is not simulated: it would run on real time, and no request ends by
//   it. A `getCurrentPosition` waits for the next position as long as it takes.
// - Every callback is called in a microtask of its own, after the call that caused it, so that an
//   error in it is an uncaught error of the page (4.7).
// - The heading (step 203) is the compass heading: from then on every position carries it as
//   `coords.heading`, and the window gets `deviceorientationabsolute` and `deviceorientation`
//   events with `alpha` = 360° − heading and `absolute` true, with `webkitCompassHeading` where
//   the browser's event has that property. A listener added later gets the current heading once.

import type { PageWorld } from './seed.ts';

/** A position of the simulated device: degrees, metres, an instant of S. */
export interface DeviceFix {
  readonly lat: number;
  readonly lon: number;
  readonly accuracyM: number;
  /** The instant of S at which the device found it: the position's `timestamp`. */
  readonly at: number;
}

/** The stand-in's state at a page load, as the harness's part gives it (`WorldPart.pageState`). */
export interface GeolocationState {
  /** The location switch of the device (step 25). */
  readonly switchedOn: boolean;
  /** The device's last known position, if any (4.4, step 28). */
  readonly lastKnown: DeviceFix | null;
  /** The compass heading in degrees from north, clockwise (step 203); null or absent while none is reported. */
  readonly heading?: number | null;
  /** S at the page load: the age of the last known position is measured from it, and from the instant of each
   *  later report. Absent: no age is known, and no request gets the last known position at its start. */
  readonly now?: number;
}

/** A request for positions as the page made it. */
export interface PositionRequest {
  readonly kind: 'watch' | 'once';
  readonly options: { enableHighAccuracy?: boolean; maximumAge?: number; timeout?: number };
  /** `prompt`: it waits for the answer to the prompt; `running`: it has access. */
  readonly phase: 'prompt' | 'running';
}

/** The answer to the prompt: access allowed, refused for good (remembered), or refused or the prompt closed
 *  without deciding (not remembered: the browser asks again). */
export type PromptAnswer = 'granted' | 'denied' | 'dismissed';

/** What the stand-in puts into `window.__sunshineWorld.geolocation`, for the harness to drive it after the load. */
export interface GeolocationDriver {
  /** Step 27: the device finds a position. */
  report(fix: DeviceFix): void;
  /** Step 25. */
  setSwitchedOn(on: boolean): void;
  /** Step 203. */
  setHeading(degrees: number): void;
  /** Step 26: the access changes outside the page; requests start or end with it. */
  access(state: 'prompt' | 'granted' | 'denied'): void;
  /** Step 29: answers the open prompt; false when none is open. */
  answer(answer: PromptAnswer): boolean;
  /** Step 31. */
  promptOpen(): boolean;
  /** Steps 32 and 205: the requests that have not ended. */
  requests(): PositionRequest[];
}

export function installGeolocation(world: PageWorld, state: GeolocationState): void {
  type Options = PositionRequest['options'];
  interface Live {
    readonly id: number;
    readonly kind: 'watch' | 'once';
    readonly success: (position: unknown) => void;
    readonly error: ((error: unknown) => void) | null;
    readonly options: Options;
    phase: 'prompt' | 'running';
  }
  const PERMISSION_DENIED = 1;
  const POSITION_UNAVAILABLE = 2;

  let switchedOn = state.switchedOn;
  let lastKnown = state.lastKnown;
  let heading = state.heading ?? null;
  let now = state.now ?? Number.NaN;
  let prompt = false;
  let nextId = 1;
  const live = new Map<number, Live>();

  const permission = (): 'prompt' | 'granted' | 'denied' => {
    const driver = world.permissions as { state(): 'prompt' | 'granted' | 'denied' } | undefined;
    return driver ? driver.state() : 'prompt';
  };
  const setPermission = (next: 'prompt' | 'granted' | 'denied'): void => {
    const driver = world.permissions as { set(s: string): void } | undefined;
    driver?.set(next);
  };
  const later = (fn: () => void): void => queueMicrotask(fn);
  const proto = (name: string): object => {
    const ctor = (window as unknown as Record<string, unknown>)[name];
    return typeof ctor === 'function' ? (ctor as { prototype: object }).prototype : Object.prototype;
  };
  const positionOf = (fix: DeviceFix): unknown => {
    const values = {
      latitude: fix.lat,
      longitude: fix.lon,
      accuracy: fix.accuracyM,
      altitude: null,
      altitudeAccuracy: null,
      heading: heading,
      speed: null,
    };
    const coords = Object.create(proto('GeolocationCoordinates'));
    for (const [name, value] of Object.entries(values)) {
      Object.defineProperty(coords, name, { value, enumerable: true });
    }
    Object.defineProperty(coords, 'toJSON', { value: () => ({ ...values }) });
    const position = Object.create(proto('GeolocationPosition'));
    Object.defineProperty(position, 'coords', { value: coords, enumerable: true });
    Object.defineProperty(position, 'timestamp', { value: fix.at, enumerable: true });
    Object.defineProperty(position, 'toJSON', { value: () => ({ coords: { ...values }, timestamp: fix.at }) });
    return position;
  };
  const errorOf = (code: number): unknown => {
    const error = Object.create(proto('GeolocationPositionError'));
    const message = code === PERMISSION_DENIED ? 'User denied Geolocation' : 'Position unavailable';
    Object.defineProperty(error, 'code', { value: code, enumerable: true });
    Object.defineProperty(error, 'message', { value: message, enumerable: true });
    for (const [name, value] of [
      ['PERMISSION_DENIED', 1],
      ['POSITION_UNAVAILABLE', 2],
      ['TIMEOUT', 3],
    ] as const) {
      if (!(name in error)) Object.defineProperty(error, name, { value });
    }
    return error;
  };

  const succeed = (request: Live, fix: DeviceFix): void => {
    if (request.kind === 'once') live.delete(request.id);
    const position = positionOf(fix);
    later(() => request.success(position));
  };
  /** An error ends a request, apart from `POSITION_UNAVAILABLE` for a watch. */
  const fail = (request: Live, code: number): void => {
    if (request.kind === 'once' || code === PERMISSION_DENIED) live.delete(request.id);
    const error = errorOf(code);
    if (request.error) {
      const callback = request.error;
      later(() => callback(error));
    }
  };
  /** A request that has access starts. */
  const start = (request: Live): void => {
    request.phase = 'running';
    if (!switchedOn) {
      fail(request, POSITION_UNAVAILABLE);
      return;
    }
    const maxAge = request.options.maximumAge ?? 0;
    if (lastKnown !== null && maxAge > 0 && now - lastKnown.at <= maxAge) succeed(request, lastKnown);
  };
  const request = (kind: 'watch' | 'once', success: unknown, error: unknown, options: unknown): number => {
    if (typeof success !== 'function') {
      throw new TypeError(
        `Geolocation: the success callback of ${kind === 'watch' ? 'watchPosition' : 'getCurrentPosition'} is not a function`,
      );
    }
    const o = (options ?? {}) as Options;
    const entry: Live = {
      id: nextId++,
      kind,
      success: success as (position: unknown) => void,
      error: typeof error === 'function' ? (error as (e: unknown) => void) : null,
      options: { enableHighAccuracy: o.enableHighAccuracy, maximumAge: o.maximumAge, timeout: o.timeout },
      phase: 'prompt',
    };
    const access = permission();
    if (access === 'denied') {
      fail(entry, PERMISSION_DENIED);
      return entry.id;
    }
    live.set(entry.id, entry);
    if (access === 'granted') start(entry);
    else prompt = true;
    return entry.id;
  };

  const geolocation = Object.create(proto('Geolocation'));
  Object.defineProperties(geolocation, {
    watchPosition: {
      value: (success: unknown, error?: unknown, options?: unknown) => request('watch', success, error, options),
      writable: true,
      configurable: true,
    },
    getCurrentPosition: {
      value: (success: unknown, error?: unknown, options?: unknown) => {
        request('once', success, error, options);
      },
      writable: true,
      configurable: true,
    },
    clearWatch: {
      value: (id: number) => {
        const entry = live.get(id);
        if (entry && entry.kind === 'watch') live.delete(id);
      },
      writable: true,
      configurable: true,
    },
  });
  Object.defineProperty(navigator, 'geolocation', { value: geolocation, configurable: true, enumerable: true });

  // The compass (step 203).
  const ORIENTATION = ['deviceorientationabsolute', 'deviceorientation'];
  const ours = new WeakSet<Event>();
  // The browser's own orientation events (Chromium sends one without values when a listener is added) are
  // stopped before any listener of the page: the simulated device is the only compass.
  for (const type of ORIENTATION) {
    window.addEventListener(
      type,
      (event) => {
        if (!ours.has(event)) event.stopImmediatePropagation();
      },
      { capture: true },
    );
  }
  const orientationEvent = (type: string): Event => {
    const alpha = (360 - (heading as number)) % 360;
    const init = { alpha, beta: 0, gamma: 0, absolute: true };
    const Ctor = (window as unknown as Record<string, unknown>).DeviceOrientationEvent as
      | (new (
          type: string,
          init: object,
        ) => Event)
      | undefined;
    const event = typeof Ctor === 'function' ? new Ctor(type, init) : new Event(type);
    // Own values: an engine without orientation sensors may leave the constructor's values out.
    for (const [name, value] of Object.entries(init)) Object.defineProperty(event, name, { value, enumerable: true });
    if (typeof Ctor === 'function' && 'webkitCompassHeading' in Ctor.prototype) {
      Object.defineProperty(event, 'webkitCompassHeading', { value: heading, enumerable: true });
    }
    ours.add(event);
    return event;
  };
  const add = EventTarget.prototype.addEventListener;
  Object.defineProperty(window, 'addEventListener', {
    configurable: true,
    writable: true,
    value: function addEventListener(
      this: unknown,
      type: string,
      listener: EventListenerOrEventListenerObject | null,
      options?: boolean | AddEventListenerOptions,
    ): void {
      add.call(this as EventTarget, type, listener, options);
      if (this !== window || heading === null || listener === null || !ORIENTATION.includes(type)) return;
      const event = orientationEvent(type);
      later(() => {
        if (typeof listener === 'function') listener.call(window, event);
        else listener.handleEvent(event);
      });
    },
  });

  const driver: GeolocationDriver = {
    report(fix) {
      now = Number.isNaN(now) ? fix.at : Math.max(now, fix.at);
      if (!switchedOn) return;
      lastKnown = fix;
      for (const entry of [...live.values()]) if (entry.phase === 'running') succeed(entry, fix);
    },
    setSwitchedOn(on) {
      if (on === switchedOn) return;
      switchedOn = on;
      if (!on) for (const entry of [...live.values()]) if (entry.phase === 'running') fail(entry, POSITION_UNAVAILABLE);
    },
    setHeading(degrees) {
      heading = degrees;
      for (const type of ORIENTATION) window.dispatchEvent(orientationEvent(type));
    },
    access(next) {
      setPermission(next);
      if (next === 'granted') {
        prompt = false;
        for (const entry of [...live.values()]) if (entry.phase === 'prompt') start(entry);
      } else if (next === 'denied') {
        prompt = false;
        for (const entry of [...live.values()]) fail(entry, PERMISSION_DENIED);
      } else {
        for (const entry of [...live.values()]) if (entry.phase === 'running') fail(entry, PERMISSION_DENIED);
      }
    },
    answer(answer) {
      if (!prompt) return false;
      if (answer === 'dismissed') {
        prompt = false;
        for (const entry of [...live.values()]) if (entry.phase === 'prompt') fail(entry, PERMISSION_DENIED);
      } else {
        driver.access(answer);
      }
      return true;
    },
    promptOpen: () => prompt,
    requests: () =>
      [...live.values()].map((entry) => ({ kind: entry.kind, options: { ...entry.options }, phase: entry.phase })),
  };
  world.geolocation = driver;
}
