package sunshine.app.ui.pages

import android.Manifest
import android.os.Bundle
import android.os.Parcel
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Column
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.SemanticsNodeInteraction
import androidx.compose.ui.test.hasAnyAncestor
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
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
import sunshine.app.data.Outcome
import sunshine.app.data.Region
import sunshine.app.data.TileKind
import sunshine.app.state.Dialog
import sunshine.app.state.Page
import sunshine.app.testhook.TestIds
import sunshine.app.ui.EndableApplication
import sunshine.app.ui.MainActivity
import sunshine.app.ui.SystemBack
import sunshine.core.Bounds
import sunshine.core.Camera
import sunshine.core.CoordFormat
import sunshine.core.LatLon
import sunshine.core.TileKey
import sunshine.core.ViewArea

/**
 * The `Offline maps` page and the storage entries of `Settings` (REG-2, REG-3, REG-6, REG-7,
 * KEEP-4, VIEW-1, VIEW-3, VIEW-4) in the app's shell as the app launches it, without a network
 * (QA-6). The downloader of this build adds no region by itself: the list's own logic is
 * `RegionsStateTest`'s; here a region entry is drawn on its own.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(application = EndableApplication::class, qualifiers = "w400dp-h850dp-xhdpi")
class OfflineMapsPageTest {
    @get:Rule
    val compose: ComposeTestRule = createEmptyComposeRule()

    private val app: EndableApplication = ApplicationProvider.getApplicationContext()
    private val graph: AppGraph get() = app.graph
    private val interlaken = LatLon(46.6863, 7.8632)
    private val estimate = Regex("""\d+\.\d × \d+\.\d km, \d+ map tiles and \d+ elevation tiles, about \d+ min""")

    @Before
    fun optIn() = SystemBack.optIn()

    private fun launch(): ActivityController<MainActivity> =
        Robolectric.buildActivity(MainActivity::class.java).setup().also { compose.waitForIdle() }

    private fun node(id: String): SemanticsNodeInteraction = compose.onNodeWithTag(id, useUnmergedTree = true)

    private fun shown(id: String): Boolean = compose.onAllNodes(hasTestTag(id), useUnmergedTree = true).fetchSemanticsNodes().isNotEmpty()

    /** The visible text of [id]: its own and its descendants', joined by spaces. */
    private fun text(id: String): String {
        fun parts(n: SemanticsNode): List<String> =
            (n.config.getOrNull(SemanticsProperties.Text)?.map { it.text } ?: emptyList()) + n.children.flatMap { parts(it) }
        return parts(node(id).fetchSemanticsNode()).joinToString(" ")
    }

    private fun disabled(id: String): Boolean = SemanticsProperties.Disabled in node(id).fetchSemanticsNode().config

    /** Taps [id], scrolled into view first where it lies in a page's scrolling content. */
    private fun tap(id: String) {
        val scrolls = compose.onAllNodes(
            hasTestTag(id) and hasAnyAncestor(SemanticsMatcher.keyIsDefined(SemanticsActions.ScrollBy)),
            useUnmergedTree = true
        ).fetchSemanticsNodes().isNotEmpty()
        if (scrolls) node(id).performScrollTo()
        node(id).performClick()
        compose.waitForIdle()
    }

    /** Opens `Offline maps` from the map showing [centre] at [zoom]; waits for the estimate's count. */
    private fun openPage(centre: LatLon = interlaken, zoom: Double = 17.0): ActivityController<MainActivity> {
        val activity = launch()
        graph.camera.moveTo(Camera(centre, zoom))
        compose.waitForIdle()
        tap(TestIds.SETTINGS_BUTTON)
        tap(TestIds.SETTINGS_OFFLINE_MAPS)
        settle()
        return activity
    }

    /** Waits until the line and the sizes are no longer being read (the page's work runs on the pools). */
    private fun settle() {
        compose.waitUntil(10_000) { !text(TestIds.DOWNLOAD_INFO).contains("…") && !text(TestIds.STORAGE_MAP).contains("…") }
        compose.waitForIdle()
    }

    private fun store(kind: TileKind, key: TileKey, kib: Int, claimBy: Long? = null) {
        val answer = Outcome.Answer(200, mapOf("Cache-Control" to "max-age=86400"), ByteArray(kib * 1024) { 3 })
        assertTrue(graph.tiles.write(kind, key, answer, graph.platform.clock.nowMs(), claimBy))
    }

    @Test
    fun offlineMapsIsTheFirstEntryOfSettingsWithItsLine() {
        launch()
        tap(TestIds.SETTINGS_BUTTON)
        assertEquals("Offline maps Download areas to use without a connection", text(TestIds.SETTINGS_OFFLINE_MAPS))
        val entry = node(TestIds.SETTINGS_OFFLINE_MAPS).fetchSemanticsNode().boundsInRoot
        val display = node(TestIds.SETTINGS_SECTION_DISPLAY).fetchSemanticsNode().boundsInRoot
        assertTrue("above the section Display", entry.bottom <= display.top)
        tap(TestIds.SETTINGS_OFFLINE_MAPS)
        assertEquals(Page.OFFLINE_MAPS, graph.router.page.value)
        assertEquals("Offline maps", text(TestIds.OFFLINE_TITLE))
        assertFalse("the page replaces the map", shown(TestIds.MAP_SCREEN))
    }

    @Test
    fun thePageWithoutARegionHoldsTheButtonItsEstimateTheEmptyListAndTheStorageUsed() {
        openPage()
        assertEquals("Download visible area", text(TestIds.DOWNLOAD_BUTTON))
        assertFalse(disabled(TestIds.DOWNLOAD_BUTTON))
        assertTrue(text(TestIds.DOWNLOAD_INFO), estimate.matches(text(TestIds.DOWNLOAD_INFO)))
        assertEquals("Regions", text(TestIds.REGIONS_HEADING))
        assertEquals("No offline regions yet", text(TestIds.NO_REGIONS))
        assertFalse(shown(TestIds.region(1)))
        assertEquals("Map tiles: 0 MiB", text(TestIds.STORAGE_MAP))
        assertEquals("Elevation tiles: 0 MiB", text(TestIds.STORAGE_ELEVATION))
        // REG-6: nothing on the page can be tapped but the arrow and the button.
        val controls = compose.onAllNodes(SemanticsMatcher.keyIsDefined(SemanticsActions.OnClick), useUnmergedTree = true)
            .fetchSemanticsNodes()
            .map { it.config.getOrNull(SemanticsProperties.TestTag) }
        assertEquals(listOf(TestIds.OFFLINE_BACK, TestIds.DOWNLOAD_BUTTON).sorted(), controls.map { it.toString() }.sorted())
    }

    @Test
    fun theStorageUsedIsTheTilesDataInWholeMibRoundedHalfUp() {
        launch()
        store(TileKind.MAP, TileKey(13, 4291, 2384), 2560)
        store(TileKind.ELEVATION, TileKey(12, 2145, 1192), 1535)
        tap(TestIds.SETTINGS_BUTTON)
        tap(TestIds.SETTINGS_OFFLINE_MAPS)
        settle()
        assertEquals("Map tiles: 3 MiB", text(TestIds.STORAGE_MAP))
        assertEquals("Elevation tiles: 1 MiB", text(TestIds.STORAGE_ELEVATION))
    }

    @Test
    fun belowZoom11TheButtonIsDisabledWithItsReason() {
        openPage(zoom = 10.9)
        assertTrue(disabled(TestIds.DOWNLOAD_BUTTON))
        assertEquals("Zoom in to map zoom 11 or more to download an area", text(TestIds.DOWNLOAD_INFO))
    }

    @Test
    fun anAreaAcrossTheAntimeridianCannotBeDownloaded() {
        openPage(centre = LatLon(46.0, 179.99), zoom = 12.0)
        assertTrue(disabled(TestIds.DOWNLOAD_BUTTON))
        assertEquals("Areas across the 180° meridian cannot be downloaded", text(TestIds.DOWNLOAD_INFO))
    }

    @Test
    fun aTapAddsTheAreaOfSettingsAsksToNotifyAndDisablesTheButtonUntilThePageIsOpenedAgain() {
        val activity = openPage()
        val area = graph.router.area.value
        assertNotNull(area)
        assertEquals(interlaken.lat, area!!.center.lat, 1e-9)
        tap(TestIds.DOWNLOAD_BUTTON)
        assertTrue(disabled(TestIds.DOWNLOAD_BUTTON))
        assertEquals("Added to the list below.", text(TestIds.DOWNLOAD_INFO))
        val asked = shadowOf(activity.get()).lastRequestedPermission
        assertNotNull("the permission to notify is asked at the tap (D8 6)", asked)
        assertTrue(asked!!.requestedPermissions.contains(Manifest.permission.POST_NOTIFICATIONS))

        // A dialog over the page leaves it open.
        graph.router.openDialog(Dialog.DeleteRegion(7))
        compose.waitForIdle()
        graph.router.closeDialog()
        compose.waitForIdle()
        assertEquals("Added to the list below.", text(TestIds.DOWNLOAD_INFO))

        tap(TestIds.OFFLINE_BACK)
        assertEquals(Page.SETTINGS, graph.router.page.value)
        tap(TestIds.SETTINGS_OFFLINE_MAPS)
        settle()
        assertFalse(disabled(TestIds.DOWNLOAD_BUTTON))
        assertTrue(text(TestIds.DOWNLOAD_INFO), estimate.matches(text(TestIds.DOWNLOAD_INFO)))
    }

    @Test
    fun aReturnAfterTheProcessEndedKeepsThePageTheAreaAndTheTap() {
        val first = openPage()
        val area = graph.router.area.value
        tap(TestIds.DOWNLOAD_BUTTON)
        val state = Bundle()
        first.saveInstanceState(state).pause().stop().destroy()
        val kept = parcelled(state)
        app.endProcess()

        Robolectric.buildActivity(MainActivity::class.java).setup(kept)
        compose.waitForIdle()
        assertEquals(Page.OFFLINE_MAPS, graph.router.page.value)
        assertEquals(area, graph.regionsState.area)
        assertTrue(disabled(TestIds.DOWNLOAD_BUTTON))
        assertEquals("Added to the list below.", text(TestIds.DOWNLOAD_INFO))
    }

    @Test
    fun theDeleteDialogAsksWithCancelAndDeleteAndCancelChangesNothing() {
        openPage()
        graph.router.openDialog(Dialog.DeleteRegion(7))
        compose.waitForIdle()
        assertTrue(shown(TestIds.DELETE_DIALOG))
        assertEquals("Delete the offline region …?", text(TestIds.DELETE_DIALOG_TEXT))
        assertEquals("Delete", text(TestIds.DELETE_DIALOG_CONFIRM))
        assertEquals("Cancel", text(TestIds.DELETE_DIALOG_CANCEL))
        node(TestIds.DELETE_DIALOG_CANCEL).performClick()
        compose.waitForIdle()
        assertNull(graph.router.dialog.value)
        assertEquals(Page.OFFLINE_MAPS, graph.router.page.value)
        graph.router.openDialog(Dialog.DeleteRegion(7))
        compose.waitForIdle()
        node(TestIds.DELETE_DIALOG_CONFIRM).performClick()
        compose.waitForIdle()
        assertNull("Delete closes the dialog", graph.router.dialog.value)
        assertEquals(Page.OFFLINE_MAPS, graph.router.page.value)
    }

    @Test
    fun aRegionEntryShowsItsNameInTheCurrentFormatAndItsDeleteButtonAsks() {
        val activity = Robolectric.buildActivity(ComponentActivity::class.java).setup().get()
        val region = Region(4, ViewArea(interlaken, 17.0, 400.0, 850.0), Bounds(46.68, 7.86, 46.69, 7.87), 0, 19, 0, 0, null)
        activity.setContent { Column { RegionEntry(graph, 1, region) } }
        compose.waitForIdle()
        assertEquals("46.6863° N, 7.8632° E", text(TestIds.regionName(1)))
        assertEquals("…", text(TestIds.regionStatus(1)))
        assertEquals(
            "Delete region",
            node(TestIds.regionDelete(1)).fetchSemanticsNode().config[SemanticsProperties.ContentDescription].single()
        )
        graph.settings.update { it.copy(coordinates = CoordFormat.LV95) }
        compose.waitForIdle()
        assertEquals("2'632'479, 1'170'652", text(TestIds.regionName(1)))
        node(TestIds.regionDelete(1)).performClick()
        compose.waitForIdle()
        assertEquals(Dialog.DeleteRegion(4), graph.router.dialog.value)
    }

    @Test
    fun clearBrowsedTilesRemovesThemWithoutAskingAndSaysSoUntilSettingsIsLeft() {
        launch()
        store(TileKind.MAP, TileKey(13, 4282, 2912), 10)
        store(TileKind.MAP, TileKey(17, 68415, 46317), 10, claimBy = 1)
        tap(TestIds.SETTINGS_BUTTON)
        assertEquals("Clear browsed tiles", text(TestIds.CLEAR_BROWSED_BUTTON))
        assertFalse(disabled(TestIds.CLEAR_BROWSED_BUTTON))
        assertEquals("", text(TestIds.CLEAR_BROWSED_MESSAGE))
        tap(TestIds.CLEAR_BROWSED_BUTTON)
        compose.waitUntil(10_000) { text(TestIds.CLEAR_BROWSED_MESSAGE).isNotEmpty() }
        assertNull("no dialog", graph.router.dialog.value)
        assertEquals("Browsed tiles cleared", text(TestIds.CLEAR_BROWSED_MESSAGE))
        assertNull(graph.tiles.info(TileKind.MAP, TileKey(13, 4282, 2912)))
        assertNotNull("a region's tile stays", graph.tiles.info(TileKind.MAP, TileKey(17, 68415, 46317)))

        // Offline maps and back keep the result; leaving for the map forgets it.
        tap(TestIds.SETTINGS_OFFLINE_MAPS)
        tap(TestIds.OFFLINE_BACK)
        assertEquals("Browsed tiles cleared", text(TestIds.CLEAR_BROWSED_MESSAGE))
        tap(TestIds.SETTINGS_BACK)
        tap(TestIds.SETTINGS_BUTTON)
        assertEquals("", text(TestIds.CLEAR_BROWSED_MESSAGE))
    }

    @Test
    fun theBrowsedTilesLimitShowsItsValueAndOpensItsChoice() {
        launch()
        tap(TestIds.SETTINGS_BUTTON)
        assertEquals("Browsed tiles limit 512 MiB", text(TestIds.SETTING_BROWSED_LIMIT))
        tap(TestIds.SETTING_BROWSED_LIMIT)
        assertTrue(graph.router.dialog.value is Dialog.ChoiceOf)
    }

    /** [bundle] after the platform's parcel. */
    private fun parcelled(bundle: Bundle): Bundle {
        val parcel = Parcel.obtain()
        try {
            parcel.writeBundle(bundle)
            parcel.setDataPosition(0)
            return parcel.readBundle(javaClass.classLoader)!!
        } finally {
            parcel.recycle()
        }
    }
}
