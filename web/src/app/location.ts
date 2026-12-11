/**
 * My location in the browser (3.9, WEB-13; architecture section 8): the location button's state, the
 * browser's permission and geolocation, the position dot's fix, and the location notices.
 *
 * Access is the Permissions API's state, read at launch, at each tap, each time the map is shown
 * again and each time the page turns visible (LOC-7), and followed through its change events. Where
 * the browser cannot tell (`unknown`), access counts as allowed once a position or a grant has come
 * in this launch. While access is allowed and the map screen is visible, one `watchPosition` runs
 * (LOC-11, LOC-15, WEB-13); a tap without access asks by starting it, as the browser shows its
 * prompt when the page first asks for a position.
 *
 * Location switched off is what the browser reports as `POSITION_UNAVAILABLE` (WEB-13). A tap acts at
 * once on what is known; when the last word of the running request was "unavailable", the tap first
 * asks the browser again and waits up to OFF_PROBE_MS of S for its answer, so that a tap after the
 * device's location was switched on again still finds it on. An "unavailable" that answers the tap
 * within that time counts as the tap finding location switched off (LOC-3, LOC-10).
 *
 * Environment-free given the ports: S is the clock port, and the browser is the geolocation port.
 * The ages, waits and the rate are durations, on the clock's monotonic time (architecture D64).
 */
import { batch, computed, effect, signal } from '@preact/signals';
import type { ReadonlySignal } from '@preact/signals';
import type { Age, ButtonState, TapFinding } from '../core/location';
import {
  accessFoundWithdrawn,
  ageFrom,
  freshPositionArrived,
  isFresh,
  LAUNCH_STATE,
  msUntilOld,
  pause,
  positionTurnedOld,
  resume,
  tap as tapTransition,
  takeAt,
} from '../core/location';
import { elapsedClock } from '../ports/clock';
import type { Clock, TimerHandle } from '../ports/clock';
import type { GeoErrorCode, GeoOptions, GeoPermission, GeoPosition, GeolocationPort } from '../ports/geolocation';
import type { Probe } from '../ports/probe';
import type { Work } from '../ports/work';
import type { CameraView } from './camera';

/** LOC-5, WEB-13. */
export const ACCESS_OFF_TEXT = 'Location access is off for Sunshine.';
/** LOC-10, WEB-13. */
export const SWITCHED_OFF_TEXT = 'Location is switched off.';
/** LOC-8: a notice stays at least 8 s; 10 s of S here. */
export const NOTICE_MS = 10_000;
/** How long a tap waits for the browser's word on a location reported unavailable before. */
export const OFF_PROBE_MS = 500;

/** LOC-15: the platform's highest accuracy, and positions as they come (no cached one). */
export const WATCH_OPTIONS: GeoOptions = Object.freeze({ enableHighAccuracy: true, maximumAge: 0 });
/** LOC-12: the browser's last known position, whatever its age, without waiting for a new one. */
export const LAST_KNOWN_OPTIONS: GeoOptions = Object.freeze({
  enableHighAccuracy: true,
  maximumAge: Number.POSITIVE_INFINITY,
  timeout: 0,
});
/** A single request that only asks (LOC-6) or only listens for "unavailable" (a tap). */
const SINGLE_OPTIONS: GeoOptions = Object.freeze({ enableHighAccuracy: true, maximumAge: 0 });

/** What the map draws: the position dot with its accuracy circle (LOC-11). */
export interface DrawnFix {
  readonly lat: number;
  readonly lon: number;
  readonly accuracyM: number;
  /** LOC-12. */
  readonly fresh: boolean;
}

export interface LocationNotice {
  readonly text: string;
  /** One more for every notice shown, also for one with the same text (LOC-8: it replaces it). */
  readonly seq: number;
}

