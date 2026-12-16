package sunshine.harness.world

import java.io.ByteArrayOutputStream
import kotlin.math.floor

/**
 * The harness's own lossless WebP writer (design D5.4): the elevation tiles that the simulated
 * server sends are drawn by the harness and encoded here, never by the app's code. Package 02
 * writes uniform tiles only: a VP8L bitstream (RFC 9649) without transforms, without a colour
 * cache and without meta prefix codes, whose five prefix codes each hold one symbol, so that
 * every pixel takes no bits. Package 06 adds tiles of many heights.
 *
 * A unit test decodes the tiles with the app's decoder and finds the heights exactly.
 */
object WebpWriter {
    /** A tile of [width] × [height] px in one colour [argb] (`0xAARRGGBB`). */
    fun uniform(width: Int, height: Int, argb: Int): ByteArray {
        require(width in 1..16384 && height in 1..16384) { "VP8L holds 1 to 16384 px a side" }
        val bits = BitWriter()
        bits.write(0x2F, 8) // the VP8L signature
        bits.write(width - 1, 14)
        bits.write(height - 1, 14)
        bits.write(if (argb ushr 24 != 0xFF) 1 else 0, 1) // alpha_is_used: a hint only
        bits.write(0, 3) // version 0
        bits.write(0, 1) // no transform
        bits.write(0, 1) // no colour cache
        bits.write(0, 1) // no meta prefix codes
        // The five prefix codes, in the order green, red, blue, alpha, distance: one symbol each.
        oneSymbol(bits, argb shr 8 and 0xFF)
        oneSymbol(bits, argb shr 16 and 0xFF)
        oneSymbol(bits, argb and 0xFF)
        oneSymbol(bits, argb ushr 24)
        oneSymbol(bits, 0)
        // Every pixel is the literal of those codes, of zero bits each.
        val data = bits.bytes()
        val out = ByteArrayOutputStream()
        out.write("RIFF".toByteArray(Charsets.US_ASCII))
        val padded = data.size + (data.size and 1)
        out.write(le32(4 + 8 + padded))
        out.write("WEBP".toByteArray(Charsets.US_ASCII))
        out.write("VP8L".toByteArray(Charsets.US_ASCII))
        out.write(le32(data.size))
        out.write(data)
        if (data.size and 1 == 1) out.write(0)
        return out.toByteArray()
    }

    /** A simple prefix code of one symbol (RFC 9649 3.7.2.1.1). */
    private fun oneSymbol(bits: BitWriter, symbol: Int) {
        bits.write(1, 1) // simple code
        bits.write(0, 1) // one symbol
        if (symbol < 2) {
            bits.write(0, 1) // the symbol in 1 bit
            bits.write(symbol, 1)
        } else {
            bits.write(1, 1) // the symbol in 8 bits
            bits.write(symbol, 8)
        }
    }

    private fun le32(v: Int) = byteArrayOf(v.toByte(), (v ushr 8).toByte(), (v ushr 16).toByte(), (v ushr 24).toByte())

    /** Bits, least significant first, as VP8L reads them. */
    private class BitWriter {
        private val out = ByteArrayOutputStream()
        private var current = 0
        private var used = 0

        fun write(value: Int, count: Int) {
            for (i in 0 until count) {
                current = current or ((value ushr i and 1) shl used)
                used++
                if (used == 8) {
                    out.write(current)
                    current = 0
                    used = 0
                }
            }
        }

        fun bytes(): ByteArray {
            if (used > 0) {
                out.write(current)
                current = 0
                used = 0
            }
            return out.toByteArray()
        }
    }
}

/**
 * Terrarium encoding (TERR-1), the harness's own: a height h in metres is the colour with
 * R × 256 + G + B / 256 − 32768 = h, B in steps of 1/256 m.
 */
object Terrarium {
    /** The opaque colour (`0xFFRRGGBB`) of [heightM], rounded down to 1/256 m. */
    fun argb(heightM: Double): Int {
        val v = heightM + 32768.0
        require(v >= 0 && v < 65536) { "Terrarium holds −32768 m to 32767 m, found $heightM m" }
        val whole = floor(v).toInt()
        val r = whole / 256
        val g = whole % 256
        val b = floor((v - whole) * 256).toInt()
        return (0xFF shl 24) or (r shl 16) or (g shl 8) or b
    }

    /** The height of a colour (`0x..RRGGBB`). */
    fun height(argb: Int): Double = (argb shr 16 and 0xFF) * 256.0 + (argb shr 8 and 0xFF) + (argb and 0xFF) / 256.0 - 32768.0
}
