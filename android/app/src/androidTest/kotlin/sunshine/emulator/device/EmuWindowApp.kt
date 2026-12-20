package sunshine.emulator.device

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.res.Configuration
import android.graphics.Rect
import android.view.accessibility.AccessibilityManager
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/** The app's process as [EmuWindow] reads it in the in-process run: the harness's own process, on its main thread. */
class EmuWindowApp(private val device: EmuDevice) : WindowApp {
    override val context: Context get() = device.process.app

    override val packageName: String get() = device.process.app.packageName

    override val visible: Boolean get() = device.process.visible

    override fun configurations(): WindowApp.Configurations = device.main.run {
        // Copies, taken on the main thread, which changes the live ones.
        WindowApp.Configurations(
            Configuration(device.process.app.resources.configuration),
            device.process.activity?.resources?.configuration?.let { Configuration(it) }
        )
    }

    override fun taskId(): Int? = device.process.activity?.taskId

    override fun inMultiWindow(): Boolean = device.main.run { device.process.activity?.isInMultiWindowMode == true }

    override fun windowBounds(): Rect? = device.main.run { device.process.activity?.windowManager?.currentWindowMetrics?.bounds }

    override fun screenReader(): Pair<Boolean, Boolean> {
        val manager = context.getSystemService(AccessibilityManager::class.java)
        return manager.isEnabled to manager.isTouchExplorationEnabled
    }

    override fun drain() = device.main.drain()

    override fun toForeground() = device.process.toForeground()

    override fun <T> watch(what: String, block: () -> T): T = device.watch(what, block = block)

    override fun hearZone(id: String): WindowApp.ZoneHeard {
        val app = context
        val heard = CountDownLatch(1)
        val receiver =
            object : BroadcastReceiver() {
                override fun onReceive(context: Context, intent: Intent) {
                    if (intent.getStringExtra(EXTRA_TIME_ZONE) == id) heard.countDown()
                }
            }
        app.registerReceiver(receiver, IntentFilter(Intent.ACTION_TIMEZONE_CHANGED), Context.RECEIVER_NOT_EXPORTED)
        return object : WindowApp.ZoneHeard {
            override fun await(ms: Long): Boolean {
                if (!heard.await(ms, TimeUnit.MILLISECONDS)) return false
                // The app's receivers, registered before this one, have had theirs; the main thread runs what they posted.
                device.main.run { Unit }
                device.main.drain()
                return true
            }

            override fun close() = app.unregisterReceiver(receiver)
        }
    }

    companion object {
        private const val EXTRA_TIME_ZONE = "time-zone"
    }
}
