import { expect, type Page, type Request, type Route } from '@playwright/test';
import { elevationTile } from '../height-tile.ts';
import { answerTo } from '../photon-answers.ts';
import { routeTile } from '../route-tile.ts';
import type { TileRange } from '../../src/core/region.ts';
import type { KeptContent } from '../../src/platform/port.ts';
import { tilePicture } from '../tile-picture.ts';
import { winterTile } from '../winter-tile.ts';

export interface TileRequest {
  readonly z: number;
  readonly x: number;
  readonly y: number;
  readonly start: number;
  end?: number;
  readonly headers: Record<string, string>;
}

export interface Answer {
  readonly status?: number;
  readonly headers?: Record<string, string>;
  /** Never answer. */
  readonly hang?: boolean;
  /** Milliseconds before the answer. */
  readonly delay?: number;
  /** In place of the tile. */
  readonly body?: Buffer;
  /** Hang up without an answer. */
  readonly hangUp?: boolean;
}

interface Place {
  readonly lat: number;
  readonly lon: number;
  readonly zoom: number;
}
export const INTERLAKEN: Place = { lat: 46.6863, lon: 7.8632, zoom: 13 };
export const LAUTERBRUNNEN: Place = { lat: 46.5935, lon: 7.9091, zoom: 13 };
/** Where the crosshair stands in the usual window of 390 × 844 pt. */
export const CROSSHAIR = { x: 195, y: 346.04 };

/** Our answers in place of a server of tiles. */
class Server {
  readonly requests: TileRequest[] = [];
  answer: (z: number, x: number, y: number) => Answer = () => ({});
  readonly type: string;
  readonly tile: (z: number, x: number, y: number) => Buffer;

  constructor(type: string, tile: (z: number, x: number, y: number) => Buffer) {
    this.type = type;
    this.tile = tile;
  }
}

/** A request to Photon. */
export interface SearchRequest {
  /** What it asks, as Photon gets it. */
  readonly question: URLSearchParams;
  readonly start: number;
  end?: number;
  readonly headers: Record<string, string>;
}

/** What Photon answers: a text, the status of a failure, or nothing at all. It can take its time. */
export interface SearchAnswer extends Pick<Answer, 'status' | 'headers' | 'hang' | 'delay' | 'hangUp'> {
  readonly text?: string;
}

/** What a phone has kept for the page. */
interface PhoneKept {
  readonly settings?: Record<string, unknown>;
  /** The page's state, when the system had ended the app. */
  readonly state?: Record<string, unknown>;
  readonly content?: Partial<KeptContent>;
}

const TILE_PATH = /^\/(\d+)\/(\d+)\/(\d+)\.(?:png|jpeg|webp)$/;

