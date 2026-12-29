import { computed, effect, type ReadonlySignal, signal } from '@preact/signals';
import { approximateReach, type Camera, cameraShowing, type Position } from '../core/map';
import { OVERLAY_MIN_ZOOM } from '../core/overlay';
import type { Fix, Locator, Port, Watch } from '../platform/port';
import { settings } from './settings';
import { camera, tapWaits } from './view';

/** A position is fresh for so long after it has come (POS-4). */
const FRESH_MS = 30_000;
/** At most one position counts in this time (POS-5). */
const PERIOD_MS = 1000;
/** After so long without a position, the device is asked for one, once. Asking again and again could disturb its search. */
const PATIENCE_MS = 10_000;
/**
 * An older position is one of before. With approximate access, a phone gives a new one only every 10 (Android) to 15 minutes
 * (iPhone), and what it has until then is its position.
 */
const OLDEST_MS = { precise: FRESH_MS, approximate: 15 * 60_000 } as const;

/** Further out than the overlay shows, the map zooms in to this (POS-6). */
const CLOSE_ZOOM = 13;
/** A position within this needs no correction, and any other one gets it for so long (POS-6). */
const EXACT_M = 100;
const CORRECTION_MS = 30_000;

/** At least 8 s (POS-3). */
const NOTICE_MS = 8000;

/** The user's position on the map (POS-4). */
export interface Dot extends Position {
  /** How far around it the device can be. */
  readonly radiusM: number;
  readonly isFresh: boolean;
}

/** What a tap can have to say (POS-2, SITE-5). */
export type NoticeKind = 'access is off' | 'switched off' | 'approximate' | 'no position';

/** Where the app is: the map can be under a page, and the app behind another one (POS-5). */
interface Surroundings {
  readonly isMapOpen: ReadonlySignal<boolean>;
  readonly isInFront: ReadonlySignal<boolean>;
}

/** The user's location: the button, the dot, the notices, and when the map goes there (section 3.6 of the spec). */
export class MyLocation {
  readonly state: ReadonlySignal<'idle' | 'waiting' | 'ready'>;
  readonly dot = signal<Dot | null>(null);
  readonly notice = signal<{ readonly kind: NoticeKind } | null>(null);

  private readonly port: Pick<Port, 'locator' | 'isReadAloud'>;
  private readonly goTo: (target: Camera) => void;
  /** The wait for a position, by a tap or by the launch. */
  private readonly waiting = signal<{ readonly isByTap: boolean } | null>(null);
  /** The accuracy of the position that the map has gone to, as long as a better one corrects it. */
  private correction: { readonly accuracyM: number; readonly until: number } | null = null;
  /** The map as it was when the wait began, or as the last move has left it. Any other one is the user's. */
  private place = camera.peek();

  private question: ReturnType<Locator['ask']> | null = null;
  private watch: Watch | null = null;
  private latest: Fix | null = null;
  private lastAt = Number.NEGATIVE_INFINITY;
  /** Came too soon after the last one that counted. */
  private held: Fix | null = null;
  private readonly timers = new Map<'held' | 'fresh' | 'patience' | 'notice', ReturnType<typeof setTimeout>>();

  constructor(
    port: Pick<Port, 'locator' | 'isReadAloud' | 'start'>,
    { isMapOpen, isInFront }: Surroundings,
    goTo: (target: Camera) => void,
  ) {
    this.port = port;
    this.goTo = goTo;
    const { access, isOn } = port.locator;
    this.state = computed(() => (this.waiting.value ? 'waiting' : this.dot.value?.isFresh ? 'ready' : 'idle'));
    const canCome = computed(() => isOn.value && access.value !== 'missing');
    const isWatching = computed(() => canCome.value && access.value !== 'unknown' && isMapOpen.value && isInFront.value);
    effect(() => (isWatching.value ? this.follow() : undefined));
    effect(() => {
      if (camera.value !== this.place || tapWaits.value) this.end();
    });
    effect(() => {
      // While the user is asked, the access is still missing.
      if (!isMapOpen.value || !isOn.value || (access.value === 'missing' && !this.question)) this.end();
    });
    effect(() => {
      if (isInFront.value) return;
      this.end();
      this.age();
    });
    effect(() => {
      if (access.value === 'missing') this.dot.value = null;
    });
    if (port.start.isLaunch && settings.startAt.peek() === 'My location' && canCome.peek()) this.wait(false);
  }

  /** A tap on the button (POS-1). */
  tap(): void {
    const { access, isOn } = this.port.locator;
    if (this.waiting.peek()) this.end();
    else if (!isOn.peek()) this.show('switched off');
    else if (access.peek() === 'missing' || access.peek() === 'unknown') void this.ask();
    else this.find();
  }

  /** Asks for the access that `Start at` `My location` needs (POS-2). */
  askForStart(): void {
    if (this.port.locator.access.peek() === 'missing') void this.askOnce();
  }

