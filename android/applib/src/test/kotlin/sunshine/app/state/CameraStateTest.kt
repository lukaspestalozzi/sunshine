package sunshine.app.state

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import kotlin.math.pow
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import sunshine.app.data.FakeClock
import sunshine.app.data.Settings
import sunshine.app.data.SettingsFormat
import sunshine.app.data.StartAt
import sunshine.app.data.StoredSettings
import sunshine.app.data.storeSettings
import sunshine.app.platform.Cancellable
import sunshine.app.platform.Clock
import sunshine.app.platform.Platform
import sunshine.app.platform.Position
import sunshine.app.platform.RealPlatform
import sunshine.core.Camera
import sunshine.core.LatLon
import sunshine.core.MAX_LATITUDE
import sunshine.core.toWorld

/**
 * The map's camera (VIEW-6 to VIEW-9, EARTH-2, EARTH-4): the moves of the gestures against the
 * scenarios' numbers, the rest timer on the app's clock, the motions, the start view of a launch
 * and the last view stored.
 */
@RunWith(RobolectricTestRunner::class)
class CameraStateTest {
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val clock = FakeClock()
    private val platform: Platform = object : Platform by RealPlatform(context) {
        override val clock: Clock = this@CameraStateTest.clock
    }

    private val interlaken = Camera(LatLon(46.6863, 7.8632), 12.0)

    private lateinit var settings: Settings

    /** The camera of a graph built over the stored [stored] settings, launched as the map view does at a launch. */
    private fun camera(stored: StoredSettings = StoredSettings(lastView = interlaken), launch: Boolean = true): CameraState {
        storeSettings(platform.storage, stored)
        settings = Settings(platform)
        val camera = CameraState(platform, settings, LocationState(platform))
        camera.setViewSize(400.0, 850.0)
        if (launch) camera.launch()
        return camera
    }

    /** Motions that run only when the test says so. */
    private class Steps : CameraState.Motions {
        class Run(val durationMs: Int, val curve: CameraState.Curve, val frame: (Float) -> Unit, val done: () -> Unit) {
            var cancelled = false

            fun finish() {
                frame(1f)
                done()
            }
        }

        val runs = ArrayList<Run>()

        override fun run(durationMs: Int, curve: CameraState.Curve, frame: (Float) -> Unit, done: () -> Unit): Cancellable {
            val run = Run(durationMs, curve, frame, done)
            runs += run
            return Cancellable { run.cancelled = true }
        }
    }

    private fun assertCentre(lat: Double, lon: Double, camera: CameraState, tolerance: Double = 0.0002) {
        val c = camera.camera.value.center
        assertEquals("latitude of ${camera.camera.value}", lat, c.lat, tolerance)
        assertEquals("longitude of ${camera.camera.value}", lon, c.lon, tolerance)
    }

    // --- VIEW-6: the moves of the gestures ---------------------------------------------------------

    @Test
    fun aDragPansByTheDraggedDistance() {
        val left = camera()
        left.gestureStarted()
        left.panBy(-100.0, 0.0)
        assertCentre(46.6863, 7.880366, left)
        assertEquals(12.0, left.camera.value.zoom, 0.0)

        val up = camera()
        up.gestureStarted()
        up.panBy(0.0, -100.0)
        assertCentre(46.674523, 7.8632, up)
    }

    @Test
    fun aDoubleTapZoomsInByOneLevelAboutTheTappedPoint() {
        val right = camera()
        right.zoomBy(1.0, 100.0, 0.0)
        assertEquals(13.0, right.camera.value.zoom, 0.01)
        assertCentre(46.6863, 7.871783, right)

        val offAxes = camera()
        offAxes.zoomBy(1.0, 80.0, -40.0)
        assertEquals(13.0, offAxes.camera.value.zoom, 0.0)
        assertCentre(46.688655, 7.870067, offAxes)
    }

    @Test
    fun aZoomKeepsThePositionUnderItsFocusInPlace() {
        for (zoom in listOf(12.3, 14.0, 16.5)) {
            for ((dx, dy) in listOf(120.0 to -300.0, -180.0 to 400.0)) {
                val from = Camera(LatLon(46.6863, 7.8632), zoom)
                val to = CameraState.zoomedAbout(from, zoom - 0.7, dx, dy)
                // The focus's world point at each zoom, from each camera's centre.
                val before = toWorld(from.center, from.zoom)
                val after = toWorld(to.center, to.zoom)
                val scale = 2.0.pow(to.zoom - from.zoom)
                assertEquals((before[0] + dx) * scale, after[0] + dx, 1e-6)
                assertEquals((before[1] + dy) * scale, after[1] + dy, 1e-6)
            }
        }
    }

