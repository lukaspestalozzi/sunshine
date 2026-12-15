// The world of one scenario (D5.4, D5.5, openspec/STEPS.md section 4): a new browser context, the
// app's files and the three servers behind routes, the clock S, and one part per seam of the
// simulated world. Every step definition gets the world and nothing else.
//
// This file is the contract of the step packages. A part lives in its own file and belongs to the
// package that its file names; a part takes part in the world's life through `WorldPart`, so that
// no package has to change this file.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Browser, BrowserContext, BrowserContextOptions, Locator, Page, Request, Route } from '@playwright/test';
import type { Instant, LatLon } from '../../src/core/types.ts';
import type {
  AdvanceStop,
  ComputationRecord,
  FrameRecord,
  HarnessSeed,
  IdleSnapshot,
  NetLogEntry,
  SunPosition,
  TimedView,
  Work,
  WorkResult,
} from '../../src/testhook/contract.ts';
import { type A11y, createA11y } from './a11y.ts';
import { type Boxes, createBoxes } from './boxes.ts';
import { type Cdp, createCdp } from './cdp.ts';
import { type Contrast, createContrast } from './contrast.ts';
import { type Controls, createControls } from './controls.ts';
import { createDevice, type Device } from './device.ts';
import { type DomLibrary, domCall, targetSelector } from './dom.ts';
import { createFonts, type Fonts } from './fonts.ts';
import { createGestures, type Gestures } from './gestures.ts';
import { createHorizons, type Horizons } from './horizons.ts';
import { createHttpCache, type HttpCache } from './http-cache.ts';
import { WorldClock } from './idle.ts';
import { createLinks, type Links } from './links.ts';
import { createLocation, type Location } from './location.ts';
import { createMap, type MapPart } from './map.ts';
import { createNotes, type Notes } from './notes.ts';
import { DEFAULT_STATES, initScript, type StandInStates } from './page/index.ts';
import { target as readTarget, text as readText, type Target, targetText, withPlaceholders } from './params.ts';
import { createPixels, type Pixels } from './pixels.ts';
import type { Engine } from './registry.ts';
import { createRequestLog, type RequestLog } from './requests.ts';
import { makeSeed } from './seed.ts';
import { createServers, type Servers } from './servers.ts';
import { createStorage, type Storage } from './storage.ts';
import { createTerrain, type Terrain } from './terrain.ts';
import { createText, type TextPart } from './text.ts';
import { createTiming, type Timing } from './timing.ts';

/** The fixed origin from which the harness serves the app's files: no port, a secure context (D5.4). */
export const ORIGIN = 'https://sunshine.test';

/** 4.1: the window of a scenario. */
export const DEFAULT_WINDOW = { width: 400, height: 850 } as const;

/** The real-time limit of one call that drives the browser, apart from waiting for idle (5.5). */
export const ACTION_LIMIT_MS = 15_000;

/**
 * How a part of the world takes part in its life. Every member is optional; the world calls each part in
 * the order of the parts in `World`.
 */
export interface WorldPart {
  /** Options of the browser context that the part decides (D5.5), read when the context is made: at the
   *  first page that the scenario opens. Later parts win over earlier ones. */
  contextOptions?(): BrowserContextOptions;
  /** Once, when the context has been made: listeners of the context. */
  contextMade?(context: BrowserContext): Promise<void> | void;
  /** The state of the part's stand-ins at a page load (`page/index.ts`), read at every load. */
  pageState?(): Partial<StandInStates>;
  /** Before every page load of the app: what must be in place before the app's code runs, such as storage
   *  written on `world.blank()`. */
  beforeLoad?(): Promise<void>;
  /** For every page of the app, when it exists and before it loads: settings that need the page, such as
   *  those of a CDP session. */
  pageMade?(page: Page): Promise<void>;
  /** After every load of the app, before the world waits for idle. */
  afterLoad?(page: Page): Promise<void>;
  /** When the app's page closes or loads again. */
  pageGone?(): void;
  /** A request of the context, before the world handles it: true when the part has answered it. */
  route?(route: Route, request: Request): Promise<boolean>;
  /** At the end of every step, after its wait for idle and its settle second: what the part notes of the state
   *  at a step's end, for a check of a later step (steps 235, 238 and 241 read the state at earlier step ends,
   *  and the records of a page load before it goes away). */
  stepEnded?(): Promise<void>;
  /** At the scenario's end. */
  dispose?(): Promise<void>;
}

