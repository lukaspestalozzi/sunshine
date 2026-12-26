import type { AddProtocolAction } from 'maplibre-gl';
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
    if (answer.kind === 'tile') {
      const data = await createImageBitmap(new Blob([answer.data])).catch(() => null);
      // A tile that expired before would go on expiring if it did not get a new time.
      if (data) return failures.delete(url) ? { data, expires: NEVER } : { data };
    }
    const data = await blank(missing);
    if (answer.kind === 'not published') return { data };
    const failed = failures.get(url) ?? 0;
    failures.set(url, failed + 1);
    return { data, expires: new Date(Date.now() + FIRST_WAIT_MS * 2 ** failed) };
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
