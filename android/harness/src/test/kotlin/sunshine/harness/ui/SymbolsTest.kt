package sunshine.harness.ui

import android.graphics.Bitmap
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.GraphicsMode
import sunshine.harness.side.Coverage
import sunshine.harness.stub.StubLayout

/**
 * The harness's symbols (steps 139, 233) and the stub's fonts (steps 138, 232), drawn with the
 * platform's native graphics.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class SymbolsTest {
    @Test
    fun theNamesAreTheSetsAndHoldTheAppsSymbols() {
        assertTrue(Symbols.NAMES.size > 4000)
        for (name in listOf(
            "my_location",
            "location_searching",
            "settings",
            "search",
            "arrow_back"
        )) {
            assertTrue(name, name in Symbols.NAMES)
        }
        assertFalse("cogwheel" in Symbols.NAMES)
    }

    @Test
    fun everyOutlineHasBothFillsAndIsASymbolOfTheSet() {
        assertTrue(Symbols.OUTLINES.keys.containsAll(listOf("my_location", "location_searching", "settings", "layers")))
        for ((name, fills) in Symbols.OUTLINES) {
            assertTrue(name, name in Symbols.NAMES)
            assertEquals(name, setOf("fill0", "fill1"), fills.keys)
        }
    }

    /** [d] drawn at [size] px into a white-on-nothing coverage of [w] × [h] px at (x, y). */
    private fun placed(d: String, size: Int, w: Int, h: Int, x: Int, y: Int): Coverage {
        val t = Symbols.template(d, size)
        val values = FloatArray(w * h)
        for (j in 0 until size) for (i in 0 until size) values[(y + j) * w + x + i] = t[j * size + i]
        return Coverage(w, h, values)
    }

    @Test
    fun anOutlineDrawnCoversPartOfItsSquareAndCorrelatesFullyWithItself() {
        val d = Symbols.OUTLINES.getValue("my_location").getValue("fill0")
        val t = Symbols.template(d, 48)
        val inked = t.count { it > 0.5f }
        assertTrue("ink $inked of ${t.size}", inked in 200..1500)
        val c = placed(d, 48, 96, 96, 20, 30)
        assertEquals(1.0, Symbols.correlation(c, t, 48, 20, 30), 1e-6)
        assertTrue(Symbols.correlation(c, t, 48, 24, 30) < 0.9)
    }

    @Test
    fun myLocationAndLocationSearchingAreToldApartByTheirMiddle() {
        val my = Symbols.OUTLINES.getValue("my_location").getValue("fill0")
        val searching = Symbols.OUTLINES.getValue("location_searching").getValue("fill0")
        val shown = placed(my, 48, 64, 64, 8, 8)
        val asMy = Symbols.correlation(shown, Symbols.template(my, 48), 48, 8, 8)
        val asSearching = Symbols.correlation(shown, Symbols.template(searching, 48), 48, 8, 8)
        assertTrue("$asMy against $asSearching", asMy > asSearching + 0.05)
        val other = placed(searching, 48, 64, 64, 8, 8)
        assertTrue(
            Symbols.correlation(other, Symbols.template(searching, 48), 48, 8, 8) >
                Symbols.correlation(other, Symbols.template(my, 48), 48, 8, 8)
        )
    }

    @Test
    fun aDenseSymbolOnItsOwnSquareIsReadWithItsGroundSwapped() {
        // The gear of `settings` at 24 pt (48 px) on its own square: its ink covers more than half
        // of the square's middle, so step 136's background there is the ink, and the coverage read
        // with those colours is the gear's negative.
        val d = Symbols.OUTLINES.getValue("settings").getValue("fill0")
        val t = Symbols.template(d, 48)
        val mid = Symbols.middle(IntBox(0, 0, 48, 48))
        var inked = 0
        for (y in mid.top until mid.bottom) for (x in mid.left until mid.right) if (t[y * 48 + x] > 0.5f) inked++
        assertTrue("ink $inked of ${mid.width * mid.height}", inked * 2 > mid.width * mid.height)
        val drawn = placed(d, 48, 48, 48, 0, 0)
        val misread = Symbols.swapped(drawn)
        assertTrue(Symbols.correlation(misread, t, 48, 0, 0) < -0.9)
        assertEquals(1.0, Symbols.correlation(Symbols.swapped(misread), t, 48, 0, 0), 1e-6)
    }

    @Test
    fun theMiddleOfABoxIsItsCentredSquare() {
        assertEquals(IntBox(17, 7, 50, 40), Symbols.middle(IntBox(10, 0, 58, 48)))
        assertEquals(IntBox(5, 5, 6, 6), Symbols.middle(IntBox(5, 5, 6, 6)))
    }

    @Test
    fun theStubsFontsAreReadFromThePlatformsFontFiles() {
        // The native runtime extracts its fonts when it is first used.
        Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888).recycle()
        val coming = FontFile.read(StubLayout.fontFile("ComingSoon.ttf").readBytes())
        assertTrue(coming.families.toString(), "Coming Soon" in coming.families)
        assertTrue(coming.hasGlyph('S'.code) && coming.hasGlyph(':'.code) && coming.hasGlyph('°'.code))
        assertFalse(coming.hasGlyph(0x65E5))
        val mono = FontFile.read(StubLayout.fontFile("CutiveMono.ttf").readBytes())
        assertTrue(mono.families.toString(), "Cutive Mono" in mono.families)
        assertTrue(StubLayout.FONTS.all { File(StubLayout.fontDir(), it).isFile })
    }

    @Test
    fun aTextCutOffAtItsScrollingElementIsComparedOverItsVisiblePart() {
        // A text laid out 4 × 4 px, all ink; only its top half is shown (rows 0 and 1).
        val expected = Coverage(4, 4, FloatArray(16) { 1f })
        val visible = IntBox(10, 20, 14, 22)
        val shown = Coverage(4, 2, FloatArray(8) { 1f })
        // Counted over the whole rendering, the hidden half counts against the text.
        assertEquals(0.5, Fonts.overlap(shown, visible, expected, 10, 20), 1e-9)
        // Over the visible part, the shown half agrees whole.
        assertEquals(1.0, Fonts.overlap(shown, visible, expected, 10, 20, within = true), 1e-9)
        // Shifted, the rendering's ink still counts only where it meets the visible part.
        assertEquals(0.75, Fonts.overlap(shown, visible, expected, 11, 20, within = true), 1e-9)
    }

    @Test
    fun aCoverageIsThePlaceOfEachPixelBetweenBackgroundAndForeground() {
        val shot = Shot(3, 1, intArrayOf(0xFFFFFFFF.toInt(), 0xFF808080.toInt(), 0xFF000000.toInt()))
        val c = Fonts.coverage(shot, IntBox(0, 0, 3, 1), 0xFFFFFF, 0x000000)
        assertEquals(0f, c.values[0], 0f)
        assertEquals(0.5f, c.values[1], 0.01f)
        assertEquals(1f, c.values[2], 0f)
        // Σ min / Σ max of two coverages, with the second shifted.
        val same = Fonts.overlap(c, IntBox(0, 0, 3, 1), c, 0, 0)
        assertEquals(1.0, same, 1e-9)
        assertEquals((0.0 + 0.5) / (0.5 + 1.0 + 1.0), Fonts.overlap(c, IntBox(0, 0, 3, 1), c, 1, 0), 0.01)
    }
}
