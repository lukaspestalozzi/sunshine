// My location on the website (LOC-1 to LOC-15, WEB-13): the location button's state machine, the
// position and whether it is fresh, the position updates while the map screen is visible, and the
// notices. Positions come from the browser's geolocation.

export type ButtonState = 'idle' | 'waiting' | 'ready';
export type Access = 'granted' | 'denied' | 'prompt' | 'unknown';

export interface Position {
  lat: number;
  lon: number;
  /** Reported horizontal accuracy in m, or null when not reported. */
  accuracy: number | null;
  receivedAt: number;
  fresh: boolean;
}

export const NOTICE_REFUSED = 'Location access is off for Sunshine.';
export const NOTICE_SWITCHED_OFF = 'Location is switched off.';

/** How long a position stays fresh (LOC-12). */
export const FRESH_MS = 30_000;

export interface LocationHost {
  /** Moves the map so that its centre is this position, at once, keeping the zoom (LOC-13). */
  centreOn(lat: number, lon: number): void;
  /** Shows a location notice (LOC-8, UI-22). */
  notice(text: string): void;
  /** Called whenever the state, the position or its freshness changed. */
  changed(): void;
  /** A fresh position arrived (MAP-5's move for `Start at` = `My location`). */
  firstFresh?(p: Position): void;
}

const GEO_OPTIONS: PositionOptions = { enableHighAccuracy: true, maximumAge: 0 };

export class LocationController {
  state: ButtonState = 'idle';
  position: Position | null = null;
  access: Access = 'unknown';
  private watchId: number | null = null;
  private visible = false;
  private oldTimer: ReturnType<typeof setTimeout> | null = null;
  /** Positions received since launch while visible. */
  freshCount = 0;
  private permission: PermissionStatus | null = null;

  constructor(private readonly host: LocationHost) {}

  private get geo(): Geolocation | null {
    return typeof navigator !== 'undefined' && navigator.geolocation ? navigator.geolocation : null;
  }

  /** Reads the current access without asking (LOC-7). */
  async readAccess(): Promise<Access> {
    try {
      const status = await navigator.permissions.query({ name: 'geolocation' });
      if (this.permission) this.permission.onchange = null;
      this.permission = status;
      status.onchange = () => {
        this.access = status.state as Access;
        if (this.access === 'granted') for (const r of this.grantedWaiters.splice(0)) r();
        this.syncWatch();
        this.host.changed();
      };
      this.access = status.state as Access;
    } catch {
      this.access = 'unknown';
    }
    return this.access;
  }

  /** Pending asks that end when the access becomes allowed (the prompt's answer, LOC-5). */
  private grantedWaiters: (() => void)[] = [];
  private lastStamp: string | null = null;

  /** The device reported its location as switched off (WEB-13: the position unavailable). */
  private locationOff = false;
  /** The first reading of the access at launch is done (and the updates started when allowed). */
  ready = false;

  /** The map screen became visible or hidden (LOC-15, WEB-13). */
  async setVisible(visible: boolean): Promise<void> {
    if (visible === this.visible) return;
    this.visible = visible;
    if (visible) {
      // A fresh position kept while hidden turns old 30 s after the return at the latest (LOC-12).
      if (this.position?.fresh) this.armOld(FRESH_MS);
      await this.readAccess();
      if (!this.visible) {
        this.ready = true;
        return;
      }
      this.syncWatch();
      // One more round trip to the browser, so that the updates are registered before the map
      // screen counts as shown.
      if (this.watchId !== null) await this.readAccess().then(() => this.syncWatch());
      this.ready = true;
      this.host.changed();
      return;
    } else if (this.oldTimer) {
      clearTimeout(this.oldTimer);
      this.oldTimer = null;
    }
    this.syncWatch();
    this.host.changed();
  }

  private syncWatch(): void {
    const want = this.visible && this.access === 'granted';
    if (want && this.watchId === null) this.startWatch();
    else if (!want && this.watchId !== null) this.stopWatch();
  }

  private startWatch(): void {
    const geo = this.geo;
    if (!geo) return;
    this.watchId = geo.watchPosition(
      (p) => this.received(p),
      (e) => this.watchError(e),
      GEO_OPTIONS,
    );
  }

  private stopWatch(): void {
    if (this.watchId !== null) this.geo?.clearWatch(this.watchId);
    this.watchId = null;
  }

  get receiving(): boolean {
    return this.watchId !== null;
  }