export interface ScenarioInfo {
  /** The feature's name: the capability. */
  readonly capability: string;
  readonly name: string;
  readonly tags: readonly string[];
  /** A scenario of the self-test: it runs against the stub, outside the report. */
  readonly selftest: boolean;
  /** The texts of the scenario's steps, without their keywords, in order: a part that must prepare a page
   *  load for a later check reads them (step 239 asks for the overlay's colours before the launch). */
  readonly steps?: readonly string[];
}

export interface WorldOptions {
  readonly browser: Browser;
  readonly engine: Engine;
  readonly scenario: ScenarioInfo;
  /** The folder of the built files that the origin serves. */
  readonly dist: string;
  /** The website's version, for the placeholder `<version>` (3.2). */
  readonly version: string;
  /** The real-time limit of a step in ms (5.5). */
  readonly stepLimitMs: number;
}

/** Typed calls into `window.__sunshine` (D5.3). Each is one round trip to the page. */
export interface HookCalls {
  settle(limitMs: number): Promise<IdleSnapshot>;
  advance(to: Instant, serverDue: Instant | null, limitMs: number): Promise<AdvanceStop>;
  fireDue(belowOrder: number | null, limitMs: number): Promise<IdleSnapshot>;
  netLog(from: number): Promise<NetLogEntry[]>;
  netSettled(order: number, limitMs: number): Promise<IdleSnapshot>;
  camera(): Promise<{ centre: LatLon; zoom: number; bearing: 0; tilt: 0 }>;
  frames(fromSeq: number): Promise<FrameRecord[]>;
  computations(): Promise<ComputationRecord[]>;
  positions(): Promise<{
    options: PositionOptions | null;
    taken: readonly { readonly at: Instant; readonly position: LatLon }[];
  }>;
  setHorizons(horizons: HarnessSeed['horizons']): Promise<void>;
  setSun(sun: SunPosition | null): Promise<void>;
  work(work: Work, view: TimedView): Promise<WorkResult>;
}

/** A request that the page sent to its own origin (4.2, step 243). */
export interface OwnRequest {
  readonly url: string;
  readonly method: string;
  /** S when it arrived. */
  readonly at: Instant;
  readonly status: number;
  /** The built file that answered it, from the folder of the build; null when none did. */
  readonly file: string | null;
}

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.map': 'application/json',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

const BLANK =
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>blank</title></head><body></body></html>';

export class World {
  readonly origin = ORIGIN;
  readonly engine: Engine;
  readonly scenario: ScenarioInfo;
  readonly version: string;
  readonly browser: Browser;
  /** The real-time limit of a step in ms (5.5). */
  readonly stepLimitMs: number;

  /** S: its start, its value, advancing it, waiting for idle (section 5). */
  readonly clock: WorldClock;
  /** The three servers: their answers by rule and by default, held and delayed answers (4.2). Package 05. */
  readonly servers: Servers;
  /** The HTTP cache below the website's requests (4.6 item 14). Package 05. */
  readonly cache: HttpCache;
  /** The request log (4.2) and its queries by `{requests}`, `{request-kind}` and `{request}`. Package 05. */
  readonly requests: RequestLog;
  /** The terrain as elevation tiles (4.3). Package 06. */
  readonly terrain: Terrain;
  /** Stated horizons and the stated sun (4.3, step 202). Package 06. */
  readonly horizons: Horizons;
  /** Location and permissions (4.4). Package 07. */
  readonly location: Location;
  /** The site's stored data before and after a launch (4.5). Package 07. */
  readonly storage: Storage;
  /** The device: time zone, window, input, settings, visibility, wake lock (4.1, 6.6). Package 08. */
  readonly device: Device;
  /** The CDP session of the app's page, in Chromium. Package 08. */
  readonly cdp: Cdp;
  /** Pointer gestures on the map and the tape, and the points of 3.5 (6.7, 6.8). Package 09. */
  readonly gestures: Gestures;
  /** Typing, keys, switches, sliders, the date and clock dialogs, scrolling (6.9). Package 10. */
  readonly controls: Controls;
  /** Texts and bounds that a scenario notes (steps 221, 222, 226). Package 10. */
  readonly notes: Notes;
  /** The visible text of 3.4, its lines and its tolerances (6.10). Package 11. */
  readonly text: TextPart;
  /** Roles, names, values, announcements, focus order (6.15). Package 11. */
  readonly a11y: A11y;
  /** Addresses that the app opens outside (steps 111, 112). Package 11. */
  readonly links: Links;
  /** Boxes of elements in pt and their relations (6.11). Package 12. */
  readonly boxes: Boxes;
  /** Pixels of the screen (steps 135, 146, 230). Package 12. */
  readonly pixels: Pixels;
  /** Typefaces, sizes and the glyphs of the bundled fonts (steps 138, 232). Package 12. */
  readonly fonts: Fonts;
  /** Colours and contrast of an element (steps 136, 137). Package 12. */
  readonly contrast: Contrast;
  /** The camera, frames, overlay, sun line, strip, position dot, computations (6.12). Package 13. */
  readonly map: MapPart;
  /** The works of 6.16 and their measurements. Package 13. */
  readonly timing: Timing;

