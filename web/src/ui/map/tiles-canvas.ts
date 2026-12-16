// Draws the map's tiles on its canvas and records each frame (VIEW-6, EARTH-2, EARTH-4, 4.6 item 9;
// D1 "Why no map library", D4.8, D4.11, D9 gap 4).
//
// - The tiles are those of the tile zoom that EARTH-4 names for the camera's zoom, min(17, z + 1 rounded
//   half up), each drawn at its box: 512 · 2^z / 2^t pt wide. A tile that is loading, failed or not
//   published is not drawn: the canvas is Fog below them (VIEW-6), and no tile of another zoom stands in
//   (D9 gap 4). Rows beyond the latitude limit have no tile (EARTH-2); columns wrap around the world.
// - The map wants the tiles of where the camera is going: during a gesture the camera itself, during a
//   motion its end. So a zoom step does not ask for the tiles of the zooms it passes (NETW-3, NETW-4).
// - A frame is drawn on `frames.request` only when something changed: the camera, the view's size, a
//   wanted tile's status, the overlay, or the page shown (the map's return from a page draws it again). Each frame is recorded through `stats.recordFrame` (4.6 item 9),
//   with the overlay canvas's colours when the seed asks for them (D5.3): each pixel of `#overlay-layer`
//   drawn over white at full strength, as it stands when the map's frame is drawn.
// - Tile edges are drawn on whole device pixels, so that two tiles meet without a seam of Fog.

import { effect } from '@preact/signals';
import type { AppContext } from '../../app/context.ts';
import { project, worldSize } from '../../core/earth.ts';
import type { TileKey } from '../../core/types.ts';
import { PALETTE } from '../look/tokens.ts';

export interface View {
  readonly centre: { readonly lat: number; readonly lon: number };
  readonly zoom: number;
  readonly widthPt: number;
  readonly heightPt: number;
}

/** A tile of the view and its box in pt of the view: [x, y, w, h]. */
export interface ViewTile {
  readonly key: TileKey;
  readonly box: readonly [x: number, y: number, w: number, h: number];
}

/** EARTH-4: the highest tile zoom. */
export const MAX_TILE_ZOOM = 17;

/** EARTH-4: map tiles are shown at tile zoom min(17, z + 1 rounded half up). */
export function tileZoom(zoom: number): number {
  return Math.min(MAX_TILE_ZOOM, Math.floor(zoom + 1 + 0.5));
}

/** The tiles that cover the view, those nearest its centre first; none beyond the latitude limit. */
export function viewTiles(view: View): ViewTile[] {
  const { widthPt: w, heightPt: h } = view;
  if (!(w > 0) || !(h > 0)) return [];
  const t = tileZoom(view.zoom);
  const n = 2 ** t;
  const size = worldSize(view.zoom) / n;
  const c = project(view.centre, view.zoom);
  const left = c.x - w / 2;
  const top = c.y - h / 2;
  const col0 = Math.floor(left / size);
  const col1 = Math.ceil((left + w) / size) - 1;
  const row0 = Math.max(0, Math.floor(top / size));
  const row1 = Math.min(n - 1, Math.ceil((top + h) / size) - 1);
  const out: (ViewTile & { d: number })[] = [];
  for (let row = row0; row <= row1; row++) {
    for (let col = col0; col <= col1; col++) {
      const x = col * size - left;
      const y = row * size - top;
      const d = Math.hypot(x + size / 2 - w / 2, y + size / 2 - h / 2);
      out.push({ key: { z: t, x: ((col % n) + n) % n, y: row }, box: [x, y, size, size], d });
    }
  }
  out.sort((a, b) => a.d - b.d);
  return out.map(({ key, box }) => ({ key, box }));
}

/** `#RRGGBB` of a pixel drawn over white at full strength: its colour by its alpha, white for the rest. */
export function overWhite(r: number, g: number, b: number, a: number): number {
  const k = a / 255;
  const mix = (c: number): number => Math.round(c * k + 255 * (1 - k));
  return (mix(r) << 16) | (mix(g) << 8) | mix(b);
}

