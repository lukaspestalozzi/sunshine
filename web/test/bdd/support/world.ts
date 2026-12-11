/**
 * The world of one scenario (STEPS.md 4): the simulated device and servers as the Given steps set
 * them, the app's launches, and everything the steps read. One `ScenarioWorld` per scenario, made
 * by the `world` fixture (fixtures.ts); nothing carries over to another scenario.
 *
 * While the app is not running, the world lives here. A launch hands it to the e2e build as a
 * `WorldAtLaunch` (binding `__sunshineWorldAtLaunch` of the seam contract) and waits until the app
 * is ready; from then until the page is closed or reloaded the page holds the live world (S, the
 * rules, the HTTP cache) and the world steps change it through the seam. Before the page goes, the
 * definitions take its snapshot and its records into the next launch.
 */
import type { Browser, BrowserContext, CDPSession, ElementHandle, Page, TestInfo } from '@playwright/test';
import {
  CONTRACT_VERSION,
  INPUT,
  TEST_API_GLOBAL,
  TILE_BODY_BINDING,
  WORLD_BINDING,
  type AnswerRule,
  type ComputationEvent,
  type Connectivity,
  type HttpCacheEntry,
  type InjectedHorizon,
  type LoggedRequest,
  type MapFrame,
  type SelectedTimeChange,
  type StorageSeed,
  type SunshineTestApi,
  type SyntheticSun,
  type TakenPosition,
  type TerrainSpec,
  type TileBodyRequest,
  type TileKind,
  type TileVersion,
  type WorldAtLaunch,
  type Access,
  type Insets,
  type WorkMeasurement,
  type WorkRequest,
} from '../../../src/e2e/test-api';
import type { BrowserPool, Engine } from './browsers';
import { describeRef, requestMatches } from './requests';
import { cachedTile, tileUrl } from './cache-entry';
import { installHelpersScript, type Box } from './dom';
import {
  AWAIT_REQUEST_MAX_MS,
  CALL_MARGIN_MS,
  DEFAULTS,
  DEFAULT_FONT_PX,
  GESTURE,
  IDLE_LIMIT_MS,
  SIGMA_MS,
} from './limits';
import type { DateValue, Instant, Point as PointParam, RequestRef, Target, TimeValue } from './params';
import { decodePng, type Image } from './png';
import { choosePinch, pinchLayouts, type PinchLayout } from './pinch';
import { tileBody } from './tile-bodies';
import { describeInstant, instantAtOffset, uniqueInstantOf, wallOf, type Wall } from './zone';

export interface XY {
  x: number;
  y: number;
}

type DeviceSettings = {
  width: number;
  height: number;
  insets: Insets;
  landscape: boolean;
  dpr: number;
  textPct: number;
  reducedMotion: boolean;
  dark: boolean;
  hour12: boolean;
  /** BCP 47 language tag of step 49, without the hour cycle. */
  language: string;
  engine: Engine;
  textSpacing: boolean;
  input: 'touch' | 'mouse';
  screenReader: boolean;
};

/** A value the definitions resolve at the launch: an age "received … ago" (steps 28, 36, 207). */
type Ago<T> = T & { agoMs: number };

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

export class ScenarioWorld {
  // --- the device (STEPS.md 4.1) ------------------------------------------------------------------
  readonly dev: DeviceSettings = {
    width: DEFAULTS.window.width,
    height: DEFAULTS.window.height,
    insets: { top: 0, bottom: 0, left: 0, right: 0 },
    landscape: false,
    dpr: 1,
    textPct: 100,
    reducedMotion: false,
    dark: false,
    hour12: false,
    language: 'en-US',
    engine: 'chromium',
    textSpacing: false,
    input: 'touch',
    screenReader: false,
  };

  // --- the world while the app is not running ----------------------------------------------------
  /** S; undefined until fixed by the first launch or the first step that needs it. */
  private s: number | undefined;
  /** The wall-clock time at which S starts (4.1, step 1), in the zone the app will start in. */
  private startWall: Wall = { ...DEFAULTS.start };
  /** The scenario's start: S when it began (5.1). */
  private startS: number | undefined;
  /** Whether S has moved since the start (step 1 is only allowed before). */
  sMoved = false;
  zone: string = DEFAULTS.zone;
  connectivity: Connectivity = 'online';
  rules: AnswerRule[] = [];
  tileVersions: TileVersion[] = [];
  terrain: TerrainSpec = { plain: DEFAULTS.plainM };
  horizons: InjectedHorizon[] = [];
  sun: SyntheticSun | null = null;
  location: {
    switchedOn: boolean;
    access: Access;
    lastKnown: WorldAtLaunch['location']['lastKnown'];
    lastKnownAgo: Ago<{ at: { lat: number; lon: number }; accuracyM: number }> | null;
    headingDeg: number | null;
  } = { switchedOn: true, access: 'not-decided', lastKnown: null, lastKnownAgo: null, headingDeg: null };
  storage: {
    refused: boolean;
    clearBeforeLaunch: boolean;
    failNextRemoval: 'saved-places' | null;
    seed: StorageSeed | null;
    answersAgo: Ago<Omit<NonNullable<StorageSeed['savedAnswers']>[number], 'receivedAt'>>[];
  } = { refused: false, clearBeforeLaunch: false, failNextRemoval: null, seed: null, answersAgo: [] };
  httpCache: HttpCacheEntry[] = [];
  /** Step 207 entries, made at the launch with the world as it then stands. */
  httpCacheAgo: Ago<{ kind: TileKind; key: string; header: string | null }>[] = [];
  wakeLockAvailable = true;
  visible = true;
  /** Steps 55–57: the page is hidden while the app is in the background or the screen is off. */
  background = false;
  screenOff = false;

  // --- the running app ------------------------------------------------------------------------------
  context: BrowserContext | undefined;
  page: Page | undefined;
  cdp: CDPSession | undefined;
  /** The page holds the app with its seam (launched, not closed, not left). */
  running = false;
  launchCount = 0;
  /** The zone the running app started with (DOM-15). */
  launchZone: string | undefined;
  /** The browser's address at the app's launch (step 121). */
  launchUrl: string | undefined;
  private pendingLoad: WorldAtLaunch | undefined;
  private doneRequests: LoggedRequest[] = [];
  private doneComputations: ComputationEvent[] = [];
  private donePositions: TakenPosition[] = [];
  private doneSelected: SelectedTimeChange[] = [];

