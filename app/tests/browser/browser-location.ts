import { expect, type Page } from '@playwright/test';

type State = 'granted' | 'prompt' | 'denied';

/** What the page asked of the browser. */
interface Asked {
  readonly what: 'watch' | 'once' | 'stop';
  readonly at: number;
  /** Whether the user could see the page then. */
  readonly isSeen: boolean;
  readonly options?: PositionOptions;
}

interface Device {
  /** The access, as the browser would say it. */
  state: State;
  /** The dialogs that wait for the user. */
  open: (() => void)[];
  dialogs: number;
  asked: Asked[];
  watches: number;
  /** Answers every question at once with this position. It says nothing by itself, as a device that stands still. */
  still?: Place;
  /** Whether a watch has begun that the user has allowed. */
  isHeard(): boolean;
  report(place: Place): void;
  fail(code: number): void;
  answer(state: State, isKept: boolean): void;
  change(state: State): void;
}

export interface Place {
  readonly lat: number;
  readonly lon: number;
  readonly accuracy?: number;
}

/**
 * The browser's geolocation, as the test makes it up: no engine lets a test answer its dialog, or say that there is no
 * position. The three engines' own is in `my-location.spec.ts`, too.
 */
export class BrowserLocation {
  private readonly page: Page;

  private constructor(page: Page) {
    this.page = page;
  }

  /** Before the page opens. */
  static async of(page: Page, state: State): Promise<BrowserLocation> {
    await page.addInitScript((first) => {
      type Watcher = { got: PositionCallback; failed?: PositionErrorCallback | null };
      const watchers = new Map<number, Watcher>();
      const status = Object.assign(new EventTarget(), { state: first });
      let lastId = 0;
      const positionOf = ({ lat, lon, accuracy = 8 }: Place) =>
        ({ coords: { latitude: lat, longitude: lon, accuracy }, timestamp: Date.now() }) as GeolocationPosition;
      const errorOf = (code: number) => ({ code }) as GeolocationPositionError;
      const note = (what: Asked['what'], options?: PositionOptions) =>
        device.asked.push({ what, at: performance.now(), isSeen: document.visibilityState === 'visible', options });
      const device: Device = {
        state: first,
        open: [],
        dialogs: 0,
        asked: [],
        watches: 0,
        isHeard: () => watchers.size > 0,
        report: (place) => {
          for (const { got } of [...watchers.values()]) got(positionOf(place));
        },
        fail: (code) => {
          for (const { failed } of [...watchers.values()]) failed?.(errorOf(code));
        },
        // Safari allows it for the visit and doesn't say so. The others keep the answer.
        answer: (state, isKept) => {
          device.state = state;
          if (isKept) device.change(state);
          for (const go of device.open.splice(0)) go();
        },
        change: (state) => {
          device.state = state;
          status.state = state;
          status.dispatchEvent(new Event('change'));
        },
      };
      /** Goes on as the user answers, or at once. */
      const whenAllowed = (watcher: Watcher, go: () => void) => {
        const end = () => {
          if (device.state === 'granted') go();
          else watcher.failed?.(errorOf(1));
        };
        if (device.state !== 'prompt') setTimeout(end, 0);
        else {
          device.dialogs++;
          device.open.push(end);
        }
      };
      const giveStill = (watcher: Watcher) => {
        const { still } = device;
        if (still) setTimeout(() => watcher.got(positionOf(still)), 20);
      };
      const geolocation: Geolocation = {
        watchPosition: (got, failed, options) => {
          note('watch', options);
          const id = ++lastId;
          device.watches++;
          const watcher = { got, failed };
          let isStopped = false;
          stops.set(id, () => {
            isStopped = true;
            watchers.delete(id);
            device.watches--;
          });
          whenAllowed(watcher, () => {
            if (isStopped) return;
            watchers.set(id, watcher);
            giveStill(watcher);
          });
          return id;
        },
        getCurrentPosition: (got, failed, options) => {
          note('once', options);
          whenAllowed({ got, failed }, () => giveStill({ got, failed }));
        },
        clearWatch: (id) => {
          note('stop');
          stops.get(id)?.();
          stops.delete(id);
        },
      };
      const stops = new Map<number, () => void>();
      Object.defineProperty(navigator, 'geolocation', { value: geolocation });
      navigator.permissions.query = async () => status as unknown as PermissionStatus;
      Object.assign(window, { device });
    }, state);
    return new BrowserLocation(page);
  }

  /** Until then, the page hears nothing. */
  async isHeard(): Promise<void> {
    await expect.poll(() => this.page.evaluate(() => (window as unknown as { device: Device }).device.isHeard())).toBe(true);
  }

  /** The device is there, and says so as soon as the page watches it. */
  async isAt(place: Place): Promise<void> {
    await this.isHeard();
    await this.page.evaluate((one) => (window as unknown as { device: Device }).device.report(one), place);
  }

  /** The browser has no position. */
  async hasNone(): Promise<void> {
    await this.isHeard();
    await this.page.evaluate(() => (window as unknown as { device: Device }).device.fail(2));
  }

  /** The device says something only when it is asked. */
  async standsAt(place: Place): Promise<void> {
    await this.page.evaluate((one) => {
      (window as unknown as { device: Device }).device.still = one;
    }, place);
  }

  /** The user answers the dialog. `prompt` closes it. */
  answer(state: State, { isKept = true } = {}): Promise<void> {
    return this.page.evaluate(
      ([one, kept]) => (window as unknown as { device: Device }).device.answer(one, kept),
      [state, isKept] as const,
    );
  }

  /** The user changes the access in the browser's own settings. */
  change(state: State): Promise<void> {
    return this.page.evaluate((one) => (window as unknown as { device: Device }).device.change(one), state);
  }

  /** How many dialogs the user has seen, how many watches run, and what the page asked. */
  seen(): Promise<Pick<Device, 'dialogs' | 'watches' | 'asked'>> {
    return this.page.evaluate(() => {
      const { dialogs, watches, asked } = (window as unknown as { device: Device }).device;
      return { dialogs, watches, asked };
    });
  }
}
