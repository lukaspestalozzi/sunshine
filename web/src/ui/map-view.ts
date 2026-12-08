// The map (MAP-1, MAP-4, MAP-8, MAP-11, DOM-5, DOM-7, UI-25, WEB-11): MapLibre GL JS showing
// OpenTopoMap tiles. MapLibre's world is 512 px wide at zoom 0, so its zoom is DOM-5's map zoom; a
// 256 px raster source then loads tile zoom round(z + 1), at most 17 (DOM-7). Every tile request
// goes through the website's request limiter (NET-5, WEB-22, NET-11), with the time limits of NET-6,
// as a plain GET in the default cache mode (NET-2, STORE-6). No rotation or tilt (MAP-4), no
// attribution control or logo (UI-25), a Fog background where no tile is shown (MAP-11).
//
// Gestures: MapLibre pans (drag), zooms (pinch, wheel) and flings; single and double taps and
// clicks, the keyboard and the screen reader's zoom actions are handled here (MAP-1, MAP-8,
// WEB-11, UI-46, UI-52).

import { addProtocol, Map as MapLibreMap, setMaxParallelImageRequests, setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
// MapLibre's worker, served from the site's own origin (WEB-6) as an asset of the build.
import mapWorkerUrl from '../../node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { fetchWithTimeouts, HttpError, retryAfterMs } from '../platform/http';
import { RequestLimiter } from '../platform/limiter';

export const MIN_ZOOM = 5;
export const MAX_ZOOM = 17;
const FOG = '#E1E6EB';
const PROTOCOL = 'sunshine-otm';

/** The limiter of tile.opentopomap.org (NET-5: 20 in progress; WEB-22: 150 per 10 s, 3000 per 60 min). */
export const mapTileLimiter = new RequestLimiter({
  maxInFlight: 20,
  windows: [
    { ms: 10_000, max: 150 },
    { ms: 3_600_000, max: 3000 },
  ],
  onSlowedChange: (s) => mapSlowedListeners.forEach((l) => l(s)),
});
const mapSlowedListeners = new Set<(slowed: boolean) => void>();
export function onMapSlowedChange(l: (slowed: boolean) => void): void {
  mapSlowedListeners.add(l);
}

/** Map tiles: no connection within 10 s, or no data for 10 s (NET-6). */
const MAP_TIMEOUTS = { connectMs: 10_000, idleMs: 10_000 };
/** NET-11: the pause after a 429 without a readable Retry-After. */
const DEFAULT_PAUSE_MS = 5000;

/** Keys of map tiles that failed, so that they can be loaded again when the network returns (MAP-12). */
export const failedMapTiles = new Set<string>();

let protocolAdded = false;
function addTileProtocol(): void {
  if (protocolAdded) return;
  protocolAdded = true;
  setWorkerUrl(new URL(mapWorkerUrl, location.href).href);
  setMaxParallelImageRequests(32);
  addProtocol(PROTOCOL, async (params, abort) => {
    const m = /^sunshine-otm:\/\/(\d+)\/(\d+)\/(\d+)$/.exec(params.url);
    if (!m) throw new Error('bad tile url');
    const key = `${m[1]}/${m[2]}/${m[3]}`;
    const url = `https://tile.opentopomap.org/${key}.png`;
    let answer;
    try {
      answer = await mapTileLimiter.run(() => fetchWithTimeouts(url, { ...MAP_TIMEOUTS, signal: abort.signal }), abort.signal);
    } catch (e) {
      if (!(e instanceof HttpError && e.reason === 'aborted') && !abort.signal.aborted) failedMapTiles.add(key);
      throw e;
    }
    const now = Date.now();
    if (answer.status === 429) mapTileLimiter.pauseUntil(now + (retryAfterMs(answer.headers, now) ?? DEFAULT_PAUSE_MS));
    if (answer.status === 503) {
      const ms = retryAfterMs(answer.headers, now);
      if (ms !== null) mapTileLimiter.pauseUntil(now + ms);
    }
    if (answer.status !== 200) {
      // 404: blank, not a failure to retry; other answers failed (NET-9).
      if (answer.status !== 404) failedMapTiles.add(key);
      throw new Error(`http ${answer.status}`);
    }
    failedMapTiles.delete(key);
    return { data: answer.body.buffer.slice(answer.body.byteOffset, answer.body.byteOffset + answer.body.byteLength) as ArrayBuffer };
  });
}

export interface MapViewOptions {
  container: HTMLElement;
  center: [number, number]; // lon, lat
  zoom: number;
  reducedMotion: () => boolean;
  /** A single tap or click on the map (after the double-tap window). */
  onTap: (x: number, y: number) => void;
  /** Any map gesture started by the user (drag, pinch, wheel, tap, keyboard). */
  onUserGesture: () => void;
}

/** The time within which a second tap makes a double tap. */
const DOUBLE_TAP_MS = 300;
/** Movement that still counts as a tap, in pt. */
const TAP_SLOP = 8;
/** Animation of a tap to centre and of a double-tap zoom (UI-52). */
export const CAMERA_ANIMATION_MS = 300;

export class MapView {
  readonly map: MapLibreMap;
  private pendingTap: { x: number; y: number; at: number; timer: ReturnType<typeof setTimeout> } | null = null;
  private down: { x: number; y: number; id: number; at: number } | null = null;
  private pointers = 0;

  constructor(private readonly opts: MapViewOptions) {
    addTileProtocol();
    this.map = new MapLibreMap({
      container: opts.container,
      style: {
        version: 8,
        sources: {
          otm: {
            type: 'raster',
            tiles: [`${PROTOCOL}://{z}/{x}/{y}`],
            tileSize: 256,
            minzoom: 0,
            maxzoom: 17,
          },
        },
        layers: [
          { id: 'fog', type: 'background', paint: { 'background-color': FOG } },
          { id: 'otm', type: 'raster', source: 'otm', paint: { 'raster-fade-duration': 0 } },
        ],
      },
      center: opts.center,
      zoom: opts.zoom,
      minZoom: MIN_ZOOM,
      maxZoom: MAX_ZOOM,
      bearing: 0,
      pitch: 0,
      maxPitch: 0,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      keyboard: false,
      doubleClickZoom: false,
      boxZoom: false,
      attributionControl: false,
      maplibreLogo: false,
      fadeDuration: 0,
      renderWorldCopies: true,
      canvasContextAttributes: { preserveDrawingBuffer: true, antialias: false },
    });
    this.map.touchZoomRotate.disableRotation();
    this.patchInertia();
    this.map.getCanvas().setAttribute('tabindex', '-1');
    this.map.getCanvas().removeAttribute('aria-label');
    this.map.getCanvas().setAttribute('aria-hidden', 'true');
    this.listen();
  }

  /**
   * A gesture whose last movements all came at one instant has no speed (STEPS.md: a drag that
   * lifts without speed): no inertia then. MapLibre would take the zero interval as top speed.
   */
  private patchInertia(): void {
    const inertia = (this.map as unknown as { handlers?: { _inertia?: InertiaLike } }).handlers?._inertia;
    if (!inertia || typeof inertia._onMoveEnd !== 'function') return;
    const orig = inertia._onMoveEnd.bind(inertia);
    inertia._onMoveEnd = (opts: unknown) => {
      const buf = inertia._inertiaBuffer ?? [];
      const last = buf[buf.length - 1];
      if (last && performance.now() - last.time > 50) {
        // Held still before the lift: no speed.
        inertia.clear();
        return undefined;
      }
      const recent = buf.filter((e) => last && last.time - e.time <= 60);
      if (recent.length >= 2 && recent[recent.length - 1].time - recent[0].time <= 0) {
        inertia.clear();
        return undefined;
      }
      return orig(opts);
    };
  }

  private listen(): void {
    const el = this.opts.container;
    el.addEventListener('pointerdown', (e) => {
      this.pointers++;
      if (this.pointers === 1) this.down = { x: e.clientX, y: e.clientY, id: e.pointerId, at: Date.now() };
      else this.down = null;
    });
    const up = (e: PointerEvent) => {
      this.pointers = Math.max(0, this.pointers - 1);
      const d = this.down;
      if (!d || d.id !== e.pointerId) return;
      this.down = null;
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > TAP_SLOP) return;
      this.tap(e.clientX, e.clientY);
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', () => {
      this.pointers = Math.max(0, this.pointers - 1);
      this.down = null;
    });
    el.addEventListener('wheel', () => this.opts.onUserGesture(), { passive: true, capture: true });
    this.map.on('dragstart', () => this.opts.onUserGesture());
    this.map.on('zoomstart', (e) => {
      if ((e as { originalEvent?: unknown }).originalEvent) this.opts.onUserGesture();
    });
  }

  private tap(x: number, y: number): void {
    const rect = this.opts.container.getBoundingClientRect();
    const px = x - rect.left;
    const py = y - rect.top;
    this.opts.onUserGesture();
    const now = Date.now();
    const p = this.pendingTap;
    if (p && now - p.at <= DOUBLE_TAP_MS && Math.hypot(px - p.x, py - p.y) < 40) {
      clearTimeout(p.timer);
      this.pendingTap = null;
      this.zoomAbout(px, py, 1);
      return;
    }
    if (p) clearTimeout(p.timer);
    const timer = setTimeout(() => {
      this.pendingTap = null;
      this.opts.onTap(px, py);
    }, DOUBLE_TAP_MS);
    this.pendingTap = { x: px, y: py, at: now, timer };
  }

  /** Zooms by `delta` levels about a point of the map, keeping that point in place (MAP-1). */
  zoomAbout(x: number, y: number, delta: number): void {
    const zoom = clampZoom(this.map.getZoom() + delta);
    const around = this.map.unproject([x, y]);
    if (this.opts.reducedMotion()) this.map.easeTo({ zoom, around, duration: 0, animate: false });
    else this.map.easeTo({ zoom, around, duration: CAMERA_ANIMATION_MS });
  }

  /** Centres the map on a point of the screen, keeping the zoom (MAP-8). */
  centreOnPoint(x: number, y: number): void {
    const c = this.map.unproject([x, y]);
    if (this.opts.reducedMotion()) this.map.jumpTo({ center: c });
    else this.map.easeTo({ center: c, duration: CAMERA_ANIMATION_MS });
  }

  /** Moves the camera at once (LOC-13, SRCH-27, arrangements). */
  jumpTo(lat: number, lon: number, zoom?: number): void {
    this.map.stop();
    this.map.jumpTo({ center: [lon, lat], zoom: zoom === undefined ? undefined : clampZoom(zoom) });
  }

  /** Zooms by one level about the map's centre (WEB-11 keys, UI-46 actions). */
  zoomCentre(delta: number): void {
    const zoom = clampZoom(this.map.getZoom() + delta);
    this.map.stop();
    this.map.jumpTo({ zoom });
  }

  /** Pans by a share of the map's size (WEB-11 arrow keys): the crosshair lands on that point. */
  panBy(fx: number, fy: number): void {
    const c = this.map.getCanvas();
    const w = c.clientWidth;
    const h = c.clientHeight;
    const target = this.map.unproject([w / 2 + fx * w, h / 2 + fy * h]);
    this.map.stop();
    this.map.jumpTo({ center: target });
  }

  private tileManager(): TileManagerLike | null {
    const style = (this.map as unknown as { style?: { tileManagers?: Record<string, TileManagerLike> } }).style;
    return style?.tileManagers?.otm ?? null;
  }

  /** Loads again the map tiles of the view that could not be loaded (MAP-12). */
  reloadFailedTiles(): void {
    failedMapTiles.clear();
    const tm = this.tileManager();
    if (!tm) return;
    for (const id of tm.getIds()) {
      const tile = tm.getTileByID(id);
      if (tile && tile.state === 'errored') void tm._reloadTile(id, 'loading');
    }
    this.map.triggerRepaint();
  }

  /** The map tiles drawn now, with their width on the screen in pt (DOM-7). */
  tilesDrawn(): { key: string; widthPt: number }[] {
    const tm = this.tileManager();
    if (!tm) return [];
    const z = this.map.getZoom();
    const out: { key: string; widthPt: number }[] = [];
    for (const id of tm.getRenderableIds()) {
      const tile = tm.getTileByID(id);
      if (!tile || tile.state !== 'loaded') continue;
      const c = tile.tileID.canonical;
      out.push({ key: `${c.z}/${c.x}/${c.y}`, widthPt: (512 * 2 ** z) / 2 ** c.z });
    }
    return out;
  }
}

interface TileManagerLike {
  getIds(): (string | number)[];
  getRenderableIds(): (string | number)[];
  getTileByID(id: string | number): { state: string; tileID: { canonical: { z: number; x: number; y: number } } } | undefined;
  _reloadTile(id: string | number, state: string): Promise<void> | void;
}

interface InertiaLike {
  _inertiaBuffer?: { time: number }[];
  _onMoveEnd(opts: unknown): unknown;
  clear(): void;
}

export function clampZoom(z: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
}
