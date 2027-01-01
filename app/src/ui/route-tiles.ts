import type { Map as MapLibre } from 'maplibre-gl';
import type { Outline } from '../core/outline';
import { ROUTES_LAST_ZOOM, routesPartOf } from '../core/ski-routes';
import type { Port } from '../platform/port';
import type { SkiRoutes } from '../state/maps';
import { MapTiles } from './tiles';

/** How strongly the map shows where the routes are unknown, in parts of 1. */
const HATCHING_OPACITY = 0.55;
/** They are shown as the tiles of OpenTopoMap (EARTH-4). */
export const ROUTE_TILES = { tileSize: 256, minzoom: 0, maxzoom: ROUTES_LAST_ZOOM } as const;
/** A tile that has been on its way for longer is announced (VIEW-17). */
const PATIENCE_MS = 1000;

/** As large as the server's pictures. */
const SIZE_PX = 256;
/** So many stripes along each edge of a tile: then they go on from one tile to the next, and are 8 pt apart as everywhere (LOOK-3). */
const STRIPES = 23;
/** 2.5 pt, measured along the edge. */
const STRIPE_PX = 2.5 * Math.SQRT2;
/** LOOK-1 */
const HATCH = '#66717D';

/**
 * The tiles of the ski routes. Without a picture, the map would look as if there were no route. So what lies outside their area,
 * which the server isn't asked for, and a tile that failed are hatched as unknown (VIEW-17).
 */
export const routeTiles = (port: Pick<Port, 'tile'>) =>
  new MapTiles(
    async (...tile) => {
      const [z, x, y, signal] = tile;
      return routesPartOf(z, x, y) === 'nothing' ? { kind: 'not published' } : port.tile('routes', z, x, y, signal);
    },
    (picture, ...tile) => {
      const part = routesPartOf(...tile);
      if (typeof part === 'string') return picture;
      const { canvas, context } = blank();
      hatch(context, part);
      context.beginPath();
      trace(context, part);
      context.clip();
      context.drawImage(picture, 0, 0);
      picture.close();
      return canvas.transferToImageBitmap();
    },
    () => {
      const { canvas, context } = blank();
      hatch(context);
      return canvas.transferToImageBitmap();
    },
  );

/** Says what of the ski routes is missing on the screen, each time that the map has been drawn (VIEW-17). */
export function followLack(map: MapLibre, tiles: MapTiles, { isOn, lack }: SkiRoutes): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const look = () => {
    clearTimeout(timer);
    if (!isOn.peek()) {
      lack.value = null;
      return;
    }
    const { hasFailed, waitsSince } = tiles.stateOf(map.coveringTiles({ ...ROUTE_TILES, roundZoom: true }));
    const left = waitsSince + PATIENCE_MS - performance.now();
    lack.value = hasFailed ? 'unavailable' : left <= 0 ? 'loading' : null;
    if (left > 0 && left < Number.POSITIVE_INFINITY) timer = setTimeout(look, left);
  };
  map.on('render', look);
}

function blank() {
  const canvas = new OffscreenCanvas(SIZE_PX, SIZE_PX);
  return { canvas, context: canvas.getContext('2d') as OffscreenCanvasRenderingContext2D };
}

function trace(context: OffscreenCanvasRenderingContext2D, outline: Outline): void {
  for (const [i, [x, y]] of outline.entries()) context[i === 0 ? 'moveTo' : 'lineTo'](x * SIZE_PX, y * SIZE_PX);
  context.closePath();
}

/**
 * Hatches a tile, or only what lies outside an outline. The stripes are those of every unknown (LOOK-3), but without Fog between
 * them, because the map itself is known.
 */
function hatch(context: OffscreenCanvasRenderingContext2D, outside?: Outline): void {
  context.save();
  if (outside) {
    context.beginPath();
    context.rect(0, 0, SIZE_PX, SIZE_PX);
    trace(context, outside);
    context.clip('evenodd');
  }
  context.globalAlpha = HATCHING_OPACITY;
  context.fillStyle = HATCH;
  context.beginPath();
  for (let i = 0; i <= 2 * STRIPES; i++) {
    const [left, right] = [(i * SIZE_PX) / STRIPES - STRIPE_PX / 2, (i * SIZE_PX) / STRIPES + STRIPE_PX / 2];
    context.moveTo(left, 0);
    context.lineTo(right, 0);
    context.lineTo(right - SIZE_PX, SIZE_PX);
    context.lineTo(left - SIZE_PX, SIZE_PX);
  }
  context.fill();
  context.restore();
}