  // --- what the harness records itself -------------------------------------------------------------
  private readonly failures: string[] = [];
  private reported = 0;
  private seenPageErrors = new Set<string>();
  /** Links opened outside the app (step 111): never loaded. */
  readonly opened: { url: string; newTab: boolean }[] = [];
  /** Every request to the website's own origin (step 243). */
  readonly ownOrigin: { method: string; url: string }[] = [];
  /** Dialogs of the browser itself (alert, confirm, prompt), by the index of the step that saw them. */
  readonly jsDialogs: { step: number; message: string }[] = [];
  stepIndex = 0;
  private checkedLogSeq = new Map<number, number>();

  // --- notes of steps for later steps --------------------------------------------------------------
  readonly notes = new Map<string, { text?: string; bounds?: Box }>();
  /** Step 235: what was drawn around the position dot after the last reported position. */
  dotPatch: { centre: XY; image: Image } | null = null;
  /** Step 249: the selected-time log length and selected time when the last tape fling began. */
  lastFling: { launch: number; afterSeq: number; selectedAtStart: number } | null = null;
  /** Step 238: the frame log length at the start of the map screen's last return from a page. */
  returnFrameSeq: { launch: number; afterSeq: number } | null = null;
  /** Step 194: the timed view of the timing steps. */
  timedView: WorkRequest['view'] | null = null;
  /** Step 195: the measurements by label. */
  readonly measurements = new Map<string, WorkMeasurement>();
  /** Steps 199–201: the case and its result. */
  caseRun: { folder: unknown; result?: unknown } | null = null;
  /** Steps 70–72 and 76: the finger held down. */
  held: { kind: 'map' | 'tape' | 'slider'; at: XY; target?: ElementHandle } | null = null;

  constructor(
    private readonly browsers: BrowserPool,
    readonly testInfo: TestInfo,
    readonly origin: string,
  ) {}

  // === failures (STEPS.md 4.7) ===========================================================================

  /** Records what fails the scenario besides its steps; the step that is running fails with it. */
  fail(message: string): void {
    this.failures.push(message);
  }

  /** Throws the failures recorded since the last report (after each step and at the end). */
  throwNewFailures(): void {
    if (this.failures.length > this.reported) {
      const fresh = this.failures.slice(this.reported);
      this.reported = this.failures.length;
      throw new Error(`the scenario fails (STEPS.md 4.7):\n  ${fresh.join('\n  ')}`);
    }
  }

  // === S and zones ============================================================================================

  /** The scenario's start (5.1), fixing S if it was not yet. */
  start(): number {
    this.fixS();
    return this.startS!;
  }

  /** Fixes S at the start's wall-clock time in the zone the app will start in (4.1, step 1). */
  private fixS(): void {
    if (this.s !== undefined) return;
    this.s = uniqueInstantOf(this.startWall, this.zone, 'the scenario start');
    this.startS = this.s;
  }

  /** Step 1: sets S's start; only before the first launch and before S has moved. */
  setStart(w: Wall, offsetMin: number | undefined): void {
    if (this.launchCount > 0 || this.sMoved)
      throw new Error('step 1 is only allowed before the first launch and before S has moved');
    this.startWall = w;
    if (offsetMin !== undefined) {
      this.s = instantAtOffset(w, offsetMin);
      this.startS = this.s;
    } else {
      this.s = undefined;
      this.startS = undefined;
    }
  }

  /** S now. */
  async now(): Promise<number> {
    if (this.running) return this.seam((api) => api.clock.now(), null);
    this.fixS();
    return this.s!;
  }

  /** The app's zone: the device's zone at the running app's launch; before, the one it will start in. */
  appZone(): string {
    return this.running && this.launchZone ? this.launchZone : this.zone;
  }

  // === the seam ===========================================================================================

