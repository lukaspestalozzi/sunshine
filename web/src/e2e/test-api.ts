/**
 * The test seam contract of the website (docs/web-architecture.md section 5). Trust-critical
 * (PROJ-3): the step definitions in `web/test/bdd/` read the app only through this contract and the
 * DOM; the e2e build implements it (architecture section 4), the production build never contains it.
 *
 * Types and constants only: no behaviour. Contract 1, for `openspec/STEPS.md` 1.1 (steps 1–250).
 *
 * Units, unless a field says otherwise: instants are epoch milliseconds of S, the simulated clock
 * (STEPS.md 5.1); durations are milliseconds; positions are decimal degrees; points and sizes are
 * page CSS px, which are pt (DOM-31); heights and distances are metres.
 *
 * How a scenario uses it (STEPS.md 4, architecture section 5):
 *  - The definitions collect the world of the Given steps as a `WorldAtLaunch`. A launch is a new
 *    page (a reload: the same page) on which they exposed the bindings `WORLD_BINDING` and
 *    `TILE_BODY_BINDING` with `page.exposeBinding`; the e2e entry calls `WORLD_BINDING` at every
 *    page load before the app starts, builds its simulation from the answer, installs
 *    `window[TEST_API_GLOBAL]` and only then starts the app (or, in mode `works`, only the works).
 *  - While the page runs, the page holds the live world (S, the rules with what is left of them,
 *    the HTTP cache, held requests); a world step changes it through `world.*`. Before the page is
 *    closed, reloaded or left, the definitions read `world.snapshot()` and `net.log()` and carry
 *    them into the next launch.
 *  - Every step ends with `idle()` (or an advance of S, which ends idle) under the real-time limit
 *    of the definitions (STEPS.md 5.5).
 *  - Unused, the seam changes nothing: it adds no listener and no timer to the app, and only
 *    answers calls. The records it keeps (request log, frames, computations, selected times,
 *    positions) are kept for the current page load only.
 */

/** The contract's version: `SunshineTestApi.contract` and `WorldAtLaunch.contract`. */
export const CONTRACT_VERSION = 1;

/** The global under which the e2e build installs the seam: `window.__sunshineTest`. */
export const TEST_API_GLOBAL = '__sunshineTest';

/** The binding that the e2e entry calls, once per page load, for the world of this launch. */
export const WORLD_BINDING = '__sunshineWorldAtLaunch';

/**
 * The binding through which the page's simulated servers obtain the body of a tile answer
 * (`TileBodyRequest` → `TileBody`). The definitions draw elevation tiles from the scenario's
 * terrain (STEPS.md 4.3: lossless WebP, encoded once per content and run), serve the pinned tiles of
 * `spec/testdata/` by `manifest.csv` (a tile outside the scenario's sets fails the scenario,
 * STEPS.md 4.7) and make the map tiles (an opaque white 256 px PNG by default, STEPS.md 4.1). The
 * page keeps a work token while it waits for the binding (architecture section 4: "sim-server
 * synthesis"), so S does not move meanwhile.
 */
export const TILE_BODY_BINDING = '__sunshineTileBody';

// --- servers and addresses -----------------------------------------------------------------------

/** The three servers of NET-3. */
export type Host = 'tile.opentopomap.org' | 'tiles.mapterhorn.com' | 'photon.komoot.io';
export const HOSTS: readonly Host[] = ['tile.opentopomap.org', 'tiles.mapterhorn.com', 'photon.komoot.io'];

/** The endpoints of DATA-4 (Appendix A); `{z}/{x}/{y}` is a tile key (DOM-6). */
export const TILE_URL_TEMPLATE = {
  map: 'https://tile.opentopomap.org/{z}/{x}/{y}.png',
  dem: 'https://tiles.mapterhorn.com/{z}/{x}/{y}.webp',
} as const;
export const PHOTON_ENDPOINT = 'https://photon.komoot.io/api/';