    @Test
    fun aSingleTapCentresOnTheTappedPointKeepingTheZoom() {
        val right = camera()
        right.centreOn(100.0, 0.0)
        assertCentre(46.6863, 7.880366, right)
        assertEquals(12.0, right.camera.value.zoom, 0.0)

        val offAxes = camera()
        offAxes.centreOn(80.0, -40.0)
        assertCentre(46.691010, 7.876933, offAxes)
        assertEquals(12.0, offAxes.camera.value.zoom, 0.0)
    }

    @Test
    fun aPinchZoomsAboutItsCentreWithinZoom5To17() {
        val camera = camera()
        camera.gestureStarted()
        camera.zoomAbout(2.0, 0.0, 0.0)
        assertEquals(13.0, camera.camera.value.zoom, 1e-9)
        assertCentre(46.6863, 7.8632, camera, 1e-9)
        camera.zoomAbout(0.25, 0.0, 0.0)
        assertEquals(11.0, camera.camera.value.zoom, 1e-9)
        camera.zoomAbout(2.0.pow(10), 0.0, 0.0)
        assertEquals(17.0, camera.camera.value.zoom, 0.0)
        camera.zoomAbout(2.0.pow(-20), 0.0, 0.0)
        assertEquals(5.0, camera.camera.value.zoom, 0.0)
        // A fraction of a level is kept (EARTH-4).
        camera.zoomAbout(2.0.pow(0.37), 0.0, 0.0)
        assertEquals(5.37, camera.camera.value.zoom, 1e-9)
    }

    @Test
    fun aZoomStepAtTheLimitChangesNothing() {
        val camera = camera(StoredSettings(lastView = Camera(interlaken.center, 17.0)))
        var heard = 0
        camera.listen { heard++ }
        camera.zoomBy(1.0, 100.0, 0.0)
        assertEquals(Camera(interlaken.center, 17.0), camera.camera.value)
        assertEquals(0, heard)
        assertTrue(camera.atRest.value)
    }

    // --- EARTH-2: the map's limits -----------------------------------------------------------------

    @Test
    fun theCentreStaysWithinTheMapsLatitudeLimitAndTheLongitudeWraps() {
        val camera = camera(StoredSettings(lastView = Camera(LatLon(84.0, 179.9), 5.0)))
        camera.gestureStarted()
        camera.panBy(0.0, 100_000.0)
        assertEquals(MAX_LATITUDE, camera.camera.value.center.lat, 1e-9)
        camera.panBy(0.0, -1_000_000.0)
        assertEquals(-MAX_LATITUDE, camera.camera.value.center.lat, 1e-9)
        // 512 · 2^5 pt is the whole world at zoom 5: 10 pt is 0.22° east, past 180°.
        camera.panBy(-10.0, 0.0)
        val lon = camera.camera.value.center.lon
        assertTrue("$lon lies just past the antimeridian, within ±180°", lon < -179.0 && lon >= -180.0)
    }

    @Test
    fun aStoredViewBeyondTheLatitudeLimitOpensAtTheLimit() {
        // SettingsFormat refuses such a view; the camera reads the entry itself (EARTH-2).
        val file = platform.storage.preferences(SettingsFormat.preferencesOf(SettingsFormat.LAST_VIEW))
        file.edit().clear().putString(SettingsFormat.LAST_VIEW, "89.0,7.8632,12.0").commit()
        settings = Settings(platform)
        assertNull(settings.values.value.lastView)
        val camera = CameraState(platform, settings, LocationState(platform))
        assertEquals(Camera(LatLon(MAX_LATITUDE, 7.8632), 12.0), camera.camera.value)
        camera.launch()
        assertEquals(Camera(LatLon(MAX_LATITUDE, 7.8632), 12.0), camera.camera.value)
    }

    // --- VIEW-8: at rest -------------------------------------------------------------------------

    @Test
    fun theCameraIsAtRest200MsAfterItsLastMoveAlsoWhileTheFingerStaysDown() {
        val camera = camera()
        var heard = 0
        camera.listen { heard++ }
        camera.gestureStarted()
        assertTrue(camera.atRest.value)
        camera.panBy(-20.0, 0.0)
        assertFalse(camera.atRest.value)
        clock.advance(150)
        camera.panBy(-20.0, 0.0)
        clock.advance(199)
        assertFalse(camera.atRest.value)
        clock.advance(1)
        assertTrue(camera.atRest.value)
        assertEquals(3, heard)
        assertEquals(listOf<String>(), clock.pending())
    }

