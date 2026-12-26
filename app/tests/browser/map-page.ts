import { expect, type Page, type Request } from '@playwright/test';
import { tilePicture } from '../tile-picture.ts';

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
}

/** Sunshine in a browser, with our own answers in place of OpenTopoMap's. */
export class MapPage {
  readonly requests: TileRequest[] = [];
  /** Every other address that the page asked. */
  readonly others: string[] = [];
  answer: (z: number, x: number, y: number) => Answer = () => ({});
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async open(address = './'): Promise<void> {
    const onItsWay = new Map<Request, TileRequest>();
    // The page may drop a request.
    this.page.on('requestfailed', (request) => {
      const dropped = onItsWay.get(request);
      if (dropped) dropped.end ??= Date.now();
    });
    await this.page.route((url) => url.hostname !== 'localhost', async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== 'https://tile.opentopomap.org') {
        this.others.push(url.href);
        return route.abort();
      }
      const [z, x, y] = url.pathname.match(/\d+/g)?.map(Number) as [number, number, number];
      const request: TileRequest = { z, x, y, start: Date.now(), headers: await route.request().allHeaders() };
      this.requests.push(request);
      onItsWay.set(route.request(), request);
      const { status = 200, headers = {}, hang, delay = 0 } = this.answer(z, x, y);
      if (hang) return;
      if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
      request.end ??= Date.now();
      await route
        .fulfill({
          status,
          contentType: 'image/png',
          headers: { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store', ...headers },
          body: status === 200 ? tilePicture(z, x, y) : '',
        })
        // The page may have dropped the request in the meantime.
        .catch(() => undefined);
    });
    await this.page.goto(address);
  }

  /** Opens the page and waits until the map shows its tiles. */
  async openMap(): Promise<void> {
    await this.open();
    await expect(this.coordinates).toHaveText('46.8182° N, 8.2275° E');
    await this.tilesArrive();
  }

  /** Waits until every request for a tile has ended and no other has started for a moment. */
  async tilesArrive(): Promise<void> {
    let before = 0;
    await expect(async () => {
      const count = this.requests.length;
      const quiet = count > 0 && count === before && this.requests.every(({ end }) => end);
      before = count;
      expect(quiet).toBe(true);
    }).toPass({ intervals: [200] });
    await this.frames(3);
  }

  get coordinates() {
    return this.page.locator('.pill');
  }

  get map() {
    return this.page.getByRole('application', { name: 'Map' });
  }

  get pause() {
    return this.page.getByRole('button', { name: /^Longest pause \d+ ms$/ });
  }

  async longestPause(): Promise<number> {
    return Number(/\d+/.exec(await this.pause.innerText())?.[0]);
  }

  async position(): Promise<{ lat: number; lon: number }> {
    const [lat, lon] = (await this.coordinates.innerText()).match(/[\d.]+/g)?.map(Number) as [number, number];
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
  async fingers(paths: ((t: number) => [number, number])[], steps = 12, restMs = 80): Promise<void> {
    const places = Array.from({ length: steps + 1 }, (_, i) => paths.map((path) => path(steps ? i / steps : 1)));
    await this.map.evaluate(
      async (map, [allPlaces, rest]) => {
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
        send('pointerup', allPlaces.at(-1));
      },
      [places, restMs] as const,
    );
  }

  async tap(x: number, y: number): Promise<void> {
    await this.fingers([() => [x, y]], 0, 0);
  }
}
