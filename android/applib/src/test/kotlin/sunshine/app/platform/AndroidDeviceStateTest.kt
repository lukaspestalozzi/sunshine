package sunshine.app.platform

import android.Manifest
import android.app.Application
import android.content.Intent
import android.provider.Settings
import android.view.WindowManager
import android.view.accessibility.AccessibilityManager
import androidx.activity.ComponentActivity
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf

@RunWith(RobolectricTestRunner::class)
class AndroidDeviceStateTest {
    private val app: Application = ApplicationProvider.getApplicationContext()
    private val device = AndroidDeviceState(app)

    @Test
    fun reducedMotionIsTheRemovedAnimations() {
        Settings.Global.putFloat(app.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f)
        assertFalse(device.reducedMotion())
        Settings.Global.putFloat(app.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 0f)
        assertTrue(device.reducedMotion())
    }

    @Test
    fun aScreenReaderExploresByTouch() {
        val manager = shadowOf(app.getSystemService(AccessibilityManager::class.java))
        manager.setEnabled(true)
        manager.setTouchExplorationEnabled(false)
        assertFalse(device.screenReaderOn())
        manager.setTouchExplorationEnabled(true)
        assertTrue(device.screenReaderOn())
    }

    @Test
    fun keepScreenOnSetsAndClearsTheWindowsFlag() {
        val activity = Robolectric.buildActivity(ComponentActivity::class.java).setup().get()
        val flag = WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
        device.keepScreenOn(activity, true)
        assertEquals(flag, activity.window.attributes.flags and flag)
        device.keepScreenOn(activity, false)
        assertEquals(0, activity.window.attributes.flags and flag)
    }

    @Test
    fun aLinkOpensInAnotherApp() {
        device.open("https://opentopomap.org/about")
        val started = shadowOf(app).nextStartedActivity
        assertEquals(Intent.ACTION_VIEW, started.action)
        assertEquals("https://opentopomap.org/about", started.dataString)
        assertTrue(started.flags and Intent.FLAG_ACTIVITY_NEW_TASK != 0)
    }

    @Test
    fun theSystemsSettingsOpen() {
        device.openAppSettings()
        val page = shadowOf(app).nextStartedActivity
        assertEquals(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, page.action)
        assertEquals("package:${app.packageName}", page.dataString)
        device.openLocationSettings()
        assertEquals(Settings.ACTION_LOCATION_SOURCE_SETTINGS, shadowOf(app).nextStartedActivity.action)
        assertNull(shadowOf(app).nextStartedActivity)
    }

    @Test
    fun notificationsNeedThePermissionOnAndroid13AndNewer() {
        shadowOf(app).denyPermissions(Manifest.permission.POST_NOTIFICATIONS)
        assertFalse(device.notificationsAllowed())
        shadowOf(app).grantPermissions(Manifest.permission.POST_NOTIFICATIONS)
        assertTrue(device.notificationsAllowed())
    }
}