/** The colours of RGBA pixels over white, `#RRGGBB` to their count. */
export function countColours(data: Uint8ClampedArray): Record<string, number> {
  const counts = new Map<number, number>();
  for (let i = 0; i + 3 < data.length; i += 4) {
    const c = overWhite(data[i]!, data[i + 1]!, data[i + 2]!, data[i + 3]!);
    counts.set(c, (counts.get(c) ?? 0) + 1);
  }
  const out: Record<string, number> = {};
  for (const [c, n] of counts) out[`#${c.toString(16).toUpperCase().padStart(6, '0')}`] = n;
  return out;
}

/** The map's canvas: draws the tiles of the camera and wants those of its destination. Returns the function
 *  that stops it. `host` is the element whose box is the view (`#map`). */
export function startTilesCanvas(ctx: AppContext, canvas: HTMLCanvasElement, host: HTMLElement): () => void {
  const { frames, clock, seed } = ctx.platform;
  const { camera, mapTiles, stats } = ctx;
  const fog = PALETTE.fog;
  let wantedKey = '';
  let stopped = false;

  const draw = (): void => {
    if (stopped) return;
    const c = camera.camera.peek();
    const size = camera.viewSize.peek();
    const view: View = { centre: c.centre, zoom: c.zoom, widthPt: size.widthPt, heightPt: size.heightPt };

    // The tiles of where the camera is going (NETW-3): only when they change.
    const dest = camera.destination?.() ?? c;
    const wanted = viewTiles({ ...view, centre: dest.centre, zoom: dest.zoom });
    const key = wanted.map((tile) => `${tile.key.z}/${tile.key.x}/${tile.key.y}`).join(' ');
    if (key !== wantedKey) {
      wantedKey = key;
      mapTiles.want(wanted.map((tile) => tile.key));
    }

    const ratio = canvas.ownerDocument.defaultView?.devicePixelRatio ?? 1;
    const pw = Math.max(0, Math.round(size.widthPt * ratio));
    const ph = Math.max(0, Math.round(size.heightPt * ratio));
    if (canvas.width !== pw) canvas.width = pw;
    if (canvas.height !== ph) canvas.height = ph;
    const g = canvas.getContext('2d');
    const tiles = viewTiles(view);
    // The view's box in the window: the frame's tile boxes are in pt of the window (4.6 item 9).
    const origin = host.getBoundingClientRect();
    if (g !== null) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = fog;
      g.fillRect(0, 0, pw, ph);
      g.imageSmoothingEnabled = true;
      for (const tile of tiles) {
        const t = mapTiles.get(tile.key);
        if (t.status !== 'ready') continue;
        const [x, y, w, h] = tile.box;
        const x0 = Math.round(x * ratio);
        const y0 = Math.round(y * ratio);
        const x1 = Math.round((x + w) * ratio);
        const y1 = Math.round((y + h) * ratio);
        g.drawImage(t.image, x0, y0, x1 - x0, y1 - y0);
      }
    }

    let overlayColours: Record<string, number> | null = null;
    if (seed?.recordOverlayColours === true) {
      overlayColours = {};
      const layer = host.querySelector('[data-testid="overlay-layer"]');
      if (layer instanceof HTMLCanvasElement && layer.width > 0 && layer.height > 0) {
        const o = layer.getContext('2d');
        if (o !== null) overlayColours = countColours(o.getImageData(0, 0, layer.width, layer.height).data);
      }
    }

    stats.recordFrame({
      at: clock.now(),
      camera: { centre: c.centre, zoom: c.zoom },
      tiles: tiles.map((tile) => ({
        key: tile.key,
        status: mapTiles.get(tile.key).status,
        box: [tile.box[0] + origin.left, tile.box[1] + origin.top, tile.box[2], tile.box[3]],
      })),
      overlayColours,
    });
  };

  const dispose = effect(() => {
    // What a frame shows: read here so that a change of any of them asks for a frame.
    void camera.camera.value;
    void camera.viewSize.value;
    void mapTiles.version.value;
    void ctx.overlay.image.value;
    // The map screen shown again after a page: a frame of it as it was left (VIEW-3, VIEW-4).
    void ctx.router.page.value;
    frames.request(draw);
  });
  return () => {
    stopped = true;
    dispose();
  };
}
