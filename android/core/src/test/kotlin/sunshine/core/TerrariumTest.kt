package sunshine.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

/** TERR-1: the Terrarium decoding, the tile's checks and its exact encoding. */
class TerrariumTest {
    private val key = TileKey(12, 2137, 1445)

    private fun argb(rgb: Int, alpha: Int = 0xFF) = (alpha shl 24) or rgb

    /** The 24-bit Terrarium value of a height in 1/256 m steps, opaque. */
    private fun pixelOf(heightM: Double) = argb(((heightM + 32768.0) * 256.0).toInt())

    @Test
    fun theHeightIsRTimes256PlusGPlusBOver256Minus32768() {
        assertEquals(0.0, terrariumHeight(argb(0x800000)), 0.0)
        assertEquals(568.0, terrariumHeight(argb(0x823800)), 0.0)
        assertEquals(-0.5, terrariumHeight(argb(0x7FFF80)), 0.0)
        assertEquals(-32768.0, terrariumHeight(argb(0x000000)), 0.0)
        assertEquals(32767.0 + 255.0 / 256.0, terrariumHeight(argb(0xFFFFFF)), 0.0)
        // Alpha plays no part (the tiles have none; TERR-1 reads R, G and B).
        assertEquals(568.0, terrariumHeight(argb(0x823800, alpha = 0)), 0.0)
    }

    @Test
    fun aTileKeepsEveryHeightExactly() {
        // Every 1/256 m step in a stretch of each part of the range, and the ends of the range.
        val heights = ArrayList<Double>()
        for (base in listOf(-1000.0, -0.5, 0.0, 567.0, 4807.25, 15382.5)) {
            for (i in 0 until 256) heights += base + i / 256.0
        }
        // Up to the top of the range, 15383.5 m.
        for (i in 0..128) heights += 15383.0 + i / 256.0
        val size = 64
        val pixels = IntArray(size * size) { pixelOf(heights[it % heights.size]) }
        val tile = DemTile.ofPixels(key, pixels, size)!!
        for (i in pixels.indices) {
            assertEquals("pixel $i", terrariumHeight(pixels[i]), tile.heightAt(i), 0.0)
        }
        assertEquals(terrariumHeight(pixels[size + 3]), tile.height(3, 1), 0.0)
    }

    @Test
    fun aFullTileCosts768KiB() {
        val tile = DemTile.ofPixels(key, IntArray(512 * 512) { argb(0x800000) })!!
        assertEquals(768 * 1024, tile.bytes)
        assertEquals(512, tile.size)
    }

    @Test
    fun heightsFromMinus1000To15383AndAHalfAreAvailable() {
        val decoder = { px: IntArray -> TileDecoder { px } }
        for (h in listOf(-1000.0, 15383.5, 0.0, 4810.0)) {
            val answer = decodeDem(key, ByteArray(1), decoder(IntArray(512 * 512) { pixelOf(h) }))
            assertTrue("$h m", answer is TileAnswer.Data)
            assertEquals(h, (answer as TileAnswer.Data).tile.height(511, 511), 0.0)
        }
    }

    @Test
    fun aHeightOutsideTheRangeMakesTheTileUnavailable() {
        for (h in listOf(-1000.0 - 1.0 / 256.0, -1001.0, 15383.5 + 1.0 / 256.0, 15384.0, -32768.0)) {
            val pixels = IntArray(512 * 512) { pixelOf(100.0) }
            pixels[123_456] = pixelOf(h)
            assertSame("$h m", TileAnswer.Unavailable, decodeDem(key, ByteArray(1), TileDecoder { pixels }))
        }
    }

    @Test
    fun aTileThatDoesNotDecodeOrIsNot512PxIsUnavailable() {
        assertSame(TileAnswer.Unavailable, decodeDem(key, ByteArray(3), TileDecoder { null }))
        assertSame(TileAnswer.Unavailable, decodeDem(key, ByteArray(3), TileDecoder { IntArray(256 * 256) { pixelOf(0.0) } }))
        assertSame(TileAnswer.Unavailable, decodeDem(key, ByteArray(3), TileDecoder { IntArray(512 * 512 + 1) { pixelOf(0.0) } }))
        assertSame(TileAnswer.Unavailable, decodeDem(key, ByteArray(3), TileDecoder { throw IllegalArgumentException("broken") }))
    }

    @Test
    fun theDecoderGetsTheBytesUnchanged() {
        val bytes = byteArrayOf(1, 2, 3)
        var given: ByteArray? = null
        val answer = decodeDem(
            key,
            bytes,
            TileDecoder {
                given = it
                IntArray(512 * 512) { pixelOf(1.0) }
            }
        )
        assertSame(bytes, given)
        assertEquals(key, (answer as TileAnswer.Data).tile.key)
    }

    @Test
    fun givenHeightsMustBeTerrariumValues() {
        val tile = DemTile.ofHeights(TileKey(0, 0, 0), doubleArrayOf(0.0, 10.0, 20.0, 30.0), 2)
        assertEquals(20.0, tile.height(0, 1), 0.0)
        assertNotNull(DemTile.ofHeights(TileKey(0, 0, 0), doubleArrayOf(0.5, 1.0 / 256.0, -1000.0, 15383.5), 2))
        assertThrows(IllegalArgumentException::class.java) { DemTile.ofHeights(TileKey(0, 0, 0), doubleArrayOf(0.1, 0.0, 0.0, 0.0), 2) }
        assertThrows(IllegalArgumentException::class.java) { DemTile.ofHeights(TileKey(0, 0, 0), doubleArrayOf(-1001.0, 0.0, 0.0, 0.0), 2) }
        assertNull(DemTile.ofPixels(TileKey(0, 0, 0), IntArray(3), 2))
    }
}