  /** Typed calls into the page's hook; each throws while the app is not running. */
  readonly hook: HookCalls;

  private readonly dist: string;
  private readonly parts: WorldPart[];
  private readonly failures: string[] = [];
  private readonly ownRequests: OwnRequest[] = [];
  private context: BrowserContext | null = null;
  private appPage: Page | null = null;
  private blankPage: Page | null = null;
  /** The init script of the latest page load of the app; the next load replaces it. */
  private loadScript: { dispose(): Promise<void> } | null = null;
  private loadCount = 0;
  private settle = false;
  private deadline = Number.POSITIVE_INFINITY;
  private mode: 'app' | 'works' = 'app';

  constructor(options: WorldOptions) {
    this.browser = options.browser;
    this.engine = options.engine;
    this.scenario = options.scenario;
    this.version = options.version;
    this.dist = options.dist;
    this.stepLimitMs = options.stepLimitMs;
    this.hook = this.hookCalls();
    this.clock = new WorldClock(this);
    this.device = createDevice(this);
    this.cdp = createCdp(this);
    this.cache = createHttpCache(this);
    this.requests = createRequestLog(this);
    this.terrain = createTerrain(this);
    this.servers = createServers(this);
    this.horizons = createHorizons(this);
    this.location = createLocation(this);
    this.storage = createStorage(this);
    this.gestures = createGestures(this);
    this.controls = createControls(this);
    this.notes = createNotes(this);
    this.text = createText(this);
    this.a11y = createA11y(this);
    this.links = createLinks(this);
    this.boxes = createBoxes(this);
    this.pixels = createPixels(this);
    this.fonts = createFonts(this);
    this.contrast = createContrast(this);
    this.map = createMap(this);
    this.timing = createTiming(this);
    this.parts = [
      this.cdp,
      this.device,
      this.cache,
      this.requests,
      this.terrain,
      this.servers,
      this.horizons,
      this.location,
      this.storage,
      this.gestures,
      this.controls,
      this.notes,
      this.text,
      this.a11y,
      this.links,
      this.boxes,
      this.pixels,
      this.fonts,
      this.contrast,
      this.map,
      this.timing,
    ];
  }

  /** Adds a part of the caller's own, after the world's parts (the self-test adds its staging). */
  use(part: WorldPart): void {
    this.parts.push(part);
  }

  // --- the app's page -----------------------------------------------------------------------------

  /** True from a launch until the app is closed. */
  get running(): boolean {
    return this.appPage !== null;
  }

  /** The app's page. Throws while the app is not running: an action without a target fails (4.7). */
  get page(): Page {
    if (this.appPage === null) throw new Error('the app is not running: no step has launched it, or it was closed');
    return this.appPage;
  }

  /** The number of the app's current page load in this scenario, from 1; 0 before the first launch. */
  get load(): number {
    return this.loadCount;
  }

  /**
   * Steps 51 and 52: a page load in a new tab, with the world as it stands. The world has one tab of the app:
   * a tab that is still open is closed first. `mode` 'works' loads the page without its user interface (D6.3).
   * The runner waits for idle and adds the settle second.
   */
  async launch(options: { readonly mode?: 'app' | 'works' } = {}): Promise<void> {
    if (this.appPage !== null) await this.close();
    this.mode = options.mode ?? 'app';
    const context = await this.browserContext();
    await this.prepareLoad();
    const page = await context.newPage();
    this.watch(page);
    for (const part of this.parts) await part.pageMade?.(page);
    this.appPage = page;
    await page.goto(`${ORIGIN}/`, { waitUntil: 'load' });
    await this.loaded(page);
  }

