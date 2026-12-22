package sunshine.harness.stub

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.location.LocationListener
import android.location.LocationManager
import android.location.LocationRequest
import android.os.Looper
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.test.runner.lifecycle.ActivityLifecycleMonitorRegistry
import androidx.test.runner.lifecycle.Stage
import java.io.File
import java.util.Locale
import sunshine.app.testhook.PositionRequest
import sunshine.harness.app.FaultyStorage
import sunshine.harness.app.HarnessPlatform
import sunshine.harness.geo.TileKeyH
import sunshine.harness.run.JsonObject
import sunshine.harness.world.StoredFormats

/**
 * The stub's actions on location and storage (package 07), for the self-test of steps 25 to 43,
 * 177 to 180, 203 to 206, 248 and 256: the stub uses the platform as the app would, through
 * Android's own APIs (the permission request of `ActivityResultContracts`, the `LocationManager`,
 * the sensors) and the app's storage (`HarnessPlatform.storage`), and reports what it gets into
 * its elements:
 *
 * - `{"location": "ask", "permissions": ["fine", "coarse", "notifications", "background"], "into": id}`:
 *   asks the platform; appends `granted:<names>` or `denied`, or `answered:<granted names>`;
 * - `{"location": "start", "provider": "gps"|"fused"|"network"|"passive", "quality": "high"|"balanced"|"low",
 *   "intervalMs": n, "into": id}`: a request for positions (at most one per `intervalMs`); each
 *   position is taken and appended as `pos:<lat>,<lon>±<accuracy>`, and reported to the hook;
 *   without location access nothing is asked and `denied` is appended (also for `last`);
 * - `{"location": "stop"}`: removes the requests; `{"location": "switch", "into": id}`: appends
 *   `on` or `off`; `{"location": "last", "provider": p, "into": id}`: the last known position;
 * - `{"location": "heading", "into": id}`: listens to the heading sensor (else the orientation
 *   sensor); appends `heading:<deg>` when the heading changes;
 * - `{"storage": "read-tile"|"write-tile", "kind": "map"|"elevation", "key": "z/x/y", "into": id}`:
 *   reads or writes (100 bytes) a kept tile's file; appends `read:<n>`, `none`, `wrote` or `failed`;
 * - `{"storage": "clear-places"|"clear-tiles", "into": id}`: removes them; appends `cleared` or `failed`.
 */
internal object StubDevice {
    /** Runs [a] when it is one of these actions; false when it is not. */
    fun act(stub: StubApp, a: JsonObject, platform: HarnessPlatform, context: Context): Boolean {
        when {
            a.has("location") -> location(stub, a, platform, context)
            a.has("storage") -> storage(stub, a, platform, context)
            else -> return false
        }
        return true
    }

    private val listeners = ArrayList<LocationListener>()