export interface LatLon {
  lat: number;
  lon: number;
}
export interface Point {
  x: number;
  y: number;
}
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}
/** A tile key `z/x/y` (DOM-6), e.g. `12/2137/1445`. */
export type TileKey = string;
export type TileKind = 'map' | 'dem';

// --- the world at a launch ---------------------------------------------------------------------------

/** Steps 5 and 7: online; offline (requests fail at once); a network without internet access. */
export type Connectivity = 'online' | 'offline' | 'no-internet';
/** Step 26 on the web: `precise` and `approximate` are both `granted` (WEB-13). */
export type Access = 'not-decided' | 'granted' | 'refused' | 'refused-for-good';
/** Step 29 on the web; `allow` stands for both "allows precise/approximate access". */
export type PromptAnswer = 'allow' | 'refuse' | 'refuse-for-good' | 'close';

/**
 * The world of one launch. The definitions build it from the Given steps for the first launch and
 * from `world.snapshot()` plus the world steps given while the app was closed for every later one.
 */
export interface WorldAtLaunch {
  contract: typeof CONTRACT_VERSION;
  /** `app`: the app starts as a launch by the user. `works`: no map screen; only `works.measure`
   *  and the clock are used (the timing steps of STEPS.md 6.16, which run without a launch step). */
  mode: 'app' | 'works';
  /** 1, 2, … in the scenario (WEB-22 counts per page load; the definitions join the logs). */
  launch: number;
  /** S at this launch (step 1; S carries across launches and moves only by steps). */
  now: number;
  /** The device's zone, which this launch keeps until its end (step 2, DOM-15). */
  timeZone: string;
  connectivity: Connectivity;
  /** The answer rules of steps 8–18 in the order given, with what is left of `next` rules. */
  rules: AnswerRule[];
  /** Step 19: tiles whose content and validators changed on the server, with their version. */
  tileVersions: TileVersion[];
  terrain: TerrainSpec;
  /** Steps 23 and 24: profiles used as the point horizon within 0.00015° of `at` (STEPS.md 4.3). */
  horizons: InjectedHorizon[];
  /** Step 202: the sun position of the selected location at the selected instant; null: computed. */
  sun: SyntheticSun | null;
  location: {
    switchedOn: boolean; // step 25
    access: Access; // step 26
    /** Step 28; reaches the app only while access is granted (architecture section 8). */
    lastKnown: { at: LatLon; accuracyM: number; receivedAt: number } | null;
    /** Step 203: the compass heading the device reports, 0° = north, clockwise; null: none. */
    headingDeg: number | null;
  };
  storage: {
    refused: boolean; // step 40
    /** Step 42: the site's data were cleared while the app was closed: a fresh install. Applied
     *  before the app starts and before `seed`. The browser's HTTP cache was cleared with it:
     *  `httpCache` holds only what was cached after the clearing (step 207). */
    clearBeforeLaunch: boolean;
    failNextRemoval: 'saved-places' | null; // step 41
    /** Data to put into the site's storage with the app's own codecs before the app starts,
     *  over what is stored (later rows win); null: nothing. Applied once, at this launch. */
    seed: StorageSeed | null;
  };
  /** The browser's HTTP cache for the three servers (step 207 and the answers of earlier launches).
   *  The e2e transport answers from it as the browser would (RFC 9111 freshness on S, conditional
   *  requests with its validators); an answer it gives reaches no server and is not logged. */
  httpCache: HttpCacheEntry[];
  device: {
    /** Step 44 (web only): the safe-area insets, set as `--safe-*` on `:root`. */
    insets: Insets;
    wakeLockAvailable: boolean; // step 50
    /** False while the page is hidden: the app in the background (step 55), the screen off (57). */
    visible: boolean;
  };
}

