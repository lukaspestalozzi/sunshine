package sunshine.harness.world

import sunshine.harness.geo.TileKeyH

/**
 * The world's terrain (STEPS.md 4.3), which reaches the app only as elevation tiles (QA-6). Package
 * 02 holds the default of 4.1 only: a plain at 500 m everywhere within the latitude limit, served
 * as one uniform lossless WebP tile of 512 × 512 px, encoded once. Package 06 adds the synthetic
 * terrains of steps 20 to 24 and the pinned tile sets of `spec/testdata/`.
 */
open class Terrain {
    /** The plain's height (4.1). */
    open val plainM: Double = DEFAULT_PLAIN_M

    private val plainTile: ByteArray by lazy { WebpWriter.uniform(TILE_PX, TILE_PX, Terrarium.argb(plainM)) }

    /** The answer of the elevation server for [key]: the tile's bytes, or null for "not published" (404). */
    open fun tile(key: TileKeyH): ByteArray? = plainTile

    companion object {
        /** The default plain of STEPS.md 4.1, in metres. */
        const val DEFAULT_PLAIN_M = 500.0

        /** An elevation tile's side in px (SRC-1). */
        const val TILE_PX = 512
    }
}
