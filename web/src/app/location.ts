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
  private lastAccepted = -Infinity;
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
      if (!this.permission) {
        this.permission = await navigator.permissions.query({ name: 'geolocation' });
        this.permission.onchange = () => {
          this.access = this.permission!.state as Access;
          this.syncWatch();
          this.host.changed();
        };
      }
      this.access = this.permission.state as Access;
    } catch {
      this.access = 'unknown';
    }
    return this.access;
  }

  /** The map screen became visible or hidden (LOC-15, WEB-13). */
  async setVisible(visible: boolean): Promise<void> {
    if (visible === this.visible) return;
    this.visible = visible;
    if (visible) {
      // A fresh position kept while hidden turns old 30 s after the return at the latest (LOC-12).
      if (this.position?.fresh) this.armOld(FRESH_MS);
      await this.readAccess();
      if (!this.visible) return;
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
    if (e.code === e.PERMISSION_DENIED) {
      this.access = 'denied';
      this.stopWatch();
      this.state = 'idle';
      this.host.changed();
    }
  }

  private received(p: GeolocationPosition): void {
    if (!this.visible) return;
    const now = Date.now();
    // At most one position per second (LOC-15).
    if (now - this.lastAccepted < 1000 && this.position?.fresh) return;
    this.lastAccepted = now;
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
    await this.readAccess();
    if (this.access === 'granted') {
      this.tapWithAccess();
      return;
    }
    if (this.access === 'denied') {
      // Refused for good: the browser answers without a prompt (LOC-5).
      this.refusedForGood();
      return;
    }
    // Not allowed yet: ask (the browser's own prompt, LOC-4).
    const answer = await this.ask();
    if (answer === 'granted') {
      this.tapWithAccess();
    } else if (answer === 'unavailable') {
      this.switchedOff();
    } else {
      await this.readAccess();
      if (this.access === 'denied') this.refusedForGood();
      // Refused but not remembered: nothing else happens (LOC-5).
    }
  }

  /** Asks for access by asking for a position (LOC-4, LOC-6). */
  ask(): Promise<'granted' | 'refused' | 'unavailable'> {
    const geo = this.geo;
    if (!geo) return Promise.resolve('refused');
    return new Promise((resolve) => {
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
        else if (e.code === e.PERMISSION_DENIED) this.refusedForGood();
      },
      { enableHighAccuracy: true, maximumAge: Infinity },
    );
  }
}
