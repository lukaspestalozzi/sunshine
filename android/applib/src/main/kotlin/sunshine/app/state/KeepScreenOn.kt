package sunshine.app.state

import android.app.Activity
import androidx.compose.runtime.snapshots.SnapshotStateObserver
import sunshine.app.data.AppService
import sunshine.app.data.Settings
import sunshine.app.platform.Platform

/**
 * `Keep screen on` (CFG-2): the window's flag through `DeviceState`, only while the map screen is in
 * front (design D8 12; the website's decision 31). `MainActivity` attaches its activity while it is
 * started and detaches it when it stops, so the flag never outlives the screen in front: in the
 * background, with the screen off, and while a page (`Settings`, `Search`, `Custom resolution`,
 * `Offline maps`) replaces the map, the screen goes off as the device decides. A dialog over the map
 * leaves the map screen in front.
 *
 * It follows the setting and the router as they change, through a [SnapshotStateObserver] whose
 * notices come back on the main thread through `Tasks.post`, and sets the flag only when its
 * value changes.
 */
class KeepScreenOn(private val platform: Platform, private val settings: Settings, private val router: Router) : AppService {
    private var activity: Activity? = null

    /** The flag as last set on [activity]'s window; null before the first set. */
    private var applied: Boolean? = null

    private val observer = SnapshotStateObserver { change -> platform.tasks.post("keep-screen-on", change) }
    private val changed: (KeepScreenOn) -> Unit = { follow() }
    private var observing = false

    /** Whether the screen is to be kept on now: the setting is on and the map screen is shown (CFG-2). */
    val wanted: Boolean get() = settings.values.value.keepScreenOn && router.page.value == Page.MAP

    /** The activity is started: from now on its window carries the flag while the setting and the map screen call for it. */
    fun attach(activity: Activity) {
        this.activity = activity
        applied = null
        if (!observing) {
            observer.start()
            observing = true
        }
        follow()
    }

    /** The activity stops: its window no longer carries the flag. */
    fun detach(activity: Activity) {
        if (this.activity !== activity) return
        stop()
        platform.device.keepScreenOn(activity, false)
    }

    override fun close() {
        activity?.let { platform.device.keepScreenOn(it, false) }
        stop()
    }

    /** Sets the flag to [wanted] where it differs, and follows what [wanted] reads until it changes. */
    private fun follow() {
        val activity = activity ?: return
        var on = false
        observer.observeReads(this, changed) { on = wanted }
        if (on != applied) {
            platform.device.keepScreenOn(activity, on)
            applied = on
        }
    }

    private fun stop() {
        observer.clear()
        if (observing) {
            observer.stop()
            observing = false
        }
        activity = null
        applied = null
    }
}
