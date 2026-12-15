// The location button, the permission, positions and notices (POS-1 to POS-5, SITE-5, VIEW-9
// `My location`, STATE-3; D4.10, D8 decision 3, D9 gap 9).
//
// - Access is the browser's permission `geolocation` (`env.locationPermission`, its `change` event):
//   `granted`; `prompt` while not decided, also after a refusal that the browser does not remember;
//   `denied` for a refusal that it remembers, which counts as refused for good (SITE-5). It is read at
//   the launch and at every return to the front.
// - One request for positions at a time (`env.watchPosition`, the highest accuracy, no cached position,
//   no timeout). It runs while the map screen is visible (no page open, the page not hidden) and access
//   is granted, also without a tap (SITE-5, POS-4); while the button waits; and while the question of
//   `Start at` `My location` waits at the browser's prompt (POS-2). It stops in the background, with the
//   screen off and on every page (POS-5). The app never asks at launch: a request while access is not
//   decided opens the prompt, so it starts only from a tap or from that choice.
// - A position is taken only while the map screen is visible, at most one per second of S: a position
//   that comes less than 1 s after the last one taken is dropped (POS-5), unless the last one is old. Each taken position is recorded
//   for the hook (4.6 item 8). It is fresh for F = 30 s (D8 decision 3), by a timer; when the page is
//   hidden it is old at once, so that after the return it is old until a new one arrives (POS-4).
// - The button (POS-1): idle at launch (STATE-3); a tap moves it from idle to waiting and from waiting
//   back to idle; a fresh position makes it ready from every state; it turns idle when the position gets
//   old. A tap on the ready button centres the map on the latest position at the current zoom, at once.
//   A position that arrives without a tap, or while the button waits, never moves the map.
// - The notices (POS-2, POS-3; web: no approximate notice and no action, SITE-5): a tap while access is
//   refused for good shows `Location access is off for Sunshine.`; a tap while the device's location is
//   switched off (on the web: the request ends with POSITION_UNAVAILABLE, D9 gap 9) shows
//   `Location is switched off.`. A notice stays 8 s, by a timer; a new one replaces the old one. The
//   answer that the user gives at the prompt that a tap opened shows nothing.
// - A withdrawn access (the permission leaves `granted`, a request ends with PERMISSION_DENIED, or the
//   return to the front finds it gone) removes the dot without a notice (POS-2): the browser tells the
//   page of the change when it happens, so it is found before the next tap. A later tap shows the notice
//   of a refusal for good.
// - `Start at` `My location` (VIEW-9): where access is granted at the launch, the first fresh position
//   after the launch moves the map there once, at once and keeping the zoom, unless the camera has moved
//   before (a gesture, a key, a chosen search result: anything but this controller). Otherwise the map
//   stays where it is, silently. Choosing `My location` in Settings asks for access where it is not
//   decided (POS-2); `accessMissing` drives Settings' note.

import { computed, type ReadonlySignal, signal } from '@preact/signals';
import type { AppContext } from '../app/context.ts';
import type { Instant, LatLon } from '../core/types.ts';
import type { PositionWatch, TimerId } from '../platform/types.ts';

export interface Fix {
  readonly position: LatLon;
  readonly accuracyM: number | null;
  readonly receivedAt: Instant;
  readonly fresh: boolean;
}

/** One per notice of POS-2 and POS-3 that the website shows: no approximate notice (SITE-5). */
export type LocationNoticeKind = 'access-off' | 'switched-off';

/** The readable state `icon` of `#location-button` (10.3, LOOK-4). */
export type LocationIcon = 'pulsing' | 'dimmed' | 'steady';

