package sunshine.jvm.device

import android.Manifest
import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.location.LocationRequest
import android.os.Looper
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import java.time.Duration
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.android.controller.ActivityController
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowDialog
import sunshine.harness.app.HarnessApplication
import sunshine.harness.geo.Position
import sunshine.harness.run.AccessWord
import sunshine.harness.run.AnswerWord
import sunshine.harness.steps.PermissionTexts

/** The JVM's model of location and its permission dialogs (STEPS.md 4.4, 4.8), against Android's own APIs. */
@RunWith(RobolectricTestRunner::class)
@Config(application = HarnessApplication::class)
class JvmPositionsTest {
    private lateinit var positions: JvmPositions
    private var now = 1_766_000_000_000L
    private lateinit var controller: ActivityController<ComponentActivity>
    private val activity get() = controller.get()
    private val answers = ArrayList<Map<String, Boolean>>()
    private var key = 0

    @Before
    fun start() {
        positions = JvmDevice().positions
        positions.nowMs = { now }
        controller = Robolectric.buildActivity(ComponentActivity::class.java).setup()
    }

    private fun ask(vararg permissions: String) {
        val launcher = activity.activityResultRegistry.register("ask-${key++}", ActivityResultContracts.RequestMultiplePermissions()) {
            answers.add(it)
        }
        launcher.launch(arrayOf(*permissions))
        idle()
    }

    private fun idle() = shadowOf(Looper.getMainLooper()).idle()

    private fun askLocation() = ask(JvmPositions.FINE, JvmPositions.COARSE)

    private val locationManager get() = activity.getSystemService(Context.LOCATION_SERVICE) as LocationManager

    @Test
    fun theDeviceStartsWithLocationOnAndAccessNotDecided() {
        assertEquals(AccessWord.NOT_DECIDED, positions.access)
        assertFalse(positions.dialog.shown())
        assertTrue(locationManager.isLocationEnabled)
        assertTrue(LocationManager.FUSED_PROVIDER in locationManager.allProviders)
        assertTrue(positions.requests().isEmpty())
        assertFalse(activity.shouldShowRequestPermissionRationale(JvmPositions.FINE))
    }

    @Test
    fun askingForBothPrecisionsOpensTheDialogThatOffersBoth() {
        askLocation()
        assertTrue(positions.dialog.shown())
        assertEquals(PermissionTexts.LOCATION, positions.dialog.text())
        assertTrue(positions.dialog.offersBothPrecisions())
        assertFalse(positions.notificationDialog.shown())
        assertTrue(ShadowDialog.getLatestDialog().isShowing)
        assertTrue(answers.isEmpty())
        positions.dialog.choose(AnswerWord.ALLOWS_PRECISE)
        idle()
        assertEquals(listOf(mapOf(JvmPositions.FINE to true, JvmPositions.COARSE to true)), answers)
        assertEquals(AccessWord.PRECISE, positions.access)
        assertFalse(positions.dialog.shown())
        assertFalse(ShadowDialog.getLatestDialog().isShowing)
        assertEquals(listOf(listOf(JvmPositions.FINE, JvmPositions.COARSE)), positions.askedPermissions())
    }

    @Test
    fun askingForApproximateAccessAloneOpensTheDialogOfOnePrecision() {
        ask(JvmPositions.COARSE)
        assertTrue(positions.dialog.shown())
        assertEquals(PermissionTexts.LOCATION_APPROXIMATE, positions.dialog.text())
        assertFalse(positions.dialog.offersBothPrecisions())
    }

    @Test
    fun approximateAccessThenAskingAgainOpensTheUpgrade() {
        askLocation()
        positions.dialog.choose(AnswerWord.ALLOWS_APPROXIMATE)
        idle()
        assertEquals(mapOf(JvmPositions.FINE to false, JvmPositions.COARSE to true), answers.single())
        assertEquals(AccessWord.APPROXIMATE, positions.access)
        askLocation()
        assertTrue(positions.dialog.shown())
        assertEquals(PermissionTexts.LOCATION_UPGRADE, positions.dialog.text())
        assertFalse(positions.dialog.offersBothPrecisions())
        positions.dialog.choose(AnswerWord.ALLOWS_PRECISE)
        idle()
        assertEquals(AccessWord.PRECISE, positions.access)
    }

