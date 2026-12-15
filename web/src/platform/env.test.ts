import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBusy } from './busy.ts';
import { BACK_FALLBACK_MS, createEnv, type EnvHost } from './env.ts';

type Listener = () => void;

function emitter() {
  const listeners = new Map<string, Listener[]>();
  return {
    addEventListener(type: string, fn: Listener): void {
      listeners.set(type, [...(listeners.get(type) ?? []), fn]);
    },
    emit(type: string): void {
      for (const fn of listeners.get(type) ?? []) fn();
    },
  };
}

function make(
  parts: { geolocation?: boolean; permissions?: 'ok' | 'none' | 'throws'; wakeLock?: 'ok' | 'none' | 'refuses' } = {},
) {
  const win = emitter();
  const doc = { ...emitter(), visibilityState: 'visible' as DocumentVisibilityState };
  const media = { ...emitter(), matches: false };
  const permissionStatus = { ...emitter(), state: 'prompt' as PermissionState };
  const sentinels: (ReturnType<typeof emitter> & { released: boolean; release(): Promise<void> })[] = [];
  const watches = new Map<
    number,
    { onFix: PositionCallback; onError: PositionErrorCallback | null; options: PositionOptions }
  >();
  const timers = new Map<number, { fn: () => void; ms: number }>();
  let ids = 0;
  const state = {
    onLine: true,
    pushed: [] as unknown[],
    backs: 0,
    fetched: [] as string[],
    wasmStatus: 200,
    images: [] as Blob[],
    mediaQueries: [] as string[],
  };
  const navigator: Record<string, unknown> = {
    get onLine() {
      return state.onLine;
    },
  };
  if (parts.geolocation !== false) {
    navigator.geolocation = {
      watchPosition(onFix: PositionCallback, onError: PositionErrorCallback | null, options: PositionOptions): number {
        watches.set(++ids, { onFix, onError, options });
        return ids;
      },
      clearWatch: (id: number) => void watches.delete(id),
    };
  }
  if (parts.permissions !== 'none') {
    navigator.permissions = {
      query(descriptor: { name: string }): Promise<unknown> {
        if (parts.permissions === 'throws') return Promise.reject(new TypeError('not supported'));
        assert.deepEqual(descriptor, { name: 'geolocation' });
        return Promise.resolve(permissionStatus);
      },
    };
  }
  if (parts.wakeLock !== 'none') {
    navigator.wakeLock = {
      request(type: string): Promise<unknown> {
        assert.equal(type, 'screen');
        if (parts.wakeLock === 'refuses') return Promise.reject(new DOMException('no', 'NotAllowedError'));
        const sentinel = {
          ...emitter(),
          released: false,
          release(): Promise<void> {
            sentinel.released = true;
            sentinel.emit('release');
            return Promise.resolve();
          },
        };
        sentinels.push(sentinel);
        return Promise.resolve(sentinel);
      },
    };
  }
  const host = {
    navigator: navigator as unknown as Navigator,
    document: doc as unknown as Document,
    history: {
      pushState: (data: unknown, _unused: string) => void state.pushed.push(data),
      back: () => void state.backs++,
    } as unknown as History,
    matchMedia(query: string): MediaQueryList {
      state.mediaQueries.push(query);
      return media as unknown as MediaQueryList;
    },
    addEventListener: win.addEventListener,
    setTimeout(fn: () => void, ms: number): number {
      timers.set(++ids, { fn, ms });
      return ids;
    },
    clearTimeout: (id: number) => void timers.delete(id),
    createImageBitmap(image: Blob): Promise<ImageBitmap> {
      state.images.push(image);
      return image.size > 0
        ? Promise.resolve({ width: 256, height: 256 } as ImageBitmap)
        : Promise.reject(new DOMException('broken', 'InvalidStateError'));
    },
    fetch(url: string): Promise<Response> {
      state.fetched.push(url);
      // The smallest module: the magic number and the version.
      return Promise.resolve(new Response(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]), { status: state.wasmStatus }));
    },
  } satisfies EnvHost;
  const busy = createBusy();
  return { env: createEnv(busy, host), busy, win, doc, media, permissionStatus, sentinels, watches, timers, state };
}

