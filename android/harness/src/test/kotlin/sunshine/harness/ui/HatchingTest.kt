package sunshine.harness.ui

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Step 230's reading of a hatching (LOOK-3): mixes within ±8, diagonal stripes, a stripe and a gap. */
class HatchingTest {
    private val stripes = 0x3A6496
    private val ground = 0xFFFFFF

    private fun area(size: Int = 32, colour: (Int, Int) -> Int): List<Px> =
        (0 until size).flatMap { y -> (0 until size).map { x -> Px(x, y, colour(x, y)) } }

    private fun diagonal(x: Int, y: Int) = if (Math.floorMod(x + y, 16) < 6) stripes else ground

    @Test
    fun diagonalStripesAreAHatching() {
        val (why, reading) = Hatching.check(area(colour = ::diagonal), stripes, ground, null, 2f)
        assertNull(why)
        assertNotNull(reading)
        assertTrue("the direction is diagonal: ${reading!!.angleDeg}", reading.angleDeg in 40..50 || reading.angleDeg in 130..140)
        assertTrue("coherence ${reading.coherence}", reading.coherence >= Hatching.MIN_COHERENCE)
        // 16 px across at 2 px a pt, measured along the diagonal: 16 / √2 / 2 ≈ 5.7 pt.
        assertEquals(16 / Math.sqrt(2.0) / 2, reading.period!!, 0.8)
    }

    @Test
    fun theOtherDiagonalIsAHatchingToo() {
        val (why, _) = Hatching.check(area { x, y -> if (Math.floorMod(x - y, 12) < 4) stripes else ground }, stripes, ground, null, 2f)
        assertNull(why)
    }

    @Test
    fun smoothedEdgesAreMixesAndPassWithoutATolerance() {
        val smooth = area { x, y ->
            val k = Math.floorMod(x + y, 16)
            when {
                k < 5 -> stripes
                k == 5 -> Colours.blend(stripes, ground, 0.6)
                else -> ground
            }
        }
        assertNull(Hatching.check(smooth, stripes, ground, null, 2f).first)
        assertTrue(Hatching.check(smooth, stripes, ground, 0, 2f).first!!.contains("not within ±0 per channel"))
    }

    @Test
    fun levelAndUprightStripesAreNot() {
        val level = Hatching.check(area { _, y -> if (y % 8 < 3) stripes else ground }, stripes, ground, null, 2f).first
        assertTrue(level, level!!.startsWith("the stripes are level"))
        val upright = Hatching.check(area { x, _ -> if (x % 8 < 3) stripes else ground }, stripes, ground, null, 2f).first
        assertTrue(upright, upright!!.startsWith("the stripes are upright"))
    }

    @Test
    fun aCheckerboardFormsNoStripes() {
        val why = Hatching.check(area { x, y -> if ((x / 4 + y / 4) % 2 == 0) stripes else ground }, stripes, ground, null, 2f).first
        assertTrue(why, why!!.contains("form no stripes"))
    }

    @Test
    fun aPixelOfAnotherColourIsNoMix() {
        val why = Hatching.check(area { x, y -> if (x == 3 && y == 4) 0xFF0000 else diagonal(x, y) }, stripes, ground, null, 2f).first
        assertTrue(why, why!!.contains("is #FF0000, no mix of #3A6496 and #FFFFFF"))
    }

    @Test
    fun onlyGroundOrOnlyStripesFail() {
        assertTrue(Hatching.check(area { _, _ -> ground }, stripes, ground, null, 2f).first!!.contains("no stripe is drawn"))
        assertTrue(Hatching.check(area { _, _ -> stripes }, stripes, ground, null, 2f).first!!.contains("no gap between stripes"))
        assertTrue(Hatching.check(emptyList(), stripes, ground, null, 2f).first!!.contains("no pixel"))
    }

    @Test
    fun theMixDistanceIsTheLargestChannelToTheNearestMix() {
        assertTrue(Hatching.mixDistance(Colours.blend(stripes, ground, 0.3), stripes, ground) <= 1)
        assertEquals(0, Hatching.mixDistance(stripes, stripes, ground))
        assertEquals(255, Hatching.mixDistance(0x000000, 0xFFFFFF, 0xFFFFFF))
    }
}
