package sunshine.app.state

import android.app.Activity
import sunshine.app.data.AppService
import sunshine.app.data.Settings
import sunshine.app.platform.Platform

/**
 * `Keep screen on` (CFG-2): the window's flag through `DeviceState`, only while the map screen is in
 * front (design D8 12; the website's decision 31). `MainActivity` attaches its activity while it is
 * started. Package 22 writes the body.
 */
class KeepScreenOn(private val platform: Platform, private val settings: Settings, private val router: Router) : AppService {
    /** The activity is started: from now on its window carries the flag while the setting and the map screen call for it. */
    fun attach(activity: Activity) {}

    /** The activity stops: its window no longer carries the flag. */
    fun detach(activity: Activity) {}
}