export interface Insets {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface TileVersion {
  kind: TileKind;
  key: TileKey;
  /** 0 is the original; each step 19 adds 1. The content and every validator differ per version. */
  version: number;
}

export interface SyntheticSun {
  azimuthDeg: number;
  /** The geometric elevation h (DOM-20); the app derives the apparent one (DOM-21). */
  elevationDeg: number;
}

export interface StorageSeed {
  /** Step 33 rows as written (entry labels and values as the Settings page shows them), except:
   *  `Last view` as `<lat>, <lon>, <zoom>` in decimal degrees; `unreadable` stores a value that
   *  cannot be read, e.g. one of another type (SET-19). Step 35 is the row
   *  `First-run hint` = `dismissed`. */
  settings?: { setting: string; value: string }[];
  /** Step 34: the stored settings cannot be read as a whole. */
  settingsUnreadable?: true;
  /** Step 36: saved places and a saved answer, as if Photon had answered `text` (normalized) at
   *  the rounded crosshair `rounded` at the instant `receivedAt`. */
  savedAnswers?: { text: string; rounded: LatLon; receivedAt: number; places: PlaceRow[] }[];
}

/** A row of steps 18 and 36: one GeoJSON feature. `''` for `<empty>`, `'  '` for `<blank>`; an
 *  absent field is left out of the feature. */
export interface PlaceRow {
  osm: string; // `N31664302`: osm_type and osm_id
  lat: number;
  lon: number;
  key?: string; // osm_key
  value?: string; // osm_value
  type?: string;
  name?: string;
  street?: string;
  housenumber?: string;
  city?: string;
  county?: string;
  state?: string;
  countrycode?: string;
  /** `<west>, <north>, <east>, <south>` in degrees. */
  extent?: [west: number, north: number, east: number, south: number];
}

// --- answer rules (STEPS.md 6.2) --------------------------------------------------------------------------

/** The requests a rule applies to (STEPS.md 3.6). `zooms`: the tile zooms it applies to. */
export type RequestMatch =
  | { every: Host }
  /** The next `count` requests to the host sent from the rule on; `count` is what is left. */
  | { next: Host; count: number }
  | { mapTiles: true; zooms?: number[]; key?: TileKey }
  | { demTiles: true; zooms?: number[]; key?: TileKey }
  /** `q` is the decoded `q` parameter that a request must equal. */
  | { searches: true; q?: string };

/**
 * One rule; each sets one aspect of an answer (STEPS.md 6.2). For each aspect, the latest rule
 * that matches the request decides; a `reset` rule (step 14) makes every earlier rule stop
 * applying to the requests it matches. A rule applies to requests sent from then on and to held
 * requests when they are answered (step 13). A `next` rule lapses once used.
 */
export type AnswerRule = { match: RequestMatch } & (
  | { status: number; header?: string } // step 8: that status, empty body; header "Name: value"
  | { delayMs: number } // step 9
  | { hold: true } // step 10 (and step 11 on the web)
  | { refuse: true } // step 11: no connection; on the web the same as `hold` (STEPS.md 6.2)
  | { networkError: true } // step 12
  | { defect: Defect } // step 15
  | { addHeader: string } // step 16: added to the 200 and 304 answers, "Name: value"
  | { fileKiB: number } // step 17: valid images padded to that whole number of KiB
  | { places: PlaceRow[] } // step 18
  | { reset: true } // step 14
);

/** Step 15: HTTP 200 with that defect. */
export type Defect =
  | 'unreadable-body' // a body that is no JSON (search) or no image (tile)
  | 'undecodable-file' // a file that is no WebP (elevation tile)
  | { imagePx: [width: number, height: number] } // a valid image of that size
  | { topLeftHeightM: number }; // the terrain's tile with its top-left pixel at that height

// --- terrain and horizons (STEPS.md 4.3, 6.3) -------------------------------------------------------------

export type TerrainSpec =
  | { plain: number } // step 20, m
  | { synthetic: { anchor: LatLon; rows: TerrainRow[] } } // step 21 (B.6)
  | { pinned: string[] }; // step 22: the tile sets of B.11

/** A row of step 21, in the order written. Distances in m; azimuths clockwise, both ends included. */
export type TerrainRow =
  | { part: 'ground' | 'plain'; heightM: number }
  | {
      part: 'sector';
      fromM: number;
      toM: number;
      azimuths: [number, number];
      height: { m: number } | { aboveEyeM: number } | { atDeg: number };
    }
  | { part: 'band'; northFromM: number; northToM: number; heightM: number }
  | { part: 'no-heights'; fromM: number; toM: number; azimuths: [number, number] };

export interface InjectedHorizon {
  at: LatLon;
  /** Later rows override earlier ones; together they cover every grid azimuth of HOR-1.
   *  `upperDeg` null: a complete azimuth; else `angleDeg` is the lower bound (HOR-6). */
  rows: { azimuths: [number, number]; angleDeg: number; upperDeg: number | null }[];
}

// --- tile bodies (TILE_BODY_BINDING) ------------------------------------------------------------------------

/** What the page asks the definitions for when it answers a tile request with HTTP 200 (also a
 *  200 that a 304 revalidates). The page decides status, delay, hold and headers by the rules. */
export interface TileBodyRequest {
  kind: TileKind;
  key: TileKey;
  /** The tile's version on the server (step 19). */
  version: number;
  /** The world's terrain when the answer is made (elevation tiles). */
  terrain: TerrainSpec;
  defect: Defect | null;
  fileKiB: number | null;
}

export interface TileBody {
  /** 200: the body below. 404: a pinned tile that is not published (manifest status 404).
   *  500: a synthetic tile that touches a position without a height (STEPS.md 4.3), or a pinned
   *  tile outside the scenario's sets, which has also failed the scenario (STEPS.md 4.7). */
  status: 200 | 404 | 500;
  /** `image/png`, `image/webp` or `application/octet-stream`; '' when the status is not 200. */
  contentType: string;
  /** The body, base64; '' when the status is not 200. */
  bodyBase64: string;
}

// --- the browser's HTTP cache (step 207) --------------------------------------------------------------------

export interface HttpCacheEntry {
  /** The cache key: the address as the app requests it (TILE_URL_TEMPLATE for tiles). */
  url: string;
  /** S at which the answer was received; its age is S minus this. */
  receivedAt: number;
  status: number;
  /** The answer's headers, names in lower case (rules' headers, content type, CORS). */
  headers: Record<string, string>;
  /** How to make the body again: a tile through TILE_BODY_BINDING, or the answer's text. */
  body: { tile: TileBodyRequest } | { text: string };
}

// --- the request log (STEPS.md 4.2) --------------------------------------------------------------------------

export interface LoggedRequest {
  /** Order of sending within the launch, from 1. */
  seq: number;
  launch: number;
  /** S when the app handed the request to the transport after its own waits (STEPS.md 5.4). */
  sentAt: number;
  host: Host | 'other';
  /** The address as sent, percent-encoding included. */
  url: string;
  method: string;
  /** The body as sent; null for none. */
  body: string | null;
  /** The headers the app set itself (NET-2: none). */
  appHeaders: Record<string, string>;
  /** The fetch options the app passed: mode, credentials, cache, redirect, referrerPolicy. */
  init: Record<string, string>;
  /** The request on the wire, by the e2e transport's documented model of Chromium (architecture
   *  section 4): every header it carries, names in lower case — the app's, `referer`, `origin`,
   *  the conditional headers that the HTTP cache adds (`if-none-match`, `if-modified-since`) and
   *  those that cache modes add (`cache-control`, `pragma`) — and whether a CORS preflight
   *  preceded it. The browser's constant headers (user agent, accept, sec-*) are left out. */
  wire: { headers: Record<string, string>; preflight: boolean };
  /** This host's requests in progress right after this one was sent, this one included (NET-5). */
  inProgressAtSend: number;
  /** How it ended: answered (with its status), failed (network error, timeout of the app's
   *  own), cancelled by the app, or failed at once because the device was offline. */
  end: { at: number; outcome: 'answered' | 'failed' | 'cancelled' | 'offline'; status?: number } | null;
}

// --- records of the app's work and drawing (STEPS.md 4.6, items 3, 8–11) -----------------------------

export interface Camera {
  lat: number;
  /** Continuous (not wrapped) longitude of the centre. */
  lon: number;
  zoom: number;
  bearing: 0;
  tilt: 0;
}

/** One frame that the map drew (steps 238–240). */
export interface MapFrame {
  /** Order within the launch, from 1. */
  seq: number;
  launch: number;
  /** S when the frame was drawn. */
  at: number;
  camera: Camera;
  /** The map tiles drawn in this frame, with their bounds on the page. */
  tiles: { key: TileKey; bounds: Rect }[];
  /** The colours of the map's own layers in this frame (the tile layer with the overlay layer at
   *  its opacity drawn over it; without the marks of `#crosshair`, `#sun-line`, `#position-dot`,
   *  `#position-accuracy` and without any element over the map), over the whole map in device
   *  pixels: `[0xRRGGBB, number of pixels]` per distinct colour. */
  colours: [rgb: number, count: number][];
}

/** A computation of STEPS.md 3.3's `{computation}` (steps 241, 242). */
export interface ComputationEvent {
  seq: number;
  launch: number;
  at: number;
  /** `sun-shade`: one step of a `Sun & shade` day (SHADE-12), the selected time's included.
   *  `horizon`: the crosshair's horizon profile (HOR-10); not the agreement check's, not cells'. */
  kind: 'sun-shade' | 'horizon';
  /** A start, its end, or its abandonment before its end (a resumed step starts again). */
  event: 'start' | 'end' | 'abandon';
  /** Pairs a start with its end or abandonment. */
  id: number;
  /** `sun-shade`: the day's identity (visible area, date, cell size and step), the same string
   *  for the same day within a launch (DOM-13, SHADE-13). */
  day?: string;
  /** `sun-shade`: the start of the step, epoch ms. */
  step?: number;
}

/** A change of the selected time (step 249). */
export interface SelectedTimeChange {
  seq: number;
  launch: number;
  at: number;
  /** The new selected instant, epoch ms. */
  time: number;
}

/** A position that reached the app's own code from its request for positions and was used (206). */
export interface TakenPosition {
  launch: number;
  at: number;
  position: LatLon;
  accuracyM: number;
}

/** The options of the app's running request for positions (step 205), as passed to the browser. */
export interface PositionRequest {
  enableHighAccuracy: boolean;
  maximumAge?: number;
  timeout?: number;
}

// --- timing works (STEPS.md 6.16) -------------------------------------------------------------------------

export type WorkName =
  | 'sun' // the sun position, events and day length at the timed view's centre (PERF-3)
  | 'altitude' // the altitude at the timed view's centre (PERF-4)
  | 'horizon' // the horizon at the timed view's centre (PERF-5)
  | 'sun-periods' // the sun periods at the timed view's centre, from its horizon (PERF-6)
  | 'overlay' // the overlay of the timed view, one time (PERF-7)
  | 'fresh-day' // a fresh day of the timed view
  | 'day-after-pan' // the day after a pan by half its width to the east, the day before kept
  | 'fresh-day-after-pan'; // a fresh day of the view after that pan, without a kept day

export interface WorkRequest {
  work: WorkName;
  warmups: number;
  repetitions: number;
  /** Runs per sample (sample = total / batch), for sub-millisecond works; default 1. */
  batch?: number;
  /** Step 194. */
  view: {
    widthPt: number;
    heightPt: number;
    zoom: number;
    centre: LatLon;
    at: number;
    resolution: 'Fast' | 'Normal' | 'Detailed';
  };
}

export interface WorkMeasurement {
  /** Distinct elevation tiles read in the cold run (step 198). */
  coldTiles: TileKey[];
  /** Real time of the work per sample, without waits for tiles. */
  samplesMs: number[];
  medianMs: number;
}

// --- the seam -------------------------------------------------------------------------------------------------

export interface SunshineTestApi {
  readonly contract: typeof CONTRACT_VERSION;
  /** Resolves when the map screen is mounted and the launch's own work has started (mode `app`),
   *  or when the works can run (mode `works`). */
  readonly ready: Promise<void>;

