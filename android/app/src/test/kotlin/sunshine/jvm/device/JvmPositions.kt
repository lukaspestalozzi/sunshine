package sunshine.jvm.device

import android.Manifest
import android.app.Activity
import android.app.Application
import android.app.Dialog
import android.app.Instrumentation
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorManager
import android.location.Location
import android.location.LocationManager
import android.os.Bundle
import android.os.Looper
import android.os.MessageQueue
import android.os.SystemClock
import android.view.Gravity
import android.widget.LinearLayout
import android.widget.TextView
import androidx.test.core.app.ApplicationProvider
import androidx.test.platform.app.InstrumentationRegistry
import java.util.WeakHashMap
import org.robolectric.Shadows.shadowOf
import org.robolectric.shadows.SensorEventBuilder
import org.robolectric.shadows.ShadowLocationManager
import org.robolectric.shadows.ShadowSensor
import sunshine.harness.device.Device
import sunshine.harness.geo.Position
import sunshine.harness.run.AccessWord
import sunshine.harness.run.AnswerWord
import sunshine.harness.steps.DialogChoices
import sunshine.harness.steps.PermissionTexts
import sunshine.harness.steps.PlatformRequest
import sunshine.harness.steps.PositionsPlatform

/**
 * Location on the JVM (design D5.2; STEPS.md 4.4 and 4.8): the platform's side of location, as a
 * model of Android 17 (API 37) over Robolectric. The device starts as STEPS.md 4.1 says: location
 * switched on, access not decided, no position, no heading.
 *
 * **The location service.** Robolectric's `LocationManager` with the providers `gps`, `network`,
 * `passive` and `fused` (the platform's own fused provider, ANDROID-3). The switch is the
 * platform's location setting (step 25). A reported position (step 27) has S as its time and T as
 * its elapsed time (T moves with S, design D5.3); while the switch is on it becomes the last known
 * position of every provider and is delivered to the requests of the `gps` and the `fused`
 * provider (the `passive` provider's requests get it from these), as the emulator's satellite
 * position does; the platform withholds it from a request whose shortest interval has not passed
 * since its last delivery (POS-5). It reaches nothing while the app has no location access. With
 * approximate access only, the app gets the platform's coarse position ([coarse]): snapped to a
 * grid of 2 km, as the emulator showed in round 6. The last known position (step 28) is received
 * that long before S.
 *
 * **The heading** (step 203): the device has the heading, rotation-vector, orientation,
 * accelerometer and magnetic-field sensors, which report nothing until step 203; from then on each
 * listener registered for them gets the heading of a device lying flat with its top towards that
 * direction, at once and, for a listener registered later, when the main thread next becomes idle
 * after running a message (its idle handler).
 *
 * **The permission dialogs.** The app asks through the platform (`Activity.requestPermissions`,
 * which `ActivityResultContracts.RequestMultiplePermissions` uses too); the model sees the request
 * where the platform starts its dialog (an `Instrumentation.ActivityMonitor` for the action
 * `REQUEST_PERMISSIONS`) and answers it as Android 17 does:
 *
 * - permissions already granted, and permissions refused for good, are answered at once, without
 *   a dialog; a request for precise access without approximate access is refused without one;
 * - otherwise the dialog opens, as a harness window over the app's activity with the platform's
 *   texts ([PermissionTexts]): for location access, both precisions when the app asks for both
 *   (POS-2, ANDROID-2), only approximate access when it asks only for that, and the dialog that
 *   upgrades approximate to precise access when it holds approximate access; for notifications,
 *   allow or don't allow;
 * - the user's answer (step 29) grants or refuses, the result reaches the activity that asked, and
 *   the platform's rationale flag follows: set after a first refusal, cleared when the refusal is
 *   remembered. A refusal is remembered (refused for good) after the second refusal; `refuses for
 *   good` is that second refusal at once. Closing the dialog without deciding refuses without
 *   counting. `Only this time` grants until the app's process ends, the app is closed, or it has
 *   been in the background for 1 min of S.
 *
 * Limits of the model: the app's activity is not paused while the dialog is open, and a tap that
 * the harness gives the app reaches it through the dialog; an access withdrawn in the system
 * settings (step 26) does not end the app's process, which Android does.
 */