  /**
   * Calls the seam in the page: `fn` runs there with the test API and `arg` (its source is sent to
   * the page, so it uses nothing else). Fails after the real-time limit plus a margin when the page
   * does not answer, e.g. when its main thread hangs.
   */
  async seam<R, A>(fn: (api: SunshineTestApi, arg: A) => R | Promise<R>, arg: A, limitMs = IDLE_LIMIT_MS): Promise<R> {
    const page = this.requirePage();
    const call = page.evaluate(
      `(${fn.toString()})(window[${JSON.stringify(TEST_API_GLOBAL)}], ${JSON.stringify(arg) ?? 'undefined'})`,
    ) as Promise<R>;
    let timer: NodeJS.Timeout | undefined;
    const hung = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () =>
          reject(
            new Error(
              `the page did not answer within ${(limitMs + CALL_MARGIN_MS) / 1000} s of real time (STEPS.md 5.5)`,
            ),
          ),
        limitMs + CALL_MARGIN_MS,
      );
    });
    try {
      return await Promise.race([call, hung]);
    } finally {
      clearTimeout(timer);
    }
  }

  requirePage(): Page {
    if (!this.page || !this.running)
      throw new Error('the app is not running: no step has launched it, or it was closed');
    return this.page;
  }

  /** Waits in real time until the app is idle (STEPS.md 5.2). */
  async idle(): Promise<void> {
    if (!this.running) return;
    await this.seam((api, limit) => api.idle(limit), IDLE_LIMIT_MS);
  }

  /** Advances S by `ms` (STEPS.md 5.4). */
  async advance(ms: number): Promise<void> {
    if (ms < 0) throw new Error('S cannot go back');
    if (ms > 0) this.sMoved = true;
    if (!this.running) {
      this.fixS();
      this.s! += ms;
      return;
    }
    await this.seam((api, [d, limit]: [number, number]) => api.clock.advance(d, limit), [ms, IDLE_LIMIT_MS] as [
      number,
      number,
    ]);
  }

  /** Advances S to the instant `t`; fails when S is past it (step 4). */
  async advanceTo(t: number): Promise<void> {
    const now = await this.now();
    if (t < now)
      throw new Error(
        `S is already past ${describeInstant(t, this.appZone())}: it is ${describeInstant(now, this.appZone())}`,
      );
    await this.advance(t - now);
  }

  /** σ (STEPS.md 5.3): after the action, idle, then S + 1 s. */
  async sigma(): Promise<void> {
    if (!this.running) return;
    await this.idle();
    await this.advance(SIGMA_MS);
  }

  /** Step 4 with `{duration} after {request}`: advances S, due instant by due instant, until the
   *  request has been sent, at most 1 h; returns the request. */
  async awaitRequest(ref: RequestRef): Promise<LoggedRequest> {
    const start = await this.now();
    for (;;) {
      const found = this.pick(ref, await this.requests());
      if (found) return found;
      if (!this.running) throw new Error(`${describeRef(ref)} has not been sent, and the app is not running`);
      const limit = start + AWAIT_REQUEST_MAX_MS;
      const next = await this.seam((api, [lim, rt]) => api.clock.advanceToNextDue(lim, rt), [limit, IDLE_LIMIT_MS] as [
        number,
        number,
      ]);
      this.sMoved = true;
      if (next === null) {
        // Nothing is due until the limit: S moves to it; if the request is still not sent, fail.
        await this.advanceTo(limit);
        const late = this.pick(ref, await this.requests());
        if (late) return late;
        throw new Error(`${describeRef(ref)} was not sent within 1 h of S (STEPS.md step 4)`);
      }
    }
  }

  // === launches ===========================================================================================

  /** Steps 51, 52: a launch by the user, a page load in a new tab (WEB-9). */
  async launch(): Promise<void> {
    if (this.running) {
      // A launch while the app runs opens it in a new tab in front (WEB-9): the tab that held it
      // goes to the background, hidden, as a browser hides a tab behind another. It stays open, its
      // simulated clock no longer moves; its records and world carry over to the new launch.
      await this.seam((api) => api.world.setVisible(false), null);
      await this.idle();
      await this.takeSnapshot();
      this.running = false;
      this.cdp = undefined;
    }
    await this.ensureContext();
    this.pendingLoad = this.worldAtLaunch('app');
    this.page = await this.context!.newPage();
    await this.preparePage(this.page);
    await this.loadAndWait(() => this.page!.goto(`${this.origin}/`, { waitUntil: 'commit' }));
    await this.sigma();
  }

  /** Step 53: a launch in the same tab. */
  async reload(): Promise<void> {
    await this.takeSnapshot();
    this.pendingLoad = this.worldAtLaunch('app');
    await this.loadAndWait(() => this.page!.reload({ waitUntil: 'commit' }));
    await this.sigma();
  }

  /** Step 54: the user closes the tab. */
  async close(): Promise<void> {
    await this.takeSnapshot();
    const page = this.page!;
    this.running = false;
    this.page = undefined;
    this.cdp = undefined;
    await page.close();
  }

  /** The timing steps (6.16): a page that runs only the works, without a launch of the app. */
  async ensureWorks(): Promise<void> {
    if (this.running) return;
    await this.ensureContext();
    this.pendingLoad = this.worldAtLaunch('works');
    this.page = await this.context!.newPage();
    await this.preparePage(this.page);
    await this.loadAndWait(() => this.page!.goto(`${this.origin}/`, { waitUntil: 'commit' }));
  }

  /** Loads the page and waits until the seam is installed and the app is ready. */
  private async loadAndWait(load: () => Promise<unknown>): Promise<void> {
    const page = this.page!;
    this.running = false;
    await load();
    try {
      await page.waitForFunction(
        (g) => (window as unknown as Record<string, unknown>)[g] !== undefined,
        TEST_API_GLOBAL,
        {
          timeout: IDLE_LIMIT_MS,
        },
      );
    } catch {
      throw new Error(
        `the page at ${this.origin} did not install the test seam window.${TEST_API_GLOBAL}: is the e2e build served there?`,
      );
    }
    const contract = await page.evaluate(
      (g) => (window as unknown as Record<string, { contract?: number }>)[g]?.contract ?? null,
      TEST_API_GLOBAL,
    );
    if (contract !== CONTRACT_VERSION)
      throw new Error(`the page implements contract ${contract}, not ${CONTRACT_VERSION}`);
    if (this.pendingLoad) throw new Error('the page did not ask for its world (binding __sunshineWorldAtLaunch)');
    this.running = true;
    await this.seam((api) => api.ready, null);
    this.launchUrl = page.url();
  }

  /** The world handed to the page at a launch; resolves the ages of steps 28, 36 and 207. */
  private worldAtLaunch(mode: 'app' | 'works'): WorldAtLaunch {
    this.fixS();
    const now = this.s!;
    this.launchCount += 1;
    this.launchZone = this.zone;
    if (this.location.lastKnownAgo) {
      const l = this.location.lastKnownAgo;
      this.location.lastKnown = { at: l.at, accuracyM: l.accuracyM, receivedAt: now - l.agoMs };
      this.location.lastKnownAgo = null;
    }
    if (this.storage.answersAgo.length > 0) {
      const seed = (this.storage.seed ??= {});
      seed.savedAnswers = [
        ...(seed.savedAnswers ?? []),
        ...this.storage.answersAgo.map(({ agoMs, ...a }) => ({ ...a, receivedAt: now - agoMs })),
      ];
      this.storage.answersAgo = [];
    }
    for (const e of this.httpCacheAgo) {
      this.httpCache = this.httpCache.filter((c) => c.url !== tileUrl(e.kind, e.key));
      this.httpCache.push(cachedTile(e.kind, e.key, e.header, now - e.agoMs, this));
    }
    this.httpCacheAgo = [];
    // A launch by the user brings the app to the foreground; the screen is on.
    this.background = false;
    this.screenOff = false;
    this.visible = true;
    const world: WorldAtLaunch = {
      contract: CONTRACT_VERSION,
      mode,
      launch: this.launchCount,
      now,
      timeZone: this.zone,
      connectivity: this.connectivity,
      rules: this.rules,
      tileVersions: this.tileVersions,
      terrain: this.terrain,
      horizons: this.horizons,
      sun: this.sun,
      location: {
        switchedOn: this.location.switchedOn,
        access: this.location.access,
        lastKnown: this.location.lastKnown,
        headingDeg: this.location.headingDeg,
      },
      storage: {
        refused: this.storage.refused,
        clearBeforeLaunch: this.storage.clearBeforeLaunch,
        failNextRemoval: this.storage.failNextRemoval,
        seed: this.storage.seed,
      },
      httpCache: this.httpCache,
      device: { insets: this.dev.insets, wakeLockAvailable: this.wakeLockAvailable, visible: true },
    };
    // Applied once, at this launch.
    this.storage.seed = null;
    this.storage.clearBeforeLaunch = false;
    return structuredClone(world);
  }

  /** Reads the live world and the records of the running page before it goes. */
  async takeSnapshot(): Promise<void> {
    this.applySnapshot(await this.readSnapshot());
  }

  /**
   * Step 81: runs the browser's back, which may leave the app's document or only go back inside it.
   * The world and the records are read before; they replace the harness's own only when the page
   * left the app (`action` says so), since the seam is gone then.
   */
  async takeSnapshotIfLeaving(action: () => Promise<boolean>): Promise<void> {
    const snap = this.running ? await this.readSnapshot() : null;
    const left = await action();
    if (left && snap) {
      this.applySnapshot(snap);
      this.running = false;
    }
  }

  private async readSnapshot(): Promise<{
    world: WorldAtLaunch;
    requests: LoggedRequest[];
    computations: ComputationEvent[];
    positions: TakenPosition[];
    selected: SelectedTimeChange[];
  }> {
    if (!this.running) throw new Error('the app is not running');
    return {
      world: await this.seam((api) => api.world.snapshot(), null),
      requests: await this.seam((api) => api.net.log(), null),
      computations: await this.seam((api) => api.computations(), null),
      positions: await this.seam((api) => api.world.takenPositions(), null),
      selected: await this.seam((api) => api.tape.selectedTimes(), null),
    };
  }

  private applySnapshot(d: Awaited<ReturnType<ScenarioWorld['readSnapshot']>>): void {
    const snap = d.world;
    this.doneRequests.push(...d.requests);
    this.doneComputations.push(...d.computations);
    this.donePositions.push(...d.positions);
    this.doneSelected.push(...d.selected);
    this.s = snap.now;
    this.zone = snap.timeZone;
    this.connectivity = snap.connectivity;
    this.rules = snap.rules;
    this.tileVersions = snap.tileVersions;
    this.terrain = snap.terrain;
    this.horizons = snap.horizons;
    this.sun = snap.sun;
    this.location = { ...this.location, ...snap.location, lastKnownAgo: null };
    this.storage.refused = snap.storage.refused;
    this.storage.failNextRemoval = snap.storage.failNextRemoval;
    this.httpCache = snap.httpCache;
    this.wakeLockAvailable = snap.device.wakeLockAvailable;
    this.dev.insets = snap.device.insets;
  }

  /** A browser context with the device of the scenario (4.1); created at the first launch. */
  private async ensureContext(): Promise<void> {
    if (this.context) return;
    const d = this.dev;
    let browser: Browser;
    if (d.engine === 'firefox') {
      // Firefox's font size is a preference of the browser (step 46 there).
      const px = (n: number): number => Math.round((n * d.textPct) / 100);
      browser = await this.browsers.get('firefox', {
        'font.size.variable.x-western': px(DEFAULT_FONT_PX.standard),
        'font.size.monospace.x-western': px(DEFAULT_FONT_PX.fixed),
      });
    } else browser = await this.browsers.get(d.engine);
    if (d.engine === 'webkit' && d.textPct !== 100) {
      throw new Error('step 46 cannot set the text size in WebKit: Playwright offers no way to change its font size');
    }
    const ctx = await browser.newContext({
      viewport: { width: d.width, height: d.height },
      deviceScaleFactor: d.dpr,
      hasTouch: d.input === 'touch',
      locale: this.localeTag(),
      timezoneId: this.zone,
      colorScheme: d.dark ? 'dark' : 'light',
      reducedMotion: d.reducedMotion ? 'reduce' : 'no-preference',
      serviceWorkers: 'block',
    });
    this.context = ctx;
    this.contextLocale = this.localeTag();
    await ctx.addInitScript({ content: installHelpersScript });
    if (d.textSpacing) await ctx.addInitScript({ content: TEXT_SPACING_SCRIPT });
    await ctx.addInitScript({ content: NOTIFICATION_PROMPT_SCRIPT });
    await ctx.exposeBinding(WORLD_BINDING, ({ page }) => this.worldForLoad(page));
    await ctx.exposeBinding(TILE_BODY_BINDING, (_src, req: TileBodyRequest) =>
      tileBody(req, { violation: (m) => this.fail(m) }),
    );
    await ctx.route('**/*', async (route) => {
      const req = route.request();
      let url: URL;
      try {
        url = new URL(req.url());
      } catch {
        return route.continue();
      }
      if (url.origin === this.origin) return route.continue();
      // A link opened outside the app (step 111): a navigation of another page, or of the app's
      // own page away from the website. It is recorded and not loaded (STEPS.md 4.2).
      let frame;
      try {
        frame = req.frame();
      } catch {
        frame = undefined;
      }
      if (req.isNavigationRequest() && !frame) {
        // The first navigation of a new tab (a link with target _blank): Playwright gives no frame
        // for it yet. The tab is left open on the aborted load.
        this.opened.push({ url: req.url(), newTab: true });
        await route.abort('aborted');
        return;
      }
      if (req.isNavigationRequest() && frame && frame === frame.page().mainFrame()) {
        const p = frame.page();
        this.opened.push({ url: req.url(), newTab: p !== this.page });
        await route.abort('aborted');
        if (p !== this.page) await p.close().catch(() => undefined);
        return;
      }
      this.fail(
        `a request to ${url.origin} reached the browser's network: every request but the website's own files ` +
          "must go through the app's transport to the simulated servers (TEST-6, STEPS.md 4.7)",
      );
      await route.abort('blockedbyclient');
    });
    ctx.on('request', (r) => {
      if (r.url().startsWith(`${this.origin}/`) || r.url() === this.origin)
        this.ownOrigin.push({ method: r.method(), url: r.url() });
    });
  }

  /** The BCP 47 tag of the device's language with its clock (steps 48, 49): `-u-hc-h23` for the
   *  24-hour clock of 4.1, `-u-hc-h12` for the 12-hour clock. Firefox ignores the hour cycle. */
  localeTag(): string {
    return `${this.dev.language}-u-hc-${this.dev.hour12 ? 'h12' : 'h23'}`;
  }

  /** Per page, before it loads: events, CDP settings of Chromium. */
  private async preparePage(page: Page): Promise<void> {
    page.on('crash', () => this.fail('the page crashed: the app ended unexpectedly (STEPS.md 4.7)'));
    page.on('pageerror', (e) => {
      const m = `an uncaught error in the page: ${e.message}`;
      if (!this.seenPageErrors.has(m)) {
        this.seenPageErrors.add(m);
        this.fail(m);
      }
    });
    page.on('dialog', (d) => {
      this.jsDialogs.push({ step: this.stepIndex, message: `${d.type()}: ${d.message()}` });
      void d.dismiss().catch(() => undefined);
    });
    await page.setViewportSize({ width: this.dev.width, height: this.dev.height });
    if (this.dev.engine === 'chromium') {
      this.cdp = await this.context!.newCDPSession(page);
      await this.applyTextSize();
      if (this.localeTag() !== this.contextLocale) await this.applyLocale();
    }
  }

  /** The locale the context was created with; a later change applies per page (Chromium). */
  private contextLocale: string | undefined;

  /** Steps 48 (12-hour clock) and 49 after the context exists: the locale of the page, through CDP
   *  (Chromium only; Firefox and WebKit take it only when the context is created). */
  async applyLocale(): Promise<void> {
    if (!this.context) return;
    if (!this.cdp) throw new Error('the device language or clock can change after the first launch only in Chromium');
    await this.cdp.send('Emulation.setLocaleOverride', { locale: this.localeTag() });
  }

  /** Steps 55–57: the page is visible only in the foreground with the screen on. */
  async applyVisibility(): Promise<void> {
    this.visible = !this.background && !this.screenOff;
    if (this.running) await this.seam((api, v) => api.world.setVisible(v), this.visible);
  }

  /** Step 46 in Chromium: the browser's font sizes, through CDP. */
  async applyTextSize(): Promise<void> {
    if (!this.cdp) return;
    const px = (n: number): number => Math.round((n * this.dev.textPct) / 100);
    await this.cdp.send('Page.setFontSizes', {
      fontSizes: { standard: px(DEFAULT_FONT_PX.standard), fixed: px(DEFAULT_FONT_PX.fixed) },
    });
  }

  /** The answer of the binding WORLD_BINDING: the world prepared by the launch or reload. */
  private worldForLoad(page: Page): WorldAtLaunch {
    if (page === this.page && this.pendingLoad) {
      const w = this.pendingLoad;
      this.pendingLoad = undefined;
      return w;
    }
    this.fail('the page loaded again without a launch or reload by a step (the app reloaded or navigated itself)');
    return this.worldAtLaunch('app');
  }

  // === records joined over launches =====================================================================

  /** Every request of the scenario, across launches, in order (STEPS.md 6.13). */
  async requests(): Promise<LoggedRequest[]> {
    return [...this.doneRequests, ...(this.running ? await this.seam((api) => api.net.log(), null) : [])];
  }

  async computations(): Promise<ComputationEvent[]> {
    return [...this.doneComputations, ...(this.running ? await this.seam((api) => api.computations(), null) : [])];
  }

  async takenPositions(): Promise<TakenPosition[]> {
    return [...this.donePositions, ...(this.running ? await this.seam((api) => api.world.takenPositions(), null) : [])];
  }

  async selectedTimes(): Promise<SelectedTimeChange[]> {
    return [...this.doneSelected, ...(this.running ? await this.seam((api) => api.tape.selectedTimes(), null) : [])];
  }

  /** The frames of the running launch after `afterSeq` (steps 238–240). */
  async frames(afterSeq = 0): Promise<MapFrame[]> {
    return this.seam((api, a) => api.map.frames(a), afterSeq);
  }

  /** The first or last request that a `{request}` names, or undefined. */
  pick(ref: RequestRef, log: LoggedRequest[]): LoggedRequest | undefined {
    const matching = log.filter((r) => requestMatches(ref, r));
    return ref.which === 'first' ? matching[0] : matching[matching.length - 1];
  }

  // === instants and times ===============================================================================

  /** The instant of S of an `{instant}` (3.2). */
  async instant(i: Instant): Promise<number> {
    if (i.kind === 'elapsed') return this.start() + i.ms;
    if (i.kind === 'datetime') return this.timeOf(i.at.time, i.at.date);
    const r = this.pick(i.request, await this.requests());
    if (!r) throw new Error(`${describeRef(i.request)} has not been sent, so "${i.text}" names no instant`);
    return r.sentAt + i.ms;
  }

  /** The instant of a `{time}` of the app's zone, on `date` or the selected date (3.2). */
  async timeOf(t: TimeValue, date?: DateValue): Promise<number> {
    const d = date ?? (await this.selectedDate());
    const w: Wall = { y: d.y, m: d.m, d: d.d, h: t.h, min: t.min, s: t.s };
    if (t.offsetMin !== undefined) return instantAtOffset(w, t.offsetMin);
    return uniqueInstantOf(w, this.appZone(), t.text);
  }

  /** The selected date: the date of the time at the needle in the app's zone while the app runs
   *  (TIME-11, `#time-tape-needle[data-time]`), else the date of S (TIME-4: a launch selects S). */
  async selectedDate(): Promise<DateValue> {
    const t = this.running ? Number(await this.drawnAttribute('time-tape-needle', 'data-time')) : await this.now();
    const w = wallOf(t, this.appZone());
    return { y: w.y, m: w.m, d: w.d, text: `${w.y}-${String(w.m).padStart(2, '0')}-${String(w.d).padStart(2, '0')}` };
  }

  /** An exposed attribute of the element with that test id (the contract's DRAWN_STATE), read as
   *  the page is now, without waiting; it fails when the element or the attribute is missing. */
  async drawnAttribute(testId: string, attr: string): Promise<string> {
    const v = await this.requirePage().evaluate(
      ([id, a]) => {
        const els = window.__sunshineBddHelpers!.byTestId(id);
        if (els.length !== 1) return { missing: `${els.length} elements carry the test id ${id}` };
        const value = els[0]!.getAttribute(a);
        return value === null ? { missing: `#${id} exposes no ${a} (UI-54)` } : { value };
      },
      [testId, attr] as const,
    );
    if ('missing' in v) throw new Error(v.missing);
    return v.value;
  }

  /** The selected day's steps from `#time-tape-strip[data-steps]` (UI-54). */
  async strip(): Promise<{ start: number; end: number; state: string }[]> {
    const steps = JSON.parse(await this.drawnAttribute('time-tape-strip', 'data-steps')) as [number, number, string][];
    return steps.map(([start, end, state]) => ({ start, end, state }));
  }

  // === texts =================================================================================================

  /** Replaces the placeholders of `{text}` (3.2) that stand for the implementation's values. */
  async resolveText(s: string): Promise<string> {
    let out = s;
    if (out.includes('<origin>')) out = out.replaceAll('<origin>', this.origin);
    if (out.includes('<version>')) out = out.replaceAll('<version>', await this.versionName());
    return out;
  }

  async versionName(): Promise<string> {
    return this.seam((api) => api.app.versionName(), null);
  }

  /** The placeholders of `{text}` (3.2) with their values, for patterns (steps 103, 104). */
  async fixedPlaceholders(text: string): Promise<Record<string, string>> {
    const out: Record<string, string> = {};
    if (text.includes('<origin>')) out['origin'] = this.origin;
    if (text.includes('<version>')) out['version'] = await this.versionName();
    return out;
  }

  // === elements ================================================================================================

  /** The element of a `{target}` (3.2), optionally looked for inside another. Fails when there is
   *  none or the target is not unique (4.7: an action finds no target). */
  async element(t: Target, within?: Target): Promise<ElementHandle<Element>> {
    const page = this.requirePage();
    const w = within ? await this.element(within) : null;
    const h = await page.evaluateHandle(
      ([kind, value, inside]) => window.__sunshineBddHelpers!.find(kind, value, inside as Element | null),
      [t.kind, t.kind === 'id' ? t.id : t.text, w] as const,
    );
    const el = h.asElement();
    if (!el) throw new Error(`${t.raw}: no element`);
    return el as ElementHandle<Element>;
  }

  /** The element's box (getBoundingClientRect) or its visible bounds or touch box (6.11). */
  async bounds(t: Target, kind: 'visible' | 'touch' = 'visible'): Promise<Box> {
    const el = await this.element(t);
    return el.evaluate(
      (e, k) =>
        k === 'touch' ? window.__sunshineBddHelpers!.touchBox(e) : window.__sunshineBddHelpers!.visibleBounds(e),
      kind,
    );
  }

  // === points on the screen (3.5) ========================================================================

  /** The page point of a `{point}`. */
  async point(p: PointParam): Promise<XY> {
    switch (p.kind) {
      case 'crosshair':
        return this.crosshair();
      case 'offset': {
        const c = await this.crosshair();
        return { x: c.x + p.dx, y: c.y + p.dy };
      }
      case 'map':
        return this.seam((api, at) => api.camera.project(at), { lat: p.at.lat, lon: p.at.lon });
      case 'tape': {
        // The middle of the step that holds that time of the selected day.
        const t = await this.timeOf(p.time);
        const step = (await this.strip()).find((s) => t >= s.start && t < s.end);
        if (!step) throw new Error(`no step of the selected day holds ${p.time.text}`);
        const pt = await this.seam((api, m) => api.tape.pointAt(m), (step.start + step.end) / 2);
        if (!pt) throw new Error(`the time tape draws no point for ${p.time.text}`);
        return pt;
      }
      case 'needle': {
        const needle = await this.bounds({ kind: 'id', id: 'time-tape-needle', raw: '#time-tape-needle' });
        const strip = await this.bounds({ kind: 'id', id: 'time-tape-strip', raw: '#time-tape-strip' });
        return { x: needle.x + needle.width / 2 + p.dx, y: strip.y + strip.height / 2 };
      }
      case 'centre': {
        const el = await this.element(p.of);
        const b = await el.evaluate((e) => window.__sunshineBddHelpers!.box(e));
        return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
      }
    }
  }

  /** The crosshair: where the map draws its camera's centre (UI-15). */
  async crosshair(): Promise<XY> {
    return this.seam((api) => {
      const c = api.camera.get();
      return api.camera.project({ lat: c.lat, lon: c.lon });
    }, null);
  }

  // === pointer input =======================================================================================

  /** Chromium's touch input through CDP: several fingers, fractional points (STEPS.md 4.1, step 69). */
  private async touch(type: 'touchStart' | 'touchMove' | 'touchEnd', points: XY[]): Promise<void> {
    if (!this.cdp) throw new Error('touch gestures need Chromium (CDP)');
    await this.cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map((p, id) => ({ x: p.x, y: p.y, id, radiusX: 1, radiusY: 1, force: 1 })),
    });
  }

  /** Whether pointer steps use touch: the default (4.1) in Chromium; after step 47 the mouse. In
   *  Firefox and WebKit only a tap is a touch; other gestures use the mouse (step 216). */
  private usesTouch(): boolean {
    return this.dev.input === 'touch' && this.dev.engine === 'chromium';
  }

  /** A tap (a click after step 47). */
  async tapAt(p: XY): Promise<void> {
    const page = this.requirePage();
    if (this.dev.input === 'touch') {
      if (this.cdp) {
        await this.touch('touchStart', [p]);
        await this.touch('touchEnd', []);
      } else await page.touchscreen.tap(p.x, p.y);
    } else await page.mouse.click(p.x, p.y);
  }

  /** A double tap (a double click after step 47): two taps, real time apart, at the same S. */
  async doubleTapAt(p: XY): Promise<void> {
    if (this.dev.input === 'mouse') return this.requirePage().mouse.dblclick(p.x, p.y);
    await this.tapAt(p);
    await sleep(GESTURE.doubleTapGapMs);
    await this.tapAt(p);
  }

  /** Points from `a` to `b` in steps of at most `step` pt. */
  private path(a: XY, b: XY, step: number): XY[] {
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step));
    return Array.from({ length: n }, (_, i) => ({
      x: a.x + ((b.x - a.x) * (i + 1)) / n,
      y: a.y + ((b.y - a.y) * (i + 1)) / n,
    }));
  }

  /** One drag from `a` to `b`, without a fling: it holds still before the release (`INPUT`). */
  async drag(a: XY, b: XY, opts: { release?: boolean; button?: 'left' | 'right'; ctrl?: boolean } = {}): Promise<void> {
    const release = opts.release ?? true;
    const page = this.requirePage();
    const moves = this.path(a, b, GESTURE.dragStepPt);
    if (this.usesTouch() && !opts.button && !opts.ctrl) {
      await this.touch('touchStart', [a]);
      for (const m of moves) {
        await sleep(GESTURE.moveIntervalMs);
        await this.touch('touchMove', [m]);
      }
      if (release) {
        await sleep(Math.max(GESTURE.holdBeforeReleaseMs, INPUT.dragHoldBeforeReleaseMs));
        await this.touch('touchEnd', []);
      }
    } else {
      if (opts.ctrl) await page.keyboard.down('Control');
      await page.mouse.move(a.x, a.y);
      await page.mouse.down({ button: opts.button ?? 'left' });
      for (const m of moves) {
        await sleep(GESTURE.moveIntervalMs);
        await page.mouse.move(m.x, m.y);
      }
      if (release) {
        await sleep(Math.max(GESTURE.holdBeforeReleaseMs, INPUT.dragHoldBeforeReleaseMs));
        await page.mouse.up({ button: opts.button ?? 'left' });
      }
      if (opts.ctrl) await page.keyboard.up('Control');
    }
  }

  /** Moves a finger (or the mouse) that is held down, then keeps it down (steps 71, 90). */
  async moveHeld(from: XY, to: XY): Promise<void> {
    const page = this.requirePage();
    for (const m of this.path(from, to, GESTURE.dragStepPt)) {
      await sleep(GESTURE.moveIntervalMs);
      if (this.usesTouch()) await this.touch('touchMove', [m]);
      else await page.mouse.move(m.x, m.y);
    }
  }

  /** Lifts the held finger (steps 72, 91), still at least the hold time after its last move. */
  async liftHeld(): Promise<void> {
    await sleep(Math.max(GESTURE.holdBeforeReleaseMs, INPUT.dragHoldBeforeReleaseMs));
    if (this.usesTouch()) await this.touch('touchEnd', []);
    else await this.requirePage().mouse.up();
  }

  /** Puts a finger down at `a` (steps 70, 76, 90). */
  async pressAt(a: XY): Promise<void> {
    if (this.usesTouch()) await this.touch('touchStart', [a]);
    else {
      const page = this.requirePage();
      await page.mouse.move(a.x, a.y);
      await page.mouse.down();
    }
  }

  /** A fling from `a` in the direction (dx, dy) (unit vector): fast moves, released at once. */
  async fling(a: XY, dir: XY, ptPerS: number): Promise<void> {
    const page = this.requirePage();
    const step = Math.max(GESTURE.flingStepPt, (ptPerS * GESTURE.moveIntervalMs * 2) / 1000);
    const pts = Array.from({ length: GESTURE.flingMoves }, (_, i) => ({
      x: a.x + dir.x * step * (i + 1),
      y: a.y + dir.y * step * (i + 1),
    }));
    if (this.usesTouch()) {
      await this.touch('touchStart', [a]);
      for (const p of pts) {
        await sleep(GESTURE.moveIntervalMs);
        await this.touch('touchMove', [p]);
      }
      await this.touch('touchEnd', []);
    } else {
      await page.mouse.move(a.x, a.y);
      await page.mouse.down();
      for (const p of pts) {
        await sleep(GESTURE.moveIntervalMs);
        await page.mouse.move(p.x, p.y);
      }
      await page.mouse.up();
    }
  }

  /** Two fingers moving from `from` to `to` (pairs), held still before the release. */
  async twoFingers(from: [XY, XY], to: [XY, XY], steps = 20): Promise<void> {
    if (!this.usesTouch()) throw new Error('a two-finger gesture needs the emulated touch screen of Chromium');
    await this.touch('touchStart', from);
    for (let i = 1; i <= steps; i += 1) {
      const f = i / steps;
      const lerp = (a: XY, b: XY): XY => ({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f });
      await sleep(GESTURE.moveIntervalMs * 2);
      await this.touch('touchMove', [lerp(from[0], to[0]), lerp(from[1], to[1])]);
    }
    await sleep(Math.max(GESTURE.holdBeforeReleaseMs, INPUT.dragHoldBeforeReleaseMs));
    await this.touch('touchEnd', []);
  }

  /** Which of the points of the layouts a touch (or a wheel) reaches the map at: the element
   *  hit there is the map or inside it, and the point is inside the window (as step 101 hits). */
  private async onMapTest(layouts: PinchLayout[]): Promise<(p: XY) => boolean> {
    const key = (p: XY): string => `${p.x},${p.y}`;
    const pts = new Map<string, XY>();
    for (const l of layouts) for (const [a, b] of l.path) for (const p of [a, b]) pts.set(key(p), p);
    const list = [...pts.values()];
    const hits = await this.requirePage().evaluate((ps) => {
      const map = document.querySelector('[data-testid="map"]');
      return ps.map(({ x, y }) => {
        if (!map || x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return false;
        const h = document.elementFromPoint(x, y);
        return !!h && map.contains(h);
      });
    }, list);
    const result = new Map(list.map((p, i) => [key(p), hits[i]!]));
    return (p) => result.get(key(p)) === true;
  }

  /** A pinch of scale 2^levels about `c` (step 66): two fingers on a line through `c`, their
   *  distance growing or shrinking geometrically, both on the map along their whole path; a
   *  trackpad pinch after step 47, which must lie over the map too. */
  async pinch(c: XY, levels: number): Promise<void> {
    const scale = 2 ** levels;
    if (!this.usesTouch()) {
      const here = await this.onMapTest([{ axis: '', startHalf: 0, endHalf: 0, path: [[c, c]] }]);
      if (!here(c)) throw new Error(`the point (${c.x.toFixed(1)}, ${c.y.toFixed(1)}) of the pinch is not on the map`);
      const total = INPUT.trackpadPinchDeltaYPerLnScale * Math.log(scale);
      const page = this.requirePage();
      await page.mouse.move(c.x, c.y);
      const n = 10;
      if (this.cdp) {
        for (let i = 0; i < n; i += 1) {
          await this.cdp.send('Input.dispatchMouseEvent', {
            type: 'mouseWheel',
            x: c.x,
            y: c.y,
            deltaX: 0,
            deltaY: total / n,
            modifiers: 2,
          });
          await sleep(GESTURE.moveIntervalMs);
        }
      } else {
        await page.keyboard.down('Control');
        for (let i = 0; i < n; i += 1) await page.mouse.wheel(0, total / n);
        await page.keyboard.up('Control');
      }
      return;
    }
    // Both fingers stay on the map along their whole path: floating elements take touches (UI-11).
    const chosen = choosePinch(c, scale, await this.onMapTest(pinchLayouts(c, scale)));
    if ('reason' in chosen) throw new Error(chosen.reason);
    const { path } = chosen.layout;
    await this.touch('touchStart', path[0]!);
    for (let i = 1; i < path.length; i += 1) {
      await sleep(GESTURE.moveIntervalMs * 2);
      await this.touch('touchMove', path[i]!);
    }
    await sleep(Math.max(GESTURE.holdBeforeReleaseMs, INPUT.dragHoldBeforeReleaseMs));
    await this.touch('touchEnd', []);
  }

  /** Mouse wheel notches over a point (step 73): ∓100 per notch (`INPUT`). */
  async wheel(p: XY, notches: number, forward: boolean): Promise<void> {
    const page = this.requirePage();
    await page.mouse.move(p.x, p.y);
    for (let i = 0; i < notches; i += 1) {
      await page.mouse.wheel(0, forward ? -INPUT.wheelNotchDeltaY : INPUT.wheelNotchDeltaY);
      await sleep(GESTURE.moveIntervalMs);
    }
  }

  // === pixels ==================================================================================================

  /** The page's pixels in a box of page px (device pixels at the display's density). */
  async screenshot(clip?: Box): Promise<{ image: Image; dpr: number; origin: XY }> {
    const page = this.requirePage();
    const c = clip ?? { x: 0, y: 0, width: this.dev.width, height: this.dev.height };
    // Whole pixels inside the window.
    const x0 = Math.max(0, Math.floor(c.x));
    const y0 = Math.max(0, Math.floor(c.y));
    const x1 = Math.min(this.dev.width, Math.ceil(c.x + c.width));
    const y1 = Math.min(this.dev.height, Math.ceil(c.y + c.height));
    if (x1 <= x0 || y1 <= y0) throw new Error('the area lies outside the window');
    const png = await page.screenshot({
      clip: { x: x0, y: y0, width: x1 - x0, height: y1 - y0 },
      scale: 'device',
      animations: 'allow',
      caret: 'hide',
    });
    return { image: decodePng(new Uint8Array(png)), dpr: this.dev.dpr, origin: { x: x0, y: y0 } };
  }

  // === after each step ===========================================================================================

  /** STEPS.md 4.7, after each step: errors of the page, requests to other hosts, tiles outside the
   *  pinned sets. Throws what was found. */
  async afterStep(): Promise<void> {
    if (this.running && this.page && !this.page.isClosed()) {
      const errors = await this.seam((api) => api.app.errors(), null);
      for (const e of errors) {
        const m = `an uncaught error in the page: ${e}`;
        if (!this.seenPageErrors.has(m)) {
          this.seenPageErrors.add(m);
          this.fail(m);
        }
      }
      for (const v of await this.seam((api) => api.net.violations(), null)) {
        if (!this.failures.includes(v)) this.fail(v);
      }
      if ('pinned' in this.terrain) await this.checkPinnedRequests(this.terrain.pinned);
    }
    this.throwNewFailures();
  }

  /** 4.7: on real terrain, no elevation tile request outside the scenario's sets, also those that
   *  rules hold or fail and that never reach the tile bodies. */
  private async checkPinnedRequests(sets: string[]): Promise<void> {
    const { pinnedManifest } = await import('./tile-bodies');
    const rows = pinnedManifest().rows;
    const log = await this.seam((api) => api.net.log(), null);
    const from = this.checkedLogSeq.get(this.launchCount) ?? 0;
    for (const r of log) {
      if (r.seq <= from || r.host !== 'tiles.mapterhorn.com') continue;
      const m = /\/(\d+)\/(\d+)\/(\d+)\.webp(?:$|\?)/.exec(r.url);
      const key = m ? `${m[1]}/${m[2]}/${m[3]}` : null;
      const row = key ? rows.get(key) : undefined;
      if (!row || !row.sets.some((s) => sets.includes(s))) {
        const msg = `the app requested ${r.url}, an elevation tile outside the pinned set(s) ${sets.join(', ')} (STEPS.md 4.7)`;
        if (!this.failures.includes(msg)) this.fail(msg);
      }
    }
    if (log.length > 0) this.checkedLogSeq.set(this.launchCount, log[log.length - 1]!.seq);
  }

  /** At the scenario's end: the checks of 4.7 once more, then the browser context goes. */
  async dispose(): Promise<void> {
    try {
      if (this.running && this.page && !this.page.isClosed()) await this.afterStep();
      else this.throwNewFailures();
    } finally {
      await this.context?.close().catch(() => undefined);
    }
  }
}

