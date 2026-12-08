// The simulated world of a scenario (STEPS.md "What every step assumes", TEST-6): the device,
// the clock, the servers, the stored data and the running app. Arrangements before `the app is
// launched` configure the browser context, which is created lazily at the launch; the simulated
// clock is Playwright's page clock, paused, moved only by the steps that say so (with the browser's
// CSS animations driven through the DevTools Animation domain); the servers are the local
// simulated servers of servers.ts, reached behind the browser's HTTP cache. Part of the step
// definitions (trust-critical, PROJ-3).

import type { Browser, BrowserContext, CDPSession, Page, Request, TestInfo } from '@playwright/test';
import { NET3_HOSTS, NetworkSim, photonFeature } from './network';
import type { ServerInfo } from './servers';
import { simInit, stateScript, type HorizonOverride, type SimState } from './sim-script';
import { readElement, pageTick, type ElementInfo } from './dom';
import { instantOfDateTime } from './time';

export const SETTINGS_KEY = 'sunshine.settings';
export const LAST_VIEW_KEY = 'sunshine.lastView';
export const PLACES_KEY = 'sunshine.places';
export const ANSWERS_KEY = 'sunshine.answers';

export const SETTLE_LIMIT_MS = 120_000;
export const LONG_LIMIT_MS = 600_000;
const LAUNCH_LIMIT_MS = 60_000;

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export class StepError extends Error {}

/** A request the page started, as the browser reports it (also when its cache answers it). */
export interface PageRequest {
  url: string;
  host: string;
  method: string;
  sentAt: number;
  headers: Promise<Record<string, string>>;
  body: string | null;
  finished: boolean;
  failed: string | null;
  fromApp: boolean;
  request: Request;
  /** The simulated servers have received it (its start time gave theirs). */
  reached?: boolean;
}

interface Anim {
  t: number;
  end: number;
}

type Access = 'prompt' | 'granted' | 'denied';
interface Position {
  lat: number;
  lon: number;
  accuracy: number | null;
  timestamp: number;
}

export interface Activity {
  computing: boolean;
  backgroundDay: boolean;
  agreementCheck: boolean;
  /** A request limit (WEB-22) holds a request back: it starts when the clock reaches its time. */
  held: boolean;
  mapHeld: boolean;
}

export class World {
  // ---- the device ---------------------------------------------------------------------------
  timezone = 'Europe/Zurich';
  /** The zone the app started with (DOM-15): times shown are in it. */
  launchZone = 'Europe/Zurich';
  locale = 'en-US';
  hour12 = false;
  viewport = { width: 400, height: 850 };
  insets = { top: 0, bottom: 0, left: 0, right: 0 };
  dpr = 2;
  textPercent = 100;
  reducedMotion = false;
  dark = false;
  state: SimState = {
    hardwareConcurrency: 8,
    online: true,
    storageRefused: false,
    placesLocked: false,
    wakeLockMissing: false,
    textSpacing: false,
    appConfig: { versionName: null, screenReader: false, horizon: null },
  };
  /** Device online but without internet access: the browser reports online, requests fail. */
  noInternet = false;

  // ---- the clock ----------------------------------------------------------------------------
  simNow = instantOfDateTime('2025-12-21 12:00 UTC+1', 'Europe/Zurich');
  /** Where request times count from (`the recorded requests are cleared`, or the first launch). */
  requestBase: number | null = null;
  private waiters: { at: number; resolve: () => void }[] = [];

  // ---- location -----------------------------------------------------------------------------
  access: Access = 'prompt';
  dialogAnswers: string[] = [];
  dialogsShown = 0;
  locationOn = true;
  position: Position | null = null;
  private watches = new Set<number>();
  private pendingGeo = new Set<number>();

  // ---- stored data --------------------------------------------------------------------------
  /** Writes to the site's storage, made at the next launch (or at once when a page runs). */
  private storageWrites: (() => Record<string, string | null>)[] = [];

  // ---- records ------------------------------------------------------------------------------
  net: NetworkSim;
  requests: PageRequest[] = [];
  links: string[] = [];
  violations: string[] = [];
  pageErrors: string[] = [];
  marks: { name: string; requestIndex: number; at: number }[] = [];
  elevationReadBase = 0;
  private elevationReadsClosed = 0;
  gestureWindows: [number, number][] = [];
  caseName: string | null = null;
  caseFailures: string[] | null = null;