class JvmPositions(private val device: JvmDevice) :
    Device.Positions,
    PositionsPlatform {
    private val app: Application = ApplicationProvider.getApplicationContext()
    private val locationManager = app.getSystemService(Context.LOCATION_SERVICE) as LocationManager
    private val sensorManager = app.getSystemService(Context.SENSOR_SERVICE) as SensorManager
    private val shadowLocation: ShadowLocationManager get() = shadowOf(locationManager)

    /** S in ms; the world's clock while a scenario runs. A unit test may set it. */
    var nowMs: () -> Long = { device.world?.clock?.s?.nowMs() ?: System.currentTimeMillis() }

    private val location = Group("location", listOf(FINE, COARSE))
    private val notifications = Group("notifications", listOf(NOTIFY))

    /** The activities that exist (created and not destroyed), the newest last. */
    private val activities = ArrayList<Activity>()
    private var stoppedAtMs: Long? = null
    private val asked = ArrayList<List<String>>()

    /** Requests of the app whose dialogs are open or wait, the first one's first dialog shown. */
    private val pending = ArrayDeque<PendingRequest>()
    private var window: Dialog? = null

    private var headingDeg: Double? = null
    private val headingServed = HashMap<Any, Double>()
    private val sensors = ArrayList<Sensor>()

    init {
        current = this
        // The platform's own fused provider (ANDROID-3), beside gps, network and passive.
        shadowLocation.setProviderEnabled(FUSED, true)
        for (type in SENSOR_TYPES) {
            val sensor = ShadowSensor.newInstance(type)
            shadowOf(sensorManager).addSensor(sensor)
            sensors.add(sensor)
        }
        registerOnce()
        Looper.getMainLooper().queue.addIdleHandler(
            MessageQueue.IdleHandler {
                if (current === this) serveHeadingToNewListeners()
                current === this
            }
        )
    }

    // --- Device.Positions -------------------------------------------------------------------------

    override fun switch(on: Boolean) {
        shadowLocation.setLocationEnabled(on)
    }

    override fun give(position: Position, accuracyM: Double?) {
        if (!locationManager.isLocationEnabled) return
        // The app is the model's only reader: with approximate access only it gets the coarse position, also as the last known one.
        val approximate = granted(COARSE) && !granted(FINE)
        val seen = { provider: String -> fix(provider, position, accuracyM, 0L).let { if (approximate) coarse(it) else it } }
        for (provider in listOf(GPS, LocationManager.NETWORK_PROVIDER, FUSED)) {
            shadowLocation.setLastKnownLocation(provider, seen(provider))
        }
        if (!location.granted.any { granted(it) }) return
        for (provider in listOf(GPS, FUSED)) {
            shadowLocation.simulateLocation(provider, seen(provider))
        }
    }

    override fun lastKnown(position: Position, ageMs: Long) {
        for (provider in listOf(GPS, LocationManager.NETWORK_PROVIDER, FUSED)) {
            shadowLocation.setLastKnownLocation(provider, fix(provider, position, DEFAULT_ACCURACY_M, ageMs))
        }
    }

    override fun none() {
        for (provider in listOf(GPS, LocationManager.NETWORK_PROVIDER, FUSED)) shadowLocation.setLastKnownLocation(provider, null)
    }

    override fun heading(degrees: Double) {
        headingDeg = ((degrees % 360.0) + 360.0) % 360.0
        headingServed.clear()
        serveHeadingToNewListeners()
    }

    override var access: AccessWord
        get() {
            expireOneTime()
            val fine = granted(FINE)
            val coarse = granted(COARSE)
            return when {
                fine && coarse && location.oneTime -> AccessWord.PRECISE_THIS_SESSION
                fine && coarse -> AccessWord.PRECISE
                coarse -> AccessWord.APPROXIMATE
                location.fixed -> AccessWord.REFUSED_FOR_GOOD
                location.refusals > 0 -> AccessWord.REFUSED
                else -> AccessWord.NOT_DECIDED
            }
        }
        set(value) {
            location.oneTime = false
            location.upgradeRefusals = 0
            when (value) {
                AccessWord.NOT_DECIDED -> location.set(granted = emptyList(), refusals = 0)

                AccessWord.PRECISE -> location.set(granted = listOf(FINE, COARSE), refusals = 0)

                AccessWord.APPROXIMATE -> location.set(granted = listOf(COARSE), refusals = 0)

                AccessWord.PRECISE_THIS_SESSION -> {
                    location.set(granted = listOf(FINE, COARSE), refusals = 0)
                    location.oneTime = true
                }

                AccessWord.REFUSED -> location.set(granted = emptyList(), refusals = 1)

                AccessWord.REFUSED_FOR_GOOD -> location.set(granted = emptyList(), refusals = REMEMBERED)
            }
        }

    override val dialog: Device.PermissionDialog = DialogOf(location)

    /** The app's data were cleared (step 42): its runtime permissions are not decided again, as `pm clear` resets them. */
    fun reset() {
        access = AccessWord.NOT_DECIDED
        notifications.oneTime = false
        notifications.set(granted = emptyList(), refusals = 0)
        while (pending.isNotEmpty()) pending.removeFirst()
        closeWindow()
    }

    // --- PositionsPlatform ------------------------------------------------------------------------

    override fun requests(): List<PlatformRequest> = locationManager.allProviders.flatMap { provider ->
        shadowLocation.getLocationRequests(provider).map {
            PlatformRequest(provider, it.quality, it.intervalMillis, it.minUpdateIntervalMillis)
        }
    }

    override fun askedPermissions(): List<List<String>> = asked.toList()

    override fun declaredPermissions(): List<String> {
        @Suppress("DEPRECATION")
        val info = app.packageManager.getPackageInfo(app.packageName, PackageManager.GET_PERMISSIONS)
        return info.requestedPermissions?.toList() ?: emptyList()
    }

    override val notificationDialog: Device.PermissionDialog = DialogOf(notifications)

    /** The device this part belongs to. */
    val owner: JvmDevice get() = device

    // --- the permission model ---------------------------------------------------------------------

    /** A permission group of the platform: its grants, its refusals and whether it is granted only this time. */
    private inner class Group(val name: String, val permissions: List<String>) {
        var refusals = 0
        var oneTime = false

        /** Refusals of the dialog that upgrades approximate to precise access. */
        var upgradeRefusals = 0
        val fixed: Boolean get() = refusals >= REMEMBERED
        val granted: List<String> get() = permissions.filter { granted(it) }

        fun set(granted: List<String>, refusals: Int) {
            val shadow = shadowOf(app)
            for (p in permissions) if (p in granted) shadow.grantPermissions(p) else shadow.denyPermissions(p)
            this.refusals = refusals
            rationale()
        }

        /** The platform's rationale flag: after a refusal that is not remembered yet. */
        fun rationale() {
            for (p in permissions) shadowOf(app.packageManager).setShouldShowRequestPermissionRationale(p, refusals in 1 until REMEMBERED)
        }
    }

    /** One dialog of a request: its group, what it offers, its text. */
    private class Shown(val group: String, val text: String, val bothPrecisions: Boolean, val precise: Boolean, val upgrade: Boolean)

    /** A request of the app: what it asked for, the activity that gets the answer, the dialogs still to answer. */
    private class PendingRequest(val intent: Intent, val names: Array<String>, val activity: Activity, val dialogs: ArrayDeque<Shown>)

    private inner class DialogOf(private val group: Group) :
        Device.PermissionDialog,
        DialogChoices {
        override fun notOffered(answer: AnswerWord): String? {
            val shown = open()?.takeIf { it.group == group.name } ?: return "the ${group.name} permission dialog is not shown"
            return when {
                group === location && answer == AnswerWord.ALLOWS_PRECISE && !shown.precise ->
                    "the location permission dialog offers no precise access: the app asked only for approximate access"

                group !== location && (answer == AnswerWord.ALLOWS_PRECISE || answer == AnswerWord.ALLOWS_APPROXIMATE) ->
                    "the ${group.name} permission dialog offers no choice of precision"

                else -> null
            }
        }

        override fun shown(): Boolean = open()?.group == group.name

        override fun text(): String? = open()?.takeIf { it.group == group.name }?.text

        override fun choose(answer: AnswerWord) {
            notOffered(answer)?.let { throw IllegalArgumentException(it) }
            answer(group, open()!!, answer)
        }

        override fun offersBothPrecisions(): Boolean = open()?.takeIf { it.group == group.name }?.bothPrecisions ?: false
    }

    private fun open(): Shown? = pending.firstOrNull()?.dialogs?.firstOrNull()

    /** The app asked: the platform answers at once, or opens its dialogs. */
    private fun requested(intent: Intent) {
        val names = intent.getStringArrayExtra(EXTRA_NAMES) ?: return
        asked.add(names.toList())
        expireOneTime()
        val activity = activities.lastOrNull { shadowOf(it).lastRequestedPermission?.requestedPermissions?.contentEquals(names) == true }
            ?: activities.lastOrNull()
            ?: return
        val dialogs = ArrayDeque<Shown>()
        locationDialog(names)?.let { dialogs.add(it) }
        if (NOTIFY in names && !granted(NOTIFY) && !notifications.fixed) {
            dialogs.add(Shown(notifications.name, PermissionTexts.NOTIFICATIONS, bothPrecisions = false, precise = false, upgrade = false))
        }
        val request = PendingRequest(intent, names, activity, dialogs)
        if (dialogs.isEmpty()) {
            // The platform answers without a dialog, after the request has returned.
            android.os.Handler(Looper.getMainLooper()).post { deliver(request) }
            return
        }
        pending.addLast(request)
        if (pending.size == 1) showWindow()
    }

    /** The location dialog that [names] opens, or null where the platform answers without one. */
    private fun locationDialog(names: Array<String>): Shown? {
        val fine = FINE in names
        val coarse = COARSE in names
        if (!fine && !coarse) return null
        if (fine && !coarse) return null // Android 12 and later ignore a request for precise access alone.
        val hasFine = granted(FINE)
        val hasCoarse = granted(COARSE)
        if ((!fine || hasFine) && hasCoarse) return null
        if (location.fixed) return null
        if (hasCoarse) {
            if (location.upgradeRefusals >= REMEMBERED) return null
            return Shown(location.name, PermissionTexts.LOCATION_UPGRADE, bothPrecisions = false, precise = true, upgrade = true)
        }
        return Shown(
            location.name,
            if (fine) PermissionTexts.LOCATION else PermissionTexts.LOCATION_APPROXIMATE,
            bothPrecisions = fine,
            precise = fine,
            upgrade = false
        )
    }

    private fun answer(group: Group, shown: Shown, answer: AnswerWord) {
        when (answer) {
            AnswerWord.ALLOWS_PRECISE, AnswerWord.ALLOWS_ONCE -> {
                if (group === location && !shown.precise && answer == AnswerWord.ALLOWS_PRECISE) {
                    throw IllegalArgumentException(
                        "the location permission dialog offers no precise access: the app asked only for approximate access"
                    )
                }
                val grant = if (group === location && !shown.precise) listOf(COARSE) else group.permissions
                group.set(granted = grant, refusals = 0)
                group.oneTime = answer == AnswerWord.ALLOWS_ONCE
            }

            AnswerWord.ALLOWS_APPROXIMATE -> {
                if (group !== location) throw IllegalArgumentException("the ${group.name} permission dialog offers no approximate access")
                if (!shown.upgrade) group.set(granted = listOf(COARSE), refusals = 0)
            }

            AnswerWord.REFUSES, AnswerWord.REFUSES_FOR_GOOD -> {
                val count = if (answer == AnswerWord.REFUSES_FOR_GOOD) REMEMBERED else 1
                if (shown.upgrade) {
                    location.upgradeRefusals = minOf(REMEMBERED, location.upgradeRefusals + count)
                } else {
                    group.set(granted = emptyList(), refusals = minOf(REMEMBERED, group.refusals + count))
                }
            }

            AnswerWord.CLOSES -> Unit
        }
        val request = pending.first()
        request.dialogs.removeFirst()
        if (request.dialogs.isEmpty()) {
            pending.removeFirst()
            closeWindow()
            deliver(request)
            if (pending.isNotEmpty()) showWindow()
        } else {
            closeWindow()
            showWindow()
        }
    }

    /** The platform's answer reaches the activity that asked: each permission granted or not. */
    private fun deliver(request: PendingRequest) {
        if (request.activity.isDestroyed || request.activity !in activities) return
        val results =
            IntArray(request.names.size) {
                if (granted(request.names[it])) PackageManager.PERMISSION_GRANTED else PackageManager.PERMISSION_DENIED
            }
        val data = Intent()
            .putExtra(EXTRA_NAMES, request.names)
            .putExtra(EXTRA_RESULTS, results)
        shadowOf(request.activity).receiveResult(request.intent, Activity.RESULT_OK, data)
    }

    private fun granted(permission: String): Boolean = app.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED

    /** `Only this time` ends: the process ended, the app was closed, or it has been in the background for 1 min. */
    private fun expireOneTime() {
        val since = stoppedAtMs
        if (since != null && nowMs() - since >= ONE_TIME_MS) revokeOneTime()
    }

    private fun revokeOneTime() {
        for (group in listOf(location, notifications)) {
            if (group.oneTime) {
                group.oneTime = false
                group.set(granted = emptyList(), refusals = group.refusals)
            }
        }
    }

    // --- the dialog's window ----------------------------------------------------------------------

    private fun showWindow() {
        val request = pending.firstOrNull() ?: return
        val shown = request.dialogs.firstOrNull() ?: return
        val activity = request.activity
        val column = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(48, 48, 48, 48)
            setBackgroundColor(Color.rgb(0xF2, 0xEC, 0xF4))
        }
        fun line(text: String, size: Float) = column.addView(
            TextView(activity).apply {
                this.text = text
                textSize = size
                gravity = Gravity.CENTER_HORIZONTAL
                setTextColor(Color.rgb(0x1D, 0x1B, 0x20))
                setPadding(0, 16, 0, 16)
            }
        )
        line(shown.text, 20f)
        if (shown.group == location.name) {
            if (shown.bothPrecisions) {
                line(PermissionTexts.PRECISE, 14f)
                line(PermissionTexts.APPROXIMATE, 14f)
            }
            line(PermissionTexts.WHILE_USING, 16f)
            line(PermissionTexts.ONLY_THIS_TIME, 16f)
            line(PermissionTexts.DONT_ALLOW, 16f)
        } else {
            line(PermissionTexts.ALLOW, 16f)
            line(PermissionTexts.DONT_ALLOW, 16f)
        }
        val dialog = Dialog(activity)
        dialog.setContentView(column)
        dialog.setCancelable(false)
        dialog.window?.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
        dialog.window?.setDimAmount(DIM)
        try {
            dialog.show()
            window = dialog
        } catch (e: RuntimeException) {
            // The activity has no window yet (it asked in onCreate): the dialog's state stands without its window.
            window = null
        }
    }

    private fun closeWindow() {
        val w = window ?: return
        window = null
        try {
            w.dismiss()
        } catch (e: RuntimeException) {
            // Its activity's window is already gone.
        }
    }

    /** The dialogs of an activity that is gone close; nobody gets their answer. */
    private fun dropRequestsOf(activity: Activity) {
        val first = pending.firstOrNull()
        pending.removeAll { it.activity === activity }
        if (first != null && first.activity === activity) {
            closeWindow()
            showWindow()
        }
    }

    // --- the heading --------------------------------------------------------------------------

    private fun serveHeadingToNewListeners() {
        val heading = headingDeg ?: return
        val shadow = shadowOf(sensorManager)
        for (listener in shadow.listeners) {
            for (sensor in sensors) {
                if (!shadow.hasListener(listener, sensor)) continue
                val key = listener to sensor.type
                if (headingServed[key] == heading) continue
                headingServed[key] = heading
                listener.onSensorChanged(event(sensor, heading))
            }
        }
    }

    /** The event of [sensor] for a device lying flat, its top towards [heading] degrees from north. */
    private fun event(sensor: Sensor, heading: Double): SensorEvent {
        val a = Math.toRadians(heading)
        val values = when (sensor.type) {
            Sensor.TYPE_HEADING -> floatArrayOf(heading.toFloat(), HEADING_ACCURACY_DEG)

            Sensor.TYPE_ORIENTATION -> floatArrayOf(heading.toFloat(), 0f, 0f)

            Sensor.TYPE_ACCELEROMETER -> floatArrayOf(0f, 0f, SensorManager.GRAVITY_EARTH)

            // The field of the Alps: 21.5 µT horizontal towards north, 42 µT down.
            Sensor.TYPE_MAGNETIC_FIELD -> floatArrayOf((-Math.sin(a) * 21.5).toFloat(), (Math.cos(a) * 21.5).toFloat(), -42f)

            // A rotation about the vertical by −heading: the quaternion's x, y, z, w and the accuracy.
            else -> floatArrayOf(0f, 0f, Math.sin(-a / 2).toFloat(), Math.cos(-a / 2).toFloat(), 0f)
        }
        return SensorEventBuilder.newBuilder()
            .setSensor(sensor)
            .setValues(values)
            .setAccuracy(SensorManager.SENSOR_STATUS_ACCURACY_HIGH)
            .setTimestamp(SystemClock.elapsedRealtimeNanos())
            .build()
    }

    // --- positions ------------------------------------------------------------------------------

    private fun fix(provider: String, position: Position, accuracyM: Double?, ageMs: Long): Location = Location(provider).apply {
        latitude = position.lat
        longitude = position.lon
        if (accuracyM != null) accuracy = accuracyM.toFloat()
        time = nowMs() - ageMs
        elapsedRealtimeNanos = maxOf(0L, SystemClock.elapsedRealtimeNanos() - ageMs * 1_000_000L)
    }

    /**
     * The position that the platform gives an app with approximate access only (Android 12 and
     * later, its `LocationFudger`): moved by a random offset that the platform changes every hour,
     * taken here as none, then snapped to a grid of [COARSE_ACCURACY_M] (the latitude first, the
     * longitude by the snapped latitude), with at least that accuracy and without bearing, speed
     * and altitude. So the model gives one of the positions that the platform may give; on the
     * emulator in round 6 Grindelwald (46.6242° N, 8.0414° E) reached the app as 46.630631° N
     * (2588 steps of 2000/111000°), 8.028314° E.
     */
    private fun coarse(fine: Location): Location {
        val latStep = COARSE_ACCURACY_M / METRES_PER_DEGREE
        val lat = Math.round(fine.latitude / latStep) * latStep
        val lonStep = latStep / kotlin.math.cos(Math.toRadians(lat))
        val lon = Math.round(fine.longitude / lonStep) * lonStep
        return Location(fine).apply {
            latitude = lat
            longitude = lon
            accuracy = maxOf(COARSE_ACCURACY_M.toFloat(), fine.accuracy)
            removeBearing()
            removeSpeed()
            removeAltitude()
            extras = null
        }
    }

    // --- the platform's events ------------------------------------------------------------------

    private fun created(activity: Activity) {
        // A new activity while an earlier one was never destroyed: the process ended in between.
        val stale = activities.filter { !it.isDestroyed }
        if (stale.isNotEmpty()) {
            activities.removeAll(stale.toSet())
            stale.forEach { dropRequestsOf(it) }
            revokeOneTime()
        }
        activities.add(activity)
    }

    private fun destroyed(activity: Activity) {
        activities.remove(activity)
        dropRequestsOf(activity)
        // Its last activity is gone (the app was closed), not for a new configuration: `Only this time` ends.
        if (!activity.isChangingConfigurations && activities.isEmpty()) revokeOneTime()
    }

    private fun registerOnce() {
        val instrumentation = InstrumentationRegistry.getInstrumentation()
        synchronized(MONITORED) {
            if (instrumentation !in MONITORED) {
                instrumentation.addMonitor(Monitor)
                MONITORED[instrumentation] = Unit
            }
        }
        app.registerActivityLifecycleCallbacks(
            object : Application.ActivityLifecycleCallbacks {
                override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) {
                    if (current === this@JvmPositions) created(activity)
                }

                override fun onActivityStarted(activity: Activity) {
                    if (current !== this@JvmPositions) return
                    expireOneTime()
                    stoppedAtMs = null
                }

                override fun onActivityResumed(activity: Activity) {}

                override fun onActivityPaused(activity: Activity) {}

                override fun onActivityStopped(activity: Activity) {
                    if (current === this@JvmPositions) stoppedAtMs = nowMs()
                }

                override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) {}

                override fun onActivityDestroyed(activity: Activity) {
                    if (current === this@JvmPositions) destroyed(activity)
                }
            }
        )
    }

    /** Sees each activity that the app starts; the platform's permission requests go to the model. */
    private object Monitor : Instrumentation.ActivityMonitor() {
        override fun onStartActivity(intent: Intent): Instrumentation.ActivityResult? {
            if (intent.action == ACTION_REQUEST_PERMISSIONS) current?.requested(intent)
            return null
        }
    }

    companion object {
        const val GPS = LocationManager.GPS_PROVIDER
        const val FUSED = LocationManager.FUSED_PROVIDER
        const val FINE = Manifest.permission.ACCESS_FINE_LOCATION
        const val COARSE = Manifest.permission.ACCESS_COARSE_LOCATION
        const val NOTIFY = Manifest.permission.POST_NOTIFICATIONS
        const val ACTION_REQUEST_PERMISSIONS = "android.content.pm.action.REQUEST_PERMISSIONS"
        const val EXTRA_NAMES = "android.content.pm.extra.REQUEST_PERMISSIONS_NAMES"
        const val EXTRA_RESULTS = "android.content.pm.extra.REQUEST_PERMISSIONS_RESULTS"

        /** A refusal is remembered after the second one (Android 11 and later). */
        const val REMEMBERED = 2

        /** `Only this time` ends after this long in the background. */
        const val ONE_TIME_MS = 60_000L
        private const val DEFAULT_ACCURACY_M = 10.0

        /** The platform's coarse accuracy (`Settings.Secure.LOCATION_COARSE_ACCURACY_M`, 2000 m by default) and its metres a degree. */
        private const val COARSE_ACCURACY_M = 2000.0
        private const val METRES_PER_DEGREE = 111_000.0
        private const val HEADING_ACCURACY_DEG = 5f
        private const val DIM = 0.6f
        private val SENSOR_TYPES = listOf(
            Sensor.TYPE_HEADING,
            Sensor.TYPE_ROTATION_VECTOR,
            Sensor.TYPE_GEOMAGNETIC_ROTATION_VECTOR,
            @Suppress("DEPRECATION") Sensor.TYPE_ORIENTATION,
            Sensor.TYPE_ACCELEROMETER,
            Sensor.TYPE_MAGNETIC_FIELD
        )

        /** The positions part of the scenario that runs now: the monitor and the callbacks serve it only. */
        @Volatile
        private var current: JvmPositions? = null
        private val MONITORED = WeakHashMap<Instrumentation, Unit>()
    }
}