export interface Location {
  /** LOC-2. */
  readonly button: ReadonlySignal<ButtonState>;
  /** The position dot; null: none drawn. */
  readonly fix: ReadonlySignal<DrawnFix | null>;
  /** The location notice shown (LOC-8), or null. */
  readonly notice: ReadonlySignal<LocationNotice | null>;
  /** Location access is allowed as last read: SET-8's note shows while `My location` is chosen and it is not. */
  readonly accessAllowed: ReadonlySignal<boolean>;
  /** A tap of the location button (LOC-3); resolves once the tap is handled. */
  tap(): Promise<void>;
  /**
   * LOC-6: the user chose `My location` for `Start at` (also again): asks for access while the
   * browser would still show its prompt. No notice, and the map does not move.
   */
  askFromSettings(): Promise<void>;
}

export interface LocationDeps {
  readonly geolocation: GeolocationPort;
  readonly clock: Clock;
  readonly work: Work;
  readonly probe: Pick<Probe, 'positionTaken'>;
  /** DOM-30, WEB-13: the page is visible. */
  readonly pageVisible: ReadonlySignal<boolean>;
  /** No page (Settings, Search) covers the map screen (LOC-15). */
  readonly mapOnTop: ReadonlySignal<boolean>;
  readonly camera: ReadonlySignal<CameraView>;
  /** LOC-13: shows the map there at once. */
  jumpTo(view: CameraView, byUser: boolean): void;
  /** MAP-5 `My location`: the first fresh position after launch. */
  moveToFirstFix(at: { lat: number; lon: number }): boolean;
}

/** The fix behind the dot: a position with its age, or a last known one (old for good, LOC-12). */
interface Current {
  readonly position: GeoPosition;
  age: Age | null;
}