  /** Step 53: a launch in the same tab. */
  async reload(): Promise<void> {
    const page = this.page;
    this.leavePage();
    await this.prepareLoad();
    await page.reload({ waitUntil: 'load' });
    await this.loaded(page);
  }

  /** Step 54: the tab is closed. Closing an app that is not running does nothing. */
  async close(): Promise<void> {
    const page = this.appPage;
    if (page === null) return;
    this.leavePage();
    this.appPage = null;
    await page.close();
  }

  private async prepareLoad(): Promise<void> {
    for (const part of this.parts) await part.beforeLoad?.();
    this.loadCount++;
    const seed = makeSeed({
      start: this.clock.now(),
      mode: this.mode,
      horizons: this.horizons.seedHorizons(),
      sun: this.horizons.seedSun(),
      recordOverlayColours: this.map.recordOverlayColours,
    });
    await this.armLoad(seed);
  }

  /** The init script of the page load being prepared (D5.3), with the stand-ins' states as the parts give them
   *  now and the load's seed written into its text, in place of the previous load's. The page reads them without
   *  a request: Playwright's WebKit does not route an init script's synchronous request. */
  private async armLoad(seed: HarnessSeed): Promise<void> {
    let states: StandInStates = DEFAULT_STATES;
    for (const part of this.parts) states = { ...states, ...part.pageState?.() };
    const content = initScript(ORIGIN, { world: states, seed });
    const context = await this.browserContext();
    const previous = this.loadScript;
    this.loadScript = null;
    await previous?.dispose();
    this.loadScript = await context.addInitScript({ content });
  }

  private async loaded(page: Page): Promise<void> {
    const version = await page.evaluate(() => window.__sunshine?.version ?? null);
    if (version !== 1) {
      throw new Error(
        `the page of ${ORIGIN}/ has no test hook (window.__sunshine): the built files in ${this.dist} do not install it`,
      );
    }
    this.device.appStarted();
    for (const part of this.parts) await part.afterLoad?.(page);
  }

  private leavePage(): void {
    for (const part of this.parts) part.pageGone?.();
  }

  private watch(page: Page): void {
    page.on('pageerror', (error) => {
      this.fail(`an uncaught error in the page: ${error.message}`);
    });
    page.on('crash', () => {
      this.fail('the page crashed');
    });
  }

  /** An empty page of the origin, for work on the site's storage and for reading pixels (D5.5). It is made
   *  once per scenario and stays open; the app's code does not run in it. */
  async blank(): Promise<Page> {
    if (this.blankPage === null || this.blankPage.isClosed()) {
      const context = await this.browserContext();
      const page = await context.newPage();
      await page.goto(`${ORIGIN}/__harness/blank`, { waitUntil: 'load' });
      this.blankPage = page;
    }
    return this.blankPage;
  }

  /** The scenario's browser context; it is made at the first use, from the parts' options as they stand. */
  async browserContext(): Promise<BrowserContext> {
    if (this.context !== null) return this.context;
    let options: BrowserContextOptions = {
      viewport: { ...DEFAULT_WINDOW },
      deviceScaleFactor: 1,
      hasTouch: true,
      locale: 'en-US',
      serviceWorkers: 'block',
    };
    for (const part of this.parts) options = { ...options, ...part.contextOptions?.() };
    const context = await this.browser.newContext(options);
    context.setDefaultTimeout(ACTION_LIMIT_MS);
    context.setDefaultNavigationTimeout(ACTION_LIMIT_MS);
    await context.route('**/*', (route, request) => this.routed(route, request));
    this.context = context;
    for (const part of this.parts) await part.contextMade?.(context);
    return context;
  }

  /** True once the scenario has a browser context: its options can no longer change. */
  get hasContext(): boolean {
    return this.context !== null;
  }

  // --- routes --------------------------------------------------------------------------------------

  private async routed(route: Route, request: Request): Promise<void> {
    try {
      for (const part of this.parts) if (part.route && (await part.route(route, request))) return;
      const url = new URL(request.url());
      if (url.origin === ORIGIN) await this.own(route, request, url);
      else if (await this.servers.arrived(route, request)) return;
      else {
        // 4.7: a request to a host other than the three servers and the origin fails the scenario.
        this.fail(`the app sent a request to another host than the three servers and its origin: ${request.url()}`);
        await route.abort('blockedbyclient');
      }
    } catch (error) {
      this.fail(
        `the harness could not answer ${request.url()}: ${error instanceof Error ? error.message : String(error)}`,
      );
      await route.abort('failed').catch(() => {});
    }
  }

