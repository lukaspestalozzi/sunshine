/**
 * Where the tiles of one computation came from, for the debug box's tile lines (DEBUG-5, WEB-20):
 *
 * - `memory`: a file or 404 held in this page before the computation began, or a tile decoded
 *   earlier that the worker still kept;
 * - `network`: a file that a request brought while the computation ran, also when another
 *   computation asked for it first; the page cannot tell whether the browser's cache answered it
 *   (WEB-20);
 * - `unavailable`: a 404, a failed request, or a tile not requested again for this need (NET-10).
 *
 * Each tile counts once, by its first answer.
 */
import type { DemTileResult } from '../core/ports/dem-tile-source';
import type { TileCounts } from '../core/text/debug';

export type TileOrigin = 'network' | 'memory' | 'unavailable';

export interface TileLedger {
  /** Starts the record of a need; `since` is the DEM byte source's mark when it starts. */
  open(need: string, since: number): void;
  /** One answer of the DEM byte source for a need (`DemAnswerObserver`). */
  note(need: string, key: string, answer: DemTileResult, heldMark: number | null): void;
  /** Ends the record of a need, with the tiles the worker read from its own cache. */
  close(need: string, cachedKeys?: readonly string[]): TileCounts | undefined;
}

export function createTileLedger(): TileLedger {
  const needs = new Map<string, { since: number; origins: Map<string, TileOrigin> }>();
  return {
    open(need, since) {
      needs.set(need, { since, origins: new Map() });
    },
    note(need, key, answer, heldMark) {
      const record = needs.get(need);
      if (record === undefined || record.origins.has(key)) return;
      const origin: TileOrigin =
        answer.status !== 200 ? 'unavailable' : heldMark !== null && heldMark <= record.since ? 'memory' : 'network';
      record.origins.set(key, origin);
    },
    close(need, cachedKeys = []) {
      const record = needs.get(need);
      if (record === undefined) return undefined;
      needs.delete(need);
      const origins = new Map(record.origins);
      for (const key of cachedKeys) if (!origins.has(key)) origins.set(key, 'memory');
      const counts = { total: origins.size, network: 0, memory: 0, unavailable: 0 };
      for (const origin of origins.values()) counts[origin]++;
      return counts;
    },
  };
}