    @Test
    fun aRequestForApproximateAccessAloneOffersNoPrecision() {
        ask(JvmPositions.COARSE)
        assertTrue(positions.dialog.shown())
        assertFalse(positions.dialog.offersBothPrecisions())
        try {
            positions.dialog.choose(AnswerWord.ALLOWS_PRECISE)
            fail("precise access is not offered")
        } catch (e: IllegalArgumentException) {
            assertTrue(e.message!!.contains("no precise access"))
        }
        positions.dialog.choose(AnswerWord.ALLOWS_APPROXIMATE)
        idle()
        assertEquals(AccessWord.APPROXIMATE, positions.access)
    }

    @Test
    fun aRequestForPreciseAccessAloneIsRefusedWithoutADialog() {
        ask(JvmPositions.FINE)
        assertFalse(positions.dialog.shown())
        assertEquals(mapOf(JvmPositions.FINE to false), answers.single())
    }

    @Test
    fun theSecondRefusalIsRemembered() {
        askLocation()
        positions.dialog.choose(AnswerWord.REFUSES)
        idle()
        assertEquals(AccessWord.REFUSED, positions.access)
        assertTrue(activity.shouldShowRequestPermissionRationale(JvmPositions.FINE))
        askLocation()
        assertTrue(positions.dialog.shown())
        positions.dialog.choose(AnswerWord.REFUSES)
        idle()
        assertEquals(AccessWord.REFUSED_FOR_GOOD, positions.access)
        assertFalse(activity.shouldShowRequestPermissionRationale(JvmPositions.FINE))
        askLocation()
        assertFalse(positions.dialog.shown())
        assertEquals(3, answers.size)
        assertEquals(mapOf(JvmPositions.FINE to false, JvmPositions.COARSE to false), answers.last())
    }

    @Test
    fun refusingForGoodIsRememberedAtOnce() {
        askLocation()
        positions.dialog.choose(AnswerWord.REFUSES_FOR_GOOD)
        idle()
        assertEquals(AccessWord.REFUSED_FOR_GOOD, positions.access)
        askLocation()
        assertFalse(positions.dialog.shown())
    }

    @Test
    fun closingTheDialogRefusesWithoutCounting() {
        askLocation()
        positions.dialog.choose(AnswerWord.CLOSES)
        idle()
        assertEquals(AccessWord.NOT_DECIDED, positions.access)
        assertEquals(mapOf(JvmPositions.FINE to false, JvmPositions.COARSE to false), answers.single())
    }

    @Test
    fun grantedAccessIsAnsweredWithoutADialog() {
        positions.access = AccessWord.PRECISE
        askLocation()
        assertFalse(positions.dialog.shown())
        assertEquals(mapOf(JvmPositions.FINE to true, JvmPositions.COARSE to true), answers.single())
    }

    @Test
    fun theAccessOfStep26IsThePlatformsOwn() {
        positions.access = AccessWord.APPROXIMATE
        assertFalse(granted(JvmPositions.FINE))
        assertTrue(granted(JvmPositions.COARSE))
        positions.access = AccessWord.REFUSED
        assertFalse(granted(JvmPositions.COARSE))
        assertTrue(activity.shouldShowRequestPermissionRationale(JvmPositions.COARSE))
        assertEquals(AccessWord.REFUSED, positions.access)
        for (word in AccessWord.entries) {
            positions.access = word
            assertEquals(word, positions.access)
        }
    }

    @Test
    fun onlyThisTimeEndsAfterAMinuteInTheBackground() {
        askLocation()
        positions.dialog.choose(AnswerWord.ALLOWS_ONCE)
        idle()
        assertEquals(AccessWord.PRECISE_THIS_SESSION, positions.access)
        controller.pause().stop()
        now += 59_000
        controller.restart().resume()
        assertEquals(AccessWord.PRECISE_THIS_SESSION, positions.access)
        controller.pause().stop()
        now += 60_000
        controller.restart().resume()
        assertEquals(AccessWord.NOT_DECIDED, positions.access)
    }

