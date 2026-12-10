/**
 * The source of ground heights that the horizon and overlay tracers sample (DOM-8, HOR-4, SHADE-3).
 *
 * The app implements it with DEM tiles (core/elevation/dem-field.ts): `load` brings in the tiles a
 * computation plans to read, and the samplers then answer synchronously from them. The case runner
 * may replace it with B.6's synthetic terrain (TEST-4, README 2.5), which needs no tiles: the
 * tracers are the same code either way.
 */

/** Ground heights at one DEM zoom. */
export interface HeightSampler {
  /**
   * The height at global pixel coordinates (gx, gy) of DOM-8 at this zoom (pixel centres at
   * integers; gx not wrapped). NaN when the height is missing: a pixel the bilinear interpolation
   * needs lies in an unavailable tile (HOR-6), or the position has no height.
   */
  at(gx: number, gy: number): number;
}

export interface HeightField {
  /** The width S of a tile in pixels (DOM-8); the global pixel grid has S · 2^zoom columns. */
  readonly tileSize: number;
  /** Whether `load` must bring in tiles before sampling; false for an analytic field. */
  readonly tiled: boolean;
  /**
   * Makes the tiles of this zoom available to the sampler: `tiles` holds tile indices
   * `y · 2^zoom + x` (x wrapped). Resolves when each is held or known to be unavailable.
   */
  load(zoom: number, tiles: Iterable<number>, signal?: AbortSignal): Promise<void>;
  /** Whether `load` has brought in the tile with this index (held or unavailable); always true when not tiled. */
  has(zoom: number, index: number): boolean;
  sampler(zoom: number): HeightSampler;
}
