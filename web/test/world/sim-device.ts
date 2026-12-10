/**
 * The simulated device's online state (DOM-29), page visibility (DOM-30) and screen wake lock
 * (SET-7), as the app sees them through its ports. Changes reach the app as the browser's events
 * would: on a task of their own, here a timer of S due at once.
 */
import type { Connectivity as WorldConnectivity } from '../../src/e2e/test-api';
import type { Connectivity, Unsubscribe, Visibility, WakeLockHandle, WakeLockPort } from '../../src/ports/device';
import type { SimClock } from './sim-clock';

class Listeners<T> {
  private readonly set = new Set<(value: T) => void>();
  add(listener: (value: T) => void): Unsubscribe {
    this.set.add(listener);
    return () => this.set.delete(listener);
  }
  fire(clock: SimClock, value: T): void {
    for (const listener of [...this.set]) clock.setTimeout(() => this.set.has(listener) && listener(value), 0);
  }
}

export class SimConnectivity implements Connectivity {
  private readonly listeners = new Listeners<boolean>();

  constructor(
    private readonly clock: SimClock,
    public state: WorldConnectivity,
  ) {}

  /** DOM-29, step 7: a network without internet access is reported as online by the browser. */
  online(): boolean {
    return this.state !== 'offline';
  }

  onChange(listener: (online: boolean) => void): Unsubscribe {
    return this.listeners.add(listener);
  }

  set(state: WorldConnectivity): void {
    const before = this.online();
    this.state = state;
    if (this.online() !== before) this.listeners.fire(this.clock, this.online());
  }
}

export class SimVisibility implements Visibility {
  private readonly listeners = new Listeners<boolean>();

  constructor(
    private readonly clock: SimClock,
    public state: boolean,
  ) {}

  visible(): boolean {
    return this.state;
  }

  onChange(listener: (visible: boolean) => void): Unsubscribe {
    return this.listeners.add(listener);
  }

  set(visible: boolean): void {
    if (visible === this.state) return;
    this.state = visible;
    this.listeners.fire(this.clock, visible);
  }
}

export class SimWakeLock implements WakeLockPort {
  private readonly held = new Set<{ released: boolean; listeners: (() => void)[] }>();

  constructor(
    private readonly clock: SimClock,
    readonly availableNow: boolean,
    private readonly visibility: SimVisibility,
  ) {
    // The browser releases every screen wake lock when the page is hidden.
    visibility.onChange((visible) => {
      if (!visible) for (const lock of [...this.held]) this.release(lock);
    });
  }

  available(): boolean {
    return this.availableNow;
  }

  request(): Promise<WakeLockHandle | null> {
    if (!this.availableNow || !this.visibility.visible()) return Promise.resolve(null);
    const lock = { released: false, listeners: [] as (() => void)[] };
    this.held.add(lock);
    const handle: WakeLockHandle = {
      get released() {
        return lock.released;
      },
      release: () => {
        this.release(lock);
        return Promise.resolve();
      },
      onRelease: (listener) => {
        lock.listeners.push(listener);
      },
    };
    return Promise.resolve(handle);
  }

  isHeld(): boolean {
    return this.held.size > 0;
  }

  private release(lock: { released: boolean; listeners: (() => void)[] }): void {
    if (lock.released) return;
    lock.released = true;
    this.held.delete(lock);
    for (const listener of lock.listeners) this.clock.setTimeout(listener, 0);
  }
}