export interface LocationController {
  /** POS-1 */
  readonly button: ReadonlySignal<'idle' | 'waiting' | 'ready'>;
  /** POS-4 */
  readonly fix: ReadonlySignal<Fix | null>;
  readonly notice: ReadonlySignal<{ kind: LocationNoticeKind; text: string } | null>;
  /** `#setting-start-at-note` (POS-2) */
  readonly accessMissing: ReadonlySignal<boolean>;
  tap(): void;
  /** Added by package 28: the button's icon, `pulsing` while it waits, `dimmed` instead under reduced motion,
   *  else `steady` (LOOK-4, 10.3). */
  readonly icon?: ReadonlySignal<LocationIcon>;
}

/** D8 decision 3: a position is fresh for F = 30 s (POS-4: between 20 s and 60 s). */
export const FRESH_MS = 30_000;
/** POS-3: a notice stays at least 8 s. */
export const NOTICE_MS = 8_000;
/** POS-5: at most one position per second. */
export const MIN_INTERVAL_MS = 1_000;
/** POS-5: the highest accuracy; never a position from before the request (POS-4, VIEW-9); no timeout. */
export const WATCH_OPTIONS: Readonly<PositionOptions> = Object.freeze({ enableHighAccuracy: true, maximumAge: 0 });

/** The texts of POS-2, exactly. */
export const NOTICE_TEXTS: Readonly<Record<LocationNoticeKind, string>> = Object.freeze({
  'access-off': 'Location access is off for Sunshine.',
  'switched-off': 'Location is switched off.',
});

const PERMISSION_DENIED = 1;
const POSITION_UNAVAILABLE = 2;

type Access = PermissionState | 'unsupported' | 'unknown';

interface Request {
  readonly id: number;
  /** The access when it was made: `prompt` means that it opened the browser's prompt. */
  readonly madeWith: Access;
  watch: PositionWatch | null;
}