    /**
     * Whether the app holds location access, which the platform's `LocationManager` demands of a
     * request and of the last known position (it throws a `SecurityException` without it;
     * Robolectric's does not): the stub, as an app must, asks the platform only with it.
     */
    private fun allowed(context: Context): Boolean =
        listOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)
            .any { context.checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED }

    private fun location(stub: StubApp, a: JsonObject, platform: HarnessPlatform, context: Context) {
        val manager = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
        val into = if (a.has("into")) a.string("into") else null
        when (val what = a.string("location")) {
            "ask" -> {
                val names = a.list("permissions").map { it as String }.map {
                    PERMISSIONS[it]
                        ?: throw IllegalArgumentException("no permission $it")
                }
                val activity = activity() ?: throw IllegalStateException("the stub asks only while its activity exists")
                val launcher = activity.activityResultRegistry.register(
                    "stub-ask-${counter++}",
                    ActivityResultContracts.RequestMultiplePermissions()
                ) { result ->
                    val granted = result.filterValues { it }.keys.map { short(it) }
                    append(stub, into!!, if (granted.isEmpty()) "denied" else "granted:${granted.sorted().joinToString(",")}")
                }
                launcher.launch(names.toTypedArray())
            }

            "start" -> {
                if (!allowed(context)) return append(stub, into!!, "denied")
                val provider = if (a.has("provider")) a.string("provider") else LocationManager.GPS_PROVIDER
                val interval = if (a.has("intervalMs")) a.long("intervalMs") else 1000L
                val quality = when (if (a.has("quality")) a.string("quality") else "high") {
                    "high" -> LocationRequest.QUALITY_HIGH_ACCURACY
                    "balanced" -> LocationRequest.QUALITY_BALANCED_POWER_ACCURACY
                    else -> LocationRequest.QUALITY_LOW_POWER
                }
                val request = LocationRequest.Builder(interval).setMinUpdateIntervalMillis(interval).setQuality(quality).build()
                val listener = LocationListener { l ->
                    val accuracy = if (l.hasAccuracy()) l.accuracy.toDouble() else null
                    platform.hook.positionTaken(l.latitude, l.longitude, accuracy, platform.clock.nowMs())
                    val acc = accuracy?.let { "±${it.toInt()}" } ?: ""
                    append(stub, into!!, String.format(Locale.ROOT, "pos:%.4f,%.4f%s", l.latitude, l.longitude, acc))
                }
                listeners.add(listener)
                @Suppress("MissingPermission")
                manager.requestLocationUpdates(provider, request, context.mainExecutor, listener)
                platform.hook.positionsRequested(
                    PositionRequest(listOf(provider), quality == LocationRequest.QUALITY_HIGH_ACCURACY, interval),
                    platform.clock.nowMs()
                )
            }

            "stop" -> {
                listeners.forEach { manager.removeUpdates(it) }
                listeners.clear()
                platform.hook.positionsStopped(platform.clock.nowMs())
            }

            "switch" -> append(stub, into!!, if (manager.isLocationEnabled) "on" else "off")

            "last" -> {
                if (!allowed(context)) return append(stub, into!!, "denied")
                @Suppress("MissingPermission")
                val l = manager.getLastKnownLocation(if (a.has("provider")) a.string("provider") else LocationManager.GPS_PROVIDER)
                val ageS = l?.let { (platform.clock.nowMs() - it.time) / 1000 }
                append(
                    stub,
                    into!!,
                    l?.let { String.format(Locale.ROOT, "last:%.4f,%.4f,%ds", it.latitude, it.longitude, ageS) } ?: "last:none"
                )
            }

            "heading" -> {
                val sensors = context.getSystemService(Context.SENSOR_SERVICE) as SensorManager
                val listener = object : SensorEventListener {
                    private var last: Int? = null

                    // A sensor reports again and again while the device lies still: the stub
                    // logs a heading once, and again only when it changes.
                    override fun onSensorChanged(event: SensorEvent) {
                        val heading = event.values[0].toInt()
                        if (heading == last) return
                        last = heading
                        append(stub, into!!, "heading:$heading")
                    }

                    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}
                }

                // A device without a heading sensor (the emulator) reports its compass through the orientation sensor.
                @Suppress("DEPRECATION")
                val sensor = sensors.getDefaultSensor(Sensor.TYPE_HEADING) ?: sensors.getDefaultSensor(Sensor.TYPE_ORIENTATION)
                sensors.registerListener(listener, sensor, SensorManager.SENSOR_DELAY_UI)
            }

            else -> throw IllegalArgumentException("the stub has no location action $what")
        }
    }

    private fun storage(stub: StubApp, a: JsonObject, platform: HarnessPlatform, context: Context) {
        val storage = platform.storage
        val into = a.string("into")
        when (val what = a.string("storage")) {
            "read-tile", "write-tile" -> {
                val (z, x, y) = a.string("key").split('/').map { it.toInt() }
                val file = StoredFormats.tileFile(context, a.string("kind"), TileKeyH(z, x, y))
                if (what == "read-tile") {
                    val bytes = storage.readWhole(file)
                    append(stub, into, bytes?.let { "read:${it.size}" } ?: "none")
                } else {
                    val ok = try {
                        storage.writeWhole(file, ByteArray(100) { 1 })
                        true
                    } catch (e: java.io.IOException) {
                        false
                    }
                    // Step 61's cut or step 219's loss of power ended the process on this thread: no code of the app runs after it (the product owner, 2026-12-21).
                    if ((storage as? FaultyStorage)?.cut == true) return
                    append(stub, into, if (ok) "wrote" else "failed")
                }
            }

            "clear-places" -> append(
                stub,
                into,
                if (storage.delete(File(storage.noBackupFiles, StoredFormats.PLACES_DB))) "cleared" else "failed"
            )

            "clear-tiles" -> append(
                stub,
                into,
                if (storage.delete(File(storage.noBackupFiles, StoredFormats.TILES))) "cleared" else "failed"
            )

            else -> throw IllegalArgumentException("the stub has no storage action $what")
        }
    }

    private var counter = 0

    private val PERMISSIONS = mapOf(
        "fine" to Manifest.permission.ACCESS_FINE_LOCATION,
        "coarse" to Manifest.permission.ACCESS_COARSE_LOCATION,
        "notifications" to Manifest.permission.POST_NOTIFICATIONS,
        "background" to Manifest.permission.ACCESS_BACKGROUND_LOCATION
    )

    private fun short(permission: String): String = PERMISSIONS.entries.firstOrNull { it.value == permission }?.key ?: permission

    /** The stub's activity, as the test's lifecycle monitor knows it. */
    private fun activity(): ComponentActivity? {
        check(Looper.myLooper() == Looper.getMainLooper()) { "the stub acts on the main thread" }
        StubApp.activityLookup?.let { return it() }
        val monitor = ActivityLifecycleMonitorRegistry.getInstance()
        for (stage in listOf(Stage.RESUMED, Stage.STARTED, Stage.PAUSED, Stage.CREATED, Stage.PRE_ON_CREATE)) {
            monitor.getActivitiesInStage(stage).firstOrNull { it is ComponentActivity }?.let { return it as ComponentActivity }
        }
        return null
    }

    private fun append(stub: StubApp, id: String, word: String) {
        val e = stub.elements[id] ?: StubApp.Element()
        stub.elements[id] = e.copy(text = if (e.text.isEmpty()) word else "${e.text} $word")
    }
}
