import {
  type DemTile, type Heights, type HeightsNow, heightsFromCoarser, SEA_ZOOM, TILE_PX, TileTerrain,
} from '../core/terrain';

/**
 * At most so many tiles stay decoded, 1 MiB each, so that a place nearby needs none anew. A horizon reads up to about 50 of
 * them in the Alps, 100 around Bern and 120 in the Jura.
 */
const KEPT_TILES = 128;

const OPEN_SEA: Heights = new Float32Array(TILE_PX * TILE_PX);

/** Null means that TERR-1 doesn't accept the answer as a tile. */
export type TileContent = Heights | 'not published' | 'unavailable';

/** The heights that the worker for horizons has of its own (AD-7), for one search after the other. */
export class HorizonTiles {
  /** The longest unused first. */
  private readonly kept = new Map<string, Heights | 'not published'>();
  private unavailable = new Set<string>();
  /** Tiles that aren't published, with heights missing in place of theirs, because a coarser tile is unavailable. */
  private incomplete = new Map<string, Heights>();
  private asked = new Set<string>();
  private wanted: DemTile[] = [];
  /** The tiles that the search has read, except those that it asked for. */
  private found = new Set<string>();
  private terrain = this.newTerrain();

  /** The next search begins. What failed before can be asked for again (NETW-8). */
  begin(): TileTerrain {
    this.unavailable = new Set();
    this.incomplete = new Map();
    this.asked = new Set();
    this.found = new Set();
    this.wanted = [];
    this.terrain = this.newTerrain();
    return this.terrain;
  }

  /** Wants tiles that aren't here, before the search comes to them. */
  prepare(tiles: readonly DemTile[]): void {
    for (const tile of tiles) this.heights(tile);
  }

  /** The tiles that have become wanted since the last call. */
  takeWanted(): readonly DemTile[] {
    const wanted = this.wanted;
    this.wanted = [];
    return wanted;
  }

  give(tile: DemTile, content: TileContent): void {
    const key = keyOf(tile);
    if (content === 'unavailable') this.unavailable.add(key);
    else this.keep(key, content);
  }

  /** How many tiles the search found here. */
  get foundCount(): number {
    return this.found.size;
  }

  get bytes(): number {
    return [...this.kept.values()].reduce((sum, one) => sum + (typeof one === 'string' ? 0 : one.byteLength), 0);
  }

  private newTerrain(): TileTerrain {
    return new TileTerrain((tile) => this.heights(tile));
  }

  private heights(tile: DemTile): HeightsNow {
    const key = keyOf(tile);
    const kept = this.kept.get(key);
    if (kept === undefined) {
      if (this.unavailable.has(key)) return 'unavailable';
      if (!this.asked.has(key)) {
        this.asked.add(key);
        this.wanted.push(tile);
      }
      return 'to come';
    }
    this.keep(key, kept);
    if (kept !== 'not published') {
      if (!this.asked.has(key)) this.found.add(key);
      return kept;
    }
    return tile.z <= SEA_ZOOM ? OPEN_SEA : (this.incomplete.get(key) ?? this.fromCoarser(tile, key));
  }

  /** TERR-2 */
  private fromCoarser(tile: DemTile, key: string): HeightsNow {
    const heights = heightsFromCoarser(tile, this.newTerrain());
    if (!heights) return 'to come';
    this.asked.add(key);
    if (heights.includes(Number.NaN)) this.incomplete.set(key, heights);
    else this.keep(key, heights);
    return heights;
  }

  private keep(key: string, content: Heights | 'not published'): void {
    this.kept.delete(key);
    this.kept.set(key, content);
    const [oldest] = this.kept.keys();
    if (this.kept.size > KEPT_TILES && oldest) {
      this.kept.delete(oldest);
      // The search may come to it once more.
      this.asked.delete(oldest);
    }
  }
}

const keyOf = ({ z, x, y }: DemTile) => `${z}/${x}/${y}`;