test('online follows navigator.onLine and its events', () => {
  const { env, win, state } = make();
  const seen: boolean[] = [];
  env.onOnline((online) => seen.push(online));
  assert.equal(env.online(), true);
  state.onLine = false;
  win.emit('offline');
  assert.equal(env.online(), false);
  state.onLine = true;
  win.emit('online');
  assert.deepEqual(seen, [false, true]);
});

test('visible follows the document and its event', () => {
  const { env, doc } = make();
  const seen: boolean[] = [];
  env.onVisible((visible) => seen.push(visible));
  assert.equal(env.visible(), true);
  doc.visibilityState = 'hidden';
  doc.emit('visibilitychange');
  assert.equal(env.visible(), false);
  doc.visibilityState = 'visible';
  doc.emit('visibilitychange');
  assert.deepEqual(seen, [false, true]);
});

test('zone is the zone of the runtime, read when asked', () => {
  const { env } = make();
  const before = process.env.TZ;
  try {
    process.env.TZ = 'America/New_York';
    assert.equal(env.zone(), 'America/New_York');
    process.env.TZ = 'Europe/Zurich';
    assert.equal(env.zone(), 'Europe/Zurich');
  } finally {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  }
});

test('reduced motion follows the media query and its event', () => {
  const { env, media, state } = make();
  const seen: boolean[] = [];
  env.onReducedMotion((on) => seen.push(on));
  assert.equal(env.reducedMotion(), false);
  media.matches = true;
  media.emit('change');
  assert.equal(env.reducedMotion(), true);
  assert.deepEqual(seen, [true]);
  assert.deepEqual(new Set(state.mediaQueries), new Set(['(prefers-reduced-motion: reduce)']));
});

test('watchPosition is the browser watch, with the options as given, until it is stopped', () => {
  const { env, watches } = make();
  const fixes: GeolocationPosition[] = [];
  const errors: GeolocationPositionError[] = [];
  const options = { enableHighAccuracy: true, maximumAge: 0 };
  const watch = env.watchPosition(
    options,
    (p) => fixes.push(p),
    (e) => errors.push(e),
  );
  assert.equal(watches.size, 1);
  const [raw] = [...watches.values()];
  assert.equal(raw?.options, options);
  const fix = { coords: { latitude: 46.6863, longitude: 7.8632, accuracy: 10 }, timestamp: 1 } as GeolocationPosition;
  raw?.onFix(fix);
  raw?.onError?.({ code: 1 } as GeolocationPositionError);
  assert.deepEqual(fixes, [fix]);
  assert.deepEqual(
    errors.map((e) => e.code),
    [1],
  );
  watch.stop();
  assert.equal(watches.size, 0);
});

test('without geolocation a watch reports that the position is unavailable, unless it is stopped first', async () => {
  const { env } = make({ geolocation: false });
  const errors: number[] = [];
  env.watchPosition(
    {},
    () => assert.fail('no fix'),
    (e) => errors.push(e.code === e.POSITION_UNAVAILABLE ? 2 : -1),
  );
  const stopped = env.watchPosition(
    {},
    () => assert.fail('no fix'),
    () => assert.fail('stopped'),
  );
  stopped.stop();
  assert.deepEqual(errors, [], 'not in the calling task');
  await Promise.resolve();
  assert.deepEqual(errors, [2]);
});

test('the location permission is what the browser answers, busy until then, and its changes are told', async () => {
  const { env, busy, permissionStatus } = make();
  const asked = env.locationPermission();
  assert.equal(busy.count(), 1);
  assert.equal(await asked, 'prompt');
  assert.equal(busy.count(), 0);
  const seen: PermissionState[] = [];
  env.onLocationPermission((s) => seen.push(s));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(busy.count(), 0);
  permissionStatus.state = 'granted';
  permissionStatus.emit('change');
  assert.deepEqual(seen, ['granted']);
  assert.equal(await env.locationPermission(), 'granted');
});

