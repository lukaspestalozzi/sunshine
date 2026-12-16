package sunshine.app.state

import android.app.Activity
import android.os.Looper
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.compose.runtime.snapshots.Snapshot
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import sunshine.app.AppGraph
import sunshine.app.platform.RealPlatform

/** `Keep screen on` (CFG-2): the window's flag while the setting is on and the map screen is in front. */
@RunWith(RobolectricTestRunner::class)
class KeepScreenOnTest {
    private val graph = AppGraph(RealPlatform(ApplicationProvider.getApplicationContext()))
    private val keep = graph.keepScreenOn
    private val activity: Activity = Robolectric.buildActivity(ComponentActivity::class.java).setup().get()

    private fun flagged(): Boolean = activity.window.attributes.flags and WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON != 0

    /** What the app does after a change on the main thread: the snapshot's notices, then the posted work. */
    private fun settle() {
        Snapshot.sendApplyNotifications()
        shadowOf(Looper.getMainLooper()).idle()
    }

    private fun turn(on: Boolean) {
        graph.settings.update { it.copy(keepScreenOn = on) }
        settle()
    }

    @Test
    fun theFlagFollowsTheSettingWhileTheMapIsInFront() {
        keep.attach(activity)
        assertFalse("off by default", flagged())
        turn(true)
        assertTrue(flagged())
        turn(false)
        assertFalse(flagged())
    }

    @Test
    fun aStoredSettingKeepsTheScreenOnFromTheStart() {
        graph.settings.update { it.copy(keepScreenOn = true) }
        keep.attach(activity)
        assertTrue(flagged())
    }

    @Test
    fun aPageInFrontOfTheMapLetsTheScreenGoOff() {
        keep.attach(activity)
        turn(true)
        for (page in Page.entries.filter { it != Page.MAP }) {
            graph.router.open(page)
            settle()
            assertFalse("$page lets the screen go off", flagged())
            graph.router.open(Page.MAP)
            settle()
            assertTrue("back on the map from $page", flagged())
        }
    }

    @Test
    fun aDialogOverTheMapKeepsTheScreenOn() {
        keep.attach(activity)
        turn(true)
        graph.router.openDialog(Dialog.Date)
        settle()
        assertTrue(flagged())
    }

    @Test
    fun anActivityThatStopsLosesTheFlagAndAChangeMeanwhileDoesNotSetIt() {
        keep.attach(activity)
        turn(true)
        keep.detach(activity)
        assertFalse(flagged())
        turn(false)
        turn(true)
        assertFalse("not while the activity is stopped", flagged())
        keep.attach(activity)
        assertTrue(flagged())
    }

    @Test
    fun anotherActivityDoesNotDetachTheAttachedOne() {
        keep.attach(activity)
        turn(true)
        val other = Robolectric.buildActivity(ComponentActivity::class.java).setup().get()
        keep.detach(other)
        assertTrue(flagged())
    }

    @Test
    fun closingTheGraphClearsTheFlag() {
        keep.attach(activity)
        turn(true)
        keep.close()
        assertFalse(flagged())
    }
}