/** Sunshine in a browser, with our own answers in place of those of OpenTopoMap, swisstopo and Mapterhorn. */
export class MapPage {
  readonly maps = new Server('image/png', tilePicture);
  readonly winter = new Server('image/jpeg', winterTile);
  readonly routes = new Server('image/png', routeTile);
  readonly elevation = new Server('image/webp', elevationTile);
  /** Photon's part. */
  readonly searches: SearchRequest[] = [];
  answerSearch: (text: string) => SearchAnswer = () => ({});
  /** Which tiles a phone app has stored. */
  isStored: (source: string, z: number, x: number, y: number) => boolean = () => false;
  /** Every other address that the page asked. */
  readonly others: string[] = [];
  /** Whether the user has seen the hint of the first start. */
  knowsHint = true;
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async open(address = './'): Promise<void> {
    const servers = [
      ['https://tile.opentopomap.org', this.maps],
      ['https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.pixelkarte-farbe-winter/default/current/3857', this.winter],
      ['https://wmts.geo.admin.ch/1.0.0/ch.swisstopo-karto.skitouren/default/current/3857', this.routes],
      ['https://tiles.mapterhorn.com', this.elevation],
    ] as const;
    const onItsWay = new Map<Request, { end?: number }>();
    // The page may drop a request.
    this.page.on('requestfailed', (request) => {
      const dropped = onItsWay.get(request);
      if (dropped) dropped.end ??= Date.now();
    });
    await this.page.route((url) => url.hostname !== 'localhost', async (route) => {
      const url = new URL(route.request().url());
      if (url.origin === 'https://photon.komoot.io' && url.pathname === '/api/') {
        const search: SearchRequest = { question: url.searchParams, start: Date.now(), headers: await route.request().allHeaders() };
        onItsWay.set(route.request(), search);
        return this.search(search, route);
      }
      const [address, server] = servers.find(([start]) => url.href.startsWith(start)) ?? [];
      const [z, x, y] = (TILE_PATH.exec(url.href.slice(address?.length)) ?? []).slice(1).map(Number) as [number, number, number];
      if (!server || y === undefined) {
        this.others.push(url.href);
        return route.abort();
      }
      const request: TileRequest = { z, x, y, start: Date.now(), headers: await route.request().allHeaders() };
      server.requests.push(request);
      onItsWay.set(route.request(), request);
      const { status = 200, headers = {}, hang, hangUp, delay = 0, body = server.tile(z, x, y) } = server.answer(z, x, y);
      if (hang) return;
      if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
      request.end ??= Date.now();
      if (hangUp) return route.abort();
      await route
        .fulfill({
          status,
          contentType: server.type,
          headers: { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store', ...headers },
          body: status === 200 ? body : '',
        })
        // The page may have dropped the request in the meantime.
        .catch(() => undefined);
    });
    if (this.knowsHint) await this.remember({ settings: {} });
    await this.page.goto(address);
  }

  /** Photon answers with what it is known to say, or as a test has it. */
  private async search(request: SearchRequest, route: Route): Promise<void> {
    this.searches.push(request);
    const text = request.question.get('q') ?? '';
    const { status = 200, headers = {}, hang, hangUp, delay = 0, text: body = answerTo(text) } = this.answerSearch(text);
    if (hang) return;
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    request.end ??= Date.now();
    if (hangUp) return route.abort();
    await route
      .fulfill({
        status,
        contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store', 'Sunshine-From': 'network', ...headers },
        body: status === 200 ? body : '',
      })
      .catch(() => undefined);
  }

  /** For tests of the height alone: every elevation tile is then asked for the height. */
  async withoutHorizon(): Promise<void> {
    await this.page.route('**/horizon-worker-*.js', (route) => route.abort());
  }

  /** Takes the panel away from above the map, for tests that look at the map's picture. */
  async withoutPanel(): Promise<void> {
    await this.panel.evaluate((panel) => {
      panel.style.visibility = 'hidden';
    });
  }

  /** What an earlier visit left. The page finds it at its first start. */
  async remember({ settings, view }: { settings?: Record<string, unknown>; view?: { lat: number; lon: number; zoom: number } }): Promise<void> {
    const known = settings && { hintDismissed: this.knowsHint, ...settings };
    const texts = Object.entries({ settings: known, state: view && { view } }).flatMap(([name, value]) =>
      value ? [[`sunshine2:${name}`, JSON.stringify(value)] as const] : [],
    );
    await this.page.addInitScript((all) => {
      for (const [name, text] of all) if (localStorage.getItem(name) === null) localStorage.setItem(name, text);
    }, texts);
  }

  /**
   * The page starts as in a phone app: with what the iPhone's shell gives it, and our servers behind the shell's gate.
   * `told` has what the page says to the shell, and `clears` is how clearing the kept tiles goes. The shelves are empty.
   * The phone keeps the regions, but it downloads nothing by itself.
   */
  async becomePhoneApp({ settings, state, content }: PhoneKept = {}): Promise<void> {
    const start = {
      isLaunch: !state,
      kept: state ? JSON.stringify(state) : null,
      settings: JSON.stringify({ hintDismissed: this.knowsHint, ...settings }),
    };
    const sunshineRegions: KeptContent = { regions: [], bytes: { map: 0, elevation: 0, winter: 0, routes: 0 }, ...content };
    await this.page.addInitScript(([sunshineStart, sunshineRegions]) => {
      const told: [string, string][] = [];
      const keep = (change: (regions: KeptContent['regions']) => KeptContent['regions']) =>
        setTimeout(() => {
          const known = window.sunshineRegions as KeptContent;
          window.sunshineRegions = { ...known, regions: change(known.regions) };
          dispatchEvent(new Event('sunshineregions'));
        }, 20);
      const keepRegions: Record<string, (text: string) => void> = {
        sunshineAddRegion: (text) => {
          const { id, text: own, ranges } = JSON.parse(text) as { id: number; text: string; ranges: TileRange[] };
          const all = ranges.reduce((sum, { west, north, east, south }) => sum + (east - west + 1) * (south - north + 1), 0);
          keep((regions) => [...regions, { id, text: own, state: 'waiting', done: 0, all }]);
        },
        sunshineChangeRegion: (text) => {
          const { id, text: own } = JSON.parse(text) as { id: number; text: string };
          keep((regions) => regions.map((region) => (region.id === id ? { ...region, text: own } : region)));
        },
        sunshineDeleteRegion: (text) => keep((regions) => regions.filter(({ id }) => id !== Number(text))),
      };
      const inbox = (name: string) => ({
        postMessage: (text: string) => {
          told.push([name, text]);
          keepRegions[name]?.(text);
          const { clears } = window as unknown as { clears?: boolean };
          if (name === 'sunshineClearTiles' && clears !== undefined) {
            setTimeout(() => dispatchEvent(new CustomEvent('sunshinecleared', { detail: clears })), 50);
          }
          if (name === 'sunshineClearShelves') dispatchEvent(new CustomEvent('sunshineshelvescleared', { detail: true }));
        },
      });
      const names = [
        'sunshineState', 'sunshineSettings', 'sunshineBack', 'sunshineScreenOn', 'sunshineTilesLimit', 'sunshineClearTiles',
        'sunshineShelve', 'sunshineClearShelves', 'sunshinePickDate', 'sunshinePickTime', 'sunshineAskLocation',
        'sunshinePosition', 'sunshineOpenSettings', 'sunshineAddRegion', 'sunshineChangeRegion', 'sunshineDeleteRegion',
      ];
      Object.assign(window, {
        told,
        clears: true,
        sunshineWindow: { textScale: 1, isReadAloud: false },
        sunshineLocation: { access: 'missing', isOn: true },
        sunshineOnline: true,
        sunshineSlowed: false,
        sunshineTimeZone: 'Europe/Zurich',
        sunshineStart,
        sunshineRegions,
        webkit: { messageHandlers: Object.fromEntries(names.map((name) => [name, inbox(name)])) },
      });
    }, [start, sunshineRegions] as const);
    await this.page.route('**/shelves/*', (route) => {
      const isKey = new URL(route.request().url()).search !== '';
      return route.fulfill({ status: isKey ? 404 : 200, headers: { 'Sunshine-From': 'storage' }, body: '' });
    });
    await this.page.route('**/search?*', (route) => {
      const question = new URL(route.request().url()).searchParams;
      return this.search({ question, start: Date.now(), headers: {} }, route);
    });
    await this.page.route('**/stored/*/*/*/*', (route) => {
      const [source, ...numbers] = new URL(route.request().url()).pathname.split('/').slice(-4) as [string, ...string[]];
      const [z, x, y] = numbers.map(Number) as [number, number, number];
      const { type, tile } = this.serverOf(source);
      if (!this.isStored(source, z, x, y)) return route.fulfill({ status: 503, body: '' });
      return route.fulfill({ contentType: type, headers: { 'Sunshine-From': 'storage' }, body: tile(z, x, y) });
    });
    await this.page.route('**/tiles/*/*/*/*', async (route) => {
      const [source, z, x, y] = new URL(route.request().url()).pathname.split('/').slice(-4) as [string, string, string, string];
      const server = this.serverOf(source);
      const request: TileRequest = { z: Number(z), x: Number(x), y: Number(y), start: Date.now(), headers: {} };
      server.requests.push(request);
      const { status = 200, headers } = server.answer(request.z, request.x, request.y);
      request.end = Date.now();
      await route
        .fulfill({
          status,
          contentType: server.type,
          headers: { 'Sunshine-From': 'network', ...headers },
          body: status === 200 ? server.tile(request.z, request.x, request.y) : '',
        })
        .catch(() => undefined);
    });
  }

  /** The servers of all tiles. */
  private get servers(): Server[] {
    return [this.maps, this.winter, this.routes, this.elevation];
  }

  /** The one of a source's name in a path of the shell. */
  private serverOf(source: string): Server {
    const { maps: map, winter, routes, elevation } = this;
    return { map, winter, routes, elevation }[source] as Server;
  }

  /** The shell of a phone app says something that it has said before: it sets `window[name]` anew and sends its event. */
  async shellSays(name: 'sunshineLocation' | 'sunshineWindow' | 'sunshineRegions', value: object): Promise<void> {
    await this.page.evaluate(([which, what]) => {
      const known = window as unknown as Record<string, object>;
      known[which] = { ...known[which], ...what };
      window.dispatchEvent(new Event(which.toLowerCase()));
    }, [name, value] as const);
  }

  /** The shell sends an event with an answer or a position. */
  async shellSends(name: 'sunshinelocationasked' | 'sunshineposition', detail: unknown): Promise<void> {
    await this.page.evaluate(([event, what]) => window.dispatchEvent(new CustomEvent(event as string, { detail: what })), [name, detail]);
  }

  /** What the page has said to the shell under a name. */
  told(name: string): Promise<string[]> {
    return this.page.evaluate(
      (wanted) => (window as unknown as { told: [string, string][] }).told.filter(([one]) => one === wanted).map(([, text]) => text),
      name,
    );
  }

  /** Opens the page and waits until the map shows its tiles. */
  async openMap(): Promise<void> {
    await this.open();
    await expect(this.coordinates).toHaveText('46.8182° N, 8.2275° E');
    await this.tilesArrive();
  }

  /** Opens the page at a time and a place whose tiles are pinned, and waits for what it says about the sun. */
  async openAt(time: string, { settings = {}, ...place }: Partial<Place> & { settings?: Record<string, unknown> } = {}): Promise<void> {
    await this.page.clock.setFixedTime(new Date(time));
    await this.remember({ settings, view: { ...INTERLAKEN, ...place } });
    await this.open();
    await this.sunIsThere();
  }

  /** Waits until the panel has its answer for the place under the crosshair. */
  async sunIsThere(): Promise<void> {
    await expect(this.periods).not.toBeEmpty({ timeout: 20_000 });
    // The ridge takes its new shape (LOOK-4).
    await this.page.waitForTimeout(300);
  }

  /** What holds at the crosshair (INFO-7). */
  get headline() {
    return this.page.locator('.panel h2');
  }

  get periods() {
    return this.page.locator('.answer p');
  }

  get panel() {
    return this.page.locator('.panel');
  }

  /** The upper part of the panel, which draws the ridge. */
  get ridge() {
    return this.page.locator('.ridge');
  }

  get date() {
    return this.page.locator('.when button').nth(0);
  }

  /** Selects a date of the month that is shown. */
  async chooseDate(name: string): Promise<void> {
    await this.date.click();
    await this.page.getByRole('button', { name, exact: true }).click();
    await this.page.getByRole('button', { name: 'OK', exact: true }).click();
    await expect(this.date).toHaveText(name.slice(0, 10));
  }

  get time() {
    return this.page.locator('.when button').nth(1);
  }

  get now() {
    return this.page.getByRole('button', { name: 'Now', exact: true });
  }

  /** The sun on its path, for the keyboard. */
  get sun() {
    return this.page.getByRole('slider', { name: 'Time of day' });
  }

  get sunLine() {
    return this.page.locator('.sun-line');
  }

  /** The browser says that it is offline, and every request fails. */
  async goOffline(): Promise<void> {
    await this.page.context().setOffline(true);
    for (const server of this.servers) server.answer = () => ({ hangUp: true });
  }

  async goOnline(): Promise<void> {
    for (const server of this.servers) server.answer = () => ({});
    await this.page.context().setOffline(false);
  }

  /** Waits until every request for a tile of a map has ended and no other has started for a moment. */
  async tilesArrive({ requests }: Pick<Server, 'requests'> = this.maps): Promise<void> {
    let before = 0;
    await expect(async () => {
      const count = requests.length;
      const quiet = count > 0 && count === before && requests.every(({ end }) => end);
      before = count;
      expect(quiet).toBe(true);
    }).toPass({ intervals: [200] });
    await this.frames(3);
  }

  get coordinates() {
    return this.page.locator('.coordinates');
  }

  /** The surface with the coordinates and, on a phone, the button of the settings. */
  get pill() {
    return this.page.locator('.pill');
  }

  /** The button that is as large as the pill. */
  get openSearch() {
    return this.page.getByRole('button', { name: 'Search places', exact: true });
  }

  get searchPage() {
    return this.page.locator('.search');
  }

  /** The field of the search. */
  get field() {
    return this.page.getByRole('searchbox', { name: 'Search places or coordinates' });
  }

  get entries() {
    return this.page.locator('.found li');
  }

  /** The entry that begins with a title. */
  found(title: string) {
    return this.entries.getByRole('button', { name: new RegExp(`^${title}`) }).first();
  }

  /** Waits for the answer to a text that was just typed. */
  async searchFor(text: string): Promise<void> {
    await this.field.fill(text);
    // The notice is gone, and the status only tells a screen reader how many there are.
    await expect(this.searchPage.getByRole('status')).toHaveText(/^\d+ places? found$/);
    await expect(this.entries.first()).toBeVisible();
  }

  get settings() {
    return this.page.getByRole('button', { name: 'Settings', exact: true });
  }

  /** The page in front, `Settings` or `Sources and licences`. The ones under it can't be reached. */
  get front() {
    return this.page.locator('.page:not([inert])');
  }

  /** The button in front that leads back. */
  get back() {
    return this.front.getByRole('button', { name: /^(Back|Close)$/ });
  }

  /** An entry of the settings. Its name goes on with its value. */
  entry(name: string) {
    return this.front.getByRole('button', { name: new RegExp(`^${name}`) });
  }

  /** Chooses a value of a setting, with the settings open. */
  async choose(name: string, value: string): Promise<void> {
    await this.entry(name).click();
    await this.page.getByRole('radio', { name: value }).click();
    await expect(this.entry(name)).toHaveText(`${name}${value}`);
  }

  switch(name: string) {
    return this.front.getByRole('switch', { name, exact: true });
  }

  /** The button that goes to the user's position. */
  get location() {
    return this.page.getByRole('button', { name: 'My location', exact: true });
  }

  /** The button that opens the card with the maps. */
  get layers() {
    return this.page.getByRole('button', { name: 'Map layers', exact: true });
  }

  /** Waits until the button says what it does: `idle`, `waiting` or `ready`. */
  async locationIs(state: 'idle' | 'waiting' | 'ready'): Promise<void> {
    await expect(this.location).toHaveAttribute('data-state', state);
  }

  /** The user goes to another app or tab, or comes back. */
  async isSeen(isSeen: boolean): Promise<void> {
    await this.page.evaluate((state) => {
      Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    }, isSeen ? 'visible' : 'hidden');
  }

  get altitude() {
    return this.page.locator('.altitude');
  }

  get slope() {
    return this.page.locator('.slope');
  }

  /** The label at the crosshair, with both of them. */
  get label() {
    return this.page.locator('.crosshair-label');
  }

  /** The line of sources, which opens and closes the card. */
  get information() {
    return this.page.getByRole('button', { name: 'Map information' });
  }

  get notice() {
    return this.page.locator('.notice');
  }

  get card() {
    return this.page.locator('.card');
  }

  /** The lines in the card, which scroll. */
  get sources() {
    return this.page.locator('.sources');
  }

  get map() {
    return this.page.getByRole('application', { name: 'Map' });
  }

  /** The box of the debug switches. */
  get debug() {
    return this.page.locator('.debug');
  }

  /** The value of a line in the debug box, by the line's name. */
  async debugValue(name: string): Promise<string> {
    const line = this.debug.locator('> *').filter({ has: this.page.locator('span:first-child', { hasText: name }) });
    return line.filter({ has: this.page.getByText(name, { exact: true }) }).locator('span:last-child').innerText();
  }

  /** The numbers of a line in the table of the tiles: for the height, the overlay and the horizon. */
  async debugCounts(name: string): Promise<number[]> {
    return (await this.debugValue(name)).trim().split(/\s+/).map(Number);
  }

  get pause() {
    return this.page.getByRole('button', { name: /^Longest pause \d+ ms$/ });
  }

  async longestPause(): Promise<number> {
    return Number(/\d+/.exec(await this.pause.innerText())?.[0]);
  }

  /**
   * The longest pause of the quietest of four rounds. What the app itself does takes its time in every round. What else the
   * computer does comes now and then.
   */
  async quietestPause(round: (i: number) => Promise<void>): Promise<number> {
    const pauses: number[] = [];
    for (let i = 0; i < 4; i++) {
      await this.pause.click();
      await round(i);
      pauses.push(await this.longestPause());
    }
    return Math.min(...pauses);
  }

  async position(): Promise<{ lat: number; lon: number }> {
    const [lat, lon] = (await this.coordinates.textContent())?.match(/[\d.]+/g)?.map(Number) as [number, number];
    return { lat, lon };
  }

  async frames(count: number): Promise<void> {
    await this.page.evaluate(async (n) => {
      for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame);
    }, count);
  }

