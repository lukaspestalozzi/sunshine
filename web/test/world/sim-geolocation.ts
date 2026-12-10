/**
 * The simulated device's location and the browser's geolocation (STEPS.md 4.4, WEB-13): positions
 * only when a step reports one, the browser's prompt and its answers, remembered refusals, the
 * location switch and the compass. Every callback reaches the app on a timer of S due at once, as a
 * browser delivers them on a task of its own.
 */
import type { Access, LatLon, PositionRequest, PromptAnswer } from '../../src/e2e/test-api';
import type { Unsubscribe } from '../../src/ports/device';
import type {
  GeoErrorCode,
  GeoOptions,
  GeoPermission,
  GeoPosition,
  GeolocationPort,
} from '../../src/ports/geolocation';
import type { SimClock } from './sim-clock';

interface Request {
  readonly options: GeoOptions;
  readonly onPosition: (p: GeoPosition) => void;
  readonly onError: (code: GeoErrorCode) => void;
  /** A watch's id; null for a single position. */
  readonly watchId: number | null;
}

export interface LocationState {
  switchedOn: boolean;
  access: Access;
  lastKnown: { at: LatLon; accuracyM: number; receivedAt: number } | null;
  headingDeg: number | null;
}

export class SimGeolocation implements GeolocationPort {
  private readonly watches = new Map<number, Request>();
  /** Single requests waiting for the prompt's answer or for the next position. */
  private waitingForPrompt: Request[] = [];
  private waitingForPosition: Request[] = [];
  private prompt = false;
  private nextWatch = 1;
  private readonly permissionListeners = new Set<(state: GeoPermission) => void>();
  private readonly headingListeners = new Set<(deg: number) => void>();

  constructor(
    private readonly clock: SimClock,
    readonly state: LocationState,
  ) {}

  private later(fn: () => void): void {
    this.clock.setTimeout(fn, 0);
  }

  private permissionState(): GeoPermission {
    if (this.state.access === 'granted') return 'granted';
    return this.state.access === 'refused-for-good' ? 'denied' : 'prompt';
  }

  permission(): Promise<GeoPermission> {
    return Promise.resolve(this.permissionState());
  }

  onPermissionChange(listener: (state: GeoPermission) => void): Unsubscribe {
    this.permissionListeners.add(listener);
    return () => this.permissionListeners.delete(listener);
  }

  getCurrentPosition(options: GeoOptions, onPosition: (p: GeoPosition) => void, onError: (code: GeoErrorCode) => void) {
    this.ask({ options, onPosition, onError, watchId: null });
  }

  watchPosition(options: GeoOptions, onPosition: (p: GeoPosition) => void, onError: (code: GeoErrorCode) => void) {
    const watchId = this.nextWatch++;
    const request: Request = { options, onPosition, onError, watchId };
    this.watches.set(watchId, request);
    this.ask(request);
    return watchId;
  }

  clearWatch(id: number): void {
    this.watches.delete(id);
    this.waitingForPrompt = this.waitingForPrompt.filter((r) => r.watchId !== id);
  }

  onHeading(listener: (deg: number) => void): Unsubscribe {
    this.headingListeners.add(listener);
    const heading = this.state.headingDeg;
    if (heading !== null) this.later(() => this.headingListeners.has(listener) && listener(heading));
    return () => this.headingListeners.delete(listener);
  }

  // --- the world's side -------------------------------------------------------------------------------

  promptOpen(): boolean {
    return this.prompt;
  }

  answerPrompt(answer: PromptAnswer): void {
    if (!this.prompt) throw new Error('no location prompt is open');
    this.prompt = false;
    const waiting = this.waitingForPrompt;
    this.waitingForPrompt = [];
    if (answer === 'allow') {
      this.setAccess('granted');
      for (const request of waiting) this.start(request);
      return;
    }
    // WEB-13: a prompt closed without a decision is a refusal after which the prompt shows again.
    this.setAccess(answer === 'refuse-for-good' ? 'refused-for-good' : 'refused');
    for (const request of waiting) this.later(() => request.onError('denied'));
  }

  setAccess(access: Access): void {
    const before = this.permissionState();
    this.state.access = access;
    const after = this.permissionState();
    if (access !== 'granted') {
      for (const request of [...this.watches.values(), ...this.waitingForPosition]) {
        this.later(() => request.onError('denied'));
      }
      this.waitingForPosition = [];
    }
    if (before !== after) for (const listener of [...this.permissionListeners]) this.later(() => listener(after));
  }

  setSwitch(on: boolean): void {
    this.state.switchedOn = on;
    if (on) return;
    for (const request of [...this.watches.values(), ...this.waitingForPosition]) {
      this.later(() => request.onError('unavailable'));
    }
    this.waitingForPosition = [];
  }

  reportPosition(at: LatLon, accuracyM: number): void {
    const now = this.clock.now();
    this.state.lastKnown = { at, accuracyM, receivedAt: now };
    if (this.state.access !== 'granted' || !this.state.switchedOn) return;
    const position: GeoPosition = { lat: at.lat, lon: at.lon, accuracyM, timestamp: now };
    const waiting = this.waitingForPosition;
    this.waitingForPosition = [];
    for (const request of [...this.watches.values(), ...waiting]) this.later(() => request.onPosition(position));
  }

  reportHeading(deg: number): void {
    this.state.headingDeg = deg;
    for (const listener of [...this.headingListeners]) this.later(() => listener(deg));
  }

  receivingPositions(): boolean {
    return this.watches.size > 0;
  }

  positionRequest(): PositionRequest | null {
    const watches = [...this.watches.values()];
    const latest = watches[watches.length - 1];
    if (latest === undefined) return null;
    const { enableHighAccuracy, maximumAge, timeout } = latest.options;
    return {
      enableHighAccuracy,
      ...(maximumAge === undefined ? {} : { maximumAge }),
      ...(timeout === undefined ? {} : { timeout }),
    };
  }

  // --- the browser's behaviour --------------------------------------------------------------------------

  private ask(request: Request): void {
    switch (this.state.access) {
      case 'granted':
        this.start(request);
        return;
      case 'refused-for-good':
        this.later(() => request.onError('denied'));
        return;
      default:
        // Not decided, or refused without remembering: the browser shows its prompt.
        this.waitingForPrompt.push(request);
        this.prompt = true;
    }
  }

  private start(request: Request): void {
    if (!this.state.switchedOn) {
      this.later(() => request.onError('unavailable'));
      return;
    }
    if (request.watchId !== null) return; // positions arrive as the device reports them
    const last = this.state.lastKnown;
    const maxAge = request.options.maximumAge ?? 0;
    if (last !== null && this.clock.now() - last.receivedAt <= maxAge) {
      const position: GeoPosition = { ...last.at, accuracyM: last.accuracyM, timestamp: last.receivedAt };
      this.later(() => request.onPosition(position));
      return;
    }
    if (request.options.timeout === 0) {
      this.later(() => request.onError('timeout'));
      return;
    }
    this.waitingForPosition.push(request);
  }
}
