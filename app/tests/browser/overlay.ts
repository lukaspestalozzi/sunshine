import { cellsOf, type MapView, SHADE, SUN } from '../../src/core/cells.ts';
import { overlaySun } from '../../src/core/overlay.ts';
import { elevationTile } from '../height-tile.ts';
import { tilePicture } from '../tile-picture.ts';
import { findCells, type Found } from '../unit/cells.ts';
import { readBytes } from '../unit/terrain-tiles.ts';
import type { MapPage } from './map-page.ts';

/** All of the map in one colour, so that a picture shows the overlay alone. */
const PLAIN = { body: tilePicture(1, 1, 1) };
const GROUND = [88, 100, 86];
/** LOOK-1 */
const COLOURS = { shade: [0x3a, 0x64, 0x96], fog: [0xe1, 0xe6, 0xeb], hatch: [0x66, 0x71, 0x7d] };

/** `something else` is also what lies between two stripes of the hatching. */
export type Look = 'sun' | keyof typeof COLOURS | 'something else';

/** What the overlay's worker got to do and what it answered. */
export interface Job {
  readonly id: number;
  readonly kind: 'step' | 'check';
  /** In whole minutes, in ms. The sun stands in its place up to 2 min from the step. */
  readonly instant: number;
  readonly visit: number;
  readonly cellPt: number;
  readonly zoom: number;
  readonly hasKnown: boolean;
  /** When it was sent and when the answer came, on the page's clock. */
  readonly sent: number;
  done?: number;
  ms?: number;
  unknown?: number;
  reused?: number;
}

/** What a test does with the overlay of an open page. */
export class OverlayPage {
  private readonly sunshine: MapPage;

  private constructor(sunshine: MapPage) {
    this.sunshine = sunshine;
  }

  /** Before the page opens. */
  static async of(sunshine: MapPage): Promise<OverlayPage> {
    sunshine.maps.answer = () => PLAIN;
    await sunshine.page.addInitScript(() => {
      const jobs: Record<string, unknown>[] = [];
      Object.assign(window, { overlayJobs: jobs });
      window.Worker = class extends Worker {
        private readonly isOverlay: boolean;
        constructor(url: string | URL, options?: WorkerOptions) {
          super(url, options);
          this.isOverlay = `${url}`.includes('overlay-worker');
          if (!this.isOverlay) return;
          this.addEventListener('message', ({ data }) => {
            const job = jobs.find(({ id }) => id === data.id);
            if (job && 'ms' in data) Object.assign(job, { done: performance.now(), ms: data.ms, unknown: data.unknown, reused: data.reused });
          });
        }
        // biome-ignore lint/suspicious/noExplicitAny: every worker's messages
        override postMessage(message: any, options?: any): void {
          if (this.isOverlay && message.sun) {
            const area = message.area ?? message.check.area;
            jobs.push({
              id: message.id, kind: message.area ? 'step' : 'check', instant: message.sun.instant, visit: message.visit,
              cellPt: area.cellPt, zoom: area.zoom, hasKnown: Boolean(message.known), sent: performance.now(),
            });
          }
          super.postMessage(message, options);
        }
      };
    });
    return new OverlayPage(sunshine);
  }

  get switch() {
    return this.sunshine.page.getByRole('switch', { name: 'Sun and shade', exact: true });
  }

  /** A click, also while nothing but the map can be seen. */
  click(): Promise<void> {
    return this.sunshine.page.locator('.overlay-switch').evaluate((button: HTMLElement) => button.click());
  }

  /** Waits until the overlay of the selected time covers the map. */
  async isThere(): Promise<void> {
    await this.sunshine.page.locator('.overlay-switch[aria-checked=true][data-computing=false]').waitFor({ state: 'attached', timeout: 20_000 });
    await this.sunshine.frames(2);
  }

  jobs(): Promise<Job[]> {
    return this.sunshine.page.evaluate(() => (window as unknown as { overlayJobs: Job[] }).overlayJobs);
  }

  /** The clock times of the steps that were computed or begun, in the order in which they came. */
  async steps(): Promise<string[]> {
    return (await this.jobs()).filter(({ kind }) => kind === 'step').map(({ instant }) => timeOf(instant));
  }

