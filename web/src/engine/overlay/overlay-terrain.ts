// The overlay's terrain (SHADE-3, DEBUG-5): heights from the elevation tile service, held in the
// overlay worker, with direct access to the held tiles for the sweep's fast path
// (core/overlay-sweep.ts, `TileArrays`). The same rules as the tile client of engine/tile-client.ts:
// a computation records every tile it reads with its source (`kept` when this terrain still holds
// it), forgets unavailable tiles when it begins (NET-10: a new computation asks again), and the
// cache shrinks to its size between computations.
//
// API:
//   new OverlayTerrain(provider, { maxTiles })
//   beginComputation(): TileRead[]   — the record of this computation's reads.
//   endComputation()
//   held(): number                   — tiles held now.
//   Terrain (tilesFor, load, heightAt, heightAtMerc, missingBetween) and TileArrays (tileArray).

import { parseTileKey, tileKey } from '../../core/geo';
import type { TileArrays } from '../../core/overlay-sweep';
import { TILE_SIZE, TileHeights, tilesFor, type Terrain } from '../../core/terrain';
import type { TileProvider } from '../tile-client';
import type { TileRead } from '../tile-service';

export class OverlayTerrain implements Terrain, TileArrays {
  readonly usesTiles = true;
  readonly tileSize = TILE_SIZE;
  private readonly tiles = new Map<number, Map<number, Float32Array | null>>();
  private readonly order = new Map<string, true>(); // least recently used first
  private readonly heights: TileHeights;
  private record: TileRead[] = [];
  private pinned = false;
  readonly maxTiles: number;
  /** Called when a load starts waiting for tiles, on each tile answered, and when it ends. */
  onLoad: ((event: 'start' | 'tile' | 'end') => void) | null = null;

  constructor(
    private readonly provider: TileProvider,
    opts: { maxTiles?: number } = {},
  ) {
    this.maxTiles = opts.maxTiles ?? 96;
    this.heights = new TileHeights({ tile: (z, x, y) => this.tileArray(z, x, y) }, TILE_SIZE);
  }

  tileArray(z: number, x: number, y: number): Float32Array | null | undefined {
    return this.tiles.get(z)?.get(x * 2 ** z + y);
  }

  held(): number {
    return this.order.size;
  }

  beginComputation(): TileRead[] {
    for (const [z, m] of this.tiles) {
      for (const [k, v] of m) {
        if (v !== null) continue;
        m.delete(k);
        const x = Math.floor(k / 2 ** z);
        this.order.delete(tileKey(z, x, k - x * 2 ** z));
      }
    }
    this.heights.reset();
    this.pinned = true;
    this.record = [];
    return this.record;
  }

  endComputation(): void {
    this.pinned = false;
    this.trim();
  }

  private trim(): void {
    if (this.pinned) return;
    while (this.order.size > this.maxTiles) {
      const oldest = this.order.keys().next().value as string;
      this.order.delete(oldest);
      const { z, x, y } = parseTileKey(oldest);
      this.tiles.get(z)?.delete(x * 2 ** z + y);
    }
    this.heights.reset();
  }

  private local(key: string): Float32Array | null | undefined {
    const { z, x, y } = parseTileKey(key);
    return this.tileArray(z, x, y);
  }

  private store(key: string, h: Float32Array | null): void {
    const { z, x, y } = parseTileKey(key);
    let m = this.tiles.get(z);
    if (!m) this.tiles.set(z, (m = new Map()));
    m.set(x * 2 ** z + y, h);
    this.order.delete(key);
    this.order.set(key, true);
  }

  tilesFor(zoom: number, lat: number, lon: number): string[] {
    return tilesFor(zoom, lat, lon, TILE_SIZE);
  }

  async load(keys: string[]): Promise<void> {
    const missing: string[] = [];
    for (const k of new Set(keys)) {
      const t = this.local(k);
      if (t === undefined) missing.push(k);
      else {
        this.order.delete(k);
        this.order.set(k, true);
        this.record.push({ key: k, source: t ? 'kept' : 'unavailable' });
      }
    }
    if (missing.length) {
      // One request per tile, so that each answer shows progress (a load that only waits for a
      // slow server is not counted as computing, SEAMS.md 3).
      this.onLoad?.('start');
      try {
        await Promise.all(
          missing.map(async (k) => {
            const [a] = await this.provider.request([k]);
            this.store(a.key, a.heights);
            this.record.push(...a.reads);
            this.onLoad?.('tile');
          }),
        );
      } finally {
        this.onLoad?.('end');
      }
      this.heights.reset();
    }
    this.trim();
  }

  heightAt(zoom: number, lat: number, lon: number): number | null {
    return this.heights.heightAt(zoom, lat, lon);
  }

  heightAtMerc(zoom: number, mx: number, my: number, wanted: Set<string> | null): number {
    return this.heights.heightAtMerc(zoom, mx, my, wanted);
  }

  missingBetween(zoom: number, mx0: number, my0: number, mx1: number, my1: number): boolean {
    return this.heights.missingBetween(zoom, mx0, my0, mx1, my1);
  }
}