  // ---- the running app ----------------------------------------------------------------------
  context: BrowserContext | null = null;
  page: Page | null = null;
  cdp: CDPSession | null = null;
  private anims = new Map<string, Anim>();
  private appNavigations = 0;
  /** Tabs the steps open on the site to write and read its storage; their requests are not the app's. */
  private helperPages = new WeakSet<Page>();
  private appUrl: string | null = null;

  constructor(
    readonly browser: Browser,
    readonly server: ServerInfo,
    readonly baseURL: string,
    readonly testInfo: TestInfo,
  ) {
    this.net = new NetworkSim({
      now: () => this.pageNow,
      startOf: (url) => this.startOf(url),
      until: (at) => this.until(at),
      violation: (t) => this.violations.push(t),
    });
    server.setHandler((req, res) => this.net.handle(req, res));
  }

  get origin(): string {
    return new URL(this.baseURL).origin;
  }

  // ===========================================================================================
  // Context and launch

  private contextOptions() {
    const locale = this.hour12 ? `${this.locale}-u-hc-h12` : this.locale;
    return {
      baseURL: this.baseURL,
      viewport: { ...this.viewport },
      screen: { ...this.viewport },
      deviceScaleFactor: this.dpr,
      hasTouch: true,
      isMobile: false,
      locale,
      colorScheme: (this.dark ? 'dark' : 'light') as 'dark' | 'light',
      reducedMotion: (this.reducedMotion ? 'reduce' : 'no-preference') as 'reduce' | 'no-preference',
      serviceWorkers: 'block' as const,
    };
  }

  private async ensureContext(): Promise<BrowserContext> {
    if (this.context) return this.context;
    const ctx = await this.browser.newContext(this.contextOptions());
    this.context = ctx;
    this.anims.clear();
    if (this.requestBase === null) this.requestBase = this.simNow;
    this.noteClock();
    await ctx.exposeBinding('__sunshineSimCall', (source, op: string, arg: any) => this.simCall(source.page, op, arg));
    await ctx.exposeBinding('__sunshineTestMark', (_source, name: string) => {
      this.marks.push({ name: String(name), requestIndex: this.requests.length, at: this.simNow });
    });
    await ctx.addInitScript(simInit);
    await this.pushState();
    await ctx.clock.install({ time: this.simNow });
    await ctx.clock.pauseAt(this.simNow);
    ctx.on('request', (r) => this.onRequest(r));
    ctx.on('requestfinished', (r) => this.onRequestEnd(r, null));
    ctx.on('requestfailed', (r) => this.onRequestEnd(r, r.failure()?.errorText ?? 'failed'));
    return ctx;
  }

  /** Makes the simulated device's state the state of documents created from now on, and of the page. */
  async pushState(): Promise<void> {
    if (!this.context) return;
    const s = { ...this.state, appConfig: { ...this.state.appConfig } };
    await this.context.addInitScript(stateScript(s));
    if (this.page && !this.page.isClosed()) {
      await this.page.evaluate((st) => {
        (window as any).__sunshineSimState = st;
        const cfg = (window as any).__SUNSHINE_TEST_CONFIG__;
        if (cfg) Object.assign(cfg, st.appConfig);
        else (window as any).__SUNSHINE_TEST_CONFIG__ = st.appConfig;
      }, s);
    }
  }

  setHorizon(h: HorizonOverride | null): Promise<void> {
    this.state.appConfig.horizon = h;
    return this.pushState();
  }

  private onRequest(r: Request): void {
    let page: Page | null = null;
    let frameKnown = true;
    try {
      page = r.frame().page();
    } catch {
      // A worker's request has no frame (the app's); so has the first navigation of a new tab.
      frameKnown = false;
    }
    if (page && this.helperPages.has(page)) return;
    const url = r.url();
    const isLink = frameKnown ? page !== this.page : r.isNavigationRequest();
    const fromApp = !isLink;
    if (isLink) {
      if (r.isNavigationRequest() && /^https?:/.test(url)) this.links.push(url);
      return;
    }
    if (!/^https?:/.test(url)) return;
    const u = new URL(url);
    const rec: PageRequest = {
      url,
      host: u.hostname,
      method: r.method(),
      sentAt: this.simAt(r.timing().startTime),
      headers: r.allHeaders().catch(() => r.headers()),
      body: r.postData(),
      finished: false,
      failed: null,
      fromApp,
      request: r,
    };
    this.requests.push(rec);
    if (u.origin !== this.origin && !NET3_HOSTS.includes(u.hostname)) {
      this.violations.push(`request to a server outside NET-3 and the website's origin: ${url}`);
    }
    if (frameKnown && r.isNavigationRequest() && r.frame() === this.page?.mainFrame()) this.appNavigations++;
  }

