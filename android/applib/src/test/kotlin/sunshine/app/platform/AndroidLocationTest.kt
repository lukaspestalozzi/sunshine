package sunshine.app.platform

import android.Manifest
import android.app.Activity
import android.app.Application
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.location.LocationRequest
import android.os.Looper
import androidx.activity.ComponentActivity
import androidx.test.core.app.ApplicationProvider
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.android.controller.ActivityController
import sunshine.app.testhook.PositionRequest

/** The platform's location over Android's `LocationManager` (POS-2, POS-5, ANDROID-2, ANDROID-3). */
@RunWith(RobolectricTestRunner::class)
class AndroidLocationTest {
    private val app: Application = ApplicationProvider.getApplicationContext()
    private val manager = app.getSystemService(Context.LOCATION_SERVICE) as LocationManager
    private val shadow get() = shadowOf(manager)
    private val tasks = RealTasks(1, android.os.Handler(Looper.getMainLooper()))
    private val location = AndroidLocation(app, tasks)
    private val controller: ActivityController<ComponentActivity> = Robolectric.buildActivity(ComponentActivity::class.java).setup()
    private val activity: ComponentActivity get() = controller.get()
    private val positions = ArrayList<Position>()

    @After
    fun end() {
        controller.pause().stop().destroy()
    }

    private fun grant(vararg permissions: String) = shadowOf(app).grantPermissions(*permissions)

    private fun fused() {
        shadow.setProviderEnabled(LocationManager.FUSED_PROVIDER, true)
    }

    private fun fix(provider: String, lat: Double, lon: Double, accuracy: Float?) = Location(provider).apply {
        latitude = lat
        longitude = lon
        if (accuracy != null) this.accuracy = accuracy
        time = System.currentTimeMillis()
        elapsedRealtimeNanos = android.os.SystemClock.elapsedRealtimeNanos()
    }

    private fun idle() = shadowOf(Looper.getMainLooper()).idle()

    @Test
    fun accessFollowsTheGrantedPermissions() {
        assertEquals(Access.NONE, location.access())
        grant(Manifest.permission.ACCESS_COARSE_LOCATION)
        assertEquals(Access.APPROXIMATE, location.access())
        grant(Manifest.permission.ACCESS_FINE_LOCATION)
        assertEquals(Access.PRECISE, location.access())
    }

    @Test
    fun theSwitchIsTheDevicesLocationSetting() {
        shadow.setLocationEnabled(true)
        assertTrue(location.switchedOn())
        shadow.setLocationEnabled(false)
        assertFalse(location.switchedOn())
    }

    @Test
    fun withoutAccessNothingIsRequested() {
        fused()
        location.start { positions += it }
        assertTrue(shadow.getLocationRequests(LocationManager.FUSED_PROVIDER).isEmpty())
        assertTrue(shadow.getLocationRequests(LocationManager.GPS_PROVIDER).isEmpty())
        assertNull(location.requested)
    }

    @Test
    fun theFusedProviderIsAskedForTheHighestAccuracyAtMostOnceASecond() {
        fused()
        grant(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)
        val running = location.start { positions += it }
        val requests = shadow.getLocationRequests(LocationManager.FUSED_PROVIDER)
        assertEquals(1, requests.size)
        assertEquals(LocationRequest.QUALITY_HIGH_ACCURACY, requests[0].quality)
        assertEquals(1_000L, requests[0].intervalMillis)
        assertEquals(1_000L, requests[0].minUpdateIntervalMillis)
        assertTrue(shadow.getLocationRequests(LocationManager.GPS_PROVIDER).isEmpty())
        assertEquals(PositionRequest(listOf(LocationManager.FUSED_PROVIDER), true, 1_000L), location.requested)

        shadow.simulateLocation(LocationManager.FUSED_PROVIDER, fix(LocationManager.FUSED_PROVIDER, 46.6863, 7.8632, 12f))
        idle()
        assertEquals(listOf(Position(46.6863, 7.8632, 12.0)), positions)

        running.cancel()
        assertTrue(shadow.getLocationRequests(LocationManager.FUSED_PROVIDER).isEmpty())
        assertNull(location.requested)
        shadow.simulateLocation(LocationManager.FUSED_PROVIDER, fix(LocationManager.FUSED_PROVIDER, 46.7, 7.9, 12f))
        idle()
        assertEquals(1, positions.size)
    }

    @Test
    fun aPositionWithoutAccuracyHasNone() {
        fused()
        grant(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)
        location.start { positions += it }
        shadow.simulateLocation(LocationManager.FUSED_PROVIDER, fix(LocationManager.FUSED_PROVIDER, 46.0, 7.0, null))
        idle()
        assertEquals(listOf(Position(46.0, 7.0, null)), positions)
    }

