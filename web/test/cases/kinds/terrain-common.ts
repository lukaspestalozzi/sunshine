/**
 * Helpers shared by the adapters of the terrain kinds (elevation, horizon, height bound, sunshine at
 * a point, sun periods, overlay): the app's elevation service built afresh for a case (README 2.4)
 * and the per-element shape of `points` (README 2.2).
 */
import { ElevationService, decodingSource, type TileRead } from '../../../src/core/elevation/elevation';
import { createEngine, type Engine } from '../../../src/engine/engine';
import type { CaseContext } from '../engine/adapter';
import type { Terrain } from '../engine/kinds';
import { b6Field } from '../../support/b6-terrain';
import { nodeWebpDecoder } from '../../support/webp-node';

/**
 * Decoded tiles a case keeps: more than the app's 64, so that an agreement check over every cell
 * of an overlay does not decode a tile twice; the case still starts empty (TEST-4).
 */
const CASE_CACHE_TILES = 512;

/** What a case's elevation service read: every read (cache hits included) and the 404 answers. */
export interface CaseReads {
  readonly reads: TileRead[];
  readonly notPublished: Set<string>;
}

/** The app's elevation service over the case's pinned tiles, with every read recorded. */
export async function caseElevation(ctx: CaseContext): Promise<{ service: ElevationService } & CaseReads> {
  const reads: TileRead[] = [];
  const notPublished = new Set<string>();
  const source: typeof ctx.tiles.source = async (tile, signal) => {
    const answer = await ctx.tiles.source(tile, signal);
    if (answer.status === 404) notPublished.add(`${tile.z}/${tile.x}/${tile.y}`);
    return answer;
  };
  const service = new ElevationService({
    source: decodingSource(source, await nodeWebpDecoder()),
    capacity: CASE_CACHE_TILES,
    onRead: (r) => reads.push(r),
  });
  return { service, reads, notPublished };
}

/** The positions of a case: `points`, or its one `lat`, `lon`. */
export function positionsOf(input: {
  readonly lat?: number;
  readonly lon?: number;
  readonly points?: readonly (readonly [number, number])[];
}): { readonly positions: readonly (readonly [number, number])[]; readonly many: boolean } {
  if (input.points !== undefined) return { positions: input.points, many: true };
  if (input.lat === undefined || input.lon === undefined) throw new Error('the case has no position');
  return { positions: [[input.lat, input.lon]], many: false };
}

/** One value per position with `points`, else the single value (README 2.2). */
export function shaped<T>(values: readonly T[], many: boolean): T | readonly T[] {
  return many ? values : (values[0] as T);
}

/** "#RRGGBB" → [R, G, B]. */
export function rgbOf(text: string): [number, number, number] {
  return [1, 3, 5].map((i) => parseInt(text.slice(i, i + 2), 16)) as [number, number, number];
}

/**
 * The engine of a case: on B.6's synthetic terrain anchored at the case's position (README 2.5),
 * reading no tile, or on the case's pinned tiles.
 */
export async function caseEngine(
  ctx: CaseContext,
  anchor: { readonly lat: number; readonly lon: number },
  terrain: Terrain | undefined,
): Promise<{ engine: Engine } & CaseReads> {
  if (terrain !== undefined) {
    return {
      engine: createEngine({ heights: () => b6Field(anchor.lat, anchor.lon, terrain) }),
      reads: [],
      notPublished: new Set(),
    };
  }
  const { service, reads, notPublished } = await caseElevation(ctx);
  return { engine: createEngine({ elevation: service }), reads, notPublished };
}