  private onRequestEnd(r: Request, failed: string | null): void {
    for (let i = this.requests.length - 1; i >= 0; i--) {
      const q = this.requests[i];
      if (q.request === r) {
        q.finished = true;
        q.failed = failed;
        return;
      }
    }
  }

  /** Applies the storage writes arranged before launch, in a page of the site that runs no script. */
  private async applyStorageWrites(): Promise<void> {
    if (!this.storageWrites.length) return;
    const writes = this.storageWrites.map((f) => f());
    this.storageWrites = [];
    const target = this.page && !this.page.isClosed() ? this.page : null;
    const p = target ?? (await this.helperPage());
    try {
      if (!target) {
        const resp = await p.goto('/robots.txt', { waitUntil: 'commit' });
        const type = resp?.headers()['content-type'] ?? '';
        if (/html/.test(type)) throw new StepError('/robots.txt is served as HTML; the stored-data steps need it as text (WEB-2, SEAMS.md)');
      }
      await p.evaluate((all) => {
        for (const w of all) for (const [k, v] of Object.entries(w)) {
          // The storage as it is, also where the scenario makes the browser refuse it.
          const orig = (window as any).__sunshineSimStorage;
          if (v === null) orig.removeItem.call(localStorage, k);
          else orig.setItem.call(localStorage, k, v);
        }
      }, writes);
    } finally {
      if (!target) await p.close();
    }
  }

  private async helperPage(): Promise<Page> {
    const p = await this.context!.newPage();
    this.helperPages.add(p);
    return p;
  }

  /** Arranges a write of the site's storage before launch. */
  store(f: () => Record<string, string | null>): void {
    this.storageWrites.push(f);
  }