  private async own(route: Route, request: Request, url: URL): Promise<void> {
    if (url.pathname === '/__harness/blank')
      return route.fulfill({ status: 200, contentType: 'text/html', body: BLANK });
    const file = this.builtFile(url.pathname);
    const method = request.method();
    const log = (status: number): void => {
      this.ownRequests.push({
        url: request.url(),
        method,
        at: this.clock.now(),
        status,
        file: status === 200 ? file : null,
      });
    };
    if (method !== 'GET' && method !== 'HEAD') {
      log(405);
      return route.fulfill({ status: 405, body: '' });
    }
    let body: Buffer | null = null;
    if (file !== null) {
      try {
        body = readFileSync(path.join(this.dist, file));
      } catch {
        body = null;
      }
    }
    if (body === null) {
      log(404);
      return route.fulfill({ status: 404, contentType: 'text/plain', body: 'Not found' });
    }
    log(200);
    const type = CONTENT_TYPES[path.extname(file as string).toLowerCase()] ?? 'application/octet-stream';
    return route.fulfill({ status: 200, contentType: type, body });
  }

  /** The file of the build for a path of the origin, as a relative path with `/`; null for a path that leaves
   *  the folder. */
  private builtFile(pathname: string): string | null {
    let decoded: string;
    try {
      decoded = decodeURIComponent(pathname);
    } catch {
      return null;
    }
    const relative = path.posix.normalize(decoded.endsWith('/') ? `${decoded}index.html` : decoded).replace(/^\/+/, '');
    if (relative === '' || relative.startsWith('..') || relative.includes('\0')) return null;
    return relative;
  }

  /** The requests that the page sent to its own origin, in the order in which they arrived (4.2, step 243). */
  get originRequests(): readonly OwnRequest[] {
    return this.ownRequests;
  }

  // --- elements ------------------------------------------------------------------------------------

  /** A `{text}` or `{label}` as a step writes it, backticks included, with the placeholders of 3.2 replaced:
   *  `<version>` and `<origin>`. */
  written(raw: string): string {
    return withPlaceholders(readText(raw), { version: this.version, origin: this.origin });
  }

  /** A `{target}` as a step writes it, backticks included; a text target with its placeholders replaced. */
  target(raw: string): Target {
    const read = readTarget(raw);
    return read.kind === 'id'
      ? read
      : { kind: 'text', text: withPlaceholders(read.text, { version: this.version, origin: this.origin }) };
  }

  /** The element or elements of a target (3.2): by test id, or the innermost elements on the screen whose
   *  whole visible text is the text. `within` narrows where it is looked for; that element itself counts. */
  el(target: Target, within?: Target): Locator {
    const spec = target.kind === 'id' ? { id: target.id } : { text: target.text };
    const root = within === undefined ? this.page : this.el(within);
    return root.locator(targetSelector(spec));
  }

  /** The one element of a target. Fails at once when there is none (4.7: an action without a target) or more
   *  than one (3.2: a target is unique); it never waits for one to appear. */
  async one(target: Target, within?: Target): Promise<Locator> {
    const where = within === undefined ? '' : ` in ${targetText(within)}`;
    if (within !== undefined) {
      const roots = await this.el(within).count();
      if (roots !== 1) {
        throw new Error(
          roots === 0
            ? `${targetText(within)} is not on the screen`
            : `${targetText(within)} is on the screen ${roots} times: a target is unique (3.2)`,
        );
      }
    }
    const locator = this.el(target, within);
    const found = await locator.count();
    if (found === 0) throw new Error(`${targetText(target)}${where} is not on the screen`);
    if (found > 1) {
      throw new Error(`${targetText(target)}${where} is on the screen ${found} times: a target is unique (3.2)`);
    }
    return locator;
  }

  /** Calls a function of the harness's DOM library (`dom.ts`) with the locator's one element. */
  dom<K extends keyof DomLibrary>(locator: Locator, method: K): Promise<ReturnType<DomLibrary[K]>> {
    return locator.evaluate(domCall(method));
  }

  /** A tap at a point of the window, in pt: with a touch, or with the mouse after step 47 (D5.5). */
  async tapAt(x: number, y: number): Promise<void> {
    if (this.device.pointer === 'mouse') await this.page.mouse.click(x, y);
    else await this.page.touchscreen.tap(x, y);
    await this.inputArrived();
  }

