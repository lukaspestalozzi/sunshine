package sunshine.core

// Terrarium tiles (TERR-1, design D4.2). Package 01 writes the decoder's interface, which the
// platform implements, and the tile key, which the test hook reports; package 04 adds the other
// signatures of D4.2 and package 15 their bodies.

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