  async readStorage(): Promise<Record<string, string>> {
    if (!this.context) return {};
    const open = this.page && !this.page.isClosed() ? this.page : null;
    const p = open ?? (await this.helperPage());
    try {
      if (!open) await p.goto('/robots.txt', { waitUntil: 'commit' });
      return await p.evaluate(() => {
        const out: Record<string, string> = {};
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i)!;
          out[k] = localStorage.getItem(k)!;
        }
        return out;
      });
    } finally {
      if (!open) await p.close();
    }
  }

  async launch(): Promise<void> {
    if (this.page && !this.page.isClosed()) throw new StepError('the app is already running; `the app is launched` needs it closed');
    await this.ensureContext();
    this.flushArrangedStorage();
    await this.applyStorageWrites();
    const page = await this.context!.newPage();
    this.page = page;
    this.launchZone = this.timezone;
    page.on('pageerror', (e) => this.pageErrors.push(String(e)));
    await this.preparePage(page);
    this.appNavigations = 0;
    await page.goto('/', { waitUntil: 'commit' });
    this.appUrl = page.url();
    await this.afterLoad();
  }

  async reload(): Promise<void> {
    const page = this.requirePage();
    await this.recordElevationReadsOfPage();
    await page.reload({ waitUntil: 'commit' });
    this.watches.clear();
    this.pendingGeo.clear();
    this.launchZone = this.timezone;
    await this.afterLoad();
  }

  private async preparePage(page: Page): Promise<void> {
    await page.setViewportSize(this.viewport);
    await page.emulateMedia({
      reducedMotion: this.reducedMotion ? 'reduce' : 'no-preference',
      colorScheme: this.dark ? 'dark' : 'light',
    });
    const cdp = await this.context!.newCDPSession(page);
    this.cdp = cdp;
    cdp.on('Animation.animationStarted', (e: any) => {
      const a = e.animation;
      const src = a.source ?? {};
      const iterations = src.iterations === undefined || src.iterations === null ? Infinity : src.iterations;
      const end = (src.delay ?? 0) + (src.duration ?? 0) * iterations + (src.endDelay ?? 0);
      this.anims.set(a.id, { t: Math.max(0, a.currentTime ?? 0), end: Number.isFinite(end) ? end : Infinity });
    });
    cdp.on('Animation.animationCanceled', (e: any) => this.anims.delete(e.id));
    await cdp.send('Animation.enable');
    await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 });
    await this.applyInsets();
    if (this.textPercent !== 100) {
      await cdp.send('Page.setFontSizes', {
        fontSizes: { standard: Math.round((16 * this.textPercent) / 100), fixed: Math.round((13 * this.textPercent) / 100) },
      });
    }
    // The time zone is set through this page's own DevTools session, so that it can change while
    // the app runs (`the device's time zone changes to …`); it applies to the page's workers too.
    await this.overrideZone(this.timezone);
  }

  async applyInsets(): Promise<void> {
    if (!this.cdp) return;
    await this.cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { ...this.insets } });
  }

  async overrideZone(zone: string): Promise<void> {
    if (!this.cdp) return;
    try {
      await this.cdp.send('Emulation.setTimezoneOverride', { timezoneId: '' });
    } catch {
      // No override of this session to remove.
    }
    await this.cdp.send('Emulation.setTimezoneOverride', { timezoneId: zone });
  }

  /** After a page load: the clock frozen for CSS animations, then the map screen's first frame. */
  private async afterLoad(): Promise<void> {
    await this.cdp!.send('Animation.setPlaybackRate', { playbackRate: 0 });
    const page = this.requirePage();
    const deadline = Date.now() + LAUNCH_LIMIT_MS;
    let hooksSeen = false;
    for (;;) {
      const st = await page
        .evaluate(() => {
          const t = (window as any).__sunshineTest;
          if (!t) return { hooks: false, shown: false };
          return { hooks: true, shown: !!t.firstFrameShown() };
        })
        .catch(() => ({ hooks: false, shown: false }));
      hooksSeen ||= st.hooks;
      if (st.shown) break;
      if (Date.now() > deadline) {
        throw new StepError(
          hooksSeen
            ? 'the map screen showed no first frame within 60 s (window.__sunshineTest.firstFrameShown(), SEAMS.md)'
            : 'the app installed no test hooks (window.__sunshineTest, SEAMS.md) within 60 s of the page load',
        );
      }
      // Frames are timers of the simulated clock (16 ms apart): show the next one, if one is asked for.
      if (!(await this.frame())) await sleep(20);
    }
    await this.tick();
  }

  requirePage(): Page {
    if (!this.page || this.page.isClosed()) throw new StepError('the app is not running (no `the app is launched` before this step)');
    return this.page;
  }

  async closeApp(): Promise<void> {
    const page = this.requirePage();
    await page.evaluate(() => (window as any).__sunshineSim?.setHidden(true)).catch(() => {});
    await this.recordElevationReadsOfPage();
    const closed = page.waitForEvent('close', { timeout: 10_000 }).catch(() => {});
    await page.close({ runBeforeUnload: true });
    await closed;
    if (!page.isClosed()) await page.close();
    this.page = null;
    this.cdp = null;
    this.watches.clear();
    this.pendingGeo.clear();
  }

  async freshInstall(): Promise<void> {
    if (this.context) {
      await this.recordElevationReadsOfPage();
      await this.context.close();
    }
    this.context = null;
    this.page = null;
    this.cdp = null;
    this.storageWrites = [];
    this.settingWrites = [];
    this.settingsRaw = null;
    this.placeWrites = [];
    this.answerWrites = [];
    this.watches.clear();
    this.pendingGeo.clear();
  }

  async setVisibility(hidden: boolean): Promise<void> {
    await this.requirePage().evaluate((h) => (window as any).__sunshineSim.setHidden(h), hidden);
    await this.tick();
  }

  async appNavigatedAway(): Promise<boolean> {
    if (!this.page || this.page.isClosed()) return false;
    return this.appNavigations > 1 || (this.appUrl !== null && new URL(this.page.url()).origin !== new URL(this.appUrl).origin);
  }

  // ===========================================================================================
  // The app's test hooks (SEAMS.md)

  async hooks<T>(fn: (t: any, arg: any) => T | Promise<T>, arg: unknown = null): Promise<T> {
    const page = this.requirePage();
    const src = `(async () => { const t = window.__sunshineTest; if (!t) throw new Error('the app has no test hooks (window.__sunshineTest, SEAMS.md)'); return (${fn.toString()})(t, ${JSON.stringify(arg)}); })()`;
    return page.evaluate(src) as Promise<T>;
  }

  async activity(): Promise<Activity> {
    return this.hooks((t) => {
      const a = t.activity();
      return { computing: !!a.computing, backgroundDay: !!a.backgroundDay, agreementCheck: !!a.agreementCheck, held: !!a.held, mapHeld: !!a.mapHeld };
    });
  }

  private async recordElevationReadsOfPage(): Promise<void> {
    if (!this.page || this.page.isClosed()) return;
    const n = await this.page
      .evaluate(() => {
        const t = (window as any).__sunshineTest;
        return t && t.elevationTileReads ? (t.elevationTileReads() as unknown[]).length : 0;
      })
      .catch(() => 0);
    this.elevationReadsClosed += n;
  }

  /** Elevation tiles the app read (any source) since the last clear, over every page load. */
  async elevationReads(): Promise<number> {
    let current = 0;
    if (this.page && !this.page.isClosed()) {
      current = await this.hooks((t) => (t.elevationTileReads() as unknown[]).length);
    }
    return this.elevationReadsClosed + current - this.elevationReadBase;
  }

  async clearRecords(): Promise<void> {
    this.requests = [];
    this.net.records = this.net.records.filter((r) => !r.done && r.answeredAt === null);
    this.marks = [];
    this.requestBase = this.simNow;
    this.elevationReadBase = 0;
    this.elevationReadsClosed = 0;
    if (this.page && !this.page.isClosed()) {
      this.elevationReadBase = await this.hooks((t) => (t.elevationTileReads() as unknown[]).length);
    }
  }

  // ===========================================================================================
  // The clock

  /**
   * The simulated time at a moment of real time (epoch ms, as the browser stamps a request's start):
   * the clock moves only in jumps, and work the page starts during a jump belongs to its end.
   */
  private simAt(real: number): number {
    // A request's start time is not known yet when the browser reports it: it was started now.
    if (!(real > 0)) return this.pageNow;
    for (let i = this.clockLog.length - 1; i >= 0; i--) {
      if (this.clockLog[i].real <= real) return this.clockLog[i].sim;
    }
    return this.clockLog.length ? this.clockLog[0].sim : this.simNow;
  }
  private clockLog: { real: number; sim: number }[] = [];
  /** The end of the jump in progress, while the page's clock moves to it. */
  private jumpTarget: number | null = null;
  /**
   * The time on the page's clock now: during a jump, its end (the page's timers of a jump are due
   * at its end, and work the page starts during a jump belongs to its end); else the clock's time.
   */
  private get pageNow(): number {
    return this.jumpTarget === null ? this.simNow : Math.max(this.simNow, this.jumpTarget);
  }
  /** Notes a change of the simulated clock at this moment of real time. */
  noteClock(): void {
    this.clockLog.push({ real: Date.now(), sim: this.simNow });
    if (this.clockLog.length > 5000) this.clockLog.splice(0, 1000);
  }

  /** The start, on the simulated clock, of the app's earliest request of `url` not yet received by the servers. */
  private startOf(url: string): number | null {
    const r = this.requests.find((q) => q.fromApp && !q.reached && q.url === url);
    if (!r) return null;
    r.reached = true;
    return r.sentAt;
  }

  private until(at: number): Promise<void> {
    if (this.simNow >= at) return Promise.resolve();
    return new Promise<void>((resolve) => this.waiters.push({ at, resolve }));
  }

  /** The next timer of the page's clock: its delay from now in ms and its kind. */
  async nextTimer(): Promise<{ in: number; type: string } | null> {
    if (!this.page || this.page.isClosed()) return null;
    return this.page
      .evaluate(() => {
        const c = (globalThis as any).__pwClock?.controller;
        if (!c) return null;
        c.now();
        const t = c._firstTimer();
        return t ? { in: t.callAt - c._now.ticks, type: t.type as string } : null;
      })
      .catch(() => null);
  }

  private nextAnswer(): number | null {
    let best: number | null = null;
    for (const w of this.waiters) if (best === null || w.at < best) best = w.at;
    return best === null ? null : best - this.simNow;
  }

  private nextAnimationEnd(): number | null {
    let best: number | null = null;
    for (const a of this.anims.values()) {
      if (!Number.isFinite(a.end)) continue;
      const left = a.end - a.t;
      if (best === null || left < best) best = left;
    }
    return best === null ? null : Math.max(0, best);
  }

  /** Moves the simulated clock by `ms` (≥ 0) without looking at what is due: one jump. */
  private async jump(ms: number): Promise<void> {
    ms = Math.max(0, Math.round(ms));
    this.clockLog.push({ real: Date.now(), sim: this.simNow + ms });
    this.jumpTarget = this.simNow + ms;
    try {
      if (this.context) {
        if (ms > 0) await this.context.clock.runFor(ms);
        else if (this.page && !this.page.isClosed()) await this.context.clock.runFor(0);
      }
    } finally {
      this.jumpTarget = null;
    }
    this.simNow += ms;
    // Requests the page sent during the jump reach the servers in real time: wait for them, so
    // that their answers are due in order with the clock (STEPS.md, `the clock advances by …`).
    await this.requestsReached();
    if (ms > 0 && this.cdp && this.anims.size) {
      for (const [id, a] of [...this.anims]) {
        a.t = Math.min(a.t + ms, a.end);
        await this.cdp.send('Animation.seekAnimations', { animations: [id], currentTime: a.t }).catch(() => this.anims.delete(id));
        if (a.t >= a.end) this.anims.delete(id);
      }
    }
    const due = this.waiters.filter((w) => w.at <= this.simNow);
    this.waiters = this.waiters.filter((w) => w.at > this.simNow);
    for (const w of due) w.resolve();
    if (due.length) await this.answersReceived();
  }

  /**
   * After delayed answers fall due: waits in real time until the page has received them, i.e.
   * until no request of the app is open other than those whose answer is still held, so that an
   * answer that fires during a jump reaches the app at that time (STEPS.md, `the clock advances
   * by …`), however busy the machine is. Gives up after 2 s of real time.
   */
  private async requestsReached(): Promise<void> {
    const deadline = Date.now() + 2000;
    while (this.requests.some((r) => r.fromApp && !r.reached && !r.finished) && Date.now() < deadline) await sleep(5);
  }

  private async answersReceived(): Promise<void> {
    const deadline = Date.now() + 2000;
    do await sleep(15);
    while (this.busyRequests(true) > 0 && Date.now() < deadline);
  }

  /**
   * The timing steps (STEPS.md, "test seams and timings"): waits for `work`, and while it waits
   * only for a request that a request limit holds back (WEB-22), moves the clock to the next thing
   * due, as `the app settles` does, so the held request starts.
   */
  async whileHeld<T>(work: Promise<T>): Promise<T> {
    let done = false;
    const p = work.finally(() => {
      done = true;
    });
    while (!done) {
      await Promise.race([p.catch(() => undefined), sleep(50)]);
      if (done) break;
      const act = await this.activity();
      const next = await this.nextDue();
      if ((act.held || act.mapHeld) && !act.computing && this.busyRequests() === 0 && next !== null) {
        await this.jump(next);
        await this.tick();
      }
    }
    return p;
  }

  /** The earliest thing due on the simulated clock, in ms from now. */
  private async nextDue(): Promise<number | null> {
    const cands = [(await this.nextTimer())?.in ?? null, this.nextAnswer(), this.nextAnimationEnd()].filter(
      (x): x is number => x !== null,
    );
    return cands.length ? Math.max(0, Math.min(...cands)) : null;
  }

  /**
   * `the clock advances by …`: moves the clock to `simNow + ms`, firing the timers, delayed answers
   * and animation ends due on the way in their order, including those that come due during the jump.
   */
  async advance(ms: number): Promise<void> {
    const target = this.simNow + Math.round(ms);
    for (;;) {
      const next = await this.nextDue();
      const step = next === null ? target - this.simNow : Math.min(next, target - this.simNow);
      await this.jump(step);
      if (this.simNow >= target) {
        // Timers due exactly at the target, and those their callbacks schedule at once, fire too.
        const again = await this.nextDue();
        if (again !== null && again <= 0) {
          await this.jump(0);
          await this.tick();
          continue;
        }
        break;
      }
      await this.tick();
    }
    await this.tick();
  }

  /** One frame: the clock moves to the next animation frame the page asked for, at most 16 ms ahead. */
  async frame(): Promise<boolean> {
    const t = await this.nextTimer();
    if (!t || t.type !== 'AnimationFrame' || t.in > 16) return false;
    await this.jump(t.in);
    await this.tick();
    return true;
  }

  /** Lets the page run what it queued in answer to the last event (message-loop turns, no clock). */
  async tick(): Promise<void> {
    if (!this.page || this.page.isClosed()) {
      await sleep(5);
      return;
    }
    await this.page.evaluate(pageTick).catch(() => {});
  }

  /** After an input of the user: the page's reaction, then one frame. */
  async afterInput(): Promise<void> {
    await this.tick();
    await this.frame();
    await this.tick();
  }

  /** Requests in progress that the settle waits for: started, not ended, and not held for later. */
  private busyRequests(anyDelay = false): number {
    const open = this.requests.filter((r) => r.fromApp && !r.finished).length;
    const heldLong = this.net
      .held()
      .filter((r) => r.dueAt !== null && (anyDelay || r.dueAt - this.simNow >= 1000)).length;
    return Math.max(0, open - heldLong);
  }

  /**
   * `the app settles` and the steps that wait as it does: waits in real time until the app is
   * idle, advancing the clock to every timer, delayed answer or animation end due less than 1 s
   * ahead, again while new ones come due; `extra` adds a condition. While the app waits only for a
   * request held by a limit (WEB-22), the clock also moves to the next timer however far ahead. Fails after `limit` ms.
   */
  async settle(
    limit = SETTLE_LIMIT_MS,
    extra?: () => Promise<boolean>,
    what = 'the app settles',
  ): Promise<void> {
    this.requirePage();
    const deadline = Date.now() + limit;
    let quiet = 0;
    let last = '';
    while (Date.now() < deadline) {
      const next = await this.nextDue();
      if (next !== null && next < 1000) {
        quiet = 0;
        await this.jump(next);
        await this.tick();
        continue;
      }
      const act = await this.activity();
      const reqs = this.busyRequests();
      const ok = !act.computing && reqs === 0 && (!extra || (await extra()));
      last = `computing ${act.computing}, background day ${act.backgroundDay}, agreement check ${act.agreementCheck}, requests in progress ${reqs}`;
      if (act.held && !act.computing && reqs === 0 && next !== null) {
        // The app waits only for a request limit (WEB-22) to free a held request: it is not idle,
        // and the clock moves to that time so the held request starts (STEPS.md, `the app settles`).
        quiet = 0;
        await this.jump(next);
        await this.tick();
      } else if (ok) {
        if (++quiet >= 3) return;
        await sleep(25);
      } else if (act.mapHeld && !act.computing && reqs === 0 && next !== null) {
        // Map tiles held back do not keep an idle app from settling; while a step waits for more
        // (`extra`), the clock moves so they start.
        quiet = 0;
        await this.jump(next);
        await this.tick();
      } else {
        quiet = 0;
        await sleep(20);
      }
    }
    throw new StepError(`${what}: not reached within ${limit / 1000} s of real time (${last})`);
  }

  /** Waits in real time, without moving the clock, until no computation runs (for the `within` steps). */
  async quiesce(limit = SETTLE_LIMIT_MS): Promise<void> {
    const deadline = Date.now() + limit;
    let quiet = 0;
    while (Date.now() < deadline) {
      const act = await this.activity();
      // Answers held for later wait for the clock, which does not move here.
      if (!act.computing && this.busyRequests(true) === 0) {
        if (++quiet >= 2) return;
      } else quiet = 0;
      await sleep(15);
    }
    throw new StepError(`the app was still computing after ${limit / 1000} s of real time`);
  }

  /** Advances the clock in steps of at most 0.1 s up to `seconds` until `cond` holds. */
  async within(seconds: number, cond: () => Promise<boolean>): Promise<boolean> {
    const end = this.simNow + Math.round(seconds * 1000);
    await this.tick();
    if (await cond()) return true;
    while (this.simNow < end) {
      await this.advance(Math.min(100, end - this.simNow));
      await this.quiesce();
      if (await cond()) return true;
    }
    return false;
  }

  // ===========================================================================================
  // Elements

  async element(id: string): Promise<ElementInfo> {
    const page = this.requirePage();
    await this.tick();
    return page.evaluate(readElement, id);
  }

  async shownElement(id: string): Promise<ElementInfo> {
    const e = await this.element(id);
    if (!e.found) throw new StepError(`no element "${id}" is present`);
    if (!e.shown) throw new StepError(`"${id}" is not shown`);
    return e;
  }

  // ===========================================================================================
  // Location (the browser's geolocation and its permission prompt, WEB-13)

  private async simCall(page: Page, op: string, arg: any): Promise<any> {
    if (op === 'perm-query') return this.access;
    if (op === 'geo-clear') {
      if (page === this.page) this.watches.delete(arg.id);
      return null;
    }
    if (op !== 'geo-request') return null;
    if (this.access === 'prompt') {
      this.dialogsShown++;
      const answer = this.dialogAnswers.shift() ?? 'refused';
      this.applyAccess(answer, false);
      if ((this.access as Access) !== 'granted') return { kind: 'error', code: 1 };
      await this.notifyPermission();
    }
    if (this.access === 'denied') return { kind: 'error', code: 1 };
    if ((this.access as Access) === 'prompt') return { kind: 'error', code: 1 };
    if (page === this.page) {
      if (arg.watch) this.watches.add(arg.id);
      else this.pendingGeo.add(arg.id);
    }
    if (!this.locationOn) {
      if (!arg.watch) this.pendingGeo.delete(arg.id);
      return { kind: 'error', code: 2 };
    }
    if (this.position) {
      if (!arg.watch) this.pendingGeo.delete(arg.id);
      return { kind: 'position', position: this.position };
    }
    return { kind: 'pending' };
  }

  /** Sets the access from a step's word; `prompt` stays for `not allowed` and `refused` (WEB-13). */
  applyAccess(word: string, fromStep = true): void {
    switch (word) {
      case 'not allowed':
      case 'refused':
        this.access = 'prompt';
        break;
      case 'refused for good':
        this.access = 'denied';
        break;
      case 'precise':
      case 'approximate':
      case 'allowed once':
        this.access = 'granted';
        break;
      default:
        throw new StepError(`unknown location access "${word}"`);
    }
    if (fromStep) void this.notifyPermission();
  }

  async notifyPermission(): Promise<void> {
    if (!this.page || this.page.isClosed()) return;
    const state = this.access;
    await this.page.evaluate((s) => (window as any).__sunshineSim?.permissionChanged(s), state).catch(() => {});
  }

  /** Delivers the device's current position (or its error) to every listener of the app. */
  async deliverPosition(): Promise<void> {
    if (!this.page || this.page.isClosed()) return;
    const ids = [...this.watches, ...this.pendingGeo];
    this.pendingGeo.clear();
    if (!ids.length) return;
    const r = this.access !== 'granted'
      ? { kind: 'error', code: 1 }
      : !this.locationOn
        ? { kind: 'error', code: 2 }
        : this.position
          ? { kind: 'position', position: this.position }
          : null;
    if (!r) return;
    await this.page.evaluate(
      ({ ids, r }) => {
        for (const id of ids) (window as any).__sunshineSim.geoDeliver(id, r);
      },
      { ids, r },
    );
    await this.afterInput();
  }

  async receivesUpdates(): Promise<boolean> {
    if (!this.page || this.page.isClosed()) return false;
    const ids: number[] = await this.page.evaluate(() => (window as any).__sunshineSim.geoWatchIds());
    return ids.length > 0;
  }

  // ===========================================================================================
  // Stored data helpers

  storeSetting(label: string, value: unknown): void {
    this.settingWrites.push((cur) => ({ ...cur, [label]: value }));
  }

  /** The settings arranged before launch, merged into one write of SETTINGS_KEY at the launch. */
  settingWrites: ((cur: Record<string, unknown>) => Record<string, unknown>)[] = [];
  settingsRaw: string | null = null;

  flushSettingWrites(): void {
    if (!this.settingWrites.length && this.settingsRaw === null) return;
    const fns = this.settingWrites;
    const raw = this.settingsRaw;
    this.settingWrites = [];
    this.settingsRaw = null;
    this.store(() => {
      if (raw !== null) return { [SETTINGS_KEY]: raw };
      let cur: Record<string, unknown> = {};
      for (const f of fns) cur = f(cur);
      return { [SETTINGS_KEY]: JSON.stringify(cur) };
    });
  }

  placeFromResult(result: string, daysAgo: number): void {
    const { key, feature } = photonFeature(result);
    this.placeWrites.push(() => ({ key, value: { feature, received: this.simNow - Math.round(daysAgo * 86400000) } }));
  }
  placeWrites: (() => { key: string; value: unknown })[] = [];
  answerWrites: (() => unknown)[] = [];

  flushPlaceWrites(): void {
    if (this.placeWrites.length) {
      const fns = this.placeWrites;
      this.placeWrites = [];
      this.store(() => {
        const places: Record<string, unknown> = {};
        for (const f of fns) {
          const { key, value } = f();
          places[key] = value;
        }
        return { [PLACES_KEY]: JSON.stringify(places) };
      });
    }
    if (this.answerWrites.length) {
      const fns = this.answerWrites;
      this.answerWrites = [];
      this.store(() => ({ [ANSWERS_KEY]: JSON.stringify(fns.map((f) => f())) }));
    }
  }

  /** Every arrangement of stored data becomes a write before the launch. */
  flushArrangedStorage(): void {
    this.flushSettingWrites();
    this.flushPlaceWrites();
  }

  // ===========================================================================================

  async dispose(): Promise<void> {
    this.server.setHandler(null);
    for (const w of this.waiters) w.resolve();
    this.waiters = [];
    if (this.context) await this.context.close().catch(() => {});
  }

  /** Times of request records, in seconds from the request base. */
  secondsOf(t: number): number {
    return (t - (this.requestBase ?? t)) / 1000;
  }
}