  private watchError(e: GeolocationPositionError): void {
    if (e.code === e.POSITION_UNAVAILABLE) this.locationOff = true;
    if (e.code === e.PERMISSION_DENIED) {
      this.access = 'denied';
      this.stopWatch();
      this.state = 'idle';
      this.host.changed();
    }
  }

  private received(p: GeolocationPosition): void {
    if (!this.visible) return;
    // The same position delivered again (same time stamp) is not a new one.
    // Any position, even one delivered again, shows that location is on (LOC-10).
    this.locationOff = false;
    const stamp = `${p.timestamp}/${p.coords.latitude}/${p.coords.longitude}/${p.coords.accuracy}`;
    if (stamp === this.lastStamp) return;
    this.lastStamp = stamp;
    const now = Date.now();
    const acc = p.coords.accuracy;
    this.position = {
      lat: p.coords.latitude,
      lon: p.coords.longitude,
      accuracy: typeof acc === 'number' && Number.isFinite(acc) && acc > 0 ? acc : null,
      receivedAt: now,
      fresh: true,
    };
    this.freshCount++;
    this.state = 'ready';
    this.armOld(FRESH_MS);
    this.host.firstFresh?.(this.position);
    this.host.changed();
  }

  private armOld(ms: number): void {
    if (this.oldTimer) clearTimeout(this.oldTimer);
    this.oldTimer = setTimeout(() => {
      this.oldTimer = null;
      if (!this.position) return;
      this.position = { ...this.position, fresh: false };
      if (this.state === 'ready') this.state = 'idle';
      this.host.changed();
    }, ms);
  }

  /** A tap of the location button (LOC-3 to LOC-10, WEB-13). */
  async tap(): Promise<void> {
    // With access already known to be allowed the button reacts at once (PERF-2); the access is
    // read again in any case (LOC-7).
    if (this.access === 'granted') {
      this.tapWithAccess();
      void this.readAccess().then(() => this.syncWatch());
      return;
    }
    // Asking for a position reads the access and, when it is not decided, asks (LOC-4, LOC-7).
    const answer = await this.ask();
    if (answer === 'granted') {
      this.tapWithAccess();
      return;
    }
    if (answer === 'unavailable') {
      this.switchedOff();
      return;
    }
    // Refused: for good when the browser remembers it (WEB-13, LOC-5); otherwise nothing happens.
    if ((await this.readAccess()) === 'denied') this.refusedForGood();
  }

  /** Asks for access by asking for a position (LOC-4, LOC-6). */
  ask(): Promise<'granted' | 'refused' | 'unavailable'> {
    const geo = this.geo;
    if (!geo) return Promise.resolve('refused');
    return new Promise((resolve) => {
      // Allowed without a position yet: the permission's change answers (no position may come).
      this.grantedWaiters.push(() => {
        this.access = 'granted';
        resolve('granted');
      });
      geo.getCurrentPosition(
        () => {
          this.access = 'granted';
          resolve('granted');
        },
        (e) => {
          if (e.code === e.PERMISSION_DENIED) resolve('refused');
          else {
            this.access = 'granted';
            resolve(e.code === e.POSITION_UNAVAILABLE ? 'unavailable' : 'granted');
          }
        },
        GEO_OPTIONS,
      );
    });
  }

  private refusedForGood(): void {
    this.access = 'denied';
    this.state = 'idle';
    this.host.notice(NOTICE_REFUSED);
    this.host.changed();
  }

  private switchedOff(): void {
    this.state = 'idle';
    this.host.notice(NOTICE_SWITCHED_OFF);
    this.host.changed();
  }

  private tapWithAccess(): void {
    this.syncWatch();
    if (this.locationOff) {
      this.switchedOff();
      return;
    }
    const before = this.state;
    if (before === 'ready' && this.position?.fresh) {
      this.host.centreOn(this.position.lat, this.position.lon);
    } else {
      this.state = before === 'waiting' ? 'idle' : 'waiting';
    }
    this.host.changed();
    // Is location switched off? The browser reports the position as unavailable (WEB-13). Positions
    // themselves arrive through the watch.
    this.geo?.getCurrentPosition(
      () => {},
      (e) => {
        if (e.code === e.POSITION_UNAVAILABLE) this.switchedOff();
        // Access withdrawn meanwhile: refused for good only when the browser remembers the
        // refusal (WEB-13); otherwise the button keeps its state (LOC-3, LOC-5).
        else if (e.code === e.PERMISSION_DENIED) void this.readAccess().then((a) => a === 'denied' && this.refusedForGood());
      },
      { enableHighAccuracy: true, maximumAge: Infinity },
    );
  }
}