    @Test
    fun onlyThisTimeEndsWithTheProcess() {
        positions.access = AccessWord.PRECISE_THIS_SESSION
        // The process ends without onDestroy; the next launch creates a new activity.
        Robolectric.buildActivity(ComponentActivity::class.java).setup()
        assertEquals(AccessWord.NOT_DECIDED, positions.access)
    }

    @Test
    fun theDialogClosesWithItsActivity() {
        askLocation()
        controller.pause().stop().destroy()
        assertFalse(positions.dialog.shown())
    }

    @Test
    fun askingForNotificationsOpensTheirDialog() {
        ask(JvmPositions.NOTIFY)
        assertTrue(positions.notificationDialog.shown())
        assertFalse(positions.dialog.shown())
        assertEquals(PermissionTexts.NOTIFICATIONS, positions.notificationDialog.text())
        positions.notificationDialog.choose(AnswerWord.REFUSES)
        idle()
        assertEquals(mapOf(JvmPositions.NOTIFY to false), answers.single())
        assertFalse(positions.notificationDialog.shown())
    }

    @Test
    fun aReportedPositionReachesARequestWithAccessOncePerShortestInterval() {
        positions.access = AccessWord.PRECISE
        val got = ArrayList<Location>()
        val listener = LocationListener { got.add(it) }
        val request = LocationRequest.Builder(
            1000
        ).setMinUpdateIntervalMillis(1000).setQuality(LocationRequest.QUALITY_HIGH_ACCURACY).build()
        locationManager.requestLocationUpdates(LocationManager.GPS_PROVIDER, request, activity.mainExecutor, listener)
        val requests = positions.requests()
        assertEquals(1, requests.size)
        assertTrue(requests.single().highestAccuracy)
        positions.give(Position(46.6863, 7.8632), 25.0)
        idle()
        assertEquals(1, got.size)
        assertEquals(46.6863, got[0].latitude, 1e-9)
        assertEquals(25f, got[0].accuracy)
        assertEquals(now, got[0].time)
        // The platform withholds a position before the shortest interval has passed.
        positions.give(Position(46.6, 7.9), 10.0)
        idle()
        assertEquals(1, got.size)
        shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(1000))
        positions.give(Position(46.6, 7.9), null)
        idle()
        assertEquals(2, got.size)
        assertFalse(got[1].hasAccuracy())
        locationManager.removeUpdates(listener)
        assertTrue(positions.requests().isEmpty())
    }

    @Test
    fun withApproximateAccessTheAppGetsTheCoarsePosition() {
        positions.access = AccessWord.APPROXIMATE
        val got = ArrayList<Location>()
        locationManager.requestLocationUpdates(LocationManager.FUSED_PROVIDER, 1000L, 0f, { got.add(it) }, Looper.getMainLooper())
        positions.give(Position(46.6242, 8.0414), 25.0)
        idle()
        // Snapped to the platform's grid of 2 km: the latitude as the emulator gave it in round 6.
        val step = 2000.0 / 111_000.0
        assertEquals(1, got.size)
        assertEquals(2588 * step, got[0].latitude, 1e-9)
        assertEquals(46.630631, got[0].latitude, 1e-6)
        val lonStep = step / kotlin.math.cos(Math.toRadians(got[0].latitude))
        assertEquals(306 * lonStep, got[0].longitude, 1e-9)
        assertEquals(2000f, got[0].accuracy)
        assertFalse(got[0].hasAltitude())
        assertEquals(got[0].latitude, locationManager.getLastKnownLocation(LocationManager.GPS_PROVIDER)!!.latitude, 1e-9)
        // With precise access the position is the device's own.
        positions.access = AccessWord.PRECISE
        shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(1000))
        positions.give(Position(46.6242, 8.0414), 25.0)
        idle()
        assertEquals(46.6242, got.last().latitude, 1e-9)
        assertEquals(25f, got.last().accuracy)
    }

    @Test
    fun withoutAccessAPositionOnlyBecomesTheLastKnown() {
        val got = ArrayList<Location>()
        // Robolectric checks no permission: the model withholds the position.
        locationManager.requestLocationUpdates(LocationManager.FUSED_PROVIDER, 1000L, 0f, { got.add(it) }, Looper.getMainLooper())
        positions.give(Position(46.6863, 7.8632), 10.0)
        idle()
        assertTrue(got.isEmpty())
        assertEquals(46.6863, locationManager.getLastKnownLocation(LocationManager.GPS_PROVIDER)!!.latitude, 1e-9)
    }

    @Test
    fun withLocationSwitchedOffNoPositionIsReported() {
        positions.access = AccessWord.PRECISE
        positions.switch(false)
        assertFalse(locationManager.isLocationEnabled)
        positions.give(Position(46.6863, 7.8632), 10.0)
        assertNull(locationManager.getLastKnownLocation(LocationManager.GPS_PROVIDER))
        positions.switch(true)
        assertTrue(locationManager.isLocationEnabled)
    }

    @Test
    fun theLastKnownPositionHasItsAge() {
        positions.lastKnown(Position(46.6863, 7.8632), 3_600_000L)
        val last = locationManager.getLastKnownLocation(LocationManager.FUSED_PROVIDER)!!
        assertEquals(now - 3_600_000L, last.time)
        assertEquals(46.6863, last.latitude, 1e-9)
    }

    @Test
    fun theHeadingReachesTheSensorsListenersAlsoLaterOnes() {
        val sensors = activity.getSystemService(Context.SENSOR_SERVICE) as SensorManager
        val rotation = ArrayList<SensorEvent>()
        val listener = listener { rotation.add(it) }
        sensors.registerListener(listener, sensors.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR), SensorManager.SENSOR_DELAY_UI)
        idle()
        assertTrue("no heading before step 203", rotation.isEmpty())
        positions.heading(90.0)
        assertEquals(1, rotation.size)
        assertEquals(90.0, azimuthOfRotation(rotation[0].values), 1e-3)
        // A listener registered later gets the heading when the main thread is next idle.
        val heading = ArrayList<SensorEvent>()
        val accelerometer = ArrayList<SensorEvent>()
        val magnetic = ArrayList<SensorEvent>()
        sensors.registerListener(listener { heading.add(it) }, sensors.getDefaultSensor(Sensor.TYPE_HEADING), SensorManager.SENSOR_DELAY_UI)
        sensors.registerListener(
            listener {
                accelerometer.add(it)
            },
            sensors.getDefaultSensor(Sensor.TYPE_ACCELEROMETER),
            SensorManager.SENSOR_DELAY_UI
        )
        sensors.registerListener(
            listener {
                magnetic.add(it)
            },
            sensors.getDefaultSensor(Sensor.TYPE_MAGNETIC_FIELD),
            SensorManager.SENSOR_DELAY_UI
        )
        // The main thread runs a message and becomes idle again (the app's own work after it registered).
        android.os.Handler(Looper.getMainLooper()).post {}
        idle()
        assertEquals(90f, heading.single().values[0])
        val r = FloatArray(9)
        assertTrue(SensorManager.getRotationMatrix(r, null, accelerometer.single().values, magnetic.single().values))
        val orientation = SensorManager.getOrientation(r, FloatArray(3))
        assertEquals(90.0, Math.toDegrees(orientation[0].toDouble()), 1e-3)
        assertEquals("each listener once per heading", 1, rotation.size)
    }

    @Test
    fun theAppDeclaresNoLocationInTheBackground() {
        val declared = positions.declaredPermissions()
        assertTrue(declared.toString(), JvmPositions.FINE in declared)
        assertFalse(Manifest.permission.ACCESS_BACKGROUND_LOCATION in declared)
    }

    private fun granted(permission: String) =
        activity.checkSelfPermission(permission) == android.content.pm.PackageManager.PERMISSION_GRANTED

    private fun listener(onEvent: (SensorEvent) -> Unit) = object : SensorEventListener {
        override fun onSensorChanged(event: SensorEvent) = onEvent(event)

        override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}
    }

    private fun azimuthOfRotation(values: FloatArray): Double {
        val r = FloatArray(9)
        SensorManager.getRotationMatrixFromVector(r, values)
        val o = SensorManager.getOrientation(r, FloatArray(3))
        return (Math.toDegrees(o[0].toDouble()) + 360.0) % 360.0
    }
}
