package sunshine.emulator.device

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Looper
import android.os.Process
import android.os.SystemClock
import android.os.UserHandle
import android.util.Log
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import kotlin.math.abs
import sunshine.harness.device.Device
import sunshine.harness.device.ElapsedStamps
import sunshine.harness.geo.Position
import sunshine.harness.run.AccessWord
import sunshine.harness.run.RealEnd
import sunshine.harness.run.StepFailed
import sunshine.harness.steps.PlatformRequest
import sunshine.harness.steps.PositionsPlatform

/**
 * Location on the emulator (design D5.2, D6.2; STEPS.md 4.4, 4.8): the platform's own location
 * service, switch and permissions, and its real dialogs ([EmuDialog]).
 *
 * - **The positions.** At the scenario's start the providers `gps`, `network` and (where the
 *   platform has it) `fused` are replaced by test providers, so that the emulator's own satellite
 *   position reaches nothing. The test APK's [PositionFeeder] adds them in its own process (the
 *   app op `android:mock_location` for the test package), never the app: the platform records the
 *   package that adds a provider as its owner, and the permission controller grants a request of
 *   a provider's package for approximate access alone without its dialog (steps 29, 256).
 *   There is no position until a step gives one (STEPS.md 4.1). A position (step 27) is
 *   set on each of them with S as its time and an elapsed time that moves with S, as the JVM's
 *   model has it (round 6), since the platform withholds a position within a request's shortest
 *   interval by the positions' elapsed times (POS-5), and S passes far faster than real time in a
 *   step; and that never lies after the device's own elapsed time, which the platform refuses
 *   (round 7): [ElapsedStamps] starts a minute in the past and stamps a gap of S of more than 5 s
 *   as 5 s; where a stamp would still lie ahead, the step waits that long. The platform delivers it to the app's requests as its own; the step waits
 *   until the platform has delivered it, and, while the app's request runs, until the app has
 *   taken it or [TAKE_MS] have passed (the platform's delivery to the app is a call of its own,
 *   which may come after the harness's: round 6). The platform takes no test position without
 *   an accuracy. The last known position (step 28) is set the same way, that long before S. The
 *   scenario's end removes the test providers and sets the app op back.
 * - **The switch** (step 25): `cmd location set-location-enabled` (Android 11 and newer),
 *   `settings put secure location_mode` (Android 10).
 * - **The access** (step 26): granted by the shell (`UiAutomation.grantRuntimePermission`); a
 *   refusal and a remembered refusal are the platform's own flags of the permissions
 *   (`FLAG_PERMISSION_USER_SET`, `FLAG_PERMISSION_USER_FIXED`), set with the shell's permission.
 *   Withdrawing a granted access cannot be modelled: the platform ends the app's process when a
 *   runtime permission is revoked, and with it the instrumentation; the step fails and says so.
 * - **The requests** (steps 32, 205): `dumpsys location`, the platform's registrations of the app
 *   (`Request[@+1s0ms HIGH_ACCURACY, minUpdateInterval=…]` from Android 12, `Request[ACCURACY_FINE
 *   gps requested=+1s0ms fastest=…]` before); the permissions that the app asked for
 *   ([EmuOpened]) and those its manifest declares (`PackageManager`).
 * - **The heading** (step 203): the sensor service's data injection mode ([EmuCompass]).
 */
