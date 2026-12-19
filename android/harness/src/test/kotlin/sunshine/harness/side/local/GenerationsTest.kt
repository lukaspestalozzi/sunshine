package sunshine.harness.side.local

import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.unit.dp
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import sunshine.harness.app.HarnessApplication
import sunshine.harness.side.StaleNode

/**
 * The generations of S2-D2: a node is a reading, valid until the app may change. In strict mode a
 * [LocalNode] read again after its generation ended throws [StaleNode]; its identity stays
 * readable, so that its holder can find it again. Without strict mode it reads as before.
 */
@RunWith(RobolectricTestRunner::class)
@Config(application = HarnessApplication::class, qualifiers = "w400dp-h850dp-mdpi")
class GenerationsTest {
    @get:Rule
    val compose = createEmptyComposeRule()

    private fun node(generations: Generations): LocalNode {
        val activity = Robolectric.buildActivity(ComponentActivity::class.java).setup().get()
        activity.setContent {
            Box(Modifier.size(48.dp).testTag("outer")) { Box(Modifier.size(24.dp).testTag("inner")) }
        }
        compose.waitForIdle()
        return LocalNode(compose.onNodeWithTag("outer", useUnmergedTree = true).fetchSemanticsNode(), 0, generations)
    }

    @Test
    fun aNodeReadsWithinItsGeneration() {
        val generations = Generations(strict = true)
        val node = node(generations)
        assertEquals("outer", node.get(SemanticsProperties.TestTag))
        assertEquals("inner", node.children.single().get(SemanticsProperties.TestTag))
    }

    @Test
    fun aNodeOfAnEndedGenerationThrowsButKeepsItsIdentity() {
        val generations = Generations(strict = true)
        val node = node(generations)
        val child = node.children.single()
        val id = node.semanticsId
        generations.end()
        assertThrows(StaleNode::class.java) { node.get(SemanticsProperties.TestTag) }
        assertThrows(StaleNode::class.java) { node.children }
        assertThrows(StaleNode::class.java) { child.boundsInWindow }
        assertEquals(id, node.semanticsId)
        assertEquals(0, node.window)
    }

    @Test
    fun withoutStrictModeANodeReadsAsBefore() {
        val generations = Generations(strict = false)
        val node = node(generations)
        generations.end()
        assertEquals("outer", node.get(SemanticsProperties.TestTag))
    }
}
