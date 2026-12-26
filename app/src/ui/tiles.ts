import type { AddProtocolAction, RasterTileSource } from 'maplibre-gl';
import type { Port } from '../platform/port';

/** NETW-8: the first repeat of a failed tile; the wait doubles with each failure. */
const FIRST_WAIT_MS = 1000;

/** Beyond every timer of the map. */
const NEVER = new Date(8.64e15);

/**
 * Hands the map its tiles. A tile that is not available becomes a tile in the colour of missing
 * tiles (VIEW-6). One that failed also expires, and then the map asks for it again if it still
 * shows it.
 */
export function mapTiles(port: Port, missing: string): AddProtocolAction {
  const failures = new Map<string, number>();
  return async ({ url }, { signal }) => {
    const [z, x, y] = url.split('/').slice(-3).map(Number) as [number, number, number];
    const answer = await port.tile('map', z, x, y, signal);
    const picture =
      answer.kind === 'tile' ? await createImageBitmap(new Blob([answer.data])).catch(() => null) : null;
    const data = picture ?? (await blank(missing));
    if (picture || answer.kind === 'not published') {
      failures.delete(url);
      // Without a time of its own, a tile that expired before would go on expiring without end.
      return { data, expires: NEVER };
    }
    const failed = failures.get(url) ?? 0;
    failures.set(url, failed + 1);
    return { data, expires: new Date(Date.now() + FIRST_WAIT_MS * 2 ** failed) };
  };
}

/**
 * Makes the map drop the repeat of a tile that leaves the view, as it drops a first request (NETW-4).
 * By itself, MapLibre keeps the request of a tile in the state `expired`, and drops it in `reloading`.
 */
export function dropRepeats(source: RasterTileSource): void {
  const load = source.loadTile.bind(source);
  source.loadTile = (tile) => {
    if (tile.state === 'expired') tile.state = 'reloading';
    return load(tile);
  };
}

function blank(colour: string): Promise<ImageBitmap> {
  const canvas = new OffscreenCanvas(1, 1);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No 2D canvas');
  context.fillStyle = colour;
  context.fillRect(0, 0, 1, 1);
  return createImageBitmap(canvas);
}