    @Test
    fun withoutTheFusedProviderSatellitesAndTheNetworkAreAsked() {
        grant(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)
        shadow.removeProvider(LocationManager.FUSED_PROVIDER)
        location.start { positions += it }
        assertEquals(1, shadow.getLocationRequests(LocationManager.GPS_PROVIDER).size)
        assertEquals(1, shadow.getLocationRequests(LocationManager.NETWORK_PROVIDER).size)
        assertEquals(listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER), location.requested?.providers)
    }

    @Test
    fun withoutTheFusedProviderApproximateAccessAsksTheNetworkOnly() {
        grant(Manifest.permission.ACCESS_COARSE_LOCATION)
        shadow.removeProvider(LocationManager.FUSED_PROVIDER)
        location.start { positions += it }
        assertTrue(shadow.getLocationRequests(LocationManager.GPS_PROVIDER).isEmpty())
        assertEquals(listOf(LocationManager.NETWORK_PROVIDER), location.requested?.providers)
    }

    @Test
    fun askingRequestsBothPrecisionsInOneRequestAndAnswersWithTheAccessThen() {
        val answers = ArrayList<Access>()
        location.ask(activity) { answers += it }
        val started = shadowOf(activity).nextStartedActivityForResult
        val intent = started.intent
        assertEquals(ACTION_REQUEST_PERMISSIONS, intent.action)
        val names = intent.getStringArrayExtra(EXTRA_NAMES)!!.toSet()
        assertEquals(setOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION), names)

        grant(Manifest.permission.ACCESS_COARSE_LOCATION)
        answer(intent, fine = false, coarse = true)
        assertEquals(listOf(Access.APPROXIMATE), answers)
    }

    @Test
    fun aRefusalWithoutTheRationaleIsRemembered() {
        location.ask(activity) {}
        val intent = shadowOf(activity).nextStartedActivityForResult.intent
        answer(intent, fine = false, coarse = false)
        assertFalse(location.wouldAsk(activity))
    }

    @Test
    fun aRefusalWithTheRationaleWouldAskAgain() {
        location.ask(activity) {}
        val intent = shadowOf(activity).nextStartedActivityForResult.intent
        rationale(true)
        answer(intent, fine = false, coarse = false)
        assertTrue(location.wouldAsk(activity))
    }

    @Test
    fun beforeAnyRequestTheDialogWouldBeShown() {
        assertTrue(location.wouldAsk(activity))
        grant(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)
        assertFalse(location.wouldAsk(activity))
    }

    @Test
    fun theRationaleFlagClearsARememberedRefusal() {
        location.ask(activity) {}
        answer(shadowOf(activity).nextStartedActivityForResult.intent, fine = false, coarse = false)
        assertFalse(location.wouldAsk(activity))
        rationale(true)
        assertTrue(location.wouldAsk(activity))
        rationale(false)
        assertTrue(location.wouldAsk(activity))
    }

    private fun rationale(on: Boolean) {
        val pm = shadowOf(app.packageManager)
        pm.setShouldShowRequestPermissionRationale(Manifest.permission.ACCESS_FINE_LOCATION, on)
        pm.setShouldShowRequestPermissionRationale(Manifest.permission.ACCESS_COARSE_LOCATION, on)
    }

    /** The platform's answer to the request [intent]: each permission granted or not. */
    private fun answer(intent: Intent, fine: Boolean, coarse: Boolean) {
        val names = arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)
        val results = intArrayOf(
            if (fine) PackageManager.PERMISSION_GRANTED else PackageManager.PERMISSION_DENIED,
            if (coarse) PackageManager.PERMISSION_GRANTED else PackageManager.PERMISSION_DENIED
        )
        val data = Intent()
            .putExtra(EXTRA_NAMES, names)
            .putExtra(EXTRA_RESULTS, results)
        shadowOf(activity).receiveResult(intent, Activity.RESULT_OK, data)
        idle()
    }

    private companion object {
        // The platform's request for permissions (hidden constants of PackageManager).
        const val ACTION_REQUEST_PERMISSIONS = "android.content.pm.action.REQUEST_PERMISSIONS"
        const val EXTRA_NAMES = "android.content.pm.extra.REQUEST_PERMISSIONS_NAMES"
        const val EXTRA_RESULTS = "android.content.pm.extra.REQUEST_PERMISSIONS_RESULTS"
    }
}