  closeNotice(): void {
    this.notice.value = null;
  }

  /** A question that is still open is not asked again: its answer counts for both. */
  private askOnce(): ReturnType<Locator['ask']> {
    this.question ??= this.port.locator.ask().finally(() => {
      this.question = null;
    });
    return this.question;
  }

  private async ask(): Promise<void> {
    const question = this.askOnce();
    const wait = this.wait(true);
    const answer = await question;
    if (this.waiting.peek() !== wait) return;
    if (answer === 'allowed') {
      this.sayApproximate();
      return;
    }
    this.end();
    if (answer === 'refused before') this.show('access is off');
  }

  /** Goes to the position that is known, or waits for it. */
  private find(): void {
    if (this.latest && this.dot.peek()?.isFresh) {
      this.correction = null;
      this.go(this.latest);
    } else {
      this.wait(true);
      this.watch?.again();
    }
    this.sayApproximate();
  }

  private sayApproximate(): void {
    if (this.port.locator.access.peek() === 'approximate') this.show('approximate');
  }

  private wait(isByTap: boolean): { readonly isByTap: boolean } {
    const wait = { isByTap };
    this.place = camera.peek();
    this.correction = null;
    this.waiting.value = wait;
    return wait;
  }

  /** Leaves the map to the user. */
  private end(): void {
    this.waiting.value = null;
    this.correction = null;
  }

  private show(kind: NoticeKind): void {
    this.notice.value = { kind };
    // With a screen reader it stays until the user acts.
    if (this.port.isReadAloud.peek()) clearTimeout(this.timers.get('notice'));
    else this.after(NOTICE_MS, 'notice', () => this.closeNotice());
  }

  /** Follows the device until the returned function is called. */
  private follow(): () => void {
    const watch = this.port.locator.watch(
      (fix) => this.take(fix),
      () => this.fail(),
    );
    this.watch = watch;
    return () => {
      watch.stop();
      this.watch = null;
      this.held = null;
      for (const name of ['held', 'patience'] as const) clearTimeout(this.timers.get(name));
    };
  }

  private take(fix: Fix): void {
    const isApproximate = this.port.locator.access.peek() === 'approximate';
    if (fix.ageMs > OLDEST_MS[isApproximate ? 'approximate' : 'precise']) return;
    // The same one again is no new one. Only a wait takes an approximate one again, for it could last ten minutes.
    if (fix.time === this.latest?.time && !(isApproximate && this.waiting.peek())) return;
    const rest = this.lastAt + PERIOD_MS - performance.now();
    if (rest <= 0) {
      this.use(fix);
      return;
    }
    if (!this.held) this.after(rest, 'held', () => this.use(this.held as Fix));
    this.held = fix;
  }

  private use(fix: Fix): void {
    this.held = null;
    this.latest = fix;
    this.lastAt = performance.now();
    const isApproximate = this.port.locator.access.peek() === 'approximate';
    const radiusM = isApproximate ? Math.max(fix.accuracyM, approximateReach(fix)) : fix.accuracyM;
    this.dot.value = { lat: fix.lat, lon: fix.lon, radiusM, isFresh: true };
    this.after(FRESH_MS, 'fresh', () => this.age());
    // A device that stands still may give a position only when it is asked (POS-5).
    this.after(PATIENCE_MS, 'patience', () => this.watch?.again());
    if (this.waiting.peek() || this.isCorrection(fix)) this.go(fix);
  }

  private isCorrection({ accuracyM }: Fix): boolean {
    return this.correction !== null && this.lastAt <= this.correction.until && accuracyM <= this.correction.accuracyM / 2;
  }

  /** Brings the position under the crosshair (POS-6). */
  private go(fix: Fix): void {
    const until = this.correction?.until ?? performance.now() + CORRECTION_MS;
    const { zoom } = camera.peek();
    this.waiting.value = null;
    this.place = cameraShowing(fix, { x: 0, y: 0 }, zoom < OVERLAY_MIN_ZOOM ? CLOSE_ZOOM : zoom);
    this.goTo(this.place);
    this.correction = fix.accuracyM > EXACT_M ? { accuracyM: fix.accuracyM, until } : null;
  }

  /** The browser has no position now (SITE-5). */
  private fail(): void {
    const wait = this.waiting.peek();
    this.end();
    if (wait?.isByTap) this.show('no position');
  }

  private age(): void {
    const dot = this.dot.peek();
    if (dot?.isFresh) this.dot.value = { ...dot, isFresh: false };
  }

  /** Does something later, in place of what this timer had to do. */
  private after(ms: number, name: 'held' | 'fresh' | 'patience' | 'notice', what: () => void): void {
    clearTimeout(this.timers.get(name));
    this.timers.set(name, setTimeout(what, ms));
  }
}
