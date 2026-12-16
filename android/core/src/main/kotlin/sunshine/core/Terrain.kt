package sunshine.core

// Ground heights (TERR-1 to TERR-3; design D4.2). Signatures by package 04; package 15 writes the
// bodies.

/** Where ground heights come from. A case's synthetic terrain implements it (QA-4). */
interface Terrain {
    /** Blocks until every tile that the keys need is decided: in memory, not published or unavailable. */
    fun prepare(keys: Collection<TileKey>, cancel: Cancel)

    /** The ground height at a position from the tiles of a zoom (TERR-2), in m; NaN: unknown. */
    fun height(p: LatLon, demZoom: Int): Double

    /** The ground height at global DEM pixels of a zoom (TERR-1), in m; NaN: unknown. */
    fun heightAtPixel(x: Double, y: Double, demZoom: Int): Double

    /** Every tile that this terrain has read since it was made. */
    fun tilesRead(): Set<TileKey>
}

/** Loads elevation tiles: blocks until each key has its answer (the app's `ElevationStore`, a case's tiles). */
fun interface TileLoader {
    fun load(keys: Collection<TileKey>, cancel: Cancel): Map<TileKey, TileAnswer>
}

/** Terrain over the tiles of a loader: bilinear, across tile borders and 180°, with TERR-2's fallbacks. */
class TileTerrain(loader: TileLoader) : Terrain {
    override fun prepare(keys: Collection<TileKey>, cancel: Cancel): Unit = TODO("package 15")

    override fun height(p: LatLon, demZoom: Int): Double = TODO("package 15")

    override fun heightAtPixel(x: Double, y: Double, demZoom: Int): Double = TODO("package 15")

    override fun tilesRead(): Set<TileKey> = TODO("package 15")
}

/** The altitude of a position (TERR-3, INFO-1): zoom 12, at most 4 tiles; NaN: unknown. */
fun altitude(terrain: Terrain, p: LatLon, cancel: Cancel): Double = TODO("package 15")