// --- requests ----------------------------------------------------------------------------------------------

// --- page scripts the definitions add -------------------------------------------------------------------------

/** Step 217: the user style sheet of WCAG 1.4.12, as the definitions inject it: on every element
 *  line height 1.5, spacing after paragraphs 2, letter spacing 0.12 and word spacing 0.16 times
 *  the font size, as user rules that override the page's (!important). */
export const TEXT_SPACING_CSS =
  '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; } ' +
  'p { margin-bottom: 2em !important; }';

export const TEXT_SPACING_SCRIPT = `(() => {
  const add = () => {
    const s = document.createElement('style');
    s.setAttribute('data-sunshine-bdd', 'user-style-sheet');
    s.textContent = ${JSON.stringify(TEXT_SPACING_CSS)};
    (document.head || document.documentElement).appendChild(s);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add, { once: true });
  else add();
})();`;

/** Step 31 for the notification dialog on the web: the browser's notification prompt is open
 *  once the page asks for the permission; it is never answered (no step answers it on the web). */
const NOTIFICATION_PROMPT_SCRIPT = `(() => {
  if (typeof Notification === 'undefined') return;
  const state = { asked: false };
  Object.defineProperty(window, '__sunshineBddNotificationPrompt', { value: state });
  Notification.requestPermission = () => { state.asked = true; return new Promise(() => {}); };
})();`;
