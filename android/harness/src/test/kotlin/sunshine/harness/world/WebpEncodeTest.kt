package sunshine.harness.world

import kotlin.math.sin
import kotlin.random.Random
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.GraphicsMode
import sunshine.app.platform.PlatformDecoder

/**
 * The harness's own VP8L writer (design D5.4) is exact: every image it encodes decodes with the
 * app's own decoder (`PlatformDecoder`) to exactly the pixels given, compared pixel by pixel, for
 * any 512 × 512 px ARGB tile and for small and odd sizes; uniform tiles are encoded once per colour.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class WebpEncodeTest {
    private fun assertExact(width: Int, height: Int, argb: IntArray, what: String) {
        val bytes = WebpWriter.encode(width, height, argb)
        val image = PlatformDecoder().decodeImage(bytes)
        assertNotNull("$what: does not decode", image)
        assertEquals("$what: width", width, image!!.width)
        assertEquals("$what: height", height, image.height)
        for (i in argb.indices) {
            if (argb[i] != image.pixels[i]) {
                fail(
                    "$what: pixel ${i % width}, ${i / width} is ${Integer.toHexString(image.pixels[i])}, " +
                        "expected ${Integer.toHexString(argb[i])}"
                )
            }
        }
    }

    private fun opaque(random: Random) = random.nextInt() or (0xFF shl 24)

    @Test
    fun aRandomOpaqueTileDecodesExactly() {
        val random = Random(6)
        assertExact(512, 512, IntArray(512 * 512) { opaque(random) }, "random opaque")
    }

    @Test
    fun aRandomTileWithEveryAlphaDecodesExactly() {
        // Alpha is kept as given, never premultiplied: every alpha with colours that fit it and colours that do not.
        val random = Random(7)
        assertExact(64, 64, IntArray(64 * 64) { random.nextInt() }, "random with alpha")
        assertExact(16, 16, IntArray(256) { (it shl 24) or (random.nextInt() and 0xFFFFFF) }, "every alpha")
    }

    @Test
    fun aTerrainLikeTileDecodesExactly() {
        // Smooth heights at 1/256 m, with plateaus, as the synthetic terrain draws them.
        val argb = IntArray(512 * 512) { i ->
            val x = i % 512
            val y = i / 512
            val h = if (x in 100..300 && y in 50..400) 1500.0 else 600.0 + 400.0 * sin(x / 40.0) * sin(y / 70.0)
            Terrarium.argb(h)
        }
        assertExact(512, 512, argb, "terrain")
    }

    @Test
    fun runsToTheLeftAndRowsAsAboveDecodeExactly() {
        val random = Random(8)
        val row = IntArray(512) { opaque(random) }
        // Every row as the one above, then long runs longer than one reference (4096 px), then noise.
        val argb = IntArray(512 * 512) { i ->
            val y = i / 512
            when {
                y < 100 -> row[i % 512]
                y < 300 -> 0xFF102030.toInt()
                y < 310 -> if (i % 3 == 0) 0xFF102030.toInt() else opaque(random)
                else -> if ((i / 7) % 2 == 0) 0xFF405060.toInt() else row[i % 512]
            }
        }
        assertExact(512, 512, argb, "runs")
    }

    @Test
    fun smallAndOddSizesDecodeExactly() {
        val random = Random(9)
        for ((w, h) in listOf(1 to 1, 1 to 7, 7 to 1, 2 to 2, 3 to 5, 5 to 3, 513 to 2, 2 to 513, 31 to 17)) {
            assertExact(w, h, IntArray(w * h) { opaque(random) }, "random $w × $h")
            assertExact(w, h, IntArray(w * h) { if (it % 4 == 0) 0xFF000000.toInt() else 0xFFFFFFFF.toInt() }, "two colours $w × $h")
        }
        assertExact(1, 1, intArrayOf(0x12345678), "one pixel with alpha")
    }

    @Test
    fun skewedColoursNeedCodesOfAtMost15Bits() {
        // Fibonacci counts give an unlimited Huffman code of more than 20 bits; the writer's codes stay within 15.
        val fib = ArrayList<Int>()
        var a = 1
        var b = 1
        while (fib.sumOf { it } + a <= 512 * 512) {
            fib.add(a)
            val c = a + b
            a = b
            b = c
        }
        assertTrue("${fib.size} symbols", fib.size >= 24)
        val counts = IntArray(280).also { for (s in fib.indices) it[s] = fib[s] }
        val lengths = WebpWriter.PrefixCode.huffmanLengths(counts, 15)
        assertTrue("max ${lengths.max()}", lengths.max() <= 15)
        // A complete prefix code: the Kraft sum of the used symbols is 1.
        val kraft = lengths.filter { it > 0 }.sumOf { 1.0 / (1 shl it) }
        assertEquals(1.0, kraft, 1e-12)
        for (s in fib.indices) assertTrue("symbol $s has no code", lengths[s] > 0)

        // The same skew in a tile, its pixels shuffled so that most are literals.
        val random = Random(10)
        val values = ArrayList<Int>()
        for ((s, n) in fib.withIndex()) repeat(n) { values.add(0xFF000000.toInt() or (s shl 8) or (s * 7 and 0xFF)) }
        while (values.size < 512 * 512) values.add(0xFF00FF00.toInt())
        values.shuffle(java.util.Random(11))
        assertExact(512, 512, values.toIntArray(), "skewed")
        assertExact(64, 64, IntArray(64 * 64) { if (random.nextInt(1000) == 0) opaque(random) else 0xFF000000.toInt() }, "sparse")
    }

    @Test
    fun theCanonicalCodesArePrefixFree() {
        val lengths = intArrayOf(3, 3, 3, 3, 3, 2, 4, 4, 0, 0)
        val codes = WebpWriter.PrefixCode.canonical(lengths)
        val used = lengths.indices.filter { lengths[it] > 0 }
        for (i in used) {
            for (j in used) {
                if (i == j || lengths[i] > lengths[j]) continue
                // Bit-reversed codes: a prefix of the first bits is a match of the low bits.
                val mask = (1 shl lengths[i]) - 1
                assertTrue("code of $i is a prefix of $j's", (codes[j] and mask) != codes[i])
            }
        }
    }

    @Test
    fun theLengthAndDistancePrefixCodingRoundTrips() {
        for (v in 1..4096) {
            val symbol = WebpWriter.Prefix.symbol(v)
            val count = WebpWriter.Prefix.extraBits(v)
            assertTrue("symbol $symbol of $v", symbol in 0 until 24)
            val extra = (v - 1) and ((1 shl count) - 1)
            assertEquals("value $v", v, WebpWriter.Prefix.value(symbol, if (count == 0) 0 else extra))
        }
        assertEquals(0, WebpWriter.Prefix.symbol(1))
        assertEquals(3, WebpWriter.Prefix.symbol(4))
        assertEquals(4, WebpWriter.Prefix.symbol(5))
        assertEquals(23, WebpWriter.Prefix.symbol(4096))
    }

    @Test
    fun aUniformTileIsEncodedOncePerColourAndDecodesExactly() {
        val argb = Terrarium.argb(1234.5)
        val first = WebpWriter.uniformTile(argb)
        assertSame(first, WebpWriter.uniformTile(argb))
        val image = PlatformDecoder().decodeImage(first)!!
        assertEquals(512, image.width)
        assertEquals(512, image.height)
        for (p in image.pixels) assertEquals(argb, p)
        // An image of one colour through encode is as exact.
        val bytes = WebpWriter.encode(512, 512, IntArray(512 * 512) { argb })
        assertArrayEquals(IntArray(512 * 512) { argb }, PlatformDecoder().decodeImage(bytes)!!.pixels)
    }

    @Test
    fun theWriterRefusesWhatVp8lCannotHold() {
        for ((w, h, n) in listOf(Triple(0, 1, 0), Triple(1, 0, 0), Triple(16385, 1, 16385), Triple(2, 2, 3))) {
            try {
                WebpWriter.encode(w, h, IntArray(n))
                fail("$w × $h with $n pixels was encoded")
            } catch (e: IllegalArgumentException) {
                assertNotNull(e.message)
            }
        }
    }

    @Test
    fun terrariumRoundsToTheNearest256thOfAMetreAndKnowsItsRange() {
        assertEquals(500.0, Terrarium.height(Terrarium.argb(500.001)), 0.0)
        assertEquals(500.00390625, Terrarium.height(Terrarium.argb(500.0029)), 0.0)
        assertEquals(-0.5, Terrarium.height(Terrarium.argb(-0.5)), 0.0)
        assertTrue(Terrarium.holds(Terrarium.MIN_M))
        assertTrue(Terrarium.holds(Terrarium.MAX_M))
        assertTrue(!Terrarium.holds(Terrarium.MAX_M + 0.01))
        assertTrue(!Terrarium.holds(Terrarium.MIN_M - 0.01))
        assertTrue(!Terrarium.holds(Double.NaN))
        assertEquals(0xFF000000.toInt(), Terrarium.argb(Terrarium.MIN_M))
        assertEquals(0xFFFFFFFF.toInt(), Terrarium.argb(Terrarium.MAX_M))
    }
}