export function createLocation(deps: LocationDeps): Location {
  const { geolocation, work } = deps;
  const clock = elapsedClock(deps.clock);

  const permission = signal<GeoPermission>('unknown');
  const grantedSeen = signal(false);
  const askingFromButton = signal(false);
  const button = signal<ButtonState>(LAUNCH_STATE);
  const fix = signal<DrawnFix | null>(null);
  const notice = signal<LocationNotice | null>(null);
  const accessAllowed = computed(() => allowedBy(permission.value, grantedSeen.value));
  const mapShown = computed(() => deps.pageVisible.value && deps.mapOnTop.value);

  function allowedBy(state: GeoPermission, seen = grantedSeen.peek()): boolean {
    return state === 'granted' || (state === 'unknown' && seen);
  }

  // --- access ------------------------------------------------------------------------------------

  async function readPermission(): Promise<GeoPermission> {
    let state: GeoPermission;
    try {
      state = await work.track('location: access', geolocation.permission());
    } catch {
      state = 'unknown';
    }
    batch(() => {
      permission.value = state;
      if (state === 'granted') grantedSeen.value = true;
    });
    return state;
  }

  /** LOC-7: access read again; found not allowed, it is found withdrawn (LOC-3). */
  async function refreshAccess(): Promise<GeoPermission> {
    const state = await readPermission();
    if (!allowedBy(state) && !askingFromButton.peek()) withdrawn();
    return state;
  }

  function withdrawn(): void {
    cancelTapChecks();
    batch(() => {
      removeFix();
      button.value = accessFoundWithdrawn(button.peek());
    });
  }

  geolocation.onPermissionChange((state) => {
    batch(() => {
      permission.value = state;
      if (state === 'granted') grantedSeen.value = true;
    });
    if (state === 'granted') {
      if (askingFromButton.peek()) answerAllowed();
      return;
    }
    if (askingFromButton.peek()) {
      // A refusal the browser remembers: refused for good (WEB-13, LOC-5).
      if (state === 'denied') answerRefusedForGood();
      return;
    }
    withdrawn();
  });

  // --- the request for positions -----------------------------------------------------------------

  let watchId: number | null = null;
  let watchGen = 0;
  /** The running request's last word was "unavailable" (no position since). */
  let offSeen = false;

  function startWatch(): void {
    const gen = ++watchGen;
    offSeen = false;
    watchId = geolocation.watchPosition(
      WATCH_OPTIONS,
      (p) => {
        if (gen === watchGen) onWatchPosition(p);
      },
      (code) => {
        if (gen === watchGen) onWatchError(code);
      },
    );
  }

  function stopWatch(): void {
    if (watchId === null) return;
    watchGen++;
    geolocation.clearWatch(watchId);
    watchId = null;
    offSeen = false;
    dropPending();
  }

  /** LOC-15, WEB-13: positions only while the map screen is visible and access is allowed or asked for. */
  function syncWatch(): void {
    const wanted = mapShown.peek() && (accessAllowed.peek() || askingFromButton.peek());
    if (wanted && watchId === null) startWatch();
    else if (!wanted && watchId !== null) stopWatch();
  }

  function onWatchPosition(p: GeoPosition): void {
    offSeen = false;
    // A position proves access, also where the browser's change event has not come (yet).
    if (permission.peek() === 'prompt' || permission.peek() === 'denied') permission.value = 'granted';
    if (askingFromButton.peek()) answerAllowed(false);
    else if (!grantedSeen.peek()) grantedSeen.value = true;
    // A position: location is on, whatever a tap still waits to hear.
    closeOffWindow();
    settleDeferred('on');
    arrive(p);
  }

  function onWatchError(code: GeoErrorCode): void {
    if (code === 'timeout') return;
    if (code === 'unavailable') {
      offSeen = true;
      if (deferred !== null) settleDeferred('switched-off');
      else if (offWindow !== null) {
        closeOffWindow();
        decideTap('switched-off');
      }
      return;
    }
    // Denied: the request ends; it answers an ask, or access was withdrawn.
    const answersTap = offWindow !== null || deferred !== null;
    stopWatch();
    if (askingFromButton.peek()) {
      void answerRefused();
      return;
    }
    withdrawn();
    // Access reads allowed and the browser still refuses (e.g. the system refuses the browser):
    // the tap is answered as refused for good, so that it shows why nothing happens.
    if (answersTap) showNotice(ACCESS_OFF_TEXT);
    void readPermission();
  }

  // --- asking (LOC-4, LOC-5, LOC-6) ---------------------------------------------------------------

  function askFromButton(): void {
    stopWatch();
    askingFromButton.value = true;
    syncWatch();
  }

  /** LOC-5: allowed in the prompt: the tap is handled as a tap with that access. */
  function answerAllowed(withOffWindow = true): void {
    batch(() => {
      grantedSeen.value = true;
      askingFromButton.value = false;
    });
    void tapWithAccess(withOffWindow);
  }

  async function answerRefused(): Promise<void> {
    askingFromButton.value = false;
    const state = await readPermission();
    // WEB-13: a prompt closed or refused without a remembered decision asks again at the next tap,
    // and nothing else happens (LOC-5).
    if (state === 'prompt' || state === 'granted') return;
    answerRefusedForGood();
  }

  function answerRefusedForGood(): void {
    stopWatch();
    askingFromButton.value = false;
    batch(() => {
      button.value = 'idle';
      showNotice(ACCESS_OFF_TEXT);
    });
  }

  let settingsGen = 0;

  async function askFromSettings(): Promise<void> {
    const state = await readPermission();
    // Allowed: nothing to ask. Refused for good: the browser would answer without its prompt, and
    // the Settings page shows its note, not a notice (LOC-6).
    if (allowedBy(state) || state === 'denied') return;
    const gen = ++settingsGen;
    // A single request, so that no updates run while the page covers the map (LOC-15); its
    // position is not used, as the map does not move then (LOC-6).
    geolocation.getCurrentPosition(
      SINGLE_OPTIONS,
      () => {
        if (gen === settingsGen && !grantedSeen.peek()) grantedSeen.value = true;
      },
      (code) => {
        if (gen === settingsGen && code === 'denied') void readPermission();
      },
    );
  }

  // --- taps (LOC-3) ------------------------------------------------------------------------------

  let tapQueue: Promise<void> = Promise.resolve();

  function tap(): Promise<void> {
    const run = () => handleTap();
    tapQueue = tapQueue.then(run, run);
    return tapQueue;
  }

  async function handleTap(): Promise<void> {
    if (!mapShown.peek()) return;
    const state = await readPermission();
    if (allowedBy(state)) {
      await tapWithAccess(true);
      return;
    }
    decideTap('not-allowed');
    if (state === 'denied') {
      // Refused for good: the browser answers at once, without its prompt (LOC-5, WEB-13).
      showNotice(ACCESS_OFF_TEXT);
      return;
    }
    askFromButton();
  }

  function decideTap(finding: TapFinding): void {
    const result = tapTransition(button.peek(), finding);
    batch(() => {
      if (result.removeDot) removeFix();
      button.value = result.next;
      if (result.action === 'switched-off-notice') showNotice(SWITCHED_OFF_TEXT);
      if (result.action === 'centre') centre();
    });
  }

  /** LOC-13: the latest fresh position becomes the map's centre, at once and at the same zoom. */
  function centre(): void {
    if (current === null) return;
    const { lat, lon } = current.position;
    deps.jumpTo({ lat, lon, zoom: deps.camera.peek().zoom }, true);
  }

  /** A tap with access allowed (LOC-3): location on or switched off? */
  function tapWithAccess(withOffWindow: boolean): Promise<void> {
    syncWatch();
    if (offSeen) return askWhetherOff();
    decideTap('on');
    if (withOffWindow) openOffWindow();
    return Promise.resolve();
  }

  /** While open, an "unavailable" of the running request answers the last tap (LOC-10). */
  let offWindow: TimerHandle | null = null;

  function openOffWindow(): void {
    closeOffWindow();
    offWindow = clock.setTimeout(() => {
      offWindow = null;
    }, OFF_PROBE_MS);
  }

  function closeOffWindow(): void {
    if (offWindow !== null) clock.clearTimeout(offWindow);
    offWindow = null;
  }

  /** A tap waiting for the browser's word on location switched off. */
  let deferred: { timer: TimerHandle; done: () => void } | null = null;
  let probeGen = 0;

  function askWhetherOff(): Promise<void> {
    settleDeferred('on');
    const gen = ++probeGen;
    return new Promise<void>((done) => {
      const timer = clock.setTimeout(() => settleDeferred('on'), OFF_PROBE_MS);
      deferred = { timer, done };
      geolocation.getCurrentPosition(
        SINGLE_OPTIONS,
        () => {
          if (gen === probeGen) settleDeferred('on');
        },
        (code) => {
          if (gen === probeGen && code === 'unavailable') settleDeferred('switched-off');
        },
      );
    });
  }

  function settleDeferred(finding: TapFinding | null): void {
    const d = deferred;
    if (d === null) return;
    deferred = null;
    probeGen++;
    clock.clearTimeout(d.timer);
    if (finding !== null) decideTap(finding);
    d.done();
  }

  function cancelTapChecks(): void {
    closeOffWindow();
    settleDeferred(null);
  }

  // --- positions (LOC-11, LOC-12, LOC-15) ---------------------------------------------------------

  let current: Current | null = null;
  let oldTimer: TimerHandle | null = null;
  let lastTakenAt: number | null = null;
  let pending: { position: GeoPosition; arrivedAt: number } | null = null;
  let pendingTimer: TimerHandle | null = null;

  /** LOC-15: at most one position per second; the latest of those that came too soon waits. */
  function arrive(p: GeoPosition): void {
    if (!mapShown.peek()) return;
    const now = clock.now();
    const at = takeAt(lastTakenAt, now);
    if (at <= now) {
      // A waiting position whose timer has not run yet is older than this one: never taken after it.
      dropPending();
      take(p, now);
      return;
    }
    pending = { position: p, arrivedAt: now };
    pendingTimer ??= clock.setTimeout(() => {
      pendingTimer = null;
      const next = pending;
      pending = null;
      if (next !== null && mapShown.peek()) take(next.position, next.arrivedAt);
    }, at - now);
  }

  function dropPending(): void {
    if (pendingTimer !== null) clock.clearTimeout(pendingTimer);
    pendingTimer = null;
    pending = null;
  }

  function take(p: GeoPosition, arrivedAt: number): void {
    const now = clock.now();
    lastTakenAt = now;
    deps.probe.positionTaken({ lat: p.lat, lon: p.lon }, p.accuracyM);
    batch(() => {
      setCurrent(p, ageFrom(arrivedAt, now, deps.pageVisible.peek()));
      button.value = freshPositionArrived(button.peek());
    });
    deps.moveToFirstFix({ lat: p.lat, lon: p.lon });
  }

  function setCurrent(p: GeoPosition, age: Age | null): void {
    current = { position: p, age };
    publishFix();
    scheduleOld();
  }

  function publishFix(): void {
    const c = current;
    if (c === null) {
      fix.value = null;
      return;
    }
    const fresh = c.age !== null && isFresh(c.age, clock.now());
    fix.value = { lat: c.position.lat, lon: c.position.lon, accuracyM: c.position.accuracyM, fresh };
  }

  function removeFix(): void {
    if (oldTimer !== null) clock.clearTimeout(oldTimer);
    oldTimer = null;
    current = null;
    dropPending();
    fix.value = null;
  }

  function scheduleOld(): void {
    if (oldTimer !== null) clock.clearTimeout(oldTimer);
    oldTimer = null;
    const c = current;
    if (c === null || c.age === null) return;
    const ms = msUntilOld(c.age, clock.now());
    if (ms === null) return;
    oldTimer = clock.setTimeout(() => {
      oldTimer = null;
      if (current !== c) return;
      c.age = null;
      batch(() => {
        publishFix();
        button.value = positionTurnedOld(button.peek());
      });
    }, ms);
  }

  let lastKnownGen = 0;

  /** LOC-12, WEB-13: the browser's last known position, drawn old; only where access is granted. */
  function requestLastKnown(): void {
    if (permission.peek() !== 'granted' || !mapShown.peek()) return;
    const gen = ++lastKnownGen;
    geolocation.getCurrentPosition(
      LAST_KNOWN_OPTIONS,
      (p) => {
        if (gen === lastKnownGen) useLastKnown(p);
      },
      () => undefined,
    );
  }

  function useLastKnown(p: GeoPosition): void {
    if (!mapShown.peek() || !accessAllowed.peek()) return;
    const c = current;
    // Only a newer position than the one the app has, and never in place of a fresh one.
    if (c !== null && (c.age !== null || c.position.timestamp >= p.timestamp)) return;
    deps.probe.positionTaken({ lat: p.lat, lon: p.lon }, p.accuracyM);
    setCurrent(p, null);
  }

  // --- visibility (LOC-12, LOC-15, WEB-13) -------------------------------------------------------

  let wasVisible = deps.pageVisible.peek();
  effect(() => {
    const visible = deps.pageVisible.value;
    if (visible === wasVisible) return;
    wasVisible = visible;
    const now = clock.now();
    if (current !== null && current.age !== null) {
      current.age = visible ? resume(current.age, now) : pause(current.age, now);
      scheduleOld();
    }
    // LOC-7: access is read each time the app returns to the foreground (also under a page, SET-8).
    if (visible) void refreshAccess();
  });

  let wasShown = false;
  effect(() => {
    const shown = mapShown.value;
    if (shown === wasShown) return;
    wasShown = shown;
    if (!shown) {
      cancelTapChecks();
      dropPending();
      if (askingFromButton.peek()) askingFromButton.value = false;
      return;
    }
    // The map is shown (launch, return from a page or from the background): access is read, the
    // updates start where it is granted (WEB-13), and the browser's last known position is drawn.
    void refreshAccess().then((state) => {
      if (state === 'granted') requestLastKnown();
    });
  });

  effect(() => {
    void mapShown.value;
    void accessAllowed.value;
    void askingFromButton.value;
    syncWatch();
  });

  // --- notices (LOC-8) ---------------------------------------------------------------------------

  let noticeSeq = 0;
  let noticeTimer: TimerHandle | null = null;

  function showNotice(text: string): void {
    if (noticeTimer !== null) clock.clearTimeout(noticeTimer);
    notice.value = { text, seq: ++noticeSeq };
    noticeTimer = clock.setTimeout(() => {
      noticeTimer = null;
      notice.value = null;
    }, NOTICE_MS);
  }

  return {
    button,
    fix,
    notice,
    accessAllowed,
    tap,
    askFromSettings,
  };
}
