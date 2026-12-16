package sunshine.app.ui.look

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.PixelMap
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.unit.dp
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import sunshine.app.testhook.SunshineSemantics

/**
 * The icons of LOOK-2: Material Symbols Rounded, each exposing its name and its set to the tests
 * (STEPS 4.6 item 13, 10.3), drawn inside its box with the set's margin, the filled form where the
 * set has one.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w400dp-h850dp-xhdpi")
class SymbolsTest {
    @get:Rule
    val compose: ComposeTestRule = createEmptyComposeRule()

    @Test
    fun theSetHasTheSymbolsThatTheAppShowsByTheirNames() {
        val names = Symbol.entries.map { it.symbolName }
        assertEquals(names.distinct(), names)
        for (name in names) assertTrue("$name is a name of the set", Regex("[a-z]+(_[a-z]+)*").matches(name))
        val shown =
            listOf(
                "arrow_back", "check", "close", "delete", "download", "expand_less", "expand_more", "info", "layers",
                "light_mode", "location_searching", "map", "my_location", "search", "settings"
            )
        assertEquals(emptyList<String>(), shown.filter { Symbol.named(it) == null })
        assertEquals("Material Symbols Rounded", Symbol.SET)
    }

    @Test
    fun anIconExposesItsSymbolAndItsSet() {
        compose.showLook {
            Column {
                SymbolIcon(Symbol.SETTINGS, Modifier.testTag("icon"))
                SymbolButton(Symbol.MY_LOCATION, "My location", onClick = {}, Modifier.testTag("button"))
            }
        }
        val icon = compose.onNodeWithTag("icon").fetchSemanticsNode().config
        assertEquals("settings", icon[SunshineSemantics.Symbol])
        assertEquals("Material Symbols Rounded", icon[SunshineSemantics.SymbolSet])
        val button = compose.onNodeWithTag("button").fetchSemanticsNode().config
        assertEquals("my_location", button[SunshineSemantics.Symbol])
        assertEquals("Material Symbols Rounded", button[SunshineSemantics.SymbolSet])
    }

    @Test
    fun everySymbolIsDrawnInsideItsBox() {
        for ((symbol, image) in draw().first) {
            val ink = inked(image)
            val share = ink.size.toDouble() / (image.width * image.height)
            assertTrue("${symbol.symbolName}: $share of its box is ink", share in 0.02..0.6)
            // The set's margin: nothing on the box's outermost 1/24 (1 dp of 24).
            val margin = image.width / 24
            val outside = ink.count { (x, y) -> x < margin || y < margin || x >= image.width - margin || y >= image.height - margin }
            assertEquals("${symbol.symbolName}: ink on the box's edge", 0, outside)
            val cx = ink.sumOf { it.first }.toDouble() / ink.size / image.width
            val cy = ink.sumOf { it.second }.toDouble() / ink.size / image.height
            assertTrue("${symbol.symbolName}: centred ($cx, $cy)", cx in 0.3..0.7 && cy in 0.3..0.7)
        }
    }

    @Test
    fun theFilledFormIsFilledWhereTheSetHasOne() {
        val (outline, filled) = draw()
        for (symbol in Symbol.entries) {
            val a = inked(outline.getValue(symbol)).size
            val b = inked(filled.getValue(symbol)).size
            if (symbol.filled == symbol.outline) {
                assertEquals("${symbol.symbolName} has one form", a, b)
            } else {
                assertTrue("${symbol.symbolName}: the filled form ($b) has more ink than the outline ($a)", b > a)
            }
        }
        assertNotEquals("the set has filled forms", Symbol.entries.size, Symbol.entries.count { it.filled == it.outline })
    }

    /** Every symbol at 48 dp (96 px), in Ink on Paper: its outline, then its filled form. */
    private fun draw(): Pair<Map<Symbol, PixelMap>, Map<Symbol, PixelMap>> {
        val activity = compose.showLook {
            Column {
                for (fill in listOf(false, true)) {
                    for (row in Symbol.entries.chunked(8)) {
                        Row {
                            for (symbol in row) SymbolIcon(symbol, Modifier.testTag(tag(symbol, fill)), size = 48.dp, fill = fill)
                        }
                    }
                }
            }
        }
        fun shots(fill: Boolean) = Symbol.entries.associateWith { compose.shot(activity, compose.onNodeWithTag(tag(it, fill))) }
        return shots(false) to shots(true)
    }

    private fun tag(symbol: Symbol, fill: Boolean) = (if (fill) "filled-" else "outline-") + symbol.symbolName

    /** The pixels nearer to Ink than to Paper. */
    private fun inked(image: PixelMap): List<Pair<Int, Int>> =
        (0 until image.height).flatMap { y -> (0 until image.width).filter { x -> image[x, y].red < 0.5f }.map { x -> x to y } }
}
