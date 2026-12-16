package sunshine.app.ui.map

import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Bundle
import android.os.Looper
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.click
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performTouchInput
import androidx.test.core.app.ApplicationProvider
import java.time.Duration
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import org.robolectric.shadows.ShadowNetworkCapabilities
import sunshine.app.data.SettingsFormat
import sunshine.app.data.StartAt
import sunshine.app.data.StoredSettings
import sunshine.app.state.ALPS_OVERVIEW
import sunshine.app.state.CameraState
import sunshine.app.testhook.TestIds
import sunshine.app.ui.EndableApplication
import sunshine.app.ui.MainActivity
import sunshine.app.ui.WithoutNetwork
import sunshine.core.Camera
import sunshine.core.LatLon

/**
 * The map view in the app's activity, on a phone in portrait at 2 px per pt (VIEW-6 to VIEW-9,
 * LOOK-5): its gestures from the touches on `#map`, its accessibility actions, the crosshair at
 * its centre, the tiles it asks for, and a launch told from a return. The device's own platform,
 * with no network ([WithoutNetwork]).
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(application = EndableApplication::class, qualifiers = "w400dp-h850dp-xhdpi")
class MapViewTest {
    @get:Rule
    val compose: ComposeTestRule = createEmptyComposeRule()

    private val app: EndableApplication = ApplicationProvider.getApplicationContext()
    private val interlaken = Camera(LatLon(46.6863, 7.8632), 12.0)

    /** Stores [settings] as the settings' file holds them, before the graph reads them. */
    private fun stored(settings: StoredSettings) {
        val file = app.platform.storage.preferences(SettingsFormat.PREFERENCES)
        SettingsFormat.write(file.edit().clear(), SettingsFormat.toEntries(settings)).commit()
    }

    private fun launch(settings: StoredSettings = StoredSettings(lastView = interlaken, hintDismissed = true)) =
        Robolectric.buildActivity(MainActivity::class.java).also {
            stored(settings)
            it.setup()
            compose.waitForIdle()
        }

    /** Lets [ms] pass on the app's clock (the device's main looper) and the frames that follow. */
    private fun pass(ms: Long) {
        shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(ms))
        compose.waitForIdle()
    }

    private fun assertCentre(lat: Double, lon: Double, tolerance: Double = 0.0002) {
        val c = app.graph.camera.camera.value.center
        assertEquals("latitude", lat, c.lat, tolerance)
        assertEquals("longitude", lon, c.lon, tolerance)
    }

    private val map get() = compose.onNodeWithTag(TestIds.MAP)

    @Test
    fun aDragPansTheMapByTheDraggedDistanceAndComesToRest() {
        launch()
        map.performTouchInput {
            down(center)
            // 100 pt left in 10 moves, then held still so that the release flings nothing.
            repeat(10) { moveBy(Offset(-20f, 0f)) }
            repeat(8) { moveBy(Offset.Zero) }
            up()
        }
        compose.waitForIdle()
        assertCentre(46.6863, 7.880366)
        assertEquals(12.0, app.graph.camera.camera.value.zoom, 0.0)
        pass(CameraState.REST_MS)
        assertTrue(app.graph.camera.atRest.value)
    }

    @Test
    fun aDoubleTapZoomsInAboutTheTappedPoint() {
        launch()
        map.performTouchInput {
            val at = center + Offset(200f, 0f)
            click(at)
            advanceEventTime(100)
            click(at)
        }
        compose.waitForIdle()
        assertEquals(13.0, app.graph.camera.camera.value.zoom, 0.01)
        assertCentre(46.6863, 7.871783)
    }

    @Test
    fun aSingleTapCentresOnTheTappedPointOnceTheDoubleTapsWindowHasPassed() {
        launch()
        map.performTouchInput { click(center + Offset(200f, 0f)) }
        compose.waitForIdle()
        assertCentre(46.6863, 7.8632, 1e-9)
        pass(DOUBLE_TAP_MS)
        assertCentre(46.6863, 7.880366)
        assertEquals(12.0, app.graph.camera.camera.value.zoom, 0.0)
    }

    @Test
    fun aPinchZoomsAboutThePointBetweenTheFingers() {
        launch()
        map.performTouchInput {
            // The fingers 100 pt apart, then 200 pt: twice the distance is one level.
            down(0, center + Offset(-100f, 0f))
            down(1, center + Offset(100f, 0f))
            repeat(10) {
                updatePointerBy(0, Offset(-10f, 0f))
                updatePointerBy(1, Offset(10f, 0f))
                move()
            }
            up(0)
            up(1)
        }
        compose.waitForIdle()
        assertEquals(13.0, app.graph.camera.camera.value.zoom, 1e-6)
        assertCentre(46.6863, 7.8632, 1e-6)
    }

    @Test
    fun aTwoFingerTapZoomsOutByOneLevel() {
        launch()
        map.performTouchInput {
            down(0, center + Offset(-60f, 0f))
            down(1, center + Offset(60f, 0f))
            up(0)
            up(1)
        }
        compose.waitForIdle()
        assertEquals(11.0, app.graph.camera.camera.value.zoom, 1e-9)
        assertCentre(46.6863, 7.8632, 1e-9)
    }

    @Test
    fun theMapIsNamedAndOffersItsZoomAndPanActions() {
        launch()
        val node = map.fetchSemanticsNode()
        assertEquals(listOf(MAP_NAME), node.config[SemanticsProperties.ContentDescription])
        val actions = node.config[SemanticsActions.CustomActions]
        assertEquals(listOf(ZOOM_IN, ZOOM_OUT, PAN_NORTH, PAN_SOUTH, PAN_WEST, PAN_EAST), actions.map { it.label })

        fun act(label: String) {
            compose.runOnIdle { actions.single { it.label == label }.action() }
            compose.waitForIdle()
        }
        act(ZOOM_IN)
        assertEquals(13.0, app.graph.camera.camera.value.zoom, 1e-9)
        act(ZOOM_OUT)
        act(ZOOM_OUT)
        assertEquals(11.0, app.graph.camera.camera.value.zoom, 1e-9)
        assertCentre(46.6863, 7.8632, 1e-9)
        // A quarter of the view's 400 pt to the east at map zoom 11 is 100 pt.
        act(PAN_EAST)
        assertCentre(46.6863, 7.8632 + 100 * 360.0 / (512 * 2048), 1e-6)
        act(PAN_WEST)
        assertCentre(46.6863, 7.8632, 1e-6)
        act(PAN_NORTH)
        assertTrue(app.graph.camera.camera.value.center.lat > 46.6863)
        assertEquals("each action counts as a gesture", 6, app.graph.camera.gestures.value)
    }

    @Test
    fun theCrosshairMarksTheCentreOfTheWholeMap() {
        launch()
        val mapBox = map.fetchSemanticsNode().boundsInWindow
        val crosshair = compose.onNodeWithTag(TestIds.CROSSHAIR, useUnmergedTree = true).fetchSemanticsNode().boundsInWindow
        assertEquals(800f, mapBox.width, 0f)
        assertEquals(1700f, mapBox.height, 0f)
        assertEquals(mapBox.center.x, crosshair.center.x, 0.5f)
        assertEquals(mapBox.center.y, crosshair.center.y, 0.5f)
        assertEquals(48f, crosshair.width, 0f)
        assertEquals(48f, crosshair.height, 0f)
    }

    @Test
    fun theMapAsksForTheTilesInViewAtItsTileZoomFromOpenTopoMap() {
        online()
        launch()
        val sent = (app.platform as WithoutNetwork).http.sent
        // The tiles are looked for in storage first, on the platform's own threads, whose results
        // come back through the main looper.
        val until = System.nanoTime() + WAIT_MS * 1_000_000
        // The engine asks for the crosshair's elevation tile too (INFO-1): the map's own requests
        // are those to OpenTopoMap.
        val mapSent = { sent.filter { it.startsWith("https://tile.opentopomap.org/") } }
        while (mapSent().isEmpty() && System.nanoTime() < until) {
            shadowOf(Looper.getMainLooper()).idle()
            Thread.sleep(POLL_MS)
        }
        val tiles = app.graph.mapTiles
        assertTrue(
            "online: ${app.graph.connectivity.online.value}; the first tile: ${tiles.tile(
                tilesInView(app.graph.camera.area.value).first()
            )}",
            mapSent().isNotEmpty()
        )
        val view = tilesInView(app.graph.camera.area.value).map { "https://tile.opentopomap.org/${it.z}/${it.x}/${it.y}.png" }
        assertTrue("requests: $sent", mapSent().all { it in view })
        assertTrue(mapSent().all { it.startsWith("https://tile.opentopomap.org/13/") })
        assertTrue("requests: $sent", (sent - mapSent().toSet()).all { it.startsWith("https://tiles.mapterhorn.com/") })
    }

    /** Robolectric's own network has no validated internet access: so also the app's own platform (`AppStartTest`) sends nothing. */
    @Test
    fun offlineTheMapAsksForNoTile() {
        launch()
        val sent = (app.platform as WithoutNetwork).http.sent
        repeat(OFFLINE_POLLS) {
            shadowOf(Looper.getMainLooper()).idle()
            Thread.sleep(POLL_MS)
        }
        assertEquals(false, app.graph.connectivity.online.value)
        assertEquals(emptyList<String>(), sent)
    }

    @Test
    fun aReturnKeepsTheRestoredCameraAndALaunchShowsTheStartView() {
        launch(StoredSettings(lastView = interlaken, startAt = StartAt.ALPS_OVERVIEW, hintDismissed = true)).let { first ->
            assertEquals(ALPS_OVERVIEW, app.graph.camera.camera.value)
            map.performTouchInput {
                down(center)
                repeat(10) { moveBy(Offset(-20f, 0f)) }
                repeat(8) { moveBy(Offset.Zero) }
                up()
            }
            compose.waitForIdle()
            val moved = app.graph.camera.camera.value
            assertNotEquals(ALPS_OVERVIEW, moved)

            // The platform ends the app in the background; the return restores the camera (VIEW-4).
            val state = Bundle()
            first.saveInstanceState(state).pause().stop().destroy()
            app.endProcess()
            Robolectric.buildActivity(MainActivity::class.java).setup(state).also { compose.waitForIdle() }
            assertEquals(moved, app.graph.camera.camera.value)

            // A launch without the saved state, in the same process, shows the start view again.
            Robolectric.buildActivity(MainActivity::class.java).setup()
            compose.waitForIdle()
            assertEquals(ALPS_OVERVIEW, app.graph.camera.camera.value)
        }
    }

    /** The device is online (validated internet access, ANDROID-3) before the graph is built. */
    private fun online() {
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

    private companion object {
        const val WAIT_MS = 5_000L
        const val POLL_MS = 10L
        const val OFFLINE_POLLS = 30
    }
}
