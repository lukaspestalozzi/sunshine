import { computed, type ReadonlySignal, signal } from '@preact/signals';
import type { Position } from '../core/map';
import { type Slope, slopeFrom, slopeSpotsAt } from '../core/slope';
import { type DemTile, type Heights, heightAt, type Spot, spotAt, TILE_PX } from '../core/terrain';
import type { ReadHeights } from '../work/heights';
import { countOne, type ElevationRequests, keyOf, NO_TILES, type TileCounts } from './requests';
import { LOADING, type Result, UNAVAILABLE } from './result';

/** A tile takes 1 MiB. */
const KEPT_TILES = 16;
/** A tile is asked for once it has been needed for this long, so that a quick pan asks for nothing. */
const NEEDED_MS = 100;

const BEYOND_THE_MAP = { kind: 'unknown', reason: 'beyond the map' } as const;
const OPEN_SEA: Result<Heights> = { kind: 'known', value: new Float32Array(TILE_PX * TILE_PX) };

/** The elevation tiles in memory, and the requests for those that are needed (INFO-1, NETW-3). */
export class ElevationTiles {
  private readonly requests: ElevationRequests;
  private readonly read: ReadHeights;
  /** The answers, the longest unused first. A tile is `loading` here while its heights are read. */
  private readonly kept = new Map<string, Result<Heights>>();
  /** The needed tiles that have no answer yet. */
  private readonly asked = new Map<string, AbortController>();
  private readonly changes = signal(0);
  private needed: readonly DemTile[] = [];
  private readonly counted = signal<TileCounts>(NO_TILES);
  /** What the heights in memory take. */
  readonly usedMiB: ReadonlySignal<number> = computed(() => {
    this.changes.value;
    const heights = new Set([...this.kept.values()].map((answer) => (answer.kind === 'known' ? answer.value : null)));
    return [...heights].reduce((sum, one) => sum + (one?.byteLength ?? 0), 0) / 2 ** 20;
  });

  constructor(requests: ElevationRequests, read: ReadHeights) {
    this.requests = requests;
    this.read = read;
  }

  /**
   * Each tile counts once whenever it becomes needed, and again for each repeat after a failure. It doesn't count where
   * none is published.
   */
  get counts(): ReadonlySignal<TileCounts> {
    return this.counted;
  }

  /** Follows the tile's state when it is called in a computed value. */
  heights(tile: DemTile): Result<Heights> {
    this.changes.value;
    return this.kept.get(keyOf(tile)) ?? LOADING;
  }

  /** These tiles are needed now, and no others. */
  need(tiles: readonly DemTile[]): void {
    const before = this.needed.map(keyOf);
    this.needed = tiles;
    const keys = tiles.map(keyOf);
    for (const [key, request] of this.asked) {
      if (keys.includes(key)) continue;
      request.abort();
      this.asked.delete(key);
    }
    for (const tile of tiles) {
      const key = keyOf(tile);
      const answer = this.kept.get(key);
      if (answer) {
        this.keep(key, answer);
        if (answer.kind === 'known' && answer !== OPEN_SEA && !before.includes(key)) this.count('memory');
      } else if (!this.asked.has(key)) this.ask(tile, NEEDED_MS);
    }
  }

  /** Asks again for the needed tiles that failed. NETW-8 says when that is allowed. */
  retry(): void {
    for (const tile of this.needed) {
      const key = keyOf(tile);
      if (this.kept.get(key)?.kind !== 'unknown') continue;
      this.kept.delete(key);
      this.changes.value++;
      this.ask(tile, 0);
    }
  }

  private async ask(tile: DemTile, waitMs: number): Promise<void> {
    const key = keyOf(tile);
    const request = new AbortController();
    this.asked.set(key, request);
    await new Promise((resolve) => setTimeout(resolve, waitMs));
    if (request.signal.aborted) return;
    try {
      const answer = await this.requests.read(tile, 'height', request.signal);
      this.asked.delete(key);
      if (answer.kind === 'tile') {
        this.keep(key, LOADING);
        const heights = await this.read(answer.data);
        this.keep(key, heights ? { kind: 'known', value: heights } : UNAVAILABLE);
        this.count(heights ? answer.from : 'unavailable');
        if (!heights) this.requests.forget(tile);
      } else {
        // At zoom 12 or coarser, "not published" means open sea (TERR-2).
        this.keep(key, answer.kind === 'not published' ? OPEN_SEA : UNAVAILABLE);
        if (answer.kind === 'unavailable') this.count(answer.kind);
      }
      this.changes.value++;
    } catch (error) {
      if (!request.signal.aborted) throw error;
    }
  }

  private count(source: keyof TileCounts): void {
    this.counted.value = countOne(this.counted.peek(), source);
  }

  private keep(key: string, answer: Result<Heights>): void {
    this.kept.delete(key);
    this.kept.set(key, answer);
    const [oldest] = this.kept.keys();
    if (this.kept.size > KEPT_TILES && oldest) this.kept.delete(oldest);
  }
}

/** The height of the ground at a position, read at DEM zoom `z` (TERR-1, TERR-2). */
export function elevationAt(
  position: Position,
  z: number,
  heightsOf: (tile: DemTile) => Result<ArrayLike<number>>,
  tilePx = TILE_PX,
): Result<number> {
  const spot = spotAt(position, z, tilePx);
  return spot ? elevationOf(spot, heightsOf, tilePx) : BEYOND_THE_MAP;
}

/** The slope of the ground at a position (TERR-6). */
export function slopeAt(position: Position, heightsOf: (tile: DemTile) => Result<ArrayLike<number>>): Result<Slope> {
  const spots = slopeSpotsAt(position);
  if (!spots) return BEYOND_THE_MAP;
  const heights: number[] = [];
  let loading = false;
  for (const spot of spots) {
    const height = elevationOf(spot, heightsOf, TILE_PX);
    if (height.kind === 'unknown') return height;
    if (height.kind === 'known') heights.push(height.value);
    else loading = true;
  }
  return loading ? LOADING : { kind: 'known', value: slopeFrom(heights, position.lat) };
}

function elevationOf(spot: Spot, heightsOf: (tile: DemTile) => Result<ArrayLike<number>>, tilePx: number): Result<number> {
  const heights = new Map<DemTile, ArrayLike<number>>();
  let loading = false;
  for (const tile of spot.tiles) {
    const result = heightsOf(tile);
    if (result.kind === 'unknown') return result;
    if (result.kind === 'known') heights.set(tile, result.value);
    else loading = true;
  }
  if (loading) return LOADING;
  return { kind: 'known', value: heightAt(spot, (tile) => heights.get(tile) as ArrayLike<number>, tilePx) };
}