test('without the permissions interface, or where it fails, the permission is unsupported', async () => {
  for (const permissions of ['none', 'throws'] as const) {
    const { env, busy } = make({ permissions });
    assert.equal(await env.locationPermission(), 'unsupported', permissions);
    env.onLocationPermission(() => assert.fail('nothing to tell'));
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(busy.count(), 0);
  }
});

test('the wake lock is requested for the screen, tells its release and can be released', async () => {
  const { env, busy, sentinels } = make();
  assert.equal(env.wakeLock.supported, true);
  const asking = env.wakeLock.request();
  assert.equal(busy.count(), 1);
  const lock = await asking;
  assert.ok(lock);
  assert.equal(busy.count(), 0);
  let released = 0;
  lock.onRelease(() => released++);
  // The browser releases it, as it does for a hidden page.
  sentinels[0]?.emit('release');
  assert.equal(released, 1);
  await lock.release();
  assert.equal(sentinels[0]?.released, true);
  assert.equal(busy.count(), 0);
});

test('without a wake lock nothing is supported; a refused request gives null', async () => {
  const none = make({ wakeLock: 'none' });
  assert.equal(none.env.wakeLock.supported, false);
  assert.equal(await none.env.wakeLock.request(), null);
  const refuses = make({ wakeLock: 'refuses' });
  assert.equal(refuses.env.wakeLock.supported, true);
  assert.equal(await refuses.env.wakeLock.request(), null);
  assert.equal(refuses.busy.count(), 0);
});

test('history: push adds an entry without an address; back is busy until the browser has gone back', () => {
  const { env, busy, win, state, timers } = make();
  let pops = 0;
  env.history.onPop(() => pops++);
  env.history.push();
  env.history.push();
  assert.equal(state.pushed.length, 2);
  env.history.back();
  assert.equal(state.backs, 1);
  assert.equal(busy.count(), 1);
  assert.deepEqual(busy.labels(), ['history back']);
  assert.equal(pops, 0);
  win.emit('popstate');
  assert.equal(pops, 1);
  assert.equal(busy.count(), 0);
  assert.equal(timers.size, 0, 'the fallback timer is cleared');

  // The browser's own back is told too.
  win.emit('popstate');
  assert.equal(pops, 2);
  assert.equal(busy.count(), 0);
});

test('history: a back that the browser never answers stops being busy after the fallback time', () => {
  const { env, busy, timers, win } = make();
  env.history.back();
  const [timer] = [...timers.values()];
  assert.equal(timer?.ms, BACK_FALLBACK_MS);
  timer?.fn();
  assert.equal(busy.count(), 0);
  env.history.back();
  env.history.back();
  assert.equal(busy.count(), 2);
  win.emit('popstate');
  assert.equal(busy.count(), 1);
  win.emit('popstate');
  assert.equal(busy.count(), 0);
});

test('decodeImage gives the bytes to the browser with their type, busy until decoded; a broken image rejects', async () => {
  const { env, busy, state } = make();
  const decoding = env.decodeImage(new Uint8Array([1, 2, 3]), 'image/png');
  assert.equal(busy.count(), 1);
  const image = await decoding;
  assert.equal(image.width, 256);
  assert.equal(state.images[0]?.type, 'image/png');
  assert.equal(state.images[0]?.size, 3);
  await assert.rejects(env.decodeImage(new Uint8Array(0), 'image/png'));
  assert.equal(busy.count(), 0);
});

test('wasm loads and compiles the module, busy until then; a missing file rejects', async () => {
  const { env, busy, state } = make();
  const loading = env.wasm('./assets/webp_dec.wasm');
  assert.equal(busy.count(), 1);
  assert.ok((await loading) instanceof WebAssembly.Module);
  assert.deepEqual(state.fetched, ['./assets/webp_dec.wasm']);
  state.wasmStatus = 404;
  await assert.rejects(env.wasm('./assets/missing.wasm'), /404/);
  assert.equal(busy.count(), 0);
});
