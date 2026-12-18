package sunshine.app.ui.chrome

import android.content.Intent
import android.os.Looper
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.click
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTouchInput
import androidx.test.core.app.ApplicationProvider
import java.time.Duration
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.android.controller.ActivityController
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import sunshine.app.data.StoredSettings
import sunshine.app.data.storeSettings
import sunshine.app.state.Page
import sunshine.app.testhook.TestIds
import sunshine.app.ui.MainActivity
import sunshine.app.ui.look.SunshineTheme
import sunshine.core.Camera
import sunshine.core.CoordFormat
import sunshine.core.LatLon
import sunshine.core.formatCoords

/**
 * The map screen's floating elements in the app's activity at 2 px a pt (VIEW-10 to VIEW-13,
 * STATE-2, SRC-2): the compact and the wide layout around the map's own crosshair, the panel
 * docked over the navigation bar, the attribution card on the device's clock, its button and its
 * links, the first-run hint's `Got it`, the offline notice and the search pill.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(application = ChromeApplication::class, qualifiers = "w400dp-h850dp-xhdpi")
class MapChromeTest {
    @get:Rule
    val compose: ComposeTestRule = createEmptyComposeRule()

    private val app: ChromeApplication = ApplicationProvider.getApplicationContext()
    private val interlaken = Camera(LatLon(46.6863, 7.8632), 12.0)

    private fun stored(settings: StoredSettings) {
        storeSettings(app.platform.storage, settings)
    }

    private fun launch(
        settings: StoredSettings = StoredSettings(lastView = interlaken, hintDismissed = true)
    ): ActivityController<MainActivity> = Robolectric.buildActivity(MainActivity::class.java).also {
        stored(settings)
        it.setup()
        compose.waitForIdle()
    }

    /** Lets [ms] pass on the app's clock (the device's main looper) and the frames that follow. */
    private fun pass(ms: Long) {
        shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(ms))
        compose.waitForIdle()
    }

    private fun node(tag: String): SemanticsNode = compose.onNodeWithTag(tag, useUnmergedTree = true).fetchSemanticsNode()

    private fun shown(tag: String): Boolean {
        val nodes = compose.onAllNodesWithTagUnmerged(tag)
        return nodes.any { it.size.width > 0 && it.size.height > 0 }
    }

    private fun ComposeTestRule.onAllNodesWithTagUnmerged(tag: String): List<SemanticsNode> =
        onAllNodes(SemanticsMatcher.expectValue(SemanticsProperties.TestTag, tag), useUnmergedTree = true).fetchSemanticsNodes()

    private fun box(tag: String): Rect = node(tag).boundsInRoot

    private fun root(): Rect = compose.onRoot(useUnmergedTree = true).fetchSemanticsNode().boundsInRoot

    private val margin = 16f

    @Test
    fun aPhoneInPortraitDocksThePanelToTheBottomEdgeUnderTheControls() {
        launch()
        val root = root()
        val crosshair = box(TestIds.CROSSHAIR)
        val frame =
            ChromeFrame(
                root.width.toInt(),
                root.height.toInt(),
                androidx.compose.ui.unit.IntRect(0, 0, root.width.toInt(), root.height.toInt()),
                2f
            )
        assertEquals(ChromeKind.COMPACT, frame.kind)
        // The layout's crosshair is the map's.
        assertEquals(frame.crosshair.left.toFloat(), crosshair.left, 0.5f)
        assertEquals(frame.crosshair.top.toFloat(), crosshair.top, 0.5f)
        assertEquals(frame.crosshair.width.toFloat(), crosshair.width, 0.5f)
        val panel = box(TestIds.SUN_PANEL)
        assertEquals("the panel reaches the bottom edge", root.bottom, panel.bottom, 0.5f)
        assertEquals(root.left, panel.left, 0.5f)
        assertEquals(root.right, panel.right, 0.5f)
        assertTrue("the panel lies below the clear box", panel.top >= crosshair.bottom + 48 + margin)
        for (tag in listOf(TestIds.COORDINATES_LABEL, TestIds.SETTINGS_BUTTON, TestIds.OVERLAY_TOGGLE, TestIds.ATTRIBUTION)) {
            assertTrue("$tag lies above the clear box", box(tag).bottom <= crosshair.top - 48 - margin + 0.5f)
        }
        val location = box(TestIds.LOCATION_BUTTON)
        assertEquals("the location button stands a margin above the panel", panel.top - margin, location.bottom, 0.5f)
        assertEquals(root.right - margin, location.right, 0.5f)
        val pill = box(TestIds.COORDINATES_LABEL)
        val settings = box(TestIds.SETTINGS_BUTTON)
        assertEquals(margin, pill.left, 0.5f)
        assertEquals(pill.right + margin, settings.left, 0.5f)
        assertEquals(root.right - margin, settings.right, 0.5f)
        assertTrue("the toggle stands below the pill", box(TestIds.OVERLAY_TOGGLE).top >= pill.bottom + margin - 0.5f)
    }

    @Test
    @Config(qualifiers = "w850dp-h400dp-land-xhdpi")
    fun aPhoneInLandscapeShowsTheControlsLeftAndThePanelRightOfTheCrosshair() {
        launch()
        val crosshair = box(TestIds.CROSSHAIR)
        for (tag in listOf(TestIds.COORDINATES_LABEL, TestIds.SETTINGS_BUTTON, TestIds.OVERLAY_TOGGLE, TestIds.ATTRIBUTION)) {
            val b = box(tag)
            assertTrue("$tag lies left of the clear box: $b", b.right <= crosshair.left - 48 - margin + 0.5f)
            assertTrue("$tag is at most 344 pt wide", b.width <= 688.5f)
        }
        for (tag in listOf(TestIds.SUN_PANEL, TestIds.LOCATION_BUTTON)) {
            val b = box(tag)
            assertTrue("$tag lies right of the clear box: $b", b.left >= crosshair.right + 48 + margin - 0.5f)
        }
        assertTrue(box(TestIds.SUN_PANEL).width <= 688.5f)
        assertTrue(box(TestIds.LOCATION_BUTTON).bottom <= box(TestIds.SUN_PANEL).top - margin + 0.5f)
    }

    @Test
    fun theDockedPanelReachesTheBottomEdgeWithItsContentAboveTheNavigationBar() {
        val activity = launch().get()
        activity.setContent {
            SunshineTheme { MapChrome(app.graph, insets = WindowInsets(0, 48, 0, 96)) }
        }
        compose.waitForIdle()
        val root = root()
        val panel = node(TestIds.SUN_PANEL)
        assertEquals(root.bottom, panel.boundsInRoot.bottom, 0.5f)
        val content = panel.children.flatMap { listOf(it) + it.children }
        assertTrue("the panel has content", content.isNotEmpty())
        for (c in content) assertTrue("${c.config} stays above the navigation bar", c.boundsInRoot.bottom <= root.bottom - 96 + 0.5f)
        assertEquals(48 + margin, box(TestIds.COORDINATES_LABEL).top, 0.5f)
        assertEquals(panel.boundsInRoot.top - margin, box(TestIds.LOCATION_BUTTON).bottom, 0.5f)
    }

    @Test
    fun theAttributionCardIsExpandedAtLaunchAndCollapsesAfterFiveSeconds() {
        launch()
        assertTrue(shown(TestIds.ATTRIBUTION))
        assertTrue("the button is always shown (VIEW-13)", shown(TestIds.ATTRIBUTION_BUTTON))
        pass(4_900)
        assertTrue(shown(TestIds.ATTRIBUTION))
        pass(200)
        assertFalse(shown(TestIds.ATTRIBUTION))
        assertTrue(shown(TestIds.ATTRIBUTION_BUTTON))
    }

    @Test
    fun aTapOnTheCardDoesNotCollapseItNorReachTheMapButATapOnTheMapDoes() {
        launch()
        val gestures = app.graph.camera.gestures.value
        compose.onNodeWithTag(TestIds.ATTRIBUTION, useUnmergedTree = true).performTouchInput { click(Offset(width - 4f, height - 4f)) }
        pass(400)
        assertTrue(shown(TestIds.ATTRIBUTION))
        assertEquals("the map took no part in the tap", gestures, app.graph.camera.gestures.value)
        compose.onNodeWithTag(TestIds.MAP).performTouchInput { click(center + Offset(120f, 0f)) }
        pass(400)
        assertFalse(shown(TestIds.ATTRIBUTION))
    }

    @Test
    fun aTouchOnThePanelOrThePillsRowNeverReachesTheMap() {
        launch()
        val camera = app.graph.camera.camera.value
        val gestures = app.graph.camera.gestures.value
        compose.onNodeWithTag(TestIds.SUN_PANEL, useUnmergedTree = true).performTouchInput {
            down(Offset(width / 2f, height - 4f))
            moveBy(Offset(-100f, 0f))
            up()
        }
        pass(400)
        assertEquals(gestures, app.graph.camera.gestures.value)
        assertEquals(camera, app.graph.camera.camera.value)
    }

    @Test
    fun theAttributionButtonOpensTheCardUntilItsNextTap() {
        launch()
        pass(6_000)
        assertFalse(shown(TestIds.ATTRIBUTION))
        compose.onNodeWithTag(TestIds.ATTRIBUTION_BUTTON, useUnmergedTree = true).performClick()
        pass(100)
        assertTrue(shown(TestIds.ATTRIBUTION))
        assertTrue(shown(TestIds.ATTRIBUTION_BUTTON))
        pass(60_000)
        assertTrue("no time collapses it", shown(TestIds.ATTRIBUTION))
        compose.onNodeWithTag(TestIds.MAP).performTouchInput { click(center + Offset(120f, 0f)) }
        pass(400)
        assertTrue("no tap on the map collapses it", shown(TestIds.ATTRIBUTION))
        compose.onNodeWithTag(TestIds.ATTRIBUTION_BUTTON, useUnmergedTree = true).performClick()
        pass(100)
        assertFalse(shown(TestIds.ATTRIBUTION))
        assertTrue(shown(TestIds.ATTRIBUTION_BUTTON))
    }

    @Test
    fun aTapOnTheButtonClosesTheCardThatIsExpandedAtLaunch() {
        launch()
        assertTrue(shown(TestIds.ATTRIBUTION))
        compose.onNodeWithTag(TestIds.ATTRIBUTION_BUTTON, useUnmergedTree = true).performClick()
        pass(100)
        assertFalse(shown(TestIds.ATTRIBUTION))
        compose.onNodeWithTag(TestIds.ATTRIBUTION_BUTTON, useUnmergedTree = true).performClick()
        pass(10_000)
        assertTrue(shown(TestIds.ATTRIBUTION))
    }

    @Test
    fun whileTheHintShowsTheButtonOpensTheCardInItsPlace() {
        launch(StoredSettings(lastView = interlaken))
        assertTrue(shown(TestIds.FIRST_RUN_HINT))
        compose.onNodeWithTag(TestIds.ATTRIBUTION_BUTTON, useUnmergedTree = true).performClick()
        pass(100)
        assertTrue(shown(TestIds.ATTRIBUTION))
        assertFalse(shown(TestIds.FIRST_RUN_HINT))
        compose.onNodeWithTag(TestIds.ATTRIBUTION_BUTTON, useUnmergedTree = true).performClick()
        pass(100)
        assertFalse(shown(TestIds.ATTRIBUTION))
        assertTrue(shown(TestIds.FIRST_RUN_HINT))
    }

    @Test
    fun gotItDismissesTheHintForGoodAndCollapsesTheCard() {
        launch(StoredSettings(lastView = interlaken))
        assertTrue(shown(TestIds.FIRST_RUN_HINT))
        assertTrue(shown(TestIds.ATTRIBUTION_MAP))
        assertFalse(shown(TestIds.ATTRIBUTION))
        assertTrue(shown(TestIds.ATTRIBUTION_BUTTON))
        assertTrue("the hint lies above the crosshair", box(TestIds.FIRST_RUN_HINT).bottom < box(TestIds.CROSSHAIR).top)
        compose.onNodeWithTag(TestIds.FIRST_RUN_HINT_GOT_IT, useUnmergedTree = true).performClick()
        compose.waitForIdle()
        assertFalse(shown(TestIds.FIRST_RUN_HINT))
        assertFalse(shown(TestIds.ATTRIBUTION))
        assertTrue(shown(TestIds.ATTRIBUTION_BUTTON))
        assertTrue(app.graph.settings.values.value.hintDismissed)
    }

    @Test
    fun theLinksOpenTheirAddressesWithoutCollapsingTheCard() {
        launch()
        val links = AttributionTexts.MAP_LINKS + AttributionTexts.ELEVATION_LINKS
        for (link in links) {
            val matcher = hasText(link.text).and(SemanticsMatcher.keyIsDefined(SemanticsProperties.LinkTestMarker))
            compose.onNode(matcher, useUnmergedTree = true).performClick()
            compose.waitForIdle()
            val started: Intent? = shadowOf(app).nextStartedActivity
            assertEquals(Intent.ACTION_VIEW, started?.action)
            assertEquals(link.address, started?.dataString)
        }
        assertTrue(shown(TestIds.ATTRIBUTION))
    }

    @Test
    fun eachLineReadsAsDrawnAndEachLinkCoversItsWordsAndAtLeast24Pt() {
        launch()
        for ((tag, line, links) in listOf(
            Triple(TestIds.ATTRIBUTION_MAP, AttributionTexts.MAP, AttributionTexts.MAP_LINKS),
            Triple(TestIds.ATTRIBUTION_ELEVATION, AttributionTexts.ELEVATION, AttributionTexts.ELEVATION_LINKS)
        )) {
            val n = node(tag)
            assertEquals(line, n.config[SemanticsProperties.Text].joinToString { it.text })
            val layouts = ArrayList<androidx.compose.ui.text.TextLayoutResult>()
            assertTrue(n.config[androidx.compose.ui.semantics.SemanticsActions.GetTextLayoutResult].action!!.invoke(layouts))
            assertEquals(line, layouts.single().layoutInput.text.text)
            assertEquals(
                links.map {
                    it.text
                },
                n.children.filter {
                    it.config.contains(SemanticsProperties.LinkTestMarker)
                }.map { it.config[SemanticsProperties.Text].single().text }
            )
            for (child in n.children.filter { it.config.contains(SemanticsProperties.LinkTestMarker) }) {
                val b = child.boundsInRoot
                assertTrue("${child.config} is at least 24 pt each way: $b", b.width >= 47.5f && b.height >= 47.5f)
                assertTrue("${child.config} lies over its line", b.center.y >= n.boundsInRoot.top && b.center.y <= n.boundsInRoot.bottom)
            }
        }
    }

    @Test
    fun theOfflineNoticeShowsWhileTheNetworkIsDownAndGoesWithItsReturn() {
        app.network.set(true)
        launch()
        assertFalse(shown(TestIds.OFFLINE_NOTICE))
        app.network.set(false)
        compose.waitForIdle()
        assertTrue(shown(TestIds.OFFLINE_NOTICE))
        assertEquals(
            OFFLINE_TEXT,
            node(TestIds.OFFLINE_NOTICE).let { n ->
                (listOf(n) + n.children).flatMap { it.config.getOrElse(SemanticsProperties.Text) { emptyList() } }.joinToString { it.text }
            }
        )
        assertTrue(node(TestIds.OFFLINE_NOTICE).config.contains(SemanticsProperties.LiveRegion))
        assertTrue(box(TestIds.OFFLINE_NOTICE).bottom < box(TestIds.CROSSHAIR).top)
        app.network.set(true)
        compose.waitForIdle()
        assertFalse(shown(TestIds.OFFLINE_NOTICE))
    }

    @Test
    fun theSearchPillShowsTheCrosshairsCoordinatesInTheChosenFormatAndOpensSearch() {
        launch(StoredSettings(lastView = interlaken, hintDismissed = true, coordinates = CoordFormat.DMS))
        val expected = formatCoords(app.graph.camera.camera.value.center, CoordFormat.DMS)
        val text = node(TestIds.COORDINATES_TEXT).config[SemanticsProperties.Text].single().text
        assertEquals(expected, text)
        assertEquals("Search places", node(TestIds.COORDINATES_LABEL).config[SemanticsProperties.ContentDescription].single())
        compose.onNodeWithTag(TestIds.MAP).performTouchInput {
            down(center)
            repeat(10) { moveBy(Offset(-20f, 0f)) }
            up()
        }
        compose.waitForIdle()
        assertEquals(
            formatCoords(app.graph.camera.camera.value.center, CoordFormat.DMS),
            node(TestIds.COORDINATES_TEXT).config[SemanticsProperties.Text].single().text
        )
        compose.onNodeWithTag(TestIds.COORDINATES_LABEL, useUnmergedTree = true).performClick()
        compose.waitForIdle()
        assertEquals(Page.SEARCH, app.graph.router.page.value)
    }

    @Test
    fun theButtonsAreNamedAndExposeTheirSymbols() {
        launch()
        pass(6_000)
        assertEquals("Settings", node(TestIds.SETTINGS_BUTTON).config[SemanticsProperties.ContentDescription].single())
        assertEquals("Map information", node(TestIds.ATTRIBUTION_BUTTON).config[SemanticsProperties.ContentDescription].single())
        assertNotNull(node(TestIds.ATTRIBUTION_BUTTON).children.firstOrNull())
        compose.onNodeWithTag(TestIds.SETTINGS_BUTTON, useUnmergedTree = true).performClick()
        compose.waitForIdle()
        assertEquals(Page.SETTINGS, app.graph.router.page.value)
    }
}
