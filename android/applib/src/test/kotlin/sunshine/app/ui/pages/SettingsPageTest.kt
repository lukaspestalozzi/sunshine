package sunshine.app.ui.pages

import android.content.Intent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsNodeInteraction
import androidx.compose.ui.test.assertIsNotSelected
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTouchInput
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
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
import sunshine.app.AppGraph
import sunshine.app.SunshineApplication
import sunshine.app.data.Resolution
import sunshine.app.data.SettingsFormat
import sunshine.app.data.ShadeResolution
import sunshine.app.data.StartAt
import sunshine.app.state.Dialog
import sunshine.app.state.Page
import sunshine.app.testhook.TestIds
import sunshine.app.ui.MainActivity
import sunshine.app.ui.SystemBack
import sunshine.core.CoordFormat

/**
 * The `Settings` page, its choice dialogs, `Custom resolution` and About (CFG-1, CFG-2, CFG-3,
 * OVL-9, POS-2), in the app's shell as the app launches it.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(application = SunshineApplication::class, qualifiers = "w400dp-h850dp-xhdpi")
class SettingsPageTest {
    @get:Rule
    val compose: ComposeTestRule = createEmptyComposeRule()

    private val app: SunshineApplication = ApplicationProvider.getApplicationContext()
    private val graph: AppGraph get() = app.graph

    @Before
    fun optIn() = SystemBack.optIn()

    private fun launch(): ActivityController<MainActivity> =
        Robolectric.buildActivity(MainActivity::class.java).setup().also { compose.waitForIdle() }

    private fun node(id: String): SemanticsNodeInteraction = compose.onNodeWithTag(id, useUnmergedTree = true)

    private fun shown(id: String): Boolean = compose.onAllNodes(hasTestTag(id)).fetchSemanticsNodes().isNotEmpty()

    /** The texts of [id] as the screen reader hears it: its own and those it merges. */
    private fun texts(id: String): List<String> =
        compose.onNodeWithTag(id).fetchSemanticsNode().config.getOrNull(SemanticsProperties.Text)?.map { it.text } ?: emptyList()

    private fun tap(id: String) {
        node(id).performClick()
        compose.waitForIdle()
    }

    /** Taps an element of the page's scrolling list, scrolled into view first. */
    private fun tapEntry(id: String) {
        node(id).performScrollTo().performClick()
        compose.waitForIdle()
    }

    private fun openSettings(): ActivityController<MainActivity> = launch().also { tap(TestIds.SETTINGS_BUTTON) }

    private fun choose(entry: String, option: String) {
        tapEntry(entry)
        tap(TestIds.choiceOption(option))
    }

    /**
     * Drags the slider [id] across what it shows, as the harness's step 89 does: presses it where
     * its visible bounds put its value, between 1 px inside each end, then moves a few px at a
     * time towards [toRight]'s end, each move a frame of its own; lets go only when [letGo].
     */
    private fun drag(id: String, toRight: Boolean = true, letGo: Boolean = true) {
        val slider = node(id).performScrollTo()
        compose.waitForIdle()
        val sn = slider.fetchSemanticsNode()
        val range = sn.config[SemanticsProperties.ProgressBarRangeInfo]
        val span = range.range.endInclusive - range.range.start
        val fraction = ((range.current - range.range.start) / span).coerceIn(0f, 1f)
        val visible = sn.boundsInWindow
        val origin = sn.boundsInRoot.topLeft
        val y = visible.center.y - origin.y
        val first = visible.left + 1f - origin.x
        val last = visible.right - 1f - origin.x
        var x = first + fraction * (last - first)
        slider.performTouchInput { down(Offset(x, y)) }
        compose.waitForIdle()
        while (if (toRight) x < last else x > first) {
            x = if (toRight) minOf(last, x + 6f) else maxOf(first, x - 6f)
            slider.performTouchInput { moveTo(Offset(x, y)) }
            compose.waitForIdle()
        }
        if (letGo) {
            slider.performTouchInput { up() }
            compose.waitForIdle()
        }
    }

    /** What the slider [id] tells the screen reader of its value: `60 %`, `2 pt`. */
    private fun stateOf(id: String): String = node(id).fetchSemanticsNode().config[SemanticsProperties.StateDescription]

    /**
     * Moves the slider [id] to the stop whose value reads [text] as the harness's step 89 does:
     * presses where its visible bounds put its value, then moves a quarter of a stop's spacing
     * at a time towards [text], never further than 1 px inside either end, and lets go.
     */
    private fun slideTo(id: String, text: String) {
        val slider = node(id).performScrollTo()
        compose.waitForIdle()
        val sn = slider.fetchSemanticsNode()
        val range = sn.config[SemanticsProperties.ProgressBarRangeInfo]
        val fraction = ((range.current - range.range.start) / (range.range.endInclusive - range.range.start)).coerceIn(0f, 1f)
        val visible = sn.boundsInWindow
        val origin = sn.boundsInRoot.topLeft
        val first = visible.left + 1f - origin.x
        val last = visible.right - 1f - origin.x
        val y = visible.center.y - origin.y
        var x = first + fraction * (last - first)
        val step = maxOf(2f, (last - first) / (4f * (range.steps + 1)))
        fun number(value: String) = value.filter { it.isDigit() }.toInt()
        val direction = if (number(text) < number(stateOf(id))) -1f else 1f
        slider.performTouchInput { down(Offset(x, y)) }
        compose.waitForIdle()
        while (stateOf(id) != text && x + direction * step in first..last) {
            x += direction * step
            slider.performTouchInput { moveTo(Offset(x, y)) }
            compose.waitForIdle()
        }
        slider.performTouchInput { up() }
        compose.waitForIdle()
        assertEquals("$id moved to $text", text, stateOf(id))
    }

    @Test
    fun theEntriesShowTheirValuesAndNothingOfWhatIsHidden() {
        openSettings()
        assertEquals(Page.SETTINGS, graph.router.page.value)
        assertEquals(listOf("Coordinates", SettingsFormat.text(CoordFormat.DECIMAL)), texts(TestIds.SETTING_COORDINATES))
        assertEquals(listOf("Start at", "Last view"), texts(TestIds.SETTING_START_AT))
        assertEquals(listOf("60 %"), texts(TestIds.SETTING_OVERLAY_OPACITY_VALUE))
        assertEquals(listOf("Shade resolution", "Normal"), texts(TestIds.SETTING_SHADE_RESOLUTION))
        assertEquals(listOf("Reuse searches for", "30 days"), texts(TestIds.SETTING_REUSE_SEARCHES))
        assertFalse("no custom resolution without Custom", shown(TestIds.SETTING_CUSTOM_RESOLUTION))
        assertFalse("no note without My location", shown(TestIds.SETTING_START_AT_NOTE))
        assertFalse("no message before a clearing", shown(TestIds.CLEAR_SAVED_MESSAGE))
    }

    @Test
    fun aChoiceTakesEffectAtOnceAndCancelChangesNothing() {
        openSettings()
        val decimal = SettingsFormat.text(CoordFormat.DECIMAL)
        val lv95 = SettingsFormat.text(CoordFormat.LV95)
        tapEntry(TestIds.SETTING_COORDINATES)
        assertTrue(shown(TestIds.CHOICE_DIALOG))
        node(TestIds.choiceOption(decimal)).assertIsSelected()
        node(TestIds.choiceOption(lv95)).assertIsNotSelected()
        tap(TestIds.choiceOption(lv95))
        assertNull("choosing closes the dialog", graph.router.dialog.value)
        assertEquals(CoordFormat.LV95, graph.settings.values.value.coordinates)
        assertEquals(listOf("Coordinates", lv95), texts(TestIds.SETTING_COORDINATES))

        tapEntry(TestIds.SETTING_COORDINATES)
        node(TestIds.choiceOption(lv95)).assertIsSelected()
        tap(TestIds.CHOICE_DIALOG_CANCEL)
        assertNull(graph.router.dialog.value)
        assertEquals(CoordFormat.LV95, graph.settings.values.value.coordinates)
    }

    @Test
    fun theChoiceDialogTitleIsTheEntrysLabel() {
        openSettings()
        tapEntry(TestIds.SETTING_REUSE_SEARCHES)
        val titled = compose.onAllNodes(hasText(SettingsFormat.LABEL_REUSE_SEARCHES), useUnmergedTree = true).fetchSemanticsNodes()
        assertTrue("the dialog's title", titled.any { it.config.getOrNull(SemanticsProperties.Heading) != null })
    }

    @Test
    fun aSwitchIsStoredAtOnce() {
        openSettings()
        tapEntry(TestIds.DEBUG_SWITCH_TIMINGS)
        assertTrue(graph.settings.values.value.debug.timings)
        tapEntry(TestIds.SETTING_KEEP_SCREEN_ON)
        assertTrue(graph.settings.values.value.keepScreenOn)
        tapEntry(TestIds.SETTING_KEEP_SCREEN_ON)
        assertFalse(graph.settings.values.value.keepScreenOn)
    }

    @Test
    fun theOpacityTakesEffectWhenTheSliderIsLetGo() {
        openSettings()
        drag(TestIds.SETTING_OVERLAY_OPACITY, letGo = false)
        assertEquals("the slider shows its value", listOf("90 %"), texts(TestIds.SETTING_OVERLAY_OPACITY_VALUE))
        assertEquals("not yet in effect", 60, graph.settings.values.value.overlayOpacityPercent)
        node(TestIds.SETTING_OVERLAY_OPACITY).performTouchInput { up() }
        compose.waitForIdle()
        assertEquals(90, graph.settings.values.value.overlayOpacityPercent)
        assertEquals(listOf("90 %"), texts(TestIds.SETTING_OVERLAY_OPACITY_VALUE))
    }

    @Test
    fun aSliderIsGrabbedAtItsFirstAndItsLastStop() {
        openSettings()
        drag(TestIds.SETTING_OVERLAY_OPACITY)
        assertEquals(90, graph.settings.values.value.overlayOpacityPercent)
        drag(TestIds.SETTING_OVERLAY_OPACITY, toRight = false)
        assertEquals(20, graph.settings.values.value.overlayOpacityPercent)
        drag(TestIds.SETTING_OVERLAY_OPACITY)
        assertEquals(90, graph.settings.values.value.overlayOpacityPercent)
    }

    @Test
    fun theOpacityReachesEachStopAsTheHarnessDragsIt() {
        openSettings()
        for (stop in listOf(70, 80, 90, 60, 50, 40, 30, 20, 90)) {
            slideTo(TestIds.SETTING_OVERLAY_OPACITY, "$stop %")
            assertEquals(stop, graph.settings.values.value.overlayOpacityPercent)
        }
    }

    @Test
    fun theCustomSlidersReachEachStopAsTheHarnessDragsThem() {
        graph.settings.update { it.copy(shadeResolution = ShadeResolution.CUSTOM) }
        openSettings()
        tapEntry(TestIds.SETTING_CUSTOM_RESOLUTION)
        for (cell in listOf(8, 1, 5, 2)) slideTo(TestIds.CUSTOM_SUN_SHADE_CELL, "$cell pt")
        for (minutes in listOf(30, 5, 10, 15, 20)) slideTo(TestIds.CUSTOM_SUN_SHADE_STEP, "$minutes min")
        tap(TestIds.CUSTOM_RESOLUTION_BACK)
        assertEquals(Resolution(2, 20), graph.settings.values.value.customResolution)
    }

    @Test
    fun customAddsItsEntryWhichOpensItsPage() {
        openSettings()
        choose(TestIds.SETTING_SHADE_RESOLUTION, "Custom")
        assertEquals(ShadeResolution.CUSTOM, graph.settings.values.value.shadeResolution)
        assertEquals(listOf("Custom resolution", "2 pt, 5 min"), texts(TestIds.SETTING_CUSTOM_RESOLUTION))
        tapEntry(TestIds.SETTING_CUSTOM_RESOLUTION)
        assertEquals(Page.CUSTOM_RESOLUTION, graph.router.page.value)
        assertEquals(listOf("2 pt"), texts(TestIds.CUSTOM_SUN_SHADE_CELL_VALUE))
        assertEquals(listOf("5 min"), texts(TestIds.CUSTOM_SUN_SHADE_STEP_VALUE))
    }

    @Test
    fun theCustomResolutionTakesEffectWhenItsPageIsLeft() {
        graph.settings.update { it.copy(shadeResolution = ShadeResolution.CUSTOM) }
        openSettings()
        tapEntry(TestIds.SETTING_CUSTOM_RESOLUTION)
        drag(TestIds.CUSTOM_SUN_SHADE_CELL)
        drag(TestIds.CUSTOM_SUN_SHADE_STEP)
        assertEquals(listOf("8 pt"), texts(TestIds.CUSTOM_SUN_SHADE_CELL_VALUE))
        assertEquals(listOf("30 min"), texts(TestIds.CUSTOM_SUN_SHADE_STEP_VALUE))
        assertEquals("not while the page is open", Resolution.NORMAL, graph.settings.values.value.customResolution)
        tap(TestIds.CUSTOM_RESOLUTION_BACK)
        assertEquals(Page.SETTINGS, graph.router.page.value)
        assertEquals(Resolution(8, 30), graph.settings.values.value.customResolution)
        assertEquals(listOf("Custom resolution", "8 pt, 30 min"), texts(TestIds.SETTING_CUSTOM_RESOLUTION))
    }

    @Test
    fun thePlatformsBackAlsoLeavesThePageWithItsValues() {
        graph.settings.update { it.copy(shadeResolution = ShadeResolution.CUSTOM) }
        val activity = openSettings().get()
        tapEntry(TestIds.SETTING_CUSTOM_RESOLUTION)
        drag(TestIds.CUSTOM_SUN_SHADE_CELL)
        SystemBack.press(activity)
        compose.waitForIdle()
        assertEquals(Page.SETTINGS, graph.router.page.value)
        assertEquals(Resolution(8, 5), graph.settings.values.value.customResolution)
    }

    @Test
    fun customValuesThatWereNotTakenOverAreLostWhenTheActivityEnds() {
        graph.settings.update { it.copy(shadeResolution = ShadeResolution.CUSTOM) }
        val controller = openSettings()
        tapEntry(TestIds.SETTING_CUSTOM_RESOLUTION)
        drag(TestIds.CUSTOM_SUN_SHADE_CELL)
        controller.pause().stop().destroy()
        compose.waitForIdle()
        assertEquals(Resolution.NORMAL, graph.settings.values.value.customResolution)
    }

    @Test
    fun clearSavedPlacesSaysSoOnItsLineWithoutADialog() {
        openSettings()
        tapEntry(TestIds.CLEAR_SAVED_BUTTON)
        assertNull(graph.router.dialog.value)
        assertEquals(listOf(CLEARED), texts(TestIds.CLEAR_SAVED_MESSAGE))
        assertTrue(
            "a polite live region",
            node(TestIds.CLEAR_SAVED_MESSAGE).fetchSemanticsNode().config.getOrNull(SemanticsProperties.LiveRegion) != null
        )
    }

    @Test
    fun myLocationWithoutAccessShowsTheNoteAndStaysSelected() {
        openSettings()
        choose(TestIds.SETTING_START_AT, "My location")
        assertEquals(StartAt.MY_LOCATION, graph.settings.values.value.startAt)
        assertEquals(listOf(START_AT_NOTE), texts(TestIds.SETTING_START_AT_NOTE))
        choose(TestIds.SETTING_START_AT, "Alps overview")
        assertFalse(shown(TestIds.SETTING_START_AT_NOTE))
    }

    @Test
    fun aStoredMyLocationShowsTheNoteWhenTheSettingsOpen() {
        graph.settings.update { it.copy(startAt = StartAt.MY_LOCATION) }
        openSettings()
        assertEquals(listOf(START_AT_NOTE), texts(TestIds.SETTING_START_AT_NOTE))
    }

    @Test
    fun aNewBrowsedLimitIsStored() {
        openSettings()
        choose(TestIds.SETTING_BROWSED_LIMIT, "128 MiB")
        assertEquals(128, graph.settings.values.value.browsedLimitMiB)
    }

    @Test
    fun aboutShowsItsLinesInOrder() {
        openSettings()
        assertTrue(texts(TestIds.ABOUT_VERSION).single().startsWith("Sunshine"))
        assertEquals(listOf(AboutTexts.LICENCE), texts(TestIds.ABOUT_LICENCE))
        assertEquals(listOf(AboutTexts.MAP), texts(TestIds.ABOUT_MAP_ATTRIBUTION))
        assertEquals(listOf(AboutTexts.ELEVATION), texts(TestIds.ABOUT_ELEVATION_ATTRIBUTION))
        assertEquals(listOf(AboutTexts.SEARCH), texts(TestIds.ABOUT_SEARCH_ATTRIBUTION))
        assertEquals(listOf(AboutTexts.ICONS), texts(TestIds.ABOUT_ICONS))
        assertEquals(listOf(AboutTexts.FONT), texts(TestIds.ABOUT_FONT))
        assertEquals(listOf(AboutTexts.OPEN_SOURCE_LICENCES), texts(TestIds.ABOUT_OPEN_SOURCE_LICENCES))
        val tops =
            listOf(
                TestIds.ABOUT_VERSION,
                TestIds.ABOUT_LICENCE,
                TestIds.ABOUT_MAP_ATTRIBUTION,
                TestIds.ABOUT_ELEVATION_ATTRIBUTION,
                TestIds.ABOUT_SEARCH_ATTRIBUTION,
                TestIds.ABOUT_ICONS,
                TestIds.ABOUT_FONT,
                TestIds.ABOUT_OPEN_SOURCE_LICENCES
            ).map { node(it).fetchSemanticsNode().positionInRoot.y }
        assertEquals(tops.sorted(), tops)
    }

    @Test
    fun theLicenceAndEachAttributionOpenTheirAddresses() {
        openSettings()
        val links =
            listOf(
                TestIds.ABOUT_LICENCE to AboutTexts.LICENCE_ADDRESS,
                TestIds.ABOUT_MAP_ATTRIBUTION to AboutTexts.MAP_ADDRESS,
                TestIds.ABOUT_ELEVATION_ATTRIBUTION to AboutTexts.ELEVATION_ADDRESS,
                TestIds.ABOUT_SEARCH_ATTRIBUTION to AboutTexts.SEARCH_ADDRESS
            )
        for ((id, address) in links) {
            tapEntry(id)
            val started = shadowOf(app).nextStartedActivity
            assertEquals(Intent.ACTION_VIEW, started?.action)
            assertEquals(address, started?.dataString)
            val text = node(id).fetchSemanticsNode().let { n ->
                n.children.flatMap {
                    it.config.getOrNull(SemanticsProperties.Text)
                        ?: emptyList()
                }
            }
            assertTrue("$id holds a link", text.any { it.getLinkAnnotations(0, it.length).isNotEmpty() })
        }
        assertEquals(Page.SETTINGS, graph.router.page.value)
    }

    @Test
    fun theLicencesOpenAsADialogWithEveryLibrary() {
        openSettings()
        tapEntry(TestIds.ABOUT_OPEN_SOURCE_LICENCES)
        assertEquals(Dialog.Licences, graph.router.dialog.value)
        compose.waitUntil(10_000) {
            compose.onAllNodes(hasText(LicenceTexts.LIBRARIES), useUnmergedTree = true).fetchSemanticsNodes().isNotEmpty()
        }
        assertTrue(compose.onAllNodes(hasText(LicenceTexts.FAILED), useUnmergedTree = true).fetchSemanticsNodes().isEmpty())
        compose.onNode(hasText(LicenceTexts.CLOSE), useUnmergedTree = true).performClick()
        compose.waitForIdle()
        assertNull(graph.router.dialog.value)
    }
}
