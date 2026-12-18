package sunshine.app.ui

import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.unit.dp
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import org.robolectric.shadows.ShadowNetworkCapabilities
import sunshine.app.AppGraph
import sunshine.app.SunshineApplication
import sunshine.app.data.Region
import sunshine.app.data.SettingsFormat
import sunshine.app.data.ShadeResolution
import sunshine.app.data.StartAt
import sunshine.app.state.Choice
import sunshine.app.state.Dialog
import sunshine.app.state.Page
import sunshine.app.testhook.TestIds
import sunshine.app.ui.chrome.AttributionButton
import sunshine.app.ui.chrome.AttributionCard
import sunshine.app.ui.chrome.DebugBox
import sunshine.app.ui.chrome.LocationNotice
import sunshine.app.ui.chrome.OfflineNotice
import sunshine.app.ui.chrome.StatusCard
import sunshine.app.ui.map.OverlayLayer
import sunshine.app.ui.map.PositionAccuracy
import sunshine.app.ui.map.PositionDot
import sunshine.app.ui.pages.ClearSavedMessage
import sunshine.app.ui.pages.RegionEntry
import sunshine.app.ui.pages.SearchAttribution
import sunshine.app.ui.pages.SearchClear
import sunshine.app.ui.pages.SearchNoneFound
import sunshine.app.ui.pages.SearchRecent
import sunshine.app.ui.pages.SearchRecentHeading
import sunshine.app.ui.pages.SearchResult
import sunshine.app.ui.panel.Details
import sunshine.app.ui.panel.WholeDayDetail
import sunshine.core.Bounds
import sunshine.core.Camera
import sunshine.core.LatLon
import sunshine.core.Place
import sunshine.core.RecentEntry
import sunshine.core.ViewArea

