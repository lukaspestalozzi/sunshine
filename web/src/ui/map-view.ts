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

import { addProtocol, type LngLat, Map as MapLibreMap, setMaxParallelImageRequests, setWorkerUrl } from 'maplibre-gl';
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
/** The camera is at rest once it has not moved for this long (DOM-12). */
const CAMERA_REST_MS = 300;
/** Animation of a tap to centre and of a double-tap zoom (UI-52). */
export const CAMERA_ANIMATION_MS = 300;

export class MapView {
  readonly map: MapLibreMap;
  private pendingTap: {
    x: number;
    y: number;
    at: number;
    timer: ReturnType<typeof setTimeout> | null;
    before: { center: LngLat; zoom: number } | null;
  } | null = null;
  private down: { x: number; y: number; id: number; at: number } | null = null;
  private tapCandidate: { x: number; y: number } | null = null;
  private pinch: { dist: number; zoom: number; anchor: LngLat } | null = null;
  private pinchMoved = false;
  private drag: { id: number; lastX: number; lastY: number; active: boolean; samples: { x: number; y: number; t: number }[] } | null = null;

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
      dragPan: false,
      touchZoomRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      keyboard: false,
      doubleClickZoom: false,
      boxZoom: false,
      attributionControl: false,
      maplibreLogo: false,
      fadeDuration: 0,
      renderWorldCopies: true,
      // The map screen resizes the map itself, at once, on every window change (UI-6); MapLibre's own
      // observer would leave a throttling timer pending.
      trackResize: false,
      canvasContextAttributes: { preserveDrawingBuffer: true, antialias: false },
    });
    (this.map as unknown as { _resizeObserver?: ResizeObserver })._resizeObserver?.disconnect();
    this.map.getCanvas().removeAttribute('tabindex');
    this.map.getCanvas().removeAttribute('aria-label');
    this.map.getCanvas().setAttribute('aria-hidden', 'true');
    this.listen();
  }

  private listen(): void {
    const el = this.opts.container;
    const ids = new Map<number, { x: number; y: number }>();
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      ids.set(e.pointerId, { x: e.clientX, y: e.clientY });
      el.setPointerCapture?.(e.pointerId);
      if (ids.size === 2) {
        this.pinchMoved = false;
        this.startPinch(ids);
      }
      else this.pinch = null;
      if (ids.size === 1) {
        this.map.stop();
        this.down = { x: e.clientX, y: e.clientY, id: e.pointerId, at: Date.now() };
        this.drag = { id: e.pointerId, lastX: e.clientX, lastY: e.clientY, active: false, samples: [{ x: e.clientX, y: e.clientY, t: performance.now() }] };
      } else {
        // A second finger: the pinch is MapLibre's; this drag and tap end.
        this.down = null;
        this.drag = null;
      }
    });
    // `pointerrawupdate` comes at once for every movement; `pointermove` may wait for the next frame.
    // Both are handled (movements are applied as positions, so a repeated one changes nothing).
    const onMove = (e: PointerEvent) => {
      if (ids.has(e.pointerId)) ids.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pinch && ids.size === 2) {
        this.movePinch(ids);
        return;
      }
      const d = this.drag;
      if (!d || d.id !== e.pointerId) return;
      if (!d.active) {
        // The map follows the finger from its first movement; a lift within TAP_SLOP still taps.
        if (e.clientX === d.lastX && e.clientY === d.lastY) return;
        d.active = true;
        this.opts.onUserGesture();
      }
      // A movement repeated later (`pointermove` after its `pointerrawupdate`) is no new sample:
      // its later time would give a resting finger a speed.
      if (e.clientX === d.lastX && e.clientY === d.lastY) return;
      this.panPixels(e.clientX - d.lastX, e.clientY - d.lastY);
      d.lastX = e.clientX;
      d.lastY = e.clientY;
      d.samples.push({ x: e.clientX, y: e.clientY, t: performance.now() });
      if (d.samples.length > 8) d.samples.shift();
    };
    el.addEventListener('pointermove', onMove);
    if ('onpointerrawupdate' in window) el.addEventListener('pointerrawupdate' as 'pointermove', onMove);
    const up = (e: PointerEvent) => {
      // The lift's own position ends the movement first.
      if (ids.has(e.pointerId)) {
        ids.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (this.pinch && ids.size === 2) this.movePinch(ids);
      }
      ids.delete(e.pointerId);
      if (ids.size < 2) this.pinch = null;
      const d = this.drag;
      if (d && d.id === e.pointerId) {
        this.drag = null;
        if (d.active) {
          const moved = e.clientX !== d.lastX || e.clientY !== d.lastY;
          if (moved) {
            this.panPixels(e.clientX - d.lastX, e.clientY - d.lastY);
            d.samples.push({ x: e.clientX, y: e.clientY, t: performance.now() });
          }
          this.fling(d.samples, performance.now());
        }
      }
      const dn = this.down;
      if (!dn || dn.id !== e.pointerId) return;
      this.down = null;
      if (Math.hypot(e.clientX - dn.x, e.clientY - dn.y) > TAP_SLOP) return;
      // The tap acts on the click that follows, after MapLibre has handled the end of the touch.
      this.tapCandidate = { x: e.clientX, y: e.clientY };
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', (e) => {
      ids.delete(e.pointerId);
      this.pinch = null;
      this.down = null;
      this.drag = null;
    });
    el.addEventListener('click', (e) => {
      const c = this.tapCandidate;
      this.tapCandidate = null;
      if (!c || Math.hypot(e.clientX - c.x, e.clientY - c.y) > TAP_SLOP) return;
      this.tap(c.x, c.y);
    });
    el.addEventListener('wheel', () => this.opts.onUserGesture(), { passive: true, capture: true });
    // A failed map tile is requested again when it is needed again: the map moves (NET-10). Once
    // per move, not at each of its frames, so that a move does not repeat a failing request in a
    // loop: a move starts after the camera has rested (DOM-12, 300 ms).
    let lastMoveAt = -Infinity;
    this.map.on('move', () => {
      const now = Date.now();
      const newMove = now - lastMoveAt >= CAMERA_REST_MS;
      lastMoveAt = now;
      if (newMove && failedMapTiles.size) this.reloadFailedTiles();
    });
    this.map.on('zoomstart', (e) => {
      if ((e as { originalEvent?: unknown }).originalEvent) this.opts.onUserGesture();
    });
  }

  /** Two fingers: the zoom follows the change of their distance, about their midpoint (MAP-1). */
  private startPinch(ids: Map<number, { x: number; y: number }>): void {
    const [a, b] = [...ids.values()];
    const rect = this.opts.container.getBoundingClientRect();
    const mid = [(a.x + b.x) / 2 - rect.left, (a.y + b.y) / 2 - rect.top] as [number, number];
    this.pinch = { dist: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)), zoom: this.map.getZoom(), anchor: this.map.unproject(mid) };
    this.map.stop();
  }

  private movePinch(ids: Map<number, { x: number; y: number }>): void {
    const p = this.pinch!;
    const [a, b] = [...ids.values()];
    const rect = this.opts.container.getBoundingClientRect();
    const mid = [(a.x + b.x) / 2 - rect.left, (a.y + b.y) / 2 - rect.top] as [number, number];
    // The zoom follows the distance down to the fingers meeting; MAP-1's limits stop it (DOM-5).
    const zoom = clampZoom(p.zoom + Math.log2(Math.max(1e-3, Math.hypot(b.x - a.x, b.y - a.y)) / p.dist));
    if (!this.pinchMoved) {
      this.pinchMoved = true;
      this.opts.onUserGesture();
    }
    this.map.jumpTo({ zoom });
    const at = this.map.project(p.anchor);
    if (Math.abs(at.x - mid[0]) > 1e-6 || Math.abs(at.y - mid[1]) > 1e-6) this.panPixels(mid[0] - at.x, mid[1] - at.y);
  }

  /** Moves the map content by a screen offset at once: the map follows the finger exactly (MAP-1). */
  private panPixels(dx: number, dy: number): void {
    if (!dx && !dy) return;
    // The centre's own screen point (the canvas's size may lag behind the transform's).
    const c = this.map.project(this.map.getCenter());
    this.map.jumpTo({ center: this.map.unproject([c.x - dx, c.y - dy]) });
  }

  /**
   * The speed of the finger's movements in the last 60 ms before the lift continues as a
   * decelerating move, as a platform's map does; a lift without speed (the last movements at one
   * instant, or held still) ends at once. A lift where the finger rests adds no movement: the
   * speed is measured over the movements alone.
   */
  private fling(samples: { x: number; y: number; t: number }[], liftAt: number): void {
    const recent = samples.filter((s) => liftAt - s.t <= 60);
    if (recent.length < 2) return;
    const last = recent[recent.length - 1];
    const first = recent[0];
    const dt = (last.t - first.t) / 1000;
    if (dt <= 0) return;
    const vx = (last.x - first.x) / dt;
    const vy = (last.y - first.y) / dt;
    let speed = Math.hypot(vx, vy);
    if (speed < 50) return;
    speed = Math.min(speed, 1400);
    const linearity = 0.3;
    const duration = speed / (2500 * linearity);
    const dist = (speed * duration) / 2;
    const ux = vx / Math.hypot(vx, vy);
    const uy = vy / Math.hypot(vx, vy);
    const c = this.map.getCanvas();
    const target = this.map.unproject([c.clientWidth / 2 - ux * dist, c.clientHeight / 2 - uy * dist]);
    this.map.easeTo({ center: target, duration: duration * 1000, easing: (t) => 1 - (1 - t) * (1 - t) });
  }

  private tap(x: number, y: number): void {
    const rect = this.opts.container.getBoundingClientRect();
    const px = x - rect.left;
    const py = y - rect.top;
    this.opts.onUserGesture();
    const now = Date.now();
    const p = this.pendingTap;
    if (p && now - p.at <= DOUBLE_TAP_MS && Math.hypot(px - p.x, py - p.y) < 40) {
      if (p.timer !== null) clearTimeout(p.timer);
      this.pendingTap = null;
      if (p.before) {
        // Under reduce motion the first tap centred at once: a double tap does not centre (MAP-8),
        // so the camera goes back and zooms about the tapped point.
        this.map.jumpTo({ center: p.before.center, zoom: p.before.zoom });
        this.zoomAbout(p.x, p.y, 1);
      } else this.zoomAbout(px, py, 1);
      return;
    }
    if (p?.timer) clearTimeout(p.timer);
    if (this.opts.reducedMotion()) {
      // Under reduce motion the tap centres at once (UI-52); a second tap may still make a double tap.
      const before = { center: this.map.getCenter(), zoom: this.map.getZoom() };
      this.opts.onTap(px, py);
      this.pendingTap = { x: px, y: py, at: now, timer: null, before };
      return;
    }
    const timer = setTimeout(() => {
      this.pendingTap = null;
      this.opts.onTap(px, py);
    }, DOUBLE_TAP_MS);
    this.pendingTap = { x: px, y: py, at: now, timer, before: null };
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

export function clampZoom(z: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
}
