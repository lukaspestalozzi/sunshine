package sunshine.app.ui.panel

import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Looper
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertTextEquals
import androidx.compose.ui.test.click
import androidx.compose.ui.test.hasAnyAncestor
import androidx.compose.ui.test.hasAnyChild
import androidx.compose.ui.test.hasAnyDescendant
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasScrollToIndexAction
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performCustomAccessibilityActionWithLabel
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.unit.dp
import androidx.test.core.app.ApplicationProvider
import java.time.Duration
import java.time.LocalDateTime
import java.time.ZoneId
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.android.controller.ActivityController
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import org.robolectric.shadows.ShadowNetworkCapabilities
import sunshine.app.AppGraph
import sunshine.app.testhook.SunshineSemantics
import sunshine.app.testhook.TestIds
import sunshine.app.ui.MainActivity
import sunshine.app.ui.SystemBack
import sunshine.app.ui.look.showLook
import sunshine.core.MINUTE_MS

/**
 * The information panel as the app shows it on a phone in portrait (INFO-3 to INFO-5, INFO-9):
 * the chips and `Now`, the date and clock dialogs, the time tape with its geometry, gestures and
 * accessibility, the details and their toggle, and the selected time at a launch, a return and a
 * change of zone.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(application = PanelApplication::class, qualifiers = "w400dp-h850dp-xhdpi")
class PanelTest {
    @get:Rule
    val compose: ComposeTestRule = createEmptyComposeRule()

    private val app: PanelApplication = ApplicationProvider.getApplicationContext()
    private val graph: AppGraph get() = app.graph
    private val zurich = ZoneId.of("Europe/Zurich")

    @Before
    fun online() {
        val manager = app.getSystemService(ConnectivityManager::class.java)
        val capabilities = ShadowNetworkCapabilities.newInstance()
        for (c in listOf(NetworkCapabilities.NET_CAPABILITY_INTERNET, NetworkCapabilities.NET_CAPABILITY_VALIDATED)) {
            shadowOf(capabilities).addCapability(c)
        }
        shadowOf(manager).setNetworkCapabilities(manager.activeNetwork, capabilities)
        SystemBack.optIn()
    }

    private fun launch(): ActivityController<MainActivity> =
        Robolectric.buildActivity(MainActivity::class.java).setup().also { compose.waitForIdle() }

    private fun at(local: String, zone: ZoneId = zurich): Long = LocalDateTime.parse(local).atZone(zone).toInstant().toEpochMilli()

    private fun node(id: String): SemanticsNode = compose.onNodeWithTag(id, useUnmergedTree = true).fetchSemanticsNode()

    private fun text(id: String) = compose.onNodeWithTag(id)

    private fun tags(): Set<String> = compose
        .onAllNodes(SemanticsMatcher.keyIsDefined(SemanticsProperties.TestTag), useUnmergedTree = true)
        .fetchSemanticsNodes()
        .map { it.config[SemanticsProperties.TestTag] }
        .toSet()

    private fun needleTime(): Long = node(TestIds.TIME_TAPE).config[SunshineSemantics.NeedleTime]

    private fun tap(id: String) {
        compose.onNodeWithTag(id).performClick()
        compose.waitForIdle()
    }

    /** The hours that the clock dialog's dial offers, read as step 116 reads them: its selectable numbers. */
    private fun dialHours(): Set<Int> = compose
        .onAllNodes(SemanticsMatcher.keyIsDefined(SemanticsProperties.Selected))
        .fetchSemanticsNodes()
        .filter { it.config.getOrNull(SemanticsProperties.Role) != Role.RadioButton }
        .mapNotNull { n ->
            val texts = (n.config.getOrNull(SemanticsProperties.ContentDescription) ?: emptyList()) +
                (n.config.getOrNull(SemanticsProperties.Text) ?: emptyList()).map { it.text }
            texts.firstNotNullOfOrNull { Regex("\\d+").find(it)?.value?.toInt() }
        }
        .toSet()

    // --- INFO-3, INFO-4: the panel and its chips ---------------------------------------------------

    @Test
    fun theLaunchShowsTheCurrentDateAndTimeInTheirOrder() {
        app.nowMs = at("2025-12-21T08:05:45")
        launch()
        text(TestIds.DATE_BUTTON).assertTextEquals("Sunday 21 Dec")
        text(TestIds.SELECTED_TIME).assertTextEquals("08:05")
        text(TestIds.NOW_BUTTON).assertTextEquals("Now")
        assertEquals(at("2025-12-21T08:05"), needleTime())
        val date = node(TestIds.DATE_BUTTON).boundsInRoot
        val time = node(TestIds.SELECTED_TIME).boundsInRoot
        val now = node(TestIds.NOW_BUTTON).boundsInRoot
        val tape = node(TestIds.TIME_TAPE).boundsInRoot
        val toggle = node(TestIds.DETAILS_TOGGLE).boundsInRoot
        assertTrue("date left of time", date.right <= time.left)
        assertTrue("time left of Now", time.right <= now.left)
        assertTrue("chips above the tape", date.bottom <= tape.top)
        assertTrue("tape above the footer", tape.bottom <= toggle.top)
        assertFalse(TestIds.DETAILS in tags())
        for (id in listOf(TestIds.DATE_BUTTON, TestIds.SELECTED_TIME, TestIds.NOW_BUTTON, TestIds.DETAILS_TOGGLE, TestIds.TIME_TAPE)) {
            val b = node(id).boundsInRoot
            assertTrue("$id is at least 48 × 48 dp: $b", b.width >= 96f && b.height >= 96f)
        }
    }

    @Test
    fun theDateChipShowsTheYearOfAnotherYearAndTheTimeChipTheOffsetOnADayWithAClockChange() {
        launch()
        graph.selection.select(at("2026-03-29T01:30"))
        compose.waitForIdle()
        text(TestIds.DATE_BUTTON).assertTextEquals("Sunday 29 Mar 2026")
        text(TestIds.SELECTED_TIME).assertTextEquals("01:30 UTC+1")
        assertEquals((0..23).filter { it != 2 }.map { it.toString() }, node(TestIds.TIME_TAPE).config[SunshineSemantics.HourLabels])
        assertEquals(276, node(TestIds.TIME_TAPE_STRIP).config[SunshineSemantics.Steps].size)
    }

    @Test
    fun theDateChipDropsTheYearAtNewYearWhileTheAppStaysInFront() {
        app.nowMs = at("2025-12-31T23:59")
        launch()
        graph.selection.select(at("2026-01-02T12:00"))
        compose.waitForIdle()
        text(TestIds.DATE_BUTTON).assertTextEquals("Friday 2 Jan 2026")
        app.nowMs = at("2026-01-01T00:00")
        shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMinutes(1))
        compose.waitForIdle()
        text(TestIds.DATE_BUTTON).assertTextEquals("Friday 2 Jan")
    }

    @Test
    fun nowSelectsTheCurrentMinuteAndNothingElseFollowsTheClock() {
        launch()
        app.nowMs += 90_000
        compose.waitForIdle()
        text(TestIds.SELECTED_TIME).assertTextEquals("12:00")
        tap(TestIds.NOW_BUTTON)
        text(TestIds.SELECTED_TIME).assertTextEquals("12:01")
        assertEquals(at("2025-12-21T12:01"), needleTime())
    }

    @Test
    fun aPanelLowerThanItsChipsNeedKeepsEveryChipWhole() {
        // A window in split screen (emulator round 9): the wide layout's panel is 148 dp wide and
        // lower than its chips need, wrapped onto rows; no chip is left out, `Now` included.
        app.nowMs = at("2025-12-21T08:05:45")
        var limit by mutableStateOf(1_000.dp)
        compose.showLook {
            Box(Modifier.width(148.dp).heightIn(max = limit)) { Panel(graph) }
        }
        val date = node(TestIds.DATE_BUTTON).boundsInRoot
        val time = node(TestIds.SELECTED_TIME).boundsInRoot
        val needed = node(TestIds.NOW_BUTTON).boundsInRoot.bottom - node(TestIds.SUN_PANEL).boundsInRoot.top + 16f
        assertTrue("the chips take more than one row: $date, $time", time.top >= date.bottom)

        limit = (needed / 2f - 0.5f).dp
        compose.waitForIdle()
        val panel = node(TestIds.SUN_PANEL).boundsInRoot
        assertEquals(needed - 1f, panel.height, 0.5f)
        assertEquals(date, node(TestIds.DATE_BUTTON).boundsInRoot)
        assertEquals(time, node(TestIds.SELECTED_TIME).boundsInRoot)
        // A chip that the row leaves out keeps the box of its last placement: what counts is that it is placed now.
        assertTrue("`Now` is placed", node(TestIds.NOW_BUTTON).layoutInfo.isPlaced)
        val now = node(TestIds.NOW_BUTTON).boundsInRoot
        val inside = now.left >= panel.left && now.right <= panel.right && now.top >= panel.top && now.bottom <= panel.bottom
        assertTrue("`Now` lies in the panel: $now in $panel", inside)
        assertTrue("`Now` is at least 48 × 48 dp: $now", now.width >= 96f && now.height >= 96f)
        text(TestIds.NOW_BUTTON).assertTextEquals("Now")
    }

    // --- INFO-4: the dialogs --------------------------------------------------------------------------

    @Test
    fun theDateDialogSetsThePickedDateAndKeepsTheWallClockTime() {
        launch()
        tap(TestIds.DATE_BUTTON)
        assertTrue(TestIds.DATE_DIALOG in tags())
        compose.onNodeWithText("Select date").assertExists()
        compose.onNodeWithText("December 19, 2025", substring = true).performClick()
        tap(TestIds.DATE_DIALOG_CANCEL)
        assertFalse(TestIds.DATE_DIALOG in tags())
        text(TestIds.DATE_BUTTON).assertTextEquals("Sunday 21 Dec")

        tap(TestIds.DATE_BUTTON)
        compose.onNodeWithText("December 20, 2025", substring = true).performClick()
        tap(TestIds.DATE_DIALOG_OK)
        assertFalse(TestIds.DATE_DIALOG in tags())
        text(TestIds.DATE_BUTTON).assertTextEquals("Saturday 20 Dec")
        text(TestIds.SELECTED_TIME).assertTextEquals("12:00")
        assertEquals(at("2025-12-20T12:00"), needleTime())
    }

    @Test
    fun theDateDialogOffersTheYears2000To2100() {
        launch()
        tap(TestIds.DATE_BUTTON)
        compose.onNode(hasClickAction() and hasAnyChild(hasText("December 2025")), useUnmergedTree = true).performClick()
        compose.waitForIdle()
        val years = compose.onNode(
            hasScrollToIndexAction() and hasAnyDescendant(hasText("Navigate to year", substring = true)),
            useUnmergedTree = true
        )
        years.performSemanticsAction(SemanticsActions.ScrollToIndex) { it(0) }
        compose.waitForIdle()
        compose.onNodeWithText("Navigate to year 2000").assertExists()
        assertEquals("no year before 2000", 0, compose.onAllNodesWithText("Navigate to year 1999").fetchSemanticsNodes().size)
        years.performSemanticsAction(SemanticsActions.ScrollToIndex) { it(2100 - 2000) }
        compose.waitForIdle()
        compose.onNodeWithText("Navigate to year 2100").assertExists()
        assertEquals("no year after 2100", 0, compose.onAllNodesWithText("Navigate to year 2101").fetchSemanticsNodes().size)
        compose.onNodeWithText("Navigate to year 2100").performClick()
        compose.waitForIdle()
        compose.onNodeWithText("December 31, 2100", substring = true).performClick()
        tap(TestIds.DATE_DIALOG_OK)
        text(TestIds.DATE_BUTTON).assertTextEquals("Friday 31 Dec 2100")
        text(TestIds.SELECTED_TIME).assertTextEquals("12:00")
    }

    @Test
    fun theClockDialogIs24HourAndOkOnAnUnchangedTimeKeepsTheInstant() {
        app.nowMs = at("2025-12-21T15:30")
        launch()
        tap(TestIds.SELECTED_TIME)
        assertTrue(TestIds.TIME_DIALOG in tags())
        compose.onNodeWithText("Select time").assertExists()
        assertEquals(0, compose.onAllNodesWithText("AM").fetchSemanticsNodes().size)
        assertEquals(0, compose.onAllNodesWithText("PM").fetchSemanticsNodes().size)
        assertEquals("the dial offers the hours 0 to 23", (0..23).toSet(), dialHours())
        tap(TestIds.TIME_DIALOG_OK)
        assertFalse(TestIds.TIME_DIALOG in tags())
        assertEquals(at("2025-12-21T15:30"), graph.selection.instant.value)

        tap(TestIds.SELECTED_TIME)
        compose.onNodeWithText("Keyboard").performClick()
        compose.waitForIdle()
        tap(TestIds.TIME_DIALOG_CANCEL)
        assertFalse(TestIds.TIME_DIALOG in tags())
        text(TestIds.SELECTED_TIME).assertTextEquals("15:30")
    }

    @Test
    @Config(fontScale = 2f)
    fun theClockDialogKeepsItsButtonsInsideAtTheLargestFontScale() {
        launch()
        tap(TestIds.SELECTED_TIME)
        val dialog = node(TestIds.TIME_DIALOG).boundsInWindow
        for (id in listOf(TestIds.TIME_DIALOG_CANCEL, TestIds.TIME_DIALOG_OK)) {
            val button = node(id).boundsInWindow
            assertTrue("$id has a width ($button)", button.width > 0f)
            assertTrue("$id lies inside the dialog ($button in $dialog)", button.left >= dialog.left && button.right <= dialog.right)
        }
        val ok = node(TestIds.TIME_DIALOG_OK).boundsInWindow
        val cancel = node(TestIds.TIME_DIALOG_CANCEL).boundsInWindow
        assertTrue("`OK` comes after `Cancel`", ok.left >= cancel.right || ok.top >= cancel.bottom)
        tap(TestIds.TIME_DIALOG_OK)
        assertFalse(TestIds.TIME_DIALOG in tags())
    }

    @Test
    fun theDialogsButtonsWrapWhenTheyDoNotFitOnOneLine() {
        assertEquals(listOf(listOf(0, 1, 2)), buttonLines(listOf(100, 80, 40), 236, 8))
        assertEquals(listOf(listOf(0), listOf(1, 2)), buttonLines(listOf(100, 80, 40), 235, 8))
        assertEquals(listOf(listOf(0), listOf(1, 2)), buttonLines(listOf(100, 80, 40), 128, 8))
        assertEquals(listOf(listOf(0), listOf(1), listOf(2)), buttonLines(listOf(100, 80, 40), 127, 8))
    }

    // --- INFO-5: the tape ------------------------------------------------------------------------------

    @Test
    fun theStripSpansTheDayAndTheTimeUnderTheNeedleIsAtTheNeedle() {
        launch()
        val strip = node(TestIds.TIME_TAPE_STRIP)
        val needle = node(TestIds.TIME_TAPE_NEEDLE)
        assertEquals("the whole day at 2 dp a minute", 1440 * 2 * 2, strip.size.width)
        val pxPerMs = strip.size.width.toDouble() / (24 * 60 * MINUTE_MS)
        val noonX = strip.positionInRoot.x + (needleTime() - at("2025-12-21T00:00")) * pxPerMs
        assertEquals(needle.boundsInRoot.center.x.toDouble(), noonX, 1.0)
        assertEquals(288, strip.config[SunshineSemantics.Steps].size)
        assertEquals((0..23).map { it.toString() }, node(TestIds.TIME_TAPE).config[SunshineSemantics.HourLabels])
    }

    @Test
    fun aDragToTheLeftMovesTheStripUnderTheFixedNeedleToALaterStep() {
        launch()
        val needle = node(TestIds.TIME_TAPE_NEEDLE).boundsInRoot
        val tapeTop = node(TestIds.TIME_TAPE).boundsInRoot.top
        val strip = node(TestIds.TIME_TAPE_STRIP).boundsInRoot
        val y = strip.center.y - tapeTop
        compose.onNodeWithTag(TestIds.TIME_TAPE).performTouchInput {
            down(Offset(centerX + 100f, y))
            repeat(10) { moveBy(Offset(-20f, 0f)) }
            // 200 px at 4 px a minute: 50 min later, held still before the finger lifts.
            advanceEventTime(200)
            moveBy(Offset(0f, 0f))
            advanceEventTime(200)
            up()
        }
        compose.waitForIdle()
        assertEquals(at("2025-12-21T12:50"), graph.selection.instant.value)
        assertEquals(at("2025-12-21T12:50"), needleTime())
        assertEquals(needle, node(TestIds.TIME_TAPE_NEEDLE).boundsInRoot)
        text(TestIds.SELECTED_TIME).assertTextEquals("12:50")
    }

    @Test
    fun theSelectedTimeChangesWhileTheFingerIsStillOnTheTape() {
        launch()
        val y = node(TestIds.TIME_TAPE_STRIP).boundsInRoot.center.y - node(TestIds.TIME_TAPE).boundsInRoot.top
        compose.onNodeWithTag(TestIds.TIME_TAPE).performTouchInput {
            down(Offset(centerX, y))
            repeat(5) { moveBy(Offset(20f, 0f)) }
        }
        compose.waitForIdle()
        assertEquals("100 px to the right: 25 min earlier", at("2025-12-21T11:35"), graph.selection.instant.value)
        compose.onNodeWithTag(TestIds.TIME_TAPE).performTouchInput {
            advanceEventTime(300)
            up()
        }
        compose.waitForIdle()
        assertEquals(at("2025-12-21T11:35"), needleTime())
    }

    @Test
    fun aFlingGlidesToALaterStep() {
        launch()
        val y = node(TestIds.TIME_TAPE_STRIP).boundsInRoot.center.y - node(TestIds.TIME_TAPE).boundsInRoot.top
        compose.onNodeWithTag(TestIds.TIME_TAPE).performTouchInput {
            down(Offset(centerX + 150f, y))
            repeat(6) { moveBy(Offset(-50f, 0f), delayMillis = 16) }
            up()
        }
        compose.waitForIdle()
        val selected = graph.selection.instant.value
        assertTrue(
            "further than the drag of 300 px (75 min): ${(selected - at("2025-12-21T12:00")) / MINUTE_MS} min",
            selected > at("2025-12-21T13:15")
        )
        assertEquals("on a step", 0L, (selected - at("2025-12-21T00:00")) % (5 * MINUTE_MS))
        assertEquals(selected, needleTime())
    }

    @Test
    fun aTapSelectsTheStepNearestTheTappedPoint() {
        launch()
        val tape = node(TestIds.TIME_TAPE).boundsInRoot
        val needle = node(TestIds.TIME_TAPE_NEEDLE).boundsInRoot.center.x - tape.left
        val y = node(TestIds.TIME_TAPE_STRIP).boundsInRoot.center.y - tape.top
        // 11 min right of the needle at 4 px a minute.
        compose.onNodeWithTag(TestIds.TIME_TAPE).performTouchInput { click(Offset(needle + 44f, y)) }
        compose.waitForIdle()
        assertEquals(at("2025-12-21T12:10"), graph.selection.instant.value)
        assertEquals(at("2025-12-21T12:10"), needleTime())
    }

    @OptIn(ExperimentalTestApi::class)
    @Test
    fun theTapeIsTheAdjustableControlTimelineWithEarlierAndLater() {
        launch()
        val config = node(TestIds.TIME_TAPE).config
        assertEquals(listOf("Timeline"), config[SemanticsProperties.ContentDescription])
        assertEquals("12:00", config[SemanticsProperties.StateDescription])
        assertNotNull(config.getOrNull(SemanticsProperties.ProgressBarRangeInfo))
        assertNotNull(config.getOrNull(SemanticsActions.SetProgress))
        assertEquals(listOf("Earlier", "Later"), config[SemanticsActions.CustomActions].map { it.label })
        assertEquals(null, node(TestIds.TIME_TAPE_NEEDLE).config.getOrNull(SemanticsProperties.ContentDescription))

        compose.onNodeWithTag(TestIds.TIME_TAPE).performCustomAccessibilityActionWithLabel("Later")
        compose.waitForIdle()
        assertEquals("12:05", node(TestIds.TIME_TAPE).config[SemanticsProperties.StateDescription])
        text(TestIds.SELECTED_TIME).assertTextEquals("12:05")
        repeat(2) {
            compose.onNodeWithTag(TestIds.TIME_TAPE).performCustomAccessibilityActionWithLabel("Earlier")
            compose.waitForIdle()
        }
        assertEquals("11:55", node(TestIds.TIME_TAPE).config[SemanticsProperties.StateDescription])
        assertEquals(at("2025-12-21T11:55"), needleTime())
    }

    // --- INFO-9: the details -----------------------------------------------------------------------------

    @Test
    fun theToggleShowsTheDetailsBelowTheFooterAndRemembersIt() {
        launch()
        val toggle = node(TestIds.DETAILS_TOGGLE)
        assertEquals(listOf("Show details"), toggle.config[SemanticsProperties.ContentDescription])
        text(TestIds.DETAILS_TOGGLE).assertTextEquals("Details", includeEditableText = false)
        tap(TestIds.DETAILS_TOGGLE)
        assertTrue(graph.settings.values.value.detailsExpanded)
        assertTrue(TestIds.DETAILS in tags())
        assertFalse(TestIds.DETAILS_WHOLE_DAY in tags())
        assertTrue(node(TestIds.DETAILS_TOGGLE).boundsInRoot.bottom <= node(TestIds.DETAILS).boundsInRoot.top)
        compose.onNodeWithTag(TestIds.DETAILS_TIME_ZONE, useUnmergedTree = true).assertExists()
        assertEquals(listOf("Time zone", "Europe/Zurich"), texts(TestIds.DETAILS_TIME_ZONE))
        tap(TestIds.DETAILS_TOGGLE)
        assertFalse(graph.settings.values.value.detailsExpanded)
        assertFalse(TestIds.DETAILS in tags())
    }

    private fun texts(id: String): List<String> = compose
        .onAllNodes(SemanticsMatcher.keyIsDefined(SemanticsProperties.Text) and hasAnyAncestor(hasTestTag(id)), useUnmergedTree = true)
        .fetchSemanticsNodes()
        .flatMap { n -> n.config[SemanticsProperties.Text].map { it.text } }

    // --- CLOCK-1, INFO-4, VIEW-5: a return, a change of zone and a launch ------------------------------------

    @Test
    fun aReturnKeepsTheTimeAndTakesTheDevicesNewZone() {
        val activity = launch()
        app.deviceZone = ZoneId.of("America/New_York")
        compose.waitForIdle()
        text(TestIds.SELECTED_TIME).assertTextEquals("12:00")
        activity.pause().stop()
        app.nowMs += 60 * 60_000
        activity.start().resume()
        compose.waitForIdle()
        text(TestIds.SELECTED_TIME).assertTextEquals("06:00")
        assertEquals(at("2025-12-21T12:00"), graph.selection.instant.value)
    }

    @Test
    fun aStartAfterBackOnTheMapIsALaunchWithTheCurrentTime() {
        val first = launch()
        graph.selection.selectTime(15, 0)
        compose.waitForIdle()
        SystemBack.press(first.get())
        assertTrue(first.get().isFinishing)
        first.pause().stop().destroy()
        app.nowMs += 2 * 60_000
        launch()
        text(TestIds.SELECTED_TIME).assertTextEquals("12:02")
    }

    @Test
    fun aRestoreAfterTheProcessEndedKeepsTheSelectedTime() {
        val first = launch()
        graph.selection.selectTime(15, 0)
        compose.waitForIdle()
        val state = android.os.Bundle()
        first.saveInstanceState(state).pause().stop().destroy()
        app.endProcess()
        app.nowMs += 60 * 60_000
        Robolectric.buildActivity(MainActivity::class.java).setup(state)
        compose.waitForIdle()
        text(TestIds.SELECTED_TIME).assertTextEquals("15:00")
    }
}
