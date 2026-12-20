package sunshine.driver

import android.content.Context
import android.content.res.Configuration
import android.graphics.Rect
import android.view.accessibility.AccessibilityManager
import androidx.test.platform.app.InstrumentationRegistry
import sunshine.emulator.device.WindowApp
import sunshine.harness.side.AppProbe
import sunshine.harness.side.WindowState

/**
 * The app's process as the window's steps read it from the driver (change emulator-driver, step
 * 3b): the agent answers for the app's configurations and its activity's window. Without a
 * process of the app, the configuration is the platform's as it gives it to a process (the
 * driver's own), the app has no activity, and nothing waits for the app.
 */
class DriverWindowApp(private val device: DriverDevice) : WindowApp {
    override val context: Context get() = InstrumentationRegistry.getInstrumentation().context

    override val packageName: String get() = WorldProvider.APP

    /** The app's side while a process of the app is attached. */
    private val probe: AppProbe? get() = device.screen.probe.takeIf { device.process.running }

    private fun state(): WindowState? = probe?.windowState()

    override val visible: Boolean get() = state()?.visible ?: false

    override fun configurations(): WindowApp.Configurations = state()?.let { WindowApp.Configurations(it.app, it.activity) }
        ?: WindowApp.Configurations(Configuration(context.resources.configuration), null)

    override fun taskId(): Int? = state()?.taskId

    override fun inMultiWindow(): Boolean = state()?.multiWindow ?: false

    override fun windowBounds(): Rect? = state()?.bounds

    override fun screenReader(): Pair<Boolean, Boolean> {
        // The app's accessibility manager reports one answer for both (AppProbe.touchExploration).
        probe?.let {
            val on = it.touchExploration()
            return on to on
        }
        val manager = context.getSystemService(AccessibilityManager::class.java)
        return manager.isEnabled to manager.isTouchExplorationEnabled
    }

    override fun drain() {
        probe?.drainMain()
    }

    override fun toForeground() =
        throw UnsupportedOperationException("the app's return to the foreground comes to the driver with stage 4 of change emulator-driver")

    /** The waits poll with limits of their own; an end of the app's process fails the call to the agent, and the step with it. */
    override fun <T> watch(what: String, block: () -> T): T = block()

    override fun hearZone(id: String): WindowApp.ZoneHeard {
        val app = probe
            // No process of the app: its next start reads the platform's zone.
            ?: return object : WindowApp.ZoneHeard {
                override fun await(ms: Long) = true

                override fun close() {}
            }
        app.listenZone(id)
        return object : WindowApp.ZoneHeard {
            override fun await(ms: Long): Boolean = app.zoneHeard(ms)

            override fun close() {
                if (device.process.running) app.listenZone(null)
            }
        }
    }
}
