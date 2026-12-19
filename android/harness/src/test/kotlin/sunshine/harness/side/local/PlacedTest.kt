package sunshine.harness.side.local

import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.dp
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import sunshine.harness.app.HarnessApplication

/**
 * `LocalNode.placed` (`UiNode.placed`): a node that was measured but never placed, as a lazy
 * list's items prepared ahead of the visible ones (the date dialog's next month on the emulator),
 * stays in the tree at its parent's corner with bounds that look visible; the date steps (92, 95)
 * count only placed nodes, so that the next month's days do not outvote the shown month's.
 */
@RunWith(RobolectricTestRunner::class)
@Config(application = HarnessApplication::class, qualifiers = "w400dp-h850dp-mdpi")
class PlacedTest {
    @get:Rule
    val compose = createEmptyComposeRule()

    private fun show() {
        val activity = Robolectric.buildActivity(ComponentActivity::class.java).setup().get()
        activity.setContent {
            Layout(content = {
                Box(Modifier.size(48.dp).testTag("shown"))
                Box(Modifier.size(48.dp).testTag("ahead")) { Box(Modifier.size(24.dp).testTag("inside")) }
            }) { measurables, constraints ->
                val placeables = measurables.map { it.measure(constraints) }
                layout(constraints.maxWidth, constraints.maxHeight) { placeables[0].place(0, 0) }
            }
        }
        compose.waitForIdle()
    }

    private fun node(tag: String): SemanticsNode {
        val root = compose.onRoot(useUnmergedTree = true).fetchSemanticsNode()
        return generateSequence(listOf(root)) { level -> level.flatMap { it.children }.ifEmpty { null } }.flatten()
            .first { it.config.getOrNull(SemanticsProperties.TestTag) == tag }
    }

    @Test
    fun aPlacedNodeIsPlaced() {
        show()
        assertTrue(LocalNode.placed(node("shown")))
    }

    @Test
    fun aNodeMeasuredButNotPlacedIsNotPlacedNorAnythingInIt() {
        show()
        val ahead = node("ahead")
        val bounds = ahead.boundsInWindow
        assertTrue("it looks visible: $bounds", bounds.width > 0f && bounds.height > 0f)
        assertFalse(LocalNode.placed(ahead))
        assertFalse(LocalNode.placed(node("inside")))
    }
}
