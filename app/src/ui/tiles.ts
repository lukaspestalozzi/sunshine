import type { AddProtocolAction, Map as MapLibre, OverscaledTileID, RasterTileSource } from 'maplibre-gl';
import type { TileAnswer } from '../platform/port';

type Tile = Parameters<RasterTileSource['loadTile']>[0];

/** NETW-8: the first repeat of a failed tile; the wait doubles with each failure. */
const FIRST_WAIT_MS = 1000;

/** Asks for an image of the map. */
type Ask = (z: number, x: number, y: number, signal: AbortSignal) => Promise<TileAnswer>;

type Picture = ImageBitmap | OffscreenCanvas;
/** Makes the picture that the map shows of a tile. */
type Finish = (picture: ImageBitmap, z: number, x: number, y: number) => Picture;

/** Beyond every timer of the map. */
const NEVER = new Date(8.64e15);

/**
 * The map's tiles. One that is not available becomes an empty tile, behind which the page shows Fog (VIEW-6), or the picture
 * of its own that `none` gives. One that failed also expires, and then the map asks for it again if it still shows it.
 */
export class MapTiles {
  private readonly ask: Ask;
  private readonly finish: Finish;
  private readonly none: () => Picture | Promise<Picture>;
  /** How often each tile has failed since it last arrived, by its address. */
  private readonly failures = new Map<string, number>();
  /** The map's failed tiles, on the screen and off it. */
  private readonly failed = new Set<Tile>();
  private readonly loading = new Map<Tile, { readonly loaded: Promise<void>; readonly since: number }>();
  /** Drops the requests that are under way, because they may hang. */
  private startAgain = new AbortController();

  constructor(ask: Ask, finish: Finish = (picture) => picture, none: MapTiles['none'] = empty) {
    this.ask = ask;
    this.finish = finish;
    this.none = none;
  }

  /** The answers to the map's requests. */
  readonly answer: AddProtocolAction = async ({ url }, { signal }) => {
    const [z, x, y] = url.split('/').slice(-3).map(Number) as [number, number, number];
    const answer = await this.get(z, x, y, signal);
    const made =
      answer.kind === 'tile' &&
      createImageBitmap(new Blob([answer.data])).then((picture) => imageOf(this.finish(picture, z, x, y)));
    const picture = made ? await made.catch(() => null) : null;
    const data = picture ?? (await imageOf(await this.none()));
    if (picture || answer.kind === 'not published') {
      this.failures.delete(url);
      // Without a time of its own, a tile that expired before would go on expiring without end.
      return { data, expires: NEVER };
    }
    const failed = this.failures.get(url) ?? 0;
    this.failures.set(url, failed + 1);
    return { data, expires: new Date(Date.now() + FIRST_WAIT_MS * 2 ** failed) };
  };

  private async get(z: number, x: number, y: number, signal: AbortSignal): Promise<TileAnswer> {
    const again = this.startAgain.signal;
    try {
      return await this.ask(z, x, y, AbortSignal.any([signal, again]));
    } catch (error) {
      if (signal.aborted || !again.aborted) throw error;
      return this.get(z, x, y, signal);
    }
  }

  /** Follows the tiles of the map's source, to know the failed ones and to drop requests that MapLibre would keep. */
  follow(source: RasterTileSource): void {
    const load = source.loadTile.bind(source);
    const unload = source.unloadTile.bind(source);
    source.loadTile = (tile) => {
      // The repeat of a tile that leaves the view is dropped, as a first request is (NETW-4). By itself, MapLibre
      // keeps the request of a tile in the state `expired`, and drops it in `reloading`.
      if (tile.state === 'expired') tile.state = 'reloading';
      // MapLibre's timer for a failed tile may end while `retry` has asked for it already.
      const underWay = this.loading.get(tile);
      if (underWay) return underWay.loaded;
      const loaded = load(tile).finally(() => {
        this.loading.delete(tile);
        if (tile.state === 'loaded' && tile.expirationTime < NEVER.getTime()) this.failed.add(tile);
        else this.failed.delete(tile);
      });
      this.loading.set(tile, { loaded, since: performance.now() });
      return loaded;
    };
    source.unloadTile = (tile) => {
      this.failed.delete(tile);
      return unload(tile);
    };
  }

  /** Whether one of these tiles has failed, and since when the map waits for one of them. Without any, that is never. */
  stateOf(shown: readonly OverscaledTileID[]): { readonly hasFailed: boolean; readonly waitsSince: number } {
    const keys = new Set(shown.map(({ key }) => key));
    const isShown = ({ tileID }: Tile) => keys.has(tileID.key);
    const waiting = [...this.loading].filter(([tile]) => isShown(tile));
    return { hasFailed: [...this.failed].some(isShown), waitsSince: Math.min(...waiting.map(([, { since }]) => since)) };
  }

  /**
   * The network has returned: asks at once for the tiles on the screen that failed, or whose requests may hang, and
   * for the others when they are back on it (STATE-2).
   */
  retry(map: MapLibre, source: string): void {
    const { startAgain } = this;
    this.startAgain = new AbortController();
    startAgain.abort();
    this.failures.clear();
    // A tile that MapLibre keeps off the screen is asked for again once it is back and has expired.
    for (const tile of this.failed) tile.expirationTime = Date.now() - 1;
    map.refreshTiles(source, [...this.failed].map((tile) => tile.tileID.canonical));
  }
}

/**
 * What a canvas shows, for the map. Its own `transferToImageBitmap` won't do: Safari hands that picture to WebGL with the full
 * colour where it is half clear, which then looks far too bright.
 */
const imageOf = (picture: Picture) => (picture instanceof ImageBitmap ? picture : createImageBitmap(picture));

function empty(): Promise<ImageBitmap> {
  return createImageBitmap(new ImageData(1, 1));
}
