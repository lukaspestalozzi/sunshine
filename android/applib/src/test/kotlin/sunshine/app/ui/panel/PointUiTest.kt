package sunshine.app.ui.panel

import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.test.core.app.ApplicationProvider
import java.time.LocalDateTime
import java.time.ZoneId
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import sunshine.app.AppGraph
import sunshine.app.data.StoredSettings
import sunshine.app.data.storeSettings
import sunshine.app.platform.runMainUntil
import sunshine.app.testhook.SunshineSemantics
import sunshine.app.testhook.SunshineValues
import sunshine.app.testhook.TestIds
import sunshine.app.ui.MainActivity
import sunshine.core.AZIMUTHS
import sunshine.core.Camera
import sunshine.core.Horizon
import sunshine.core.LatLon
import sunshine.core.SunPosition
import sunshine.core.horizonOf

/**
 * The crosshair's sunshine as the app shows it on a phone in portrait (INFO-6, INFO-7, INFO-8,
 * INFO-10): the badge, the headline, the strip and its progress, the sun line and its symbol, for
 * a stated horizon of the crosshair (STEPS 4.3) and a stated sun (step 202).
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(application = PanelApplication::class, qualifiers = "w400dp-h850dp-xhdpi")
class PointUiTest {
    @get:Rule
    val compose: ComposeTestRule = createEmptyComposeRule()

    private val app: PanelApplication = ApplicationProvider.getApplicationContext()
    private val graph: AppGraph get() = app.graph
    private val interlaken = Camera(LatLon(46.6863, 7.8632), 12.0)
    private val zurich = ZoneId.of("Europe/Zurich")

    private fun at(local: String): Long = LocalDateTime.parse(local).atZone(zurich).toInstant().toEpochMilli()

    /**
     * Launches the app at Interlaken with the horizon there stated as [horizon], and waits until the
     * headline is computed. The wait runs the main looper itself: under `waitUntil` a job's result
     * posted after the screen had settled stayed in the looper for the whole 10 s (CI run
     * 50099401462; reproduced with one compute thread).
     */
    private fun launch(horizon: Horizon, sun: SunPosition? = null) {
        storeSettings(app.platform.storage, StoredSettings(lastView = interlaken, hintDismissed = true))
        graph.overrides.stateHorizon(interlaken.center, horizon)
        graph.overrides.sun = sun
        Robolectric.buildActivity(MainActivity::class.java).setup()
        runMainUntil { graph.point.periods.value != null }
        compose.waitForIdle()
    }

    private fun node(id: String): SemanticsNode = compose.onNodeWithTag(id, useUnmergedTree = true).fetchSemanticsNode()

    private fun texts(node: SemanticsNode): String = (listOf(node) + node.children.flatMap { listOf(it) + it.children })
        .flatMap { n -> n.config.getOrNull(SemanticsProperties.Text)?.map { it.text } ?: emptyList() }
        .joinToString(" ")

    private fun stepAt(local: String): String =
        node(TestIds.TIME_TAPE_STRIP).config[SunshineSemantics.Steps].last { it.startMs <= at(local) }.state

    private fun box(id: String): Rect = node(id).boundsInRoot

    @After
    fun normalText() = RuntimeEnvironment.setFontScale(1f)

    @Test
    fun onAPlainEverythingSaysSun() {
        launch(horizonOf(listOf(0.0 to 0.0)))
        assertEquals("Sun", texts(node(TestIds.SUN_STATE)))
        assertEquals(SunshineValues.SUN, node(TestIds.SUN_STATE).config[SunshineSemantics.State])
        assertTrue(
            texts(node(TestIds.SUNSHINE_HEADLINE)),
            Regex("Sunshine \\d\\d:\\d\\d–\\d\\d:\\d\\d").matches(texts(node(TestIds.SUNSHINE_HEADLINE)))
        )
        assertEquals(SunshineValues.SUN, stepAt("2025-12-21T12:00"))
        assertEquals(SunshineValues.NIGHT, stepAt("2025-12-21T02:00"))
        assertEquals("100 %", texts(node(TestIds.TAPE_PROGRESS)))
        assertEquals(SunshineValues.SOLID, node(TestIds.SUN_LINE).config[SunshineSemantics.Style])
        assertEquals(SunshineValues.SUN, node(TestIds.SUN_SYMBOL).config[SunshineSemantics.Fill])
    }

    @Test
    fun behindAHighHorizonTheBadgeIsShadeTheLineDashedAndTheSymbolEmpty() {
        launch(horizonOf(listOf(0.0 to 80.0)))
        assertEquals("Shade", texts(node(TestIds.SUN_STATE)))
        assertEquals("Sunshine none this day", texts(node(TestIds.SUNSHINE_HEADLINE)))
        assertEquals(SunshineValues.SHADE, stepAt("2025-12-21T12:00"))
        assertEquals(SunshineValues.DASHED, node(TestIds.SUN_LINE).config[SunshineSemantics.Style])
        assertEquals(SunshineValues.EMPTY, node(TestIds.SUN_SYMBOL).config[SunshineSemantics.Fill])
    }

    @Test
    fun betweenTheBoundsTheBadgeIsUnknownTheLineDottedAndTheSymbolHatched() {
        launch(Horizon(FloatArray(AZIMUTHS) { -1f }, FloatArray(AZIMUTHS) { 80f }))
        assertEquals("Unknown", texts(node(TestIds.SUN_STATE)))
        assertEquals("Sunshine unknown", texts(node(TestIds.SUNSHINE_HEADLINE)))
        assertEquals(SunshineValues.UNKNOWN, stepAt("2025-12-21T12:00"))
        assertEquals(SunshineValues.DOTTED, node(TestIds.SUN_LINE).config[SunshineSemantics.Style])
        assertEquals(SunshineValues.HATCHED, node(TestIds.SUN_SYMBOL).config[SunshineSemantics.Fill])
    }

    @Test
    fun theBadgeKeepsItsBoundsFromSunToNightAndBack() {
        launch(horizonOf(listOf(0.0 to 0.0)))
        val sun = box(TestIds.SUN_STATE)
        graph.selection.select(at("2025-12-21T02:00"))
        compose.waitForIdle()
        assertEquals("Night", texts(node(TestIds.SUN_STATE)))
        assertEquals(SunshineValues.NIGHT, node(TestIds.SUN_SYMBOL).config[SunshineSemantics.Fill])
        assertEquals(sun, box(TestIds.SUN_STATE))
        graph.selection.select(at("2025-12-21T12:00"))
        compose.waitForIdle()
        assertEquals("Sun", texts(node(TestIds.SUN_STATE)))
        assertEquals(sun, box(TestIds.SUN_STATE))
    }

    @Test
    fun theSunLineIsTwoNinthsOfTheShorterSideTowardsTheSunAndStopsBeforeThePanel() {
        launch(horizonOf(listOf(0.0 to 0.0)), SunPosition(90.0, 20.0))
        val line = node(TestIds.SUN_LINE)
        assertEquals(90.0, line.config[SunshineSemantics.Azimuth], 1e-9)
        assertEquals(400.0 * 2 / 9, line.config[SunshineSemantics.Length], 0.5)
        val crosshair = box(TestIds.CROSSHAIR)
        assertTrue(box(TestIds.SUN_SYMBOL).left > crosshair.right)
        graph.overrides.sun = SunPosition(180.0, 20.0)
        graph.selection.select(at("2025-12-21T12:05"))
        compose.waitForIdle()
        val panel = box(TestIds.SUN_PANEL)
        assertTrue("${box(TestIds.SUN_SYMBOL)} above $panel", box(TestIds.SUN_SYMBOL).bottom <= panel.top)
        assertTrue("${box(TestIds.SUN_LINE)} above $panel", box(TestIds.SUN_LINE).bottom <= panel.top)
        assertTrue(box(TestIds.SUN_SYMBOL).top > crosshair.bottom)
    }

    @Test
    fun atNormalTextTheHeadlineStandsBesideTheBadge() {
        launch(horizonOf(listOf(0.0 to 0.0)))
        val badge = box(TestIds.SUN_STATE)
        val headline = box(TestIds.SUNSHINE_HEADLINE)
        assertTrue("$headline beside $badge", headline.left >= badge.right && headline.top < badge.bottom && headline.bottom > badge.top)
    }

    @Test
    fun atTwiceTheTextSizeAHeadlineWithOffsetsGoesUnderTheBadgeAndFitsInThePanel() {
        // INFO-8's scenario: New York on the day its clocks go forward, two periods with offsets.
        RuntimeEnvironment.setFontScale(2f)
        val newYork = ZoneId.of("America/New_York")
        app.deviceZone = newYork
        app.nowMs = LocalDateTime.parse("2025-03-09T01:00").atZone(newYork).toInstant().toEpochMilli()
        val angles = FloatArray(AZIMUTHS) { if (it in 680..760) 80f else -1f }
        launch(Horizon(angles, angles.copyOf()))
        val headline = node(TestIds.SUNSHINE_HEADLINE)
        assertTrue(texts(headline), Regex("Sunshine .*UTC-4.*, .*").matches(texts(headline)))
        val badge = box(TestIds.SUN_STATE)
        val inside = headline.boundsInRoot
        assertTrue("$inside under $badge", inside.top >= badge.bottom)
        var scroller = headline.parent
        while (scroller != null && scroller.config.getOrNull(SemanticsProperties.VerticalScrollAxisRange) == null) {
            scroller = scroller.parent
        }
        val view = scroller?.boundsInRoot ?: error("the headline is in no scrolling column")
        assertTrue(
            "$inside inside $view",
            inside.left >= view.left && inside.top >= view.top && inside.right <= view.right && inside.bottom <= view.bottom
        )
    }
}
