/**
 * Ports of the device and the browser window: online state (DOM-29), page visibility (DOM-30,
 * WEB-8), the screen wake lock (SET-7), the platform's settings and the window with its history
 * (WEB-9).
 */

export type Unsubscribe = () => void;

/** DOM-29: on the web, online and offline are what the browser reports. */
export interface Connectivity {
  online(): boolean;
  onChange(listener: (online: boolean) => void): Unsubscribe;
}

/** DOM-30, WEB-8: the page is visible, or hidden (the app in the background, the screen off). */
export interface Visibility {
  visible(): boolean;
  onChange(listener: (visible: boolean) => void): Unsubscribe;
}

/** SET-7: the browser's screen wake lock. */
export interface WakeLockPort {
  /** Whether the browser can keep the screen on at all (the entry is hidden otherwise). */
  available(): boolean;
  /** A held lock, or null when the browser refused it. The browser releases it when the page hides. */
  request(): Promise<WakeLockHandle | null>;
}

export interface WakeLockHandle {
  readonly released: boolean;
  release(): Promise<void>;
  /** Called once when the lock ends, by `release()` or by the browser. */
  onRelease(listener: () => void): void;
}

export interface Platform {
  /** The device's time zone at this launch, kept until the next launch (DOM-15). */
  timeZone(): string;
  /** The reduce-motion setting (UI-52). */
  reducedMotion(): boolean;
  onReducedMotionChange(listener: (reduced: boolean) => void): Unsubscribe;
  /** The website's version name (ABOUT-2, WEB-2). */
  readonly versionName: string;
}

/** The entries the app puts into the browser's history (WEB-9); pages have no addresses. */
export interface HistoryPort {
  /** Adds an entry with this state, at the same address. */
  push(state: unknown): void;
  /** Replaces the current entry's state, at the same address. */
  replace(state: unknown): void;
  /** As the browser's back button. */
  back(): void;
  /** Moves `delta` entries through the history, back when negative (as `history.go`). */
  go(delta: number): void;
  state(): unknown;
  /** The browser moved to another entry of this page (back or forward). */
  onPop(listener: (state: unknown) => void): Unsubscribe;
}

export interface WindowPort {
  readonly history: HistoryPort;
}