  /** Waits until the map rests: at the latest 300 ms after a gesture (VIEW-8). */
  async rest(): Promise<void> {
    await this.page.waitForTimeout(350);
    await this.frames(2);
  }

  /**
   * The map zoom, from the way that the coordinates go when the map moves by whole windows. It
   * leaves the map where it was.
   */
  async zoom(): Promise<number> {
    const width = this.page.viewportSize()?.width as number;
    const before = await this.position();
    await this.map.focus();
    const quarters = 8;
    for (let i = 0; i < quarters; i++) await this.page.keyboard.press('ArrowRight');
    await this.rest();
    const after = await this.position();
    for (let i = 0; i < quarters; i++) await this.page.keyboard.press('ArrowLeft');
    await this.rest();
    return Math.log2(((width / 4) * quarters * 360) / (512 * (after.lon - before.lon)));
  }

  /** The colour of the picture on the screen at a point of the window. */
  async colourAt(x: number, y: number): Promise<number[]> {
    const picture = await this.page.screenshot({ clip: { x, y, width: 1, height: 1 }, scale: 'css' });
    return this.page.evaluate(async (base64) => {
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      const image = await createImageBitmap(new Blob([bytes]));
      const context = new OffscreenCanvas(1, 1).getContext('2d') as OffscreenCanvasRenderingContext2D;
      context.drawImage(image, 0, 0);
      return [...context.getImageData(0, 0, 1, 1).data.slice(0, 3)];
    }, picture.toString('base64'));
  }

