package sunshine.harness.ui

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** Step 136's reading of the background and the foreground (`Ink`), as its row in STEPS.md says. */
class InkTest {
    private fun pixels(vararg runs: Pair<Int, Int>): IntArray = runs.flatMap { (colour, n) -> List(n) { colour } }.toIntArray()

    @Test
    fun anElementOfOneColourHasNoForeground() {
        val r = Ink.read(pixels(0xE1E6EB to 100))
        assertEquals(0xE1E6EB, r.background)
        assertNull(r.foreground)
    }

    @Test
    fun pixelsWithin8OfTheBackgroundAreNoForeground() {
        val r = Ink.read(pixels(0xE1E6EB to 90, 0xE9E6EB to 10))
        assertNull(r.foreground)
        assertEquals(0, r.others)
    }

    @Test
    fun darkTextOnALightGroundIsReadFromItsFullPixelsAndItsBlends() {
        // Glyph pixels, antialiased edges between them and the ground.
        val r = Ink.read(pixels(0xE1E6EB to 200, 0x14202B to 30, 0x7A838B to 12, 0xB0B8C0 to 8))
        assertEquals(0xE1E6EB, r.background)
        assertEquals(0x14202B, r.foreground)
    }

    @Test
    fun lightTextOnADarkGroundIsReadUpwards() {
        val r = Ink.read(pixels(0x14202B to 200, 0xFFFFFF to 30, 0x8A9095 to 12))
        assertEquals(0x14202B, r.background)
        assertEquals(0xFFFFFF, r.foreground)
    }

    @Test
    fun anEdgeInAnotherColourIsLeftOut() {
        // A yellow edge lies against the direction of the seed in red: it is no blend.
        val r = Ink.read(pixels(0xE1E6EB to 200, 0x14202B to 30, 0xFFC400 to 20))
        assertEquals(0x14202B, r.foreground)
    }

    @Test
    fun theSeedIsTheMostCommonOfTheFarthestPixelsAndTheForegroundTheFarthestBlendPerChannel() {
        // Two near-black colours within 0.97 of the largest distance: the commoner is the seed; the
        // foreground takes each channel's value farthest from the background among the blends.
        val r = Ink.read(pixels(0xFFFFFF to 200, 0x101010 to 5, 0x121212 to 9, 0x808080 to 10))
        assertEquals(0x101010, r.foreground)
    }

    @Test
    fun blendsMayReach8BeyondTheSeedAndNoFarther() {
        // Light text on black, the seed #F0F0F0: a pixel 8 beyond it in red is a blend and sets the
        // foreground's red; one 15 beyond is not, and the foreground stays the seed.
        assertEquals(0xF8F0F0, Ink.read(pixels(0x000000 to 200, 0xF0F0F0 to 30, 0xF8F0F0 to 2)).foreground)
        assertEquals(0xF0F0F0, Ink.read(pixels(0x000000 to 200, 0xF0F0F0 to 30, 0xFFF0F0 to 2)).foreground)
    }

    @Test
    fun theBackgroundIsTheCommonestColourAndTiesTakeTheSmallerValue() {
        assertEquals(0x000001, Ink.mode(listOf(0x000002, 0x000001, 0x000002, 0x000001)))
        assertEquals(0x000002, Ink.mode(listOf(0x000002, 0x000001, 0x000002)))
    }
}
