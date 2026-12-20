package sunshine.driver

import android.content.Intent
import java.util.concurrent.CopyOnWriteArrayList
import sunshine.harness.device.Device

/**
 * What the app asked the platform to open outside it, from the driver (`Device.Opened`, steps 111
 * to 113): the agent reports each such start instead of making it (`AgentApplication
 * .startActivity`), over the seam's `world.opened`, as the in-process run's `EmuOpened` blocks it
 * with its monitor. Kept in order for the whole scenario.
 */
class DriverOpened : Device.Opened {
    private val opened = CopyOnWriteArrayList<Intent>()

    override fun all(): List<Intent> = opened.toList()

    /** The agent reports a start ([sunshine.harness.remote.WorldServer.opened]). */
    fun opened(intent: Intent) {
        opened.add(intent)
    }

    /** The scenario begins. */
    fun start() {
        opened.clear()
    }
}