  /** Waits until the page has taken every input event sent to it so far. The browser confirms a touch, a
   *  pointer move or a wheel event that no listener blocks before the page's main thread runs it: it runs at
   *  the page's next frame, before that frame's animation callbacks, or in a task of its own. Without this
   *  wait, an event could reach the page after a later read (the needle of the tape read before the last
   *  move) or after S moved on (a fling's move at the wrong instant), as the machine's load decides. So
   *  every gesture waits for it after each event it sends: one frame of the page and a task after it.
   *  A page that went away in the meantime has nothing left to take. */
  async inputArrived(): Promise<void> {
    const page = this.page;
    try {
      await page.evaluate(
        () => new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(() => resolve(), 0))),
      );
    } catch (error) {
      if (page.isClosed() || /Execution context was destroyed|Target .*closed|navigat/i.test(String(error))) return;
      throw error;
    }
  }

  // --- the runner's side ---------------------------------------------------------------------------

  /** A step definition calls this where its row gives the step the settle second only in some cases (steps
   *  79, 86 and 87): the runner then advances S by 1 s after the step (5.3). */
  requestSettle(): void {
    this.settle = true;
  }

  /** For the runner: whether the step asked for the settle second; asking again starts anew. */
  takeSettleRequest(): boolean {
    const asked = this.settle;
    this.settle = false;
    return asked;
  }

  /** Waits until the app is idle (5.2), serving what the servers owe at this instant. Without a running app
   *  it does nothing. A definition never calls it for its own action: the runner does, after every step. */
  idle(): Promise<void> {
    return this.clock.idle();
  }

  /** For the runner: the step has ended, after its wait for idle and its settle second (section 5). */
  async stepEnded(): Promise<void> {
    for (const part of this.parts) await part.stepEnded?.();
  }

  /** For the runner: the real-time limit of the step that starts now (5.5). */
  startStep(): void {
    this.deadline = Date.now() + this.stepLimitMs;
  }

  /** The real milliseconds that the running step has left. */
  timeLeft(): number {
    return this.deadline - Date.now();
  }

  /** Records a failure of the checks of every scenario (4.7); the runner fails the step during which it was
   *  found. */
  fail(message: string): void {
    this.failures.push(message);
  }

  /** For the runner: throws when a check of every scenario has failed. */
  check(): void {
    if (this.failures.length === 0) return;
    const found = this.failures.splice(0);
    throw new Error(found.join('\n'));
  }

  /** At the scenario's end: closes the context. */
  async dispose(): Promise<void> {
    for (const part of this.parts) await part.dispose?.().catch(() => {});
    const context = this.context;
    this.context = null;
    this.appPage = null;
    this.blankPage = null;
    if (context !== null) await context.close().catch(() => {});
  }

  private hookCalls(): HookCalls {
    // Each function below runs in the page: it uses its arguments and the page's globals only.
    const page = (): Page => this.page;
    return {
      settle: (limitMs) => page().evaluate((limit) => window.__sunshine!.settle(limit), limitMs),
      advance: (to, serverDue, limitMs) =>
        page().evaluate(([t, due, limit]) => window.__sunshine!.advance(t, due, limit), [
          to,
          serverDue,
          limitMs,
        ] as const),
      fireDue: (belowOrder, limitMs) =>
        page().evaluate(([below, limit]) => window.__sunshine!.fireDue(below, limit), [belowOrder, limitMs] as const),
      netLog: (from) => page().evaluate((index) => window.__sunshine!.netLog(index), from),
      netSettled: (order, limitMs) =>
        page().evaluate(([o, limit]) => window.__sunshine!.netSettled(o, limit), [order, limitMs] as const),
      camera: () => page().evaluate(() => window.__sunshine!.camera()),
      frames: (fromSeq) => page().evaluate((seq) => window.__sunshine!.frames(seq), fromSeq),
      computations: () => page().evaluate(() => window.__sunshine!.computations()),
      positions: () => page().evaluate(() => window.__sunshine!.positions()),
      setHorizons: (horizons) => page().evaluate((h) => window.__sunshine!.setHorizons(h), horizons),
      setSun: (sun) => page().evaluate((s) => window.__sunshine!.setSun(s), sun),
      work: (work, view) => page().evaluate(([w, v]) => window.__sunshine!.works.run(w, v), [work, view] as const),
    };
  }
}
