package sunshine.core

// Terrarium tiles (TERR-1, design D4.2). Package 01 writes the decoder's interface, which the
// platform implements, and the tile key, which the test hook reports; package 04 adds the other
// signatures of D4.2 and package 15 their bodies.

/** The height in m of a Terrarium pixel (TERR-1): (R · 256 + G + B / 256) − 32768, from its ARGB value. */
fun terrariumHeight(argb: Int): Double = TODO("package 15")

/** A tile's zoom, column and row in the Web Mercator tile grid. */
data class TileKey(val z: Int, val x: Int, val y: Int)

/**
 * Decodes an elevation tile's bytes into its pixels, as the platform's decoder does
 * (`PlatformDecoder`): 512 × 512 ARGB values, row by row, unpremultiplied and without colour
 * conversion or resampling (TERR-1); null when the bytes do not decode to a 512 × 512 px image.
 */
fun interface TileDecoder {
    fun decode(bytes: ByteArray): IntArray?
}

/**
 * The heights of one elevation tile, decoded (TERR-1): 512 × 512 values, row by row. The encoding
 * is package 15's choice; it is exact to 1/256 m where TERR-1 needs it.
 */
class DemTile(val key: TileKey, val heights: ShortArray)

/** What a request for an elevation tile gave (TERR-2). */
sealed interface TileAnswer {
    /** The tile's heights. */
    class Data(val tile: DemTile) : TileAnswer

    /** The server answered 404: at zoom 12 or coarser open sea, 0 m; finer, fall back to a coarser zoom. */
    object NotPublished : TileAnswer

    /** No answer that can be used: a failure, or bytes that fail the checks of TERR-1. */
    object Unavailable : TileAnswer
}

/** The answer of a tile's bytes, with the size and range checks of TERR-1. */
fun decodeDem(key: TileKey, bytes: ByteArray, decoder: TileDecoder): TileAnswer = TODO("package 15")
