/**
 * The map's drawing (architecture section 3, MAP-11, DOM-7, UI-34): on each browser frame after a
 * change, the tile canvas is filled with Fog and the tiles of the current tile zoom are drawn at
 * their places, their edges on whole device pixels so that neighbouring tiles meet without a seam.
 * A tile that loads and has not failed may show its nearest loaded ancestor enlarged; a failed or
 * unpublished tile stays Fog, also while it is requested again. Then the overlay's painter draws
 * into the overlay canvas, whose opacity is its CSS opacity.
 *
 * From a change to its drawn frame the renderer holds a work token (architecture section 4), except
 * while the map is not shown (a page covers it, or the page is hidden): then it draws nothing and
 * draws at once when shown again. Each frame drawn is recorded for the tests (STEPS.md 4.6 item 9):
 * its camera, the tiles drawn with their bounds, and, where the probe records, the colours of the
 * tile layer with the overlay over it at its opacity.
 */
import type { MapState } from '../../app/map';
import type { MapFrame, Rect } from '../../e2e/test-api';
import type { Probe } from '../../ports/probe';
import type { Work } from '../../ports/work';
import type { MapTiles } from '../../services/tiles/map-tiles';
import { ancestorPart, visibleTiles } from './tile-grid';

/** UI-34: the map where no tile is shown. */
const FOG = '#e1e6eb';
/** How many tile zooms up a loading tile may look for a stand-in (DOM-7). */
const STAND_IN_LEVELS = 5;

export interface RendererDeps {
  readonly tileCanvas: HTMLCanvasElement;
  readonly overlayCanvas: HTMLCanvasElement;
  readonly map: MapState;
  readonly tiles: MapTiles<ImageBitmap>;
  readonly work: Work;
  readonly probe: Probe;
  /** The overlay's opacity in effect, 0–1 (SET-9). */
  overlayOpacity(): number;
  /** Whether the overlay layer is shown: while `Sun & shade` is selected (SHADE-9). */
  overlayShown(): boolean;
  /** Whether the map is shown: no page over it and the page visible. */
  shown(): boolean;
}

export class MapRenderer {
  private frame = 0;
  private endWork: (() => void) | null = null;
  private disposed = false;
  private readonly tileContext: CanvasRenderingContext2D;
  private readonly overlayContext: CanvasRenderingContext2D;
  private scratch: HTMLCanvasElement | null = null;

  constructor(private readonly deps: RendererDeps) {
    const read = deps.probe.active;
    this.tileContext = context(deps.tileCanvas, { alpha: false, willReadFrequently: read });
    this.overlayContext = context(deps.overlayCanvas, { alpha: true, willReadFrequently: read });
  }

