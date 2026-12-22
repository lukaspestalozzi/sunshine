package sunshine.harness.ui

import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.unit.dp
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import sunshine.harness.app.HarnessApplication
import sunshine.harness.side.UiNode
import sunshine.harness.side.local.LocalNode

/**
 * Step 124's box of an element in a scrolled-out part of a page (`Boxes.laidOut`): on a page
 * taller than the window, an entry below the fold has no visible part, yet it lies below the
 * entries above it, in its scrolling content, where the scroll offset places it (checker c8's
 * reading of STEPS.md 6.11 with step 100). An element outside any scrolling element keeps its
 * visible bounds, clipped by its window.
 */
@RunWith(RobolectricTestRunner::class)
@Config(application = HarnessApplication::class, qualifiers = "w400dp-h850dp-mdpi")
class BoxesScrollTest {
    @get:Rule
    val compose = createEmptyComposeRule()

    private fun show() {
        val activity = Robolectric.buildActivity(ComponentActivity::class.java).setup().get()
        activity.setContent {
            Box(Modifier.fillMaxSize()) {
                Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).testTag("page")) {
                    for (i in 0 until 30) Box(Modifier.fillMaxWidth().height(48.dp).testTag("entry-$i"))
                }
                Box(Modifier.offset(y = 2000.dp).fillMaxWidth().height(100.dp).testTag("beyond"))
            }
        }
        compose.waitForIdle()
    }

    private fun node(tag: String): UiNode = LocalNode(compose.onNodeWithTag(tag, useUnmergedTree = true).fetchSemanticsNode(), 0)

    @Test
    fun anEntryBelowTheFoldLiesBelowTheOneAboveIt() {
        show()
        val last = node("entry-29")
        val before = node("entry-28")
        assertTrue(Boxes.inScrolling(last))
        assertFalse("the scrolling element itself is in no scrolling element", Boxes.inScrolling(node("page")))
        val visible = last.boundsInWindow
        assertTrue("entry 29 has no visible part: $visible", visible.width <= 0f || visible.height <= 0f)
        val a = Boxes.laidOutPx(last)
        val b = Boxes.laidOutPx(before)
        assertEquals(29 * 48f, a.top, 0.5f)
        assertEquals(48f, a.height, 0.5f)
        assertEquals(400f, a.width, 0.5f)
        assertEquals(0f, Boxes.gapOn(a, "below", b), 0.5f)
    }

    @Test
    fun anEntryInViewHasItsVisibleBounds() {
        show()
        val first = node("entry-0")
        assertEquals(first.boundsInWindow, Boxes.laidOutPx(first))
    }

    @Test
    fun anElementInNoScrollingElementKeepsItsVisibleBounds() {
        show()
        val beyond = node("beyond")
        assertFalse(Boxes.inScrolling(beyond))
        val b = Boxes.laidOutPx(beyond)
        assertTrue("clipped by its window: $b", b.width <= 0f || b.height <= 0f)
    }
}