    @Test
    fun aMoveThatChangesNothingDoesNotStartTheRestTimer() {
        val camera = camera()
        camera.gestureStarted()
        camera.panBy(0.0, 0.0)
        camera.zoomAbout(1.0, 10.0, 10.0)
        assertTrue(camera.atRest.value)
        assertEquals(listOf<String>(), clock.pending())
    }

    @Test
    fun aJumpIsAtRestAtOnce() {
        val camera = camera()
        camera.gestureStarted()
        camera.panBy(-20.0, 0.0)
        assertFalse(camera.atRest.value)
        val lauterbrunnen = Camera(LatLon(46.5935, 7.9091), 13.0)
        camera.moveTo(lauterbrunnen)
        assertEquals(lauterbrunnen, camera.camera.value)
        assertTrue(camera.atRest.value)
        assertEquals(listOf<String>(), clock.pending())
    }

    @Test
    fun theAreaFollowsTheCameraAndTheViewsSize() {
        val camera = camera()
        assertEquals(interlaken.center, camera.area.value.center)
        assertEquals(400.0, camera.area.value.widthPt, 0.0)
        assertEquals(850.0, camera.area.value.heightPt, 0.0)
        camera.setViewSize(850.0, 400.0)
        assertEquals(850.0, camera.area.value.widthPt, 0.0)
        camera.panBy(-100.0, 0.0)
        assertEquals(camera.camera.value.center, camera.area.value.center)
        assertEquals(12.0, camera.area.value.zoom, 0.0)
    }

    // --- Motions on the UI toolkit's clock -----------------------------------------------------------

    @Test
    fun motionsRunOnTheAttachedClockWithTheirDurations() {
        val camera = camera()
        val steps = Steps()
        camera.attach(steps)

        camera.zoomBy(1.0)
        assertEquals(CameraState.ZOOM_STEP_MS, steps.runs.last().durationMs)
        assertEquals(interlaken, camera.camera.value)
        steps.runs.last().frame(0.5f)
        assertEquals(12.5, camera.camera.value.zoom, 1e-9)
        assertFalse(camera.atRest.value)
        steps.runs.last().finish()
        assertEquals(13.0, camera.camera.value.zoom, 1e-9)
        clock.advance(CameraState.REST_MS)
        assertTrue(camera.atRest.value)

        camera.centreOn(100.0, 0.0)
        assertEquals(CameraState.PLACE_MS, steps.runs.last().durationMs)
        steps.runs.last().finish()

        camera.animateTo(Camera(LatLon(46.5935, 7.9091), 14.0))
        assertEquals(CameraState.PLACE_MS, steps.runs.last().durationMs)
        steps.runs.last().finish()
        assertEquals(Camera(LatLon(46.5935, 7.9091), 14.0), camera.camera.value)
    }

    @Test
    fun aFingerStopsAMotionWhereItIs() {
        val camera = camera()
        val steps = Steps()
        camera.attach(steps)
        camera.centreOn(100.0, 0.0)
        val run = steps.runs.last()
        run.frame(0.5f)
        val there = camera.camera.value
        camera.gestureStarted()
        assertTrue(run.cancelled)
        run.frame(0.8f)
        assertEquals(there, camera.camera.value)
    }

    @Test
    fun aFlingSlowsDownWithinItsLongestTime() {
        val camera = camera()
        val steps = Steps()
        camera.attach(steps)
        camera.gestureStarted()
        camera.fling(40.0, 0.0)
        assertTrue("below the slowest fling", steps.runs.isEmpty())

        camera.fling(-1000.0, 0.0)
        val slow = steps.runs.last()
        assertEquals(CameraState.Curve.DECELERATE, slow.curve)
        assertEquals(200, slow.durationMs)
        slow.finish()
        // 1000 pt/s slowing evenly to a stop in 0.2 s goes 100 pt.
        assertCentre(46.6863, 7.880366, camera, 1e-6)

        camera.fling(0.0, 20_000.0)
        assertEquals(CameraState.FLING_MAX_MS, steps.runs.last().durationMs)
    }

    @Test
    fun withoutAttachedMotionsAMotionEndsAtOnce() {
        val camera = camera()
        val steps = Steps()
        val handle = camera.attach(steps)
        handle.cancel()
        camera.zoomBy(1.0)
        assertTrue(steps.runs.isEmpty())
        assertEquals(13.0, camera.camera.value.zoom, 0.0)
        assertTrue(camera.atRest.value)
    }

    @Test
    fun gesturesAreCounted() {
        val camera = camera()
        assertEquals(0, camera.gestures.value)
        camera.gestureStarted()
        camera.gestureStarted()
        assertEquals(2, camera.gestures.value)
    }

    // --- VIEW-9: the start view and the last view -------------------------------------------------