  /** Something the map shows changed: draw a new frame. */
  invalidate(): void {
    if (this.disposed || !this.deps.shown() || this.frame !== 0) return;
    this.endWork = this.deps.work.begin('map: frame');
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      try {
        this.draw();
      } finally {
        const end = this.endWork;
        this.endWork = null;
        end?.();
      }
    });
  }

  dispose(): void {
    this.disposed = true;
    if (this.frame !== 0) cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.endWork?.();
    this.endWork = null;
  }

  private draw(): void {
    const { map, tiles, tileCanvas, overlayCanvas, probe } = this.deps;
    if (!this.deps.shown()) return;
    const size = map.size.peek();
    if (size.width <= 0 || size.height <= 0) return;
    const ratio = window.devicePixelRatio || 1;
    const pw = Math.max(1, Math.round(size.width * ratio));
    const ph = Math.max(1, Math.round(size.height * ratio));
    for (const canvas of [tileCanvas, overlayCanvas]) {
      if (canvas.width !== pw) canvas.width = pw;
      if (canvas.height !== ph) canvas.height = ph;
    }
    const view = map.camera.peek();
    const ctx = this.tileContext;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = FOG;
    ctx.fillRect(0, 0, pw, ph);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const drawn: { key: string; bounds: Rect }[] = [];
    const standIns = new Map<string, Rect>();
    const px = (v: number) => Math.round(v * ratio);
    for (const tile of visibleTiles(view, size.width, size.height).tiles) {
      const x0 = px(tile.left);
      const y0 = px(tile.top);
      const w = px(tile.left + tile.size) - x0;
      const h = px(tile.top + tile.size) - y0;
      const bounds = { x: x0 / ratio, y: y0 / ratio, width: w / ratio, height: h / ratio };
      const state = tiles.state(tile.key);
      if (state?.state === 'loaded') {
        ctx.drawImage(state.image, x0, y0, w, h);
        tiles.touch(tile.key);
        drawn.push({ key: tile.key, bounds });
        continue;
      }
      // MAP-11: only a tile that loads and has not failed may show a stand-in.
      if (state !== undefined && (state.state !== 'loading' || state.failedBefore)) continue;
      for (let up = 1; up <= STAND_IN_LEVELS; up++) {
        const part = ancestorPart(tile.n, tile.x, tile.y, up);
        if (part === null) break;
        const ancestor = tiles.state(part.key);
        if (ancestor?.state !== 'loaded') continue;
        ctx.drawImage(ancestor.image, part.sx, part.sy, part.sSize, part.sSize, x0, y0, w, h);
        tiles.touch(part.key);
        if (!standIns.has(part.key)) {
          const scale = tile.size / part.sSize;
          standIns.set(part.key, {
            x: tile.left - part.sx * scale,
            y: tile.top - part.sy * scale,
            width: 256 * scale,
            height: 256 * scale,
          });
        }
        break;
      }
    }

    const octx = this.overlayContext;
    octx.setTransform(1, 0, 0, 1, 0, 0);
    octx.clearRect(0, 0, pw, ph);
    const painter = this.deps.overlayShown() ? map.overlayPainter.peek() : null;
    if (painter !== null) {
      octx.save();
      painter(octx, view, size, ratio);
      octx.restore();
    }

    if (!probe.active) return;
    const frame: Omit<MapFrame, 'seq' | 'launch' | 'at'> = {
      camera: { lat: view.lat, lon: view.lon, zoom: view.zoom, bearing: 0, tilt: 0 },
      tiles: [...drawn, ...[...standIns].map(([key, bounds]) => ({ key, bounds }))],
      colours: this.colours(pw, ph, painter !== null),
    };
    probe.frame(frame);
  }

  /** The colours of the tile layer with the overlay layer drawn over it at its opacity. */
  private colours(pw: number, ph: number, withOverlay: boolean): [number, number][] {
    let source = this.tileContext;
    if (withOverlay) {
      this.scratch ??= document.createElement('canvas');
      const scratch = this.scratch;
      if (scratch.width !== pw) scratch.width = pw;
      if (scratch.height !== ph) scratch.height = ph;
      const sctx = context(scratch, { alpha: false, willReadFrequently: true });
      sctx.globalAlpha = 1;
      sctx.drawImage(this.deps.tileCanvas, 0, 0);
      sctx.globalAlpha = this.deps.overlayOpacity();
      sctx.drawImage(this.deps.overlayCanvas, 0, 0);
      sctx.globalAlpha = 1;
      source = sctx;
    }
    return histogram(source.getImageData(0, 0, pw, ph).data);
  }
}

function context(canvas: HTMLCanvasElement, options: CanvasRenderingContext2DSettings): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d', options);
  if (ctx === null) throw new Error('the map needs a 2D canvas');
  return ctx;
}

/** `[0xRRGGBB, count]` per distinct colour of RGBA pixels; runs of one colour are counted at once. */
export function histogram(rgba: Uint8ClampedArray): [number, number][] {
  const words = new Uint32Array(rgba.buffer, rgba.byteOffset, rgba.byteLength >> 2);
  const counts = new Map<number, number>();
  let run = 0;
  let current = -1;
  for (let i = 0; i < words.length; i++) {
    const v = (words[i] as number) & 0xffffff;
    if (v === current) {
      run++;
      continue;
    }
    if (run > 0) counts.set(current, (counts.get(current) ?? 0) + run);
    current = v;
    run = 1;
  }
  if (run > 0) counts.set(current, (counts.get(current) ?? 0) + run);
  // Little-endian words hold 0xAABBGGRR: turn the keys into 0xRRGGBB.
  return [...counts].map(([v, n]) => [((v & 0xff) << 16) | (v & 0xff00) | ((v >> 16) & 0xff), n]);
}