  readonly clock: {
    now(): number;
    /** STEPS.md 5.4: S moves to t + ms through every due instant, waiting for idle at each (each
     *  wait limited to `realTimeLimitMs` of real time); resolves with the app idle at t + ms.
     *  Rejects with Error('runaway: …') past 100 000 due instants, Error('busy: <labels>') at a
     *  limit. */
    advance(ms: number, realTimeLimitMs: number): Promise<void>;
    /** As `advance` to the instant t; rejects when t < now(). */
    advanceTo(t: number, realTimeLimitMs: number): Promise<void>;
    /** Advances to the next due instant ≤ limit and waits for idle there; resolves with that
     *  instant, or with null (S unchanged) when nothing is due up to the limit. */
    advanceToNextDue(limit: number, realTimeLimitMs: number): Promise<number | null>;
  };
  /** Resolves when the app is idle (STEPS.md 5.2), timers due at or before S having fired;
   *  rejects with Error('busy: <labels>') after `realTimeLimitMs` of real time. */
  idle(realTimeLimitMs: number): Promise<void>;
  /** The labels of the work that keeps the app from being idle now. */
  busy(): string[];

  readonly world: {
    /** The live world now, for the next launch: S, rules with what is left, cache, … */
    snapshot(): WorldAtLaunch;
    /** Step 2 after the launch: the device's zone; the running app keeps its own (DOM-15). */
    setTimeZone(zone: string): void;
    /** Steps 5 and 7: fires `online`/`offline` as the app sees them. */
    setConnectivity(c: Connectivity): void;
    addRule(rule: AnswerRule): void;
    /** Step 13: answers now, by their other rules, the requests held at that host. */
    answerHeld(host: Host): void;
    /** Step 14: adds `{ match, reset: true }`. */
    resetRules(match: RequestMatch): void;
    /** Step 19: new content and new validators for the tile. */
    changeTile(kind: TileKind, key: TileKey): void;
    setTerrain(t: TerrainSpec): void;
    setHorizon(h: InjectedHorizon): void;
    /** Step 202; shows from the app's next computation of the sun position. */
    setSun(sun: SyntheticSun | null): void;
    setLocationSwitch(on: boolean): void;
    /** Step 26 after the launch: a change made outside the app (LOC-7). */
    setLocationAccess(a: Access): void;
    /** Step 27: a position at the current S; reaches the app only while it watches positions,
     *  else it becomes the device's last known position (STEPS.md 4.4). */
    reportPosition(at: LatLon, accuracyM: number): void;
    /** Step 203: from now on the device reports this heading, as `deviceorientationabsolute` and
     *  `deviceorientation` events (absolute, alpha = (360 − heading) mod 360). */
    reportHeading(deg: number): void;
    /** Step 31: whether the browser's location prompt is open. */
    promptOpen(): boolean;
    /** Step 29: answers the open prompt; throws when none is open. */
    answerPrompt(a: PromptAnswer): void;
    /** Step 32: whether the app has a running request for positions (LOC-15). */
    receivingPositions(): boolean;
    /** Step 205: the options of that running request; null when there is none. */
    positionRequest(): PositionRequest | null;
    /** Step 206: the positions the app took in this launch, in order. */
    takenPositions(): TakenPosition[];
    /** Step 41. */
    failNextRemoval(what: 'saved-places'): void;
    /** Step 44 later in a scenario, together with the viewport that the definitions set. */
    setInsets(i: Insets): void;
    /** Steps 55–57: the page becomes hidden or visible (`visibilitychange` as the app sees it). */
    setVisible(visible: boolean): void;
    /** Step 161: whether the app holds a screen wake lock now. */
    wakeLockHeld(): boolean;
  };

