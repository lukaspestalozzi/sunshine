package sunshine.app.ui.chrome

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performClick
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import sunshine.app.engine.OverlayTexts
import sunshine.app.testhook.TestIds
import sunshine.app.ui.look.Palette
import sunshine.app.ui.look.all
import sunshine.app.ui.look.near
import sunshine.app.ui.look.shot
import sunshine.app.ui.look.showLook
import sunshine.core.Camera
import sunshine.core.LatLon

/**
 * The overlay's toggle and status card (OVL-1, OVL-2, OVL-5, LOOK-1, LOOK-3, STATE-3): the
 * selected segment Sun with Ink text, a launch starting with `Off`, the notice only while there is
 * one; the legend, in the attribution card (VIEW-13), with its Shade swatch and its hatched
 * Unknown swatch.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(application = ChromeApplication::class, qualifiers = "w400dp-h850dp-xhdpi")
class OverlayChromeTest {
    @get:Rule
    val compose: ComposeTestRule = createEmptyComposeRule()

    private val app: ChromeApplication = ApplicationProvider.getApplicationContext()

    private fun selected(tag: String): Boolean =
        compose.onNodeWithTag(tag, useUnmergedTree = true).fetchSemanticsNode().config.getOrNull(SemanticsProperties.Selected) == true

    private fun shown(tag: String): Boolean = compose.onAllNodesWithTag(tag).isNotEmpty()

    private fun ComposeTestRule.onAllNodesWithTag(tag: String) =
        onAllNodes(androidx.compose.ui.test.hasTestTag(tag), useUnmergedTree = true).fetchSemanticsNodes()

    /** The share of the pixels of [tag] near [colour]. */
    private fun share(activity: androidx.activity.ComponentActivity, tag: String, colour: Color): Double {
        val pixels = compose.shot(activity, compose.onNodeWithTag(tag, useUnmergedTree = true)).all()
        return pixels.count { near(it, colour) }.toDouble() / pixels.size
    }

    @Test
    fun aLaunchStartsWithOffAndATapSelectsSunAndShadeInSunWithInkText() {
        app.graph.overlay.setEnabled(true)
        val activity = compose.showLook { OverlayToggle(app.graph) }
        assertFalse("a launch starts with Off", app.graph.overlay.enabled.value)
        assertTrue(selected(TestIds.OVERLAY_OPTION_OFF))
        assertFalse(selected(TestIds.OVERLAY_OPTION_SUN_SHADE))
        assertTrue(share(activity, TestIds.OVERLAY_OPTION_OFF, Palette.Sun) > 0.5)
        assertTrue(share(activity, TestIds.OVERLAY_OPTION_SUN_SHADE, Palette.Paper) > 0.5)
        assertTrue("Ink text", share(activity, TestIds.OVERLAY_OPTION_OFF, Palette.Ink) > 0.0)
        compose.onNodeWithTag(TestIds.OVERLAY_OPTION_SUN_SHADE, useUnmergedTree = true).performClick()
        compose.waitForIdle()
        assertTrue(app.graph.overlay.enabled.value)
        assertTrue(selected(TestIds.OVERLAY_OPTION_SUN_SHADE))
        assertTrue(share(activity, TestIds.OVERLAY_OPTION_SUN_SHADE, Palette.Sun) > 0.5)
        assertTrue(share(activity, TestIds.OVERLAY_OPTION_OFF, Palette.Paper) > 0.5)
        compose.onNodeWithTag(TestIds.OVERLAY_OPTION_OFF, useUnmergedTree = true).performClick()
        compose.waitForIdle()
        assertFalse(app.graph.overlay.enabled.value)
    }

    @Test
    fun eachSegmentIsAtLeastA48PtTarget() {
        compose.showLook { OverlayToggle(app.graph) }
        for (tag in listOf(TestIds.OVERLAY_OPTION_OFF, TestIds.OVERLAY_OPTION_SUN_SHADE)) {
            val size = compose.onNodeWithTag(tag, useUnmergedTree = true).fetchSemanticsNode().size
            // 2 px a pt.
            assertTrue("$tag is ${size.width} × ${size.height} px", size.width >= 96 && size.height >= 96)
        }
    }

    @Test
    fun theStatusCardShowsTheNoticeOnlyWhileThereIsOneAndNoLegend() {
        val graph = app.graph
        graph.camera.moveTo(Camera(LatLon(46.6863, 7.8632), 10.0))
        graph.overlay.onForeground()
        graph.overlay.setEnabled(true)
        compose.showLook { StatusCard(graph) }
        assertEquals(OverlayTexts.ZOOM_IN, graph.overlay.notice.value)
        assertTrue(shown(TestIds.OVERLAY_NOTICE))
        compose.onNodeWithTag(TestIds.OVERLAY_NOTICE, useUnmergedTree = true).fetchSemanticsNode().let { node ->
            assertEquals(OverlayTexts.ZOOM_IN, node.config.getOrNull(SemanticsProperties.Text)?.joinToString { it.text })
        }
        assertFalse("the legend is in the attribution card (VIEW-13)", shown(TestIds.OVERLAY_LEGEND))
        graph.overlay.setEnabled(false)
        compose.waitForIdle()
        assertFalse("no notice with Off", shown(TestIds.OVERLAY_NOTICE))
    }

    @Test
    fun theAttributionCardHoldsTheLegendWithItsShadeSwatchAndItsHatchedUnknownSwatch() {
        val activity = compose.showLook { AttributionCard(app.graph) }
        assertFalse(app.graph.overlay.enabled.value)
        assertTrue(shown(TestIds.OVERLAY_LEGEND))
        assertTrue(shown(TestIds.LEGEND_SHADE))
        assertTrue(shown(TestIds.LEGEND_UNKNOWN))
        assertTrue(share(activity, TestIds.LEGEND_SHADE_SWATCH, Palette.Shade) > 0.9)
        val swatch = compose.shot(activity, compose.onNodeWithTag(TestIds.LEGEND_UNKNOWN_SWATCH, useUnmergedTree = true)).all()
        val hatch = swatch.count { near(it, Palette.Hatch, 6) }
        val fog = swatch.count { near(it, Palette.Fog, 6) }
        assertTrue("stripes and ground: $hatch, $fog of ${swatch.size}", hatch > swatch.size / 10 && fog > swatch.size / 2)
    }
}