/**
 * The shell (VIEW-1, VIEW-2, design D4.11), launched as the app launches it, on a phone in
 * portrait: the map screen's elements at the start, every page and dialog reachable, back, and
 * every Android test id of STEPS 10.2 drawn by one of its components.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(application = EndableApplication::class, qualifiers = "w400dp-h850dp-xhdpi")
class ShellTest {
    @get:Rule
    val compose: ComposeTestRule = createEmptyComposeRule()

    private val app: SunshineApplication = ApplicationProvider.getApplicationContext()
    private val graph: AppGraph get() = app.graph

    /** The device is online (validated internet access, ANDROID-3) before the graph is built, as at a scenario's start. */
    @Before
    fun online() {
        val manager = app.getSystemService(ConnectivityManager::class.java)
        val capabilities = ShadowNetworkCapabilities.newInstance()
        for (c in listOf(
            NetworkCapabilities.NET_CAPABILITY_INTERNET,
            NetworkCapabilities.NET_CAPABILITY_VALIDATED,
            NetworkCapabilities.NET_CAPABILITY_NOT_METERED
        )) {
            shadowOf(capabilities).addCapability(c)
        }
        shadowOf(manager).setNetworkCapabilities(manager.activeNetwork, capabilities)
    }

    private fun launch(): MainActivity = Robolectric.buildActivity(MainActivity::class.java).setup().get().also { compose.waitForIdle() }

    /** Every test tag that the screen shows now, in every window. */
    private fun tags(): Set<String> = compose
        .onAllNodes(SemanticsMatcher.keyIsDefined(SemanticsProperties.TestTag), useUnmergedTree = true)
        .fetchSemanticsNodes()
        .map { it.config[SemanticsProperties.TestTag] }
        .toSet()

    private fun shows(vararg ids: String) {
        val shown = tags()
        for (id in ids) assertTrue("$id is shown; shown: ${shown.sorted()}", id in shown)
    }

    private fun showsNone(vararg ids: String) {
        val shown = tags()
        for (id in ids) assertFalse("$id is not shown", id in shown)
    }

    private fun tap(id: String) {
        compose.onNodeWithTag(id, useUnmergedTree = true).performClick()
        compose.waitForIdle()
    }

    /** Taps an entry of a page's scrolling list, scrolled into view first. */
    private fun tapEntry(id: String) {
        compose.onNodeWithTag(id, useUnmergedTree = true).performScrollTo().performClick()
        compose.waitForIdle()
    }

    /** The platform's back, as the app's manifest opts in to it ([SystemBack]). */
    private fun back(activity: ComponentActivity) {
        SystemBack.press(activity)
        compose.waitForIdle()
    }

    @Before
    fun optInToBackCallbacks() = SystemBack.optIn()

    @Test
    fun theMapScreenShowsItsElementsAtTheStart() {
        launch()
        shows(*AT_START.toTypedArray())
        showsNone(*NOT_AT_START.toTypedArray())
        assertEquals(Page.MAP, graph.router.page.value)
    }

    @Test
    fun everyPageOpensAndBackLeadsUpThenClosesTheMapScreen() {
        val activity = launch()

        tap(TestIds.SETTINGS_BUTTON)
        shows(*SETTINGS.toTypedArray())
        showsNone(TestIds.MAP_SCREEN, TestIds.SETTING_CUSTOM_RESOLUTION)

        tapEntry(TestIds.SETTINGS_OFFLINE_MAPS)
        shows(*OFFLINE.toTypedArray())
        tap(TestIds.OFFLINE_BACK)
        shows(TestIds.SETTINGS_PAGE)

        graph.settings.update { it.copy(shadeResolution = ShadeResolution.CUSTOM) }
        compose.waitForIdle()
        tapEntry(TestIds.SETTING_CUSTOM_RESOLUTION)
        shows(*CUSTOM.toTypedArray())
        back(activity)
        shows(TestIds.SETTINGS_PAGE)

        tap(TestIds.SETTINGS_BACK)
        shows(TestIds.MAP_SCREEN)

        tap(TestIds.COORDINATES_LABEL)
        shows(*SEARCH.toTypedArray())
        showsNone(TestIds.SEARCH_CLEAR)
        compose.onNodeWithTag(TestIds.SEARCH_FIELD).performTextInput("Interlaken")
        compose.waitForIdle()
        shows(TestIds.SEARCH_CLEAR)
        tap(TestIds.SEARCH_CLEAR)
        showsNone(TestIds.SEARCH_CLEAR)
        tap(TestIds.SEARCH_BACK)
        shows(TestIds.MAP_SCREEN)

        assertFalse(activity.isFinishing)
        back(activity)
        assertTrue("back on the map closes the map screen (ANDROID-3)", activity.isFinishing)
    }

    @Test
    fun everyDialogOpensAndCloses() {
        val activity = launch()

        tap(TestIds.DATE_BUTTON)
        shows(TestIds.DATE_DIALOG, TestIds.DATE_DIALOG_OK, TestIds.DATE_DIALOG_CANCEL)
        tap(TestIds.DATE_DIALOG_CANCEL)
        showsNone(TestIds.DATE_DIALOG)

        tap(TestIds.SELECTED_TIME)
        shows(TestIds.TIME_DIALOG, TestIds.TIME_DIALOG_OK, TestIds.TIME_DIALOG_CANCEL)
        tap(TestIds.TIME_DIALOG_OK)
        showsNone(TestIds.TIME_DIALOG)

        tap(TestIds.SETTINGS_BUTTON)
        for ((id, choice) in CHOICE_ENTRIES) {
            tapEntry(id)
            assertEquals(Dialog.ChoiceOf(choice), graph.router.dialog.value)
            val options = SettingsFormat.CHOICES.getValue(choice.label).map { TestIds.choiceOption(it) }
            shows(TestIds.CHOICE_DIALOG, TestIds.CHOICE_DIALOG_CANCEL, *options.toTypedArray())
            tap(TestIds.CHOICE_DIALOG_CANCEL)
            showsNone(TestIds.CHOICE_DIALOG)
        }

        tapEntry(TestIds.ABOUT_OPEN_SOURCE_LICENCES)
        assertEquals(Dialog.Licences, graph.router.dialog.value)
        back(activity)
        assertEquals(null, graph.router.dialog.value)
        shows(TestIds.SETTINGS_PAGE)
    }

    @Test
    fun everyAndroidTestIdIsDrawnByTheShell() {
        val activity = Robolectric.buildActivity(ComponentActivity::class.java).setup().get()
        activity.setContent { App(graph, onLeave = {}) }
        compose.waitForIdle()
        val drawn = HashSet<String>()

        fun note() {
            compose.waitForIdle()
            drawn += tags()
        }
        note()
        for (page in Page.entries) {
            graph.router.open(page)
            note()
        }
        // `Custom resolution` shows with `Custom`; the note under `Start at` with `My location` and no access.
        graph.settings.update { it.copy(shadeResolution = ShadeResolution.CUSTOM, startAt = StartAt.MY_LOCATION) }
        graph.router.open(Page.SETTINGS)
        note()
        val dialogs = listOf(Dialog.Date, Dialog.Time, Dialog.Licences, Dialog.DeleteRegion(1)) + Choice.entries.map { Dialog.ChoiceOf(it) }
        for (dialog in dialogs) {
            graph.router.openDialog(dialog)
            note()
            graph.router.closeDialog()
        }

        // The overlay's notice shows only while there is one (OVL-2): `Sun & shade` below zoom 11.
        graph.camera.moveTo(Camera(LatLon(46.6863, 7.8632), 10.0))
        graph.overlay.onForeground()
        graph.overlay.setEnabled(true)

        // The elements that the inert services never show: each component drawn on its own.
        val region = Region(1, ViewArea(LatLon(46.6863, 7.8632), 12.0, 400.0, 600.0), Bounds(46.6, 7.8, 46.7, 7.9), 0, 10, 0, 0, null)
        val place = Place("osm:N:1", "Interlaken", "Town", null, "Bern", "CH", LatLon(46.6863, 7.8632), null)
        activity.setContent {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                Box(Modifier.size(100.dp)) {
                    OverlayLayer(graph)
                    PositionAccuracy(graph)
                    PositionDot(graph)
                }
                StatusCard(graph)
                OfflineNotice(graph)
                AttributionCard(graph)
                AttributionButton(graph)
                DebugBox(graph)
                LocationNotice(graph)
                Details(graph)
                WholeDayDetail("Sun below the horizon all day")
                SearchClear(graph)
                SearchNoneFound(graph)
                SearchResult(graph, 1, place)
                SearchRecentHeading()
                SearchRecent(graph, 1, RecentEntry.Chosen(place))
                SearchAttribution(graph)
                RegionEntry(graph, 1, region)
                ClearSavedMessage(graph, result = true)
            }
        }
        note()

        val expected = ANDROID_IDS + PATTERNED_EXAMPLES
        assertEquals("ids that no component draws", emptyList<String>(), (expected - drawn).sorted())
        assertEquals("ids that are not Android's", emptyList<String>(), (drawn - expected).sorted())
    }

    private companion object {
        /** Every fixed test id of Android (TestIds' constants). */
        val ANDROID_IDS: Set<String> =
            TestIds::class.java.declaredFields
                .filter { java.lang.reflect.Modifier.isStatic(it.modifiers) && it.type == String::class.java }
                .map { it.get(null) as String }
                .toSet()

        /** The ids with a part that varies, as the shell draws them: the first entry, every option. */
        val PATTERNED_EXAMPLES: Set<String> =
            setOf(
                TestIds.region(1),
                TestIds.regionName(1),
                TestIds.regionStatus(1),
                TestIds.regionDelete(1),
                TestIds.searchResult(1),
                TestIds.searchResultTitle(1),
                TestIds.searchResultLine(1),
                TestIds.searchResultDistance(1),
                TestIds.searchRecent(1),
                TestIds.searchRecentTitle(1),
                TestIds.searchRecentLine(1),
                TestIds.searchRecentDistance(1)
            ) + SettingsFormat.CHOICES.values.flatten().map { TestIds.choiceOption(it) }

        /** The map screen of a fresh install at the start (VIEW-1, VIEW-12): the first-run hint, no overlay, no position. */
        val AT_START =
            listOf(
                TestIds.MAP_SCREEN, TestIds.MAP, TestIds.CROSSHAIR, TestIds.SUN_LINE, TestIds.SUN_SYMBOL,
                TestIds.COORDINATES_LABEL, TestIds.COORDINATES_TEXT, TestIds.SETTINGS_BUTTON, TestIds.LOCATION_BUTTON,
                TestIds.OVERLAY_TOGGLE, TestIds.OVERLAY_OPTION_OFF, TestIds.OVERLAY_OPTION_SUN_SHADE,
                TestIds.FIRST_RUN_HINT, TestIds.FIRST_RUN_HINT_TEXT, TestIds.FIRST_RUN_HINT_GOT_IT,
                TestIds.ATTRIBUTION_MAP, TestIds.ATTRIBUTION_ELEVATION, TestIds.ATTRIBUTION_BUTTON,
                TestIds.SUN_PANEL, TestIds.DATE_BUTTON, TestIds.SELECTED_TIME, TestIds.NOW_BUTTON, TestIds.SUN_STATE,
                TestIds.SUNSHINE_HEADLINE, TestIds.TIME_TAPE, TestIds.TIME_TAPE_STRIP, TestIds.TIME_TAPE_NEEDLE,
                TestIds.TAPE_PROGRESS, TestIds.DETAILS_TOGGLE
            )

        val NOT_AT_START =
            listOf(
                TestIds.OVERLAY_LAYER, TestIds.POSITION_DOT, TestIds.POSITION_ACCURACY, TestIds.OVERLAY_STATUS_CARD,
                TestIds.OFFLINE_NOTICE, TestIds.ATTRIBUTION, TestIds.DEBUG_BOX, TestIds.LOCATION_NOTICE, TestIds.DETAILS,
                TestIds.SETTINGS_PAGE, TestIds.SEARCH_PAGE
            )

        val SETTINGS =
            listOf(
                TestIds.SETTINGS_PAGE, TestIds.SETTINGS_BACK, TestIds.SETTINGS_TITLE, TestIds.SETTINGS_OFFLINE_MAPS,
                TestIds.SETTINGS_SECTION_DISPLAY, TestIds.SETTINGS_SECTION_MAP, TestIds.SETTINGS_SECTION_CALCULATION,
                TestIds.SETTINGS_SECTION_STORAGE, TestIds.SETTINGS_SECTION_DEBUG, TestIds.SETTINGS_SECTION_ABOUT,
                TestIds.SETTING_COORDINATES, TestIds.SETTING_KEEP_SCREEN_ON, TestIds.SETTING_START_AT,
                TestIds.SETTING_OVERLAY_OPACITY, TestIds.SETTING_OVERLAY_OPACITY_VALUE,
                TestIds.SETTING_SHADE_RESOLUTION, TestIds.SETTING_BROWSED_LIMIT, TestIds.CLEAR_BROWSED_BUTTON,
                TestIds.SETTING_REUSE_SEARCHES, TestIds.CLEAR_SAVED_BUTTON, TestIds.DEBUG_SWITCH_TIMINGS,
                TestIds.DEBUG_SWITCH_TILES, TestIds.DEBUG_SWITCH_DAY_STATE, TestIds.DEBUG_SWITCH_AGREEMENT,
                TestIds.ABOUT_VERSION, TestIds.ABOUT_LICENCE, TestIds.ABOUT_MAP_ATTRIBUTION,
                TestIds.ABOUT_ELEVATION_ATTRIBUTION, TestIds.ABOUT_SEARCH_ATTRIBUTION, TestIds.ABOUT_ICONS,
                TestIds.ABOUT_FONT, TestIds.ABOUT_OPEN_SOURCE_LICENCES
            )

        val OFFLINE =
            listOf(
                TestIds.OFFLINE_PAGE, TestIds.OFFLINE_BACK, TestIds.OFFLINE_TITLE, TestIds.DOWNLOAD_BUTTON,
                TestIds.DOWNLOAD_INFO, TestIds.REGIONS_HEADING, TestIds.NO_REGIONS, TestIds.STORAGE_MAP,
                TestIds.STORAGE_ELEVATION
            )

        val CUSTOM =
            listOf(
                TestIds.CUSTOM_RESOLUTION_PAGE,
                TestIds.CUSTOM_RESOLUTION_BACK,
                TestIds.CUSTOM_RESOLUTION_TITLE,
                TestIds.CUSTOM_SUN_SHADE_CELL,
                TestIds.CUSTOM_SUN_SHADE_CELL_VALUE,
                TestIds.CUSTOM_SUN_SHADE_STEP,
                TestIds.CUSTOM_SUN_SHADE_STEP_VALUE
            )

        val SEARCH = listOf(TestIds.SEARCH_PAGE, TestIds.SEARCH_BACK, TestIds.SEARCH_FIELD)

        /** The entries that open a single-choice dialog (CFG-1). */
        val CHOICE_ENTRIES =
            listOf(
                TestIds.SETTING_COORDINATES to Choice.COORDINATES,
                TestIds.SETTING_START_AT to Choice.START_AT,
                TestIds.SETTING_SHADE_RESOLUTION to Choice.SHADE_RESOLUTION,
                TestIds.SETTING_BROWSED_LIMIT to Choice.BROWSED_TILES_LIMIT,
                TestIds.SETTING_REUSE_SEARCHES to Choice.REUSE_SEARCHES
            )
    }
}