  /**
   * Moves fingers on the map, one step in each frame: `paths[i](t)` is the place of finger i in the
   * window at t from 0 to 1. The fingers rest before they lift, so that nothing glides on.
   */
  async fingers(paths: ((t: number) => [number, number])[], steps = 12, restMs = 80, end = 'pointerup'): Promise<void> {
    const places = Array.from({ length: steps + 1 }, (_, i) => paths.map((path) => path(steps ? i / steps : 1)));
    await this.map.evaluate(
      async (map, [allPlaces, rest, last]) => {
        const send = (type: string, points: [number, number][] = []) =>
          points.forEach(([clientX, clientY], i) => {
            map.dispatchEvent(
              new PointerEvent(type, { pointerId: 100 + i, pointerType: 'touch', isPrimary: i === 0, clientX, clientY, bubbles: true }),
            );
          });
        send('pointerdown', allPlaces[0]);
        for (const points of allPlaces.slice(1)) {
          await new Promise(requestAnimationFrame);
          send('pointermove', points);
        }
        if (rest) await new Promise((resolve) => setTimeout(resolve, rest));
        send(last, allPlaces.at(-1));
      },
      [places, restMs, end] as const,
    );
  }

  /** For an open page: WebKit tells it only with the next frame. */
  async reduceMotion(): Promise<void> {
    await this.page.emulateMedia({ reducedMotion: 'reduce' });
    await this.frames(1);
  }

