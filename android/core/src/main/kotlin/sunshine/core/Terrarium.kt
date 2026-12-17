package sunshine.core

// Terrarium tiles (TERR-1, design D4.2). Package 01 wrote the decoder's interface, which the
// platform implements, and the tile key, which the test hook reports; package 04 the other
// signatures of D4.2; package 15 their bodies and the tile's encoding.

/** The side of an elevation tile in pixels (TERR-1). */
const val DEM_TILE_PX = 512

/** The lowest height that a tile may hold, in m (TERR-1). */
const val DEM_MIN_HEIGHT_M = -1000.0

/** The highest height that a tile may hold, in m (TERR-1). */
const val DEM_MAX_HEIGHT_M = 15383.5

/** The height in m of a Terrarium pixel (TERR-1): (R · 256 + G + B / 256) − 32768, from its ARGB value; alpha plays no part. */
fun terrariumHeight(argb: Int): Double = terrariumRaw(argb) / 256.0 - 32768.0

/** A pixel's 24 bits of R, G and B as one number: 256 times its height above −32768 m (TERR-1). */
private fun terrariumRaw(argb: Int): Int = argb and 0xFFFFFF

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
 * The heights of one elevation tile, decoded (TERR-1): [size] × [size] values, row by row from the
 * top, each row from the left.
 *
 * The encoding (package 15's choice, design D4.2): each height is kept exactly as the tile gives
 * it, 1/256 m steps, in the 24 bits of the pixel's R, G and B: R · 256 + G in a `Short` and B in
 * a `Byte`. So a 512 px tile costs 768 KiB (a `Float` per height would cost 1 MiB, and the 512 KiB
 * of 0.25 m steps would move a horizon seen from the ground: 0.125 m at 5 m is 1.4°), and no height
 * differs from TERR-1's by any amount.
 */
class DemTile private constructor(val key: TileKey, val size: Int, private val high: ShortArray, private val low: ByteArray) {
    /** The height in m at [column] and [row], counted from 0 at the tile's top left. */
    fun height(column: Int, row: Int): Double = heightAt(row * size + column)

    /** The height in m of pixel [index] (row · size + column). */
    fun heightAt(index: Int): Double = ((high[index].toInt() and 0xFFFF) + (low[index].toInt() and 0xFF) * (1.0 / 256.0)) - 32768.0

    /** The bytes that the heights take in memory. */
    val bytes: Int get() = high.size * 2 + low.size

    /**
     * The highest of the tile's heights, in m: no height that TERR-1's interpolation reads from
     * this tile's pixels lies above it. Found once, at the first call (the overlay's upwind cut).
     */
    val highest: Double by lazy {
        var top = Int.MIN_VALUE
        for (i in high.indices) {
            val raw = ((high[i].toInt() and 0xFFFF) shl 8) or (low[i].toInt() and 0xFF)
            if (raw > top) top = raw
        }
        if (top == Int.MIN_VALUE) Double.NEGATIVE_INFINITY else top / 256.0 - 32768.0
    }

    companion object {
        /**
         * The tile of decoded [pixels] (ARGB, row by row), or null where TERR-1 makes it unavailable:
         * not [size] × [size] px, or a height below −1000 m or above 15383.5 m.
         */
        fun ofPixels(key: TileKey, pixels: IntArray, size: Int = DEM_TILE_PX): DemTile? {
            if (size <= 0 || pixels.size != size * size) return null
            val high = ShortArray(pixels.size)
            val low = ByteArray(pixels.size)
            for (i in pixels.indices) {
                val raw = terrariumRaw(pixels[i])
                if (raw < RAW_MIN || raw > RAW_MAX) return null
                high[i] = (raw ushr 8).toShort()
                low[i] = raw.toByte()
            }
            return DemTile(key, size, high, low)
        }

        /**
         * A tile of given heights (m, row by row), as a tile would hold them: each must be a height
         * that a Terrarium pixel can hold (a multiple of 1/256 m within TERR-1's range).
         */
        fun ofHeights(key: TileKey, heightsM: DoubleArray, size: Int): DemTile {
            require(size > 0 && heightsM.size == size * size) { "a tile of $size px holds ${size * size} heights, not ${heightsM.size}" }
            val pixels = IntArray(heightsM.size) { i ->
                val scaled = (heightsM[i] + 32768.0) * 256.0
                require(scaled == Math.rint(scaled) && scaled >= RAW_MIN && scaled <= RAW_MAX) {
                    "${heightsM[i]} m is no height that a Terrarium pixel holds (TERR-1)"
                }
                OPAQUE or scaled.toInt()
            }
            return ofPixels(key, pixels, size)!!
        }

        private const val OPAQUE = 0xFF000000.toInt()

        /** −1000 m and 15383.5 m as 24-bit Terrarium values (TERR-1). */
        private const val RAW_MIN = (32768 - 1000) * 256
        private const val RAW_MAX = (32768 + 15383) * 256 + 128
    }
}

/** What a request for an elevation tile gave (TERR-2). */
sealed interface TileAnswer {
    /** The tile's heights. */
    class Data(val tile: DemTile) : TileAnswer

    /** The server answered 404: at zoom 12 or coarser open sea, 0 m; finer, fall back to a coarser zoom. */
    object NotPublished : TileAnswer

    /** No answer that can be used: a failure, or bytes that fail the checks of TERR-1. */
    object Unavailable : TileAnswer
}

/**
 * The answer of a tile's bytes, with the size and range checks of TERR-1: [TileAnswer.Data], or
 * [TileAnswer.Unavailable] for bytes that do not decode, an image that is not 512 × 512 px, or a
 * height below −1000 m or above 15383.5 m.
 */
fun decodeDem(key: TileKey, bytes: ByteArray, decoder: TileDecoder): TileAnswer {
    val pixels = try {
        decoder.decode(bytes)
    } catch (e: RuntimeException) {
        null
    } ?: return TileAnswer.Unavailable
    val tile = DemTile.ofPixels(key, pixels, DEM_TILE_PX) ?: return TileAnswer.Unavailable
    return TileAnswer.Data(tile)
}
