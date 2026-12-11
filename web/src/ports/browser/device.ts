/** Production ports of the device and the window: what the browser reports. */
import type {
  Connectivity,
  HistoryPort,
  Platform,
  Unsubscribe,
  Visibility,
  WakeLockHandle,
  WakeLockPort,
  WindowPort,
} from '../device';

function listen(target: EventTarget, type: string, listener: () => void): Unsubscribe {
  target.addEventListener(type, listener);
  return () => target.removeEventListener(type, listener);
}

export const browserConnectivity: Connectivity = {
  online: () => navigator.onLine,
  onChange(listener) {
    const offOnline = listen(window, 'online', () => listener(true));
    const offOffline = listen(window, 'offline', () => listener(false));
    return () => {
      offOnline();
      offOffline();
    };
  },
};

export const browserVisibility: Visibility = {
  visible: () => document.visibilityState === 'visible',
  onChange: (listener) => listen(document, 'visibilitychange', () => listener(document.visibilityState === 'visible')),
};

export const browserWakeLock: WakeLockPort = {
  available: () => 'wakeLock' in navigator,
  async request(): Promise<WakeLockHandle | null> {
    try {
      const sentinel = await navigator.wakeLock.request('screen');
      return {
        get released() {
          return sentinel.released;
        },
        release: () => sentinel.release(),
        onRelease: (listener) => sentinel.addEventListener('release', listener, { once: true }),
      };
    } catch {
      // NotAllowedError: the page is hidden, or a policy or the battery saver refuses.
      return null;
    }
  },
};

export function browserPlatform(versionName: string): Platform {
  // DOM-15: the zone is read once, at launch.
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  return {
    timeZone: () => zone,
    reducedMotion: () => reduced.matches,
    onReducedMotionChange: (listener) => listen(reduced, 'change', () => listener(reduced.matches)),
    versionName,
  };
}

const browserHistory: HistoryPort = {
  push: (state) => window.history.pushState(state, ''),
  replace: (state) => window.history.replaceState(state, ''),
  back: () => window.history.back(),
  go: (delta) => window.history.go(delta),
  state: () => window.history.state as unknown,
  onPop(listener) {
    const handler = (event: PopStateEvent) => listener(event.state);
    window.addEventListener('popstate', handler);
    return () => window.removeEventListener('popstate', handler);
  },
};

export const browserWindow: WindowPort = { history: browserHistory };