    @Test
    fun aLaunchShowsTheStartAtView() {
        val lauterbrunnen = Camera(LatLon(46.5935, 7.9091), 13.0)
        assertEquals(lauterbrunnen, camera(StoredSettings(lastView = lauterbrunnen)).camera.value)
        assertEquals(ALPS_OVERVIEW, camera(StoredSettings()).camera.value)
        assertEquals(ALPS_OVERVIEW, camera(StoredSettings(lastView = lauterbrunnen, startAt = StartAt.ALPS_OVERVIEW)).camera.value)
        assertEquals(lauterbrunnen, camera(StoredSettings(lastView = lauterbrunnen, startAt = StartAt.MY_LOCATION)).camera.value)
    }

    @Test
    fun aLaunchInTheSameProcessShowsTheStartViewAgain() {
        val camera = camera()
        camera.gestureStarted()
        camera.panBy(-100.0, 0.0)
        clock.advance(CameraState.REST_MS)
        settings.update { it.copy(startAt = StartAt.ALPS_OVERVIEW) }
        camera.launch()
        assertEquals(ALPS_OVERVIEW, camera.camera.value)
        assertTrue(camera.atRest.value)
    }

    @Test
    fun theLastViewIsStoredAtRestInTheBackgroundAndWhenTheMapLeaves() {
        val camera = camera()
        camera.gestureStarted()
        camera.panBy(-100.0, 0.0)
        assertEquals(interlaken, settings.values.value.lastView)
        clock.advance(CameraState.REST_MS)
        assertEquals(camera.camera.value, settings.values.value.lastView)

        camera.panBy(-100.0, 0.0)
        camera.onBackground()
        assertEquals(camera.camera.value, settings.values.value.lastView)

        camera.panBy(-100.0, 0.0)
        camera.leftMap()
        assertEquals(camera.camera.value, settings.values.value.lastView)
    }

    @Test
    fun myLocationMovesOnceToTheFirstFreshPositionAfterTheLaunchKeepingTheZoom() {
        val camera = camera(StoredSettings(lastView = Camera(interlaken.center, 14.0), startAt = StartAt.MY_LOCATION))
        val lauterbrunnen = Position(46.5935, 7.9091, 10.0)
        val grindelwald = Position(46.6242, 8.0414, 10.0)
        camera.positionChanged(null, false)
        camera.positionChanged(lauterbrunnen, fresh = false)
        assertEquals(Camera(interlaken.center, 14.0), camera.camera.value)

        camera.positionChanged(lauterbrunnen, fresh = true)
        assertEquals(Camera(LatLon(46.5935, 7.9091), 14.0), camera.camera.value)
        camera.positionChanged(grindelwald, fresh = true)
        assertEquals(Camera(LatLon(46.5935, 7.9091), 14.0), camera.camera.value)
    }

    @Test
    fun myLocationDoesNotMoveTheMapAfterTheUserHasMovedIt() {
        val camera = camera(StoredSettings(lastView = interlaken, startAt = StartAt.MY_LOCATION))
        camera.gestureStarted()
        camera.panBy(-100.0, 0.0)
        val moved = camera.camera.value
        camera.positionChanged(Position(46.5935, 7.9091, 10.0), fresh = true)
        assertEquals(moved, camera.camera.value)
    }

    @Test
    fun withoutALaunchAPositionMovesNothing() {
        // A return restores the camera (moveTo) and is no launch (VIEW-4, VIEW-9).
        val camera = camera(StoredSettings(lastView = interlaken, startAt = StartAt.MY_LOCATION), launch = false)
        val restored = Camera(LatLon(46.5935, 7.9091), 13.0)
        camera.moveTo(restored)
        camera.positionChanged(Position(46.6242, 8.0414, 10.0), fresh = true)
        assertEquals(restored, camera.camera.value)
    }

    @Test
    fun lastViewOrLaunchWithOtherStartAtsNeverFollowAPosition() {
        val camera = camera(StoredSettings(lastView = interlaken, startAt = StartAt.LAST_VIEW))
        camera.positionChanged(Position(46.5935, 7.9091, 10.0), fresh = true)
        assertEquals(interlaken, camera.camera.value)
    }

    @Test
    fun aClosedCameraNoLongerMovesOrCallsItsListeners() {
        val camera = camera()
        var heard = 0
        camera.listen { heard++ }
        camera.gestureStarted()
        camera.panBy(-20.0, 0.0)
        val moved = camera.camera.value
        camera.close()
        camera.panBy(-20.0, 0.0)
        camera.moveTo(interlaken)
        clock.advance(1000)
        assertEquals(1, heard)
        assertEquals(moved, camera.camera.value)
    }
}