export function createLocationController(ctx: AppContext): LocationController {
  const { clock, env } = ctx.platform;
  const { camera, router, settings, stats } = ctx;

  const button = signal<'idle' | 'waiting' | 'ready'>('idle');
  const fix = signal<Fix | null>(null);
  const notice = signal<{ kind: LocationNoticeKind; text: string } | null>(null);
  const access = signal<Access>('unknown');
  /** Where the browser has no permission interface: whether a request has been refused. */
  const refusedUnknown = signal(false);
  const reduced = signal(env.reducedMotion());
  env.onReducedMotion((on) => {
    reduced.value = on;
  });

  const accessMissing = computed(() => {
    const a = access.value;
    if (a === 'unsupported') return refusedUnknown.value;
    return a !== 'granted';
  });
  const icon = computed<LocationIcon>(() => {
    if (button.value !== 'waiting') return 'steady';
    return reduced.value ? 'dimmed' : 'pulsing';
  });

  let pageVisible = env.visible();
  let onMap = router.page.peek() === 'map';
  const mapShown = (): boolean => pageVisible && onMap;

  let request: Request | null = null;
  let requestSeq = 0;
  /** The question of `Start at` `My location` waits at the prompt (POS-2). */
  let asking = false;
  /** A request ended with PERMISSION_DENIED although access read as granted: no new one until access is read
   *  again, a tap or a return, so that a browser that keeps refusing is not asked in a loop. */
  let blocked = false;
  /** The last request ended with POSITION_UNAVAILABLE and no position came since (D9 gap 9). */
  let unavailable = false;
  /** Where the browser has no permission interface: a position has come, so access is allowed. */
  let allowedUnknown = false;
  let lastTakenAt: Instant | null = null;
  let freshTimer: TimerId | null = null;
  let noticeTimer: TimerId | null = null;

  // --- VIEW-9 `My location` ----------------------------------------------------------------------------
  let startMove = settings.values.peek().startAt === 'my-location';
  const startCamera = camera.camera.peek();
  let ownMove = false;
  camera.camera.subscribe((c) => {
    if (!startMove || ownMove) return;
    if (
      c.zoom !== startCamera.zoom ||
      c.centre.lat !== startCamera.centre.lat ||
      c.centre.lon !== startCamera.centre.lon
    ) {
      startMove = false;
    }
  });
  camera.movedByUser?.subscribe((moved) => {
    if (moved) startMove = false;
  });
  const centreOn = (p: LatLon): void => {
    ownMove = true;
    try {
      camera.jumpTo({ centre: p });
    } finally {
      ownMove = false;
    }
  };

  // --- the request for positions ------------------------------------------------------------------------
  const allowed = (): boolean => {
    const a = access.peek();
    return a === 'granted' || (a === 'unsupported' && allowedUnknown);
  };
  const wanted = (): boolean => {
    if (asking) return true;
    if (!mapShown()) return false;
    if (button.peek() === 'waiting') return true;
    return allowed() && !blocked;
  };

  const stopRequest = (): void => {
    const r = request;
    request = null;
    r?.watch?.stop();
  };
  const startRequest = (): void => {
    stopRequest();
    const r: Request = { id: ++requestSeq, madeWith: access.peek(), watch: null };
    request = r;
    const options: PositionOptions = { ...WATCH_OPTIONS };
    stats.recordPositionRequest(options);
    const watch = env.watchPosition(
      options,
      (p) => {
        if (request === r) onPosition(p);
      },
      (e) => {
        if (request === r) onError(r, e);
      },
    );
    if (request === r) r.watch = watch;
    else watch.stop();
  };
  const reconcile = (): void => {
    if (wanted()) {
      if (request === null) startRequest();
    } else stopRequest();
  };

  // --- the position and its freshness -----------------------------------------------------------------
  const clearFreshTimer = (): void => {
    if (freshTimer !== null) clock.clearTimeout(freshTimer);
    freshTimer = null;
  };
  /** The position gets old: drawn grey, and the ready button turns idle (POS-1, POS-4). */
  const age = (): void => {
    clearFreshTimer();
    const f = fix.peek();
    if (f?.fresh) fix.value = { ...f, fresh: false };
    if (button.peek() === 'ready') button.value = 'idle';
  };
  /** A withdrawn access: the dot goes, without a notice (POS-2). */
  const removeFix = (): void => {
    clearFreshTimer();
    fix.value = null;
    if (button.peek() === 'ready') button.value = 'idle';
  };

  const onPosition = (p: GeolocationPosition): void => {
    if (!mapShown()) return; // POS-5: only while the map screen is visible
    const now = clock.now();
    // POS-5: at most one per second. An old position gives way to the next at once: after a return it is old
    // only until a new one arrives (POS-4), even within a second of the one before the background.
    const old = fix.peek()?.fresh === false;
    if (!old && lastTakenAt !== null && now - lastTakenAt < MIN_INTERVAL_MS) return;
    const lat = p.coords.latitude;
    const lon = p.coords.longitude;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
    const accuracy = p.coords.accuracy;
    const position: LatLon = { lat, lon };
    lastTakenAt = now;
    stats.recordPosition(now, position);
    unavailable = false;
    if (access.peek() === 'unsupported') {
      allowedUnknown = true;
      refusedUnknown.value = false;
    }
    asking = false;
    fix.value = {
      position,
      accuracyM: Number.isFinite(accuracy) && accuracy >= 0 ? accuracy : null,
      receivedAt: now,
      fresh: true,
    };
    button.value = 'ready';
    clearFreshTimer();
    freshTimer = clock.setTimeout(
      () => {
        freshTimer = null;
        age();
      },
      FRESH_MS,
      'position freshness',
    );
    if (startMove) {
      startMove = false;
      centreOn(position);
    }
  };

  const onError = (r: Request, e: GeolocationPositionError): void => {
    if (e.code === PERMISSION_DENIED) {
      // The request has ended.
      request = null;
      r.watch?.stop();
      asking = false;
      const waited = button.peek() === 'waiting';
      if (r.madeWith === 'prompt' || r.madeWith === 'unknown') {
        // The user's answer at the prompt: nothing to show.
        if (waited) button.value = 'idle';
      } else if (r.madeWith === 'unsupported') {
        // No permission interface: a refusal at the prompt and a remembered one look the same.
        refusedUnknown.value = true;
        allowedUnknown = false;
        removeFix();
        if (waited) {
          button.value = 'idle';
          showNotice('access-off');
        }
      } else {
        // Access was granted: it has been withdrawn.
        removeFix();
        if (waited) button.value = 'idle';
        blocked = true;
        readAccess();
      }
      reconcile();
      return;
    }
    if (e.code === POSITION_UNAVAILABLE) {
      unavailable = true;
      if (button.peek() === 'waiting') {
        button.value = 'idle';
        showNotice('switched-off');
      }
      reconcile();
    }
    // TIMEOUT: no timeout is asked for.
  };

  // --- notices ----------------------------------------------------------------------------------------
  const showNotice = (kind: LocationNoticeKind): void => {
    if (noticeTimer !== null) clock.clearTimeout(noticeTimer);
    notice.value = { kind, text: NOTICE_TEXTS[kind] };
    noticeTimer = clock.setTimeout(
      () => {
        noticeTimer = null;
        notice.value = null;
      },
      NOTICE_MS,
      'location notice',
    );
  };

  // --- access -----------------------------------------------------------------------------------------
  const setAccess = (next: PermissionState | 'unsupported'): void => {
    access.value = next;
    blocked = false;
    if (next !== 'prompt') asking = false;
    if (next === 'prompt' || next === 'denied') {
      // Access is missing: no dot. A refusal for good ends every request; a request made with access has
      // ended (withdrawn); one that waits at the prompt goes on.
      removeFix();
      if (next === 'denied' || (request !== null && request.madeWith === 'granted')) {
        stopRequest();
        if (button.peek() === 'waiting') button.value = 'idle';
      }
    }
    reconcile();
  };
  const readAccess = (): void => {
    void env.locationPermission().then(setAccess, () => setAccess('unsupported'));
  };

  // The launch: access as the browser remembers it; positions start without a tap where it was granted
  // (SITE-5). The move of `My location` is made only where access is granted now (VIEW-9).
  void env.locationPermission().then(
    (state) => {
      if (state !== 'granted') startMove = false;
      setAccess(state);
    },
    () => {
      startMove = false;
      setAccess('unsupported');
    },
  );
  env.onLocationPermission((state) => setAccess(state));

  env.onVisible((visible) => {
    pageVisible = visible;
    if (!visible) {
      // The background: the position is old until a new one arrives, and a waiting tap ends (POS-4, POS-5).
      if (button.peek() === 'waiting') button.value = 'idle';
      age();
      stopRequest();
      return;
    }
    blocked = false;
    reconcile();
    readAccess();
  });
  router.page.subscribe((page) => {
    const now = page === 'map';
    if (now === onMap) return;
    onMap = now;
    if (!now && button.peek() === 'waiting') button.value = 'idle';
    reconcile();
  });

  // POS-2: choosing `Start at` `My location` asks for access where it is not decided.
  let startAt = settings.values.peek().startAt;
  settings.values.subscribe((values) => {
    if (values.startAt === startAt) return;
    startAt = values.startAt;
    if (startAt !== 'my-location') return;
    const a = access.peek();
    if (a === 'granted' || a === 'denied' || (a === 'unsupported' && allowedUnknown)) return;
    asking = true;
    reconcile();
  });

  return {
    button,
    fix,
    notice,
    accessMissing,
    icon,
    tap(): void {
      const state = button.peek();
      if (state === 'ready') {
        const f = fix.peek();
        if (f !== null) centreOn(f.position);
        return;
      }
      if (state === 'waiting') {
        button.value = 'idle';
        reconcile();
        return;
      }
      if (access.peek() === 'denied') {
        // Refused for good (a withdrawal to it has already removed the dot, without a notice).
        showNotice('access-off');
        return;
      }
      blocked = false;
      button.value = 'waiting';
      // A new request finds out whether the device's location is still switched off.
      if (unavailable) stopRequest();
      reconcile();
    },
  };
}
