package sunshine.emulator.device

import android.Manifest
import android.app.Activity
import android.app.Instrumentation
import android.content.Intent
import android.content.pm.PackageManager
import android.util.Log
import androidx.core.app.ActivityCompat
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
 * permissions that the app asked for are kept ([askedPermissions], step 204). They are kept where
 * the app asks: androidx's `ActivityCompat.requestPermissions`, which every request of an activity
 * result contract passes, calls a delegate first ([Asks]). The platform drops a permission that the
 * manifest does not declare before it builds the request's intent (API 37: `No requestable
 * permission in the request.`, and no intent at all when none is left; round 8), so the monitor
 * alone missed a request for background location; it now keeps only a request that the delegate
 * did not see (one of the platform's `Activity.requestPermissions` called directly), so that no
 * request is counted twice (round 9).
 */
class EmuOpened(private val device: EmuDevice) : Device.Opened {
    private val opened = CopyOnWriteArrayList<Intent>()
    private val asked = CopyOnWriteArrayList<List<String>>()

    /** The requests that the delegate kept and whose intent the monitor has not seen yet. */
    private val unmatched = CopyOnWriteArrayList<List<String>>()
    private var monitor: Instrumentation.ActivityMonitor? = null

    @Volatile private var requests = 0

    @Volatile private var answers = 0

    @Volatile private var lastRequestNs = 0L

    /** The app's last request for location, with its access as the platform held it then. */
    @Volatile private var locationAsk: LocationAsk? = null

    /** A request for location: the permissions asked for, and the access before it ([EmuPositions.locationGrants]). */
    class LocationAsk(val names: List<String>, val before: List<EmuPositions.Grant>?)

    override fun all(): List<Intent> = opened.toList()

    /** Every set of permissions that the app asked the platform for, in order. */
    fun askedPermissions(): List<List<String>> = asked.toList()

    /** The app's last request for location in this scenario, or null. */
    fun lastLocationAsk(): LocationAsk? = locationAsk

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
        locationAsk = null
        requests = 0
        answers = 0
        lastRequestNs = System.nanoTime() - OPEN_NS
        val m =
            object : Instrumentation.ActivityMonitor() {
                override fun onStartActivity(intent: Intent): Instrumentation.ActivityResult? {
                    if (intent.action == REQUEST_PERMISSIONS) {
                        intent.getStringArrayExtra(REQUEST_PERMISSIONS_NAMES)?.let { names ->
                            val seen = unmatched.lastOrNull { it.containsAll(names.toList()) }
                            if (seen != null) unmatched.remove(seen) else asked.add(names.toList())
                        }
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
        unmatched.clear()
        ActivityCompat.setPermissionCompatDelegate(Asks())
    }

    /** The scenario has ended: the monitor and the delegate go. */
    fun finish() {
        ActivityCompat.setPermissionCompatDelegate(null)
        monitor?.let { device.instrumentation.removeMonitor(it) }
        monitor = null
    }

    /** Keeps every request of permissions where the app makes it, and lets it go on to the platform. */
    private inner class Asks : ActivityCompat.PermissionCompatDelegate {
        override fun requestPermissions(activity: Activity, permissions: Array<String>, requestCode: Int): Boolean {
            val names = permissions.toList()
            asked.add(names)
            unmatched.add(names)
            if (names.any { it in LOCATION }) {
                // The access before the request, for the steps that find no dialog (rounds 7 to 10:
                // no dialog came for a request of approximate access alone, nor after a grant once).
                val before = try {
                    device.positions.locationGrants()
                } catch (e: Throwable) {
                    Log.w(TAG, "the location access before the request could not be read: $e")
                    null
                }
                locationAsk = LocationAsk(names, before)
                Log.i(TAG, "the app asks for ${names.joinToString(", ")}; its location access before: ${before?.joinToString("; ")}")
            }
            return false
        }

        // The interface's other member (deprecated in androidx): results are the activity's own.
        @Suppress("OVERRIDE_DEPRECATION")
        override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?): Boolean = false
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
        const val TAG = "EmuOpened"
        val LOCATION = setOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)
        const val REQUEST_PERMISSIONS = "android.content.pm.action.REQUEST_PERMISSIONS"
        const val REQUEST_PERMISSIONS_NAMES = "android.content.pm.extra.REQUEST_PERMISSIONS_NAMES"

        /** How long after a request a dialog may still appear. */
        const val OPEN_NS = 10_000_000_000L
    }
}