  /** Brings a position under the crosshair, to within a metre, and the map to zoom 17. From the first view. */
  async goTo(lat: number, lon: number): Promise<void> {
    const point = (at: { lat: number; lon: number }, zoom: number) => {
      const north = Math.asinh(Math.tan((at.lat * Math.PI) / 180));
      const world = 512 * 2 ** zoom;
      return { x: ((at.lon + 180) / 360) * world, y: ((1 - north / Math.PI) / 2) * world };
    };
    await this.reduceMotion();
    let left = { x: 0, y: 0 };
    for (const zoom of [10, 17]) {
      const [from, to] = [point({ lat: 46.8182, lon: 8.2275 }, zoom), point({ lat, lon }, zoom)];
      if (zoom === 10) {
        left = { x: to.x - from.x, y: to.y - from.y };
      } else {
        await this.map.focus();
        for (let i = 0; i < 7; i++) await this.page.keyboard.press('+');
        left = { x: left.x * 128, y: left.y * 128 };
      }
      const pt = { x: Math.round(left.x), y: Math.round(left.y) };
      await this.fingers([(t) => [195 - t * pt.x, 346 - t * pt.y]], 3);
      left = { x: left.x - pt.x, y: left.y - pt.y };
    }
    await this.rest();
  }

  async tap(x: number, y: number): Promise<void> {
    await this.fingers([() => [x, y]], 0, 0);
  }
}
