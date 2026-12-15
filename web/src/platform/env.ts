// The browser's state (D5.1): connectivity, visibility, the time zone, reduced motion, location,
// the wake lock, history, image decoding and the decoder's module. The interfaces are used as the
// browser gives them; in a test the harness has put its stand-ins in their place (D5.5).

import type { Busy, Env, PositionWatch, WakeLockHandle } from './types.ts';

/** After this real time `history.back()` counts as done although no entry was left to go back to. */
export const BACK_FALLBACK_MS = 1000;

/** What `Env` uses of the browser: `window`, in the browser. */
export interface EnvHost {
  readonly navigator: Navigator;
  readonly document: Document;
  readonly history: History;
  matchMedia(query: string): MediaQueryList;
  addEventListener(type: string, listener: () => void): void;
  setTimeout(fn: () => void, ms: number): number;
  clearTimeout(id: number): void;
  createImageBitmap(image: Blob): Promise<ImageBitmap>;
  fetch(url: string): Promise<Response>;
}

export function createEnv(busy: Busy, host: EnvHost): Env {
  const reduced = (): MediaQueryList => host.matchMedia('(prefers-reduced-motion: reduce)');
  const popListeners: (() => void)[] = [];
  const backs: (() => void)[] = [];
  let popWired = false;
  let entries = 0;
  const wirePop = (): void => {
    if (popWired) return;
    popWired = true;
    host.addEventListener('popstate', () => {
      backs.shift()?.();
      for (const fn of [...popListeners]) fn();
    });
  };
  const permission = async (): Promise<PermissionStatus | null> => {
    try {
      const permissions = host.navigator.permissions;
      if (!permissions || typeof permissions.query !== 'function') return null;
      return await permissions.query({ name: 'geolocation' });
    } catch {
      return null;
    }
  };

  return {
    online: () => host.navigator.onLine !== false,
    onOnline(fn: (online: boolean) => void): void {
      const tell = (): void => fn(host.navigator.onLine !== false);
      host.addEventListener('online', tell);
      host.addEventListener('offline', tell);
    },
    visible: () => host.document.visibilityState !== 'hidden',
    onVisible(fn: (visible: boolean) => void): void {
      host.document.addEventListener('visibilitychange', () => fn(host.document.visibilityState !== 'hidden'));
    },
    zone: () => new Intl.DateTimeFormat().resolvedOptions().timeZone,
    reducedMotion: () => reduced().matches,
    onReducedMotion(fn: (on: boolean) => void): void {
      const query = reduced();
      query.addEventListener('change', () => fn(query.matches));
    },
    watchPosition(options, onFix, onError): PositionWatch {
      const geolocation = host.navigator.geolocation;
      if (!geolocation) {
        let stopped = false;
        queueMicrotask(() => {
          if (!stopped) onError(unavailable());
        });
        return {
          stop(): void {
            stopped = true;
          },
        };
      }
      const id = geolocation.watchPosition(onFix, onError, options);
      return {
        stop(): void {
          geolocation.clearWatch(id);
        },
      };
    },
    locationPermission(): Promise<PermissionState | 'unsupported'> {
      return busy.during(
        'location permission',
        permission().then((status) => status?.state ?? 'unsupported'),
      );
    },
    onLocationPermission(fn: (state: PermissionState) => void): void {
      void busy.during(
        'location permission',
        permission().then((status) => {
          status?.addEventListener('change', () => fn(status.state));
        }),
      );
    },
    wakeLock: {
      supported: host.navigator.wakeLock !== undefined && host.navigator.wakeLock !== null,
      request(): Promise<WakeLockHandle | null> {
        return busy.during(
          'wake lock',
          (async (): Promise<WakeLockHandle | null> => {
            try {
              const sentinel = await host.navigator.wakeLock.request('screen');
              return {
                release: () =>
                  busy.during(
                    'wake lock',
                    sentinel.release().catch(() => undefined),
                  ),
                onRelease(fn: () => void): void {
                  sentinel.addEventListener('release', () => fn());
                },
              };
            } catch {
              return null;
            }
          })(),
        );
      },
    },
    history: {
      push(): void {
        wirePop();
        entries++;
        host.history.pushState({ sunshine: entries }, '');
      },
      back(): void {
        wirePop();
        // The browser goes back in a later task: busy until `popstate` has come.
        const end = busy.begin('history back');
        let done = false;
        const finish = (): void => {
          if (done) return;
          done = true;
          host.clearTimeout(timer);
          const at = backs.indexOf(finish);
          if (at >= 0) backs.splice(at, 1);
          end();
        };
        const timer = host.setTimeout(finish, BACK_FALLBACK_MS);
        backs.push(finish);
        host.history.back();
      },
      onPop(fn: () => void): void {
        wirePop();
        popListeners.push(fn);
      },
    },
    decodeImage(bytes: Uint8Array, type: string): Promise<ImageBitmap> {
      return busy.during('image', host.createImageBitmap(new Blob([bytes as Uint8Array<ArrayBuffer>], { type })));
    },
    wasm(url: string): Promise<WebAssembly.Module> {
      return busy.during(
        'wasm',
        (async (): Promise<WebAssembly.Module> => {
          const response = await host.fetch(url);
          if (!response.ok) throw new Error(`the module ${url} answered ${response.status}`);
          return WebAssembly.compile(await response.arrayBuffer());
        })(),
      );
    },
  };
}

/** The error of a browser without geolocation, in the form of `GeolocationPositionError`. */
function unavailable(): GeolocationPositionError {
  return {
    code: 2,
    message: 'This browser has no geolocation.',
    PERMISSION_DENIED: 1,
    POSITION_UNAVAILABLE: 2,
    TIMEOUT: 3,
  } as GeolocationPositionError;
}
