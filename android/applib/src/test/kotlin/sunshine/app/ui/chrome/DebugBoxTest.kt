package sunshine.app.ui.chrome

import android.content.Context
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Text
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.unit.dp
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import sunshine.app.R
import sunshine.app.data.DebugSwitches
import sunshine.app.data.MemoryUse
import sunshine.app.data.Resolution
import sunshine.app.data.TileSource
import sunshine.app.engine.AgreementResult
import sunshine.app.engine.Duration
import sunshine.app.engine.Measured
import sunshine.app.engine.OverlayDayState
import sunshine.app.testhook.TestIds
import sunshine.app.ui.look.Palette
import sunshine.app.ui.look.Sfnt
import sunshine.app.ui.look.TypeScale
import sunshine.app.ui.look.Typefaces
import sunshine.app.ui.look.near
import sunshine.app.ui.look.shot
import sunshine.app.ui.look.showLook
import sunshine.core.LatLon
import sunshine.core.ViewArea

/**
 * The debug box on the screen (CFG-4, VIEW-11, LOOK-2): its lines follow the switches and the
 * engine's statistics, it is as tall as the layout allows and never scrolls, lines that do not fit
 * give way (no size, below its content, nothing drawn), its natural height is that of all its lines, its text is the
 * Mono cut with a glyph for every character, and the day state stays the latest while no day is
 * shown. The graph is never brought to the front here, so its engine computes nothing of its own.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(application = ChromeApplication::class, qualifiers = "w400dp-h850dp-xhdpi")
class DebugBoxTest {
    @get:Rule
    val compose: ComposeTestRule = createEmptyComposeRule()

    private val app: ChromeApplication = ApplicationProvider.getApplicationContext()
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val day = OverlayDayState(12, 144, Resolution.NORMAL, ViewArea(LatLon(46.6863, 7.8632), 12.0, 400.0, 850.0), 35.27, 3)

    private fun switches(s: DebugSwitches) = app.graph.settings.update { it.copy(debug = s) }

    /** The debug box that is placed (a box measured only for its natural height is not). */
    private fun box(): SemanticsNode =
        compose.onAllNodes(hasTestTag(TestIds.DEBUG_BOX), useUnmergedTree = true).fetchSemanticsNodes().single { it.layoutInfo.isPlaced }

    /** The height in px of a box of one line [DebugLines] lays out at 2 px a pt, without its padding of 8 pt above and below. */
    private fun lineHeight(): Int {
        var height = -1
        compose.showLook {
            Layout(content = { DebugLines(listOf(DebugLine("A", "1"))) }) { measurables, constraints ->
                height = measurables[0].measure(constraints.copy(minHeight = 0)).height - 32
                layout(0, 0) {}
            }
        }
        assertTrue("a line of the Mono cut at 14 sp is 16 to 20 pt tall: $height px", height in 32..40)
        return height
    }

    /** The texts in the box that are drawn (inside its content, not clipped), top to bottom. */
    private fun shownTexts(): List<String> = texts(box()).filter { it.second }.sortedBy { it.third }.map { it.first }

    /**
     * Every text node in the semantics tree under [node], in the tree's order: its text, whether
     * any of it lies inside the box (its bounds clipped by its parents), and its top, unclipped.
     */
    private fun texts(node: SemanticsNode): List<Triple<String, Boolean, Float>> = node.children.flatMap { child ->
        val own = child.config.getOrNull(SemanticsProperties.Text)?.joinToString("\n") { it.text }
        val here = own?.let { listOf(Triple(it, child.layoutInfo.isPlaced && child.boundsInRoot.height > 0f, child.positionInRoot.y)) }
        (here ?: emptyList()) + texts(child)
    }

    @Test
    fun theLinesFollowTheSwitchesAndTheStatistics() {
        switches(DebugSwitches(timings = true, tiles = true))
        compose.showLook { DebugBox(app.graph) }
        val memory = app.graph.elevation.memory()
        assertEquals(
            listOf(
                "Horizon: –",
                "Sun periods: –",
                "Overlay: –",
                "Whole day: –",
                "Overlay tiles: –",
                "Horizon tiles: –",
                "Memory: ${memoryText(memory)}"
            ),
            shownTexts()
        )
        compose.runOnIdle {
            app.graph.stats.record(
                Measured.HORIZON,
                Duration(152_400_000, 40_600_000),
                mapOf(
                    TileSource.NETWORK to 45,
                    TileSource.MEMORY to 2
                )
            )
            app.graph.stats.record(Measured.PERIODS, Duration(3_240_000))
        }
        compose.waitForIdle()
        val lines = shownTexts()
        assertEquals("Horizon: 152 ms (tiles 41 ms)", lines[0])
        assertEquals("Sun periods: 3.2 ms", lines[1])
        assertEquals("Overlay tiles: –", lines[4])
        assertEquals("Horizon tiles: network 45, storage 0, memory 2, unavailable 0", lines[5])

        // Another group on, one off: the box shows the groups of the switches that are on.
        compose.runOnIdle { switches(DebugSwitches(tiles = true, agreement = true)) }
        compose.waitForIdle()
        assertEquals(
            listOf(
                "Overlay tiles: –",
                "Horizon tiles: network 45, storage 0, memory 2, unavailable 0",
                "Memory: ${memoryText(memory)}",
                "Agreement: –"
            ),
            shownTexts()
        )
    }

    @Test
    fun theBoxNeverScrollsAndHasNoControl() {
        switches(DebugSwitches(timings = true, tiles = true, dayState = true, agreement = true))
        compose.showLook { Box(Modifier.heightIn(max = 60.dp)) { DebugBox(app.graph) } }
        val nodes = listOf(box()) + box().children
        for (n in nodes) {
            assertNull("no scroll action", n.config.getOrNull(SemanticsActions.ScrollBy))
            assertNull("no vertical scroll range", n.config.getOrNull(SemanticsProperties.VerticalScrollAxisRange))
            assertNull("no click action", n.config.getOrNull(SemanticsActions.OnClick))
        }
    }

    @Test
    fun linesThatDoNotFitGiveWayAndAreClippedBelowTheContent() {
        val line = lineHeight()
        val lines =
            listOf(
                DebugLine("A", "1"),
                DebugLine("B", null),
                DebugLine("C", "3"),
                DebugLine("D", null),
                DebugLine("E", "5")
            )
        var natural = -1
        val activity =
            compose.showLook {
                Column {
                    // Room for three lines: the two without a value give way.
                    Box(Modifier.width(300.dp).heightIn(max = (16 + 3 * 20).dp)) { DebugLines(lines) }
                    // What the layout reads as the natural height.
                    Layout(content = { DebugLines(lines) }) { measurables, constraints ->
                        natural = measurables[0].maxIntrinsicHeight(constraints.maxWidth)
                        layout(0, 0) {}
                    }
                }
            }
        assertEquals(listOf("A: 1", "C: 3", "E: 5"), shownTexts())
        val b = box()
        assertEquals("the box is as tall as its three lines and its padding", 32 + 3 * line, b.size.height)
        assertEquals("its natural height is that of all five lines", 32 + 5 * line, natural)
        // The lines that gave way follow the shown ones below the content's bottom edge, one under the other.
        val all = texts(b)
        assertEquals(listOf("A: 1", "B: –", "C: 3", "D: –", "E: 5"), all.map { it.first })
        val contentBottom = b.positionInRoot.y + b.size.height - 16
        val gaveWay = all.filter { !it.second }
        assertEquals(listOf("B: –", "D: –"), gaveWay.map { it.first })
        // They have no size, so that nothing of them counts as drawn text.
        val sizes = b.children.filter { it.config.getOrNull(SemanticsProperties.Text) != null }.map { it.size.height }
        assertEquals(listOf(line, 0, line, 0, line), sizes)
        assertTrue("below the content: $gaveWay", gaveWay.all { it.third >= contentBottom - 0.5f })
        assertEquals(line.toFloat(), gaveWay[1].third - gaveWay[0].third, 0.5f)
        // Nothing of them is drawn: the bottom padding is Paper.
        val placed = SemanticsMatcher("placed") { it.layoutInfo.isPlaced }
        val image = compose.shot(activity, compose.onAllNodes(hasTestTag(TestIds.DEBUG_BOX) and placed, useUnmergedTree = true)[0])
        for (y in image.height - 14 until image.height - 2) {
            for (x in 24 until image.width - 24) assertTrue("pixel $x, $y is Paper: ${image[x, y]}", near(image[x, y], Palette.Paper))
        }
    }

    @Test
    fun linesThatGaveWayComeBackWhenTheRoomGrows() {
        val lines = listOf(DebugLine("A", "1"), DebugLine("B", "2"))
        val room = mutableStateOf(36)
        compose.showLook { Box(Modifier.width(300.dp).heightIn(max = room.value.dp)) { DebugLines(lines) } }
        assertEquals(listOf("A: 1"), shownTexts())
        compose.runOnIdle { room.value = 56 }
        assertEquals(listOf("A: 1", "B: 2"), shownTexts())
        compose.runOnIdle { room.value = 36 }
        assertEquals(listOf("A: 1"), shownTexts())
    }

    @Test
    fun withLessRoomTheLastLinesWithAValueGiveWayToo() {
        val lines = listOf(DebugLine("A", "1"), DebugLine("B", null), DebugLine("C", "3"), DebugLine("D", "4"))
        compose.showLook { Box(Modifier.width(300.dp).heightIn(max = (16 + 2 * 20).dp)) { DebugLines(lines) } }
        assertEquals(listOf("A: 1", "C: 3"), shownTexts())
    }

    @Test
    fun withoutRoomForOneLineTheBoxStaysWithinItsHeight() {
        compose.showLook { Box(Modifier.width(300.dp).heightIn(max = 30.dp)) { DebugLines(listOf(DebugLine("A", "1"))) } }
        assertEquals(emptyList<String>(), shownTexts())
        assertTrue(box().size.height <= 60)
    }

    @Test
    fun aLongLineWrapsInsideTheBoxsWidth() {
        val line = DebugLine("Horizon tiles", "network 45, storage 0, memory 2, unavailable 0")
        compose.showLook { Box(Modifier.width(240.dp)) { DebugLines(listOf(line)) } }
        val b = box()
        assertEquals(480, b.size.width)
        val text = b.children.single()
        val results = ArrayList<TextLayoutResult>()
        compose.runOnIdle { text.config[SemanticsActions.GetTextLayoutResult].action!!(results) }
        val layout = results.single()
        assertTrue("the line wraps: ${layout.lineCount} rows", layout.lineCount >= 2)
        assertFalse("nothing is cut", layout.hasVisualOverflow)
        assertEquals("the box is as tall as its rows and its padding", 32 + text.size.height, b.size.height)
        assertEquals(text.size.height.toFloat(), layout.size.height.toFloat(), 0.5f)
        assertEquals(listOf(line.text), shownTexts())
    }

    @Test
    fun theTextIsTheMonoCutWithAGlyphForEveryCharacter() {
        val values =
            DebugValues(
                Duration(152_400_000, 40_600_000), Duration(3_240_000), Duration(310_000_000, 2_000_000), Duration(31_000_000_000),
                mapOf(TileSource.NETWORK to 1), mapOf(TileSource.STORAGE to 2), MemoryUse(1, 1), day, AgreementResult(1, 2)
            )
        val all = DebugSwitches(timings = true, tiles = true, dayState = true, agreement = true)
        val shown = (debugLines(all, values) + debugLines(all, DebugValues())).joinToString("") { it.text }
        val mono = Sfnt(context.resources.openRawResource(R.font.atkinson_hyperlegible_mono).use { it.readBytes() }).characters()
        assertEquals("characters without a glyph", emptyList<Char>(), shown.toSet().filterNot { it.code in mono }.sorted())
        assertEquals(Typefaces.Mono, TypeScale.mono.fontFamily)
        var sp = 0f
        compose.showLook {
            sp = with(LocalDensity.current) { TypeScale.mono.fontSize.toPx() }
            DebugLines(listOf(DebugLine("A", "1")))
        }
        assertTrue("at least 12 pt (LOOK-2)", sp >= 24f)
    }

    @Test
    fun theDayStateStaysTheLatestWhileNoDayIsShown() {
        val now = mutableStateOf<OverlayDayState?>(null)
        compose.showLook { Text(latest(now.value)?.let { "${it.ready} of ${it.steps}" } ?: "none") }
        fun shown(): String = compose.onAllNodes(SemanticsMatcher.keyIsDefined(SemanticsProperties.Text)).fetchSemanticsNodes()
            .single().config[SemanticsProperties.Text].joinToString { it.text }
        assertEquals("none", shown())
        compose.runOnIdle { now.value = day }
        assertEquals("12 of 144", shown())
        compose.runOnIdle { now.value = day.copy(ready = 13) }
        assertEquals("13 of 144", shown())
        // `Off`: no day is shown; the latest since the launch stays.
        compose.runOnIdle { now.value = null }
        assertEquals("13 of 144", shown())
        compose.runOnIdle { now.value = day.copy(ready = 1, steps = 96) }
        assertEquals("1 of 96", shown())
    }

    @Test
    fun theBoxCarriesItsTestId() {
        switches(DebugSwitches(dayState = true))
        compose.showLook { DebugBox(app.graph) }
        assertEquals(1, compose.onAllNodes(hasTestTag(TestIds.DEBUG_BOX), useUnmergedTree = true).fetchSemanticsNodes().size)
        assertEquals(listOf("Steps ready: –", "Cell and step: –", "Area and zoom: –", "Reused cells: –", "Kept days: –"), shownTexts())
    }
}
