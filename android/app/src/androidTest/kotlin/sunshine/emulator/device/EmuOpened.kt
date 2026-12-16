package sunshine.emulator.device

import android.app.Activity
import android.app.Instrumentation
import android.content.Intent
import android.content.pm.PackageManager
import java.util.concurrent.CopyOnWriteArrayList
import sunshine.harness.device.Device

/**
 * What the app asked the platform to open outside it, on the emulator (design D6.2; STEPS.md 4.8,
 * steps 111 to 113): an `Instrumentation.ActivityMonitor` that sees every start of an activity
 * that the app's code asks for (through its application or its activity) and blocks those outside
 * the app (a link, the app's page of the system settings, the location settings) with a cancelled
 * result, so that the app's own activity stays in front, as on the JVM. They are kept in order for
 * the whole scenario.
 *
 * Starts of the app's own activities pass, and so does the platform's permission request
 * (`android.content.pm.action.REQUEST_PERMISSIONS`), which opens the platform's real dialog; the
 * permissions that the app asked for are kept ([askedPermissions], step 204).
 */
class EmuOpened(private val device: EmuDevice) : Device.Opened {
    private val opened = CopyOnWriteArrayList<Intent>()
    private val asked = CopyOnWriteArrayList<List<String>>()
    private var monitor: Instrumentation.ActivityMonitor? = null

    @Volatile private var requests = 0

    @Volatile private var answers = 0

    @Volatile private var lastRequestNs = 0L

    override fun all(): List<Intent> = opened.toList()

    /** Every set of permissions that the app asked the platform for, in order. */
    fun askedPermissions(): List<List<String>> = asked.toList()

    /**
     * True while a permission request of the app may still show a dialog: asked within the last
     * seconds (the platform answers some requests without one, so a count of answers cannot tell).
     */
    fun requestOpen(): Boolean = System.nanoTime() - lastRequestNs < OPEN_NS

    /** The user answered a dialog of the platform ([EmuDialog]). */
    fun answered() {
        answers = minOf(requests, answers + 1)
    }

    /** The scenario begins: the monitor watches the app's starts. */
    fun start() {
        opened.clear()
        asked.clear()
        requests = 0
        answers = 0
        lastRequestNs = System.nanoTime() - OPEN_NS
        val m =
            object : Instrumentation.ActivityMonitor() {
                override fun onStartActivity(intent: Intent): Instrumentation.ActivityResult? {
                    if (intent.action == REQUEST_PERMISSIONS) {
                        intent.getStringArrayExtra(REQUEST_PERMISSIONS_NAMES)?.let { asked.add(it.toList()) }
                        requests++
                        lastRequestNs = System.nanoTime()
                        return null
                    }
                    if (own(intent)) return null
                    opened.add(Intent(intent))
                    return Instrumentation.ActivityResult(Activity.RESULT_CANCELED, null)
                }
            }
        device.instrumentation.addMonitor(m)
        monitor = m
    }

    /** The scenario has ended: the monitor goes. */
    fun finish() {
        monitor?.let { device.instrumentation.removeMonitor(it) }
        monitor = null
    }

    /** True for a start of the app's own activities (or the test APK's, which the run itself starts). */
    private fun own(intent: Intent): Boolean {
        val app = device.process.app
        val ours = setOf(app.packageName, device.instrumentation.context.packageName)
        intent.component?.let { return it.packageName in ours }
        intent.`package`?.let { return it in ours }
        val resolved = app.packageManager.resolveActivity(intent, PackageManager.MATCH_DEFAULT_ONLY) ?: return false
        return resolved.activityInfo?.packageName in ours
    }

    /** The device this part belongs to. */
    val owner: EmuDevice get() = device

    private companion object {
        const val REQUEST_PERMISSIONS = "android.content.pm.action.REQUEST_PERMISSIONS"
        const val REQUEST_PERMISSIONS_NAMES = "android.content.pm.extra.REQUEST_PERMISSIONS_NAMES"

        /** How long after a request a dialog may still appear. */
        const val OPEN_NS = 10_000_000_000L
    }
}