  readonly net: {
    /** The requests of this launch to the three servers and to other hosts through the app's
     *  transport, in the order sent. The definitions join the launches. */
    log(): LoggedRequest[];
    /** What fails the scenario (STEPS.md 4.7) that the page saw: a request of the app to another
     *  host through its transport. (Tiles outside the pinned sets and requests that bypass the
     *  transport are seen by the definitions themselves.) */
    violations(): string[];
  };

  /** STEPS.md 4.6 item 3: the camera (steps 141–143, 247) and the map's projection now. */
  readonly camera: {
    get(): Camera;
    /** Where the map draws the position now, page px (may lie outside the window). */
    project(at: LatLon): Point;
    unproject(p: Point): LatLon;
    /** Metres on the ground per pt at that latitude at the current zoom (DOM-5). */
    metresPerPt(lat: number): number;
  };

  /** STEPS.md 4.6 item 9: the frames the map has drawn in this launch, in order, after `afterSeq`
   *  (all when omitted). */
  readonly map: {
    frames(afterSeq?: number): MapFrame[];
  };

  readonly tape: {
    /** Where the instant `t` of the selected day lies on the time tape's strip now, at the strip's
     *  vertical middle, page px; also outside the visible span. Null outside the selected day. */
    pointAt(t: number): Point | null;
    /** STEPS.md 4.6 item 10: every change of the selected time in this launch, in order. */
    selectedTimes(): SelectedTimeChange[];
  };

