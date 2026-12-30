import { inSixteenBits } from '../core/relief';
import {
  type DemTile, type Heights, type HeightsNow, heightsFromCoarser, SEA_ZOOM, TILE_PX, type TileHeights, TileTerrain,
} from '../core/terrain';

/** Null means that TERR-1 doesn't accept the answer as a tile. */
export type TileContent = Heights | 'not published' | 'unavailable';

/** The heights that a worker has of its own (AD-7), in the form that its calculation needs, for one search after the other. */
export class TileStore<Kept extends TileHeights> {
  private readonly pack: (heights: Heights) => Kept;
  /** So many tiles stay decoded at most. */
  limit: number;
  /** The longest unused first. */
  private readonly kept = new Map<string, Kept | 'not published'>();
  private readonly openSea: Kept;
  private unavailable = new Set<string>();
  /** Tiles that aren't published, with heights missing in place of theirs, because a coarser tile is unavailable. */
  private incomplete = new Map<string, Kept>();
  /** What the calculation has asked for, so that it asks once. */
  private asked = new Set<string>();
  private wanted: DemTile[] = [];
  /** The tiles that weren't here since `begin`, and those that were. */
  private fetched = new Set<string>();
  private found = new Set<string>();

  constructor(pack: (heights: Heights) => Kept, limit: number) {
    this.pack = pack;
    this.limit = limit;
    this.openSea = pack(new Float32Array(TILE_PX * TILE_PX));
  }

  /** The next search begins. What failed before can be asked for again (NETW-8). */
  begin(): TileTerrain {
    this.unavailable = new Set();
    this.incomplete = new Map();
    this.fetched = new Set();
    this.found = new Set();
    this.askAnew();
    return new TileTerrain((tile) => this.heights(tile));
  }

  /** Another calculation of the same search asks for its tiles, also for those that are on their way. */
  askAnew(): void {
    this.asked = new Set();
    this.wanted = [];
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
    else this.keep(key, content === 'not published' ? content : this.pack(content));
  }

  /** How many tiles were here already since `begin`. */
  get foundCount(): number {
    return this.found.size;
  }

  get bytes(): number {
    return [...this.kept.values()].reduce((sum, one) => sum + (typeof one === 'string' ? 0 : one.values.byteLength), 0);
  }

  /** The heights of a tile. One that isn't here becomes wanted. */
  heights(tile: DemTile): HeightsNow<Kept> {
    const key = keyOf(tile);
    const kept = this.kept.get(key);
    if (kept === undefined) {
      if (this.unavailable.has(key)) return 'unavailable';
      if (!this.asked.has(key)) {
        this.asked.add(key);
        this.fetched.add(key);
        this.wanted.push(tile);
      }
      return 'to come';
    }
    this.keep(key, kept);
    if (kept !== 'not published') {
      if (!this.fetched.has(key)) this.found.add(key);
      return kept;
    }
    return tile.z <= SEA_ZOOM ? this.openSea : (this.incomplete.get(key) ?? this.fromCoarser(tile, key));
  }

  /** TERR-2 */
  private fromCoarser(tile: DemTile, key: string): HeightsNow<Kept> {
    const heights = heightsFromCoarser(tile, new TileTerrain((coarser) => this.heights(coarser)));
    if (!heights) return 'to come';
    this.fetched.add(key);
    const packed = this.pack(heights);
    if (heights.includes(Number.NaN)) this.incomplete.set(key, packed);
    else this.keep(key, packed);
    return packed;
  }

  private keep(key: string, content: Kept | 'not published'): void {
    this.kept.delete(key);
    this.kept.set(key, content);
    for (const oldest of this.kept.keys()) {
      if (this.kept.size <= this.limit) break;
      this.kept.delete(oldest);
      // The search may come to it once more.
      this.asked.delete(oldest);
    }
  }
}

const keyOf = ({ z, x, y }: DemTile) => `${z}/${x}/${y}`;

/**
 * The tiles of the worker for horizons, half a MiB each: 256 of them, so that a place nearby needs none anew. A horizon reads
 * about 50 in the Alps, 100 around Bern and 120 in the Jura, but 150 in Warsaw and over 200 in Helsinki: where the land is
 * flat, nothing near hides what is far. With fewer than a horizon reads, every small move of the map decodes most of them
 * again, which took 2 to 3 s there instead of half a second (measured on 30 December 2026, four times slower than a laptop).
 */
export const horizonTiles = () => new TileStore(inSixteenBits, 256);
