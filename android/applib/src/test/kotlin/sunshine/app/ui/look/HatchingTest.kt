package sunshine.app.ui.look

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PixelMap
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.unit.dp
import kotlin.math.abs
import kotlin.math.sqrt
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/**
 * The unknown hatching (LOOK-3, the website's decision 11): Hatch stripes on Fog, 2 pt in every
 * 8 pt across them, at 45° from the lower left to the upper right, with hard edges, fixed to the
 * origin that the map gives it; its geometry, and the pixels that its brush draws.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w400dp-h850dp-xhdpi")
class HatchingTest {
    @get:Rule
    val compose: ComposeTestRule = createEmptyComposeRule()

    @Test
    fun aQuarterOfThePlaneIsStripe() {
        var on = 0
        var all = 0
        for (i in 0 until 800) {
            for (j in 0 until 800) {
                all++
                if (Hatching.stripeAt(i * 0.1 + 0.05, j * 0.1 + 0.05)) on++
            }
        }
        assertEquals(0.25, on.toDouble() / all, 0.005)
    }

    @Test
    fun theStripesRunAt45DegreesWithAPeriodOf8PtAcrossThem() {
        val across = 8.0
        for (i in 0 until 400) {
            val x = i * 0.37
            val y = i * 0.11
            // A point on a stripe's edge may fall to either side in floating point: none is taken.
            val phase = ((x + y) / sqrt(2.0)).mod(across)
            if (listOf(0.0, 2.0, across).any { abs(phase - it) < 1e-9 }) continue
            val stripe = Hatching.stripeAt(x, y)
            assertEquals("along the stripe from ($x, $y)", stripe, Hatching.stripeAt(x + 3.0, y - 3.0))
            // One period across the stripes: (8/√2, 8/√2) pt along the diagonal.
            val step = across / sqrt(2.0)
            assertEquals("a period across from ($x, $y)", stripe, Hatching.stripeAt(x + step, y + step))
        }
        // 2 pt of stripe across: from the origin's line, 1.9 pt in is stripe, 2.1 pt is not.
        val unit = 1 / sqrt(2.0)
        assertTrue(Hatching.stripeAt(1.9 * unit, 1.9 * unit))
        assertTrue(!Hatching.stripeAt(2.1 * unit, 2.1 * unit))
        assertTrue(!Hatching.stripeAt(7.9 * unit, 7.9 * unit))
        assertTrue(Hatching.stripeAt(8.1 * unit, 8.1 * unit))
    }

    @Test
    fun theBrushDrawsTheStripesOfTheGeometryInHatchAndFogOnly() {
        val image = draw(listOf(Offset.Zero)).single()
        val density = 2.0
        var agree = 0
        var exact = 0
        var stripes = 0
        val all = image.width * image.height
        for (y in 0 until image.height) {
            for (x in 0 until image.width) {
                val p = image[x, y]
                assertTrue("pixel $x, $y is Hatch, Fog or an edge between them: $p", isMix(p, Palette.Hatch, Palette.Fog))
                val hatch = distance(p, Palette.Hatch) < distance(p, Palette.Fog)
                if (hatch) stripes++
                if (near(p, Palette.Hatch) || near(p, Palette.Fog)) exact++
                if (hatch == Hatching.stripeAt((x + 0.5) / density, (y + 0.5) / density)) agree++
            }
        }
        assertTrue("$agree of $all pixels agree with the geometry", agree >= all * 0.97)
        assertTrue("$exact of $all pixels are Hatch or Fog themselves (hard edges)", exact >= all * 0.9)
        assertEquals(0.25, stripes.toDouble() / all, 0.02)
    }

    @Test
    fun thePatternIsFixedToItsOrigin() {
        val (at0, moved) = draw(listOf(Offset.Zero, Offset(6f, 4f)))
        var same = 0
        var all = 0
        for (y in 4 until at0.height) {
            for (x in 6 until at0.width) {
                all++
                if (near(moved[x, y], at0[x - 6, y - 4], tolerance = 4)) same++
            }
        }
        assertTrue("$same of $all pixels moved with the origin", same >= all * 0.98)
    }

    /** The brush with each of [origins], each on a square of 100 dp (200 px). */
    private fun draw(origins: List<Offset>): List<PixelMap> {
        val activity = compose.showLook {
            Row {
                val density = LocalDensity.current.density
                origins.forEachIndexed { i, origin ->
                    Box(Modifier.size(100.dp).testTag("hatching-$i").background(Hatching.brush(density, origin)))
                }
            }
        }
        return origins.indices.map { compose.shot(activity, compose.onNodeWithTag("hatching-$it")) }
    }

    private fun distance(a: Color, b: Color): Int {
        val x = a.channels()
        val y = b.channels()
        return (0..2).sumOf { abs(x[it] - y[it]) }
    }
}