  /** STEPS.md 4.6 item 11: the computations of this launch, in order. */
  computations(): ComputationEvent[];

  readonly stored: {
    /** Step 179: the saved places (SRCH-20) by key and title. */
    savedPlaces(): Promise<{ key: string; title: string }[]>;
    /** Step 180: the saved answers by normalized text. */
    savedAnswers(): Promise<{ text: string; rounded: LatLon; receivedAt: number }[]>;
  };

  readonly app: {
    /** ABOUT-2's version name, for the placeholder `<version>`. */
    versionName(): string;
    /** Uncaught errors and unhandled rejections of the page so far (STEPS.md 4.7). */
    errors(): string[];
    /** The `Overlay opacity` in effect now, 0–1 (6.12's classification of overlay pixels). */
    overlayOpacity(): number;
  };

  /** STEPS.md 4.6 item 6: the works of 6.16, run by the app's own code (architecture section 6). */
  readonly works: {
    measure(r: WorkRequest): Promise<WorkMeasurement>;
  };
}

declare global {
  interface Window {
    __sunshineTest?: SunshineTestApi;
    __sunshineWorldAtLaunch?: () => Promise<WorldAtLaunch>;
    __sunshineTileBody?: (request: TileBodyRequest) => Promise<TileBody>;
  }
}

// --- drawn states and other DOM facts (UI-49, UI-54) -----------------------------------------------------

/**
 * The attributes through which the definitions read drawn states (UI-54), in both builds, on the
 * elements with these test ids (`data-testid`). Values are as listed; numbers in decimal.
 */
export const DRAWN_STATE = {
  /** `#sun-line`: `data-style` solid|dashed|dotted, `data-azimuth` degrees, `data-length` pt. */
  sunLine: ['data-style', 'data-azimuth', 'data-length'],
  /** `#sun-state`: `data-state` sun|shade|night|unknown|not computed. */
  sunState: ['data-state'],
  /** `#position-dot`: `data-fresh` fresh|old, `data-lat`, `data-lon`. */
  positionDot: ['data-fresh', 'data-lat', 'data-lon'],
  /** `#settings-button`, `#location-button`, `#attribution-button`: `data-symbol`, the symbol's
   *  name (UI-37); `#location-button` also `data-icon` pulsing|dimmed|steady. */
  symbol: ['data-symbol'],
  locationIcon: ['data-icon'],
  /** `#time-tape-strip`: `data-steps`, JSON `[[startEpochMs, endEpochMs, state], …]` for every
   *  step of the selected day in order, state as `#sun-state`'s. */
  strip: ['data-steps'],
  /** `#time-tape`: `data-hour-labels`, the hour labels over the whole selected day, in order,
   *  separated by one space (TIME-9). */
  hourLabels: ['data-hour-labels'],
  /** `#time-tape-needle`: `data-time`, the exact time at the needle, epoch ms (TIME-11). */
  needle: ['data-time'],
  /** STEPS.md 4.6 item 13, step 233: every icon of the app's own surfaces (UI-37), on the element
   *  that draws it (an inline `svg`, an `img`, or a glyph of the symbol font): `data-icon-set` (the
   *  symbol set, e.g. `Material Symbols Rounded`), `data-icon-name` (the symbol's name in the set,
   *  e.g. `my_location`), `data-icon-weight` (e.g. `400`), `data-icon-fill` (`0` or `1`),
   *  `data-icon-grade` (e.g. `0`) and `data-icon-opsz` (e.g. `24`). Step 233 takes every visible
   *  `svg` or `img` outside `#map` as an icon, which must carry them itself or lie inside an
   *  element that does. */
  icon: ['data-icon-set', 'data-icon-name', 'data-icon-weight', 'data-icon-fill', 'data-icon-grade', 'data-icon-opsz'],
} as const;

/**
 * How the definitions measure an element (STEPS.md 6.11, UI-23, UI-45), given as markers where the
 * element with the test id is not itself what is measured:
 *  - visible bounds: the border box of the element's descendant-or-self marked `data-visible-bounds`
 *    (e.g. the attribution button's circle inside its 48 pt touch box), else its own border box;
 *  - touch box (steps 127, 129, 130, 229): the border box of its descendant-or-self marked
 *    `data-touch-target`, else its own border box. A touch box may extend beyond the visible
 *    bounds (UI-45), so the marked element may be the wrapper with the test id itself.
 */
export const BOUNDS_MARKER = { visible: 'data-visible-bounds', touch: 'data-touch-target' } as const;

/**
 * Step 225: the website's format of DEBUG-5's tile lines, which the definitions read. A line of
 * `#debug-box` reads `<label> <total> (<n> network, <m> memory, <u> unavailable)`, e.g.
 * `Horizon tiles 12 (12 network, 0 memory, 0 unavailable)`, or `<label> –` before any count. The
 * definitions take the count before ` network`, ` storage` and ` memory`; a source the line does
 * not give counts 0.
 */
export const DEBUG_TILE_LINE_FORMAT = '<label> <total> (<n> network, <m> memory, <u> unavailable)';

/** The input contract of the definitions (architecture section 5), for the app's recognisers. */
export const INPUT = {
  /** A drag without a fling holds still at least this long, real time, before the release. */
  dragHoldBeforeReleaseMs: 100,
  /** A fling releases at most this long, real time, after its last fast move. */
  flingReleaseWithinMs: 16,
  /** A map fling moves at least this fast at release (step 65); a tape fling (step 77) 1500. */
  mapFlingPtPerS: 2000,
  tapeFlingPtPerS: 1500,
  /** One wheel notch (step 73): `deltaY` −100 forward (zoom in), +100 backward. */
  wheelNotchDeltaY: 100,
  /** A trackpad pinch (step 66 after step 47) is, as Chromium delivers it, `wheel` events with
   *  `ctrlKey` whose `deltaY` add up to −100 · ln(scale): a pinch of scale 2^n zooms n levels. */
  trackpadPinchDeltaYPerLnScale: -100,
} as const;