  /** Takes everything away that stands above the map. */
  async onlyTheMap(isOnly = true): Promise<void> {
    await this.sunshine.page.locator('main').evaluate((main, hides) => {
      main.style.visibility = hides ? 'hidden' : '';
      (main.querySelector('.map') as HTMLElement).style.visibility = hides ? 'visible' : '';
    }, isOnly);
    await this.sunshine.frames(2);
  }

  /** What one picture of the screen shows at points in pt, or at whole pixels of the screen. */
  async looksAt(points: readonly (readonly [number, number])[], { opacity = 60, inPixels = false } = {}): Promise<Look[]> {
    const { page } = this.sunshine;
    const picture = await page.screenshot({ scale: 'device' });
    const colours = await page.evaluate(
      async ([base64, places, isInPixels]) => {
        const image = await createImageBitmap(new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))]));
        const context = new OffscreenCanvas(image.width, image.height).getContext('2d', { willReadFrequently: true });
        context?.drawImage(image, 0, 0);
        const pixels = context?.getImageData(0, 0, image.width, image.height).data as Uint8ClampedArray;
        const scale = isInPixels ? 1 : image.width / innerWidth;
        return places.map(([x, y]) => [...pixels.slice(4 * (Math.floor(y * scale) * image.width + Math.floor(x * scale))).slice(0, 3)]);
      },
      [picture.toString('base64'), points, inPixels] as const,
    );
    return colours.map((colour) => lookOf(colour, opacity / 100));
  }

  /** The map view that the page shows. */
  async view({ lat, lon, zoom }: { lat: number; lon: number; zoom: number }): Promise<MapView> {
    const { width, height } = this.sunshine.page.viewportSize() as { width: number; height: number };
    const box = await this.sunshine.page.locator('.crosshair').boundingBox();
    if (!box) throw new Error('There is no crosshair');
    return { lat, lon, zoom, width, height, crosshair: { x: box.x + box.width / 2, y: box.y + box.height / 2 } };
  }
}

const isNear = (a: readonly number[], b: readonly number[]) => a.every((part, i) => Math.abs(part - (b[i] as number)) <= 3);

function lookOf(colour: readonly number[], opacity: number): Look {
  if (isNear(colour, GROUND)) return 'sun';
  const mixed = (tint: readonly number[]) => tint.map((part, i) => part * opacity + (GROUND[i] as number) * (1 - opacity));
  const found = Object.entries(COLOURS).find(([, tint]) => isNear(colour, mixed(tint)));
  return (found?.[0] as Look | undefined) ?? 'something else';
}

const timeOf = (instant: number) => {
  const step = Math.round(instant / 300_000) * 300_000;
  return new Date(step).toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Zurich' });
};

/** The cells of a view at a time, computed here from the tiles that the page gets, but one that is `missing`. */
export async function cellsAt(view: MapView, time: string, { cellPt = 2, missing = '' } = {}): Promise<Found> {
  const sun = overlaySun(Date.parse(time), view);
  if (!sun) throw new Error('It is night');
  return findCells(cellsOf(view, cellPt), sun, ({ z, x, y }) =>
    `${z}/${x}/${y}` === missing ? 'unavailable' : readBytes(elevationTile(z, x, y)),
  );
}

/** Points on the screen, spread over a view, with what the cells there must look like. */
export function samplesOf({ area, states }: Found, view: MapView, every: number): { points: [number, number][]; looks: Look[] } {
  const world = 512 * 2 ** view.zoom;
  const left = ((view.lon + 180) / 360) * world - view.crosshair.x;
  const top = ((1 - Math.asinh(Math.tan((view.lat * Math.PI) / 180)) / Math.PI) / 2) * world - view.crosshair.y;
  const [points, looks]: [[number, number][], Look[]] = [[], []];
  for (let row = 0; row < area.rows; row += every) {
    for (let column = 0; column < area.columns; column += every) {
      const x = (area.west + column + 0.5) * area.cellPt - left;
      const y = (area.north + row + 0.5) * area.cellPt - top;
      if (x < 1 || y < 1 || x > view.width - 1 || y > view.height - 1) continue;
      points.push([x, y]);
      const state = states[row * area.columns + column];
      looks.push(state === SUN ? 'sun' : state === SHADE ? 'shade' : 'something else');
    }
  }
  return { points, looks };
}