class EmuPositions(private val device: EmuDevice) :
    Device.Positions,
    PositionsPlatform {
    private val app: Context get() = device.process.app
    private val manager: LocationManager get() = app.getSystemService(LocationManager::class.java)
    private val testProviders = ArrayList<String>()
    private var mockOp = false

    /** The test package, whose [PositionFeeder] owns the test providers. */
    private val testPackage: String get() = device.instrumentation.context.packageName
    private val feeder = FeederClient { app }

    /** The elapsed times of the scenario's positions (rounds 6 and 7). */
    private val stamps = ElapsedStamps()

    /** The last position that the device reported or holds as its last known one, at its instant of S (change `emulator-real-ends`). */
    private var last: Last? = null

    private class Last(val lat: Double, val lon: Double, val accuracyM: Double, val sMs: Long)

    override val dialog: Device.PermissionDialog = EmuDialog(device, DialogKind.LOCATION)

    override val notificationDialog: Device.PermissionDialog = EmuDialog(device, DialogKind.NOTIFICATIONS)

    /** The scenario begins: the test providers replace the platform's own. */
    fun start() {
        stamps.reset()
        last = null
        try {
            device.shell.run("appops", "set", testPackage, "android:mock_location", "allow")
            mockOp = true
            for (name in PROVIDERS) {
                if (name == FUSED && Build.VERSION.SDK_INT < Build.VERSION_CODES.S) continue
                try {
                    addProvider(name)
                    testProviders.add(name)
                } catch (e: Throwable) {
                    Log.w(TAG, "the test provider $name could not be added: $e")
                }
            }
        } catch (e: Throwable) {
            Log.w(TAG, "the test providers could not replace the platform's: $e")
        }
    }

    /** The scenario has ended: the platform's providers come back. */
    fun finish() {
        for (name in testProviders) {
            try {
                feeder.remove(name)
            } catch (e: Throwable) {
                Log.w(TAG, "the test provider $name could not be removed: $e")
            }
        }
        testProviders.clear()
        stamps.reset()
        last = null
        if (mockOp) {
            mockOp = false
            device.shell.run("appops", "set", testPackage, "android:mock_location", "default")
        }
    }

    override fun switch(on: Boolean) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            device.shell.run("cmd", "location", "set-location-enabled", "$on")
        } else {
            device.shell.run("settings", "put", "secure", "location_mode", if (on) "3" else "0")
        }
        device.watch("the location switch") {
            while (manager.isLocationEnabled != on) Thread.sleep(POLL_MS)
            device.main.drain()
        }
        if (!on && device.process.inFront) closeLocationWarning()
    }

    /**
     * Google Play services on the emulator's image show their own warning that location is off
     * (`LocationOffWarningActivity`, a dialog in a task of its own) some 0.3 to 0.6 s after the
     * switch goes off or the app starts with it off, over the app (round 4, group K). It is no
     * part of the platform that the steps describe (STEPS.md 4.1: nothing covers the app), so
     * it is closed with the back key, as a user would, and the app's activity is in front again.
     * Waits [WARNING_MS] for it while location is off; nothing when it does not come. Once the
     * platform has started it, its window may take seconds more to take the focus (round 6: shown
     * 2.2 s after its start, after the first wait had ended): the wait goes on up to [WARNING_SHOWN_MS],
     * and the back key is pressed only while the warning's window has the focus, never the app's.
     * The read of the active window waits for the app's main thread, which may be busy for seconds
     * at a start (review 6: 3.2 s for its first frame, while the warning started): the wait ends only
     * after a look at the platform's activities taken once its time is up.
     */
    fun closeLocationWarning() {
        if (manager.isLocationEnabled) return
        val automation = device.instrumentation.uiAutomation
        var until = System.nanoTime() + WARNING_MS * 1_000_000
        var started = false
        var polls = 0
        while (true) {
            val last = System.nanoTime() - until >= 0
            val top = try {
                automation.rootInActiveWindow?.packageName?.toString()
            } catch (e: RuntimeException) {
                null
            }
            val look = top == GMS || (!started && (last || polls % WARNING_DUMP_EVERY == 0))
            var extended = false
            if (look && device.shell.run("dumpsys", "activity", "activities").out.contains(WARNING)) {
                if (top == GMS) {
                    automation.performGlobalAction(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_BACK)
                    device.watch("the close of the warning that location is off") {
                        while (!device.process.inFront) Thread.sleep(POLL_MS)
                        device.main.drain()
                    }
                    return
                }
                if (!started) {
                    started = true
                    extended = true
                    until = System.nanoTime() + WARNING_SHOWN_MS * 1_000_000
                }
            }
            if (last && !extended) break
            polls++
            Thread.sleep(WARNING_POLL_MS)
        }
        if (started) Log.w(TAG, "the warning that location is off was started but its window never had the focus")
    }

    override fun give(position: Position, accuracyM: Double) {
        if (testProviders.isEmpty()) {
            throw StepFailed(
                "the platform's test providers could not be added, so the emulator reports no position"
            )
        }
        val nowMs = device.world?.clock?.s?.nowMs() ?: System.currentTimeMillis()
        val hook = device.world?.hook
        val takenBefore = hook?.positions?.size ?: 0
        // The app's request runs: the platform delivers to it as to the harness's listener.
        val appListens = hook?.positionRequests?.lastOrNull()?.request != null
        val heard = listen(position)
        val elapsed = stamp(nowMs)
        for (name in testProviders) {
            feeder.set(name, position.lat, position.lon, accuracyM.toFloat(), nowMs, elapsed)
        }
        last = Last(position.lat, position.lon, accuracyM, nowMs)
        if (heard != null) {
            heard.first.await(DELIVERY_MS, TimeUnit.MILLISECONDS)
            device.main.run { manager.removeUpdates(heard.second) }
        }
        device.main.drain()
        if (heard != null && appListens) {
            // The platform may withhold it from the app (POS-5), and the app may drop it: then only the wait ends.
            val until = System.nanoTime() + TAKE_MS * 1_000_000
            while (hook.positions.size == takenBefore && System.nanoTime() - until < 0) {
                Thread.sleep(POLL_MS)
                device.main.drain()
            }
        }
    }

    /**
     * The elapsed time in ns that the platform reads for a position at [sMs] of S ([ElapsedStamps]):
     * moved on by S since the last position, so that the platform's shortest interval of a request
     * is measured in S (POS-5); waits in real time until the device's elapsed time has reached it.
     */
    private fun stamp(sMs: Long): Long {
        val stamp = stamps.position(sMs, SystemClock.elapsedRealtimeNanos())
        if (stamp.waitNs > 0) Log.i(TAG, "a position waits ${stamp.waitNs / 1_000_000} ms until its elapsed time has come")
        while (SystemClock.elapsedRealtimeNanos() < stamp.elapsedNs) {
            Thread.sleep(((stamp.elapsedNs - SystemClock.elapsedRealtimeNanos()) / 1_000_000).coerceIn(1, POLL_MS))
        }
        return stamp.elapsedNs
    }

    override fun lastKnown(position: Position, ageMs: Long) {
        if (testProviders.isEmpty()) {
            throw StepFailed(
                "the platform's test providers could not be added, so the emulator has no last known position"
            )
        }
        val nowMs = device.world?.clock?.s?.nowMs() ?: System.currentTimeMillis()
        val elapsed = stamps.lastKnown(nowMs, ageMs, SystemClock.elapsedRealtimeNanos())
        for (name in testProviders) {
            feeder.set(name, position.lat, position.lon, DEFAULT_ACCURACY_M.toFloat(), nowMs - ageMs, elapsed)
        }
        last = Last(position.lat, position.lon, DEFAULT_ACCURACY_M, nowMs - ageMs)
    }

    /**
     * What a real end of the app's process carries (change `emulator-real-ends`): the last position.
     * The permissions, the switch and the providers are the platform's and stay; the providers are
     * added again at the next phase's start, which loses their last position: [resume] sets it
     * again, as the platform's last known position, of its age in S.
     */
    fun carry(): Map<String, Any?> = linkedMapOf(
        "last" to last?.let { linkedMapOf("lat" to it.lat, "lon" to it.lon, "accuracyM" to it.accuracyM, "sMs" to it.sMs) }
    )

    /** The next phase takes up what [carry] gave, after [start]. */
    fun resume(carried: Map<String, Any?>) {
        @Suppress("UNCHECKED_CAST")
        val l = carried["last"] as Map<String, Any?>? ?: return
        val lat = (l["lat"] as Number).toDouble()
        val lon = (l["lon"] as Number).toDouble()
        val accuracyM = (l["accuracyM"] as Number).toDouble()
        val sMs = (l["sMs"] as Number).toLong()
        if (testProviders.isEmpty()) throw StepFailed("the platform's test providers could not be added again after the real end")
        val nowMs = device.world?.clock?.s?.nowMs() ?: throw IllegalStateException("the scenario has not begun")
        val elapsed = stamps.lastKnown(nowMs, nowMs - sMs, SystemClock.elapsedRealtimeNanos())
        for (name in testProviders) feeder.set(name, lat, lon, accuracyM.toFloat(), sMs, elapsed)
        last = Last(lat, lon, accuracyM, sMs)
    }

    override fun none() = Unit

    override fun heading(degrees: Double) = device.compass.heading(degrees)

    override var access: AccessWord
        get() {
            val fine = granted(FINE)
            val coarse = granted(COARSE)
            val flags = flags(FINE) or flags(COARSE)
            return when {
                fine && coarse && flags and FLAG_ONE_TIME != 0 -> AccessWord.PRECISE_THIS_SESSION
                fine && coarse -> AccessWord.PRECISE
                coarse -> AccessWord.APPROXIMATE
                flags and FLAG_USER_FIXED != 0 -> AccessWord.REFUSED_FOR_GOOD
                flags and FLAG_USER_SET != 0 -> AccessWord.REFUSED
                else -> AccessWord.NOT_DECIDED
            }
        }
        set(value) {
            val grant = when (value) {
                AccessWord.PRECISE, AccessWord.PRECISE_THIS_SESSION -> listOf(FINE, COARSE)
                AccessWord.APPROXIMATE -> listOf(COARSE)
                else -> emptyList()
            }
            val withdrawn = (LOCATION - grant.toSet()).filter { granted(it) }
            if (withdrawn.isNotEmpty()) throw withdrawal(withdrawn)
            for (p in LOCATION) {
                val flags = when {
                    p in grant -> 0
                    value == AccessWord.REFUSED_FOR_GOOD -> FLAG_USER_SET or FLAG_USER_FIXED
                    value == AccessWord.REFUSED || value == AccessWord.APPROXIMATE -> FLAG_USER_SET
                    else -> 0
                }
                updateFlags(p, FLAG_USER_SET or FLAG_USER_FIXED or FLAG_ONE_TIME, flags)
            }
            for (p in grant) grant(p)
        }

    /** The app's data were cleared (step 42): its runtime permissions are not decided again, as `pm clear` resets them. */
    fun reset() {
        withdrawable(LOCATION + NOTIFY, "clearing the app's data")
        for (p in LOCATION + NOTIFY) updateFlags(p, FLAG_USER_SET or FLAG_USER_FIXED or FLAG_ONE_TIME, 0)
    }

    /**
     * The app's location permissions as the platform holds them now: granted or not, and their
     * flags (for the messages of the dialog's steps and the log, [EmuOpened], [EmuDialog]).
     */
    fun locationGrants(): List<Grant> = LOCATION.map { Grant(it, granted(it), flags(it)) }

    /** One permission's state: [granted], and the platform's [flags]. */
    class Grant(val permission: String, val granted: Boolean, val flags: Int) {
        /** Granted once (`Only this time`): the platform's one-time flag. */
        val once: Boolean get() = granted && flags and FLAG_ONE_TIME != 0

        override fun toString(): String {
            val names = listOfNotNull(
                if (flags and FLAG_USER_SET != 0) "user set" else null,
                if (flags and FLAG_USER_FIXED != 0) "user fixed" else null,
                if (flags and FLAG_ONE_TIME != 0) "one time" else null
            )
            val rest = flags and (FLAG_USER_SET or FLAG_USER_FIXED or FLAG_ONE_TIME).inv()
            val all = names + (if (rest != 0) listOf("0x${Integer.toHexString(rest)}") else emptyList())
            return "${permission.substringAfterLast('.')} ${if (granted) "granted" else "not granted"}" +
                (if (all.isEmpty()) "" else " (${all.joinToString(", ")})")
        }
    }

    /**
     * The platform remembers the refusal of location access ([EmuDialog]'s `refuses for good` in a
     * first dialog): once the dialog has recorded its own answer (the user-set flag), which would
     * otherwise clear the user-fixed flag set before it (review 6: a busy device's dialog recorded
     * it 50 ms after the harness, and the next tap asked again).
     */
    fun rememberRefusal() {
        device.watch("the platform's record of the refusal in the location permission dialog") {
            while (LOCATION.any { flags(it) and FLAG_USER_SET == 0 }) Thread.sleep(POLL_MS)
        }
        for (p in LOCATION) updateFlags(p, FLAG_USER_SET or FLAG_USER_FIXED, FLAG_USER_SET or FLAG_USER_FIXED)
    }

    // --- PositionsPlatform ------------------------------------------------------------------------

    override fun requests(): List<PlatformRequest> = parseRequests(device.shell.run("dumpsys", "location").out, app.packageName)

    override fun askedPermissions(): List<List<String>> = device.opened.askedPermissions()

    override fun declaredPermissions(): List<String> {
        @Suppress("DEPRECATION")
        val info = app.packageManager.getPackageInfo(app.packageName, PackageManager.GET_PERMISSIONS)
        return info.requestedPermissions?.toList() ?: emptyList()
    }

    /** The device this part belongs to. */
    val owner: EmuDevice get() = device

    // --- helpers ---------------------------------------------------------------------------------

    private fun addProvider(name: String) = feeder.add(name)

    /** A listener of this process for the position, when the app may receive positions: the platform's delivery is awaited. */
    private fun listen(position: Position): Pair<CountDownLatch, LocationListener>? {
        if (!granted(COARSE)) return null
        val provider = testProviders.firstOrNull { it == LocationManager.GPS_PROVIDER } ?: testProviders.first()
        val latch = CountDownLatch(1)
        val listener = LocationListener { l ->
            if (abs(l.latitude - position.lat) < 1e-7 &&
                abs(l.longitude - position.lon) < 1e-7
            ) {
                latch.countDown()
            }
        }
        return try {
            device.main.run { manager.requestLocationUpdates(provider, 0L, 0f, listener, Looper.getMainLooper()) }
            latch to listener
        } catch (e: SecurityException) {
            null
        }
    }

    private fun granted(permission: String): Boolean = app.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED

    private fun grant(permission: String) {
        if (granted(permission)) return
        device.instrumentation.uiAutomation.grantRuntimePermission(app.packageName, permission)
        device.watch("the grant of $permission") { while (!granted(permission)) Thread.sleep(POLL_MS) }
    }

    /**
     * A location permission that the app holds is withdrawn (step 26; change `emulator-real-ends`,
     * D2, D4): the platform ends the app's process when it revokes a runtime permission, so this is
     * a real end. The user makes the change in the system settings: an app in front goes to the
     * background first (step 55), and returns to the front in the next phase, after the step's run
     * again has set the rest of the access. The revocation itself is the platform's action.
     */
    private fun withdrawal(withdrawn: List<String>): RealEnd {
        val process = device.process
        val front = process.running && process.inFront
        if (front) process.toBackground()
        return RealEnd(RealEnd.Kind.ENDED, rerun = true, returnToFront = front, saved = process.keptState()) {
            val automation = device.instrumentation.uiAutomation
            for (p in withdrawn) automation.revokeRuntimePermission(app.packageName, p)
        }
    }

    /** Fails when one of [permissions] is granted: the platform would end the app's process to withdraw it. */
    private fun withdrawable(permissions: Collection<String>, what: String) {
        val held = permissions.filter { granted(it) }
        if (held.isNotEmpty()) {
            throw StepFailed(
                "$what withdraws ${held.joinToString(", ")}, which the app holds: the platform ends the app's process when it revokes a " +
                    "runtime permission, and with it the emulator's run, so the emulator cannot do it while the scenario runs"
            )
        }
    }

    /** The platform's flags of [permission] for the app (`PackageManager.getPermissionFlags`, a system API, with the shell's permission). */
    private fun flags(permission: String): Int = asShell {
        val pm = app.packageManager
        pm.javaClass.getMethod("getPermissionFlags", String::class.java, String::class.java, UserHandle::class.java)
            .invoke(pm, permission, app.packageName, Process.myUserHandle()) as Int
    }

    private fun updateFlags(permission: String, mask: Int, values: Int) = asShell {
        val pm = app.packageManager
        pm.javaClass
            .getMethod(
                "updatePermissionFlags",
                String::class.java,
                String::class.java,
                Int::class.javaPrimitiveType,
                Int::class.javaPrimitiveType,
                UserHandle::class.java
            ).invoke(pm, permission, app.packageName, mask, values, Process.myUserHandle())
        Unit
    }

    private fun <T> asShell(block: () -> T): T {
        val automation = device.instrumentation.uiAutomation
        automation.adoptShellPermissionIdentity(GRANT, REVOKE, GET)
        try {
            return block()
        } catch (e: java.lang.reflect.InvocationTargetException) {
            throw e.cause ?: e
        } finally {
            automation.dropShellPermissionIdentity()
        }
    }

    companion object {
        private const val TAG = "EmuPositions"
        private const val POLL_MS = 20L

        /** How long [closeLocationWarning] waits for the warning of Google Play services, and how often it looks. */
        private const val WARNING_MS = 2_500L
        private const val WARNING_POLL_MS = 100L

        /** How long the started warning may take to show, and how often (in polls) the activities are read until it starts. */
        private const val WARNING_SHOWN_MS = 8_000L
        private const val WARNING_DUMP_EVERY = 4
        private const val GMS = "com.google.android.gms"
        private const val WARNING = "LocationOffWarningActivity"
        private const val DELIVERY_MS = 5_000L

        /** How long a position waits for the app to take it, while the app's request runs. */
        private const val TAKE_MS = 1_000L
        private const val DEFAULT_ACCURACY_M = 10.0
        private const val FUSED = "fused"
        private val PROVIDERS = listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER, FUSED)

        private const val FINE = Manifest.permission.ACCESS_FINE_LOCATION
        private const val COARSE = Manifest.permission.ACCESS_COARSE_LOCATION
        private const val NOTIFY = "android.permission.POST_NOTIFICATIONS"
        private val LOCATION = listOf(FINE, COARSE)

        private const val GRANT = "android.permission.GRANT_RUNTIME_PERMISSIONS"
        private const val REVOKE = "android.permission.REVOKE_RUNTIME_PERMISSIONS"
        private const val GET = "android.permission.GET_RUNTIME_PERMISSIONS"

        /** `PackageManager.FLAG_PERMISSION_USER_SET`, `FLAG_PERMISSION_USER_FIXED`, `FLAG_PERMISSION_ONE_TIME` (system API). */
        const val FLAG_USER_SET = 1
        const val FLAG_USER_FIXED = 2
        const val FLAG_ONE_TIME = 1 shl 16

        private val QUALITIES = linkedMapOf(
            "HIGH_ACCURACY" to PlatformRequest.QUALITY_HIGH_ACCURACY,
            "BALANCED" to PlatformRequest.QUALITY_BALANCED,
            "LOW_POWER" to PlatformRequest.QUALITY_LOW_POWER,
            "ACCURACY_FINE" to PlatformRequest.QUALITY_HIGH_ACCURACY,
            "POWER_HIGH" to PlatformRequest.QUALITY_HIGH_ACCURACY,
            "ACCURACY_BLOCK" to PlatformRequest.QUALITY_BALANCED,
            "ACCURACY_CITY" to PlatformRequest.QUALITY_LOW_POWER,
            "POWER_LOW" to PlatformRequest.QUALITY_LOW_POWER,
            "POWER_NONE" to PlatformRequest.QUALITY_LOW_POWER
        )

        /**
         * The app's requests in the text of `dumpsys location`: each line that names [pkg] and holds
         * a `Request[…]`, with the provider of the section it stands in (Android 12 and newer) or
         * of the request itself (Android 10 and 11). The platform's history is not read: its event
         * log names every registration that the app ever made (`+registration`, `+gps client`),
         * also those it removed (round 4: a stopped request was still read, under the last section
         * before the log, `passive`). A section's header may name more after the provider
         * (`fused provider [package]:`).
         */
        fun parseRequests(dump: String, pkg: String): List<PlatformRequest> {
            val header = Regex("^\\s*([a-z_]+) provider\\b[^:]*:\\s*$")
            val history = Regex("(?i)^\\s*(location )?(event )?(log|history)\\b[^:]*:")
            val event = Regex("[+-]registration|[+-][a-z_]+ client ")
            var section: String? = null
            var inHistory = false
            val found = LinkedHashSet<PlatformRequest>()
            for (line in dump.lines()) {
                header.find(line)?.let {
                    section = it.groupValues[1]
                    inHistory = false
                }
                if (history.containsMatchIn(line)) inHistory = true
                if (inHistory || event.containsMatchIn(line)) continue
                if (!line.contains(pkg) || !line.contains("Request[")) continue
                val body = line.substringAfter("Request[").substringBefore("]")
                val quality = QUALITIES.entries.firstOrNull { body.contains(it.key) }?.value ?: PlatformRequest.QUALITY_BALANCED
                val own = Regex("(?:ACCURACY|POWER)_[A-Z]+ ([a-z_]+) requested=").find(body)?.groupValues?.get(1)
                val interval =
                    Regex("@(\\+[0-9a-z]+)").find(body)?.groupValues?.get(1)
                        ?: Regex("requested=(\\+[0-9a-z]+)").find(body)?.groupValues?.get(1)
                val shortest =
                    Regex("minUpdateInterval=(\\+[0-9a-z]+)").find(body)?.groupValues?.get(1)
                        ?: Regex("fastest=(\\+[0-9a-z]+)").find(body)?.groupValues?.get(1)
                        ?: interval
                val intervalMs = interval?.let { duration(it) } ?: Long.MAX_VALUE
                found.add(PlatformRequest(own ?: section ?: "unknown", quality, intervalMs, shortest?.let { duration(it) } ?: intervalMs))
            }
            return found.toList()
        }

        /** A duration as the platform prints it (`TimeUtils.formatDuration`: `+1m0s500ms`), in ms. */
        fun duration(text: String): Long {
            var ms = 0L
            for (m in Regex("(\\d+)(ms|d|h|m|s)").findAll(text)) {
                val n = m.groupValues[1].toLong()
                ms += when (m.groupValues[2]) {
                    "d" -> n * 86_400_000
                    "h" -> n * 3_600_000
                    "m" -> n * 60_000
                    "s" -> n * 1_000
                    else -> n
                }
            }
            return ms
        }
    }
}
