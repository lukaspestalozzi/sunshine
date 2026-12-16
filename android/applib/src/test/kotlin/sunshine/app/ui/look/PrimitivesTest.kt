package sunshine.app.ui.look

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performClick
import androidx.compose.ui.text.TextLayoutResult
import java.time.ZoneId
import java.time.ZoneOffset
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import sunshine.app.platform.Cancellable
import sunshine.app.platform.Clock
import sunshine.app.platform.Stopwatch

/**
 * The primitives of the app's surfaces (design D8 3): every control a target of at least 48 dp
 * (LOOK-5), every text whole at the platform's largest font scale, 200 % (LOOK-5, section 6:
 * layouts grow and wrap and never cut text), the dialog's actions, and the notices: announced
 * politely, shown for as long as their owner's timer on the app's clock says.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w400dp-h850dp-xhdpi")
class PrimitivesTest {
    @get:Rule
    val compose: ComposeTestRule = createEmptyComposeRule()

    @After
    fun normalText() = RuntimeEnvironment.setFontScale(1f)

    @Composable
    private fun everyPrimitive() {
        Column(Modifier.verticalScroll(rememberScrollState())) {
            SectionHeading("Calculation and storage of the shade")
            PrimaryButton("Download the visible area", onClick = {})
            SecondaryButton("Cancel the download", onClick = {})
            TextAction("Got it", onClick = {})
            DestructiveAction("Delete the region", onClick = {})
            SymbolButton(Symbol.SETTINGS, "Settings", onClick = {})
            SymbolLabelButton(Symbol.DOWNLOAD, "Download the visible area", onClick = {}, primary = true)
            SwitchRow("Keep the screen on", on = true, onChange = {}, note = "While the map screen is open and the app is in front")
            ChoiceRow("Sun and shade at the highest resolution of the terrain", selected = true, onSelect = {})
            ListRow("Shade resolution of the overlay", "Normal, cells of 40 m", onClick = {}, trailing = Symbol.CHEVRON_RIGHT)
            Separator()
            SunSlider(value = 0.6f, onChange = {})
            Notice("You are offline. The map shows what is stored on this device.", action = { TextAction("Settings", onClick = {}) })
        }
    }

    @Test
    fun everyControlIsATargetOfAtLeast48dp() {
        val activity = compose.showLook { everyPrimitive() }
        assertTargets("at the normal font scale")
        assertTextsWhole(activity, scale = 1f)
    }

    @Test
    @Config(qualifiers = "w400dp-h2400dp-xhdpi")
    fun atTwiceTheTextSizeEveryControlGrowsAndNoTextIsCut() {
        RuntimeEnvironment.setFontScale(2f)
        val activity = compose.showLook { everyPrimitive() }
        assertTargets("at a font scale of 200 %")
        assertTextsWhole(activity, scale = 2f)
    }

    @Test
    fun aPageAtTwiceTheTextSizeWrapsItsTitle() {
        RuntimeEnvironment.setFontScale(2f)
        val activity = compose.showLook {
            PageScaffold(title = "Custom resolution of the sun and shade", onBack = {}, titleModifier = Modifier.testTag("title")) {
                ListRow("Cell", "40 m")
            }
        }
        assertTargets("on a page")
        assertTextsWhole(activity, scale = 2f)
        assertTrue("the title wraps", layoutOf(compose.onNodeWithTag("title", useUnmergedTree = true).fetchSemanticsNode()).lineCount > 1)
    }

    @Test
    fun aDialogAtTwiceTheTextSizeKeepsItsTextAndItsActions() {
        RuntimeEnvironment.setFontScale(2f)
        var confirmed = false
        val activity = compose.showLook {
            AppDialog(
                title = "Delete the region Lauterbrunnen?",
                onDismiss = {},
                confirm = DialogAction("Delete", "confirm", destructive = true) { confirmed = true },
                dismiss = DialogAction("Cancel", "cancel") {}
            ) {
                Text("Its map and elevation tiles are removed from this device; the browsed tiles stay.")
            }
        }
        assertTargets("in a dialog")
        assertTextsWhole(activity, scale = 2f)
        val title = compose.onAllNodes(
            SemanticsMatcher.keyIsDefined(SemanticsProperties.Heading),
            useUnmergedTree = true
        ).fetchSemanticsNodes()
        assertEquals("the dialog's title is a heading", 1, title.size)
        compose.onNodeWithTag("confirm").performClick()
        assertTrue(confirmed)
    }

    @Test
    fun aNoticeIsAnnouncedWithoutTakingTheFocus() {
        compose.showLook { Notice("Location is off.", Modifier.testTag("notice")) }
        val node = compose.onNodeWithTag("notice").fetchSemanticsNode()
        assertEquals(LiveRegionMode.Polite, node.config[SemanticsProperties.LiveRegion])
        assertFalse(node.config.contains(SemanticsProperties.Focused))
    }

    @Test
    fun aNoticeShowsUntilItsTimerOnTheAppsClockFires() {
        val clock = TimerClock()
        var key: Any? by mutableStateOf<Any?>("offline")
        var shown = false
        compose.showLook { shown = rememberShownFor(clock, key, 8_000) }
        assertTrue(shown)
        assertEquals(listOf(8_000L), clock.pending.map { it.delayMs })
        compose.runOnIdle { clock.fire() }
        compose.waitForIdle()
        assertFalse("hidden when its timer fired", shown)
        assertEquals(0, clock.pending.size)

        compose.runOnIdle { key = "location off" }
        compose.waitForIdle()
        assertTrue("a new notice shows", shown)
        assertEquals(1, clock.pending.size)
        compose.runOnIdle { key = null }
        compose.waitForIdle()
        assertFalse("no notice", shown)
        assertEquals("the timer of the notice that left is cancelled", 0, clock.pending.size)
    }

    /** Every clickable, toggleable or adjustable node is at least 48 × 48 dp to touch. */
    private fun assertTargets(where: String) {
        val controls = compose.onAllNodes(
            SemanticsMatcher.keyIsDefined(SemanticsActions.OnClick) or SemanticsMatcher.keyIsDefined(SemanticsActions.SetProgress)
        ).fetchSemanticsNodes()
        assertTrue("$where: controls are shown", controls.isNotEmpty())
        for (node in controls) {
            // The touch bounds, as the harness measures them (step 127); the window is tall enough
            // to show every primitive whole, so that no scroll clips them.
            val density = node.layoutInfo.density.density
            val bounds = node.touchBoundsInRoot
            val w = bounds.width / density
            val h = bounds.height / density
            assertTrue("$where: ${describe(node)} is $w × $h dp to touch", w >= 47.5f && h >= 47.5f)
        }
    }

    /**
     * Every text is laid out whole at [scale], as step 132 reads it: no line ellipsized, every
     * character laid out, its lines inside its box, its box not clipped, inside the window's width.
     */
    private fun assertTextsWhole(activity: ComponentActivity, scale: Float) {
        val width = activity.window.decorView.width
        val texts = compose.onAllNodes(SemanticsMatcher.keyIsDefined(SemanticsActions.GetTextLayoutResult), useUnmergedTree = true)
            .fetchSemanticsNodes()
        assertTrue("texts are shown", texts.isNotEmpty())
        for (node in texts) {
            val layout = layoutOf(node)
            val what = describe(node)
            assertEquals("$what follows the font scale", scale, layout.layoutInput.density.fontScale, 0.01f)
            for (line in 0 until layout.lineCount) assertFalse("$what: line $line is ellipsized", layout.isLineEllipsized(line))
            assertEquals("$what: every character is laid out", layout.layoutInput.text.length, layout.getLineEnd(layout.lineCount - 1))
            val lines = (0 until layout.lineCount).map {
                Rect(layout.getLineLeft(it), layout.getLineTop(it), layout.getLineRight(it), layout.getLineBottom(it))
            }
            val needs = lines.reduce { a, b ->
                Rect(minOf(a.left, b.left), minOf(a.top, b.top), maxOf(a.right, b.right), maxOf(a.bottom, b.bottom))
            }
            assertTrue(
                "$what: its lines need $needs px and its box is ${layout.size} px",
                needs.left >= -0.5f && needs.top >= -0.5f && needs.right <= layout.size.width + 0.5f &&
                    needs.bottom <= layout.size.height + 0.5f
            )
            val visible = node.boundsInWindow
            assertTrue(
                "$what is clipped: $visible of ${node.size} px is visible",
                visible.width >= node.size.width - 0.5f && visible.height >= node.size.height - 0.5f
            )
            assertTrue("$what lies within the window's width: $visible", visible.left >= -0.5f && visible.right <= width + 0.5f)
        }
    }

    private fun layoutOf(node: SemanticsNode): TextLayoutResult {
        val results = mutableListOf<TextLayoutResult>()
        node.config[SemanticsActions.GetTextLayoutResult].action!!(results)
        return results.single()
    }

    private fun describe(node: SemanticsNode): String {
        val text = node.config.getOrElse(SemanticsProperties.Text) { emptyList() }.joinToString()
        val name = node.config.getOrElse(SemanticsProperties.ContentDescription) { emptyList() }.joinToString()
        return "'${text.ifEmpty { name }}'"
    }

    /** A clock whose timers fire when the test says. */
    private class TimerClock : Clock {
        class Timer(val delayMs: Long, val action: () -> Unit)

        val pending = mutableListOf<Timer>()

        fun fire() {
            val due = pending.toList()
            pending.clear()
            due.forEach { it.action() }
        }

        override fun nowMs(): Long = 0

        override fun zone(): ZoneId = ZoneOffset.UTC

        override fun refreshZone() {}

        override fun schedule(delayMs: Long, label: String, action: () -> Unit): Cancellable {
            val timer = Timer(delayMs, action)
            pending += timer
            return Cancellable { pending -= timer }
        }

        override fun stopwatch(): Stopwatch = object : Stopwatch {
            override fun elapsedNanos(): Long = 0
        }
    }
}
